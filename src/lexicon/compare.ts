// One comparison, for a step's written and saved values, the evaluator's, and a data list's. The
// rules, in order:
// 1. one side has a type (it was read as one, or it is a number, a true or false, a date, keys and
//    lists): the other is read as it, and a side that is not one stops the check and says so;
// 2. both have one: the nearest type they share compares them; two that share only `data` are refused;
// 3. neither has one: they are two texts, seen as the adverb says (spacing tidied, case counted);
// 4. an order word needs a type: two texts with none named take the one ordered type both are
//    wholly written as, where a bare number counts in that type's main unit.
import { PbError } from '../registry/index.ts';
import { definitionOf, type Holds, type UseContext } from './definitions.ts';
import { isOf, plainOf, readValue, textOf, typeOf, valuesIn, writtenAs } from './reading.ts';
import { adverbDef, hasLineBreak, seeText, TEXT_WORDS } from './text.ts';
import { notComparable, partOf, valueTypeTags } from './valuetypes.ts';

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

const shown = (v: unknown) => JSON.stringify(typeof v === 'object' ? textOf(v) : (v ?? ''));

/** The words that compare two written or stored values in a step, the plan's `op` (`with` is a filter on things). */
export function comparesValues(word: string): boolean {
  return (
    word === 'is' || (word !== 'with' && !!TEXT_WORDS[word]) || !!ORDER_WORDS[word] || LENGTH_WORDS.has(word)
  );
}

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

/** A margin as a distance on the type's scale: a number on it, one of the type, or what the type adds. */
function marginOf(margin: string | number, y: unknown, type: string): number {
  const { distance } = measuresOf(type);
  const n = readValue(margin, 'number');
  if (n.ok) return Math.abs(n.plain as number);
  for (const [kind, add] of Object.entries(partOf(type, 'adds') ?? {})) {
    const by = readValue(margin, kind);
    if (by.ok) return distance(add(y, by.plain, 1), y) ?? 0;
  }
  return distance(plainOf(margin, type), plainOf(0, type)) ?? 0;
}

/**
 * Two values compared as a type, by its definition: both are read to their plain form, cut to the
 * type's precision, and compared with its tolerance (or the margin written, or what `about`
 * allows). One rule for every order word: equal is within the tolerance, greater than is more than
 * the tolerance above.
 */
function byType(word: string, have: unknown, want: unknown, type: string, o: CompareOptions): boolean {
  const step = partOf(type, 'step');
  const cut = (p: unknown) => (typeof p === 'number' && step ? Math.floor(p / step) * step : p);
  const x = cut(plainOf(have, type));
  const y = cut(plainOf(want, type));
  const { diff, distance } = measuresOf(type);
  const near = partOf(type, 'near') ?? NEAR;
  // How big the value written is: its distance from zero on the type's scale.
  const zero = readValue(0, type);
  const size = zero.ok ? (distance(y, zero.plain) ?? 0) : typeof y === 'number' ? Math.abs(y) : 0;
  const within =
    (o.margin !== undefined
      ? marginOf(o.margin, y, type)
      : o.about
        ? Math.max(near.by ?? 0, (near.fraction ?? 0) * size)
        : (partOf(type, 'tolerance') ?? 0)) +
    // Rounding in the arithmetic (0.1 + 0.2) is never a difference.
    1e-9 * Math.max(1, size);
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
  throw new PbError('E_INPUT', `"${word}" does not compare a ${type}: its values have no order`, {
    possibleCause: `this may be because a ${type} is compared with equals or is (about, or within a margin)`,
  });
}

/** Whether a type's values come in the order a word asks about: amounts, or what is earlier and later. */
const hasOrder = (type: string, word: string): boolean =>
  valueTypeTags(type).includes(DATED.has(word) ? 'dated' : 'orderable');

