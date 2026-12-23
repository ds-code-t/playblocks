// Belonging (`of`), as the thing on its right defines it: its type's `of` part says how a part of
// each type is one of it, and a part it does not name is one of it by being inside it. The place words
// (`places.ts`) ask it.
import { getCategory, slotOf } from '../element-types/index.ts';
import { columns } from './columns.ts';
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

/** Whether a type is its cells (a Column): what is in it, or of it, may be one of them itself. */
const isItsCells = (type: string | undefined): boolean => !!type && !!getCategory(type)?.columnOnly;

/**
 * Whether a type is words, whatever element says them (a Text): it stands in what holds the words, also
 * where that is the very element that says them (`<li>Pears</li>`, an Item with a Text in it).
 */
export const isItsWords = (type: string | undefined): boolean => !!type && !!getCategory(type)?.textOnly;

/** Whether a thing may be the whole itself and stand in it. */
const mayBeWhole = ({ self, other, several }: Sides): boolean =>
  !!several || isItsCells(other) || isItsWords(self);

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
  'builtin:header': (of) => {
    const boxes = new Map(of.map((o) => [o.el, o.box]));
    const { titled } = columns((e) => {
      const b = boxes.get(e);
      return b && { left: b.x, top: b.y, right: b.x + b.w, width: b.w };
    });
    return (n) => {
      if (!boxes.has(n.el)) boxes.set(n.el, n.box);
      return of.some((o) => titled(n.el, o.el));
    };
  },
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
  return (how ? WAYS[how]?.(of) : undefined) ?? inside(els(of), mayBeWhole({ ...types, several: false }));
}

/**
 * What an element opens: the lists it names by aria-controls or aria-owns, wherever they are drawn, and the
 * one it has open where it names none.
 */
export const opensOf = (n: SNode): Element[] =>
  `${n.el.getAttribute('aria-controls') ?? ''} ${n.el.getAttribute('aria-owns') ?? ''}`
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => byIdFrom(n.el, id))
    .concat(n.opens ?? [])
    .filter((x): x is Element => !!x);

/**
 * Whether a list is a drop-down's own: one it opens, or one the page calls by the drop-down's own label
 * (Material UI's names no list while it closes).
 */
export const isListOf = (list: SNode, box: SNode): boolean =>
  opensOf(box).some((o) => o.contains(list.el)) ||
  (list.el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .some((id) => {
      const label = byIdFrom(list.el, id);
      return !!label && labelTied(label, box.el);
    });

/**
 * Whether a thing is in any of these (`in`): inside one, or, where the type of the whole says so
 * (its `relations` part, `in: opens`), in a list it opens.
 */
export function standsIn(of: SNode[], types: Sides = {}): Stands {
  const within = inside(els(of), mayBeWhole(types));
  if (slotOf(types.other, 'relations', 'in')?.value !== 'opens') return within;
  const opened = inside(of.flatMap(opensOf), true);
  return (n) => within(n) || opened(n);
}
