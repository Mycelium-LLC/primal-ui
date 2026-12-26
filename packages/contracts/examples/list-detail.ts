// The list and the open item are one page. The item's address is a child with no component of its
// own, so the list keeps its place and its filter while items open:
//   { path: 'reports', component: ReportsPage, children: [{ path: ':slug', children: [] }] },
// And your own data: { provide: ReportStore, useClass: YourReportStore }
import { Component, Signal, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_FEEDBACK, PRIMAL_FORMS, PRIMAL_TOP_LAYERS, PrimalToaster } from '@mycelium-llc/primal-angular';
import { filter } from 'rxjs';

export interface Report {
  /** Readable, and in the address: "q3-revenue-by-plan", never a bare id. */
  readonly slug: string;
  readonly name: string;
  readonly summary: string;
  readonly owner: string;
  readonly published: boolean;
}

/** What the page needs from your app. Each promise throws when the change wasn't saved. */
export abstract class ReportStore {
  /** Undefined until the first answer arrives. */
  abstract readonly all: Signal<readonly Report[] | undefined>;
  /** Hands back the new report, with the slug it was given. */
  abstract create(name: string): Promise<Report>;
  abstract rename(slug: string, name: string): Promise<void>;
  /** Hands back the way to undo it. */
  abstract remove(slug: string): Promise<() => void>;
}

