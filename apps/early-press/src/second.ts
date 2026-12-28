import { Component } from '@angular/core';
import { PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_NAVIGATION, PRIMAL_TOP_LAYERS, PrimalTerm } from '@myceliumllc/primal-angular';

const LONG = 'the home page, a page for each service, the contact form, and moving the old blog to the new address, with every picture, every link and three rounds of changes to the design';

/** What opens a layer, one of each, to be pressed twice. For scripts/check-early-press.mjs, which shows one at a time. */
@Component({
  selector: 'pr-early-second',
  imports: [PRIMAL_ACTIONS, PRIMAL_CELLS, PRIMAL_NAVIGATION, PRIMAL_TOP_LAYERS],
  // Placed by the script. No size of its own, so the page never scrolls.
  styles: `section { position: absolute; inset-inline: 1rem; } section[hidden] { display: none; }`,
  template: `
    @for (term of terms; track term.id) {
      <section [id]="term.id">
        <p>The work covers <primal-open-term [term]="term" side="studio" other="Dana" [accept]="accept" [suggest]="suggest" />, and nothing else.</p>
      </section>
    }
    <section id="menu">
      <primal-menu label="Report actions">
        <button primalMenuTrigger primalButton type="button">Show Report Actions</button>
        @for (name of ['Rename Report', 'Copy Report', 'Move Report', 'Share Report', 'Delete Report']; track name) {
          <button primalMenuItem type="button" (click)="did(name)">{{ name }}</button>
        }
      </primal-menu>
    </section>
    <section id="popover">
      <primal-popover label="Share report">
        <button primalPopoverTrigger primalButton type="button">Share Report</button>
        <p>Everyone in the company can read it.</p>
        <p><button primalButton type="button" (click)="did('Copy Link')">Copy Link</button></p>
        <p><button primalButton type="button" [run]="send">Send Report</button></p>
      </primal-popover>
    </section>
  `,
})
export class EarlySecond {
  protected readonly terms = [this.term('short', '45 days', '30 days'), this.term('hundred', LONG.slice(0, 100), null), this.term('long', LONG, 'the home page and the contact form')];
  protected readonly send = () => this.did('Send Report');
  protected readonly accept = async (seen: PrimalTerm) => (this.did(`accept ${seen.id}`), seen);
  protected readonly suggest = async (_: string, seen: PrimalTerm) => (this.did(`suggest ${seen.id}`), seen);

  protected did(what: string): void {
    (globalThis as unknown as { did: string[] }).did.push(what);
  }

  private term(id: string, value: string, was: string | null): PrimalTerm {
    return { id, version: 1, name: 'What is included', clause: 'The work covers …, and nothing else.', value, was, side: 'client', by: 'Dana', at: '2026-11-03T09:12:00', agreed: null };
  }
}
