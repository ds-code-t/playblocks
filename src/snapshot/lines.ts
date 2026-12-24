// Rows with no markup (a grid of boxes, a list of lines, cards): the line of the page that says a row's words,
// with what stands in it. In a list its lines are told by each other, since the words stand in the same place in
// each; a line by itself is told by where its things are drawn. No element is that row for certain, so it is
// one only in front of what is in it (`the "Delete" Button in the Row containing "Di"`), and what stands beside
// it where nothing tells whose it is may be in it (`near`): then a step says so, and answers neither way.
import type { SNode } from './model.ts';
import { INTERACTIVE } from './roles.ts';
import { placedBy } from './places.ts';
import { textsOn, wordsUnseen } from './stylewords.ts';
import { isPiece } from './wordsfirst.ts';

/** A line that says the words. */
export interface Line {
  /** The element that says them. */
  label: SNode;
  /** Whether it is taken for a row: a line of a list, or one by itself where the step or the page lets one be. */
  told: boolean;
  /** Whether the other lines of its list tell it. */
  listed: boolean;
  /** Whether a thing stands in the line. */
  holds: (n: SNode) => boolean;
  /** Whether a thing stands by the line, where nothing tells whether it is in the same row; of a line whose own things tell it, none does. */
  near?: (n: SNode) => boolean;
  /** The box of its own it has in a list. */
  box?: SNode;
}

type Box = NonNullable<SNode['box']>;
const middle = (b: Box): number => b.y + b.h / 2;
const PICTURE = new Set(['img', 'svg', 'canvas']);
/** The parts of a page that go round what it shows: nothing by itself there is a row of anything. */
const ROUND = new Set(['banner', 'navigation', 'contentinfo']);
/** Two boxes with the same left edge, as a column has it. */
const EDGE = 2;

/** Whether two boxes stand at one height, more than touching. */
const beside = (a: Box, b: Box): boolean => a.y < b.y + b.h - EDGE && b.y < a.y + a.h - EDGE;
/** Whether two boxes stand one beside the other, neither over the other. */
const apart = (a: Box, b: Box): boolean => a.x >= b.x + b.w - EDGE || b.x >= a.x + a.w - EDGE;
/** Whether two boxes stand under one another: by their left edges, their middles or their right edges. */
const aligned = (a: Box, b: Box): boolean =>
  [0, 0.5, 1].some((k) => Math.abs(a.x + k * a.w - (b.x + k * b.w)) <= EDGE);

/**
 * The words right in an element that stand in pieces, one after the other (`<b>Di</b> Smith`, the letters a
 * search marks): each run of them as one text, its pieces apart and as they touch.
 */
export function inPieces(el: Element, shows: (piece: Element) => boolean): string[] {
  const runs: { words: string[]; marks: number }[] = [{ words: [], marks: 0 }];
  for (const c of el.children.length ? el.childNodes : []) {
    const piece = c.nodeType === 1 ? (c as Element) : undefined;
    const run = runs.at(-1)!;
    if (c.nodeType === 3 && !wordsUnseen(el)) run.words.push((c as Text).data);
    else if (piece && isPiece(piece)) {
      if (shows(piece)) run.words.push(...[piece, ...piece.querySelectorAll('*')].flatMap(textsOn));
      run.marks++;
    } else if (piece) runs.push({ words: [], marks: 0 });
  }
  return runs
    .filter(({ words, marks }) => marks && words.filter((w) => w.trim()).length > 1)
    .flatMap(({ words }) => [words.join(''), words.join(' ')].map((w) => w.replace(/\s+/g, ' ').trim()));
}

