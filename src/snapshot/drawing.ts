// What an icon's drawing shows: an icon a page draws with no name (an app that pastes its icons' SVG)
// is compared with every reference icon (iconrefs.ts), whatever type is asked for, and the meaning it
// is most like is its meaning. A drawing fits a reference only when nearly every bit of ink, and
// nearly every gap, of each lies where the other has one, so a small mark inside a frame (a plus in a
// calendar, a dot in a square) tells two icons apart. One that fits two meanings about as well could
// be either, and is never taken for one of them; one that fits none has no meaning here.
import { ICON_REFS } from './iconrefs.ts';
import { rasterSvg, SIDE } from './raster.ts';

/** What a drawing shows: one meaning (of `ICON_MEANINGS`), or the two it could be, the likelier first. */
export interface Drawn {
  means: string[];
  /** The library whose icon it is most like, and how much of the ink the two share (1: all). */
  like: string;
  share: number;
}

/** The least share of their ink a drawing and a reference that fits it have in common. */
const LEAST_SHARE = 0.7;
/** The most of the picture that may be ink, or a gap, with none of the other's near it. */
const MOST_APART = 0.007;
/** How much nearer the best meaning has to be than the next (what they do not share, as a part of the next's). */
const CLEARLY = 0.8;

/** An icon's ink, and where ink and gaps are within a pixel. */
interface Picture {
  ink: Float32Array;
  nearInk: Float32Array;
  nearGap: Float32Array;
}

/** The most of `v` at each pixel and the eight round it. */
function near(v: Float32Array): Float32Array {
  const out = new Float32Array(v.length);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      let most = 0;
      for (let j = Math.max(0, y - 1); j <= Math.min(SIDE - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(SIDE - 1, x + 1); i++)
          most = Math.max(most, v[j * SIDE + i]);
      out[y * SIDE + x] = most;
    }
  return out;
}

function pictureOf(svg: Element | string): Picture | undefined {
  const ink = rasterSvg(svg);
  return ink && { ink, nearInk: near(ink), nearGap: near(ink.map((v) => 1 - v)) };
}

let kept: { means: string; lib: string; picture: Picture }[] | undefined;
/** The reference icons' pictures, drawn the first time an icon has to be known by its drawing. */
function references() {
  kept ??= Object.entries(ICON_REFS).flatMap(([means, icons]) =>
    icons.flatMap(([lib, markup]) => {
      const picture = pictureOf(markup);
      return picture ? [{ means, lib, picture }] : [];
    }),
  );
  return kept;
}

/** The part of their ink two drawings share. */
function shareOf(a: Picture, b: Picture): number {
  let [both, either] = [0, 0];
  for (let i = 0; i < a.ink.length; i++) {
    both += Math.min(a.ink[i], b.ink[i]);
    either += Math.max(a.ink[i], b.ink[i]);
  }
  return both / either;
}

/** The part of the picture where one has ink, or a gap, and the other has none within a pixel. */
function apart(a: Picture, b: Picture): number {
  let sum = 0;
  for (let i = 0; i < a.ink.length; i++)
    sum +=
      Math.max(0, a.ink[i] - b.nearInk[i]) +
      Math.max(0, b.ink[i] - a.nearInk[i]) +
      Math.max(0, 1 - a.ink[i] - b.nearGap[i]) +
      Math.max(0, 1 - b.ink[i] - a.nearGap[i]);
  return sum / a.ink.length;
}

function read(svg: Element): Drawn | undefined {
  const mine = pictureOf(svg);
  if (!mine) return undefined;
  const best = new Map<string, { like: string; share: number }>();
  for (const { means, lib, picture } of references()) {
    const share = shareOf(mine, picture);
    if (share < LEAST_SHARE || share <= (best.get(means)?.share ?? 0) || apart(mine, picture) > MOST_APART)
      continue;
    best.set(means, { like: lib, share });
  }
  const [first, next] = [...best].sort((a, b) => b[1].share - a[1].share);
  if (!first) return undefined;
  const either = next && 1 - first[1].share > CLEARLY * (1 - next[1].share);
  return { means: either ? [first[0], next[0]] : [first[0]], ...first[1] };
}

/** What each icon of a frame shows, read once. */
const READ = new WeakMap<Element, Drawn | undefined>();
/** The same by the icon's markup: a page read again while a step waits draws the same icons. */
const BY_MARKUP = new Map<string, Drawn | undefined>();

/** What an SVG icon's drawing shows; undefined when it is like none of the reference icons. */
export function drawnAs(svg: Element): Drawn | undefined {
  if (READ.has(svg)) return READ.get(svg);
  // What a capture notes on an element (its place) is no part of the drawing.
  const markup = svg.outerHTML.replace(/ data-pb-[\w-]+="[^"]*"/g, '');
  if (!BY_MARKUP.has(markup)) {
    if (BY_MARKUP.size > 2000) BY_MARKUP.clear();
    BY_MARKUP.set(markup, read(svg));
  }
  const drawn = BY_MARKUP.get(markup);
  READ.set(svg, drawn);
  return drawn;
}
