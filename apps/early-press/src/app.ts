import { DOCUMENT, isPlatformServer } from '@angular/common';
import { Component, PLATFORM_ID, PendingTasks, inject, provideBrowserGlobalErrorListeners, signal } from '@angular/core';
import { provideClientHydration, withEventReplay, withIncrementalHydration } from '@angular/platform-browser';
import { Route, provideRouter } from '@angular/router';
import { PRIMAL_ACTIONS, PRIMAL_NAVIGATION } from '@myceliumllc/primal-angular';
import { Extras } from './extras';
import { EarlySecond } from './second';
import { EarlySign } from './sign';
import { EarlyTerm } from './term';
import { PAGES } from './pages.mjs';

/** For scripts/check-early-press.mjs. Its template is written by cells.mjs. */
@Component({
  selector: 'pr-early-press',
  // Room for a reason under each, so it never covers the next one.
  styles: `section { margin-block-end: 6rem; }`,
  imports: [PRIMAL_ACTIONS, PRIMAL_NAVIGATION, Extras, EarlySecond, EarlySign, EarlyTerm],
  templateUrl: './cells.html',
})
export class App {
  /** From the address, one of pages.mjs. */
  private readonly at = inject(DOCUMENT).location.pathname.split('/');
  protected readonly block = this.at[1];
  protected readonly reason = this.at[2];
  /** For the blocks that wait for the page to say so. */
  protected readonly open = signal(false);
  private readonly server = isPlatformServer(inject(PLATFORM_ID));
  /** The server waits for its data, as an app does; the browser has it. */
  protected readonly loading = signal(this.server);
  private readonly log = globalThis as unknown as { did: string[]; openBlocks?: () => void };
  private readonly runs = new Map<string, () => void>();

  constructor() {
    if (this.server) void inject(PendingTasks).run(async () => {
      await new Promise((loaded) => setTimeout(loaded, 20));
      this.loading.set(false);
    });
    this.log.did ??= [];
    this.log.openBlocks = () => this.open.set(true);
  }

  protected why(reason: string): string | null {
    return reason === 'stays' || (reason === 'goes') === this.server ? 'Add a photo first.' : null;
  }

  protected did(id: string): void {
    this.log.did.push(id);
  }

  protected row(id: string): void {
    this.log.did.push(`row:${id}`);
  }

  protected run(id: string): () => void {
    if (!this.runs.has(id)) this.runs.set(id, () => this.did(id));
    return this.runs.get(id)!;
  }
}

/** Only so that the build writes a page for each: the app reads the address itself. */
const routes = [...PAGES, 'extras', 'term', 'second', 'sign'].map((path): Route => ({ path, children: [] }));

export const appConfig = {
  providers: [provideRouter(routes), provideBrowserGlobalErrorListeners(), provideClientHydration(withEventReplay(), withIncrementalHydration())],
};
