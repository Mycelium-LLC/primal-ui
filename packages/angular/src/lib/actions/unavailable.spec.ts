import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PrimalMenu, PrimalMenuItem, PrimalMenuTrigger } from '../navigation/menu';
import { PRIMAL_ACTIONS } from './index';

@Component({
  imports: [PRIMAL_ACTIONS, PrimalMenuItem],
  template: `
    <p id="note">Goes to 14 people.</p>
    <button primalButton type="button" aria-describedby="note" [unavailable]="reason()" [run]="run" (click)="pressed()">Send Post</button>
    <button primalIconButton type="button" label="Copy Link" [unavailable]="reason()" (click)="pressed()"></button>
    <button primalMenuItem type="button" [unavailable]="reason()" (click)="pressed()">Publish Report</button>
  `,
})
class Page {
  readonly reason = signal<string | null>('Add a photo first.');
  ran = 0;
  presses = 0;
  readonly run = () => void this.ran++;
  readonly pressed = () => void this.presses++;
}

describe('unavailable', () => {
  // The test page has no popover, so it is stood in for here; the real one is walked through in a browser.
  const open = new Set<Element>();
  const matches = Element.prototype.matches;
  beforeEach(() => {
    open.clear();
    Element.prototype.matches = function (this: Element, selector: string) {
      return selector === ':popover-open' ? open.has(this) : matches.call(this, selector);
    } as typeof matches;
    Object.assign(HTMLElement.prototype, {
      showPopover(this: Element) { open.add(this); },
      hidePopover(this: Element) { open.delete(this); },
    });
  });
  afterEach(() => (Element.prototype.matches = matches));

  const setup = () => {
    const fixture = TestBed.createComponent(Page);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const buttons = [...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[];
    return { fixture, page: fixture.componentInstance, buttons, done: () => fixture.destroy() };
  };

  it('answers a press with the reason, and never does the work', () => {
    const { page, buttons, done } = setup();
    for (const button of buttons) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.disabled).toBe(false);
      button.click();
      const why = button.nextElementSibling!;
      expect(why.textContent).toBe('Add a photo first.');
      expect(open.has(why)).toBe(true);
      expect(button.getAttribute('aria-describedby')!.split(' ')).toContain(why.id);
    }
    expect(page.presses).toBe(0);
    expect(page.ran).toBe(0);
    done();
    expect(document.querySelectorAll('.pr-why').length).toBe(0);
  });

  it('keeps your own description, follows the reason, and works once it is gone', () => {
    const { fixture, page, buttons, done } = setup();
    const [send] = buttons;
    expect(send.getAttribute('aria-describedby')).toMatch(/^note pr-why-/);
    send.click();
    page.reason.set('Write your post first.');
    fixture.detectChanges();
    expect(send.nextElementSibling!.textContent).toBe('Write your post first.');
    expect(open.size).toBe(1);
    page.reason.set(null);
    fixture.detectChanges();
    expect(open.size).toBe(0);
    expect(send.hasAttribute('aria-disabled')).toBe(false);
    expect(send.getAttribute('aria-describedby')).toBe('note');
    buttons.forEach((b) => b.click());
    expect(page.presses).toBe(3);
    expect(page.ran).toBe(1);
    done();
  });

  it('closes on Escape and on a press elsewhere, not on its own button', () => {
    const { buttons, done } = setup();
    const [send] = buttons;
    send.click();
    send.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(open.size).toBe(1);
    let reached = false;
    const outer = () => (reached = true);
    document.body.addEventListener('keydown', outer);
    send.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    document.body.removeEventListener('keydown', outer);
    expect(open.size).toBe(0);
    expect(reached).toBe(false);
    send.click();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(open.size).toBe(0);
    done();
  });

  it('keeps a menu closed from the keyboard too, and says why', async () => {
    @Component({
      imports: [PRIMAL_ACTIONS, PrimalMenu, PrimalMenuTrigger, PrimalMenuItem],
      template: `
        <primal-menu label="Post actions">
          <button primalMenuTrigger primalButton type="button" [unavailable]="reason()">Show Actions</button>
          <button primalMenuItem type="button">Rename Post</button>
        </primal-menu>
      `,
    })
    class MenuPage {
      readonly reason = signal<string | null>('Save the post first.');
    }
    const fixture = TestBed.createComponent(MenuPage);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const menu = fixture.nativeElement.querySelector('.pr-menu') as HTMLElement;
    const press = (key: string) => button.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    for (const key of ['ArrowDown', 'ArrowUp', 'Enter', ' ']) press(key);
    expect(open.has(menu)).toBe(false);
    expect(open.has(button.nextElementSibling!)).toBe(true);
    fixture.componentInstance.reason.set(null);
    fixture.detectChanges();
    press('ArrowDown');
    expect(open.has(menu)).toBe(true);
    fixture.destroy();
  });
});
