// Rows with no markup (a grid of boxes, a list of lines): the line of the page that says a row's words, with
// what stands in it. In a list its lines are told by each other, since the words stand in the same place in
// each; a line by itself is told by where its things are drawn. No element is that row for certain, so it is
// one only in front of what is in it (`the "Delete" Button in the Row containing "Di"`).
import type { SNode } from './model.ts';
import { INTERACTIVE } from './roles.ts';
import { textsOn } from './stylewords.ts';

/** A line that says the words: the element that does, whether a thing stands in the line, and the box of its own it has in a list. */
export interface Line {
  label: SNode;
  holds: (n: SNode) => boolean;
  box?: SNode;
}

type Box = NonNullable<SNode['box']>;
const middle = (b: Box): number => b.y + b.h / 2;
const PICTURE = 'img, svg, canvas, [role=img]';
/** The parts of a page that go round what it shows: nothing by itself there is a row of anything. */
const ROUND = new Set(['banner', 'navigation', 'contentinfo']);
/** Two boxes with the same left edge, as a column has it. */
const EDGE = 2;

/** What tells the lines of a page: its elements, and what each is. */
export function linesOn(byEl: Map<Element, SNode>) {
  const says = (n: SNode): boolean => textsOn(n.el).some((t) => t.trim());
  /** What a person meets there by itself: words, a control or a picture. */
  const met = (n: SNode | undefined): n is SNode =>
    !!n?.box && n.level !== 'hidden' && (says(n) || INTERACTIVE.has(n.role) || n.el.matches(PICTURE));
  // Told once a box: the cells of a big grid all stand in one.
  const boxes = new Map<Element, SNode[]>();
  const inside = (a: Element): SNode[] => {
    const had = boxes.get(a) ?? [...a.querySelectorAll('*')].map((e) => byEl.get(e)).filter(met);
    boxes.set(a, had);
    return had;
  };
  const children = new Map<Element, Element[]>();
  const childrenOf = (e: Element): Element[] => {
    const had = children.get(e) ?? [...e.children];
    children.set(e, had);
    return had;
  };
  const up = (e: Element): Element | undefined => {
    const p = e.parentElement;
    return p && !/^(BODY|HTML)$/.test(p.tagName) ? p : undefined;
  };
  /** Whether an element is in a part round the page. */
  const round = (el: Element): boolean => {
    for (let e: Element | null = el; e; e = e.parentElement)
      if (ROUND.has(byEl.get(e)?.role ?? '')) return true;
    return false;
  };

  /** Whether the parts of two boxes stand in the same columns, as those of a title's line and of a row do. */
  const inColumns = (a: Element, b: Element): boolean => {
    const [of, to] = [a, b].map((e) => childrenOf(e).map((c) => byEl.get(c)?.box?.x ?? Number.NaN));
    return of!.length > 1 && of!.length === to!.length && of!.every((x, i) => Math.abs(x - to![i]!) <= EDGE);
  };
  /** Whether another box over or under this one says words in the place these words have in it: the next line of a list. */
  const inList = (a: Element, label: SNode): boolean => {
    const at = byEl.get(a)?.box;
    if (!at || !a.parentElement) return false;
    const path: number[] = [];
    for (let e = label.el; e !== a; e = e.parentElement!)
      path.unshift(childrenOf(e.parentElement!).indexOf(e));
    return childrenOf(a.parentElement).some((s) => {
      const b = s !== a && byEl.get(s)?.box;
      if (!b || (b.y < at.y + at.h - EDGE && at.y < b.y + b.h - EDGE)) return false;
      if (Math.max(b.h, at.h) > 2 * Math.min(b.h, at.h)) return false;
      const there = byEl.get(path.reduce<Element | undefined>((e, i) => e && childrenOf(e)[i], s)!);
      if (!there?.box || there.level === 'hidden' || !says(there)) return false;
      if (Math.abs(there.box.x - label.box!.x) > EDGE) return false;
      return (s.tagName === a.tagName && there.tag === label.tag) || inColumns(a, s);
    });
  };

  /**
   * The line the words of an element are in; undefined where nothing else is. One by itself (`alone`) may be no
   * row at all: it is none in the header of a page, its menu or its foot, but where the step says that it looks
   * there (`anywhere`).
   */
  return (label: SNode, alone: boolean | 'anywhere'): Line | undefined => {
    const at = label.box;
    if (!at) return undefined;
    const level = (n: SNode): boolean => !!n.box && Math.abs(middle(n.box) - middle(at)) < at.h / 2 + EDGE;
    const beside = (a: Element, so: (n: SNode) => boolean = () => true): boolean =>
      inside(a).some((n) => n !== label && so(n));
    for (let a: Element | undefined = label.el; a; a = up(a)) {
      if (!inList(a, label)) continue;
      const [box, grid] = [a, a.parentElement!];
      if (beside(box)) return { label, holds: (n) => box.contains(n.el), box: byEl.get(box) };
      // The cells of a grid stand side by side in one box, line after line.
      if (beside(grid, level)) return { label, holds: (n) => level(n) && grid.contains(n.el) };
    }
    if (!alone || (alone !== 'anywhere' && round(label.el))) return undefined;
    // By itself: the biggest box with nothing but the line in it, or the nearest that has more on the line.
    const on = (n: SNode): boolean => level(n) && (alone === 'anywhere' || !round(n.el));
    let box: Element = label.el;
    for (let a = up(box); a && !beside(a, (n) => !level(n)); a = up(a)) box = a;
    for (let a: Element | null = box; a; a = a.parentElement) {
      const line = a;
      if (beside(line, on)) return { label, holds: (n) => on(n) && line.contains(n.el) };
    }
    return undefined;
  };
}
