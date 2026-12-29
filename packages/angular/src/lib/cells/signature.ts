import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, isDevMode, output, signal, untracked } from '@angular/core';
import { PrimalButton } from '../actions/button';
import { PrimalAnnouncer } from '../behaviour/announcer';
import { PrimalAlert } from '../feedback/alert';
import { PrimalPreferences } from '../preferences';
import { PRIMAL_INK, primalInk, primalInkAdd, primalInkLength } from './ink';
import { primalWhen } from './when';

/** What someone signed with: a line drawn by hand, or their name as they typed it. */
export type PrimalMark =
  /** An SVG path in a box 900 wide and 300 high, of whole numbers and M, Q and L only. */
  | { readonly how: 'drawn'; readonly path: string }
  | { readonly how: 'typed'; readonly name: string };

/** A signature, as your server recorded it. */
export interface PrimalSigned {
  /** What they drew or typed. */
  readonly mark: PrimalMark;
  /** When your server took it: a Date, or what your server sends for one (an ISO string, or milliseconds). */
  readonly at: Date | string | number;
}

/** One person's place to sign, as your server has it. */
export interface PrimalSignatureLine {
  /** Its own id, never used for another person or document. */
  readonly id: string;
  /** The version of the words being signed. It goes up with every change to them, and only then. */
  readonly version: number;
  /** What is being signed, by name: "Website agreement". */
  readonly document: string;
  /** What the person says by signing, in a sentence: "I agree to this agreement as written above." */
  readonly statement: string;
  /** Who signs here, by name. */
  readonly signer: string;
  /** Their signature under this version, or null while there is none. */
  readonly signed: PrimalSigned | null;
}

/** A signature on its way: the line as it stood on screen. */
interface Flight {
  /** The server heard it and signed nothing. Without it, nobody knows. */
  readonly refused?: boolean;
  readonly seen: PrimalSignatureLine;
}

/** What someone has drawn and typed, and which of the two is on screen. */
interface Draft {
  readonly typing: boolean;
  readonly name: string;
  /** Each stroke is its points, x then y. */
  readonly strokes: readonly (readonly number[])[];
}
/** Whether Angular saved this event from before the page was ready, and only plays it again now. The browser's own phases end at 3. */
const replayed = (event: Event) => event.eventPhase > 3;
const EMPTY: Draft = { typing: false, name: '', strokes: [] };

/** How long signing waits after the document changes under someone, so a press already on its way doesn't sign it. */
const HOLD = 1000;
/** The longest document name the button still says in full. */
const ON_BUTTON = 28;
/** The longest name someone can type. */
const LONGEST = 80;
const tidy = (words: unknown) => String(words ?? '').replace(/\s+/g, ' ').trim();
const versionOf = (line: PrimalSignatureLine) => {
  const version = Number(line.version ?? NaN);
  return Number.isFinite(version) ? version : 0;
};
/** Whether `a` stands over `b`: newer words, or the same words and now signed. */
const over = (a: PrimalSignatureLine, b: PrimalSignatureLine) => versionOf(a) > versionOf(b) || (versionOf(a) === versionOf(b) && !!a.signed && !b.signed);
const without = <T>(all: Readonly<Record<string, T>>, id: string): Readonly<Record<string, T>> => {
  const { [id]: _, ...rest } = all;
  return rest;
};

/**
 * A cell: one person's place to sign, from the empty line to the record. They draw with a finger, a
 * pen or the mouse, or type their name, which works from the keyboard. The button names what they
 * sign. Then the line says how and when it was signed.
 *
 *   <primal-signature [(line)]="ada" [wordsVersion]="agreement().version" [sign]="sign" />      this person signs here
 *   <primal-signature [line]="dana()" [wordsVersion]="agreement().version" />                   someone else does
 *
 * One rule holds it together: a line only moves forward. Newer words stand over older ones, and
 * signed stands over unsigned for the same words. And it signs only while the words on the page are
 * the line's own: an answer can bring a newer line before your page has the newer words.
 *
 *   yours     Theirs to sign. What they draw or type stays theirs until they press.
 *   waiting   Someone else's.
 *   sending   It stays as it was pressed, until your server says what came of it.
 *   refused   The server handed back the same words, unsigned: it heard, and signed nothing.
 *   signed    What they drew or typed, how and when. Only newer words open it again.
 *
 * It draws a signature and shows your record of it. Who signed, what the words were, and that
 * neither changes afterwards, is for your server to know and keep.
 */