@Component({
  selector: 'app-reports',
  imports: [PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_FEEDBACK, PRIMAL_FORMS, PRIMAL_TOP_LAYERS, RouterLink],
  template: `
    <!-- On a phone, data-showing decides which half shows. -->
    <div class="pr-split" [attr.data-showing]="slug() ? 'detail' : 'list'">
      <section class="pr-split-list pr-stack" data-gap="component" aria-labelledby="reports-title">
        <div class="pr-inline" data-gap="component">
          <h1 id="reports-title" tabindex="-1">Reports</h1>
          <button primalButton type="button" emphasis="primary" kind="constructive" class="pr-push" (click)="ask('create')">New Report</button>
        </div>
        <label for="report-filter" class="pr-visually-hidden">Find a report</label>
        <span class="pr-search-field">
          <input #box id="report-filter" type="search" placeholder="Find a report" [value]="query()" (input)="query.set(box.value)" />
        </span>

        @if (!store.all()) {
          <ul class="pr-list-items" aria-busy="true" aria-label="Loading reports">
            @for (row of [1, 2, 3]; track row) {
              <li><primal-skeleton shape="text" /></li>
            }
          </ul>
        } @else if (shown().length) {
          <ul class="pr-list-items">
            @for (r of shown(); track r.slug) {
              <li [attr.aria-current]="r.slug === slug() ? 'true' : null">
                <span class="pr-item-body">
                  <span class="pr-item-title"><a [routerLink]="['/reports', r.slug]">{{ r.name }}</a></span>
                  <span class="pr-item-line">{{ r.owner }}</span>
                </span>
                <span class="pr-item-end">
                  <span class="pr-status" [attr.data-state]="r.published ? 'positive' : 'progress'">{{ r.published ? 'Published' : 'Draft' }}</span>
                </span>
              </li>
            }
          </ul>
        } @else if (query()) {
          <primal-empty [title]="'No report matches “' + query() + '”'" reason="Check the spelling, or try a shorter word.">
            <button primalButton type="button" (click)="query.set(''); box.focus()">Clear Search</button>
          </primal-empty>
        } @else {
          <primal-empty title="No reports yet" reason="Reports you make are listed here." />
        }
      </section>

      <section class="pr-split-detail">
        @if (report(); as r) {
          <a class="pr-split-back" routerLink="/reports">← All reports</a>
          <h2>{{ r.name }}</h2>
          <div class="pr-actions">
            <button primalButton type="button" kind="destructive" [run]="remove(r)">Delete Report</button>
            <div class="pr-actions-group">
              <button primalButton type="button" (click)="ask('rename')">Rename Report</button>
            </div>
          </div>
          <p>{{ r.summary }}</p>
          <dl class="pr-details">
            <dt>Owner</dt>
            <dd>{{ r.owner }}</dd>
          </dl>
        } @else if (slug() && !store.all()) {
          <!-- A link straight to an item, before the answer arrives: the way back works, and the shape shows. -->
          <div class="pr-stack">
            <a class="pr-split-back" routerLink="/reports">← All reports</a>
            <div class="pr-stack" role="group" aria-busy="true" aria-label="Loading the report">
              <primal-skeleton shape="text" />
              <primal-skeleton shape="text" />
              <primal-skeleton shape="text" />
            </div>
          </div>
        } @else if (slug()) {
          <primal-empty title="This report isn't here" reason="It may have been deleted, or the link has a typo.">
            <a primalButton routerLink="/reports" kind="navigational">Show All Reports</a>
          </primal-empty>
        } @else {
          <primal-empty title="Choose a report" reason="Pick one from the list to read it here." />
        }
      </section>
    </div>

    <!-- One dialog, for the one question both moves ask: what is it called? -->
    <primal-dialog [title]="asking() === 'rename' ? 'Rename report' : 'New report'" [(open)]="open">
      <form id="name-form" primalForm>
        @if (failed()) {
          <primal-alert tone="danger" title="That wasn't saved" [live]="true">
            <p>The name is still here. Try again in a moment.</p>
          </primal-alert>
        }
        <primal-field label="Report name">
          <input #name primalControl name="name" required pattern=".*\\S.*" [value]="typed()" (input)="typed.set(name.value)" />
        </primal-field>
      </form>
      <div class="pr-dialog-actions" dialog-actions>
        <button primalButton type="button" emphasis="quiet" (click)="open.set(false)">{{ asking() === 'rename' ? 'Keep Name' : 'Keep Browsing' }}</button>
        <button primalButton type="submit" form="name-form" emphasis="primary" [run]="save">{{ asking() === 'rename' ? 'Rename Report' : 'Create Report' }}</button>
      </div>
    </primal-dialog>
  `,
})
export class ReportsPage {
  protected readonly store = inject(ReportStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toaster = inject(PrimalToaster);

  /** The open item, read from the address, so a link to it opens cold. */
  private readonly moved = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd)));
  protected readonly slug = computed<string | undefined>(() => {
    this.moved();
    return this.route.snapshot.firstChild?.params['slug'];
  });
  protected readonly report = computed(() => this.store.all()?.find((r) => r.slug === this.slug()));

  protected readonly query = signal('');
  protected readonly shown = computed(() => {
    const q = this.query().trim().toLocaleLowerCase();
    return (this.store.all() ?? []).filter((r) => r.name.toLocaleLowerCase().includes(q));
  });

  protected readonly open = signal(false);
  protected readonly asking = signal<'create' | 'rename'>('create');
  protected readonly typed = signal('');
  protected readonly failed = signal(false);

  protected ask(what: 'create' | 'rename'): void {
    this.asking.set(what);
    this.typed.set(what === 'rename' ? (this.report()?.name ?? '') : '');
    this.failed.set(false);
    this.open.set(true);
  }

  protected readonly save = async () => {
    const name = this.typed().trim();
    const report = this.report();
    this.failed.set(false);
    try {
      if (this.asking() === 'rename' && report) {
        await this.store.rename(report.slug, name);
        this.open.set(false);
      } else {
        const made = await this.store.create(name);
        this.open.set(false);
        // A new thing opens, so the next move is already in reach.
        await this.router.navigate(['/reports', made.slug]);
      }
    } catch {
      this.failed.set(true);
    }
  };

  /** Deleting doesn't ask first, because it can be undone. */
  protected remove(report: Report) {
    return async () => {
      let undo: () => void;
      try {
        undo = await this.store.remove(report.slug);
      } catch {
        this.toaster.show(`“${report.name}” wasn’t deleted. Try again in a moment.`);
        return;
      }
      await this.router.navigate(['/reports']);
      // The item is gone, so focus goes to the list it was in, never to the top of the page.
      document.getElementById('reports-title')?.focus();
      this.toaster.show(`Deleted “${report.name}”.`, {
        action: {
          label: 'Undo',
          run: () => {
            undo();
            void this.router.navigate(['/reports', report.slug]);
          },
        },
      });
    };
  }
}
