/** Which side of its trigger a layer prefers. It moves to the other side when this one has no room. */
export type PrimalSide = 'below' | 'above';

/** The space between a trigger and its layer, and between a layer and the window's edge. */
const GAP = 6;
const EDGE = 8;
/** The least height a layer that scrolls is given. With less room than this on both sides, it covers its trigger. */
const LEAST = 120;
/** How long a layer over what was pressed waits, so a second press on the way in doesn't press what opened under it. */
const HOLD = 1000;

/**
 * Puts a fixed layer (a popover, menu or tooltip) against its trigger: on its preferred side
 * unless the other has clearly more room, its start edge lined up with the trigger's start edge
 * in the trigger's own direction, and kept inside the window. One that scrolls is made as low as
 * the room it has, so that it doesn't cover its trigger.
 */
export function primalPlace(trigger: HTMLElement, layer: HTMLElement, side: PrimalSide = 'below', centre = false): void {
  const t = trigger.getBoundingClientRect();
  const width = layer.offsetWidth;
  let height = layer.offsetHeight;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;

  const roomBelow = vh - t.bottom - GAP - EDGE;
  const roomAbove = t.top - GAP - EDGE;
  const wantsBelow = side === 'below';
  const below = wantsBelow ? roomBelow >= height || roomBelow >= roomAbove : !(roomAbove >= height || roomAbove >= roomBelow);

  const scrolls = /auto|scroll/.test(getComputedStyle(layer).overflowY);
  if (scrolls) {
    // Its whole height, also when it is held lower now: asking for it by letting go would lose how far it is scrolled.
    const whole = layer.scrollHeight + height - layer.clientHeight;
    const most = Math.max(below ? roomBelow : roomAbove, Math.min(LEAST, vh - 2 * EDGE));
    layer.toggleAttribute('data-scrolls', whole > most);
    layer.style.maxBlockSize = whole > most ? `${Math.floor(most)}px` : '';
    height = layer.offsetHeight;
  }

  const rtl = getComputedStyle(trigger).direction === 'rtl';
  let left = centre ? t.left + t.width / 2 - width / 2 : rtl ? t.right - width : t.left;
  left = Math.min(Math.max(EDGE, left), vw - width - EDGE);
  const top = below ? t.bottom + GAP : t.top - GAP - height;

  layer.style.left = `${Math.round(left)}px`;
  // With too little room on both sides it covers its trigger rather than run off the window.
  layer.style.top = `${Math.round(Math.max(EDGE, Math.min(top, vh - height - EDGE)))}px`;
  layer.toggleAttribute('data-above', !below);
}

/**
 * Once a layer is open and placed: if it lies over `pressed`, what it was opened with, presses in it
 * wait a moment, and it shows that. The second press of a double click would otherwise run whatever
 * opened under the pointer. The keyboard doesn't press by place, and never waits: null when it was
 * opened that way.
 */
export function primalSettle(layer: HTMLElement, pressed: HTMLElement | DOMRect | null): void {
  settling.get(layer)?.();
  if (!pressed) return;
  const l = layer.getBoundingClientRect();
  // Words that wrap have a box for every line.
  const boxes = pressed instanceof HTMLElement ? [...pressed.getClientRects()] : [pressed];
  if (!boxes.some((b) => b.left < l.right && b.right > l.left && b.top < l.bottom && b.bottom > l.top)) return;
  // By the time of the press, not of its arrival: a busy page hears it late.
  const until = performance.now() + HOLD;
  const wait = (event: MouseEvent) => {
    if (!event.detail || event.timeStamp > until) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  layer.addEventListener('click', wait, { capture: true });
  layer.setAttribute('data-settling', '');
  const shown = setTimeout(() => layer.removeAttribute('data-settling'), HOLD);
  settling.set(layer, () => {
    clearTimeout(shown);
    layer.removeEventListener('click', wait, { capture: true });
    layer.removeAttribute('data-settling');
    settling.delete(layer);
  });
}
/** Ends that wait early: whoever has done something in the layer since is there on purpose. */
export const primalSettled = (layer: HTMLElement) => settling.get(layer)?.();
/** How to end the wait of each layer that has had one. */
const settling = new WeakMap<HTMLElement, () => void>();

let next = 0;
/** A unique id for a layer and the things that point at it. */
export const primalLayerId = (kind: string) => `pr-${kind}-${++next}`;

/** Everything in a layer the keyboard can reach, in order. */
export function primalFocusables(root: HTMLElement): HTMLElement[] {
  return [
    ...root.querySelectorAll<HTMLElement>(
      'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"]), summary',
    ),
  ].filter((el) => !el.closest('[hidden], [inert]'));
}

/** The open layer of this class that describes the host: its tooltip, or the reason it can't be pressed. */
export function primalOpenBeside(host: HTMLElement, name: string): HTMLElement | undefined {
  const ids = (host.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  return ids.map((id) => host.ownerDocument.getElementById(id)).find((el) => el?.classList.contains(name) && el.matches(':popover-open')) ?? undefined;
}
