// An agreement ready to be signed: the words, a line for each person, and the seal once the server
// has closed it. One agreement at its own address, for everyone who signs it:
//   { path: 'agreements/:id/sign', component: SigningPage },   // provideRouter(routes, withComponentInputBinding())
// And your own data: { provide: Signings, useClass: YourSignings }
import { Component, Signal, computed, inject, input } from '@angular/core';
import { PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK, PrimalMark, PrimalSealed, PrimalSignatureLine } from '@myceliumllc/primal-angular';

export interface Signing {
  readonly id: string;
  readonly title: string;
  /** The exact words, as they will be signed. Nothing in them is open any more. */
  readonly paragraphs: readonly string[];
  /** One for each person who signs. Every line carries the version of the words above. */
  readonly lines: readonly PrimalSignatureLine[];
  /** The id of the line that belongs to whoever is signed in, or null when they may only read. It can stay after they signed. */
  readonly mine: string | null;
  /** Set by your server when it closed the agreement to changes, or null. */
  readonly sealed: PrimalSealed | null;
}

/**
 * What the page needs from your app. On your server, for sign:
 * - Take the person from who is signed in, never from the page, and let them sign only their own line.
 * - When `seen.version` isn't the version of the words now, sign nothing and hand back the line as it stands. The page says that it changed.
 * - When they have signed this version already, hand back that signature.
 * - Check the mark: a drawn path of at most 16,000 characters that matches ^(M\d+ \d+(Q\d+ \d+ \d+ \d+)*L\d+ \d+)+$, or a typed name of 1 to 80.
 * - Anything you refuse, someone else's line and a closed agreement too: hand back the line unchanged. The page says that nothing was signed.
 * - Keep it with the exact words, who signed, and your own clock's time, and hand the line back.
 * - With the last signature, in the same step, close the agreement and record `sealed`. From then on refuse every change to it.
 * When the words change before that, count the version up and clear every signature.
 *
 * The page draws signatures and shows your record of them. What they are worth in law depends on what you keep and where you are.
 */
export abstract class Signings {
  /** Undefined until the first answer arrives, null when there is no such agreement. Keep it current: others sign while the page is open. */
  abstract signing(id: string): Signal<Signing | null | undefined>;
  /** Resolves with the line as your server has it now, and rejects when you can't tell. Save it in the agreement before you hand it back. */
  abstract sign(mark: PrimalMark, seen: PrimalSignatureLine): Promise<PrimalSignatureLine>;
}

@Component({
  selector: 'app-signing',
  imports: [PRIMAL_CELLS, PRIMAL_CONTENT, PRIMAL_FEEDBACK],
  template: `
    @if (signing(); as s) {
      <h1>{{ s.title }}</h1>
      @for (paragraph of s.paragraphs; track $index) {
        <p>{{ paragraph }}</p>
      }
      <h2>Signatures</h2>
      <div class="pr-grid" style="--pr-grid-min: 18rem">
        @for (line of s.lines; track line.id) {
          <primal-signature [line]="line" [sign]="line.id === s.mine && !s.sealed ? sign : null" />
        }
      </div>
      <primal-seal [sealed]="s.sealed" />
    } @else if (signing() === null) {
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
export class SigningPage {
  private readonly signings = inject(Signings);
  readonly id = input.required<string>();
  private readonly source = computed(() => this.signings.signing(this.id()));
  protected readonly signing = computed(() => this.source()());

  protected readonly sign = (mark: PrimalMark, seen: PrimalSignatureLine) => this.signings.sign(mark, seen);
}
