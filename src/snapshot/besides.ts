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
  /** The fields of the type in an element, in the order of the page: the same list each time it is asked. */
  allOfType: (scope: Element) => Element[];
  isType: (el: Element) => boolean;
  /** Whether a text is the words looked for. */
  same: (text: string) => boolean;
  /** The ids and labels of the page, where they are told already. */
  ids?: IdBook;
}

/** The fields words name, none where they name nothing, and how. */
type Beside = [Element[], string];

/** What a person ticks: its words stand behind it as often as in front, and may say its state alone. */
export const TICKED = /^(checkbox|radio|switch)$/;
/** A line of a table or a list. */
const LINE = 'tr, li, [role=row], [role=listitem]';
export const ROW = 'tr, [role=row]';
const TITLE = 'th, [role=columnheader]';
export const TABLE = 'table, [role=table], [role=grid], [role=treegrid]';
const HEADING = 'h1, h2, h3, h4, h5, h6, [role=heading], legend, caption';
/** What stands apart from the rest of the page: with words of its own, those name what is in it. */
const APART = `${LINE}, th, table, ul, ol, [role=table], [role=grid], [role=treegrid], [role=list], form, fieldset, section, article, aside, dialog, [role=columnheader], [role=form], [role=region], [role=dialog]`;

/** The element round one, out of a shadow root too. */
export const parentOf = (el: Element): Element | null =>
  el.parentElement ?? ((el.parentNode as ShadowRoot | null)?.host as Element | undefined) ?? null;

/** Whether an element's word is an icon's name (an icon font's, a Material ligature) and none on the screen. */
export const ligature = (el: Element): boolean => {
  for (let e: Element | null = el; e; e = e.parentElement)
    if (/material-(icons|symbols)/.test(e.getAttribute('class') ?? '')) return true;
  return false;
};

/** What a label calls its field: its words without the colon or the star (a field that is needed) that ends them. */
export const calledBy = (label: string): string => label.replace(/[\s:：*]+$/, '');

/** The table a title stands in; with no table markup (div grids, custom tags) the box a few levels up. */
export function tableOf(h: Element): Element {
  const t = h.closest(TABLE);
  if (t) return t;
  let a = h;
  for (let up = 0; up < 3; up++) {
    const p = parentOf(a);
    if (!p || p.tagName === 'BODY' || p.tagName === 'HTML') break;
    a = p;
  }
  return a;
}

