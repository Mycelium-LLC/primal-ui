import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PRIMAL_CELLS, PrimalSearchResult } from '@mycelium-llc/primal-angular';
import { NAV } from '../../../shell/nav';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The showcase's own pages, searched (mock search: no server). Each href is relative, so it resolves under the base href.
const PAGES: PrimalSearchResult[] = NAV.flatMap((s) =>
  s.pages.map((p) => ({ title: p.title, href: p.path.slice(1), meta: s.title, snippet: `${s.title} › ${p.title}.` })),
);

@Component({
  selector: 'pr-content-cells-page',
  imports: [PRIMAL_CELLS],
  templateUrl: './cells.html',
  styleUrl: '../../actions/actions-pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentCellsPage {
  protected readonly popular = PAGES.filter((p) => ['Colour', 'Text fields', 'Actions', 'Tables'].includes(p.title));

  protected readonly searchDocs = async (q: string) => {
    await wait(600);
    if (q.toLowerCase() === 'break') throw new Error('down');
    const term = q.toLowerCase();
    return PAGES.filter((p) => p.title.toLowerCase().includes(term) || p.snippet!.toLowerCase().includes(term));
  };
}
