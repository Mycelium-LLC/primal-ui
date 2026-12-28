import { Component, computed, signal } from '@angular/core';
import { PRIMAL_ACTIONS, PRIMAL_NAVIGATION, PrimalTooltip } from '@myceliumllc/primal-angular';

/** The rest of what [unavailable] does, for scripts/check-early-press.mjs. */
@Component({
  selector: 'pr-extras',
  imports: [PRIMAL_ACTIONS, PRIMAL_NAVIGATION, PrimalTooltip],
  templateUrl: './extras.html',
})
export class Extras {
  protected readonly photo = signal(false);
  protected readonly missing = computed(() => (this.photo() ? null : 'Add a photo first.'));

  protected did(what: string): void {
    ((globalThis as unknown as { did: string[] }).did ??= []).push(what);
  }
}
