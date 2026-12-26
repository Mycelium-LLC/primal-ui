import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FORMS, PrimalAsked, PrimalDecision, PrimalStepState } from '@mycelium-llc/primal-angular';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** An agent's steps, and the one that waits for a person. Nothing is sent anywhere (mock). */
@Component({
  selector: 'pr-content-agent-work-page',
  imports: [PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FORMS, RouterLink],
  templateUrl: './agent-work.html',
  styleUrl: '../../actions/actions-pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentAgentWorkPage {
  protected readonly failing = signal(false);
  protected readonly decision = signal<PrimalDecision | null>(null);
  private readonly time = signal(1);
  /** Asked again, it is another question. */
  protected readonly request = computed(() => `run-7/send/${this.time()}`);
  protected readonly facts = [
    { name: 'To', value: '14 customers, each more than 30 days late' },
    { name: 'From', value: 'billing@example.com' },
  ];
  protected readonly sending = computed<PrimalStepState>(() => {
    const outcome = this.decision()?.outcome;
    return outcome === 'approved' ? 'done' : outcome ? 'skipped' : 'waiting';
  });

  protected askAgain(): void {
    this.time.update((n) => n + 1);
    this.decision.set(null);
  }

  protected readonly approve = (asked: PrimalAsked) => this.answer({ outcome: 'approved', by: 'you', at: new Date(), asked });
  protected readonly decline = (reason: string, asked: PrimalAsked) => this.answer({ outcome: 'declined', by: 'you', at: new Date(), reason, asked });

  private async answer(decision: PrimalDecision): Promise<PrimalDecision> {
    await wait(600);
    if (this.failing()) throw new Error('down');
    return decision;
  }

  // MOCK DATA: decisions from an earlier day.
  protected readonly declined: PrimalDecision = { outcome: 'declined', by: 'Ada Shapiro', at: '2026-11-03T09:12:00', reason: 'Wait for the corrected October numbers, then ask again.', asked: { request: 'run-5/publish', agent: 'Desk', action: 'Publish the October report', facts: [], undo: 'Unpublish it at any time' } };
  protected readonly withdrawn: PrimalDecision = { outcome: 'withdrawn', by: 'Desk', at: '2026-11-04T16:40:00', asked: { request: 'run-6/refund', agent: 'Desk', action: 'Refund $40 to Noa Levi', facts: [], undo: null } };
}
