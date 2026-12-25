import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_KEYS, PRIMAL_NAVIGATION, PRIMAL_TABLES, PRIMAL_TOP_LAYERS } from '@mycelium-llc/primal-angular';

/** The keys, read from the same words the library exports. */
@Component({
  selector: 'pr-navigation-focus-and-keys-page',
  imports: [PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_NAVIGATION, PRIMAL_TOP_LAYERS, PRIMAL_TABLES, RouterLink],
  templateUrl: './focus-and-keys.html',
  styleUrl: '../../actions/actions-pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationFocusAndKeysPage {
  protected readonly keys = PRIMAL_KEYS;

  protected readonly removing = `protected remove(report: Report, list: HTMLElement): void {
  primalFocusAfterRemove(list, { fallback: () => document.getElementById('reports-title') });
  this.reports.update((all) => all.filter((r) => r !== report));
}`;
}