/** What tells the lines of a page: its elements, and what each is. */
export function linesOn(byEl: Map<Element, SNode>) {
  const says = (n: SNode): boolean => textsOn(n.el).some((t) => t.trim());
  /** What a person meets there by itself: words, a control or a picture. */
  const met = (n: SNode | undefined): n is SNode =>
    !!n?.box &&
    n.level !== 'hidden' &&
    (says(n) || INTERACTIVE.has(n.role) || PICTURE.has(n.tag) || n.role === 'img');
  /** What each element was found to be, once: the cells of a big grid all stand in one box. */
  const once = <T>(of: (e: Element) => T): ((e: Element) => T) => {
    const had = new Map<Element, T>();
    return (e) => {
      if (!had.has(e)) had.set(e, of(e));
      return had.get(e)!;
    };
  };
  const shows = (e: Element): boolean => byEl.get(e)?.level !== 'hidden';
  const inside = once((e) => [...e.querySelectorAll('*')].map((x) => byEl.get(x)).filter(met));
  /** What stands in a box beside some words: none of what they are a part of. */
  const besides = (a: Element, words: Element): SNode[] => inside(a).filter((n) => !n.el.contains(words));
  const childrenOf = once((e) => [...e.children]);
  /** The box of an element; of one that has none (`display: contents`), what its children take. */
  const boxOf = once((e): Box | undefined => {
    const own = byEl.get(e)?.box;
    if (own && (own.w > 0 || own.h > 0)) return own;
    const all = childrenOf(e).flatMap((c) => byEl.get(c)?.box ?? []);
    if (!all.length) return own;
    const [x, y] = [Math.min(...all.map((b) => b.x)), Math.min(...all.map((b) => b.y))];
    return {
      x,
      y,
      w: Math.max(...all.map((b) => b.x + b.w)) - x,
      h: Math.max(...all.map((b) => b.y + b.h)) - y,
    };
  });
  /** The children of an element with their boxes, from the top, and how high the highest is. */
  const byHeight = once((e) => {
    const all = childrenOf(e).flatMap((c) => {
      const b = boxOf(c);
      return b ? [{ c, b }] : [];
    });
    return { all: all.sort((x, y) => x.b.y - y.b.y), most: Math.max(0, ...all.map(({ b }) => b.h)) };
  });
  /** Those of the children of an element that stand at the height of a box, and beside it. */
  const atHeight = (e: Element, at: Box): Element[] => {
    const { all, most } = byHeight(e);
    let [from, to] = [0, all.length];
    while (from < to) {
      const k = (from + to) >> 1;
      if (all[k]!.b.y < at.y - most) from = k + 1;
      else to = k;
    }
    const out: Element[] = [];
    for (let k = from; k < all.length && all[k]!.b.y < at.y + at.h; k++)
      if (beside(at, all[k]!.b) && apart(at, all[k]!.b)) out.push(all[k]!.c);
    return out;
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
  /** Where an element stands in a box, by its place among the children on the way there. */
  const wayTo = (el: Element, a: Element): number[] => {
    const way: number[] = [];
    for (let e = el; e !== a; e = e.parentElement!) way.unshift(childrenOf(e.parentElement!).indexOf(e));
    return way;
  };
  const along = (way: number[], from: Element): Element | undefined =>
    way.reduce<Element | undefined>((e, i) => e && childrenOf(e)[i], from);
  /** What says words in a box in the place `way` leads to, in one piece or in several. */
  const saying = (way: number[], box: Element): SNode | undefined => {
    const n = byEl.get(along(way, box)!);
    return n?.box && n.level !== 'hidden' && (says(n) || inPieces(n.el, shows).length) ? n : undefined;
  };

  /** A box round some words (`at`), and those that say words in the place these have in it. */
  interface Listed {
    a: Element;
    at: Box;
    way: number[];
    /** The nearest over and the nearest under it: the lines of its list beside it. */
    others: Element[];
  }
  const listed = (a: Element, label: SNode): Listed | undefined => {
    const at = boxOf(a);
    if (!at || !a.parentElement) return undefined;
    const way = wayTo(label.el, a);
    const isNext = (s: Element): boolean => {
      const b = boxOf(s);
      if (!b || beside(at, b)) return false;
      if (Math.max(b.h, at.h) > 2 * Math.min(b.h, at.h)) return false;
      const there = saying(way, s);
      if (!there || !aligned(there.box!, label.box!)) return false;
      return (s.tagName === a.tagName && there.tag === label.tag) || inColumns(a, s);
    };
    const all = childrenOf(a.parentElement);
    const k = all.indexOf(a);
    const next = (by: 1 | -1): Element[] => {
      for (let i = k + by; all[i]; i += by) if (isNext(all[i]!)) return [all[i]!];
      return [];
    };
    return { a, at, way, others: [...next(-1), ...next(1)] };
  };
  const allIn = (e: Element): SNode[] => [byEl.get(e), ...inside(e)].filter(met);
  /** Whether a person does something there, but with the words themselves. */
  const doingIn = (parts: Element[], words?: Element): boolean =>
    parts.some((p) => allIn(p).some((n) => INTERACTIVE.has(n.role) && !(words && n.el.contains(words))));
  /** Whether nothing but things to do stands there: no words but theirs. */
  const onlyActs = (e: Element): boolean =>
    allIn(e).every((n) => {
      for (let x: Element | null = n.el; x && e.contains(x); x = x.parentElement)
        if (INTERACTIVE.has(byEl.get(x)?.role ?? '')) return true;
      return false;
    });

  /**
   * What the line of a box is made of: the box, or, in a grid whose cells stand side by side in one box, it and
   * the cells beside it. What stands beside the lines over and under it too (a menu) is in none of them, and
   * boxes alike that stand side by side with things to do in each are cards, each a line. None where the words
   * stand in it alone.
   */
  const partsOf = ({ a, at, way, others }: Listed): Element[] => {
    const cells = atHeight(a.parentElement!, at).filter(
      (c) => c !== a && allIn(c).length && !others.some((o) => beside(boxOf(o)!, boxOf(c)!)),
    );
    const words = byEl.get(along(way, a)!)!;
    const more = besides(a, words.el);
    const cards = more.length ? cells.filter((c) => saying(way, c)?.tag === words.tag) : [];
    const doing = doingIn([a], words.el);
    const card = doing
      ? cards.some((c) => doingIn([c], along(way, c)))
      : cards.length === cells.length && more.some((n) => !beside(n.box!, words.box!));
    // With no line over or under them, only cards tell each other.
    if (!others.length) return doing && card ? [a] : [];
    if (cells.length && !card) return [a, ...cells];
    return more.length ? [a] : [];
  };

  /** Whether all that stands in a box is the lines of one list, each with its words in the same place. */
  const onlyLines = (box: Element, way: number[]): boolean => {
    const known = listsOf(box);
    const key = way.join();
    const is = known.get(key) ?? childrenOf(box).every((c) => !allIn(c).length || !!saying(way, c));
    known.set(key, is);
    return is;
  };
  const listsOf = once(() => new Map<string, boolean>());
  /** Whether the children of a box stand under one another. */
  const stacked = once((box) =>
    childrenOf(box).every((c, i, all) => {
      const [b, over] = [boxOf(c), i ? boxOf(all[i - 1]!) : undefined];
      return !!b && !(over && beside(b, over));
    }),
  );
  /** Whether a box is a list and nothing else: no card beside another, but a column beside the next. */
  const isColumn = (box: Element, { a, way }: Listed): boolean => {
    const list = a.parentElement!;
    return onlyLines(list, way) && allIn(box).every((n) => list.contains(n.el) || n.el.contains(list));
  };
  /**
   * The cells of a line in a list that is drawn a column at a time: the words, and what stands at their height in
   * each box beside theirs that has as many lines. Undefined where theirs is no column.
   */
  const acrossColumns = ({ a, at, way }: Listed): Element[] | undefined => {
    const column = a.parentElement!;
    const cells = childrenOf(column);
    if (!column.parentElement || cells.length < 2 || !onlyLines(column, way)) return undefined;
    const k = cells.indexOf(a);
    const others = childrenOf(column.parentElement).flatMap((c) => {
      const its = c === column ? [] : childrenOf(c);
      const b = its.length === cells.length && stacked(c) ? boxOf(its[k]!) : undefined;
      // One with words and things to do is a row itself, of the list beside.
      const cell = b && beside(at, b) && apart(at, b) && allIn(its[k]!).length ? its[k]! : undefined;
      return cell && (onlyActs(cell) || !doingIn([cell])) ? [cell] : [];
    });
    return others.length ? [a, ...others] : undefined;
  };

  /**
   * The line of a list some words are in. Two lines of plain words in a card, or in the cell of a grid, are a
   * list by themselves: a box further out that is in a list too is the row, where it has something to do in it
   * and they have not, or where the next one has as many lines. Lines that have each something to do in them are
   * the rows, whatever stands beside them all.
   */
  const inList = (label: SNode): { line?: Line; beside?: Element } => {
    let line: Line | undefined;
    let doing = false;
    /** What holds the line, and those of its list. */
    let holder: Element | undefined;
    /** The first list the words stand in with nothing beside them: lines of a card, or a column of a list. */
    let column: Listed | undefined;
    for (let a: Element | undefined = label.el; a; a = up(a)) {
      const of = listed(a, label);
      if (!of) continue;
      const across = of.others.length && !line && !doingIn([a], label.el) ? acrossColumns(of) : undefined;
      const parts = across ?? (!of.others.length && column && isColumn(a, column) ? [] : partsOf(of));
      if (!parts.length) {
        if (of.others.length && !line) column ??= of;
        continue;
      }
      const does = doingIn(parts, label.el);
      if (line && (doing || !does)) {
        const to = wayTo(holder!, a);
        const lines = (e: Element | undefined): number => (e ? childrenOf(e).length : 0);
        if (!of.others.some((o) => lines(along(to, o)) === lines(holder))) continue;
      }
      const box = parts.length === 1 ? byEl.get(a) : undefined;
      line = {
        label,
        told: true,
        listed: true,
        holds: (n) => parts.some((p) => p.contains(n.el)),
        ...(box ? { box } : {}),
      };
      doing = does;
      holder = a.parentElement!;
      if (across && does) return { line };
      const others = of.others.length ? of.others : parts;
      const alike = others.some((o) => {
        const words = saying(of.way, o)!;
        return doingIn(partsOf(listed(o, words)!), words.el);
      });
      if (does && alike) return { line };
    }
    return { line, beside: holder ?? column?.a.parentElement ?? label.el };
  };

  /**
   * Whether a thing may be in the row of some words, though nothing tells it: it stands at the height of the lines
   * of words they are in (`lines`), or close to them with nothing but things to do round it, as the buttons under
   * the words of a card do.
   */
  const nearTo = (label: SNode, lines: Element): ((n: SNode) => boolean) => {
    const by = boxOf(lines);
    const close = placedBy('near', [label])!;
    return (n) => {
      if (!n.box || !by || round(n.el)) return false;
      const height = middle(n.box);
      if (!lines.contains(n.el) && height > by.y - EDGE && height < by.y + by.h + EDGE) return true;
      let branch: Element = n.el;
      while (branch.parentElement && !branch.parentElement.contains(label.el)) branch = branch.parentElement;
      return close(n) && !branch.contains(label.el) && onlyActs(branch);
    };
  };

  /**
   * The line the words of an element are in, taken for a row or not. One by itself is taken for one where it may be
   * (`alone`); in the header of a page, its menu or its foot there is none at all, but where the step says that it
   * looks there (`anywhere`).
   */
  const lineOf = (label: SNode, alone: boolean | 'anywhere'): Line | undefined => {
    const at = label.box;
    if (!at) return undefined;
    const { line: inOne, beside: lines } = inList(label);
    const near = lines && { near: nearTo(label, lines) };
    if (inOne) return { ...inOne, ...near };
    if (alone !== 'anywhere' && round(label.el)) return undefined;
    // By itself: the biggest box with nothing but the line in it, or the nearest that has more on the line.
    const level = (n: SNode): boolean => !!n.box && Math.abs(middle(n.box) - middle(at)) < at.h / 2 + EDGE;
    const on = (n: SNode): boolean => level(n) && (alone === 'anywhere' || !round(n.el));
    const has = (a: Element, so: (n: SNode) => boolean): boolean => besides(a, label.el).some(so);
    let box: Element = label.el;
    for (let a = up(box); a && !has(a, (n) => !level(n)); a = up(a)) box = a;
    let around: Element | null = box;
    while (around && !has(around, on)) around = around.parentElement;
    const holds = (n: SNode): boolean => on(n) && !!around?.contains(n.el);
    return { label, told: !!alone && !!around, listed: false, holds, ...near };
  };

  /** Whether a thing stands in a line of a list that some words are not in. */
  const inAnother = (n: SNode, label: SNode): boolean => {
    for (let a: Element | undefined = n.el; a && !a.contains(label.el); a = up(a)) {
      const words = onlyActs(a) ? undefined : allIn(a).find((x) => says(x) && !INTERACTIVE.has(x.role));
      const line = words && inList(words).line;
      if (line?.holds(n) && !line.holds(label)) return true;
    }
    return false;
  };

  return { lineOf, inAnother };
}
