import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { PrimalPreferences } from '../preferences';

/** Where a step of a piece of work stands. */
export type PrimalStepState = 'done' | 'now' | 'waiting' | 'next' | 'failed' | 'skipped';

/**
 * One step in a list of work: what was done, what is happening now, what waits for a person, and
 * what comes next. The line beside the list is solid as far as the work has come. Its state is
 * read before its words, and written out where a mark alone could be missed: waiting, failed, skipped.
 *
 *   <ol class="pr-work">
 *     <li primalStep state="done">Found 14 overdue invoices</li>
 *     <li primalStep state="now">Writing the reminders</li>
 *     <li primalStep state="next">Send them</li>
 *   </ol>
 */
@Component({
  selector: 'li[primalStep]',
  host: {
    '[attr.data-state]': 'state()',
    '[attr.aria-current]': "state() === 'now' || state() === 'waiting' ? 'step' : null",
  },
  template: `<span [class]="shown() ? 'pr-work-state' : 'pr-visually-hidden'">{{ said() }}<span class="pr-visually-hidden">:</span>&ngsp;</span><ng-content />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalStep {
  private readonly words = inject(PrimalPreferences).words;
  /** Done, happening now, waiting for a person, still to come, failed, or left out on purpose. */
  readonly state = input.required<PrimalStepState>();
  protected readonly shown = computed(() => ['waiting', 'failed', 'skipped'].includes(this.state()));
  protected readonly said = computed(() => this.words().step(this.state()));
}
