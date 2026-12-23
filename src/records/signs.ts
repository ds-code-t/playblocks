// The signs a page warns with, found in a picture at whatever size they are drawn: a red circle, octagon,
// triangle or diamond with a cross or an exclamation mark in it, and a yellow or orange triangle or circle
// with an exclamation mark. Every icon set draws the same few, filled or as an outline, so they are kept as
// shapes, not as pictures: what has the sign's colour is cut out of the picture, and its drawing is
// compared with each shape drawn at that very size. How alike they are is the lower of two, the whole
// sign's and its mark's alone, so a red circle with a number in it is no error.
import { type Box, cropImg, type Img } from '../search-core/index.ts';

type Shape = 'circle' | 'octagon' | 'diamond' | 'triangle' | 'sharp triangle';
type Mark = 'cross' | 'exclamation';

/** A sign known by name: its colour, a stretch of the colour wheel in degrees, and what is drawn. */
interface Sign {
  hues: [from: number, to: number];
  drawn: [Shape, Mark][];
}

const SIGNS: Record<string, Sign> = {
  'error-icon': {
    hues: [338, 15],
    drawn: [
      ['circle', 'cross'],
      ['circle', 'exclamation'],
      ['octagon', 'cross'],
      ['octagon', 'exclamation'],
      ['diamond', 'cross'],
      ['triangle', 'exclamation'],
      ['sharp triangle', 'exclamation'],
    ],
  },
  'warning-icon': {
    hues: [18, 62],
    drawn: [
      ['circle', 'exclamation'],
      ['triangle', 'exclamation'],
      ['sharp triangle', 'exclamation'],
    ],
  },
};

/** The names a sign is looked for by. */
export const SIGN_NAMES = Object.keys(SIGNS);

/** A sign's side in dots: in a smaller one nobody tells the mark, and a larger one is a picture. */
const SIDE = { least: 11, most: 96 };
/** The least colour of a dot of a sign: its strongest of red, green and blue over its weakest, of 255. */
const COLOURED = 56;
/**
 * How the sets draw them, in parts of the sign's side: the line of an outline (0 is a filled sign, its
 * mark left out), half the width of its mark's lines, how far a cross reaches from the middle, and how
 * much longer than most an exclamation mark is.
 */
const HANDS = [
  { line: 0, thin: 0.05, reach: 0.13, longer: 0 },
  { line: 0, thin: 0.06, reach: 0.19, longer: 0 },
  { line: 0, thin: 0.035, reach: 0.2, longer: 0.06 },
  { line: 0.075, thin: 0.04, reach: 0.12, longer: 0 },
  { line: 0.075, thin: 0.04, reach: 0.2, longer: 0.06 },
  { line: 0.09, thin: 0.05, reach: 0.18, longer: 0 },
];
type Hand = (typeof HANDS)[number];

/** `Math.hypot` of two, which takes ten times as long: it is asked for each dot of each drawing. */
const length = (x: number, y: number) => Math.sqrt(x * x + y * y);

/** How far a point is from a line between two others. */
function fromLine(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return length(x - ax - t * dx, y - ay - t * dy);
}

/** How deep a point (0 to 1 each way, from the top left) lies in a shape; outside it, below 0. */
function inShape(shape: Shape, x: number, y: number): number {
  const [cx, cy] = [Math.abs(x - 0.5), Math.abs(y - 0.5)];
  if (shape === 'circle') return 0.5 - length(cx, cy);
  if (shape === 'octagon') return Math.min(0.5 - Math.max(cx, cy), (Math.SQRT1_2 - cx - cy) * Math.SQRT1_2);
  if (shape === 'diamond') {
    // Round corners: a smaller one, and what is near it.
    const [round, tip] = [0.1, 0.4];
    const out = (cx + cy - tip) * Math.SQRT1_2;
    if (out <= 0 || Math.abs(cx - cy) <= tip) return round - out;
    return round - (cx > cy ? length(cx - tip, cy) : length(cx, cy - tip));
  }
  // The same of a triangle.
  const round = shape === 'triangle' ? 0.1 : 0.01;
  const [top, foot, half] = [round * 1.1, 1 - round, 0.5 - round];
  const slant = ((foot - top) * cx - half * (y - top)) / length(half, foot - top);
  const out = Math.max(slant, y - foot);
  return (
    round -
    (out <= 0 ? out : Math.min(fromLine(cx, y, 0, top, half, foot), fromLine(cx, y, 0, foot, half, foot)))
  );
}

/** Where an exclamation mark's bar begins and ends and its dot stands, down from a shape's top. */
const MARKS: Record<Shape, [from: number, to: number, dot: number]> = {
  circle: [0.28, 0.52, 0.7],
  octagon: [0.28, 0.52, 0.7],
  diamond: [0.28, 0.52, 0.7],
  triangle: [0.35, 0.57, 0.75],
  'sharp triangle': [0.41, 0.62, 0.79],
};

