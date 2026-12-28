import { AfterViewChecked, ChangeDetectionStrategy, Component, Directive, ElementRef, computed, contentChildren, effect, inject, input, model, viewChildren, booleanAttribute } from '@angular/core';
import { primalUnavailable } from '../actions/unavailable';
import { primalLayerId } from '../top-layers/place';

/**
 * One face of the thing the tabs show: its label, and what it shows. A face keeps its state while
 * another is shown (a half-typed note stays), because it is the same thing seen another way.
 */
@Component({
  selector: 'primal-tab',
  host: {
    role: 'tabpanel',
    tabindex: '0',
    '[id]': 'panelId',
    '[attr.aria-labelledby]': 'tabId',
    '[hidden]': '!shown()',
  },
  template: `<ng-content />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalTab {
  /** The word on the tab. */
  readonly label = input.required<string>();
  /** Why it can’t be opened yet: "Forecast needs three months of data.". The tab stays reachable, and a press shows the reason. Null when it can be. */
  readonly unavailable = input<string | null | undefined>(null);
  /** It can’t be opened, and the arrow keys pass over it. It says nothing about why, so prefer [unavailable]. */
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly panelId = primalLayerId('tabpanel');
  readonly tabId = primalLayerId('tab');
  /** Whether its face is the one shown. The tabs set it; read it, don't write it. */
  readonly shown = model(false);
}

/** The tab's own button inside primal-tabs, so it can say why it doesn't open. Not for use on its own. */
@Directive({ selector: 'button[primalTabButton]' })
export class PrimalTabButton implements AfterViewChecked {
  /** Why the tab can’t be opened yet. */
  readonly unavailable = input<string | null | undefined>(null);

  private readonly hold = primalUnavailable(this.unavailable);

  ngAfterViewChecked(): void {
    this.hold();
  }
}

/**
 * Tabs switch between faces of one thing (a report's Summary, Data and History); never between
 * unrelated places, and never as filters. One stop in the tab order: the arrow keys move between
 * tabs and show each at once, Home and End go to the ends, and in right-to-left the arrows follow
 * the reading direction. A tab that can't be opened yet is reached like the others and doesn't open.
 *
 *   <primal-tabs label="Report">
 *     <primal-tab label="Summary">…</primal-tab>
 *     <primal-tab label="Data">…</primal-tab>
 *   </primal-tabs>
 */
@Component({
  selector: 'primal-tabs',
  imports: [PrimalTabButton],
  host: { class: 'pr-tabs' },
  template: `
    <div class="pr-tablist" role="tablist" [attr.aria-label]="label()" (keydown)="key($event)">
      @for (tab of tabs(); track tab.tabId; let i = $index) {
        <!-- primal-ok disabled-says-why: the tab says it, with [unavailable] -->
        <button
          #tab
          primalTabButton
          type="button"
          role="tab"
          [id]="tab.tabId"
          [attr.aria-controls]="tab.panelId"
          [attr.aria-selected]="i === current()"
          [attr.tabindex]="i === current() ? 0 : -1"
          [disabled]="tab.disabled()"
          [unavailable]="tab.unavailable()"
          (click)="selected.set(i)"
        >
          {{ tab.label() }}
        </button>
      }
    </div>
    <ng-content />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrimalTabs {
  /** What the tabs are faces of, read aloud: "Report". */
  readonly label = input.required<string>();
  /** The face shown, by its place from 0. */
  readonly selected = model(0);

  protected readonly tabs = contentChildren(PrimalTab);
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('tab');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly current = computed(() => Math.min(Math.max(this.selected(), 0), this.tabs().length - 1));

  constructor() {
    effect(() => {
      const i = this.current();
      this.tabs().forEach((t, n) => t.shown.set(n === i));
    });
  }

  protected key(e: KeyboardEvent): void {
    const tabs = this.tabs();
    const rtl = getComputedStyle(this.host).direction === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    // From the tab under the keyboard: one that can't be opened yet holds the focus without being shown.
    const focused = this.buttons().findIndex((b) => b.nativeElement === e.target);
    const at = focused < 0 ? this.current() : focused;
    const moves: Record<string, () => number> = {
      [forward]: () => this.step(at, 1),
      [back]: () => this.step(at, -1),
      Home: () => this.step(-1, 1),
      End: () => this.step(tabs.length, -1),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    const to = move();
    if (!tabs[to].unavailable()?.trim()) this.selected.set(to);
    this.buttons()[to]?.nativeElement.focus();
  }

  /** The next tab that can be reached, wrapping round. */
  private step(from: number, by: 1 | -1): number {
    const tabs = this.tabs();
    for (let n = 1; n <= tabs.length; n++) {
      const i = (((from + by * n) % tabs.length) + tabs.length) % tabs.length;
      if (!tabs[i].disabled()) return i;
    }
    return from;
  }
}
