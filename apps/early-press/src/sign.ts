import { Component, computed, inject, signal } from '@angular/core';
import { PRIMAL_CELLS, PRIMAL_CONTENT, PrimalMark, PrimalPreferences, PrimalSealed, PrimalSignatureLine, primalHebrew } from '@myceliumllc/primal-angular';

/** An agreement two people sign, written by the server. For scripts/check-early-press.mjs. */
@Component({
  selector: 'pr-early-sign',
  imports: [PRIMAL_CELLS, PRIMAL_CONTENT],
  template: `
    <button type="button" id="hebrew" (click)="hebrew()">Hebrew</button>
    <button type="button" id="lose" (click)="lose.set(!lose())">Lose</button>
    <button type="button" id="reword" (click)="reword()">Reword</button>
    @for (line of lines(); track line.id) {
      <section [id]="line.id"><primal-signature [line]="line" [sign]="sign" /></section>
    }
    <primal-seal [sealed]="sealed()" />
  `,
})
export class EarlySign {
  private readonly preferences = inject(PrimalPreferences);
  protected readonly lose = signal(false);
  protected readonly lines = signal([this.line('ada', 'Ada Shapiro'), this.line('dana', 'Dana Levi')]);
  protected readonly sealed = computed<PrimalSealed | null>(() => (this.lines().every((l) => l.signed) ? { at: '2026-11-03T09:14:00', reference: '7F3A 91C2' } : null));

  protected readonly sign = async (mark: PrimalMark, seen: PrimalSignatureLine): Promise<PrimalSignatureLine> => {
    (globalThis as unknown as { did: string[] }).did.push(`${seen.id} ${mark.how} ${mark.how === 'drawn' ? mark.path : mark.name}`);
    await new Promise((r) => setTimeout(r, 50));
    if (this.lose()) throw new Error('lost');
    const now = this.lines().find((l) => l.id === seen.id)!;
    if (now.signed || now.version !== seen.version) return now;
    const signed = { ...now, signed: { mark, at: '2026-11-03T09:12:00' } };
    this.lines.update((all) => all.map((l) => (l.id === seen.id ? signed : l)));
    return signed;
  };

  protected hebrew(): void {
    this.preferences.speak(primalHebrew);
  }

  /** New words, which nobody has signed. */
  protected reword(): void {
    this.lines.update((all) => all.map((l) => ({ ...l, version: l.version + 1, statement: `${l.statement} Again.`, signed: null })));
  }

  private line(id: string, signer: string): PrimalSignatureLine {
    return { id, version: 1, document: 'Website agreement', statement: 'I agree to this agreement as written above.', signer, signed: null };
  }
}
