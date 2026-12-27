import { isPlatformServer } from '@angular/common';
import { DOCUMENT, DestroyRef, ElementRef, PLATFORM_ID, Signal, afterNextRender, effect, inject, isDevMode, signal } from '@angular/core';
import { PrimalAnnouncer } from '../behaviour/announcer';
import { primalLayerId, primalPlace } from '../top-layers/place';

const NAME = 'aria-disabled';
const ABOUT = 'aria-describedby';
/**
 * On a server's page, until this code runs: held back by the browser itself (primal.css lets the
 * press through to what is around it). An attribute, because Angular rewrites the class when it takes over.
 */
const EARLY = 'data-early';

/**
 * What a button does when it can't be pressed yet: it looks disabled, stays reachable, never does
 * its work, and answers a press with the reason, beside it. The reason is also its description, so
 * a screen reader reads it on arrival.
 *
 * Call it once, in a constructor, before the button's own guard: it stops the press first.
 * A button that is working is left alone; it already shows why.
 *
 * A server's page can be pressed before any of this runs, and Angular then hands the press straight
 * to (click), past every guard. So the server's page holds the button back natively, and the
 * browser takes that off once the reason can be shown.
 */
export function primalUnavailable(reason: Signal<string | null | undefined>, working: () => boolean = () => false): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const document = inject(DOCUMENT);
  const announcer = inject(PrimalAnnouncer);
  const destroy = inject(DestroyRef);
  let tip: HTMLElement | undefined;
  let stop: AbortController | undefined;
  let mine = false;
  /** In the browser, with the page in place. Before that, an added element would not match the server's page. */
  const placed = signal(false);
  const server = isPlatformServer(inject(PLATFORM_ID));
  // A link has no disabled, so it is inert.
  const held = host.tagName === 'A' ? 'inert' : 'disabled';
  const early = (hold: boolean) => {
    if (hold === host.hasAttribute(EARLY) || (hold && host.hasAttribute(held))) return;
    host.toggleAttribute(EARLY, hold);
    host.toggleAttribute(held, hold);
  };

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

  effect(() => {
    const words = why();
    if (server) early(!!words);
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
    } else if (mine) {
      hide();
      host.removeAttribute(NAME);
      if (tip) describe(false);
      tip?.remove();
      mine = false;
    }
  });
  afterNextRender(() => {
    early(false);
    placed.set(true);
    if (isDevMode() && (host as HTMLButtonElement).disabled) silent(host, 'disabled');
  });

  const press = (event: Event) => {
    if (host.getAttribute(NAME) !== 'true' || working()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const words = why();
    if (words && tip) {
      show();
      announcer.announce(words);
    } else if (!words && isDevMode() && !host.hasAttribute(ABOUT) && !host.parentElement?.querySelector('[aria-busy="true"]')) {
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

function silent(host: HTMLElement, how: string): void {
  const name = host.getAttribute('aria-label') ?? host.textContent?.trim();
  console.warn(`Primal: "${name}" can't be pressed (${how}) and doesn't say why. Use [unavailable]="reason" instead, with the words a person needs: "Add a photo first."`);
}
