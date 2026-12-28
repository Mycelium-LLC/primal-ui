import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { primalPlace, primalSettle } from './place';

/** jsdom lays nothing out, so the sizes are written here. What a browser makes of it is tested by scripts/check-early-press.mjs. */
describe('primalPlace', () => {
  let trigger: HTMLElement;
  let layer: HTMLElement;
  const box = (el: HTMLElement, rect: () => DOMRect) => {
    el.getBoundingClientRect = rect;
    el.getClientRects = () => [rect()] as unknown as DOMRectList;
  };
  /** A window this high, a button 30 high at `at`, and a layer with this much in it. */
  const stage = (height: number, at: number, content: number) => {
    vi.stubGlobal('innerHeight', height);
    box(trigger, () => new DOMRect(100, at, 80, 30));
    const shown = () => Math.min(content, parseFloat(layer.style.maxBlockSize || '9999'));
    Object.defineProperties(layer, {
      offsetWidth: { configurable: true, get: () => 200 },
      offsetHeight: { configurable: true, get: shown },
      clientHeight: { configurable: true, get: shown },
      scrollHeight: { configurable: true, get: () => content },
    });
    box(layer, () => new DOMRect(parseFloat(layer.style.left), parseFloat(layer.style.top), 200, shown()));
  };
  const top = () => layer.getBoundingClientRect().top;
  const bottom = () => layer.getBoundingClientRect().bottom;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000);
    trigger = document.body.appendChild(document.createElement('button'));
    layer = document.body.appendChild(document.createElement('div'));
    layer.style.overflowY = 'auto';
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('opens below, or above when there is more room, at its own height', () => {
    stage(900, 100, 200);
    primalPlace(trigger, layer);
    expect([top(), bottom()]).toEqual([136, 336]);
    stage(900, 800, 200);
    primalPlace(trigger, layer);
    expect([top(), bottom()]).toEqual([594, 794]);
    expect(layer.style.maxBlockSize).toBe('');
  });

  it('scrolls in the larger room of a short window, beside its trigger, and grows back', () => {
    stage(400, 150, 300);
    primalPlace(trigger, layer);
    expect([top(), bottom()]).toEqual([186, 392]);
    stage(400, 220, 300);
    primalPlace(trigger, layer);
    expect([top(), bottom()]).toEqual([8, 214]);
    stage(900, 220, 300);
    primalPlace(trigger, layer);
    expect([top(), bottom()]).toEqual([256, 556]);
  });

  it('covers its trigger only when neither side has room, and stays in the window', () => {
    stage(160, 60, 300);
    primalPlace(trigger, layer);
    expect([top(), bottom()]).toEqual([32, 152]);
    stage(80, 20, 300);
    primalPlace(trigger, layer);
    expect([top(), bottom()]).toEqual([8, 72]);
  });

  it('holds back a second press only in a layer over what was pressed, and only for a moment', () => {
    const ran = vi.fn();
    const item = layer.appendChild(document.createElement('button'));
    item.addEventListener('click', ran);
    const click = (detail: number) => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail });
      // By the clock that stands still here.
      Object.defineProperty(event, 'timeStamp', { value: performance.now() });
      item.dispatchEvent(event);
    };

    stage(900, 100, 200);
    primalPlace(trigger, layer);
    primalSettle(layer, trigger);
    click(2);
    expect(ran).toHaveBeenCalledTimes(1);

    stage(160, 60, 300);
    primalPlace(trigger, layer);
    primalSettle(layer, trigger);
    expect(layer.hasAttribute('data-settling')).toBe(true);
    click(2);
    expect(ran).toHaveBeenCalledTimes(1);
    // The keyboard presses what has the focus, wherever it is.
    click(0);
    expect(ran).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1001);
    expect(layer.hasAttribute('data-settling')).toBe(false);
    click(1);
    expect(ran).toHaveBeenCalledTimes(3);

    // Opened again with the keyboard: nothing is left of the wait before.
    primalSettle(layer, trigger);
    primalSettle(layer, null);
    expect(layer.hasAttribute('data-settling')).toBe(false);
    click(1);
    expect(ran).toHaveBeenCalledTimes(4);
  });
});
