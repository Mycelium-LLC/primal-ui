import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FORMS, PrimalMark, PrimalSealed, PrimalSignatureLine } from '@myceliumllc/primal-angular';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// MOCK DATA: one agreement between two made-up people.
const line = (id: string, signer: string, version: number): PrimalSignatureLine => ({
  id, version, document: 'Website agreement', statement: 'I agree to this agreement as written above.', signer, signed: null,
});
const agreement = (days: number, version: number) => ({
  days, version,
  words: `The studio designs and builds the website for $4,800. The client pays within ${days} days of receiving the invoice.`,
  lines: [line('ada', 'Ada Shapiro', version), line('dana', 'Dana Levi', version)],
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
  /** The page isn't told that the words changed, and hears it from the answer to a signature. */
  protected readonly late = signal(false);

  /** The server's, and what this page has of it. The words, their version and the lines always travel together. */
  private server = agreement(45, 1);
  protected readonly agreement = signal(this.server);
  protected readonly sealed = signal<PrimalSealed | null>(null);

  /** What a server does: a signature to older words is refused, and the last one closes the agreement. */
  protected readonly sign = async (mark: PrimalMark, seen: PrimalSignatureLine): Promise<PrimalSignatureLine> => {
    await wait(600);
    if (this.losing()) throw new Error('lost');
    const now = this.server.lines.find((l) => l.id === seen.id)!;
    if (seen.version === this.server.version && !now.signed) {
      const signed = { ...now, signed: { mark, at: new Date() } };
      this.server = { ...this.server, lines: this.server.lines.map((l) => (l.id === seen.id ? signed : l)) };
      if (this.server.lines.every((l) => l.signed)) this.sealed.set({ at: new Date(), reference: '7F3A 91C2' });
    }
    this.agreement.set(this.server);
    return this.server.lines.find((l) => l.id === seen.id)!;
  };

  protected reword(): void {
    this.server = agreement(this.server.days === 45 ? 30 : 45, this.server.version + 1);
    if (!this.late()) this.agreement.set(this.server);
  }
  protected again(): void {
    this.server = agreement(45, this.server.version + 1);
    this.sealed.set(null);
    this.agreement.set(this.server);
  }

  protected readonly others: readonly PrimalSignatureLine[] = [
    { ...line('drawn', 'Noa Peretz', 1), signed: { mark: { how: 'drawn', path: DRAWN }, at: '2026-11-03T09:12:00' } },
    { ...line('typed', 'Dana Levi', 1), signed: { mark: { how: 'typed', name: 'Dana Levi' }, at: '2026-11-03T09:14:00' } },
    line('waiting', 'Omer Katz', 1),
  ];
}
