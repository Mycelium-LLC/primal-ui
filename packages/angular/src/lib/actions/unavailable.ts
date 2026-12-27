import { isPlatformServer } from '@angular/common';
import { DOCUMENT, DestroyRef, ElementRef, PLATFORM_ID, Signal, afterNextRender, effect, inject, isDevMode, signal } from '@angular/core';
import { PrimalAnnouncer } from '../behaviour/announcer';
import { primalLayerId, primalPlace } from '../top-layers/place';

const NAME = 'aria-disabled';
const ABOUT = 'aria-describedby';
/** On a button the server gave a reason, until this code runs. Its value is what the server took off, to put back. */
const EARLY = 'data-early';
/** Fields that send a form on Enter; with two or more, only a submit button does. */
const SENDS = 'input:not([type=checkbox], [type=radio], [type=file], [type=range], [type=color], [type=hidden], [type=button], [type=submit], [type=reset], [type=image])';
const SUBMIT = 'button:not([type=button], [type=reset]), input[type=submit], input[type=image]';

/**
 * What a button does when it can't be pressed yet: it looks disabled, stays reachable, never does
 * its work, and answers a press with the reason, beside it. The reason is also its description, so
 * a screen reader reads it on arrival.
 *
 * Call it once, in a constructor, before the button's own guard: it stops the press first.
 * A button that is working is left alone; it already shows why.
 *
 * A server's page can be pressed before any of this runs. What the browser would do on its own, the
 * server takes off (hold), and this code puts back (release). What Angular saves and hands
 * straight to (click), past every guard, gets the reason instead (answerSaved). Every state of
 * that handover is pressed in a browser by scripts/check-early-press.mjs.
 */
export function primalUnavailable(reason: Signal<string | null | undefined>, working: () => boolean = () => false): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const document = inject(DOCUMENT);
  const announcer = inject(PrimalAnnouncer);
  const destroy = inject(DestroyRef);
  let tip: HTMLElement | undefined;
  let stop: AbortController | undefined;
  /** Whether this wrote aria-disabled: here, or on the server's page. */
  let mine = release(host);
  /** Pressed before the reason could be shown. */
  let asked = false;
  /** In the browser, with the page in place. Before that, an added element would not match the server's page. */
  const placed = signal(false);
  const server = isPlatformServer(inject(PLATFORM_ID));
  /** The server runs this once more after the page's own bindings, such as a link's address. */
  const again = signal(false);

  const why = () => reason()?.trim() || null;
  const describe = (add: boolean) => {
    const ids = (host.getAttribute(ABOUT) ?? '').split(/\s+/).filter((id) => id && id !== tip!.id);
    if (add) ids.push(tip!.id);
    if (ids.length) host.setAttribute(ABOUT, ids.join(' '));
    else host.removeAttribute(ABOUT);
  };
  const create = () => {
    const el = document.createElement('div');
    el.id = primalLayerId('why');
    el.className = 'pr-why';
    el.setAttribute('popover', 'manual');
    return el;
  };
  const hide = () => {
    // Nothing was opened, or this is the server, which has no popovers.
    if (!stop) return;
    stop.abort();
    stop = undefined;
    if (tip!.matches(':popover-open')) tip!.hidePopover();
  };
  const show = () => {
    if (!tip!.matches(':popover-open')) tip!.showPopover();
    const place = () => primalPlace(host, tip!);
    place();
    if (stop) return;
    stop = new AbortController();
    const on = { signal: stop.signal, capture: true };
    window.addEventListener('resize', place, on);
    window.addEventListener('scroll', place, on);
    host.addEventListener('blur', hide, on);
    document.addEventListener('pointerdown', (e) => !host.contains(e.target as Node) && !tip!.contains(e.target as Node) && hide(), on);
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape') return;
        // Escape closes the topmost layer only: this reason, not the dialog or menu it is in.
        e.preventDefault();
        e.stopPropagation();
        hide();
      },
      on,
    );
  };

  const answer = () => {
    show();
    announcer.announce(why()!);
  };
  const refuse = () => {
    // Not in place yet: the effect answers as soon as it is.
    if (tip?.isConnected) answer();
    else asked = true;
  };
  if (!server) answerSaved(host, () => !!why() && !working(), refuse);

  effect(() => {
    const words = why();
    if (server) {
      release(host);
      if (words) hold(host);
      if (!again()) again.set(true);
    }
    if (words) {
      host.setAttribute(NAME, 'true');
      mine = true;
      if (!placed()) return;
      tip ??= create();
      tip.textContent = words;
      // Next to its button in the document, so it takes the button's direction, theme and layer.
      if (!tip.isConnected) host.after(tip);
      describe(true);
      if (stop) primalPlace(host, tip);
      if (asked) answer();
      asked = false;
    } else if (mine) {
      hide();
      asked = false;
      host.removeAttribute(NAME);
      if (tip) describe(false);
      tip?.remove();
      mine = false;
    }
  });
  afterNextRender(() => {
    placed.set(true);
    if (isDevMode() && (host as HTMLButtonElement).disabled) silent(host, 'disabled');
  });

  const press = (event: Event) => {
    if (host.getAttribute(NAME) !== 'true' || working()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const words = why();
    if (words) refuse();
    else if (isDevMode() && !host.hasAttribute(ABOUT) && !host.parentElement?.querySelector('[aria-busy="true"]')) {
      // A moment's hold, or a button beside one that is working, needs no words.
      setTimeout(() => host.isConnected && host.getAttribute(NAME) === 'true' && !why() && silent(host, NAME), 1000);
    }
  };
  host.addEventListener('click', press, { capture: true });
  destroy.onDestroy(() => {
    host.removeEventListener('click', press, { capture: true });
    hide();
    tip?.remove();
  });
}

