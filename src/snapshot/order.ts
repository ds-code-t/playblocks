// The order of two elements in the page, worked out from the tree, and the order a person meets them in. The
// stored page's library answers `compareDocumentPosition` by how deep two elements stand, not by which comes
// first, so nothing here asks it.
import { CELL, ROW } from './columns.ts';
import { ATTR } from './model.ts';

/** An element and what holds it, the root first. */
function pathTo(e: Element): Element[] {
  const path: Element[] = [];
  for (let x: Element | null = e; x; x = x.parentElement) path.unshift(x);
  return path;
}

/**
 * Which of two elements comes first in the page: below zero when `a` does, above when `b` does, zero
 * for the same one or two of different pages. What holds an element comes before it.
 */
export function pageOrder(a: Element, b: Element): number {
  if (a === b) return 0;
  const [p, q] = [pathTo(a), pathTo(b)];
  if (p[0] !== q[0]) return 0;
  let i = 0;
  while (i < p.length && p[i] === q[i]) i++;
  if (i === p.length) return -1;
  if (i === q.length) return 1;
  for (let x = p[i].nextElementSibling; x; x = x.nextElementSibling) if (x === q[i]) return -1;
  return 1;
}

/** What says its number in a grid, and how its own style says where it stands: a row its number, a cell its column's. */
const NUMBERED = [
  ['aria-rowindex', ROW, /(?:^|;)\s*(?:top|bottom|inset|translate)\s*:|\btranslate(?:3d|Y)?\(/i],
  ['aria-colindex', CELL, /(?:^|;)\s*(?:left|right|inset|translate)\s*:|\btranslate(?:3d|X)?\(/i],
] as const;
/** How far down its own style places an element, in pixels: by its top, by a shift, or by both. */
const DOWN = [
  /(?:^|;)\s*(?:top|inset)\s*:\s*(-?[\d.]+)(?:px|(?=\s*(?:;|$)))/i,
  /\btranslate(?:3d)?\(\s*[^,()]+,\s*(-?[\d.]+)px/i,
  /\btranslateY\(\s*(-?[\d.]+)px/i,
  /(?:^|;)\s*translate\s*:\s*\S+\s+(-?[\d.]+)px/i,
];
function placedDown(e: Element): number | undefined {
  const said = DOWN.flatMap((d) => d.exec(e.getAttribute('style') ?? '')?.[1] ?? []).map(Number);
  return said.length ? said.reduce((a, b) => a + b) : undefined;
}
/** How far two places may differ that are one: a part of a pixel, or a border. */
const SAME = 1.5;

/**
 * The elements right in one, in the order a person meets them: as the page has them, but for those that their
 * own style places one under another. A grid that moves its rows so leaves them in the page where they first came;
 * while they are on their way, and for the cells of such a row, the number they say tells their order.
 */
export function inSight(el: Element): Element[] {
  const all = [...el.children];
  if (all.length < 2 || !(all[0].hasAttribute('style') || all.at(-1)!.hasAttribute('style'))) return all;
  const at = downThePage(all) ?? numbered(all);
  return at ? inTurn(all, at) : all;
}
/** How far down each of some elements stands that their style places one under another, where they are drawn so. */
function downThePage(all: Element[]): Map<Element, number> | undefined {
  const at = new Map<Element, number>();
  const drawn = new Map<Element, number[]>();
  for (const e of all) {
    const box = e.getAttribute(ATTR.box)?.split(',').map(Number);
    if (!box) continue;
    const down = placedDown(e);
    if (down === undefined) return undefined;
    at.set(e, down);
    drawn.set(e, box);
  }
  // One that stands in the flow of the page is only shifted by its style: each begins somewhere else.
  const from = [...at].map(([e, down]) => drawn.get(e)![1] - down);
  if (!from.length || from.some((y) => Math.abs(y - from[0]) > SAME)) return undefined;
  const seen = inTurn([...at.keys()], at).map((e) => drawn.get(e)!);
  return seen.some(([, y], i) => i > 0 && y < seen[i - 1][1] + seen[i - 1][3] - SAME) ? undefined : at;
}
/** The numbers of a grid's rows, or of a row's cells, where each says one and stands where its style puts it. */
function numbered(all: Element[]): Map<Element, number> | undefined {
  for (const [number, kind, placed] of NUMBERED) {
    const at = new Map<Element, number>();
    for (const e of all)
      if (e.matches(kind))
        at.set(
          e,
          placed.test(e.getAttribute('style') ?? '')
            ? Number(e.getAttribute(number) || Number.NaN)
            : Number.NaN,
        );
    if (at.size > 1 && ![...at.values()].some(Number.isNaN)) return at;
  }
  return undefined;
}
/** Some elements with those that have a number in its order, each in the place of one of them. */
function inTurn(all: Element[], at: Map<Element, number>): Element[] {
  const turn = [...at.keys()].sort((a, b) => at.get(a)! - at.get(b)!);
  let next = 0;
  return all.map((e) => (at.has(e) ? turn[next++] : e));
}
