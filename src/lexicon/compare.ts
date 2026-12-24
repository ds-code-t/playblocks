// One comparison, for a step's written and saved values, the evaluator's, and a data list's. The
// rules, in order:
// 1. one side has a type (it was read as one, or it is a number, a true or false, a date, keys and
//    lists): the other is read as it, and a bare number counts in the main unit of what it is held
//    against ($5.00 is 5);
// 2. a side that is plainly none of the type: `equals` and `is` answer no (hello is not 5), and an
//    order word stops, since no answer would be true; one that is of the type and could be two of it
//    (1,234 with no locale) is answered where the answer is the same for each (it is not 5), and else
//    stops both, saying so;
// 3. neither has a type: they are two texts, seen as the adverb says (spacing tidied, case counted);
// 4. an order word needs a type: two texts with none named take the one ordered type both are
//    wholly written as.
import { lettersIn, PbError, withArticle } from '../registry/index.ts';
import { definitionOf, type Holds, type UseContext } from './definitions.ts';
import { isOf, plainOf, readValue, shown, textOf, typeOf, valuesIn, whyNot, writtenAs } from './reading.ts';
import { readAsOf, standsFor } from './kept.ts';
import { adverbDef, hasLineBreak, seeText, TEXT_WORDS } from './text.ts';
import { isNotComparable, lineOf, notComparable, partOf, ROUNDING, valueTypeTags } from './valuetypes.ts';

export interface CompareOptions {
  /** The adverb the comparison names (`loosely`), else the default in force. */
  adverb?: string;
  /** Where it is used: the type of the thing, the profiles in force. */
  at?: UseContext;
  /** The value type a side is read as, where the step names one. */
  as?: string;
  /** A margin written after the value (`5 within 1`, `2 hours within 10 minutes`). */
  margin?: string | number;
  /** `about 10`: as near as the type's definition allows. */
  about?: boolean;
  /** Told why two are not the same where one is none of the type they are compared as, for a failure to say. */
  because?: (why: () => string) => void;
  /** Only what PlayBlocks says the word means, whatever a project says of it. */
  shipped?: true;
  /** What the line calls what it is held against (`{{names}}`), for a refusal to say. */
  called?: string;
}

/** What each order word asks of how far the first value is above the second, by its key in the grammar. */
export const ORDER_WORDS: Readonly<Record<string, (diff: number, within: number) => boolean>> = {
  'greater than': (d, w) => d > w,
  'less than': (d, w) => d < -w,
  'at least': (d, w) => d >= -w,
  'at most': (d, w) => d <= w,
  after: (d, w) => d > w,
  before: (d, w) => d < -w,
};
/** The order words for what comes earlier or later (a date, a time), which are not amounts. */
const DATED = new Set(['before', 'after']);
const LENGTH_WORDS = new Set(['longer than', 'shorter than']);

/** The words that compare two written or stored values in a step, the plan's `op` (`with` is a filter on things). */
export function comparesValues(word: string): boolean {
  return (
    word === 'is' || (word !== 'with' && !!TEXT_WORDS[word]) || !!ORDER_WORDS[word] || LENGTH_WORDS.has(word)
  );
}

/** Whether a word asks for a part of a text (`contains`, `starts with`, `match`), where every other compares two values whole. */
export const asksPart = (word: string): boolean =>
  word === 'match' || (word !== 'is' && word !== 'equals' && !!TEXT_WORDS[word]);

/**
 * The refusal of a word that looks for a list in a text. A list as it is written stands in no words, so a check of
 * it would say the same whatever they are: a how-many word says which of the list are meant.
 */
