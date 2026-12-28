// An agreement two sides settle on the page: each open value is answered in its own sentence, and it
// can be signed once nothing is open. One agreement at its own address, for both sides:
//   { path: 'agreements/:id', component: AgreementPage },   // provideRouter(routes, withComponentInputBinding())
// And your own data: { provide: Agreements, useClass: YourAgreements }
import { Component, Signal, computed, inject, input, signal } from '@angular/core';
import { PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK, PrimalTerm, PrimalTermCheck } from '@myceliumllc/primal-angular';

export interface Agreement {
  readonly id: string;
  readonly title: string;
  /** The side this person answers for, or null when they may only read it. */
  readonly side: string | null;
  /** The other side, by name. */
  readonly other: string;
  readonly paragraphs: readonly Paragraph[];
}
export interface Paragraph {
  readonly id: string;
  /** A paragraph with nothing to settle. */
  readonly text?: string;
  /** One with an open or agreed term. The sentence is the term's own clause, so what people read is what they settle. */
  readonly term?: PrimalTerm;
  /** What kind of value it is, for the check below. */
  readonly kind?: 'days' | 'words';
}

/**
 * What the page needs from your app. On your server, for accept and for suggest alike:
 * - Take the side from who is signed in, never from the page. Only the side that didn't suggest a value may accept it.
 * - When `seen.version` isn't the term's version now, change nothing and hand back the term as it stands. The page says that it changed.
 * - When it can't be done at all (signed, or a value you don't allow), hand back the term unchanged. The page says that it wasn't taken.
 * - Otherwise save it with a version one higher, and hand that back. Changing the sentence counts too, and opens an agreed term again.
 */
export abstract class Agreements {
  /** Undefined until the first answer arrives, null when there is no such agreement. Keep it current: the other side answers while the page is open. */
  abstract agreement(id: string): Signal<Agreement | null | undefined>;
  /**
   * Each resolves with the term as your server has it now, and rejects when you can't tell. Save it in the agreement before you hand it
   * back, so the page counts it.
   */
  abstract accept(seen: PrimalTerm): Promise<PrimalTerm>;
  abstract suggest(value: string, seen: PrimalTerm): Promise<PrimalTerm>;
  /** Goes on to signing. Check on your server that every term is agreed. */
  abstract sign(id: string): Promise<void>;
}

/** Turns "60" or "60 days" into exactly "60 days". */
const days = (typed: string): PrimalTermCheck => {
  const n = Number(typed.match(/^(\d+)( days?)?$/i)?.[1]);
  return n >= 1 && n <= 120 ? { value: n === 1 ? '1 day' : `${n} days` } : { problem: 'Write a number of days, from 1 to 120.' };
};

@Component({
  selector: 'app-agreement',
  imports: [PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK],
  template: `
    @if (agreement(); as a) {
      <h1>{{ a.title }}</h1>
      <p role="status">{{ status() }}</p>
      @for (p of a.paragraphs; track p.id) {
        @if (p.term; as term) {
          @let sentence = term.clause.split('…');
          <p>
            {{ sentence[0] }}<primal-open-term [term]="term" [side]="a.side" [other]="a.other" [check]="p.kind === 'days' ? days : undefined"
              [hint]="p.kind === 'days' ? 'A number of days, from 1 to 120.' : undefined" [inputMode]="p.kind === 'days' ? 'numeric' : 'text'" [accept]="accept" [suggest]="suggest" />{{ sentence[1] }}
          </p>
        } @else {
          <p>{{ p.text }}</p>
        }
      }
      @if (a.side !== null) {
        @if (failed()) {
          <primal-alert tone="danger" title="Signing didn't open" [live]="true"><p>Nothing was signed. Try again in a moment.</p></primal-alert>
        }
        <button primalButton type="button" emphasis="primary" [unavailable]="open() ? 'Settle every open term first.' : null" [run]="sign" (failed)="failed.set(true)">Go to Signing</button>
      }
    } @else if (agreement() === null) {
      <primal-empty title="This agreement isn't here" reason="It may have been deleted, or the link has a typo." />
    } @else {
      <div class="pr-stack" role="group" aria-busy="true" aria-label="Loading the agreement">
        <primal-skeleton shape="text" />
        <primal-skeleton shape="text" />
        <primal-skeleton shape="text" />
      </div>
    }
  `,
})
export class AgreementPage {
  private readonly agreements = inject(Agreements);
  readonly id = input.required<string>();
  private readonly source = computed(() => this.agreements.agreement(this.id()));
  protected readonly agreement = computed(() => this.source()());

  private readonly terms = computed(() => this.agreement()?.paragraphs.flatMap((p) => p.term ?? []) ?? []);
  protected readonly open = computed(() => this.terms().filter((term) => !term.agreed).length);
  protected readonly status = computed(() => {
    const { side, other } = this.agreement()!;
    const open = this.open();
    if (!open) return 'Everything is agreed.';
    const said = open === 1 ? '1 term is open.' : `${open} terms are open.`;
    if (side === null) return said;
    const yours = this.terms().filter((term) => !term.agreed && (term.side !== side || !term.value)).length;
    return `${said} ${yours ? `${yours} ${yours === 1 ? 'waits' : 'wait'} for you.` : `Waiting for ${other}.`}`;
  });

  protected readonly days = days;
  protected readonly accept = (seen: PrimalTerm) => this.agreements.accept(seen);
  protected readonly suggest = (value: string, seen: PrimalTerm) => this.agreements.suggest(value, seen);
  protected readonly failed = signal(false);
  protected readonly sign = () => {
    this.failed.set(false);
    return this.agreements.sign(this.id());
  };
}
