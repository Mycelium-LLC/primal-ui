import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PrimalMenu, PrimalMenuItem, PrimalMenuTrigger } from '../navigation/menu';
import { PrimalTooltip } from '../top-layers/tooltip';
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

  it('works once the reason is gone, whatever aria-disabled the app writes beside it', async () => {
    @Component({
      imports: [PRIMAL_ACTIONS],
      template: `
        <button primalButton type="button" [attr.aria-disabled]="!photo()" [unavailable]="why()" (click)="presses = presses + 1">Send Post</button>
        <button primalButton type="button" [unavailable]="why()" [attr.aria-disabled]="!photo()" (click)="presses = presses + 1">Send Post</button>
        <button primalButton type="button" [attr.aria-disabled]="photo() ? null : 'true'" [unavailable]="why()" [run]="run">Send Post</button>
        <button primalButton type="button" aria-disabled="true" [unavailable]="why()" (click)="presses = presses + 1">Send Post</button>
      `,
    })
    class Both {
      readonly photo = signal(false);
      readonly why = () => (this.photo() ? null : 'Add a photo first.');
      presses = 0;
      readonly run = () => void this.presses++;
    }
    const fixture = TestBed.createComponent(Both);
    document.body.append(fixture.nativeElement);
    const page = fixture.componentInstance;
    const buttons = [...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[];
    // Twice round: the second reason must not leave anything behind either.
    for (const round of [1, 2]) {
      page.photo.set(false);
      fixture.detectChanges();
      buttons.forEach((b) => b.click());
      expect(page.presses).toBe((round - 1) * buttons.length);
      page.photo.set(true);
      fixture.detectChanges();
      for (const b of buttons) {
        expect(b.getAttribute('aria-disabled')).not.toBe('true');
        b.click();
      }
      expect(page.presses).toBe(round * buttons.length);
      // The one with [run] is busy for a moment.
      await new Promise((done) => setTimeout(done, 600));
    }
    fixture.destroy();
  });

  it('warns about a reason without words', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    @Component({ imports: [PRIMAL_ACTIONS], template: `<button primalButton type="button" unavailable>Send Post</button>` })
    class Bare {}
    TestBed.createComponent(Bare).detectChanges();
    expect(warn.mock.calls.flat().join()).toContain('"Send Post" has [unavailable] with no words');
    warn.mockRestore();
  });

  it('stops a middle click on a link, and says why', () => {
    @Component({ imports: [PRIMAL_ACTIONS], template: `<a primalButton href="#post" unavailable="Save the post first.">Open Post</a>` })
    class Linked {}
    const fixture = TestBed.createComponent(Linked);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a') as HTMLElement;
    const middle = new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true });
    link.dispatchEvent(middle);
    expect(middle.defaultPrevented).toBe(true);
    expect(open.has(link.nextElementSibling!)).toBe(true);
    const right = new MouseEvent('auxclick', { button: 2, bubbles: true, cancelable: true });
    link.dispatchEvent(right);
    expect(right.defaultPrevented).toBe(false);
    fixture.destroy();
  });

  it('shows the reason instead of its tooltip, never both', () => {
    @Component({ imports: [PRIMAL_ACTIONS, PrimalTooltip], template: `<button primalIconButton type="button" label="Copy Link" primalTooltip="Copies it, ⌘C" unavailable="Publish the post first.">+</button>` })
    class Both {}
    const fixture = TestBed.createComponent(Both);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const tooltip = fixture.nativeElement.querySelector('.pr-tooltip') as HTMLElement;
    tooltip.showPopover();
    button.click();
    expect(open.has(tooltip)).toBe(false);
    expect([...open].map((el) => el.textContent)).toEqual(['Publish the post first.']);
    fixture.destroy();
  });
});
