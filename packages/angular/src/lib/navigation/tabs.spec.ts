import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMAL_NAVIGATION } from './index';

@Component({
  imports: [PRIMAL_NAVIGATION],
  template: `
    <primal-tabs label="Report" [(selected)]="at">
      <primal-tab label="Summary">One</primal-tab>
      <primal-tab label="Forecast" [unavailable]="why()">Two</primal-tab>
      <primal-tab label="Archive" disabled>Three</primal-tab>
      <primal-tab label="History">Four</primal-tab>
    </primal-tabs>
  `,
})
class Page {
  readonly at = signal(0);
  readonly why = signal<string | null>('Forecast needs three months of data.');
}

describe('tabs', () => {
  it('reaches a tab that can not be opened yet, moves on from it, and opens it once it can be', () => {
    HTMLElement.prototype.showPopover ??= () => {};
    HTMLElement.prototype.hidePopover ??= () => {};
    const matches = Element.prototype.matches;
    Element.prototype.matches = function (this: Element, s: string) {
      return s === ':popover-open' ? false : matches.call(this, s);
    } as typeof matches;
    const fixture = TestBed.createComponent(Page);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const tabs = [...fixture.nativeElement.querySelectorAll('[role=tab]')] as HTMLButtonElement[];
    const right = () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));

    tabs[0].focus();
    right();
    expect(document.activeElement).toBe(tabs[1]);
    expect(page.at()).toBe(0);
    tabs[1].click();
    expect(page.at()).toBe(0);
    expect(tabs[1].getAttribute('aria-disabled')).toBe('true');
    right();
    expect(document.activeElement).toBe(tabs[3]);
    expect(page.at()).toBe(3);

    page.why.set(null);
    fixture.detectChanges();
    tabs[1].click();
    expect(page.at()).toBe(1);
    fixture.destroy();
    Element.prototype.matches = matches;
  });
});
