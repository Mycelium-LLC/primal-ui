import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { PRIMAL_CELLS, PRIMAL_CONTENT, PrimalSearchResult } from '@mycelium-llc/primal-angular';
import { NAV } from '../../../shell/nav';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The showcase's own pages, searched (mock search: no server). Each href is relative, so it resolves under the base href.
const PAGES: PrimalSearchResult[] = NAV.flatMap((s) =>
  s.pages.map((p) => ({ title: p.title, href: p.path.slice(1), meta: s.title, snippet: `${s.title} › ${p.title}.` })),
);

const FOUNDATIONS = NAV.find((s) => s.title === 'Foundation')!.pages;

@Component({
  selector: 'pr-content-search-page',
  imports: [PRIMAL_CELLS, PRIMAL_CONTENT],
  templateUrl: './search.html',
  styleUrl: '../../actions/actions-pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentSearchPage {
  protected readonly popular = PAGES.filter((p) => ['Colour', 'Text fields', 'Actions', 'Tables'].includes(p.title));

  protected readonly filter = signal('');
  protected readonly foundations = computed(() => {
    const q = this.filter().trim().toLowerCase();
    return FOUNDATIONS.filter((p) => p.title.toLowerCase().includes(q));
  });

  protected readonly searchDocs = async (q: string) => {
    await wait(600);
    if (q.toLowerCase() === 'break') throw new Error('down');
    const term = q.toLowerCase();
    return PAGES.filter((p) => p.title.toLowerCase().includes(term) || p.snippet!.toLowerCase().includes(term));
  };
}