export function noListInText(word: string, called = 'what is looked for'): PbError {
  const each = (how: string) => `${word} ${how} of ${called}`;
  return new PbError('E_INPUT', `${called} is a list, and no text ${word} a list`, {
    possibleCause: `this may be because one of the list is meant, or each: ${each('any')}, ${each('all')}, ${each('none')}`,
  });
}
/** Whether a value is words, or read as words are, and no list or map written out. */
const isPlainText = (v: unknown): boolean =>
  /^(string|number|boolean)$/.test(typeof v) && !/^\s*[[{]/.test(String(v));

/** What `about` allows when a type says nothing: 5% of the value written. */
const NEAR: { fraction?: number; by?: number } = { fraction: 0.05 };

/** How far two plain forms of a type are apart, by its definition: undefined when nothing says. */
function measuresOf(type: string) {
  const diff =
    partOf(type, 'diff') ??
    ((a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? a - b : undefined));
  const distance =
    partOf(type, 'distance') ??
    ((a: unknown, b: unknown) => {
      const d = diff(a, b);
      return d === undefined ? undefined : Math.abs(d);
    });
  return { diff, distance };
}

/**
 * A margin as a distance on the type's scale from the value written: a number on it, one of the type,
 * or what the type adds, on the side the other value stands (a month before is not as long as one after).
 */
function marginOf(margin: string | number, x: unknown, y: unknown, type: string): number {
  const { diff, distance } = measuresOf(type);
  const side = (diff(x, y) ?? 0) < 0 ? -1 : 1;
  const n = readValue(margin, 'number');
  if (n.ok) return Math.abs(n.plain as number);
  for (const [kind, add] of Object.entries(partOf(type, 'adds') ?? {})) {
    const by = readValue(margin, kind);
    if (by.ok) return distance(add(y, by.plain, side), y) ?? 0;
  }
  return distance(plainOf(margin, type), plainOf(0, type)) ?? 0;
}

/**
 * Two values compared as a type, by its definition: both are read to their plain form, cut to the
 * type's precision, and compared with its tolerance (or the margin written, or what `about`
 * allows). One rule for every order word: equal is within the tolerance, greater than is more than
 * the tolerance above. A value that could be two is compared as each: one answer for all is the answer.
 */
function byType(word: string, have: unknown, want: unknown, type: string, o: CompareOptions): boolean {
  const sides = [have, want].map((v) => ({ v, read: readValue(v, type) }));
  const none = sides.find((s) => !s.read.ok && !s.read.could);
  if (none) {
    if (word !== 'equals') throw whyNot(none.v, type);
    // What is plainly none of the type is not the same as one of it.
    o.because?.(() => whyNot(none.v, type)!.message);
    return false;
  }
  const doubt = sides.find((s) => !s.read.ok);
  const [all, others] = sides.map(({ read }) => (read.ok ? [read] : read.could!));
  const answers = new Set(
    all.flatMap((x) =>
      others.map((y) => {
        if (x.ok && y.ok) return plainHolds(word, x.plain, y.plain, type, o);
        if (word !== 'equals') throw whyNot(doubt!.v, type);
        return false;
      }),
    ),
  );
  if (answers.size > 1) throw whyNot(doubt!.v, type);
  return answers.has(true);
}

/** Two plain forms of a type compared by its definition. */
function plainHolds(word: string, a: unknown, b: unknown, type: string, o: CompareOptions): boolean {
  const step = partOf(type, 'step');
  const cut = (p: unknown) => (typeof p === 'number' && step ? Math.floor(p / step) * step : p);
  const [x, y] = [cut(a), cut(b)];
  const { diff, distance } = measuresOf(type);
  const near = partOf(type, 'near') ?? NEAR;
  // How big the value written is: its distance from zero on the type's scale.
  const zero = readValue(0, type);
  const size = zero.ok ? (distance(y, zero.plain) ?? 0) : typeof y === 'number' ? Math.abs(y) : 0;
  const within =
    (o.margin !== undefined
      ? marginOf(o.margin, x, y, type)
      : o.about
        ? Math.max(near.by ?? 0, (near.fraction ?? 0) * size)
        : (partOf(type, 'tolerance') ?? 0)) +
    // Rounding in the arithmetic (0.1 + 0.2) is never a difference.
    ROUNDING * Math.max(1, size);
  if (word === 'equals') {
    const d = distance(x, y);
    if (d !== undefined) return d <= within;
    // Two that have no distance (two currencies) are not the same; text and lists are, or are not.
    if (partOf(type, 'diff') || partOf(type, 'distance')) return false;
    const by = partOf(type, 'compared') ?? ((p: unknown) => p);
    const see = (p: unknown) => seeText(textOf(by(p)), o.adverb, false, o.at);
    return see(x) === see(y);
  }
  const d = diff(x, y);
  if (d !== undefined) return ORDER_WORDS[word](d, within);
  if (partOf(type, 'diff')) return false;
  throw new PbError('E_INPUT', `"${word}" does not compare ${withArticle(type)}: its values have no order`, {
    possibleCause: `this may be because ${withArticle(type)} is compared with equals or is (about, or within a margin)`,
  });
}

/** Whether a type's values come in the order a word asks about: amounts, or what is earlier and later. */
const hasOrder = (type: string, word: string): boolean =>
  valueTypeTags(type).includes(DATED.has(word) ? 'dated' : 'orderable');

/** The amounts a bare number may count in, of the types a value is written as: each with a main unit. */
const unitsOf = (types: string[]): string[] =>
  types.filter((t) => t !== 'number' && hasOrder(t, 'at least') && partOf(t, 'unit'));

/** Two values that could be compared as several types: which one, only a name after a value says. */
const several = (word: string, have: unknown, want: unknown, types: string[]): PbError =>
  notComparable(
    `"${word}" could compare ${shown(have)} and ${shown(want)} as ${types.join(' or ')}`,
    `this may be because nothing says which they are: name it after a value (${shown(want)} ${types[0]})`,
  );

/** The widest type a type is a variant of. */
const topOf = (type: string): string => lineOf(type).at(-1)?.name ?? type;

/**
 * The type two values are compared by where at least one says its own: the nearest the two share, or
 * the nearest on the line of the one that says it which the other can be read as. Undefined where
 * neither says one, and where they share none but `text`, which says nothing of a value.
 */
function nearestOf(have: unknown, want: unknown): string | undefined {
  const [a, b] = [typeOf(have), typeOf(want)];
  if (!a && !b) return undefined;
  const line = lineOf((a ?? b)!).filter((d) => d.name !== 'text');
  if (a && b) return line.find((d) => lineOf(b).some((x) => x.name === d.name))?.name;
  const other = a ? want : have;
  return line.find((d) => {
    const r = readValue(other, d.name);
    return r.ok || !!r.could;
  })?.name;
}

/** The type two values are ordered by when the step names none: the one both are wholly written as. */
function orderedAs(word: string, have: unknown, want: unknown): string {
  // Two of one line are ordered as the nearest type they share; what is a variant by itself is, against
  // anything else, one of the widest type on its line that has the order.
  const near = nearestOf(have, want);
  if (near && hasOrder(near, word)) return near;
  const of = (v: unknown) => {
    const t = typeOf(v);
    return t ? [topOf(t)] : writtenAs(textOf(v));
  };
  const [a, b] = [of(have), of(want)];
  const ordered = (ts: string[]) => ts.filter((t) => hasOrder(t, word));
  const both = ordered(a).filter((t) => b.includes(t));
  // A bare number counts in the main unit of what the other side is ($1,234.50 is greater than 10).
  const units = (ts: string[], other: string[]) =>
    other.includes('number') && !DATED.has(word) ? unitsOf(ts) : [];
  const types = both.length ? both : [...units(a, b), ...units(b, a)];
  if (types.length === 1) return types[0];
  if (types.length) throw several(word, have, want, types);
  // Each has an order, and not one they share (a day and a time of day).
  const [x, y] = [ordered(a)[0], ordered(b)[0]];
  if (x && y)
    throw notComparable(
      `"${word}" compares two of one kind: ${shown(have)} is written as ${x}, and ${shown(want)} as ${y}`,
      'this may be because one side holds another kind of value than the step expects',
    );
  // What it is, where it has an order of the other kind (a date is before another, never less than it).
  const dated = [...a, ...b].find((t) => hasOrder(t, DATED.has(word) ? 'greater than' : 'before'));
  const off = ordered(a).length ? want : have;
  throw notComparable(
    `"${word}" compares values that come in an order (${DATED.has(word) ? 'dates, times of day' : 'numbers, money, amounts in units'}): ${shown(off)} has none`,
    dated
      ? `this may be because ${withArticle(dated)} is ${DATED.has(word) ? 'greater than or less than' : 'before or after'} another`
      : `this may be because it is text; alphabetically orders text by its letters (is alphabetically ${word} …)`,
  );
}

/**
 * A length word: text by its characters or a list by its items, against a number or the other's length. A
 * text that looks like a number is a text.
 */
function byLength(word: string, have: unknown, want: unknown): boolean {
  const length = (x: unknown) => {
    const v = standsFor(x);
    return Array.isArray(v)
      ? v.length
      : typeof v === 'string' || readAsOf(v)
        ? lettersIn(textOf(v))
        : undefined;
  };
  const h = length(have);
  if (h === undefined)
    throw notComparable(`"${word}" compares values with a length (text, a list): ${shown(have)} has none`);
  const n = typeOf(want) ? readValue(want, 'integer') : undefined;
  const w = n?.ok && (n.plain as number) >= 0 ? (n.plain as number) : length(want);
  if (w === undefined)
    throw notComparable(
      `"${word}" compares with a number or a value with a length: ${shown(want)} is neither`,
    );
  return word === 'longer than' ? h > w : h < w;
}

/** The type two values are the same or not by, when the step names none: undefined for two texts. */
function sharedType(have: unknown, want: unknown): string | undefined {
  const [a, b] = [typeOf(have), typeOf(want)];
  const type = a ?? b;
  // Where the two are of one line, or a text is one of it, the nearest type they share.
  const near = nearestOf(have, want);
  if (near) return near;
  if (a && b) {
    // A bare number counts in the main unit of an amount; any other two kinds are not the same.
    const amount = a === 'number' ? b : b === 'number' ? a : undefined;
    return amount && partOf(amount, 'unit') ? amount : a;
  }
  if (type !== 'number') return type;
  // A bare number counts in the main unit of what the other side is ($5.00 is 5).
  const as = writtenAs(textOf(a ? want : have));
  const units = as.includes('number') ? [] : unitsOf(as);
  if (units.length > 1) throw several('is', have, want, units);
  return units[0] ?? type;
}

/** What a word holds on its right side, for definitions per kind of object. */
const holdsOf = (want: unknown): Holds =>
  want instanceof RegExp ? 'regex' : typeof want === 'number' ? 'number' : 'text';

/** Does a comparing word hold between two values? */
export function compare(word: string, have: unknown, want: unknown, o: CompareOptions = {}): boolean {
  // A word defined by a type, a variant or a profile, or for what it holds, comes first.
  const own = o.shipped ? undefined : definitionOf('coupling', word, { ...o.at, holds: holdsOf(want) });
  // One like a word PlayBlocks compares by means what that word does, with what the step says beside it.
  if (own?.def.like) return compare(own.def.like, have, want, { ...o, shipped: true });
  if (own) return own.def(have, want);
  // `is` with a value is a word a project can define apart from `equals`; it means the same.
  const w = word === 'is' ? 'equals' : word;
  const m = adverbDef(o.adverb, o.at);
  // Read as text, a value is compared as text is.
  if (o.as === 'text') return compare(word, textOf(have), textOf(want), { ...o, as: undefined });
  if (LENGTH_WORDS.has(w)) return byLength(w, have, want);
  if (ORDER_WORDS[w]) {
    if (m.sees?.order === 'letters')
      return ORDER_WORDS[w](
        textOf(have).localeCompare(textOf(want), undefined, { sensitivity: 'accent' }),
        0,
      );
    return byType(
      w,
      have,
      want,
      o.as ??
        m.as ??
        (o.about || o.margin !== undefined ? orderedOr(w, have, want) : orderedAs(w, have, want)),
      o,
    );
  }
  if (want instanceof RegExp || w === 'match') return matches(w, have, want, o);
  if (Array.isArray(standsFor(want)) && asksPart(w) && isPlainText(standsFor(have)))
    throw noListInText(w, o.called);
  if (w === 'equals') {
    // An adverb that takes the text as it is written, only some of its signs, or by code, compares text; one
    // that says how letters count (`loosely`) says nothing of a number.
    const text = o.adverb !== undefined && !m.as && (!m.sees || !!m.sees.spacing || !!m.sees.only);
    const type =
      o.as ??
      m.as ??
      (o.margin !== undefined || o.about
        ? orderedOr(w, have, want)
        : text
          ? undefined
          : sharedType(have, want));
    if (type) return byType(w, have, want, type, o);
  }
  const by = TEXT_WORDS[w];
  if (!by) throw new PbError('E_INPUT', `"${word}" does not compare values`);
  // What is not there is no part of anything, where an empty text is one of every text.
  if (w !== 'equals' && (want === undefined || want === null)) return false;
  // Line breaks follow the text written: with none in it, they count as spaces.
  const lines = typeof want === 'string' && hasLineBreak(want);
  const [h, t] = [seeText(have, o.adverb, lines, o.at), seeText(want, o.adverb, lines, o.at)];
  return m.sees ? by(h, t) : m(h, t, w, by);
}

/**
 * Of the ways a thing's words are read, the first of which a comparison holds. The first of them is what the thing
 * holds: where nothing can be compared with that, and none of the others says so, it stops as that one does.
 */
export function wayThat(
  ways: readonly unknown[],
  holds: (have: unknown) => boolean,
): { have: unknown } | undefined {
  let off: unknown;
  for (const [i, have] of ways.entries())
    try {
      if (holds(have)) return { have };
    } catch (e) {
      if (i && isNotComparable(e)) continue;
      if (!isNotComparable(e)) throw e;
      off = e;
    }
  if (off) throw off;
  return undefined;
}

/** Is a value between two others, the ends included: amounts by size, dates and times by which comes first? */
export function between(have: unknown, from: unknown, to: unknown, o: CompareOptions = {}): boolean {
  const own = typeOf(have);
  const types = o.as ? [o.as] : own ? [own] : writtenAs(textOf(have));
  const [under, over] = types.some((t) => hasOrder(t, 'before'))
    ? (['before', 'after'] as const)
    : (['less than', 'greater than'] as const);
  return !compare(under, have, from, o) && !compare(over, have, to, o);
}

/** The type of a comparison within a margin or about a value: one with an order of either kind, else a number's. */
function orderedOr(word: string, have: unknown, want: unknown): string {
  for (const w of DATED.has(word) ? [word] : ['at least', 'before'])
    try {
      return orderedAs(w, have, want);
    } catch {
      // The two are not both of a type with that order.
    }
  return 'number';
}

/** A pattern against a text: the whole of it, a part, its start or its end, by the word. */
function matches(word: string, have: unknown, want: unknown, o: CompareOptions): boolean {
  const re = want instanceof RegExp ? want : new RegExp(textOf(want));
  const src =
    word === 'equals'
      ? `^(?:${re.source})$`
      : word === 'starts with'
        ? `^(?:${re.source})`
        : word === 'ends with'
          ? `(?:${re.source})$`
          : re.source;
  // A pattern says itself which signs count: of the adverb, how it takes the spacing and whether case counts.
  const { spacing, case: letters, only } = adverbDef(o.adverb, o.at).sees ?? {};
  const flags = (letters === 'any' || only) && !re.flags.includes('i') ? `${re.flags}i` : re.flags;
  return new RegExp(src, flags).test(spacing === 'raw' ? textOf(have) : seeText(have));
}

/**
 * The values of a type that stand in a value where a comparing word asks for one. `is` and
 * `equals`: the whole of it; `contains`: any part of it; `starts with` and `ends with`: its first
 * or last part.
 */
export function kindsHeld(word: string, have: unknown, type: string): unknown[] {
  if (word === 'equals' || word === 'is') return isOf(have, type) ? [have] : [];
  // The signs and marks around a text are no part of its first or last word (`"ends with 5."`).
  const text = textOf(have).trim();
  const bare = text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const found = valuesIn(text, type);
  if (word === 'contains' || word === 'with') return found;
  if (word === 'starts with') return found.filter((v) => text.startsWith(v) || bare.startsWith(v));
  if (word === 'ends with') return found.filter((v) => text.endsWith(v) || bare.endsWith(v));
  throw new PbError('E_INPUT', `"${word}" does not take a kind of value (${withArticle(type)})`, {
    possibleCause:
      'this may be because a kind of value goes after equals, contains, starting with or ending with',
  });
}
