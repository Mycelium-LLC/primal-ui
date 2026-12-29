import { ChangeDetectionStrategy, Component, computed, effect, inject, input, isDevMode, signal, untracked } from '@angular/core';
import { PrimalAnnouncer } from '../behaviour/announcer';
import { primalWhen } from '../cells/when';
import { PrimalPreferences } from '../preferences';

/** That something is closed for good, as your server recorded it. */
export interface PrimalSealed {
  /** Since when your server refuses every change: a Date, or what your server sends for one (an ISO string, or milliseconds). */
  readonly at: Date | string | number;
  /** A short code that finds this exact copy on your server, so two people can tell that they hold the same one: "7F3A 91C2". */
  readonly reference?: string;
}

/**
 * A stamp on something that can't change any more: a signed agreement, a closed month, a final
 * report. While [sealed] is null there is nothing at all. When it comes while someone is looking,
 * the stamp lands, and it is announced.
 *
 *   <primal-seal [sealed]="agreement().sealed" />
 *
 * It only shows what your server recorded. Refusing every change from then on is your server's work.
 */
@Component({
  selector: 'primal-seal',
  host: {
    '[class.pr-seal]': '!!sealed()',
    '[attr.data-new]': "fresh() ? '' : null",
  },
  template: `
    @if (sealed(); as seal) {
      <svg class="pr-seal-stamp" viewBox="0 0 140 150" aria-hidden="true"><path d="M44 96 30 146l24-10 14 12 4-44zM96 96l14 50-24-10-14 12-4-44z" /><circle cx="70" cy="64" r="58" /><circle cx="70" cy="64" r="46" /><path d="m48 66 15 15 30-33" /></svg>
      <div>
        <p class="pr-seal-word">{{ words().sealed }}</p>
        <p>{{ words().sealedSince(when()) }}</p>
        @if (seal.reference) {
          <p>{{ words().sealReference }} <bdi class="pr-seal-reference">{{ seal.reference }}</bdi></p>
        }
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalSeal {
  private readonly preferences = inject(PrimalPreferences);
  private readonly announcer = inject(PrimalAnnouncer);
  protected readonly words = this.preferences.words;

  /** What your server recorded when it closed it, or null while anything can still change. Never set it from the page alone. */
  readonly sealed = input.required<PrimalSealed | null | undefined>();

  protected readonly when = computed(() => primalWhen(this.sealed()?.at, this.preferences, true));
  /** Whether it was sealed while someone was looking. */
  protected readonly fresh = signal(false);

  constructor() {
    let before: boolean | undefined;
    effect(() => {
      const now = !!this.sealed();
      untracked(() => {
        if (now && before === false) {
          this.fresh.set(true);
          this.announcer.announce(`${this.words().sealed}. ${this.words().sealedSince(this.when())}`);
        } else if (!now) {
          this.fresh.set(false);
          if (before && isDevMode()) console.warn('primal-seal: it was sealed, and now it is not. A seal says that nothing can change any more, so show it only once your server refuses every change. For a list, track by id, so that another document gets a part of its own.');
        }
        before = now;
      });
    });
  }
}
