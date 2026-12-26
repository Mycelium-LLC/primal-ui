import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, linkedSignal, model, signal, untracked } from '@angular/core';
import { PrimalButton } from '../actions/button';
import { PrimalAnnouncer } from '../behaviour/announcer';
import { PrimalAvatar } from '../content/content';
import { PrimalAlert } from '../feedback/alert';
import { PrimalControl } from '../forms/control';
import { PrimalField } from '../forms/field';
import { PrimalPreferences } from '../preferences';
import { primalEnglish } from '../words';

/** How a step an agent asked about was settled, and by whom. */
export interface PrimalDecision {
  /** Withdrawn: the agent no longer needs the step, so nobody has to decide. */
  readonly outcome: 'approved' | 'declined' | 'withdrawn';
  /** The person who decided, by name; for withdrawn, the agent. */
  readonly by: string;
  /** When: a Date, or what your server sends for one (an ISO string, or milliseconds). */
  readonly at: Date | string | number;
  /** What the person wrote when they declined. */
  readonly reason?: string;
}

/** What the person was looking at when they answered. Send it with the answer, so your server can refuse one given to an older wording. */
export interface PrimalAsked {
  /** Which question it was. */
  readonly request: string;
  /** The version of what stood inside it. */
  readonly version: string;
  /** Who asked. */
  readonly agent: string;
  /** What it said would happen. */
  readonly action: string;
  /** What it said about undoing, or null for "Can't be undone". */
  readonly undo: string | null;
}

