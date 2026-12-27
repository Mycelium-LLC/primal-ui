import { Directive, computed, input, booleanAttribute } from '@angular/core';
import { PrimalActionKind } from '../behaviour/model';

/** How much an action matters here. The kind adds the danger treatment on its own. */
export type PrimalEmphasis = 'default' | 'primary' | 'quiet';

/**
 * What every action shares: its kind, which decides how it behaves (PRIMAL_ACTION_KINDS), and its
 * emphasis, which decides how loud it looks. A destructive action always wears the danger edge,
 * whatever its emphasis; its last, irreversible step (final) wears the danger fill.
 */
@Directive({
  host: {
    '[attr.data-kind]': 'kind()',
    '[class.pr-button]': 'isLink',
    '[class.pr-button-primary]': "look() === 'primary'",
    '[class.pr-button-quiet]': "look() === 'quiet'",
    '[class.pr-button-danger]': "look() === 'danger'",
    '[class.pr-button-final]': "look() === 'final'",
  },
})
export abstract class PrimalActionTreatment {
  /** What the action does to the person’s things. A destructive one wears the danger edge. */
  readonly kind = input<PrimalActionKind>('mutative');
  /** How loud it is among its siblings: one primary in a place, the rest default or quiet. */
  readonly emphasis = input<PrimalEmphasis>('default');
  /** The last step of an irreversible destructive action, after its gate. */
  readonly final = input(false, { transform: booleanAttribute });

  /**
   * Why it can't be pressed yet, in words the person can act on: "Add a photo first." While it has
   * words, the button looks disabled, stays reachable, and answers a press with them. Null when it
   * can be pressed.
   */
  readonly unavailable = input<string | null | undefined>();

  protected abstract readonly isLink: boolean;

  protected readonly look = computed(() => {
    if (this.kind() === 'destructive' || this.final()) return this.final() ? 'final' : 'danger';
    return this.emphasis();
  });
}
