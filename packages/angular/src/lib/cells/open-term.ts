import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, isDevMode, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import { PrimalButton } from '../actions/button';
import { PrimalAnnouncer } from '../behaviour/announcer';
import { PrimalAlert } from '../feedback/alert';
import { PrimalControl } from '../forms/control';
import { PrimalField } from '../forms/field';
import { PrimalPreferences } from '../preferences';
import { primalLayerId, primalPlace, primalSettle, primalSettled } from '../top-layers/place';
import { primalWhen } from './when';

/** A term as your server has it: what is suggested or agreed, by whom, and the sentence it stands in. */
export interface PrimalTerm {
  /** Its own id, never used for another term. */
  readonly id: string;
  /** Goes up every time your server changes anything here, the sentence included. The highest one seen is what stands. */
  readonly version: number;
  /** What is being settled: "Payment time". */
  readonly name: string;
  /** The whole sentence, with … where the value goes: "The client pays each invoice within … of receiving it." */
  readonly clause: string;
  /** The exact words suggested, or agreed: "45 days". Empty while nobody has suggested any. */
  readonly value: string;
  /** The value this suggestion replaces: what stood just before it, whoever suggested that. Null when there was none. Keep it when the term is accepted. */
  readonly was: string | null;
  /** Which side suggested it. The other side answers. Empty while the value is. */
  readonly side: string;
  /** The person who suggested it, by name. Empty while the value is. */
  readonly by: string;
  /** When: a Date, or what your server sends for one (an ISO string, or milliseconds). */
  readonly at: Date | string | number;
  /** Who accepted it and when, or null while it is open. */
  readonly agreed: PrimalAgreed | null;
}

/** Who accepted a term, and when. */
export interface PrimalAgreed {
  /** The person who accepted it, by name. */
  readonly by: string;
  /** When: a Date, or what your server sends for one. */
  readonly at: Date | string | number;
}

/** What [check] makes of what someone typed: the exact words to suggest, or what is wrong with it. */
export type PrimalTermCheck = { readonly value: string } | { readonly problem: string };

/** An answer on its way: what stood on screen, and the words suggested, or null for accepting. */
interface Flight {
  /** The server heard it and changed nothing. Without it, nobody knows. */
  readonly refused?: boolean;
  readonly seen: PrimalTerm;
  readonly value: string | null;
}

/** How long the buttons wait after the term changes under someone, and Enter in a field that was just opened, so a press already on its way doesn't answer. */
const HOLD = 1000;
/** The longest value a button still says in full. */
const ON_BUTTON = 24;
const tidy = (words: unknown) => String(words ?? '').replace(/\s+/g, ' ').trim();
const versionOf = (term: PrimalTerm) => {
  const version = Number(term.version ?? NaN);
  return Number.isFinite(version) ? version : 0;
};
/** Everything a person reads in it. */
const wordsOf = (t: PrimalTerm) => JSON.stringify([t.name, t.clause, t.value, t.was, t.side, t.by, !!t.agreed, t.agreed?.by]);
const without = <T>(all: Readonly<Record<string, T>>, id: string): Readonly<Record<string, T>> => {
  const { [id]: _, ...rest } = all;
  return rest;
};

/**
 * A cell: a value two sides settle where it stands, inside its sentence. A price, a date, a number
 * of days, what is included. Its line is dashed while it is open and solid once both agree. Beside
 * it, a small button says whose turn it is; it opens who suggested what, what it was before, and
 * the answers: accept these exact words, or suggest others.
 *
 *   <p>The client pays each invoice within
 *     <primal-open-term [(term)]="payment" side="studio" other="Dana" [accept]="accept" [suggest]="suggest" />
 *     of receiving it.</p>
 *
 * One rule holds it together: a term only moves forward. The highest version seen is what stands.
 *
 *   yours     The other side suggested it. Accept it, or suggest something else.
 *   waiting   This side suggested it. It can still be changed.
 *   sending   The words stay as they were pressed, until a newer version says what came of it.
 *   refused   The server handed back the same version: it heard the answer and changed nothing.
 *   agreed    The words both sides settled, and who and when. Only a newer version opens it again.
 *
 * An answer is always to the version on screen. Your server refuses one to an older version by
 * handing back the term as it stands now, and the part says that it changed.
 *
 * It can stand in a paragraph on a page made on the server: only words that belong in a sentence
 * are there until someone opens it.
 */
