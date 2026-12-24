// A checkbox, a switch, a radio button or a slider the page draws itself: the browser's own box or
// thumb is hidden by a style (see-through, clipped away, of no size), or left where it is under what is
// drawn for it, beside it, around it or as its label. What a person sees and presses is that drawing, so
// the control is as visible as its drawing is. One for which nothing is drawn stays hidden, and one that
// something else lies over stays covered.
import { ATTR, type SNode } from './model.ts';
import { INTERACTIVE, type Known } from './roles.ts';

/** The kinds of input a page draws itself. */
const DRAWN_ANEW = /^(checkbox|radio|range)$/;
/** What is drawn for one, a box, a switch or a thumb, is at least and at most this big (CSS pixels). */
const LEAST = 4;
const MOST = { w: 100, h: 64 };
/** It is looked for around the input this many elements up. */
const UP = 3;

interface Face {
  /** What is drawn for the control. */
  drawn: SNode;
  /** The control takes the pointer itself, see-through over its drawing; else a press goes to the drawing. */
  own: boolean;
  /** Where on the drawing a press goes, from the corner of its box: only where it is drawn on a part of it. */
  at?: { x: number; y: number };
  /** What says whether a person sees it, where that is not the drawing. */
  seen?: SNode;
  /** What a click there lands on instead: something that lies over the drawing and hides nothing. */
  taker?: string;
}

/** Where a press on an element goes: the element, or what the page draws for it, and where on that. */
export function pressOn(snap: Pick<Tree, 'byRef' | 'byEl'>, n: SNode): { ref: string; spot?: SNode['spot'] } {
  if (!n.press) return { ref: n.ref, spot: n.spot ?? onCell(snap, n) };
  return { ref: n.press, spot: n.pressAt ?? snap.byRef.get(n.press)?.spot };
}

/** What hides an element by how it looks where it stands, or lies over it: a pointer gets there. */
const STANDS_THERE = /^(?:transparent|no ink|too small to read|covered)/;

/**
 * Why no pointer gets to an element a person sees nothing of (`display none`, `off the page`); undefined where
 * one does, or where the element shows.
 */
export function unreached(n: SNode): string | undefined {
  if (n.level !== 'hidden') return undefined;
  if (!STANDS_THERE.test(n.why ?? '')) return n.why ?? 'never drawn';
  // Of one that is see-through as well, that says nothing of where it is.
  if ((n.el.closest(`[${ATTR.clipped}]`)?.getAttribute(ATTR.clipped) ?? '0') !== '0')
    return 'clipped to nothing';
  if (!n.box || n.box.w < 1 || n.box.h < 1) return 'no size';
  const scrolled = n.el.closest('html')?.getAttribute(ATTR.pageScroll) ?? '';
  const [sx = 0, sy = 0] = scrolled.split(',').map(Number);
  return n.box.x + n.box.w + sx <= 0 || n.box.y + n.box.h + sy <= 0 ? 'off the page' : undefined;
}

/** The cells of a row. */
const CELL = new Set(['cell', 'gridcell', 'columnheader', 'rowheader']);

/** Whether an element takes a press for itself: a control, what listens for a click, a label, which hands it to its field, a page or a player in this one. */
const takesPress = (e: Element, s: SNode): boolean =>
  INTERACTIVE.has(s.role) ||
  e.hasAttribute(ATTR.click) ||
  /^(?:iframe|object|embed|summary)$/.test(e.localName) ||
  (/^(?:video|audio)$/.test(e.localName) && e.hasAttribute('controls')) ||
  (e.localName === 'label' &&
    (e.hasAttribute('for') || !!e.querySelector('input, select, textarea, button')));

/**
 * Where a row is pressed, and taken hold of, when not in its middle: the browser gives one of a table no pointer
 * between its cells, and what stands in one (a button, a link, a field, a label) takes the press for itself. It
 * is the middle of the cell nearest to the row's own, of those where nothing takes it; where something does in
 * each, a press goes where it would.
 */
function onCell(snap: Pick<Tree, 'byRef' | 'byEl'>, n: SNode): SNode['spot'] {
  const inTable = n.el.localName === 'tr';
  if (!(inTable || n.role === 'row') || !n.box) return undefined;
  const row = n.box;
  const at = middle(row);
  const inside = [...n.el.querySelectorAll('*')].flatMap((e) => snap.byEl.get(e) ?? []);
  const own = inside.filter(
    (c) => CELL.has(c.role) && c.el.parentElement?.closest('tr, [role="row"]') === n.el,
  );
  const cells = (own.length ? own : inside.filter((c) => c.el.parentElement === n.el)).filter(shown);
  const taking = inside.flatMap((s) => {
    if (!takesPress(s.el, s)) return [];
    const on = s.press ? snap.byRef.get(s.press) : s;
    // Boxes are told to the pixel: one that begins right there has it.
    return shown(on) ? [{ x: on.box.x - 1, y: on.box.y - 1, w: on.box.w + 2, h: on.box.h + 2 }] : [];
  });
  const free = (p: Point): boolean => !taking.some((b) => covers(b, p));
  const gets = !inTable || cells.some((c) => covers(c.box, at));
  if (gets && free(at)) return undefined;
  const far = (p: Point): number => Math.hypot(p.x - at.x, p.y - at.y);
  const middles = cells.map((c) => middle(c.box)).sort((a, b) => far(a) - far(b));
  const near = middles.find(free) ?? (gets ? undefined : middles[0]);
  return near && { x: near.x - row.x, y: near.y - row.y };
}
interface Point {
  x: number;
  y: number;
}
const middle = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const covers = (b: Box, p: Point): boolean =>
  p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
