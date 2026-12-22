// Where one thing stands to another (`in`, `of`, `near`, `above`, `before` …): what each place word
// says of two things of a frame. One answer for a description found in the frame (`query.ts`) and for
// the evaluator's claims and filters (the steps module), so what a check says and what a filter finds
// never differ.
import { nearPixels } from '../element-types/index.ts';
import { belongsTo, isItsCells, type Sides, standsIn } from './belongs.ts';
import type { Box, SNode } from './model.ts';

/** How many pixels two boxes may lie over each other and still only touch (a shared border). */
const TOUCH = 2;

function center(b: Box): [number, number] {
  return [b.x + b.w / 2, b.y + b.h / 2];
}

/** How far two things are apart, edge to edge (a thing in or over another is no way from it); things with no box, by their place in the order. */
function distance(a: SNode, b: SNode): number {
  if (!a.box || !b.box) return Math.abs(a.order - b.order) * 40;
  const gap = (at: number, size: number, to: number, toSize: number) =>
    Math.max(0, at - (to + toSize), to - (at + size));
  return Math.hypot(gap(a.box.x, a.box.w, b.box.x, b.box.w), gap(a.box.y, a.box.h, b.box.y, b.box.h));
}

/** The things nearest to one of these first: by the way between them, then by their middles. */
export function nearestFirst(list: SNode[], to: SNode[]): SNode[] {
  const middles = (a: SNode, b: SNode): number => {
    if (!a.box || !b.box) return 0;
    const [ax, ay] = center(a.box);
    const [bx, by] = center(b.box);
    return Math.hypot(ax - bx, ay - by);
  };
  const far = new Map(
    list.map((n) => [n, to.map((t) => [distance(n, t), middles(n, t)]).sort(byBoth)[0] ?? [0, 0]]),
  );
  return [...list].sort((a, b) => byBoth(far.get(a)!, far.get(b)!));
}
const byBoth = (a: number[], b: number[]): number => a[0] - b[0] || a[1] - b[1];

/** Whether one of two things holds the other, or both are one. */
const holding = (a: SNode, b: SNode): boolean => a.el.contains(b.el) || b.el.contains(a.el);

/** What a word says of two boxes. */
const boxed =
  (says: (a: Box, b: Box) => boolean) =>
  (a: SNode, b: SNode): boolean =>
    !!a.box && !!b.box && says(a.box, b.box);

/** Some part of one faces the other across a row (their heights) or a column (their widths): touching at a border is not facing. */
const faces = (a: Box, b: Box, across: 'row' | 'column'): boolean => {
  const [ax, ay] = center(a);
  const [bx, by] = center(b);
  return across === 'row'
    ? Math.abs(ay - by) < (a.h + b.h) / 2 - TOUCH
    : Math.abs(ax - bx) < (a.w + b.w) / 2 - TOUCH;
};

/** Each place word told of a thing and one it may stand so to. */
const PLACES: Record<string, (n: SNode, to: SNode, types: Sides) => boolean> = {
  // By their order in the frame; what holds the other is neither before nor after it.
  before: (n, to) => n.order < to.order && !holding(n, to),
  after: (n, to) => n.order > to.order && !holding(n, to),
  // How close counts is the placed thing's own (its type's relations part).
  near: (n, to, types) => !n.el.contains(to.el) && distance(n, to) <= nearPixels(types.self),
  above: boxed((a, b) => center(a)[1] < b.y && faces(a, b, 'column')),
  below: boxed((a, b) => center(a)[1] > b.y + b.h && faces(a, b, 'column')),
  'left of': boxed((a, b) => center(a)[0] < b.x && faces(a, b, 'row')),
  'right of': boxed((a, b) => center(a)[0] > b.x + b.w && faces(a, b, 'row')),
  overlaps: boxed((a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h),
};

/** Whether a place word is told by where things stand in the window: of a page with no boxes nothing tells it. */
export const byBoxes = (word: string): boolean => word in PLACES && word !== 'before' && word !== 'after';

/**
 * Whether a thing stands so to any of these, as the word and the types of both say; undefined for a
 * word that places nothing. A thing is in a Column, which is its cells, where it is one of them.
 */
export function placedBy(word: string, of: SNode[], types: Sides = {}): ((n: SNode) => boolean) | undefined {
  if (word === 'of') return belongsTo(of, types);
  if (word === 'in') return standsIn(of, types.other, !!types.several || isItsCells(types.other));
  const says = PLACES[word];
  return says && ((n) => of.some((to) => says(n, to, types)));
}