/** The same in a mark. */
function inMark(mark: Mark, shape: Shape, { thin, reach, longer }: Hand, x: number, y: number): number {
  const cx = Math.abs(x - 0.5);
  if (mark === 'cross') return thin - fromLine(cx, Math.abs(y - 0.5), 0, 0, reach, reach);
  const [from, to, dot] = MARKS[shape];
  return Math.max(
    thin - fromLine(cx, y, 0, from - longer, 0, to + longer),
    thin * 1.15 - length(cx, y - dot - longer),
  );
}

/** Two numbers a dot of the picture: how much of the sign's colour it has, and what a drawing has there. */
class Likeness {
  #n = 0;
  #a = 0;
  #b = 0;
  #aa = 0;
  #bb = 0;
  #ab = 0;
  add(a: number, b: number): void {
    this.#n++;
    this.#a += a;
    this.#b += b;
    this.#aa += a * a;
    this.#bb += b * b;
    this.#ab += a * b;
  }
  get value(): number {
    const n = this.#n;
    const over = this.#ab - (this.#a * this.#b) / n;
    const a = this.#aa - (this.#a * this.#a) / n;
    const b = this.#bb - (this.#b * this.#b) / n;
    return a > n / 1000 && b > n / 1000 ? over / Math.sqrt(a * b) : 0;
  }
}

/** A part of a picture, each dot by how much of a sign's colour it has. */
interface Ink {
  width: number;
  height: number;
  v: Float32Array;
}

/** How alike what stands in a box and a drawing in it are. */
function alike(ink: Ink, [left, top, w, h]: Box, [shape, mark]: [Shape, Mark], hand: Hand): number {
  const side = (w + h) / 2;
  const covered = (d: number) => Math.max(0, Math.min(1, d * side + 0.5));
  const whole = new Likeness();
  const inside = new Likeness();
  for (let j = 0; j < ink.height; j++)
    for (let i = 0; i < ink.width; i++) {
      const [x, y] = [(i + 0.5 - left) / w, (j + 0.5 - top) / h];
      const d = inShape(shape, x, y);
      const m = covered(inMark(mark, shape, hand, x, y));
      const drawn = hand.line ? Math.max(covered(d) - covered(d - hand.line), m) : covered(d) * (1 - m);
      const there = ink.v[j * ink.width + i];
      whole.add(there, drawn);
      if (d > 0.14) inside.add(there, drawn);
    }
  return Math.min(whole.value, inside.value);
}

/** Each dot's colour where it is of these hues (its strongest of red, green and blue over its weakest), else 0. */
function coloured(p: Img, [from, to]: [number, number]): Uint8Array {
  const out = new Uint8Array(p.width * p.height);
  for (let i = 0; i < out.length; i++) {
    const [r, g, b] = [p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]];
    const c = r - Math.min(g, b);
    // Red is the strongest in every sign's colour.
    if (c <= 0 || r < g || r < b) continue;
    const hue = ((60 * (g - b)) / c + 360) % 360;
    if (from > to ? hue >= from || hue <= to : hue >= from && hue <= to) out[i] = c;
  }
  return out;
}

