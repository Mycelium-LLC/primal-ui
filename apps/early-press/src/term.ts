import { Component, inject, signal } from '@angular/core';
import { PRIMAL_CELLS, PrimalPreferences, PrimalTerm, PrimalTermCheck, primalHebrew } from '@myceliumllc/primal-angular';

/** One term, as each of its two sides sees it, in paragraphs the server writes. For scripts/check-early-press.mjs. */
@Component({
  selector: 'pr-early-term',
  imports: [PRIMAL_CELLS],
  template: `
    <button type="button" id="hebrew" (click)="hebrew()">Hebrew</button>
    <button type="button" id="lose" (click)="lose.set(!lose())">Lose</button>
    @for (side of sides; track side.side) {
      <p [id]="side.side">
        The client pays each invoice within
        <primal-open-term [term]="term()" [side]="side.side" [other]="side.other" [check]="days" inputMode="numeric" [accept]="side.accept" [suggest]="side.suggest" />
        of receiving it.
      </p>
    }
  `,
})
export class EarlyTerm {
  private readonly preferences = inject(PrimalPreferences);
  protected readonly lose = signal(false);
  protected readonly term = signal<PrimalTerm>({
    id: 'pay', version: 1, name: 'Payment time', clause: 'The client pays each invoice within … of receiving it.', value: '45 days', was: '30 days', side: 'client', by: 'Dana', at: '2026-11-03T09:12:00', agreed: null,
  });
  protected readonly sides = [this.person('studio', 'Ada', 'Dana'), this.person('client', 'Dana', 'Ada')];
  protected readonly days = (typed: string): PrimalTermCheck => (/^\d+$/.test(typed) ? { value: `${typed} days` } : { problem: 'Write a number of days.' });

  protected hebrew(): void {
    this.preferences.speak(primalHebrew);
  }

  private person(side: string, name: string, other: string) {
    const answer = async (seen: PrimalTerm, change: Partial<PrimalTerm>) => {
      await new Promise((r) => setTimeout(r, 50));
      if (this.lose()) throw new Error('lost');
      const now = this.term();
      if (seen.version === now.version) this.term.set({ ...now, ...change, version: now.version + 1 });
      return this.term();
    };
    return {
      side,
      other,
      accept: (seen: PrimalTerm) => answer(seen, { agreed: { by: name, at: new Date() } }),
      suggest: (value: string, seen: PrimalTerm) => answer(seen, { value, was: seen.value, side, by: name, at: new Date() }),
    };
  }
}
