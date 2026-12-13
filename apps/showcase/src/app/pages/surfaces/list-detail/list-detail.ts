import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_FORMS, PRIMAL_TOP_LAYERS, PrimalToaster } from '@mycelium-llc/primal-angular';
import { Report, Reports } from '../reports';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The list-with-detail surface: find, open, rename, delete with undo, create. */
@Component({
  selector: 'pr-surfaces-list-detail-page',
  imports: [PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_FORMS, PRIMAL_TOP_LAYERS, RouterLink],
  templateUrl: './list-detail.html',
  styleUrls: ['../surfaces.css', '../../actions/actions-pages.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurfacesListDetailPage {
  protected readonly reports = inject(Reports);
  private readonly router = inject(Router);
  private readonly toaster = inject(PrimalToaster);

  /** From the address: the report shown, if any. The item's address is a child of this page's, so the page stays while items open. */
  private readonly route = inject(ActivatedRoute);
  private readonly moved = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd)));
  protected readonly slug = computed<string | undefined>(() => {
    this.moved();
    return this.route.snapshot.firstChild?.params['slug'];
  });

  protected readonly report = computed(() => (this.slug() ? this.reports.find(this.slug()!) : undefined));
  protected readonly filter = signal('');
  protected readonly shown = computed(() => {
    const f = this.filter().trim().toLocaleLowerCase();
    return this.reports.all().filter((r) => !f || r.name.toLocaleLowerCase().includes(f));
  });

  protected readonly creating = signal(false);
  protected readonly renaming = signal(false);
  protected readonly newName = signal('');

  protected readonly create = async () => {
    const name = this.newName().trim();
    if (!name) return;
    await wait(400);
    const r = this.reports.create(name);
    this.creating.set(false);
    // A new thing opens, so the next move (fill it in, rename it) is already in reach.
    await this.router.navigate(['/surfaces/list-detail', r.slug]);
  };

  protected readonly rename = async () => {
    const name = this.newName().trim();
    const r = this.report();
    if (!name || !r) return;
    await wait(400);
    this.reports.rename(r.slug, name);
    this.renaming.set(false);
  };

  protected remove(r: Report): void {
    const undo = this.reports.remove(r.slug);
    // The item is gone, so focus goes to the list it was in, never to the top of the page.
    void this.router.navigate(['/surfaces/list-detail']).then(() => setTimeout(() => document.getElementById('reports-title')?.focus()));
    this.toaster.show(`Deleted “${r.name}”.`, {
      action: {
        label: 'Undo',
        run: () => {
          undo();
          void this.router.navigate(['/surfaces/list-detail', r.slug]);
        },
      },
    });
  }
}
