import { isPlatformServer } from '@angular/common';
import { DOCUMENT, DestroyRef, ElementRef, PLATFORM_ID, Signal, afterNextRender, effect, inject, isDevMode, signal } from '@angular/core';
import { PrimalAnnouncer } from '../behaviour/announcer';
import { primalLayerId, primalOpenBeside, primalPlace } from '../top-layers/place';

const NAME = 'aria-disabled';
const ABOUT = 'aria-describedby';
/** On what the server's page holds back, until this code runs. Its value is the app's own aria-disabled, if it had one. */
const EARLY = 'data-early';
/** The value of the attribute that holds it, to tell ours from the app's own `disabled`. */
const OURS = 'held';

/**
 * What a button does when it can't be pressed yet: it looks disabled, stays reachable, never does
 * its work, and answers a press with the reason, beside it. The reason is also its description, so
 * a screen reader reads it on arrival.
 *
 * Call it once, in a constructor, before the button's own guard: it stops the press first.
 * A button that is working is left alone; it already shows why.
 *
 * A server's page can be pressed before any of this runs, where no guard is listening. So there the
 * browser itself holds it back: disabled, or inert on a link, which has no disabled. Nothing can be
 * pressed, sent, reset or opened, and there is no press for Angular to save. This code lets go as it
 * starts, with its guard in place. scripts/check-early-press.mjs presses every state of that.
 *
 * Returns the server's hold. Call it in ngAfterViewChecked: only there is the app's own [disabled] in
 * place, and it can come off the button at any time while the server waits for its data.
 */
export function primalUnavailable(reason: Signal<string | null | undefined>, working: () => boolean = () => false): () => void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const document = inject(DOCUMENT);
  const announcer = inject(PrimalAnnouncer);
  const destroy = inject(DestroyRef);
  let tip: HTMLElement | undefined;
  let stop: AbortController | undefined;
  /** Whether this wrote aria-disabled: here, or on the server's page. */
  let mine = false;
  /** What aria-disabled the app had on it before, to put back. */
  let own: string | null = null;
  /** Pressed before the reason could be shown. */
  let asked = false;
  /** In the browser, with the page in place. Before that, an added element would not match the server's page. */
  const placed = signal(false);
  const server = isPlatformServer(inject(PLATFORM_ID));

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
    // One set of words at a time: a tooltip of its own gives way.
    const tooltip = primalOpenBeside(host, 'pr-tooltip');
    tooltip?.hidePopover();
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

  effect(() => {
    const words = why();
    if (words) {
      if (!mine) own = host.getAttribute(NAME);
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
      if (own === null) host.removeAttribute(NAME);
      else host.setAttribute(NAME, own);
      if (tip) describe(false);
      tip?.remove();
      mine = false;
    }
  });
  afterNextRender(() => {
    placed.set(true);
    if (isDevMode() && (host as HTMLButtonElement).disabled) silent(host, 'disabled');
  });
  if (isDevMode() && !server) {
    effect(() => {
      const words = reason();
      if (typeof words === 'string' && !words.trim()) console.warn(`Primal: "${named(host)}" has [unavailable] with no words, so it can be pressed. Give it the reason, or null when it can be pressed.`);
    });
  }

  const press = (event: Event) => {
    // A middle click opens a link in a new tab, and arrives as auxclick; the other buttons do nothing here.
    if (event.type === 'auxclick' && (event as MouseEvent).button !== 1) return;
    if ((host.getAttribute(NAME) !== 'true' && !why()) || working()) return;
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
  if (host.tagName === 'A') host.addEventListener('auxclick', press, { capture: true });
  const held = release(host);
  mine = held !== null;
  own = held || null;
  destroy.onDestroy(() => {
    host.removeEventListener('click', press, { capture: true });
    host.removeEventListener('auxclick', press, { capture: true });
    hide();
    tip?.remove();
  });
  return () => {
    if (!server) return;
    if (why()) hold(host, own);
    else release(host);
  };
}

const HELD = (host: HTMLElement) => (host.tagName === 'A' ? 'inert' : 'disabled');

/** Holds it back on the server's page. */
function hold(host: HTMLElement, own: string | null): void {
  host.setAttribute(EARLY, own ?? '');
  if (!host.hasAttribute(HELD(host))) host.setAttribute(HELD(host), OURS);
  // Firefox remembers over a reload that release took `disabled` off, and takes it off the new page too.
  // Not with this, so it stays on.
  if (host.tagName !== 'A') host.setAttribute('autocomplete', 'off');
}

/** Lets go of it, and leaves the app's own `disabled` alone. Null when the server hadn't held it. */
function release(host: HTMLElement): string | null {
  const own = host.getAttribute(EARLY);
  if (own === null) return null;
  host.removeAttribute(EARLY);
  if (host.getAttribute(HELD(host)) === OURS) host.removeAttribute(HELD(host));
  return own;
}

const named = (host: HTMLElement) => host.getAttribute('aria-label') ?? host.textContent?.trim();

function silent(host: HTMLElement, how: string): void {
  console.warn(`Primal: "${named(host)}" can't be pressed (${how}) and doesn't say why. Use [unavailable]="reason" instead, with the words a person needs: "Add a photo first."`);
}
