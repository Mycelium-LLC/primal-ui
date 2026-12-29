/** Drawing by hand, kept as numbers: the same line at any size, in any colour, on screen and on paper. */
export const PRIMAL_INK = {
  /** The box every signature is drawn in, whatever the size of the pad. */
  width: 900,
  height: 300,
  /** The shortest line, in all, that counts as a signature. */
  least: 90,
  /** Points closer than this to the last one add nothing. */
  step: 4,
  /** The most points kept, so that a path is never longer than 16,000 characters. */
  most: 1000,
} as const;

type Strokes = readonly (readonly number[])[];
const held = (n: number, most: number) => Math.round(Math.min(most, Math.max(0, n)));
const count = (strokes: Strokes) => strokes.reduce((n, stroke) => n + stroke.length / 2, 0);

/** The strokes with these points at the end of the last one. */
export function primalInkAdd(strokes: Strokes, points: readonly (readonly [number, number])[]): Strokes {
  let all = strokes.slice(0, -1);
  let last = [...(strokes.at(-1) ?? [])];
  for (const point of points) {
    const x = held(point[0], PRIMAL_INK.width);
    const y = held(point[1], PRIMAL_INK.height);
    if (last.length && Math.hypot(x - last.at(-2)!, y - last.at(-1)!) < PRIMAL_INK.step) continue;
    if (count(all) + last.length / 2 >= PRIMAL_INK.most) {
      // Someone who draws for a very long time gets a coarser line, never a line that stops.
      all = all.map(half);
      last = half(last);
      if (count(all) + last.length / 2 >= PRIMAL_INK.most) break;
    }
    last.push(x, y);
  }
  return last.length ? [...all, last] : all;
}

/** Every second point, and always the first and the last. */
function half(stroke: readonly number[]): number[] {
  const end = stroke.length / 2 - 1;
  return stroke.filter((_, i) => (i >> 1) % 2 === 0 || i >> 1 === end);
}

/** How long the line is, in all. */
export function primalInkLength(strokes: Strokes): number {
  let length = 0;
  for (const s of strokes) for (let i = 2; i < s.length; i += 2) length += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
  return length;
}

/** The strokes as one SVG path of whole numbers, smooth through the middle of every two points. A tap is a dot. */
export function primalInk(strokes: Strokes): string {
  return strokes
    .map((s) => {
      let path = `M${s[0]} ${s[1]}`;
      for (let i = 2; i < s.length - 2; i += 2) path += `Q${s[i]} ${s[i + 1]} ${Math.round((s[i] + s[i + 2]) / 2)} ${Math.round((s[i + 1] + s[i + 3]) / 2)}`;
      return `${path}L${s.at(-2)} ${s.at(-1)}`;
    })
    .join('');
}
