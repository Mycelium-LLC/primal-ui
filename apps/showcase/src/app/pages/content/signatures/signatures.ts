import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FORMS, PrimalMark, PrimalSealed, PrimalSignatureLine } from '@myceliumllc/primal-angular';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// MOCK DATA: one agreement between two made-up people.
const line = (id: string, signer: string, version: number): PrimalSignatureLine => ({
  id, version, document: 'Website agreement', statement: 'I agree to this agreement as written above.', signer, signed: null,
});
const DRAWN = 'M96 196Q150 60 190 58Q214 60 200 140Q190 204 214 206Q240 204 262 150Q284 104 300 130Q296 200 330 202Q372 196 396 140Q420 96 436 128Q430 196 462 200Q512 190 560 132Q600 96 610 134Q604 190 650 190L800 150';

/** Two people sign one agreement. A stand-in for the server keeps the words, the signatures and the seal (mock). */
@Component({
  selector: 'pr-content-signatures-page',
  imports: [PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FORMS, RouterLink],
  templateUrl: './signatures.html',
  styleUrl: './signatures.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentSignaturesPage {
  protected readonly losing = signal(false);
  private readonly days = signal(45);
  protected readonly words = computed(() => `The studio designs and builds the website for $4,800. The client pays within ${this.days()} days of receiving the invoice.`);
  protected readonly lines = signal([line('ada', 'Ada Shapiro', 1), line('dana', 'Dana Levi', 1)]);
  protected readonly sealed = signal<PrimalSealed | null>(null);

  /** What a server does: a signature to older words is refused, and the last one closes the agreement. */
  protected readonly sign = async (mark: PrimalMark, seen: PrimalSignatureLine): Promise<PrimalSignatureLine> => {
    await wait(600);
    if (this.losing()) throw new Error('lost');
    const now = this.lines().find((l) => l.id === seen.id)!;
    if (seen.version !== now.version || now.signed) return now;
    const signed = { ...now, signed: { mark, at: new Date() } };
    this.lines.update((lines) => lines.map((l) => (l.id === seen.id ? signed : l)));
    if (this.lines().every((l) => l.signed)) this.sealed.set({ at: new Date(), reference: '7F3A 91C2' });
    return signed;
  };

  protected reword(): void {
    this.days.update((days) => (days === 45 ? 30 : 45));
    this.next();
  }
  protected again(): void {
    this.days.set(45);
    this.next();
  }
  private next(): void {
    this.sealed.set(null);
    this.lines.update((lines) => lines.map((l) => ({ ...l, version: l.version + 1, signed: null })));
  }

  protected readonly others: readonly PrimalSignatureLine[] = [
    { ...line('drawn', 'Noa Peretz', 1), signed: { mark: { how: 'drawn', path: DRAWN }, at: '2026-11-03T09:12:00' } },
    { ...line('typed', 'Dana Levi', 1), signed: { mark: { how: 'typed', name: 'Dana Levi' }, at: '2026-11-03T09:14:00' } },
    line('waiting', 'Omer Katz', 1),
  ];
}
