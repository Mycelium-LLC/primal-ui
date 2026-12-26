import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { PrimalButton } from '../actions/button';
import { PrimalAnnouncer } from '../behaviour/announcer';
import { PrimalAvatar } from '../content/content';
import { PrimalAlert } from '../feedback/alert';
import { PrimalControl } from '../forms/control';
import { PrimalField } from '../forms/field';
import { PrimalPreferences } from '../preferences';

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

/**
 * A cell: an agent stops before a step and asks a person. It says what will happen, whether it can
 * be undone, and holds both answers; once settled, it stays as the record of who decided and when.
 * Its edge is dashed while the step is open and solid once it is settled.
 *
 *   <primal-approval agent="Desk" action="Send 14 overdue reminders" [undo]="null" approveLabel="Send Reminders"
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
    '[attr.data-outcome]': 'decision()?.outcome ?? null',
  },
  template: `
    <p class="pr-approval-from"><span aria-hidden="true"><primal-avatar [name]="agent()" kind="agent" size="small" /></span> {{ decision() ? words().askedApproval(agent()) : words().asksApproval(agent()) }}</p>
    <p class="pr-approval-action" [id]="actionId">{{ action() }}</p>
    <div class="pr-approval-details"><ng-content /></div>

    @if (decision(); as settled) {
      <div class="pr-approval-record" tabindex="-1">
        <p class="pr-status" [attr.data-state]="mark()">{{ record() }}</p>
        @if (settled.reason) {
          <p class="pr-approval-reason">{{ settled.reason }}</p>
        }
      </div>
    } @else {
      <p class="pr-status" [id]="undoId" [attr.data-state]="undo() ? 'positive' : 'warning'">{{ undo() ? words().canUndo(undo()!) : words().cannotUndo }}</p>
      @if (problem()) {
        <primal-alert tone="danger" [title]="words().decisionFailed" [live]="true"><p>{{ words().decisionFailedHelp }}</p></primal-alert>
      }
      @if (declining()) {
        <primal-field [label]="words().declineReason(agent())">
          <textarea primalControl rows="2" [value]="reason()" (input)="reason.set($any($event.target).value)" (keydown.escape)="keepDeciding()"></textarea>
        </primal-field>
        <div class="pr-approval-actions">
          <button primalButton type="button" emphasis="primary" [run]="sendDecline" (failed)="problem.set(true)">{{ declineLabel() ?? words().decline }}</button>
          <button primalButton type="button" emphasis="quiet" [attr.aria-disabled]="sending() ? 'true' : null" (click)="keepDeciding()">{{ words().keepDeciding }}</button>
        </div>
      } @else {
        <div class="pr-approval-actions">
          <button primalButton type="button" emphasis="primary" [attr.aria-describedby]="undoId" [run]="sendApprove" (failed)="problem.set(true)">{{ approveLabel() }}</button>
          <button primalButton type="button" class="pr-approval-decline" [attr.aria-disabled]="sending() ? 'true' : null" (click)="startDeclining()">{{ declineLabel() ?? words().decline }}</button>
        </div>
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

  /** The name of the agent that asks. */
  readonly agent = input.required<string>();
  /** What will happen, as a verb and an object with its size: "Send 14 overdue reminders". */
  readonly action = input.required<string>();
  /** How the step can be undone ("Until 18:00, from Sent"), or null when it can't be. It is always said. */
  readonly undo = input.required<string | null>();
  /** The approving button, worded as the action: "Send Reminders". */
  readonly approveLabel = input.required<string>();
  /** The declining button. By default "Decline Step", in the chosen language. */
  readonly declineLabel = input<string>();
  /** Lets the step go ahead, and hands back the decision as your server recorded it. Reject, and the step stays open. */
  readonly approve = input.required<() => Promise<PrimalDecision>>();
  /** Stops the step, with what the person wrote (empty when they wrote nothing), and hands back the decision. */
  readonly decline = input.required<(reason: string) => Promise<PrimalDecision>>();
  /** The decision, once there is one: from here, from someone else, or from an earlier visit. */
  readonly decision = model<PrimalDecision | null>(null);

  private static next = 0;
  private readonly key = `pr-approval-${++PrimalApproval.next}`;
  protected readonly actionId = `${this.key}-action`;
  protected readonly undoId = `${this.key}-undo`;

  protected readonly declining = signal(false);
  protected readonly reason = signal('');
  protected readonly problem = signal(false);
  /** One answer at a time: while one is on its way, the other waits. */
  protected readonly sending = signal(false);

  protected readonly mark = computed(() => ({ approved: 'positive', declined: 'stopped', withdrawn: 'neutral' })[this.decision()!.outcome]);
  protected readonly record = computed(() => {
    const d = this.decision()!;
    const at = new Date(d.at);
    const today = at.toDateString() === new Date().toDateString();
    const when = new Intl.DateTimeFormat(this.preferences.language().code, today ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }).format(at);
    if (d.outcome === 'withdrawn') return this.words().withdrawn(d.by, when);
    return d.outcome === 'approved' ? this.words().approvedBy(d.by, when) : this.words().declinedBy(d.by, when);
  });

  constructor() {
    let seen: PrimalDecision | null | undefined;
    effect(() => {
      const now = this.decision();
      const arrived = seen === null && now !== null;
      seen = now;
      if (!arrived) return;
      untracked(() => {
        // Should it be asked again, it starts afresh.
        this.declining.set(false);
        this.reason.set('');
        this.problem.set(false);
        // The buttons are about to go: whoever stood on one lands on the record. Anyone else hears it.
        if (this.host.contains(document.activeElement)) this.focus('.pr-approval-record');
        else this.announcer.announce(`${this.action()}. ${this.record()}`);
      });
    });
  }

  protected readonly sendApprove = () => this.send(() => this.approve()());
  protected readonly sendDecline = () => this.send(() => this.decline()(this.reason().trim()));

  private async send(answer: () => Promise<PrimalDecision>): Promise<void> {
    this.problem.set(false);
    this.sending.set(true);
    try {
      const made = await answer();
      // Someone else's decision may have arrived meanwhile: the first one stands.
      if (!this.decision()) this.decision.set(made);
    } finally {
      this.sending.set(false);
    }
  }

  protected startDeclining(): void {
    this.problem.set(false);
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
