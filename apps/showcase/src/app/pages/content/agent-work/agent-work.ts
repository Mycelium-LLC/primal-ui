import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FORMS, PrimalDecision, PrimalStepState } from '@mycelium-llc/primal-angular';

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
  protected readonly sending = computed<PrimalStepState>(() => {
    const outcome = this.decision()?.outcome;
    return outcome === 'approved' ? 'done' : outcome ? 'skipped' : 'waiting';
  });

  protected readonly approve = () => this.answer({ outcome: 'approved', by: 'you', at: new Date() });
  protected readonly decline = (reason: string) => this.answer({ outcome: 'declined', by: 'you', at: new Date(), reason });

  private async answer(decision: PrimalDecision): Promise<PrimalDecision> {
    await wait(600);
    if (this.failing()) throw new Error('down');
    return decision;
  }

  // MOCK DATA: decisions from an earlier day.
  protected readonly declined: PrimalDecision = { outcome: 'declined', by: 'Ada Shapiro', at: '2026-11-03T09:12:00', reason: 'Wait for the corrected October numbers, then ask again.' };
  protected readonly withdrawn: PrimalDecision = { outcome: 'withdrawn', by: 'Desk', at: '2026-11-04T16:40:00' };
}
