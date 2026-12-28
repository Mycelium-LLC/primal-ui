import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, isDevMode, linkedSignal, output, signal, untracked } from '@angular/core';
import { PrimalButton } from '../actions/button';
import { PrimalAnnouncer } from '../behaviour/announcer';
import { PrimalAvatar } from '../content/content';
import { PrimalAlert } from '../feedback/alert';
import { PrimalControl } from '../forms/control';
import { PrimalField } from '../forms/field';
import { PrimalPreferences } from '../preferences';
import { primalEnglish } from '../words';
import { primalWhen } from './when';

/** One thing the person needs to judge the step: "To", "14 customers". */
export interface PrimalFact {
  /** What it is: "To". */
  readonly name: string;
  /** What it says: "14 customers". */
  readonly value: string;
}

/** The question as the person saw it when they answered. Your server keeps it with the answer. */
export interface PrimalAsked {
  /** Which question it was. */
  readonly request: string;
  /** Who asked. */
  readonly agent: string;
  /** What it said would happen. */
  readonly action: string;
  /** The facts it showed. */
  readonly facts: readonly PrimalFact[];
  /** What it said about undoing, or null for "Can't be undone". */
  readonly undo: string | null;
}

/** How a step an agent asked about was settled, by whom, and what exactly they were asked. */
export interface PrimalDecision {
  /** Withdrawn: the agent no longer needs the step, so nobody has to decide. */
  readonly outcome: 'approved' | 'declined' | 'withdrawn';
  /** The person who decided, by name; for withdrawn, the agent. */
  readonly by: string;
  /** When: a Date, or what your server sends for one (an ISO string, or milliseconds). */
  readonly at: Date | string | number;
  /** What the person wrote when they declined. */
  readonly reason?: string;
  /** The question it answers, as your server kept it: all of it. The record shows these words, whatever the step says by now. */
  readonly asked: PrimalAsked;
}

const OUTCOMES: readonly unknown[] = ['approved', 'declined', 'withdrawn'];
/** How long the buttons wait after the question changes under someone, so a press already on its way doesn't answer it. */
const HOLD = 1000;
/** A label by its letters and digits alone, so "Decline  step!" is still "Decline Step". */
const plain = (label: string) => label.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** What is being decided, without who asks and how long it can be undone. */
const matter = (asked: Partial<PrimalAsked>) => JSON.stringify([asked.request, asked.action, (asked.facts ?? []).map((f) => [f.name, f.value])]);

/**
 * A cell: an agent stops before a step and asks a person. It says what will happen, whether it can
 * be undone, and holds both answers; once settled, it stays as the record of who decided and when.
 * Its edge is dashed while the step is open and solid once it is settled.
 *
 *   <primal-approval request="run-7/send/1" agent="Desk" action="Send 14 overdue reminders"
 *     [facts]="[{ name: 'To', value: '14 customers' }]" [undo]="null" approveLabel="Send Reminders"
 *     [approve]="approve" [decline]="decline" [(decision)]="decision" />
 *
 * One rule holds it together: a question is decided once, in the words it was asked in.
 *
 *   open      The words are the inputs'. When they change, it says so, and the buttons wait a second.
 *   sending   The words stay as they were pressed.
 *   settled   The words are the decision's own. Nothing opens it again: not a new undo time, not new
 *             facts, not data that is behind, and not data that loses the decision, whoever gave it.
 *             The app's decision goes before the one given here.
 *
 * Only another request is another question. An answer to the last one stays with the last one.
 */
