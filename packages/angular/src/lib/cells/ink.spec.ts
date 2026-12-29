import { PRIMAL_INK, primalInk, primalInkAdd, primalInkLength } from './ink';

/** What the docs tell a server to accept. */
const PATH = /^(M\d+ \d+(Q\d+ \d+ \d+ \d+)*L\d+ \d+)+$/;

describe('ink', () => {
  it('draws whole numbers inside its box, smooth through the middle of every two points', () => {
    const strokes = primalInkAdd([[]], [[10.4, 20.2], [50, 60], [100, 20], [2000, -50]]);
    expect(primalInk(strokes)).toBe('M10 20Q50 60 75 40Q100 20 500 10L900 0');
    expect(primalInk(strokes)).toMatch(PATH);
  });

  it('keeps a tap as a dot, and skips points that add nothing', () => {
    expect(primalInk(primalInkAdd([[]], [[10, 10], [11, 11], [12, 10]]))).toBe('M10 10L10 10');
    expect(primalInkLength([[10, 10]])).toBe(0);
    expect(primalInkLength([[0, 0, 30, 40], [5, 5]])).toBe(50);
  });

  it('gets coarser rather than longer, and never stops', () => {
    let strokes: readonly (readonly number[])[] = [];
    for (let s = 0; s < 40; s++) {
      strokes = [...strokes, []];
      for (let i = 0; i < 200; i++) strokes = primalInkAdd(strokes, [[(i * 37) % 900, (i * 91 + s) % 300]]);
    }
    const path = primalInk(strokes);
    expect(strokes).toHaveLength(40);
    expect(path).toMatch(PATH);
    expect(path.length).toBeLessThanOrEqual(16_000);
    expect(strokes.at(-1)!.slice(-2)).toEqual([(199 * 37) % 900, (199 * 91 + 39) % 300]);
  });

  it('stays short under a thousand taps too', () => {
    let strokes: readonly (readonly number[])[] = [];
    for (let i = 0; i < 1500; i++) strokes = primalInkAdd([...strokes, []], [[(i * 7) % 900, (i * 3) % 300]]);
    expect(strokes.length).toBeLessThanOrEqual(PRIMAL_INK.most);
    expect(primalInk(strokes)).toMatch(PATH);
    expect(primalInk(strokes).length).toBeLessThanOrEqual(16_000);
  });
});