/** Takes off what the browser would do with a press on its own, on the server's page. */
function hold(host: HTMLElement): void {
  const now: Record<string, string | null> = {};
  const form = host.closest('form');
  if (host.tagName === 'A') {
    // Without its address it goes nowhere, and would leave the tab order.
    now['href'] = null;
    if (!host.hasAttribute('tabindex')) now['tabindex'] = '0';
  } else if (form && host.matches(SUBMIT)) {
    // As a plain button it can still be pressed, and wakes a block that waits for that. But when Enter
    // in a field would then send the form without it, only disabled holds the form back.
    const needed = form.querySelectorAll(SUBMIT).length === 1 && form.querySelectorAll(SENDS).length > 1;
    if (needed) now['type'] = 'button';
    else if (!host.hasAttribute('disabled')) now['disabled'] = '';
  }
  const had = Object.keys(now).map((name) => [name, host.getAttribute(name)]);
  host.setAttribute(EARLY, had.length ? JSON.stringify(had) : '');
  for (const [name, value] of Object.entries(now)) write(host, name, value);
}

/** Puts back what the server took off. True when there was a server's reason on it. */
function release(host: HTMLElement): boolean {
  const had = host.getAttribute(EARLY);
  if (had === null) return false;
  host.removeAttribute(EARLY);
  for (const [name, value] of had ? JSON.parse(had) : []) write(host, name, value);
  return true;
}

function write(host: HTMLElement, name: string, value: string | null): void {
  if (value === null) host.removeAttribute(name);
  else host.setAttribute(name, value);
}

/**
 * Angular keeps the (click) handlers of a server's page on the element, and calls them with the
 * presses it saved. While there is a reason, it finds this answer there instead. Angular has no
 * public way to stop such a press; if the name it uses changes, check:early fails.
 */
function answerSaved(host: HTMLElement, refused: () => boolean, answer: () => void): void {
  if (!host.hasAttribute('jsaction')) return;
  const saved = (event: Event) => {
    event.stopPropagation();
    answer();
  };
  class Handlers extends Map<string, ((event: Event) => void)[]> {
    override get(type: string) {
      return type === 'click' && refused() ? [saved] : super.get(type);
    }
  }
  (host as unknown as { __jsaction_fns?: Handlers }).__jsaction_fns = new Handlers();
}

function silent(host: HTMLElement, how: string): void {
  const name = host.getAttribute('aria-label') ?? host.textContent?.trim();
  console.warn(`Primal: "${name}" can't be pressed (${how}) and doesn't say why. Use [unavailable]="reason" instead, with the words a person needs: "Add a photo first."`);
}
