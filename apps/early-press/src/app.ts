import { NgTemplateOutlet, isPlatformServer } from '@angular/common';
import { Component, PLATFORM_ID, inject, provideBrowserGlobalErrorListeners, signal } from '@angular/core';
import { provideClientHydration, withEventReplay, withIncrementalHydration } from '@angular/platform-browser';
import { PRIMAL_ACTIONS, PRIMAL_NAVIGATION } from '@myceliumllc/primal-angular';

type Reason = 'stays' | 'goes' | 'comes';

/**
 * For scripts/check-early-press.mjs: every state of the handover from the server's page to the
 * browser. Each cell is one kind of button, with a reason that stays, goes away or comes when the
 * browser takes over; on the page itself and in a block of every kind; alone there, or with
 * something around it. It writes down when it did its work.
 */
@Component({
  selector: 'pr-early-press',
  // Room for a reason under each, so it never covers the next one.
  styles: `form { margin-block-end: 6rem; }`,
  imports: [NgTemplateOutlet, PRIMAL_ACTIONS, PRIMAL_NAVIGATION],
  template: `
    <ng-template #cell let-id="id" let-kind="kind" let-reason="reason">
      @switch (kind) {
        @case ('button') { <button primalButton type="button" class="yours" [attr.data-cell]="id" [unavailable]="why(reason)" (click)="did(id)">Send Post</button> }
        @case ('run') { <button primalButton type="button" [attr.data-cell]="id" [unavailable]="why(reason)" [run]="run(id)">Publish Post</button> }
        @case ('icon button') { <button primalIconButton type="button" label="Copy Link" [attr.data-cell]="id" [unavailable]="why(reason)" (click)="did(id)">+</button> }
        @case ('menu item') { <button primalMenuItem type="button" [attr.data-cell]="id" [unavailable]="why(reason)" (click)="did(id)">Rename Post</button> }
        @case ('link') { <a primalButton [href]="'#' + kind" [attr.data-cell]="id" [unavailable]="why(reason)" (click)="stay($event); did(id)">Open Post</a> }
        @case ('plain link') { <a primalButton href="#gone" [attr.data-cell]="id" [unavailable]="why(reason)">Open Post</a> }
        @case ('submit') { <button primalButton type="submit" [attr.data-cell]="id" [unavailable]="why(reason)">Save Post</button> }
      }
    </ng-template>

    @for (kind of kinds; track kind) {
      @for (reason of reasons; track reason) {
        <!-- A form around each: one field, where Enter sends it, and two, where only its button does. -->
        @for (fields of kind === 'submit' ? [1, 2] : [0]; track fields) {
          @let name = kind + (fields === 2 ? ' of two fields' : '');
          @for (block of blocks; track block) {
            @for (alone of waits.includes(block) ? [true, false] : [true]; track alone) {
              @let id = block + '/' + (alone ? 'alone' : 'around') + '/' + reason + '/' + name;
              @let with = { $implicit: null, id, kind, reason };
              <form (submit)="stay($event); did(id)" (click)="row(id)">
                @for (n of [1, 2].slice(0, fields); track n) { <input type="text" [name]="'f' + n" aria-label="Title" /> }
                @switch (block) {
                  @case ('page') { <ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /> }
                  @case ('interaction') {
                    @if (alone) { @defer (hydrate on interaction) { <ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /> } }
                    @else { @defer (hydrate on interaction) { <div><ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /></div> } }
                  }
                  @case ('hover') {
                    @if (alone) { @defer (hydrate on hover) { <ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /> } }
                    @else { @defer (hydrate on hover) { <div><ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /></div> } }
                  }
                  @case ('viewport') {
                    @if (alone) { @defer (hydrate on viewport) { <ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /> } }
                    @else { @defer (hydrate on viewport) { <div><ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /></div> } }
                  }
                  @case ('idle') { @defer (hydrate on idle) { <ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /> } }
                  @case ('immediate') { @defer (hydrate on immediate) { <ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /> } }
                  @case ('timer') { @defer (hydrate on timer(300ms)) { <ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /> } }
                  @case ('when') { @defer (hydrate when open()) { <ng-container [ngTemplateOutlet]="cell" [ngTemplateOutletContext]="with" /> } }
                }
              </form>
            }
          }
        }
      }
    }
    <button primalButton type="button" data-cell="ready" [unavailable]="null" (click)="did('ready')">Save Draft</button>
  `,
})
export class App {
  protected readonly kinds = ['button', 'run', 'icon button', 'menu item', 'link', 'plain link', 'submit'];
  protected readonly reasons: Reason[] = ['stays', 'goes', 'comes'];
  protected readonly blocks = ['page', 'interaction', 'hover', 'viewport', 'idle', 'immediate', 'timer', 'when'];
  /** The blocks a person wakes: these are tried with something around the button too. */
  protected readonly waits = ['interaction', 'hover', 'viewport'];
  /** For the blocks that wait for the page to say so. */
  protected readonly open = signal(false);
  private readonly server = isPlatformServer(inject(PLATFORM_ID));
  private readonly log = globalThis as unknown as { did: string[]; rows: string[]; openBlocks: () => void };
  private readonly runs = new Map<string, () => void>();

  constructor() {
    this.log.did = [];
    this.log.rows = [];
    this.log.openBlocks = () => this.open.set(true);
  }

  protected why(reason: Reason): string | null {
    return reason === 'stays' || (reason === 'goes') === this.server ? 'Add a photo first.' : null;
  }

  /** A saved press can't be prevented any more: the browser is done with it. */
  protected stay(event: Event): void {
    if (event.eventPhase !== 101) event.preventDefault();
  }

  protected did(id: string): void {
    this.log.did.push(id);
  }

  protected row(id: string): void {
    this.log.rows.push(id);
  }

  protected run(id: string): () => void {
    if (!this.runs.has(id)) this.runs.set(id, () => this.did(id));
    return this.runs.get(id)!;
  }
}

export const appConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideClientHydration(withEventReplay(), withIncrementalHydration())],
};
