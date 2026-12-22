// Which field words name by where they stand, when nothing in the page ties them to one: the
// nearest box round them that holds a field of the type, the order of what is in it, and where each
// is drawn.
//
// A field answers to its own label, so words near it never name one that has a label a person reads.
// Nor do they name one that other words stand nearer to: words outside the box a field stands in
// with its own, words under a field that has words or a hint of its own, words that belong to the
// field before. A line of a table or a list is one thing: any words of it name the one field in it.
import { isOf } from '../lexicon/index.ts';
import { IdBook } from './ids.ts';
import { ATTR } from './model.ts';
import { CONTROLS, INTERACTIVE } from './roles.ts';
import type { WordsEnv } from './wordsfirst.ts';

/** Words found on the page: the element that holds them, and which of its texts they are. */
interface Place {
  el: Element;
  /** Unset where they are no text of the page: drawn by a style, or a name in an attribute. */
  text?: Text;
  /** Drawn by a style behind what the element holds. */
  behind?: boolean;
}

interface Types {
  allOfType: (scope: Element) => Element[];
  parentOf: (el: Element) => Element | null;
  /** An icon font's word is no word on the screen. */
  ligature: (el: Element) => boolean;
  /** Whether a text is the words looked for. */
  same: (text: string) => boolean;
}

type Beside = [Element | undefined, string];

/** What a person ticks: its words stand behind it as often as in front, and may say its state alone. */
const TICKED = /^(checkbox|radio|switch)$/;
/** A line of a table or a list. */
const LINE = 'tr, li, [role=row], [role=listitem]';
const HEADING = 'h1, h2, h3, h4, h5, h6, [role=heading], legend, caption';
/** What stands apart from the rest of the page: with words of its own, those name what is in it. */
const APART = `${LINE}, th, table, ul, ol, [role=table], [role=grid], [role=treegrid], [role=list], form, fieldset, section, article, aside, dialog, [role=columnheader], [role=form], [role=region], [role=dialog]`;