@Component({
  selector: 'primal-approval',
  imports: [PrimalAlert, PrimalAvatar, PrimalButton, PrimalControl, PrimalField],
  host: {
    class: 'pr-approval',
    role: 'group',
    '[attr.aria-labelledby]': 'actionId',
    '[attr.data-outcome]': 'settled()?.outcome ?? null',
  },
  template: `
    <p class="pr-approval-from"><span aria-hidden="true"><primal-avatar [name]="shown().agent" kind="agent" size="small" /></span> {{ settled() ? words().askedApproval(shown().agent) : words().asksApproval(shown().agent) }}</p>
    <p class="pr-approval-action" tabindex="-1" [id]="actionId">{{ shown().action }}</p>
    @if (shown().facts?.length) {
      <dl class="pr-details">
        @for (fact of shown().facts; track $index) {
          <dt>{{ fact.name }}</dt>
          <dd>{{ fact.value }}</dd>
        }
      </dl>
    }
    <div class="pr-approval-details"><ng-content /></div>

    @if (lost(); as earlier) {
      <primal-alert tone="danger" [title]="words().earlierAnswerFailed" [live]="true"><p>{{ words().earlierAnswerLost(earlier.action) }}</p></primal-alert>
    }
    @if (settled(); as made) {
      <div class="pr-approval-record" tabindex="-1">
        <p class="pr-status" [attr.data-state]="mark()"><span>{{ record() }}</span></p>
        @if (made.reason) {
          <p class="pr-approval-reason">{{ made.reason }}</p>
        }
      </div>
    } @else {
      <p class="pr-status" [id]="undoId" [attr.data-state]="shown().undo ? 'positive' : 'warning'"><span>{{ shown().undo ? words().canUndo(shown().undo!) : words().cannotUndo }}</span></p>
      @if (notice(); as said) {
        <primal-alert tone="warning" [title]="words().stepChanged" [live]="true"><p>{{ said }}</p></primal-alert>
      }
      @if (problem()) {
        <primal-alert tone="danger" [title]="words().decisionFailed" [live]="true"><p>{{ words().decisionFailedHelp }}</p></primal-alert>
      }
      <!-- Its own buttons for each question: one still busy with the last answer goes with it. -->
      @for (question of [request()]; track question) {
        @if (declining()) {
          <primal-field [label]="words().declineReason(shown().agent)">
            <textarea primalControl rows="2" [value]="reason()" (input)="reason.set($any($event.target).value)" (keydown.escape)="keepDeciding()"></textarea>
          </primal-field>
          <div class="pr-approval-actions">
            <!-- primal-ok disabled-says-why: held for a moment, so a double press on the last button does nothing here -->
            <button primalButton type="button" emphasis="primary" [busy]="sending()" [attr.aria-disabled]="held() ? 'true' : null" [run]="sendDecline">{{ declineLabel() ?? words().decline }}</button>
            <!-- primal-ok disabled-says-why: the button beside it is working -->
            <button primalButton type="button" emphasis="quiet" [attr.aria-disabled]="sending() ? 'true' : null" (click)="keepDeciding()">{{ words().keepDeciding }}</button>
          </div>
        } @else {
          <div class="pr-approval-actions">
            <!-- primal-ok disabled-says-why: held for a moment, so a double press on the last button does nothing here -->
            <button primalButton type="button" emphasis="primary" [attr.aria-describedby]="undoId" [busy]="sending()" [attr.aria-disabled]="held() ? 'true' : null" [run]="sendApprove">{{ goAhead() }}</button>
            <!-- primal-ok disabled-says-why: held for a moment, so a double press on the last button does nothing here -->
            <button primalButton type="button" class="pr-approval-decline" [attr.aria-disabled]="sending() || held() ? 'true' : null" (click)="startDeclining()">{{ declineLabel() ?? words().decline }}</button>
          </div>
        }
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalApproval {
  private readonly preferences = inject(PrimalPreferences);
  protected readonly words = this.preferences.words;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly announcer = inject(PrimalAnnouncer);

  /** This question's id, never used for another. When the step comes to ask for something else, give it a new one. */
  readonly request = input.required<string>();
  /** The name of the agent that asks. */
  readonly agent = input.required<string>();
  /** What will happen, as a verb and an object with its size: "Send 14 overdue reminders". */
  readonly action = input.required<string>();
  /** What the person needs to judge the step. They are part of the question, and the record keeps them. */
  readonly facts = input<readonly PrimalFact[]>([]);
  /** How the step can be undone ("Until 18:00, from Sent"), or null when it can't be. It is always said. */
  readonly undo = input.required<string | null>();
  /**
   * The approving button, worded as the action: "Send Reminders". Your app writes it, never the agent.
   * Left out, empty, or worded like one of the other buttons, it says "Approve Step".
   */
  readonly approveLabel = input<string>();
  /** The declining button. By default "Decline Step", in the chosen language. */
  readonly declineLabel = input<string>();
  /** Lets the step go ahead, and hands back the decision as your server recorded it, with what was asked. Reject when you can't tell. */
  readonly approve = input.required<(asked: PrimalAsked) => Promise<PrimalDecision>>();
  /** Stops the step, with what the person wrote (empty when they wrote nothing), and hands back the decision. */
  readonly decline = input.required<(reason: string, asked: PrimalAsked) => Promise<PrimalDecision>>();
  /** The decision your server recorded: from here, from someone else, or from an earlier visit. It always stands, so never hand over one that isn't recorded yet. */
  readonly decision = input<PrimalDecision | null>(null);
  /** A decision given here, for [(decision)]. */
  readonly decisionChange = output<PrimalDecision>();

  private static next = 0;
  /** While developing: which questions are on the page, to notice two with one id. */
  private static readonly onPage = new Map<PrimalApproval, readonly [request: string, words: string]>();
  private readonly id = `pr-approval-${++PrimalApproval.next}`;
  protected readonly actionId = `${this.id}-action`;
  protected readonly undoId = `${this.id}-undo`;

  /** The question as the inputs have it now. */
  private readonly asks = computed<PrimalAsked>(() => ({ request: this.request(), agent: this.agent(), action: this.action(), facts: this.facts(), undo: this.undo() }));

  /** Decisions given here, and answers on their way, each kept under the question it belongs to. */
  private readonly given = signal<Readonly<Record<string, PrimalDecision>>>({});
  private readonly flights = signal<Readonly<Record<string, PrimalAsked | undefined>>>({});
  /** Decisions the app has shown here, each under its question, so data that loses one doesn't open it again. */
  private readonly seen = signal<Readonly<Record<string, PrimalDecision>>>({});
  /** An answer to an earlier question that never was confirmed. It is said until yet another question comes, or until that answer turns up. */
  private readonly unconfirmed = signal<PrimalAsked | null>(null);
  protected readonly lost = computed(() => {
    const lost = this.unconfirmed();
    if (!lost || lost.request === this.request() || this.given()[lost.request] || this.seen()[lost.request] || this.decision()?.asked?.request === lost.request) return null;
    return lost;
  });
  protected readonly sending = computed(() => !!this.flights()[this.request()]);

  protected readonly settled = computed<PrimalDecision | null>(() => {
    const app = this.decision();
    // A decision to another question isn't one to this. The app may be a step behind.
    if (app && (!app.asked || app.asked.request === this.request())) return app;
    return this.seen()[this.request()] ?? this.given()[this.request()] ?? null;
  });
  /** The words on screen: the decision's own, else those just pressed, else the inputs'. */
  protected readonly shown = computed<PrimalAsked>(() => {
    const asks = this.asks();
    const settled = this.settled();
    if (!settled) return this.flights()[this.request()] ?? asks;
    const asked: Partial<PrimalAsked> | undefined = settled.asked;
    if (!asked) return asks;
    // A server may keep only part of it. The agent and the step still have a name here; facts nobody kept are left out, not made up.
    return { request: asks.request, agent: asked.agent || asks.agent, action: asked.action || asks.action, facts: asked.facts ?? [], undo: asked.undo ?? null };
  });

  // What the person has begun belongs to the question, and stays behind with it.
  protected readonly declining = linkedSignal({ source: this.request, computation: () => false });
  protected readonly reason = linkedSignal({ source: this.request, computation: () => '' });
  protected readonly problem = linkedSignal({ source: this.request, computation: () => false });

  /** The question changed while it was open here; `from` is the one before, when it was another. */
  private readonly change = signal<{ readonly from: string | null } | null>(null);
  protected readonly notice = computed(() => {
    const change = this.change();
    if (!change) return null;
    const words = this.words();
    const given = change.from === null ? undefined : this.given()[change.from];
    if (given) return words.earlierAnswer(given.asked.action, this.recordOf(given));
    const sent = change.from === null ? undefined : this.flights()[change.from];
    return sent ? words.earlierAnswer(sent.action, null) : words.stepChangedHelp;
  });
  protected readonly held = signal(false);

  protected readonly goAhead = computed(() => {
    const words = this.words();
    const label = this.approveLabel()?.trim() ?? '';
    const others = [words.decline, words.keepDeciding, primalEnglish.words.decline, primalEnglish.words.keepDeciding, this.declineLabel() ?? '', ''];
    return others.some((other) => plain(other) === plain(label)) ? words.approve : label;
  });

  protected readonly mark = computed(() => ({ approved: 'positive', declined: 'stopped', withdrawn: 'neutral' })[this.settled()!.outcome]);
  protected readonly record = computed(() => this.recordOf(this.settled()!));

  private gone = false;
  private holding?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.holding);
    });
    effect(() => {
      const app = this.decision();
      const request = this.request();
      if (app && (!app.asked || app.asked.request === request)) untracked(() => this.seen.update((all) => (all[request] === app ? all : { ...all, [request]: app })));
    });
    let last: { asked: PrimalAsked; words: string; settled: boolean } | undefined;
    effect(() => {
      const asked = this.shown();
      const now = { asked, words: JSON.stringify([matter(asked), asked.agent, asked.undo]), settled: !!this.settled() };
      const before = last;
      last = now;
      if (!before) return;
      untracked(() => {
        const another = before.asked.request !== now.asked.request;
        // Said while one new question was here. By the next, it is no longer news.
        if (another && this.unconfirmed()?.request !== before.asked.request) this.unconfirmed.set(null);
        if (now.settled) {
          this.change.set(null);
          if (!before.settled && !another) this.arrived();
        } else if (before.words !== now.words) this.changed(another ? before.asked.request : null);
      });
    });
    if (isDevMode()) {
      effect((onCleanup) => {
        const request = this.request();
        const words = matter(this.asks());
        const here = PrimalApproval.onPage;
        if ([...here].some(([other, [r, w]]) => other !== this && r === request && w !== words)) console.warn(`primal-approval "${request}": two different questions here have this request. Give each its own.`);
        here.set(this, [request, words]);
        onCleanup(() => here.delete(this));
      });
      const requests = new Set<string>();
      effect(() => {
        const request = this.request();
        const app = this.decision();
        requests.add(request);
        // A decision to the question before this one is only data that is a step behind.
        if (app?.asked && !requests.has(app.asked.request)) console.warn(`primal-approval "${request}": [decision] answers "${app.asked.request}", a question that was never here, so this one stays open. If they are the same question, give both the same request.`);
        else if (!app && this.seen()[request]) console.warn(`primal-approval "${request}": its decision is gone from [decision]. The question stays decided. Keep the decision in your data, and hand over only what your server recorded.`);
      });
      effect(() => {
        const settled = this.settled();
        const asked: Partial<PrimalAsked> | undefined = settled?.asked;
        const missing = (['agent', 'action', 'facts', 'undo'] as const).filter((part) => (part === 'undo' ? asked?.undo === undefined : asked?.[part] == null));
        if (settled && !asked) console.warn(`primal-approval "${this.request()}": its decision has no \`asked\`, so the record can't show what was decided. Keep \`asked\` with each answer.`);
        else if (settled && missing.length) console.warn(`primal-approval "${this.request()}": its decision's \`asked\` has no ${missing.join(', ')}, so the record can't show all of what was decided. Keep the whole \`asked\` with each answer.`);
        else if (settled && !this.decision() && matter(settled.asked) !== matter(this.asks())) console.warn(`primal-approval "${this.request()}": the step asks for something else since it was decided. Give the new question a new request.`);
      });
    }
  }

  private recordOf(d: PrimalDecision): string {
    const when = primalWhen(d.at, this.preferences);
    if (d.outcome === 'withdrawn') return this.words().withdrawn(d.by, when);
    return d.outcome === 'approved' ? this.words().approvedBy(d.by, when) : this.words().declinedBy(d.by, when);
  }

  private changed(from: string | null): void {
    this.change.set({ from });
    // The buttons now belong to something nobody has read yet.
    this.held.set(true);
    clearTimeout(this.holding);
    this.holding = setTimeout(() => this.held.set(false), HOLD);
    // Someone writing keeps their place and hears it; someone on a button is taken to the new words.
    const active = document.activeElement;
    if (active && this.host.contains(active) && (from !== null || active.tagName === 'BUTTON')) this.focus('.pr-approval-action');
  }

  private arrived(): void {
    // The buttons are about to go: whoever stood on one lands on the record. Anyone else hears it.
    if (this.host.contains(document.activeElement)) this.focus('.pr-approval-record');
    else this.announcer.announce(`${this.shown().action}. ${this.record()}`);
  }

  protected readonly sendApprove = () => this.send((asked) => this.approve()(asked));
  protected readonly sendDecline = () => this.send((asked) => this.decline()(this.reason().trim(), asked));

  private async send(answer: (asked: PrimalAsked) => Promise<PrimalDecision>): Promise<void> {
    const asked = this.asks();
    const { request } = asked;
    if (this.flights()[request]) return;
    this.problem.set(false);
    this.change.set(null);
    this.flights.update((all) => ({ ...all, [request]: asked }));
    let made: PrimalDecision | null = null;
    try {
      made = await answer(asked);
    } catch {
      // Not confirmed: said below.
    }
    if (this.gone) return;
    // Only a decision that says it answers this question counts. Anything else is unknown, and said to be.
    const counts = !!made && OUTCOMES.includes(made.outcome) && made.asked?.request === request && typeof made.asked.action === 'string';
    if (made && !counts && isDevMode()) console.error(`primal-approval "${request}": the answer came back without an outcome, or without \`asked\` for this request, so it can't be shown as decided.`);
    const open = this.request() === request && !this.settled();
    if (counts) this.given.update((all) => ({ ...all, [request]: made! }));
    this.flights.update((all) => ({ ...all, [request]: undefined }));
    // Another question took its place on the way, so the news has to be told there.
    if (!counts && this.request() !== request) this.unconfirmed.set(asked);
    if (!open) return;
    if (counts) this.decisionChange.emit(made!);
    else this.problem.set(true);
  }

  protected startDeclining(): void {
    this.problem.set(false);
    this.change.set(null);
    this.declining.set(true);
    this.focus('textarea');
  }

  /** Back to both answers. What was typed is kept. */
  protected keepDeciding(): void {
    if (this.sending()) return;
    this.problem.set(false);
    this.declining.set(false);
    this.focus('.pr-approval-decline');
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }
}