/** The type two values are ordered by when the step names none: the one both are wholly written as. */
function orderedAs(word: string, have: unknown, want: unknown): string {
  const of = (v: unknown) => {
    const t = typeOf(v);
    return t ? [t] : writtenAs(textOf(v));
  };
  const [a, b] = [of(have), of(want)];
  const ordered = (ts: string[]) => ts.filter((t) => hasOrder(t, word));
  const both = ordered(a).filter((t) => b.includes(t));
  // A bare number counts in the main unit of what the other side is ($1,234.50 is greater than 10).
  const units = (ts: string[], other: string[]) =>
    other.includes('number') ? ordered(ts).filter((t) => t !== 'number' && partOf(t, 'unit')) : [];
  const types = both.length ? both : [...units(a, b), ...units(b, a)];
  if (types.length === 1) return types[0];
  // What it is, where it has an order of the other kind (a date is before another, never less than it).
  const dated = [...a, ...b].find((t) => hasOrder(t, DATED.has(word) ? 'greater than' : 'before'));
  const off = ordered(a).length ? want : have;
  throw notComparable(
    types.length
      ? `"${word}" could compare ${shown(have)} and ${shown(want)} as ${types.join(' or ')}`
      : `"${word}" compares values that come in an order (${DATED.has(word) ? 'dates, times of day' : 'numbers, money, amounts in units'}): ${shown(off)} has none`,
    types.length
      ? `this may be because nothing says which they are: name it after a value (${shown(want)} ${types[0]})`
      : dated
        ? `this may be because a ${dated} is ${DATED.has(word) ? 'greater than or less than' : 'before or after'} another`
        : `this may be because it is text; alphabetically orders text by its letters (is alphabetically ${word} …)`,
  );
}

/** A length word: text by its characters or a list by its items, against a number or the other's length. */
function byLength(word: string, have: unknown, want: unknown): boolean {
  const length = (v: unknown) =>
    Array.isArray(v) ? v.length : typeof v === 'string' ? [...v].length : undefined;
  const h = length(have);
  if (h === undefined)
    throw notComparable(`"${word}" compares values with a length (text, a list): ${shown(have)} has none`);
  const n = readValue(want, 'count');
  const w = n.ok ? (n.plain as number) : length(want);
  if (w === undefined)
    throw notComparable(
      `"${word}" compares with a number or a value with a length: ${shown(want)} is neither`,
    );
  return word === 'longer than' ? h > w : h < w;
}

/** The type two values are the same or not by, when the step names none: undefined for two texts. */
function sharedType(have: unknown, want: unknown): string | undefined {
  const [a, b] = [typeOf(have), typeOf(want)];
  if (!a || !b || a === b) return a ?? b;
  throw notComparable(
    `${shown(have)} is a ${a} and ${shown(want)} is a ${b}: the two are never the same kind of value`,
    'this may be because one side holds another kind of value than the step expects; name the kind after a value to read it as one',
  );
}

/** What a word holds on its right side, for definitions per kind of object. */
const holdsOf = (want: unknown): Holds =>
  want instanceof RegExp ? 'regex' : typeof want === 'number' ? 'number' : 'text';

/** Does a comparing word hold between two values? */
export function compare(word: string, have: unknown, want: unknown, o: CompareOptions = {}): boolean {
  // A word defined by a type, a variant or a profile, or for what it holds, comes first.
  const own = definitionOf('coupling', word, { ...o.at, holds: holdsOf(want) });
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
  if (w === 'equals') {
    // An adverb that takes the text as it is written, or sees it its own way, compares text.
    const text = o.adverb !== undefined && !m.as && (!m.sees || Object.keys(m.sees).length > 0);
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
  // Line breaks follow the text written: with none in it, they count as spaces.
  const lines = typeof want === 'string' && hasLineBreak(want);
  const [h, t] = [seeText(have, o.adverb, lines, o.at), seeText(want, o.adverb, lines, o.at)];
  return m.sees ? by(h, t) : m(h, t, w, by);
}

/** Is a value between two others, the ends included: amounts by size, dates and times by which comes first? */
export function between(have: unknown, from: unknown, to: unknown, o: CompareOptions = {}): boolean {
  const types = o.as ? [o.as] : writtenAs(textOf(have));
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
  return new RegExp(src, re.flags).test(seeText(have, o.adverb, false, o.at));
}

/**
 * Does a value hold a value of a type, the way a comparing word asks? `is` and `equals`: the whole
 * of it is one; `contains`: some part of it is; `starts with` and `ends with`: its first or last
 * part is.
 */
export function holdsKind(word: string, have: unknown, type: string): boolean {
  if (word === 'equals' || word === 'is') return isOf(have, type);
  // The signs and marks around a text are no part of its first or last word (`"ends with 5."`).
  const text = textOf(have).trim();
  const bare = text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const some = (f: (v: string) => boolean) => valuesIn(text, type).some(f);
  if (word === 'contains' || word === 'with') return some(() => true);
  if (word === 'starts with') return some((v) => text.startsWith(v) || bare.startsWith(v));
  if (word === 'ends with') return some((v) => text.endsWith(v) || bare.endsWith(v));
  throw new PbError('E_INPUT', `"${word}" does not take a kind of value (a ${type})`, {
    possibleCause:
      'this may be because a kind of value goes after equals, contains, starting with or ending with',
  });
}
