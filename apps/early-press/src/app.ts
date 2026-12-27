import { Component, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withEventReplay, withIncrementalHydration } from '@angular/platform-browser';
import { PRIMAL_ACTIONS, PrimalMenuItem } from '@myceliumllc/primal-angular';

/** One of everything that takes [unavailable], each writing down that it did its work. */
@Component({
  selector: 'pr-press-me',
  imports: [PRIMAL_ACTIONS, PrimalMenuItem],
  template: `
    <button primalButton type="button" class="yours" data-press="button" [unavailable]="why" (click)="did('button')">Send Post</button>
    <button primalButton type="button" data-press="run" [unavailable]="why" [run]="run">Publish Post</button>
    <button primalIconButton type="button" label="Copy Link" data-press="icon button" [unavailable]="why" (click)="did('icon button')">+</button>
    <button primalMenuItem type="button" data-press="menu item" [unavailable]="why" (click)="did('menu item')">Rename Post</button>
    <a primalButton href="#gone" data-press="link" [unavailable]="why" (click)="did('link')">Open Post</a>
    <form (submit)="did('submit'); $event.preventDefault()">
      <input type="text" name="title" aria-label="Title" />
      <button primalButton type="submit" data-press="submit" [unavailable]="why" (click)="did('submit')">Save Post</button>
    </form>
    <button primalButton type="button" data-press="ready" [unavailable]="null" (click)="did('ready')">Save Draft</button>
  `,
})
export class PressMe {
  protected readonly why = 'Add a photo first.';
  protected readonly run = () => this.did('run');

  protected did(what: string): void {
    ((globalThis as unknown as { did: string[] }).did ??= []).push(what);
  }
}

/** For scripts/check-early-press.mjs: a server-made page, and a block on it that wakes when it is pressed. */
@Component({
  selector: 'pr-early-press',
  imports: [PressMe],
  template: `
    <section id="page"><pr-press-me /></section>
    <section id="block">
      @defer (hydrate on interaction) {
        <div><pr-press-me /></div>
      }
    </section>
  `,
})
export class App {}

export const appConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideClientHydration(withEventReplay(), withIncrementalHydration())],
};