/** Finds the field that words name by where they stand, the one beside them or those under a column's title. */
export function besides(env: WordsEnv, types: Types) {
  const { allOfType, isType, same } = types;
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
  let { ids } = types;
  const labels = new Map<Element, Element[]>();
  /** The fields each label is the label of. */
  const fieldsOf = new Map<Element, Element[]>();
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
    for (const l of own) fieldsOf.set(l, [...(fieldsOf.get(l) ?? []), c]);
    return own;
  };
  /** Whether nothing but words near it calls a field. An app's window says what each is called. */
  const bare = (c: Element): boolean => {
    const name = env.called?.(c);
    return name ? same(name) : !labelsOf(c).length;
  };
  /** The fields whose own label holds the words. */
  const labelledBy = (words: Element): Element[] => {
    const out: Element[] = [];
    for (let e: Element | null = fieldsOf.size ? words : null; e; e = parentOf(e))
      out.push(...(fieldsOf.get(e) ?? []).filter((c) => !env.called?.(c)));
    return out;
  };

  /**
   * The field a page draws in place of one that is out of sight (a list of its own beside the browser's):
   * the one next to it, with no words and no other field between them. The label of the one is its label.
   */
  const standIn = (hidden: Element): Element | undefined => {
    for (let a = parentOf(hidden), up = 0; a && up < 3; a = parentOf(a), up++) {
      const seen = allOfType(a).filter((c) => env.shown(c) && bare(c));
      const next = seen.filter((c) => !met([a!], hidden, c, false) && !met([a!], c, hidden, false));
      if (seen.length) return next.length === 1 ? next[0] : undefined;
    }
    return undefined;
  };

  // ---- where things are drawn ----
  type Drawn = NonNullable<ReturnType<WordsEnv['box']>>;
  const middle = (b: Drawn) => b.top + b.height / 2;
  const onLine = (a: Drawn, b: Drawn) =>
    Math.abs(middle(a) - middle(b)) < Math.max(a.height, b.height) / 2 + 2;
  /** How far apart two boxes on one line are, zero where they touch or lie over each other. */
  const gap = (a: Drawn, b: Drawn) => Math.max(0, a.left - b.right, b.left - a.right);
  const across = (a: Drawn, b: Drawn) => a.left < b.right && a.right > b.left;

  /** A box that holds fields: its parts, in the order of the page, and which of them each thing is in. */
  interface Boxed {
    a: Element;
    /** Whether it is a line of a table or a list. */
    line: boolean;
    inside: Element[];
    kids: Node[];
    /** Which part holds something, told by climbing from it; -1 for none. */
    kidOf: (n: Node) => number;
    /** Whether a part holds words to read, and no field of the type. */
    says: (k: Node) => boolean;
    /** Its fields that nothing but words near them calls. */
    bare: Element[];
  }
  /** Which fields of a box words may name, and which way round words and fields go there. */
  interface Round {
    free: Element[];
    fieldsIn: (k: Node | undefined) => Element[];
    drawn: { c: Element; b: Drawn }[];
    ticks: boolean;
    state: boolean;
    /** Whether words come before their field; unset where the box holds one field. */
    labelFirst?: boolean;
  }
  // Both are told once a box: a page of a thousand fields has a thousand texts to ask about.
  const boxes = new Map<Element, Boxed>();
  const rounds = new Map<Element, Round>();

  const boxOf = (a: Element, inside: Element[]): Boxed => {
    const had = boxes.get(a);
    if (had) return had;
    const kids = [...a.childNodes].filter(
      (n) => isElement(n) || (n.nodeType === 3 && (n as Text).data.trim()),
    );
    const place = new Map<Node, number>(kids.map((k, i) => [k, i]));
    const kidOf = (n: Node): number => {
      for (let x: Node | null = n; x; x = isElement(x) ? parentOf(x) : x.parentNode)
        if (place.has(x)) return place.get(x)!;
      return -1;
    };
    const holding = new Set(inside.map(kidOf));
    const says = (k: Node): boolean =>
      isElement(k)
        ? !INTERACTIVE.has(env.roleOf(k)) && !holding.has(place.get(k)!) && [...texts(k)].some(read)
        : read(k as Text) && !/^\s*\*\s*$/.test((k as Text).data);
    const box = { a, line: a.matches(LINE), inside, kids, kidOf, says, bare: inside.filter(bare) };
    boxes.set(a, box);
    return box;
  };

  const near = (n: Node, c: Element): boolean => {
    const [b, cb] = [isElement(n) ? env.box(n) : undefined, env.box(c)];
    return !b || !cb || onLine(b, cb);
  };
  /** Whether a field stands in a box of its own with words in front of it (either side of one that is ticked). */
  const calledIn = (k: Node, c: Element, { ticks, state }: Round): boolean =>
    k !== c &&
    isElement(k) &&
    (met([k], undefined, c, state) + (ticks ? met([k], c, undefined, state) : '')).includes('w');

  const roundOf = ({ kids, kidOf, inside, says }: Boxed, free: Element[]): Round => {
    const fields = new Map<Node, Element[]>();
    for (const c of free) {
      const k = kids[kidOf(c)];
      const list = fields.get(k);
      if (list) list.push(c);
      else fields.set(k, [c]);
    }
    const it: Round = {
      free,
      fieldsIn: (k) => (k && fields.get(k)) ?? [],
      drawn: free.flatMap((c) => {
        const b = env.box(c);
        return b ? [{ c, b }] : [];
      }),
      ticks: free.every(ticked),
      state: free.every(hasState),
    };
    if (inside.length === 1) return it;
    // Several in one box: words and fields take turns, and what stands first and last says which way
    // round. A field called by other words (a label, a hint, its own box) says nothing of it.
    const turns = kids.filter((k) => {
      const [c] = it.fieldsIn(k);
      return c ? it.ticks || !(calledIn(k, c, it) || hint(c)) : says(k);
    });
    const isField = (k: Node | undefined) => !!it.fieldsIn(k).length;
    const lastField = turns.findLastIndex(isField);
    const after = lastField < 0 ? undefined : turns[lastField + 1];
    const wordsLast = !!after && near(after, it.fieldsIn(turns[lastField]).at(-1)!);
    const fieldFirst = isField(turns[0]);
    it.labelFirst = it.ticks ? !fieldFirst && !wordsLast : !(fieldFirst && wordsLast);
    return it;
  };

  /** The field words name in the nearest box round them that holds one; each of those they stand in front of in a line. */
  const beside = (words: Place, maxUp: number, flat: boolean): Beside => {
    const { el } = words;
    /** The field the words stand in, where one was passed on the way up. */
    let itself: Element | undefined;
    for (let a: Element | null = el, up = 0; a && up <= maxUp; a = parentOf(a), up++) {
      if (a.tagName === 'HTML') break;
      const inside = allOfType(a);
      if (inside.length) {
        if (inside.length > 1 && !flat) break;
        if (itself) return [[itself], `shared box, ${up} up`];
        const box = boxOf(a, inside);
        const own = labelledBy(el).filter((c) => inside.includes(c));
        const drawn = own.length && !own.some(env.shown) ? standIn(own[0]) : undefined;
        if (drawn) return [[drawn], 'drawn in place of what the label names'];
        let round = own.length ? undefined : rounds.get(a);
        if (!round) {
          round = roundOf(
            box,
            own.length ? inside.filter((c) => box.bare.includes(c) || own.includes(c)) : box.bare,
          );
          if (!own.length) rounds.set(a, round);
        }
        if (!round.free.length) break;
        const [fields, how] = named(box, round, words);
        return [fields, `${how}, ${up} up`];
      }
      if (isType(a)) itself = a;
    }
    return [[], ''];
  };

  const named = (box: Boxed, round: Round, words: Place): Beside => {
    const { a, line, inside, kids, kidOf, says } = box;
    const { free, fieldsIn, drawn, ticks, state, labelFirst } = round;
    const at: Node = words.text ?? words.el;
    // Words in the same element as the field have no box of their own.
    const wb = a === words.el ? undefined : env.box(words.el);
    const here = a === at ? (words.behind ? kids.length : -1) : kidOf(at);

    /** Whether nothing stands nearer to the field than these words. */
    const nearest = (c: Element): boolean => {
      const k = kidOf(c);
      const first = here < k;
      const close = a === words.el || near(words.el, c);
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
      // In a line any words name its field, but those in front of a field of another type.
      if (line) return ticks || first || !met(kids.slice(here), at, undefined, state, ticked).startsWith('f');
      const own = calledIn(kids[k], c, round);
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
                i > k &&
                fieldsIn(x).length &&
                calledIn(x, fieldsIn(x)[0], round) &&
                fieldsIn(kids[i - 1]).length,
            ))
        );
      // A label that lies in the field until something is typed.
      if (wb && cb && onLine(wb, cb) && across(wb, cb)) return true;
      if (own || (kids[k] !== c && hint(c))) return false;
      if (labelFirst === undefined && met(kids.slice(0, k + 1), undefined, c, state).endsWith('w'))
        return false;
      return close || !between.includes('w');
    };

    if (inside.length === 1) return nearest(free[0]) ? [free, 'shared box'] : [[], ''];

    const isField = (k: Node | undefined) => !!fieldsIn(k).length;
    const kid = labelFirst
      ? kids.slice(Math.max(0, here + 1)).find(isField)
      : kids.slice(0, Math.max(0, here)).findLast(isField);
    if (!kid) return [[], ''];
    let how = `flat run (${labelFirst ? 'label' : 'control'} first)`;
    const there = fieldsIn(kid);
    let pick = labelFirst ? there[0] : there.at(-1)!;
    if (wb) {
      const among = (list: Element[]) => drawn.filter(({ c }) => list.includes(c));
      const beside = (list: typeof drawn, both: boolean) =>
        list
          .filter(
            ({ b }) =>
              onLine(b, wb) && (both || (labelFirst ? b.left >= wb.right - 2 : b.right <= wb.left + 2)),
          )
          .sort((x, y) => gap(x.b, wb) - gap(y.b, wb))[0]?.c;
      const under = (list: typeof drawn) =>
        list
          .filter(({ b }) => b.top >= wb.bottom - 2 && across(b, wb))
          .sort((x, y) => x.b.top - y.b.top || Math.abs(x.b.left - wb.left) - Math.abs(y.b.left - wb.left))[0]
          ?.c;
      // The drawn boxes win where the order says less: which of several in one part stands beside the
      // words, or right under them, and one on their own line where the order goes to another.
      if (there.length > 1) pick = beside(among(there), false) ?? under(among(there)) ?? pick;
      const first = env.box(pick);
      // Labels in a line over their fields, all in one box (a grid): each is called by what is over it.
      if (labelFirst && !ticks && first && !onLine(first, wb) && !across(first, wb))
        pick = under(drawn) ?? pick;
      const pb = env.box(pick);
      const onIts =
        pb &&
        !onLine(pb, wb) &&
        (ticks
          ? beside(drawn, true)
          : drawn
              .filter(({ b }) => onLine(b, wb) && b.left >= wb.right - 2)
              .sort((x, y) => x.b.left - y.b.left)[0]?.c);
      if (onIts) {
        pick = onIts;
        how = 'flat run, drawn boxes (beside on its line)';
      }
    }
    if (!nearest(pick)) return [[], ''];
    // In a line, words name every field up to the next words: which of them is meant is not theirs to say.
    if (line) {
      const from = kids.indexOf(kid);
      const on = labelFirst ? kids.slice(from) : kids.slice(0, from + 1).reverse();
      const end = on.findIndex(
        (k, i) =>
          i > 0 &&
          !(isField(k) && !calledIn(k, fieldsIn(k)[0], round)) &&
          met([k], undefined, undefined, state),
      );
      const all = on.slice(0, end < 0 ? undefined : end).flatMap(fieldsIn);
      if (all.length > 1 && all.includes(pick)) return [all, `${how}, every field of it`];
    }
    return [[pick], how];
  };

  // ---- the title of a column ----
  const middleOf = (b: Drawn) => b.left + b.width / 2;
  /**
   * The title cell of a table's column that words stand in: it names what stands under it, and nothing
   * beside the table or in another column. Not one with a field of the type on its own line, as a form
   * laid out in a table has, nor one that holds such a field itself.
   */
  const columnTitle = (words: Element): Element | undefined => {
    const cell = words.closest(TITLE);
    if (!cell || env.roleOf(cell) !== 'columnheader' || !env.box(cell) || allOfType(cell).length)
      return undefined;
    const row = cell.closest(ROW);
    return row && allOfType(row).some((c) => !c.closest(TITLE)) ? undefined : cell;
  };
  /** The fields under a column's title, as far as the next title there; none that has a label of its own. */
  const fieldsUnder = (title: Element): Element[] => {
    const tb = env.box(title)!;
    const inBand = (b: Drawn) => middleOf(b) >= tb.left - 2 && middleOf(b) <= tb.right + 2;
    const table = tableOf(title);
    const next = [...table.querySelectorAll(TITLE)].flatMap((e) => {
      const b = env.box(e);
      return b && b.top >= tb.bottom - 2 && inBand(b) && (e.textContent ?? '').trim() ? [b.top] : [];
    });
    const end = Math.min(...next);
    const there = allOfType(table).filter((c) => {
      const b = env.box(c);
      return !!b && inBand(b) && b.top >= tb.top - 2 && b.top < end;
    });
    const free = new Set([...there.filter(bare), ...labelledBy(title)]);
    return there.filter((c) => free.has(c));
  };

  /** The words a field shows while it is empty. */
  const hint = (c: Element) => !!(c.getAttribute(ATTR.words) ?? c.getAttribute('placeholder') ?? '').trim();
  return { beside, columnTitle, fieldsUnder, standIn };
}