/** Finds the field that words name by where they stand, and says whether a field has a label of its own. */
export function besides(env: WordsEnv, { allOfType, parentOf, ligature, same }: Types) {
  const holds = (a: Node, b: Node | undefined): boolean => {
    for (let n: Node | null = b ?? null; n; n = n.nodeType === 1 ? parentOf(n as Element) : n.parentNode)
      if (n === a) return true;
    return false;
  };
  const isElement = (n: Node): n is Element => n.nodeType === 1;
  const ticked = (c: Element) => TICKED.test(env.roleOf(c)) || c.hasAttribute('aria-pressed');
  /** Whether `Yes` or `On` beside it says how it stands: a radio button's is what it is called. */
  const hasState = (c: Element) => ticked(c) && env.roleOf(c) !== 'radio';

  function* texts(n: Node): Generator<Text> {
    if (n.nodeType === 3) yield n as Text;
    else if (isElement(n)) for (const c of n.childNodes) yield* texts(c);
  }
  const saysState = (t: string) => isOf(t.trim(), 'boolean');

  /** Whether a person reads the text where it stands. */
  const read = (t: Text) => {
    const p = t.parentElement;
    return !!p && !!t.data.trim() && !ligature(p) && env.shown(p) && (!env.inked || env.inked(t));
  };
  /**
   * What a person meets in parts of the page between two places in them (from the start, to the end),
   * in reading order: words (`w`) and fields (`f`). What a control says is its own; a number or a mark
   * alone (a count, a currency's sign, a star) names nothing, nor does `Yes` or `On` where it is a
   * box's `state`. `passes`: the fields that do not count.
   */
  const met = (
    parts: Iterable<Node>,
    from: Node | undefined,
    to: Node | undefined,
    state: boolean,
    passes?: (field: Element) => boolean,
  ): string => {
    let out = '';
    let on = !from;
    const walk = (n: Node): boolean => {
      if (n === to) return true;
      if (n === from) on = true;
      else if (n.nodeType === 3) {
        const t = (n as Text).data;
        if (on && /\p{L}/u.test(t) && read(n as Text) && !(state && saysState(t))) out += 'w';
      } else if (isElement(n)) {
        const role = env.roleOf(n);
        if (INTERACTIVE.has(role) && !holds(n, to) && !holds(n, from)) {
          if (on && CONTROLS.has(role) && env.shown(n) && !passes?.(n)) out += 'f';
        } else for (const c of n.childNodes) if (walk(c)) return true;
      }
      return false;
    };
    for (const n of parts) if (walk(n)) break;
    return out;
  };

  // ---- a label of its own ----
  let ids: IdBook | undefined;
  const labels = new Map<Element, Element[]>();
  /** What a person reads as a field's label because the page says it is: its label, or what it names as one. */
  const labelsOf = (c: Element): Element[] => {
    const had = labels.get(c);
    if (had) return had;
    const book = (ids ??= new IdBook(c.ownerDocument));
    const named = (c.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
    const state = hasState(c);
    // A number is a label where the page says it is one; a mark alone (a star, a tick) never is.
    const says = (l: Element) =>
      [...texts(l)].some(
        (t) =>
          /[\p{L}\p{N}]/u.test(t.data) &&
          read(t) &&
          !(state && saysState(t.data)) &&
          (l === c || !holds(c, t)),
      );
    const own = [...book.labelsOf(c), c.closest('label'), ...named.map((id) => book.byId(c, id))].filter(
      (l): l is Element => !!l && !holds(c, l) && says(l),
    );
    if (ticked(c) && says(c)) own.push(c);
    labels.set(c, own);
    return own;
  };
  /** Whether a field has a label of its own, and the words are not in it. An app's window says what each is called. */
  const labelled = (c: Element, words: Element): boolean => {
    if (holds(c, words)) return false;
    const name = env.called?.(c);
    if (name) return !same(name);
    const own = labelsOf(c);
    return own.length > 0 && !own.some((l) => holds(l, words));
  };

  // ---- where things are drawn ----
  type Drawn = NonNullable<ReturnType<WordsEnv['box']>>;
  const middle = (b: Drawn) => b.top + b.height / 2;
  const onLine = (a: Drawn, b: Drawn) =>
    Math.abs(middle(a) - middle(b)) < Math.max(a.height, b.height) / 2 + 2;
  /** How far apart two boxes on one line are, zero where they touch or lie over each other. */
  const gap = (a: Drawn, b: Drawn) => Math.max(0, a.left - b.right, b.left - a.right);
  const across = (a: Drawn, b: Drawn) => a.left < b.right && a.right > b.left;

  /** The field words name in the nearest box round them that holds one. */
  const beside = (words: Place, maxUp: number, flat: boolean): Beside => {
    const { el } = words;
    const at: Node = words.text ?? el;
    for (let a: Element | null = el, up = 0; a && up <= maxUp; a = parentOf(a), up++) {
      if (a.tagName === 'HTML') break;
      const inside = allOfType(a);
      if (!inside.length) continue;
      if (inside.length > 1 && !flat) break;
      const itself = inside.find((c) => holds(c, at));
      if (itself) return [itself, `shared box, ${up} up`];
      const free = inside.filter((c) => !labelled(c, el));
      if (!free.length) break;
      const [c, how] = named(a, at, words, inside, free);
      return c ? [c, `${how}, ${up} up`] : [undefined, ''];
    }
    return [undefined, ''];
  };

  const named = (a: Element, at: Node, words: Place, inside: Element[], free: Element[]): Beside => {
    // Words in the same element as the field have no box of their own.
    const wb = a === words.el ? undefined : env.box(words.el);
    const kids = [...a.childNodes].filter(
      (n) => isElement(n) || (n.nodeType === 3 && (n as Text).data.trim()),
    );
    const place = new Map<Node, number>(kids.map((k, i) => [k, i]));
    /** Which part of the box holds something, told by climbing from it. */
    const kidOf = (n: Node): number => {
      for (let x: Node | null = n; x; x = isElement(x) ? parentOf(x) : x.parentNode)
        if (place.has(x)) return place.get(x)!;
      return -1;
    };
    const here = a === at ? (words.behind ? kids.length : -1) : kidOf(at);
    const holding = new Set(inside.map(kidOf));
    const fields = new Map<Node, Element[]>();
    for (const c of free) {
      const k = kids[kidOf(c)];
      fields.set(k, [...(fields.get(k) ?? []), c]);
    }
    const fieldsIn = (k: Node | undefined) => (k && fields.get(k)) ?? [];
    const ticks = free.every(ticked);
    const state = free.every(hasState);
    const near = (n: Node, c: Element): boolean => {
      const [b, cb] = [isElement(n) ? env.box(n) : undefined, env.box(c)];
      return !b || !cb || onLine(b, cb);
    };
    /** Whether a field stands in a box of its own with words in front of it (either side of one that is ticked). */
    const calledIn = (k: Node, c: Element): boolean =>
      k !== c &&
      isElement(k) &&
      (met([k], undefined, c, state) + (ticks ? met([k], c, undefined, state) : '')).includes('w');

    /** Whether a part holds words to read, and no field of the type. */
    const says = (k: Node): boolean =>
      isElement(k)
        ? !INTERACTIVE.has(env.roleOf(k)) && !holding.has(place.get(k)!) && [...texts(k)].some(read)
        : read(k as Text) && !/^\s*\*\s*$/.test((k as Text).data);

    /** Whether nothing stands nearer to the field than these words. */
    const nearest = (c: Element, labelFirst: boolean | undefined): boolean => {
      const k = kidOf(c);
      const first = here < k;
      const [line, close] = [a.matches(LINE), a === words.el || near(words.el, c)];
      const cb = env.box(c);
      // Words right over a field, in a column of their own: what stands in another column is not between.
      const over = wb && cb && cb.top >= wb.bottom - 2 && across(cb, wb);
      const aside = (f: Element) => {
        const b = env.box(f);
        return !!over && !!b && !across(b, wb);
      };
      const between = first
        ? met(kids.slice(Math.max(0, here), k + 1), here < 0 ? undefined : at, c, state, aside)
        : met(kids.slice(k, here + 1), c, at, state);
      // Another field stands between: the words are its own, unless all of it is one line about one thing.
      if (!(line && ticks) && between.includes('f'))
        if (!close || (first ? /f.*w/.test(between) : !ticks)) return false;
      if (line) return true;
      const own = calledIn(kids[k], c);
      if (ticks) {
        if (close) return true;
        // Its own words stand right behind it.
        const behind = kids.slice(k + 1).find(says);
        return !own && (first ? !(behind && near(behind, c)) : !between.includes('w'));
      }
      // A heading is over all that comes under it: a field with words in front of it is called by those.
      if (first && words.el.closest(HEADING) && (own || between.includes('w'))) return false;
      if (first)
        return !(
          own &&
          ((kids[k] as Element).matches(APART) ||
            // Boxes one after the other, each with its own words in it, are each called by those.
            kids.some(
              (x, i) =>
                i > k && fieldsIn(x).length && calledIn(x, fieldsIn(x)[0]) && fieldsIn(kids[i - 1]).length,
            ))
        );
      // A label that lies in the field until something is typed.
      if (wb && cb && onLine(wb, cb) && across(wb, cb)) return true;
      if (own || (kids[k] !== c && hint(c))) return false;
      if (labelFirst === undefined && met(kids.slice(0, k + 1), undefined, c, state).endsWith('w'))
        return false;
      return close || !between.includes('w');
    };

    if (inside.length === 1) return nearest(free[0], undefined) ? [free[0], 'shared box'] : [undefined, ''];

    // Several in one box: words and fields take turns, and what stands first and last says which way
    // round. A field called by other words (a label, a hint, its own box) says nothing of it.
    const turns = kids.filter((k) => {
      const [c] = fieldsIn(k);
      return c ? ticks || !(calledIn(k, c) || hint(c)) : says(k);
    });
    const isField = (k: Node | undefined) => !!fieldsIn(k).length;
    const lastField = turns.findLastIndex(isField);
    const after = lastField < 0 ? undefined : turns[lastField + 1];
    const wordsLast = !!after && near(after, fieldsIn(turns[lastField]).at(-1)!);
    const fieldFirst = isField(turns[0]);
    const labelFirst = ticks ? !fieldFirst && !wordsLast : !(fieldFirst && wordsLast);
    const kid = labelFirst
      ? kids.slice(Math.max(0, here + 1)).find(isField)
      : kids.slice(0, Math.max(0, here)).findLast(isField);
    if (!kid) return [undefined, ''];
    let how = `flat run (${labelFirst ? 'label' : 'control'} first)`;
    const there = fieldsIn(kid);
    let pick = labelFirst ? there[0] : there.at(-1)!;
    if (wb) {
      const drawn = (list: Element[]) =>
        list.map((c) => ({ c, b: env.box(c) })).filter((x): x is { c: Element; b: Drawn } => !!x.b);
      const beside = (list: Element[], both: boolean) =>
        drawn(list)
          .filter(
            ({ b }) =>
              onLine(b, wb) && (both || (labelFirst ? b.left >= wb.right - 2 : b.right <= wb.left + 2)),
          )
          .sort((x, y) => gap(x.b, wb) - gap(y.b, wb))[0]?.c;
      const under = (list: Element[]) =>
        drawn(list)
          .filter(({ b }) => b.top >= wb.bottom - 2 && across(b, wb))
          .sort((x, y) => x.b.top - y.b.top || Math.abs(x.b.left - wb.left) - Math.abs(y.b.left - wb.left))[0]
          ?.c;
      // The drawn boxes win where the order says less: which of several in one part stands beside the
      // words, or right under them, and one on their own line where the order goes to another.
      pick = beside(there, false) ?? under(there) ?? pick;
      const pb = env.box(pick);
      const onIts =
        pb &&
        !onLine(pb, wb) &&
        (ticks
          ? beside(free, true)
          : drawn(free)
              .filter(({ b }) => onLine(b, wb) && b.left >= wb.right - 2)
              .sort((x, y) => x.b.left - y.b.left)[0]?.c);
      if (onIts) {
        pick = onIts;
        how = 'flat run, drawn boxes (beside on its line)';
      }
    }
    return nearest(pick, labelFirst) ? [pick, how] : [undefined, ''];
  };

  /** The words a field shows while it is empty. */
  const hint = (c: Element) => !!(c.getAttribute(ATTR.words) ?? c.getAttribute('placeholder') ?? '').trim();
  return { beside, labelled };
}
