import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_FORMS, PrimalTerm, PrimalTermCheck } from '@myceliumllc/primal-angular';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Person {
  readonly side: string;
  readonly name: string;
  readonly other: string;
}

// MOCK DATA: one agreement between two made-up people.
const PAYMENT: PrimalTerm = {
  id: 'payment-time',
  version: 2,
  name: 'Payment time',
  clause: 'The client pays each invoice within … of receiving it.',
  value: '45 days',
  was: '30 days',
  side: 'client',
  by: 'Dana',
  at: '2026-11-03T09:12:00',
  agreed: null,
};

/** A value two sides settle in its sentence. A stand-in for the server keeps the one term both see (mock). */
@Component({
  selector: 'pr-content-open-terms-page',
  imports: [PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_FORMS, RouterLink],
  templateUrl: './open-terms.html',
  styleUrl: './open-terms.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentOpenTermsPage {
  protected readonly losing = signal(false);
  protected readonly payment = signal<PrimalTerm>(PAYMENT);
  protected readonly sentence = PAYMENT.clause.split('…');
  protected readonly people: readonly Person[] = [
    { side: 'studio', name: 'Ada', other: 'Dana' },
    { side: 'client', name: 'Dana', other: 'Ada' },
  ];

  protected readonly days = (typed: string): PrimalTermCheck => {
    const n = Number(typed.match(/^(\d+)( days?)?$/i)?.[1]);
    return n >= 1 && n <= 120 ? { value: n === 1 ? '1 day' : `${n} days` } : { problem: 'Write a number of days, from 1 to 120.' };
  };

  private readonly answers = new Map(this.people.map((person) => [person.side, {
    accept: (seen: PrimalTerm) => this.answer(person, seen, (now) => (now.side === person.side ? now : { ...now, agreed: { by: person.name, at: new Date() } })),
    suggest: (value: string, seen: PrimalTerm) => this.answer(person, seen, (now) => ({ ...now, value, was: now.value, side: person.side, by: person.name, at: new Date(), agreed: null })),
  }]));
  protected acceptAs = (person: Person) => this.answers.get(person.side)!.accept;
  protected suggestAs = (person: Person) => this.answers.get(person.side)!.suggest;

  /** What a server does: an answer to an older version changes nothing, and gets the term as it stands. */
  private async answer(person: Person, seen: PrimalTerm, change: (now: PrimalTerm) => PrimalTerm): Promise<PrimalTerm> {
    await wait(600);
    if (this.losing()) throw new Error('lost');
    const now = this.payment();
    if (seen.version !== now.version) return now;
    const next = change(now);
    if (next !== now) this.payment.set({ ...next, version: now.version + 1 });
    return this.payment();
  }

  protected again(): void {
    this.payment.update((now) => ({ ...PAYMENT, version: now.version + 1 }));
  }

  protected readonly refuse = async (): Promise<PrimalTerm> => {
    await wait(600);
    throw new Error('mock');
  };
  protected readonly others: readonly PrimalTerm[] = [
    { id: 'price', version: 3, name: 'Price', clause: 'The studio designs and builds the website for ….', value: '$4,800', was: '$5,200', side: 'client', by: 'Dana', at: '2026-11-03T09:20:00', agreed: null },
    { id: 'delivery', version: 2, name: 'Delivery', clause: 'The finished website is handed over by ….', value: 'March 1, 2027', was: 'February 15, 2027', side: 'studio', by: 'Ada', at: '2026-11-03T10:02:00', agreed: null },
    { id: 'rounds', version: 4, name: 'Rounds of changes', clause: 'The price includes ….', value: 'three rounds of changes', was: 'two rounds of changes', side: 'client', by: 'Dana', at: '2026-11-03T09:25:00', agreed: { by: 'Ada', at: '2026-11-03T11:40:00' } },
    { id: 'included', version: 2, name: 'What is included', clause: 'The work covers …, and nothing else.', value: 'the home page, a page for each service, the contact form, and moving the old blog to the new address', was: 'the home page and the contact form', side: 'client', by: 'Dana', at: '2026-11-03T09:31:00', agreed: null },
  ];
}