/** The boxes of what hangs together among the dots with colour enough, those of a sign's size and form. */
function pieces(c: Uint8Array, width: number, height: number): Box[] {
  const seen = new Uint8Array(c.length);
  const out: Box[] = [];
  const next: number[] = [];
  for (let start = 0; start < c.length; start++) {
    if (seen[start] || c[start] < COLOURED) continue;
    let [x0, y0, x1, y1] = [width, height, 0, 0];
    seen[start] = 1;
    next.push(start);
    while (next.length) {
      const at = next.pop() as number;
      const x = at % width;
      const y = (at - x) / width;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (let j = Math.max(0, y - 1); j <= Math.min(height - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(width - 1, x + 1); i++) {
          const k = j * width + i;
          if (seen[k] || c[k] < COLOURED) continue;
          seen[k] = 1;
          next.push(k);
        }
    }
    const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
    if (Math.max(w, h) >= SIDE.least && Math.max(w, h) <= SIDE.most && w <= h * 1.35 && h <= w * 1.2)
      out.push([x0, y0, w, h]);
  }
  return out;
}

/** The dots of a box and one round it, from none of the colour there (0) to all of it (1). */
function inkIn(c: Uint8Array, width: number, height: number, [x, y, w, h]: Box): Ink {
  const v = new Float32Array((w + 2) * (h + 2));
  for (let j = 0; j < h + 2; j++)
    for (let i = 0; i < w + 2; i++) {
      const [px, py] = [x + i - 1, y + j - 1];
      if (px >= 0 && py >= 0 && px < width && py < height) v[j * (w + 2) + i] = c[py * width + px];
    }
  const sorted = [...v].sort((a, b) => a - b);
  const [none, all] = [sorted[Math.floor(v.length * 0.03)], sorted[Math.floor(v.length * 0.9)]];
  return {
    width: w + 2,
    height: h + 2,
    v: v.map((d) => Math.max(0, Math.min(1, (d - none) / Math.max(1, all - none)))),
  };
}

/** The least that a gap is lighter than the bar and the dot, of 1. */
const CLEAR = 0.2;
/**
 * How clear the gap between an exclamation mark's bar and its dot is, of 1: a 1 has none, and an i has
 * it further up.
 */
function gapIn(ink: Ink, filled: boolean): number {
  const { width, height, v } = ink;
  // The two dots in the middle of each row, or the one.
  const [a, b] = [Math.floor((width - 1) / 2), Math.ceil((width - 1) / 2)];
  const down = Array.from({ length: height }, (_, j) => {
    const there = (v[j * width + a] + v[j * width + b]) / 2;
    return filled ? 1 - there : there;
  });
  const rows = (from: number, to: number) => down.slice(Math.round(from * height), Math.round(to * height));
  let clear = 0;
  for (let j = Math.round(0.48 * height); j < 0.76 * height; j++)
    clear = Math.max(
      clear,
      Math.min(Math.max(...rows(0.25, j / height)), Math.max(...rows(j / height, 0.82))) - down[j],
    );
  return clear;
}

/**
 * Whether a box may hold a sign at all, asked before anything is drawn, since each letter of a red
 * text is one: its left half is its right half turned round, there is ink in the middle of its top and
 * of its foot and none in its upper corners, and its middle is another than what stands beside it.
 */
function maybe({ width, height, v }: Ink): boolean {
  let unlike = 0;
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width >> 1; i++) unlike += Math.abs(v[j * width + i] - v[(j + 1) * width - 1 - i]);
  if (unlike > height * (width >> 1) * UNLIKE) return false;
  const most = (x0: number, x1: number, y0: number, y1: number) => {
    let m = 0;
    for (let j = Math.floor(y0 * height); j < Math.ceil(y1 * height); j++)
      for (let i = Math.floor(x0 * width); i < Math.ceil(x1 * width); i++) m = Math.max(m, v[j * width + i]);
    return m;
  };
  const at = (x: number, y: number) => v[Math.floor(y * height) * width + Math.floor(x * width)];
  return (
    most(0.4, 0.6, 0, 0.15) > 0.3 &&
    most(0.4, 0.6, 0.85, 1) > 0.3 &&
    most(0, 0.06, 0, 0.06) < 0.6 &&
    most(0.94, 1, 0, 0.06) < 0.6 &&
    (Math.abs(at(0.5, 0.5) - at(0.34, 0.5)) > 0.25 || Math.abs(at(0.5, 0.55) - at(0.36, 0.6)) > 0.25)
  );
}
/** The most that its two halves differ, of 1. */
const UNLIKE = 0.3;

/** How alike what stands in a piece of the picture and the most alike of a sign's drawings are. */
function best(ink: Ink, sign: Sign, likeness: number): number {
  // The box of its dots, inside the one round them: from the left, the top, the right and the foot.
  const dots = [1, 1, ink.width - 1, ink.height - 1];
  const like = ([l, t, r, b]: number[], [drawn, hand]: [[Shape, Mark], Hand]) =>
    alike(ink, [l, t, r - l, b - t], drawn, hand);
  const gaps = { filled: gapIn(ink, true) >= CLEAR, lined: gapIn(ink, false) >= CLEAR };
  const tries = sign.drawn
    .flatMap((drawn) =>
      HANDS.filter((hand) => drawn[1] === 'cross' || (hand.line ? gaps.lined : gaps.filled)).map(
        (hand): [[Shape, Mark], Hand] => [drawn, hand],
      ),
    )
    .map((as) => ({ as, score: like(dots, as) }))
    .filter((t) => t.score >= likeness - 0.35)
    .sort((a, b) => b.score - a.score);
  let top = 0;
  // The dots at its edges are half covered: each edge of the sign itself is up to half a dot beside theirs.
  for (let { as, score } of tries.slice(0, 3)) {
    let box = dots;
    for (const by of [0.5, -0.5, 0.25, -0.25])
      for (let edge = 0; edge < 4; edge++) {
        const next = box.map((v, k) => (k === edge ? v + by : v));
        const s = like(next, as);
        if (s > score) [box, score] = [next, s];
      }
    top = Math.max(top, score);
  }
  return top;
}

/** How alike a sign is to be where nobody says: of 60,000 drawings of nine icon sets it takes nearly every sign, and one in 400 of the others. */
const ALIKE = 0.8;

/** Where a sign stands in a picture, or in parts of it, the most alike first. */
export function signsIn(
  img: Img,
  name: string,
  regions?: Box[],
  likeness = ALIKE,
): { box: Box; score: number }[] {
  const sign = SIGNS[name];
  const found: { box: Box; score: number }[] = [];
  for (const r of regions ?? [[0, 0, img.width, img.height] as Box]) {
    const part = cropImg(img, r);
    const c = coloured(part, sign.hues);
    for (const box of pieces(c, part.width, part.height)) {
      const ink = inkIn(c, part.width, part.height, box);
      const score = maybe(ink) ? best(ink, sign, likeness) : 0;
      if (score >= likeness)
        found.push({ box: [box[0] + Math.max(0, r[0]), box[1] + Math.max(0, r[1]), box[2], box[3]], score });
    }
  }
  return found.sort((a, b) => b.score - a.score);
}