type Box = NonNullable<SNode['box']>;

interface Tree {
  byEl: Map<Element, SNode>;
  byRef: Map<string, SNode>;
  ancestors(n: SNode): SNode[];
}

const kindOf = (e: Element): string =>
  e.localName === 'input' ? (e.getAttribute('type') ?? '').toLowerCase() : '';
const shown = (n: SNode | undefined): n is SNode & { box: NonNullable<SNode['box']> } =>
  !!n?.box && n.level !== 'hidden';
const sized = (n: SNode): boolean => !!n.box && n.box.w >= LEAST && n.box.h >= LEAST;
const small = (n: SNode): boolean => sized(n) && n.box!.w <= MOST.w && n.box!.h <= MOST.h;
const wordless = (e: Element): boolean => !(e.textContent ?? '').trim();
const labelsOf = (n: SNode, known: Known): Element[] => {
  const round = n.el.closest('label');
  return [...(round ? [round] : []), ...known.labelsOf(n.el)];
};

/** What is drawn for an input in its place, where something is; undefined for any other element. */
export function faceOf(tree: Tree, n: SNode, known: Known): Face | undefined {
  const kind = kindOf(n.el);
  if (!DRAWN_ANEW.test(kind) || n.el.closest('[aria-hidden="true"]')) return undefined;
  if (n.level !== 'hidden') return faceOver(tree, n, known);
  if (kind === 'range') {
    // The thumb it stands in: its keys move it, and a press or a drag goes to the thumb.
    const thumb = tree.ancestors(n).slice(0, UP).find(shown);
    return thumb && small(thumb) ? { drawn: thumb, own: false } : undefined;
  }
  const part = partBeside(tree, n);
  const own = n.why === 'transparent' && sized(n) && n.el.getAttribute(ATTR.hit) !== '0';
  if (part && own) return { drawn: part, own };
  const label = labelsOf(n, known)
    .map((e) => tree.byEl.get(e))
    .find(shown);
  if (label) {
    if (part && label.el.contains(part.el)) return { drawn: part, own: false };
    // A label alone tells of a box that is taken out of sight, not of one that is taken away.
    return n.why === 'display none' || n.why === 'visibility hidden'
      ? undefined
      : { drawn: label, own: false };
  }
  // With no label, a drawing that takes the click itself.
  return part && clicked(tree, part) ? { drawn: part, own: false } : undefined;
}

const clicked = (tree: Tree, n: SNode): boolean =>
  [n, ...tree.ancestors(n).slice(0, UP)].some((a) => a.el.hasAttribute(ATTR.click));

/**
 * What is drawn over an input that is in sight itself. It is the input's own where a press on it is a press
 * on the input: it stands in the input's label, takes the click itself or lets it through. Anything else
 * that lies over the input (a spinner, a sheet) covers it.
 */
function faceOver(tree: Tree, n: SNode, known: Known): Face | undefined {
  const over = tree.byRef.get(n.cover ?? n.taker ?? '');
  if (!over || !n.box) return undefined;
  const label = labelsOf(n, known).find((e) => e.contains(over.el));
  // The whole of the drawing: what covers it may be a line of a picture in it.
  let drawn: SNode | undefined;
  for (let e: Element | null = over.el, up = 0; e && e !== label && up < UP; e = e.parentElement, up++) {
    const s = tree.byEl.get(e);
    if ((e !== over.el && e.contains(n.el)) || kindOf(e) || !wordless(e)) break;
    if (shown(s) && small(s)) drawn = s;
  }
  if (drawn && n.el.getAttribute(ATTR.hit) !== '0') return { drawn, own: true };
  const on = label && tree.byEl.get(label);
  if (drawn && (on || clicked(tree, drawn))) {
    // What takes the pointer over it and is no part of it: a sheet that dims the words beside it dims it too.
    const top = tree.byRef.get(n.el.getAttribute(ATTR.taker) ?? '');
    const part = !top || drawn.el.contains(top.el) || (top !== on && label?.contains(top.el));
    if (part) return { drawn, own: false };
    // A label that stands somewhere else has words for the sheet to dim, which the drawing has not.
    const dimmed =
      on?.level === 'visible'
        ? undefined
        : (on ??
          labelsOf(n, known)
            .map((e) => tree.byEl.get(e))
            .find((l) => l?.cover === top.ref));
    return dimmed ? { drawn, own: false, seen: dimmed } : { drawn, own: false, taker: top.ref };
  }
  // Drawn by the style of the label, or of what stands in it with its words or with no size: the label is
  // pressed there. A link in it goes its own way.
  if (!shown(on) || over.el.closest('a[href], button')) return undefined;
  const { x, y, w, h } = n.box;
  return { drawn: on, own: false, at: { x: x + w / 2 - on.box.x, y: y + h / 2 - on.box.y } };
}

/** The small thing with no words drawn beside an input, or beside what holds the input alone. */
function partBeside(tree: Tree, n: SNode): SNode | undefined {
  let at: Element = n.el;
  for (let up = 0; up < UP && at.parentElement; up++) {
    for (const next of ['nextElementSibling', 'previousElementSibling'] as const)
      for (let e = at[next]; e && !kindOf(e) && !e.querySelector('input'); e = e[next]) {
        const s = tree.byEl.get(e);
        if (shown(s) && small(s) && wordless(e)) return s;
      }
    at = at.parentElement;
    if (at.localName === 'label' || !wordless(at)) return undefined;
  }
  return undefined;
}