const OUTCOMES: readonly unknown[] = ['approved', 'declined', 'withdrawn'];
/** How long the buttons wait after the step changes under someone, so a press already on its way doesn't answer it. */
const HOLD = 1000;
/** A label by its letters and digits alone, so "Decline  step!" is still "Decline Step". */
const plain = (label: string) => label.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * A cell: an agent stops before a step and asks a person. It says what will happen, whether it can
 * be undone, and holds both answers; once settled, it stays as the record of who decided and when.
 * An answer counts only for the step as it was shown: change the step, and it asks again.
 * Its edge is dashed while the step is open and solid once it is settled.
 *
 *   <primal-approval request="run-7/send" agent="Desk" action="Send 14 overdue reminders" [undo]="null" approveLabel="Send Reminders"
 *     [approve]="approve" [decline]="decline" [(decision)]="decision">
 *     <dl class="pr-details"><dt>To</dt><dd>14 customers</dd></dl>
 *   </primal-approval>
 *
 * Put what the person needs to judge the step inside it.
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
    <p class="pr-approval-from"><span aria-hidden="true"><primal-avatar [name]="agent()" kind="agent" size="small" /></span> {{ settled() ? words().askedApproval(agent()) : words().asksApproval(agent()) }}</p>
    <p class="pr-approval-action" tabindex="-1" [id]="actionId">{{ action() }}</p>
    <div class="pr-approval-details"><ng-content /></div>

    @if (settled(); as made) {
      <div class="pr-approval-record" tabindex="-1">
        <p class="pr-status" [attr.data-state]="mark()"><span>{{ record() }}</span></p>
        @if (made.reason) {
          <p class="pr-approval-reason">{{ made.reason }}</p>
        }
      </div>
    } @else {
      <p class="pr-status" [id]="undoId" [attr.data-state]="undo() ? 'positive' : 'warning'"><span>{{ undo() ? words().canUndo(undo()!) : words().cannotUndo }}</span></p>
      @if (notice(); as said) {
        <primal-alert tone="warning" [title]="words().stepChanged" [live]="true"><p>{{ said === 'answered' ? words().stepChangedAnswered : words().stepChangedHelp }}</p></primal-alert>
      }
      @if (problem()) {
        <primal-alert tone="danger" [title]="words().decisionFailed" [live]="true"><p>{{ words().decisionFailedHelp }}</p></primal-alert>
      }
      <!-- Its own buttons for each question: one still busy with the last answer goes with it. -->
      @for (question of [key()]; track question) {
        @if (declining()) {
          <primal-field [label]="words().declineReason(agent())">
            <textarea primalControl rows="2" [value]="reason()" (input)="reason.set($any($event.target).value)" (keydown.escape)="keepDeciding()"></textarea>
          </primal-field>
          <div class="pr-approval-actions">
            <button primalButton type="button" emphasis="primary" [busy]="sending()" [attr.aria-disabled]="held() ? 'true' : null" [run]="sendDecline">{{ declineLabel() ?? words().decline }}</button>
            <button primalButton type="button" emphasis="quiet" [attr.aria-disabled]="sending() ? 'true' : null" (click)="keepDeciding()">{{ words().keepDeciding }}</button>
          </div>
        } @else {
          <div class="pr-approval-actions">
            <button primalButton type="button" emphasis="primary" [attr.aria-describedby]="undoId" [busy]="sending()" [attr.aria-disabled]="held() ? 'true' : null" [run]="sendApprove">{{ goAhead() }}</button>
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

  /** Which question this is, by an id that is never used for another: the run's and the step's together ("run-7/send"). */
  readonly request = input.required<string>();
  /** Changes when what you put inside changes. The other inputs are watched already. */
  readonly version = input('');
  /** The name of the agent that asks. */
  readonly agent = input.required<string>();
  /** What will happen, as a verb and an object with its size: "Send 14 overdue reminders". */
  readonly action = input.required<string>();
  /** How the step can be undone ("Until 18:00, from Sent"), or null when it can't be. It is always said. */
  readonly undo = input.required<string | null>();
  /**
   * The approving button, worded as the action: "Send Reminders". Your app writes it, never the agent.
   * Left out, empty, or worded like one of the other buttons, it says "Approve Step".
   */
  readonly approveLabel = input<string>();
  /** The declining button. By default "Decline Step", in the chosen language. */
  readonly declineLabel = input<string>();
  /** Lets the step go ahead, and hands back the decision as your server recorded it. Reject when you can't tell, and the step stays open. */
  readonly approve = input.required<(asked: PrimalAsked) => Promise<PrimalDecision>>();
  /** Stops the step, with what the person wrote (empty when they wrote nothing), and hands back the decision. */
  readonly decline = input.required<(reason: string, asked: PrimalAsked) => Promise<PrimalDecision>>();
  /** The decision, once there is one: from here, from someone else, or from an earlier visit. */
  readonly decision = model<PrimalDecision | null>(null);

  private static next = 0;
  private readonly id = `pr-approval-${++PrimalApproval.next}`;
  protected readonly actionId = `${this.id}-action`;
  protected readonly undoId = `${this.id}-undo`;

  private readonly asked = computed<PrimalAsked>(() => ({ request: this.request(), version: this.version(), agent: this.agent(), action: this.action(), undo: this.undo() }));
  /** The question as it is shown. An answer belongs to one of these, and to no other. */
  protected readonly key = computed(() => JSON.stringify(this.asked()));

  // Each belongs to the question on screen, and is gone when it changes.
  protected readonly declining = linkedSignal({ source: this.key, computation: () => false });
  protected readonly reason = linkedSignal({ source: this.key, computation: () => '' });
  protected readonly problem = linkedSignal({ source: this.key, computation: () => false });
  /** The step changed while it was open here, perhaps with an answer on its way. */
  protected readonly notice = signal<'changed' | 'answered' | null>(null);
  protected readonly held = signal(false);

  /** The answer on its way, and the question it answers. */
  private readonly flight = signal<{ readonly key: string } | null>(null);
  /** One answer at a time: while one is on its way, the other waits. */
  protected readonly sending = computed(() => this.flight()?.key === this.key());
  /** The decision given here, and the question it was given to. */
  private readonly given = signal<{ readonly key: string; readonly decision: PrimalDecision } | null>(null);
  private readonly stale = computed(() => {
    const given = this.given();
    return !!given && given.decision === this.decision() && given.key !== this.key();
  });
  /** The decision to show: never one that was given here to another question. */
  protected readonly settled = computed(() => (this.stale() ? null : (this.decision() ?? null)));

  protected readonly goAhead = computed(() => {
    const words = this.words();
    const label = this.approveLabel()?.trim() ?? '';
    const others = [words.decline, words.keepDeciding, primalEnglish.words.decline, primalEnglish.words.keepDeciding, this.declineLabel() ?? '', ''];
    return others.some((other) => plain(other) === plain(label)) ? words.approve : label;
  });

  protected readonly mark = computed(() => ({ approved: 'positive', declined: 'stopped', withdrawn: 'neutral' })[this.settled()!.outcome]);
  protected readonly record = computed(() => {
    const d = this.settled()!;
    const at = new Date(d.at ?? NaN);
    const today = at.toDateString() === new Date().toDateString();
    const when = Number.isNaN(at.getTime())
      ? this.words().timeUnknown
      : new Intl.DateTimeFormat(this.preferences.language().code, today ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }).format(at);
    if (d.outcome === 'withdrawn') return this.words().withdrawn(d.by, when);
    return d.outcome === 'approved' ? this.words().approvedBy(d.by, when) : this.words().declinedBy(d.by, when);
  });

  private gone = false;
  private holding?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.holding);
    });
    let last: { key: string; request: string; settled: PrimalDecision | null } | undefined;
    effect(() => {
      const now = { key: this.key(), request: this.request(), settled: this.settled() };
      const before = last;
      last = now;
      if (!before) return;
      untracked(() => {
        if (before.key !== now.key) this.changed(before, now);
        else if (!before.settled && now.settled) this.arrived();
      });
    });
  }

  private changed(before: { key: string; request: string }, now: { request: string; settled: PrimalDecision | null }): void {
    const answered = this.flight()?.key === before.key || this.given()?.key === before.key;
    if (this.stale()) this.decision.set(null);
    this.given.set(null);
    this.notice.set(null);
    if (now.settled) return;
    // The buttons now belong to something nobody has read yet.
    this.held.set(true);
    clearTimeout(this.holding);
    this.holding = setTimeout(() => this.held.set(false), HOLD);
    if (before.request === now.request) this.notice.set(answered ? 'answered' : 'changed');
    if (this.host.contains(document.activeElement)) this.focus('.pr-approval-action');
  }

  private arrived(): void {
    // Should it be asked again, it starts afresh.
    this.declining.set(false);
    this.reason.set('');
    this.problem.set(false);
    this.notice.set(null);
    // The buttons are about to go: whoever stood on one lands on the record. Anyone else hears it.
    if (this.host.contains(document.activeElement)) this.focus('.pr-approval-record');
    else this.announcer.announce(`${this.action()}. ${this.record()}`);
  }

  protected readonly sendApprove = () => this.send((asked) => this.approve()(asked));
  protected readonly sendDecline = () => this.send((asked) => this.decline()(this.reason().trim(), asked));

  private async send(answer: (asked: PrimalAsked) => Promise<PrimalDecision>): Promise<void> {
    const flight = { key: this.key() };
    this.problem.set(false);
    this.notice.set(null);
    this.flight.set(flight);
    let made: PrimalDecision | undefined;
    try {
      made = await answer(this.asked());
    } catch {
      // Not confirmed: said below.
    }
    if (this.gone) return;
    if (this.flight() === flight) this.flight.set(null);
    // The question has changed since: this answer isn't one to what is shown now.
    if (flight.key !== this.key()) return;
    // Someone else's decision may have arrived meanwhile: the first one stands.
    if (this.settled()) return;
    if (!made || !OUTCOMES.includes(made.outcome)) {
      this.problem.set(true);
      return;
    }
    this.given.set({ key: flight.key, decision: made });
    this.decision.set(made);
  }

  protected startDeclining(): void {
    this.problem.set(false);
    this.notice.set(null);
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
