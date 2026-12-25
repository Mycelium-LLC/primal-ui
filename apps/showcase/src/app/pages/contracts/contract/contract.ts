import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_TABLES } from '@mycelium-llc/primal-angular';
import { CONTRACTS, LAYERS, written } from '../contracts';

/** One component's contract, generated from packages/contracts: nothing on this page is written by hand. */
@Component({
  selector: 'pr-contracts-contract-page',
  imports: [PRIMAL_ACTIONS, PRIMAL_CONTENT, PRIMAL_TABLES, RouterLink],
  templateUrl: './contract.html',
  styles: `
    .pr-contract-layer {
      color: var(--pr-color-text-muted);
    }

    .pr-contract-next {
      margin-block-start: var(--pr-gap-section);
      padding-block-start: var(--pr-gap-group);
      border-block-start: var(--pr-border-width) solid var(--pr-color-border);
    }

    code {
      overflow-wrap: anywhere;
    }

    /* A name or a value is copied whole, so it never breaks inside; the table scrolls instead. */
    .pr-table code {
      overflow-wrap: normal;
    }

    .pr-table td:first-child code {
      white-space: nowrap;
    }

    .pr-contract-words {
      min-inline-size: 14rem;
    }

    .pr-details {
      margin-block-end: var(--pr-gap-group);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractsContractPage {
  /** From the address: the contract's id. */
  readonly id = input.required<string>();

  protected readonly contract = computed(() => CONTRACTS.find((c) => c.id === this.id()));
  private readonly at = computed(() => CONTRACTS.findIndex((c) => c.id === this.id()));
  protected readonly previous = computed(() => (this.at() > 0 ? CONTRACTS[this.at() - 1] : undefined));
  protected readonly next = computed(() => (this.at() >= 0 && this.at() < CONTRACTS.length - 1 ? CONTRACTS[this.at() + 1] : undefined));
  protected readonly layerTitle = computed(() => LAYERS.find((l) => l.layer === this.contract()?.layer)?.title.replace(/s$/, '') ?? '');

  protected readonly written = written;
  /** How a set of options is used, when they belong to a call rather than a template. */
  protected readonly callOf = (options: string) => this.contract()?.api.services?.find((s) => s.options[0] === options)?.call;

  /** The live example's page, with its query (?step=…) split off for the router. */
  protected readonly exampleLink = computed(() => this.contract()?.example.split('?')[0] ?? '/');
  protected readonly exampleQuery = computed(() => Object.fromEntries(new URLSearchParams(this.contract()?.example.split('?')[1] ?? '')));
}