@Component({
  selector: 'primal-signature',
  imports: [PrimalAlert, PrimalButton],
  host: {
    class: 'pr-signature',
    role: 'group',
    '[attr.aria-label]': 'words().signatureOf(shown().signer)',
    '[attr.data-state]': 'state()',
  },
  template: `
    <p class="pr-signature-statement">{{ shown().statement }}</p>
    <div class="pr-signature-line" tabindex="-1">
      @if (state() === 'signed') {
        @if (typed(); as name) {
          <bdi class="pr-signature-typed">{{ name }}</bdi>
        } @else if (drawn(); as path) {
          <svg class="pr-signature-ink" [attr.viewBox]="box" role="img" [attr.aria-label]="words().signatureDrawn"><path [attr.d]="path" /></svg>
        }
      } @else if (state() === 'yours') {
        @if (typing()) {
          <!-- A long name goes on to the next line, so all of what is signed is in sight. The copy behind the field gives it its height. -->
          <label class="pr-signature-field">
            <span class="pr-signature-typed" dir="auto" aria-hidden="true">{{ name() }}&#8203;</span>
            <textarea class="pr-signature-typed" rows="1" autocomplete="name" autocapitalize="words" enterkeyhint="done" spellcheck="false" dir="auto" [attr.maxlength]="longest" [attr.aria-label]="words().signatureName" [readOnly]="sending()" [value]="name()" (input)="write($any($event.target))" (keydown.enter)="$event.preventDefault()"></textarea>
          </label>
        } @else {
          <!-- A press here is only ever a line. Left alone, Chromium takes a fast stroke for a flick of the page and swallows the next tap, on Sign,
               and WebKit drags what is selected somewhere on the page, and the line stops. -->
          <svg class="pr-signature-ink pr-signature-pad" [attr.viewBox]="box" role="img" [attr.aria-label]="strokes().length ? words().signatureDrawn : words().signaturePad"
            (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)" (pointercancel)="up($event)" (touchstart)="only($event)" (mousedown)="only($event)" (dragstart)="only($event)"><path [attr.d]="path()" /></svg>
          @if (!strokes().length) {
            <span class="pr-signature-hint" aria-hidden="true">{{ words().signatureHint }}</span>
          }
        }
      }
    </div>
    <p class="pr-signature-name"><bdi>{{ shown().signer }}</bdi></p>
    @if (state() === 'signed') {
      <p class="pr-status" data-state="positive"><span>{{ words().signedHow(how(), when()) }}</span></p>
      @if (apart()) {
        <primal-alert tone="warning" [title]="words().signedOther" [live]="true"><p>{{ words().signedOtherHelp }}</p></primal-alert>
      }
    } @else if (state() === 'waiting') {
      <p class="pr-status" data-state="neutral"><span>{{ words().waitingToSign(shown().signer) }}</span></p>
    } @else {
      <div class="pr-signature-actions">
        <button primalButton type="button" emphasis="primary" class="pr-signature-sign" [busy]="sending()" [unavailable]="missing()" [run]="send" (click)="pressed($event)">{{ words().signDocument(title()) }}</button>
        <button primalButton type="button" emphasis="quiet" class="pr-signature-other" [unavailable]="sending() ? words().signSending : null" (click)="swap($event)">{{ typing() ? words().signByHand : words().signByTyping }}</button>
        <!-- Its room is always kept, so that nothing after it moves. -->
        <button primalButton type="button" emphasis="quiet" class="pr-signature-clear" [attr.data-empty]="typing() || !strokes().length ? '' : null" [unavailable]="sending() ? words().signSending : null" (click)="clear()">{{ words().clearSignature }}</button>
      </div>
      <!-- Under the buttons, so that nothing moves to where someone is about to press. -->
      @if (!sending() && apart(); as which) {
        <primal-alert tone="warning" [title]="words().signChanged" [live]="true"><p>{{ which === 'words' ? words().signWordsBehind : words().signLineBehind }}</p></primal-alert>
      } @else if (change(); as how) {
        <primal-alert tone="warning" [title]="words().signChanged" [live]="true"><p>{{ how === 'meanwhile' ? words().signChangedMeanwhile : words().signChangedHelp }}</p></primal-alert>
      }
      @if (problem(); as sent) {
        <primal-alert tone="danger" [title]="sent.refused ? words().signRefused : words().signFailed" [live]="true"><p>{{ sent.refused ? words().signRefusedHelp : words().signFailedHelp }}</p></primal-alert>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalSignature {
  private readonly preferences = inject(PrimalPreferences);
  protected readonly words = this.preferences.words;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly announcer = inject(PrimalAnnouncer);
  private readonly view = inject(ChangeDetectorRef);

  /** The line as your app has it. Keep it current: the words can change, and others sign, while the page is open. */
  readonly line = input.required<PrimalSignatureLine>();
  /**
   * The version of the words this page shows: the ones being signed. Take it from the data the words themselves come from, never from the
   * line. While it isn't the line's version, nothing can be signed here.
   */
  readonly wordsVersion = input.required<number>();
  /** The line that came back from signing here, for [(line)]. */
  readonly lineChange = output<PrimalSignatureLine>();
  /**
   * Signs the line exactly as handed over, and hands back the line as your server has it now: unsigned, with the same version, when it
   * refuses, and the part says that nothing was signed. Reject only when you can't tell. Give it only to the person who signs here:
   * without it, the line can be read and not signed.
   */
  readonly sign = input<((mark: PrimalMark, seen: PrimalSignatureLine) => Promise<PrimalSignatureLine>) | null>();

  protected readonly box = `0 0 ${PRIMAL_INK.width} ${PRIMAL_INK.height}`;
  protected readonly longest = LONGEST;

  /** The furthest each line has come, from the app or from an answer. */
  private readonly known = signal<Readonly<Record<string, PrimalSignatureLine>>>({});
  /** What a person draws, types and sends belongs to this line, and to someone who may sign it. */
  private readonly key = computed(() => JSON.stringify([!!this.sign(), this.line().id]));
  private readonly flights = signal<Readonly<Record<string, Flight>>>({});
  /** Signatures nobody confirmed, or that were refused, until something newer says what came of them. */
  private readonly unconfirmed = signal<Readonly<Record<string, Flight>>>({});

  /** What stands. On a tie the app's own data goes first. */
  private readonly latest = computed(() => {
    const app = this.line();
    const known = this.known()[app.id];
    return known && over(known, app) ? known : app;
  });
  private readonly flight = computed<Flight | undefined>(() => {
    const flight = this.flights()[this.key()];
    return flight && !over(this.latest(), flight.seen) ? flight : undefined;
  });
  protected readonly sending = computed(() => !!this.flight());
  protected readonly shown = computed(() => this.flight()?.seen ?? this.latest());
  protected readonly problem = computed(() => (this.sending() ? undefined : this.unconfirmed()[this.key()]));
  protected readonly state = computed<'yours' | 'waiting' | 'signed'>(() => (this.shown().signed ? 'signed' : this.sign() ? 'yours' : 'waiting'));

  /** What is behind when the words on the page aren't the ones this line is about: the words, or the line. */
  protected readonly apart = computed<'words' | 'line' | null>(() => {
    const line = versionOf(this.shown());
    const words = Number(this.wordsVersion() ?? NaN);
    return line === words ? null : line < words ? 'line' : 'words';
  });

  private readonly mark = computed(() => this.shown().signed?.mark as Partial<{ how: string; path: string; name: string }> | undefined);
  protected readonly typed = computed(() => (this.mark()?.how === 'typed' ? tidy(this.mark()!.name) : ''));
  protected readonly drawn = computed(() => (this.mark()?.how === 'drawn' ? this.mark()!.path : ''));
  protected readonly how = computed(() => (this.typed() ? 'typed' : this.drawn() ? 'drawn' : null));
  protected readonly when = computed(() => primalWhen(this.shown().signed?.at, this.preferences, true));
  protected readonly title = computed(() => {
    const title = tidy(this.shown().document);
    return title && title.length <= ON_BUTTON ? title : null;
  });

  /** What someone has drawn or typed stays with its line, and is there when they come back to it. */
  private readonly drafts = signal<Readonly<Record<string, Draft>>>({});
  private readonly draft = computed(() => this.drafts()[this.key()] ?? EMPTY);
  protected readonly typing = computed(() => this.draft().typing);
  protected readonly name = computed(() => this.draft().name);
  protected readonly strokes = computed(() => this.draft().strokes);
  protected readonly path = computed(() => primalInk(this.strokes()));

  private readonly held = signal(false);
  /** The words changed while the person was looking, or while their signature was on its way. */
  protected readonly change = signal<'changed' | 'meanwhile' | null>(null);
  /** Why it can't be signed yet. */
  protected readonly missing = computed(() => {
    const words = this.words();
    if (this.sending()) return null;
    const apart = this.apart();
    if (apart) return apart === 'words' ? words.signWordsBehind : words.signLineBehind;
    if (this.held()) return words.signChangedHelp;
    if (this.typing()) return tidy(this.name()) ? null : words.nameMissing;
    // A dot or a slip of the finger isn't a signature.
    return primalInkLength(this.strokes()) >= PRIMAL_INK.least ? null : words.signatureMissing;
  });

  private gone = false;
  private holding?: ReturnType<typeof setTimeout>;
  /** The pointer that is drawing. A second finger, or the side of a hand, draws nothing. */
  private pen: number | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.holding);
    });
    effect(() => {
      const line = this.line();
      untracked(() => this.learn(line));
    });
    /** What each line said when it was last on screen. */
    const read = new Map<string, { readonly line: PrimalSignatureLine; readonly apart: boolean }>();
    let last: string | undefined;
    effect(() => {
      const now = this.latest();
      const key = this.key();
      const flight = this.flights()[key];
      const apart = !!this.apart();
      // Still on its way: it stays as it was pressed.
      if (this.flight()) return;
      untracked(() => {
        const before = read.get(key);
        read.set(key, { line: now, apart });
        if (flight) this.flights.update((all) => without(all, key));
        if (last !== undefined && last !== key) {
          this.pen = null;
          this.change.set(null);
          clearTimeout(this.holding);
          this.held.set(false);
        }
        last = key;
        if (before && over(now, before.line)) this.moved(now, !!flight || !!this.unconfirmed()[key]);
        // The words are here now, and nobody has read them yet.
        else if (before?.apart && !apart && !now.signed && this.sign()) this.hold(this.change() ?? 'changed');
      });
    });
    if (isDevMode()) {
      const versions = new Map<string, string>();
      effect(() => {
        const line = this.line();
        const said = `primal-signature "${line.id}"`;
        const words = JSON.stringify([line.document, line.statement, line.signer]);
        if (!Number.isFinite(Number(line.version ?? NaN))) console.error(`${said}: it has no version, so nobody can tell which words were signed. Count one up on your server with every change to them.`);
        else {
          const key = `${line.id} ${versionOf(line)}`;
          if ((versions.get(key) ?? words) !== words) console.warn(`${said}: it says something else, and its version is still ${line.version}. Count one up on your server with every change to the words.`);
          versions.set(key, words);
        }
        if (!tidy(line.statement)) console.warn(`${said}: it has no statement, so the person can't tell what signing means. Write it in a sentence: "I agree to this agreement as written above."`);
      });
    }
  }

  private learn(line: PrimalSignatureLine): void {
    const known = this.known()[line.id];
    if (known !== line && !(known && over(known, line))) this.known.update((all) => ({ ...all, [line.id]: line }));
  }

  /** Other words are on the page: a press already on its way signs nothing. */
  private hold(change: 'changed' | 'meanwhile'): void {
    this.change.set(change);
    this.held.set(true);
    clearTimeout(this.holding);
    this.holding = setTimeout(() => this.held.set(false), HOLD);
  }

  /** Something newer stands now. `sent` when this person had signed what stood before. */
  private moved(now: PrimalSignatureLine, sent: boolean): void {
    this.pen = null;
    this.unconfirmed.update((all) => without(all, this.key()));
    const words = this.words();
    if (!now.signed) {
      // New words. What was drawn or typed stays, and signs nothing until it is pressed again.
      if (!this.sign()) return;
      this.hold(sent ? 'meanwhile' : 'changed');
      return;
    }
    clearTimeout(this.holding);
    this.held.set(false);
    this.change.set(null);
    this.drafts.update((all) => without(all, this.key()));
    this.settle();
    // The button they pressed is gone: they are taken to the record.
    if (this.host.contains(document.activeElement)) this.focus('.pr-signature-line');
    this.announcer.announce(`${now.signer}: ${words.signedHow(this.how(), this.when())}`);
  }

  protected readonly send = async (): Promise<void> => {
    const sign = this.sign();
    const seen = this.shown();
    const key = this.key();
    if (!sign || seen.signed || this.flights()[key] || this.missing()) return;
    const { id } = seen;
    const mark: PrimalMark = this.typing() ? { how: 'typed', name: tidy(this.name()) } : { how: 'drawn', path: this.path() };
    const flight: Flight = { seen };
    this.pen = null;
    this.change.set(null);
    this.unconfirmed.update((all) => without(all, key));
    this.flights.update((all) => ({ ...all, [key]: flight }));
    let now: PrimalSignatureLine | null = null;
    try {
      now = await sign(mark, seen);
    } catch {
      // Not confirmed: said below.
    }
    if (this.gone) return;
    // `signed` has to be said, null included: a reply without it would read as a refusal.
    const counts = !!now && now.id === id && Number.isFinite(Number(now.version ?? NaN)) && (now.signed === null || !!now.signed?.mark);
    if (now && !counts && isDevMode()) console.error(`primal-signature "${id}": the answer came back without this line's id, version and signed, so nobody can tell what stands. Hand back the whole line.`);
    if (counts && now!.signed && versionOf(now!) > versionOf(seen) && isDevMode()) {
      console.error(`primal-signature "${id}": version ${seen.version} was handed over, and version ${now!.version} came back signed, which this person may never have read. On your server, sign nothing when the version handed over isn't the version now.`);
    }
    const here = this.key() === key;
    if (counts) {
      const newer = over(now!, this.known()[id] ?? seen);
      this.learn(now!);
      if (newer && this.line().id === id) this.lineChange.emit(now!);
    }
    // Data that came first has already said what stands.
    if (this.flights()[key] !== flight) return;
    if (over(this.known()[id] ?? seen, seen)) {
      if (!here) this.flights.update((all) => without(all, key));
      return;
    }
    // The same words, unsigned, say that nothing was signed; older ones are only behind.
    const refused = counts && versionOf(now!) === versionOf(seen);
    this.flights.update((all) => without(all, key));
    this.unconfirmed.update((all) => ({ ...all, [key]: { ...flight, refused } }));
    if (!here) this.announcer.announce(`${seen.document}: ${refused ? this.words().signRefused : this.words().signFailed}`);
  };

  /** Where and when a pointer pressed Sign. */
  private press?: { readonly at: DOMRect; readonly until: number };
  protected pressed(event: MouseEvent): void {
    this.press = event.detail ? { at: (event.currentTarget as HTMLElement).getBoundingClientRect(), until: event.timeStamp + HOLD } : undefined;
  }

  /** The button has gone, and what comes after it moved up: the second press of a double click there does nothing. */
  private settle(): void {
    const { press } = this;
    this.press = undefined;
    const left = press ? press.until - performance.now() : 0;
    if (!press || left <= 0) return;
    const { at, until } = press;
    const stop = new AbortController();
    this.host.ownerDocument.addEventListener(
      'click',
      (event) => {
        if (!event.detail || event.timeStamp > until || event.clientX < at.left || event.clientX > at.right || event.clientY < at.top || event.clientY > at.bottom) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      { capture: true, signal: stop.signal },
    );
    setTimeout(() => stop.abort(), left);
  }

  protected clear(): void {
    if (this.sending()) return;
    this.pen = null;
    this.edit({ strokes: [] });
    // The button goes with the drawing.
    this.host.querySelector<HTMLElement>('.pr-signature-other')?.focus({ preventScroll: true });
  }

  protected write(field: HTMLTextAreaElement): void {
    // A name is one line, also when it is pasted, or comes from a keyboard that doesn't say which key was pressed.
    if (/[\r\n]/.test(field.value)) field.value = field.value.replace(/[\r\n]+/g, ' ');
    this.edit({ name: field.value });
  }

  private edit(change: Partial<Draft>): void {
    const key = this.key();
    this.drafts.update((all) => ({ ...all, [key]: { ...(all[key] ?? EMPTY), ...change } }));
  }

  /** Between drawing and typing. What was drawn or typed is kept on both sides. */
  protected swap(pressed: MouseEvent): void {
    // The second press of a double click would only take it back.
    if (this.sending() || pressed.detail > 1) return;
    this.pen = null;
    this.edit({ typing: !this.typing() });
    if (!this.typing()) return;
    // Within the press itself: an iPhone opens its keyboard only then, and no letter is lost to someone fast.
    this.view.detectChanges();
    this.host.querySelector('textarea')?.focus({ preventScroll: true });
  }

  protected down(event: PointerEvent): void {
    // Nobody saw a line from before the page was ready, so none appears later, in the middle of the next one.
    if (replayed(event) || this.sending() || this.pen !== null || !event.isPrimary || event.button !== 0) return;
    const pad = event.currentTarget as Element;
    pad.setPointerCapture(event.pointerId);
    this.pen = event.pointerId;
    this.edit({ strokes: primalInkAdd([...this.strokes(), []], [this.at(event, pad)]) });
  }

  protected move(event: PointerEvent): void {
    if (replayed(event) || event.pointerId !== this.pen || this.sending()) return;
    // Let go where nobody heard it: a line never goes on without a press.
    if (!(event.buttons & 1)) {
      this.pen = null;
      return;
    }
    const pad = event.currentTarget as Element;
    // Every point the pen went through since the last frame, where the browser keeps them.
    const all = event.getCoalescedEvents?.() ?? [];
    const points = (all.length ? all : [event]).map((e) => this.at(e, pad));
    this.edit({ strokes: primalInkAdd(this.strokes(), points) });
  }

  protected up(event: PointerEvent): void {
    if (!replayed(event) && event.pointerId === this.pen) this.pen = null;
  }

  protected only(event: Event): void {
    if (!replayed(event)) event.preventDefault();
  }

  private at(event: PointerEvent, pad: Element): readonly [number, number] {
    const { left, top, width, height } = pad.getBoundingClientRect();
    return [((event.clientX - left) / (width || 1)) * PRIMAL_INK.width, ((event.clientY - top) / (height || 1)) * PRIMAL_INK.height];
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }), { injector: this.injector });
  }
}