@Component({
  selector: 'primal-open-term',
  imports: [PrimalAlert, PrimalButton, PrimalControl, PrimalField],
  host: {
    class: 'pr-open-term',
    '[attr.data-state]': 'state()',
  },
  template: `
    <span #said class="pr-open-term-value" (pointerdown)="down()" (click)="pressed($event, true)">
      @if (state() !== 'agreed' && before(); as was) {
        <span class="pr-visually-hidden">{{ words().termBefore }}:&ngsp;</span><del><bdi [class.pr-open-term-short]="short(was)">{{ was }}</bdi></del>&ngsp;<span class="pr-visually-hidden">{{ words().termSuggested }}:&ngsp;</span>
      }
      <bdi [class.pr-open-term-short]="short(value())">{{ value() || words().termBlank }}</bdi>
    </span>&nbsp;<button #turn type="button" class="pr-open-term-turn" aria-haspopup="dialog" [attr.aria-expanded]="open()" [attr.aria-controls]="layerId" (pointerdown)="down()" (click)="pressed($event)">
      <span [class.pr-visually-hidden]="state() === 'agreed'">{{ chip() }}</span><span class="pr-visually-hidden">: {{ shown().name }}</span>
    </button>
    <span #layer class="pr-layer pr-open-term-layer" popover="auto" role="dialog" [id]="layerId" [attr.aria-labelledby]="nameId" (toggle)="toggled($event)">
      @if (made()) {
        <p class="pr-open-term-name" [id]="nameId">{{ shown().name }}</p>
        @if (change(); as how) {
          <primal-alert tone="warning" [title]="words().termChanged" [live]="true"><p>{{ how === 'meanwhile' ? words().termChangedMeanwhile : words().termChangedHelp }}</p></primal-alert>
        }
        @if (problem(); as sent) {
          <primal-alert tone="danger" [title]="sent.refused ? words().termRefused : words().decisionFailed" [live]="true"><p>{{ sent.refused ? words().termRefusedHelp : words().termFailedHelp(sent.value) }}</p></primal-alert>
        }
        <div class="pr-open-term-stand" tabindex="-1">
          <dl class="pr-details">
            <dt>{{ state() === 'agreed' ? words().termAgreed : words().termSuggested }}</dt>
            <dd><bdi>{{ value() || words().termBlank }}</bdi></dd>
            @if (before(); as was) {
              <dt>{{ words().termBefore }}</dt>
              <dd><bdi>{{ was }}</bdi></dd>
            }
          </dl>
          @if (value() && suggester(); as name) {
            <p class="pr-open-term-by">{{ words().suggestedBy(name, when(shown().at)) }}</p>
          }
          @if (shown().agreed; as agreed) {
            <p class="pr-status" data-state="positive"><span>{{ agreed.by ? words().acceptedBy(agreed.by, when(agreed.at)) : when(agreed.at) }}</span></p>
          } @else if (state() === 'waiting') {
            <p class="pr-status" data-state="neutral"><span>{{ words().waitingFor(other()) }}</span></p>
          }
        </div>
        @if (writing()) {
          <primal-field [label]="words().suggestQuestion" [description]="hint()" [optional]="false">
            <textarea [primalControl]="error()" [rows]="rows()" [attr.inputmode]="inputMode()" [readOnly]="sending()" [value]="draft() ?? ''" (input)="typed($any($event.target).value)" (keydown)="keyed($event)"></textarea>
          </primal-field>
          <div class="pr-open-term-actions">
            <!-- primal-ok disabled-says-why: held for a moment after a change, and the change is said above it -->
            <button primalButton type="button" emphasis="primary" class="pr-open-term-send" [busy]="sending()" [attr.aria-disabled]="held() ? 'true' : null" (click)="sendSuggestion()">{{ words().sendSuggestion(short(ready())) }}</button>
            <!-- primal-ok disabled-says-why: the button beside it is working -->
            <button primalButton type="button" emphasis="quiet" [attr.aria-disabled]="sending() ? 'true' : null" (click)="stopWriting($event)">{{ words().keepSuggestion }}</button>
          </div>
        } @else if (state() === 'yours' || state() === 'waiting') {
          <div class="pr-open-term-actions">
            @if (state() === 'yours' && value()) {
              <!-- primal-ok disabled-says-why: held for a moment after a change, and the change is said above it -->
              <button primalButton type="button" emphasis="primary" [busy]="sending()" [attr.aria-disabled]="held() ? 'true' : null" [run]="sendAccept">{{ words().acceptTerm(short(value())) }}</button>
            }
            <!-- primal-ok disabled-says-why: held for a moment after a change, or the button beside it is working -->
            <button primalButton type="button" class="pr-open-term-other" [attr.aria-disabled]="sending() || held() ? 'true' : null" (click)="startWriting($event)">{{ !value() ? words().suggestFirst : state() === 'yours' ? words().suggestOther : words().changeSuggestion }}</button>
          </div>
        }
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalOpenTerm {
  private readonly preferences = inject(PrimalPreferences);
  protected readonly words = this.preferences.words;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly announcer = inject(PrimalAnnouncer);
  private readonly turnButton = viewChild.required<ElementRef<HTMLElement>>('turn');
  private readonly saidWords = viewChild.required<ElementRef<HTMLElement>>('said');
  private readonly layer = viewChild.required<ElementRef<HTMLElement>>('layer');

  /** The term as your app has it. Keep it current: the other side answers while the page is open. */
  readonly term = input.required<PrimalTerm>();
  /** A newer version that came back from an answer given here, for [(term)]. */
  readonly termChange = output<PrimalTerm>();
  /** The side this person answers for, as in the term's `side`. Null for someone who only looks on. */
  readonly side = input.required<string | null>();
  /** The other side's name, for "Waiting for an answer from Dana". */
  readonly other = input.required<string>();
  /**
   * Accepts the term exactly as handed over, and hands back the term as your server has it now: the same version when it refuses,
   * and the part says that the answer wasn't taken. Reject only when you can't tell.
   */
  readonly accept = input.required<(seen: PrimalTerm) => Promise<PrimalTerm>>();
  /** Suggests these exact words in place of the term handed over, and hands back the term as your server has it now. */
  readonly suggest = input.required<(value: string, seen: PrimalTerm) => Promise<PrimalTerm>>();
  /**
   * Turns what someone typed into the exact words to suggest, or says what is wrong: "60" becomes
   * "60 days". The button shows those words before they are sent. Without it, the words stand as typed.
   * It helps the person; your server checks the value too.
   */
  readonly check = input<(typed: string) => PrimalTermCheck>();
  /** What to write, under the question, before anyone gets it wrong: "A number of days, from 1 to 120." */
  readonly hint = input<string>();
  /** Which keys a phone shows: "numeric" for days, "decimal" for a price. */
  readonly inputMode = input<'text' | 'numeric' | 'decimal'>('text');

  protected readonly layerId = primalLayerId('open-term');
  protected readonly nameId = `${this.layerId}-name`;

  /** The newest version seen of each term, from the app or from an answer. */
  private readonly known = signal<Readonly<Record<string, PrimalTerm>>>({});
  /** Who answers what: another side, or another term, is another matter. Everything a person does here is kept under it. */
  private readonly key = computed(() => JSON.stringify([this.side(), this.term().id]));
  private readonly flights = signal<Readonly<Record<string, Flight>>>({});
  /** Answers nobody confirmed, or that were refused, until a newer version says what came of them. */
  private readonly unconfirmed = signal<Readonly<Record<string, Flight>>>({});

  /** What stands: the highest version seen. On a tie the app's own data goes first. */
  private readonly latest = computed(() => {
    const app = this.term();
    const known = this.known()[app.id];
    return known && versionOf(known) > versionOf(app) ? known : app;
  });
  private readonly flight = computed<Flight | undefined>(() => {
    const now = this.latest();
    const flight = this.flights()[this.key()];
    return flight && versionOf(now) <= versionOf(flight.seen) ? flight : undefined;
  });
  protected readonly sending = computed(() => !!this.flight());
  protected readonly shown = computed(() => this.flight()?.seen ?? this.latest());
  protected readonly problem = computed(() => (this.sending() ? undefined : this.unconfirmed()[this.key()]));

  protected readonly value = computed(() => tidy(this.shown().value));
  protected readonly before = computed(() => {
    const was = tidy(this.shown().was);
    return was && was !== this.value() ? was : null;
  });
  protected readonly state = computed<'yours' | 'waiting' | 'open' | 'agreed'>(() => {
    const term = this.shown();
    if (term.agreed) return 'agreed';
    if (this.side() === null) return 'open';
    // Nobody has suggested anything yet, so either side may.
    return this.value() && term.side === this.side() ? 'waiting' : 'yours';
  });
  protected readonly chip = computed(() => {
    const words = this.words();
    if (this.sending()) return words.termSending;
    // Refused, nothing is unknown: whose turn it is still stands.
    if (this.problem() && !this.problem()!.refused) return words.termNotConfirmed;
    return { yours: words.termYours, waiting: words.termWaiting, open: words.termOpen, agreed: words.termAgreed }[this.state()];
  });
  /** Who suggested it. When the server sent no name, the other side's; nothing for this one's. */
  protected readonly suggester = computed(() => this.shown().by || (this.shown().side === this.side() ? null : this.other()));

  protected readonly open = signal(false);
  /** Its content is made the first time it opens: before that there is none in the sentence. */
  protected readonly made = signal(false);
  protected readonly held = signal(false);
  /** It changed while the person was looking, or while their answer was on its way. */
  protected readonly change = signal<'changed' | 'meanwhile' | null>(null);

  // What someone has begun to write belongs to the term and their side, and stays behind with them.
  protected readonly writing = linkedSignal({ source: this.key, computation: () => false });
  protected readonly draft = linkedSignal<string, string | null>({ source: this.key, computation: () => null });
  private readonly tried = linkedSignal({ source: this.key, computation: () => false });

  private readonly checked = computed<PrimalTermCheck>(() => {
    const typed = tidy(this.draft());
    if (!typed) return { problem: this.words().suggestionMissing };
    const result = this.check()?.(typed) ?? { value: typed };
    if ('problem' in result) return result;
    const value = tidy(result.value);
    if (!value) return { problem: this.words().suggestionMissing };
    return value === this.value() ? { problem: this.words().suggestionSame } : { value };
  });
  /** The exact words that would be sent, once they can be. */
  protected readonly ready = computed(() => {
    const checked = this.checked();
    return 'value' in checked ? checked.value : null;
  });
  protected readonly error = computed(() => {
    const checked = this.checked();
    return this.tried() && 'problem' in checked ? checked.problem : null;
  });

  /** Room for a long value, such as what is included, without scrolling in one line. */
  protected readonly rows = computed(() => Math.min(5, Math.ceil((this.draft()?.length || 1) / 34)));

  private gone = false;
  /** Whether it was open when the pointer came down on its words or button. */
  private openAtDown = false;
  private holding?: ReturnType<typeof setTimeout>;
  /** Until when Enter in the field may still be the second press of the one that opened it. */
  private enterFrom = 0;
  private place?: () => void;
  private stopPlacing?: () => void;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.holding);
      this.stopPlacing?.();
    });
    effect(() => {
      const term = this.term();
      untracked(() => this.learn(term));
    });
    let last: { readonly key: string; readonly words: string } | undefined;
    effect(() => {
      const now = this.latest();
      const key = this.key();
      const flight = this.flights()[key];
      // Still on its way: the words stay as they were pressed.
      if (this.flight()) return;
      untracked(() => {
        const before = last;
        last = { key, words: wordsOf(now) };
        if (flight) this.flights.update((all) => without(all, key));
        if (before && before.key !== key) {
          this.change.set(null);
          this.hide();
          return;
        }
        const lost = this.unconfirmed()[key];
        const answer = flight ?? (lost && versionOf(now) > versionOf(lost.seen) ? lost : undefined);
        if (before && (answer || before.words !== last.words)) this.moved(now, answer);
      });
    });
    if (isDevMode()) {
      const versions = new Map<string, string>();
      effect(() => {
        const term = this.term();
        const said = `primal-open-term "${term.id}"`;
        if (!Number.isFinite(Number(term.version ?? NaN))) console.error(`${said}: it has no version, so an old answer can't be told from a new one. Count one up on your server with every change.`);
        else {
          const key = `${term.id} ${versionOf(term)}`;
          if ((versions.get(key) ?? wordsOf(term)) !== wordsOf(term)) console.warn(`${said}: it says something else, and its version is still ${term.version}. Count one up on your server with every change.`);
          versions.set(key, wordsOf(term));
        }
        if (!String(term.clause ?? '').includes('…')) console.warn(`${said}: its clause has no … where the value goes. Write the whole sentence: "The client pays each invoice within … of receiving it."`);
      });
    }
  }

  protected short(value: string | null): string | null {
    return value !== null && value.length <= ON_BUTTON ? value : null;
  }

  protected when(at: Date | string | number): string {
    return primalWhen(at, this.preferences);
  }

  private learn(term: PrimalTerm): void {
    const known = this.known()[term.id];
    if (known !== term && !(known && versionOf(known) > versionOf(term))) this.known.update((all) => ({ ...all, [term.id]: term }));
  }

  /** Something newer stands now. `answer` is what this person had sent, when there was something. */
  private moved(now: PrimalTerm, answer: Flight | undefined): void {
    const landed = !!answer && (answer.value === null ? !!now.agreed && tidy(now.value) === tidy(answer.seen.value) && now.clause === answer.seen.clause : tidy(now.value) === answer.value && (now.side === this.side() || !!now.agreed));
    this.unconfirmed.update((all) => without(all, this.key()));
    if (landed) {
      this.change.set(null);
      this.draft.set(null);
    } else {
      this.change.set(answer ? 'meanwhile' : this.open() ? 'changed' : null);
      // The buttons now belong to something nobody has read yet.
      this.held.set(true);
      clearTimeout(this.holding);
      this.holding = setTimeout(() => this.held.set(false), HOLD);
    }
    if (answer || now.agreed) this.writing.set(false);
    // Someone writing keeps their place and hears it; anyone else in it is taken to the new words.
    const active = document.activeElement;
    if (active && this.layer().nativeElement.contains(active)) {
      if (!this.writing() || active.tagName === 'BUTTON') this.focus('.pr-open-term-stand');
      return;
    }
    const words = this.words();
    const value = tidy(now.value) || words.termBlank;
    this.announcer.announce(`${now.name}: ${now.agreed ? words.termAgreed : words.termSuggested}, ${value}. ${this.chip()}.`);
  }

  protected readonly sendAccept = () => this.send(null, (seen) => this.accept()(seen));

  protected sendSuggestion(): void {
    if (this.sending() || this.held()) return;
    const value = this.ready();
    if (value === null) {
      this.tried.set(true);
      this.focus('textarea');
      return;
    }
    void this.send(value, (seen) => this.suggest()(value, seen));
  }

  private async send(value: string | null, answer: (seen: PrimalTerm) => Promise<PrimalTerm>): Promise<void> {
    const seen = this.shown();
    const { id } = seen;
    const key = this.key();
    if (this.flights()[key]) return;
    const flight: Flight = { seen, value };
    this.change.set(null);
    this.unconfirmed.update((all) => without(all, key));
    this.flights.update((all) => ({ ...all, [key]: flight }));
    let now: PrimalTerm | null = null;
    try {
      now = await answer(seen);
    } catch {
      // Not confirmed: said below.
    }
    if (this.gone) return;
    const counts = !!now && now.id === id && Number.isFinite(Number(now.version ?? NaN)) && typeof now.value === 'string';
    if (now && !counts && isDevMode()) console.error(`primal-open-term "${id}": the answer came back without this term's id, version and value, so nobody can tell what stands. Hand back the whole term.`);
    const here = this.key() === key;
    if (counts) {
      const newer = versionOf(now!) > versionOf(this.known()[id] ?? seen);
      this.learn(now!);
      if (newer && this.term().id === id) this.termChange.emit(now!);
    }
    // Data that came first has already said what stands.
    if (this.flights()[key] !== flight) return;
    // A newer version is told where the words change.
    if (versionOf(this.known()[id] ?? seen) > versionOf(seen)) {
      if (!here) this.flights.update((all) => without(all, key));
      return;
    }
    // The same version says that nothing changed; an older one is only behind.
    const refused = counts && versionOf(now!) === versionOf(seen);
    this.flights.update((all) => without(all, key));
    this.unconfirmed.update((all) => ({ ...all, [key]: { ...flight, refused } }));
    if (!here || !this.open()) this.announcer.announce(`${seen.name}: ${refused ? this.words().termRefused : this.words().decisionFailed}`);
  }

  protected startWriting(pressed?: MouseEvent): void {
    const from = pressed?.detail ? (pressed.currentTarget as HTMLElement).getBoundingClientRect() : null;
    if (this.draft() === null) this.draft.set(this.value());
    this.tried.set(false);
    this.change.set(null);
    this.writing.set(true);
    afterNextRender(
      () => {
        const field = this.host.querySelector('textarea');
        field?.focus();
        field?.select();
        this.enterFrom = performance.now() + HOLD;
      },
      { injector: this.injector },
    );
    // "Send Suggestion" may stand now where this button was, with words kept from before.
    if (from) this.settle(from);
  }

  /** Back to the answers. What was typed is kept. */
  protected stopWriting(pressed?: MouseEvent): void {
    if (this.sending()) return;
    const from = pressed?.detail ? (pressed.currentTarget as HTMLElement).getBoundingClientRect() : null;
    if (tidy(this.draft()) === this.value()) this.draft.set(null);
    this.writing.set(false);
    this.focus('.pr-open-term-other');
    // "Accept" may stand now where "Go Back" was.
    if (from) this.settle(from);
  }

  protected typed(words: string): void {
    this.draft.set(words);
    this.tried.set(false);
    // Whoever types is there: Enter is theirs, and so is the next press.
    this.enterFrom = 0;
    primalSettled(this.layer().nativeElement);
  }

  protected keyed(event: KeyboardEvent): void {
    // While a word is being composed, Enter and Escape are for the keyboard, not for us.
    if (event.isComposing) return;
    // The second Enter or space on the button that opened the field: it would send words nobody has looked at again, or write over them.
    if ((event.key === 'Enter' || event.key === ' ') && event.timeStamp < this.enterFrom) {
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.stopWriting();
    } else if (event.key === 'Enter') {
      // The words stand in a sentence, so there are no new lines in them.
      event.preventDefault();
      if (!event.repeat) this.sendSuggestion();
    }
  }

  protected down(): void {
    this.openAtDown = this.open();
  }

  protected pressed(event: MouseEvent, onWords = false): void {
    // A pointer that comes down outside the layer closes it by itself; the click after it must not open it again.
    const closing = this.openAtDown;
    this.openAtDown = false;
    // Someone selecting the words to copy them isn't asking for anything.
    if (onWords && !document.getSelection()?.isCollapsed) return;
    if (closing || this.open()) this.hide();
    else this.show(!event.detail ? null : onWords ? this.saidWords().nativeElement : this.turnButton().nativeElement);
  }

  private show(pressed: HTMLElement | null): void {
    this.made.set(true);
    afterNextRender(
      () => {
        const layer = this.layer().nativeElement;
        // The ring is for the keyboard.
        const quietly: FocusOptions & { focusVisible?: boolean } = pressed ? { preventScroll: true, focusVisible: false } : { preventScroll: true };
        // Closing goes back to where the focus was: here, also when the words were pressed, or in Safari, which doesn't focus a pressed button.
        this.turnButton().nativeElement.focus(quietly);
        if (!layer.matches(':popover-open')) layer.showPopover();
        const place = () => primalPlace(this.turnButton().nativeElement, layer);
        const watch = new AbortController();
        window.addEventListener('resize', place, { signal: watch.signal });
        window.addEventListener('scroll', place, { signal: watch.signal, capture: true });
        // The sentence and the answers both change size while it is open.
        const sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(place);
        for (const el of [layer, this.host.parentElement]) if (el) sizes?.observe(el);
        this.stopPlacing?.();
        this.stopPlacing = () => (watch.abort(), sizes?.disconnect());
        this.place = place;
        place();
        primalSettle(layer, pressed);
        // Never on a button: a second press on the way in would answer.
        if (this.writing()) {
          layer.querySelector('textarea')?.focus({ preventScroll: true });
          this.enterFrom = performance.now() + HOLD;
        } else layer.querySelector<HTMLElement>('.pr-open-term-stand')?.focus(quietly);
      },
      { injector: this.injector },
    );
  }

  /** Once its new content is there and it stands where it will: a second press at `from` waits. */
  private settle(from: DOMRect): void {
    afterNextRender(
      () => {
        if (!this.open()) return;
        this.place?.();
        primalSettle(this.layer().nativeElement, from);
      },
      { injector: this.injector },
    );
  }

  private hide(): void {
    const layer = this.layer().nativeElement;
    if (this.open() && layer.matches(':popover-open')) layer.hidePopover();
  }

  protected toggled(event: Event): void {
    const open = (event as ToggleEvent).newState === 'open';
    this.open.set(open);
    if (open) return;
    this.change.set(null);
    this.stopPlacing?.();
    if (this.layer().nativeElement.contains(document.activeElement)) this.turnButton().nativeElement.focus();
  }

  private focus(selector: string): void {
    afterNextRender(() => this.open() && this.host.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }), { injector: this.injector });
  }
}
