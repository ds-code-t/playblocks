// Belonging (`of`), as the thing on its right defines it: its type's `of` part says how a part of
// each type is one of it, and a part it does not name is one of it by being inside it. The place words
// (`places.ts`) ask it.
import { getCategory, slotOf } from '../element-types/index.ts';
import { byIdFrom } from './ids.ts';
import type { SNode } from './model.ts';

/** Is the label (l) tied to the element (el): `for`, aria-labelledby, or wrapping it? */
export function labelTied(l: Element, el: Element): boolean {
  if (l === el) return false;
  const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  if (l.id && ids.includes(l.id)) return true;
  if (l.tagName === 'LABEL' && el.id && l.getAttribute('for') === el.id) return true;
  return l.tagName === 'LABEL' && l.contains(el);
}

/** Is the header (h) the column header above the cell (c), in the same table and column? */
function headerAbove(h: SNode, c: SNode): boolean {
  const cell = c.el.closest('td, th, [role="cell"], [role="gridcell"], [role="columnheader"]');
  const table = cell?.closest('table, [role="table"], [role="grid"], [role="treegrid"]');
  if (!cell || !table?.contains(h.el) || h.el === cell) return false;
  const colOf = (e: Element): number => {
    const aria = e.getAttribute('aria-colindex');
    if (aria) return Number(aria) - 1;
    const row = e.parentElement;
    if (!row) return -1;
    let k = 0;
    for (const x of [...row.children]) {
      if (x === e) return k;
      k += Number(x.getAttribute('colspan') ?? 1) || 1;
    }
    return -1;
  };
  const hc = colOf(h.el);
  return hc >= 0 && hc === colOf(cell) && (h.box?.y ?? 0) <= (c.box?.y ?? 0);
}

/** Whether a type is its cells (a Column): what is in it, or of it, may be one of them itself. */
export const isItsCells = (type: string | undefined): boolean => !!type && !!getCategory(type)?.columnOnly;

type Stands = (n: SNode) => boolean;

/** Inside one of these elements, however deep: told by climbing from the one asked about, so a set of any size costs its depth. */
function inside(els: Iterable<Element>, itself: boolean): Stands {
  const set = new Set(els);
  return (n) => {
    for (let e: Element | null = itself ? n.el : n.el.parentElement; e; e = e.parentElement)
      if (set.has(e)) return true;
    return false;
  };
}

/** How each way of belonging is told of any of these things. */
const WAYS: Record<string, (of: SNode[]) => Stands> = {
  'builtin:label': (of) => (n) => of.some((o) => labelTied(n.el, o.el)),
  'builtin:header': (of) => (n) => of.some((o) => headerAbove(n, o)),
  'builtin:parent': (of) => {
    const refs = new Set(of.map((o) => o.parent));
    return (n) => refs.has(n.ref);
  },
  'builtin:child': (of) => {
    const refs = new Set(of.map((o) => o.ref));
    return (n) => n.parent !== undefined && refs.has(n.parent);
  },
  'builtin:ancestor': (of) => {
    const up = new Set<Element>();
    for (const o of of) for (let e = o.el.parentElement; e && !up.has(e); e = e.parentElement) up.add(e);
    return (n) => up.has(n.el);
  },
  'builtin:descendant': (of) => inside(els(of), false),
};
const els = (of: SNode[]) => of.map((o) => o.el);

/** The types on both sides of a relation: the thing placed, and the whole it is placed by. */
export interface Sides {
  self?: string;
  other?: string;
  /** The whole is several things named together (`the 3rd to last Cells`): each of them is in them. */
  several?: boolean;
}

/** Whether a thing is one of any of these (`of`), as the type of the whole says a thing of its type belongs to it. */
export function belongsTo(of: SNode[], types: Sides = {}): Stands {
  const how = types.self ? slotOf(types.other, 'of', types.self.toLowerCase())?.value : undefined;
  return (how ? WAYS[how]?.(of) : undefined) ?? inside(els(of), isItsCells(types.other));
}

/** What an element opens: the lists it names by aria-controls or aria-owns, wherever they are drawn. */
export const opensOf = (n: SNode): Element[] =>
  `${n.el.getAttribute('aria-controls') ?? ''} ${n.el.getAttribute('aria-owns') ?? ''}`
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => byIdFrom(n.el, id))
    .filter((x): x is Element => !!x);

/**
 * Whether a thing is in any of these (`in`): inside one, or, where the type of the whole says so
 * (its `relations` part, `in: opens`), in a list it opens. `itself` takes the whole itself too.
 */
export function standsIn(of: SNode[], other: string | undefined, itself: boolean): Stands {
  const within = inside(els(of), itself);
  if (slotOf(other, 'relations', 'in')?.value !== 'opens') return within;
  const opened = inside(of.flatMap(opensOf), true);
  return (n) => within(n) || opened(n);
}
