// Runs a Queries tree over any source (AGENTS.md principle 21: the core takes generic inputs; thin
// adapters know the sources). The page adapter lives in the steps module; the tests use a plain tree.
//
// The rules it follows:
// - every query word is a filter; finding nothing is an empty set, never a failure on its own;
// - front states filter first, then `#n` picks, then the filters after the type, then an ordinal,
//   a range or every Nth picks from what is left (counting restarts in the set it is given);
// - an ordinal or a pick inside a quantifier works per member (`the 2nd Cell in every Row`);
// - in a chain, `with` and `containing` look inside each candidate: `every` needs at least one and
//   all passing, `any` at least one passing, `no` none passing, a count the number left after the
//   filters;
// - as a check the two questions come in order: is the set empty, then how do the members tally.
import { PbError } from '../registry/index.ts';
import {
  compareTyped,
  convertTo,
  hasReading,
  isWholeValue,
  readAs,
  isBlankValue,
  isNotComparable,
  notComparable,
  unreadable,
  valueTypeDef,
  valueTypeNames,
  valueTypeTags,
  valuesIn,
} from './valuetypes.ts';
import type { Claim, Filter, Operand, Position, Thing, Value, ValueList } from './tree.ts';
import { quantityIn, quantityOf } from './quantity.ts';
import { isPlural } from './tree.ts';
import { definitionOf, type Holds, type UseContext } from './definitions.ts';
import { adverbDef, hasLineBreak, seeText, TEXT_WORDS } from './text.ts';
import { asksTruth, countsAs, DataNode, isDataType } from './data.ts';

export interface Adapter<N> {
  /** Every element of a type (any element when undefined), in page order, inside `within` when given. */
  /**
   * `how` is a comparison word for the name (with the identifier containing "Case": contain, start
   * with, end with, match); with none, the name is matched the way the text in front of a type is.
   */
  find(
    type: string | undefined,
    opts: { name?: Value; within?: N; how?: string; query?: string },
  ): Promise<N[]>;
  /** A state of an element (checked, visible, red, empty, blank...). */
  state(n: N, state: string): Promise<boolean>;
  /**
   * A relation between two elements, defined by the whole (hard rule): in, of, near, before, after,
   * above, below, left of, right of, overlap. `of` falls back to `in` where a type defines nothing.
   */
  relate(n: N, word: string, other: N, types?: { self?: string; other?: string }): Promise<boolean>;
  /** The text a value comparison reads (an element's content). */
  text(n: N): Promise<string>;
  /** A part or a reading of an element (value, content, label, name, number...); default: its default value. */
  read?(n: N, vtype?: string, type?: string): Promise<unknown>;
  /** Two handles to the same element. */
  same(a: N, b: N): boolean | Promise<boolean>;
  /** Is the element of this type (the `is a Textbox` claim)? */
  isType?(n: N, type: string): Promise<boolean>;
  /**
   * Whether the element has a value: a field has one when
   * something is typed or chosen in it, anything else when it shows text or holds a field that has
   * one. Without this, an element has a value when its text is not empty.
   */
  hasValue?(n: N): Promise<boolean>;
  /** A value as the run sees it ({{x}} resolved lazily, when reached; undefined when it finds nothing). */
  value?(v: Value): unknown;
  /** True when a double-quoted text holds a reference, which `value` fills (the lexicon reads none). */
  holdsReference?(text: string): boolean;
  /** What counts as true (`is true`, `is falsy`): the data side's one rule, a condition's too. */
  truth?(v: unknown): boolean;
  /** What `it` and `them` stand for here. */
  it?(word: 'it' | 'them'): N[] | unknown | Promise<N[] | unknown>;
}

interface EvalOptions {
  /** `every` on an empty set: fail (the default), warn, or silent. */
  emptyEvery?: 'fail' | 'warn' | 'silent';
  /** Where a warning goes. */
  warn?: (msg: string) => void;
  /** The scope the whole query is found in (a context phrase, a loop member). */
  scope?: unknown;
  /** The comparison modifier where a comparison names none: `normal` by default. */
  modifier?: string;
  /** The profiles in force, outermost first (definitions defined per profile apply there). */
  profiles?: string[];
}

/** How a comparison is made: the modifier it names and where it is used (type, profiles). */
interface CompareOptions {
  modifier?: string;
  at?: UseContext;
  /** The value type both sides are compared as: its definition's precision and tolerance apply. */
  vtype?: string;
  /** A margin written after the value (`5 within 1`, `2 hours within 10 minutes`). */
  margin?: string;
  /** `about 10`: as near as the type's definition allows. */
  about?: boolean;
}

/** What a coupling word holds on its right side, for definitions per kind of object. */
function holdsOf(want: unknown): Holds {
  return want instanceof RegExp ? 'regex' : typeof want === 'number' ? 'number' : 'text';
}

/** One member of a set: an element, or a plain value. */
type Item<N> = { node: N } | { value: unknown };

interface Fixed<N> {
  kind: 'fixed';
  nodes: N[];
}

// ---------- values ----------

const norm = (s: string) => s.replace(/[\s ]+/g, ' ').trim();

/** The refusal where `what` needs a value and the written one finds nothing, naming it as written. */
export function foundNothing(v: Value, what: string): PbError {
  const written =
    v.quote === 'template' ? `{{${v.text}}}` : v.quote === 'slot' ? `'${v.text}'` : `"${v.text}"`;
  return new PbError('E_TEMPLATE', `${what} needs a value, and ${written} found nothing`, {
    possibleCause: 'this may be because nothing saved that value before this step, and it has no default',
  });
}

/**
 * What a written value is, read as its types. `against` is the comparing word it is held against: a
 * reference that finds nothing is refused there, since every text contains an empty one.
 */
function plainValue<N>(v: Value, a: Adapter<N>, against?: string): unknown {
  // A pattern is a RegExp, compared by is (whole), contains, starts with, ends with.
  if (v.quote === 'regex') return new RegExp(v.text);
  let x: unknown =
    v.quote === 'number'
      ? Number(v.text)
      : v.quote === 'template' ||
          v.quote === 'slot' ||
          (v.quote === 'double' && a.value && a.holdsReference?.(v.text))
        ? a.value?.(v)
        : v.text;
  if (v.quote === 'template' && a.value === undefined) x = undefined;
  if (x === undefined && against !== undefined) throw foundNothing(v, `"${against}"`);
  for (const t of v.via ?? []) x = convert(x, t);
  return v.vtype ? convert(x, v.vtype) : x;
}

/**
 * Is a value of a value type? `is` asserts that its owner is of a type: an element type (the Cell
 * is a Textbox) or a value type (the Cell is a number). One rule per value type, strict about the
 * whole value: "12 items" is not a number, though it can be read as one. A type with no rule here
 * cannot be asked yet, and says so.
 */
const numberText = (x: unknown): string | undefined =>
  typeof x === 'number'
    ? String(x)
    : typeof x === 'string'
      ? x.trim().replace(/(?<=\d),(?=\d{3}\b)/g, '')
      : undefined;
const isNumber = (x: unknown): boolean => {
  const s = numberText(x);
  return (
    s !== undefined && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) && Number.isFinite(Number(s))
  );
};
const isDate = (x: unknown): boolean => {
  if (x instanceof Date) return !Number.isNaN(x.getTime());
  if (typeof x !== 'string') return false;
  const s = x.trim();
  const iso =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(s);
  const ok = (y: number, m: number, d: number) => {
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
  };
  if (iso) return ok(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  // Day and month in either order (12/10/2026, 10.12.2026): a date when one of the two readings is one.
  const dm = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  return (
    !!dm &&
    (ok(Number(dm[3]), Number(dm[1]), Number(dm[2])) || ok(Number(dm[3]), Number(dm[2]), Number(dm[1])))
  );
};
const RECOGNISE: Record<string, (x: unknown) => boolean> = {
  number: isNumber,
  float: isNumber,
  integer: (x) => isNumber(x) && Number.isInteger(Number(numberText(x))),
  count: (x) => isNumber(x) && Number.isInteger(Number(numberText(x))) && Number(numberText(x)) >= 0,
  times: (x) => isNumber(x) && Number.isInteger(Number(numberText(x))) && Number(numberText(x)) >= 0,
  text: (x) => typeof x === 'string',
  date: isDate,
  duration: (x) =>
    typeof x === 'number' || (typeof x === 'string' && x.trim() !== '' && !Number.isNaN(durationOf(x))),
  regex: (x) => {
    if (x instanceof RegExp) return true;
    if (typeof x !== 'string') return false;
    try {
      new RegExp(x);
      return true;
    } catch {
      return false;
    }
  },
};
/**
 * Does a value hold a value of a type, the way a comparison word asks?
 * equals: the whole of it is one; contains: some part of it is; starting with and ending with: its
 * first or last part is. A part is a word of the text, or two words together (5 seconds), with the
 * punctuation and signs around it left off ("$1,234.50," holds the number 1,234.50).
 */
export function holdsKind(word: string, have: unknown, vtype: string): boolean {
  if (typeof have !== 'string') return isOfValueType(have, vtype);
  // A value type with a pattern finds itself in the text (an address spans several words).
  if (!RECOGNISE[vtype] && valueTypeDef(vtype)) {
    const t = have.trim();
    if (word === 'equals' || word === 'is') return isWholeValue(t, vtype);
    const found = valuesIn(t, vtype);
    if (word === 'contains' || word === 'with') return found.length > 0;
    if (word === 'starts with') return found.some((v) => t.startsWith(v));
    if (word === 'ends with') return found.some((v) => t.endsWith(v));
  }
  const text = have.trim();
  if (word === 'equals' || word === 'is') return isOfValueType(text, vtype);
  const toks = text.split(/\s+/).filter(Boolean);
  const bare = (t: string) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const parts = (k: number): string[] => {
    const one = toks[k];
    const two = k + 1 < toks.length ? `${one} ${toks[k + 1]}` : undefined;
    return [one, bare(one), ...(two ? [two, bare(two)] : [])];
  };
  const ok = (cands: string[]) => cands.some((c) => c !== '' && isOfValueType(c, vtype));
  if (!toks.length) return false;
  switch (word) {
    case 'contains':
    case 'with':
      return toks.some((_, k) => ok(parts(k)));
    case 'starts with':
      return ok(parts(0));
    case 'ends with':
      return ok([
        toks[toks.length - 1],
        bare(toks[toks.length - 1]),
        ...(toks.length > 1 ? [`${toks[toks.length - 2]} ${toks[toks.length - 1]}`] : []),
      ]);
    default:
      throw new PbError('E_INPUT', `"${word}" does not take a kind of value (a ${vtype})`, {
        possibleCause:
          'this may be because a kind of value goes after equals, contains, starting with or ending with',
      });
  }
}

export function isOfValueType(x: unknown, vtype: string): boolean {
  // A value type with a pattern (valuetypes.ts): the whole value matches it and passes its check.
  if (!RECOGNISE[vtype] && valueTypeDef(vtype))
    return (typeof x === 'string' || typeof x === 'number') && isWholeValue(String(x), vtype);
  const rule = RECOGNISE[vtype];
  if (!rule)
    throw new PbError(
      'E_INPUT',
      `"is a ${vtype}" cannot be asked: the value type ${vtype} has no rule to recognise it`,
      {
        possibleCause: `this may be because ${vtype} reads or converts a value rather than naming a kind of value; the kinds that can be asked are ${Object.keys(RECOGNISE).join(', ')}`,
      },
    );
  return rule(x);
}

const hasKind = (o: Value | ValueList): boolean =>
  o.kind === 'value' ? o.quote === 'kind' : o.items.some((x) => x.kind === 'value' && x.quote === 'kind');

/**
 * A duration in milliseconds, its plain form: a number is taken as it is; text is a number and a
 * unit ("90 minutes", "1.5 h"), read by the duration's definition. Anything else is not a duration
 * (NaN, so no comparison holds).
 */
export function durationOf(x: unknown): number {
  const p = readAs(x, 'duration');
  return typeof p === 'number' ? p : Number.NaN;
}

/**
 * Read a value as a value type (it reads its left side): by the type's definition (valuetypes.ts),
 * which reads it to its plain form and writes it in the type's own form; a variant goes through its
 * parent. What is not a value type (an element's text, content, value, label or name; a pattern; a
 * number of times) is read here.
 */
export function convert(x: unknown, vtype: string): unknown {
  switch (vtype) {
    case 'text':
    case 'content':
    case 'value':
    case 'label':
    case 'name':
      return x === undefined || x === null ? '' : String(x);
    case 'regex':
      return x instanceof RegExp ? x : new RegExp(String(x));
    case 'times': {
      const n = Array.isArray(x) ? x.length : Number(x);
      if (!Number.isInteger(n) || n < 0)
        throw new PbError('E_INPUT', `"${String(x)}" is not a number of times`, {
          possibleCause:
            'this may be because repeat takes only a number (turn a set into a number with count)',
        });
      return n;
    }
  }
  const by = convertTo(x, vtype);
  return by ? by.value : x;
}

/** A claim whose written values with no value type of their own are read as `vtype`. */
function typedAs(c: Claim, vtype: string): Claim {
  const value = (o: Operand): Operand =>
    o.kind === 'value' && !o.vtype && o.quote !== 'kind' && o.quote !== 'regex'
      ? { ...o, vtype }
      : o.kind === 'list'
        ? { ...o, items: o.items.map(value) }
        : o;
  if (c.kind === 'couple') return { ...c, object: value(c.object) };
  if (c.kind === 'all' || c.kind === 'any') return { ...c, items: c.items.map((x) => typedAs(x, vtype)) };
  return c;
}

/** How the finder matches an identifier: `is` and `equals` are its exact match (no mode). */
function identifierHow(word: string | undefined): string | undefined {
  return word === undefined || word === 'is' || word === 'equals' ? undefined : word;
}

/**
 * What each comparison word does with two texts, by the word's key in the grammar: the shipped
 * meaning, which a type, a variant or a profile overrides with defineDefinition('coupling', key, …).
 */
/** What each order word does with two numbers, by its key in the grammar. */
export const ORDER_WORDS: Readonly<Record<string, (have: number, want: number) => boolean>> = {
  'greater than': (h, w) => h > w,
  'less than': (h, w) => h < w,
  'at least': (h, w) => h >= w,
  'at most': (h, w) => h <= w,
};

/**
 * Does an order or length word hold? The order words need values that come in an order: numbers
 * (as numbers), or text when `alphabetical` (by its letters, case not counted). The length words
 * need values with a length: text (its characters) or a list (its items), against a number or the
 * other value's length. A value without what the word needs fails the comparison, saying so, rather
 * than reading as false.
 */
export function orderHolds(word: string, have: unknown, want: unknown, alphabetical = false): boolean {
  const shown = (x: unknown) => JSON.stringify(x ?? '');
  if (word === 'longer than' || word === 'shorter than') {
    const len = (x: unknown) =>
      Array.isArray(x) ? x.length : typeof x === 'string' ? [...x].length : undefined;
    const h = len(have);
    if (h === undefined)
      throw notComparable(`"${word}" compares values with a length (text, a list): ${shown(have)} has none`);
    const w =
      typeof want === 'number' ? want : /^\s*\d+\s*$/.test(String(want ?? '')) ? Number(want) : len(want);
    if (w === undefined)
      throw notComparable(
        `"${word}" compares with a number or a value with a length: ${shown(want)} is neither`,
      );
    return word === 'longer than' ? h > w : h < w;
  }
  let d: number;
  if (alphabetical)
    d = String(have ?? '').localeCompare(String(want ?? ''), undefined, { sensitivity: 'accent' });
  else {
    const num = (x: unknown) =>
      typeof x === 'number' ? x : String(x ?? '').trim() ? Number(String(x).trim()) : NaN;
    const h = num(have);
    const w = num(want);
    const off = !Number.isFinite(h) ? have : !Number.isFinite(w) ? want : undefined;
    if (!Number.isFinite(h) || !Number.isFinite(w)) {
      // Not two numbers: two values of one ordered value type ($40 and $30, two dates), by its definition.
      for (const name of valueTypeNames())
        if (
          !valueTypeDef(name)?.of &&
          valueTypeTags(name).includes('orderable') &&
          hasReading(name) &&
          readAs(have, name) !== undefined &&
          readAs(want, name) !== undefined
        )
          return compareTyped(word, have, want, name) === true;
      throw unreadable(
        off,
        'number',
        `"${word}" compares values that come in an order (numbers, money, dates, times, amounts in units): ${shown(off)} has none`,
        `this may be because it is text; alphabetically orders text by its letters (is alphabetically ${word} …)`,
      );
    }
    d = h - w;
  }
  if (word === 'greater than') return d > 0;
  if (word === 'less than') return d < 0;
  if (word === 'at least') return d >= 0;
  return d <= 0;
}

/** A value comparison (equaling, containing, starting with, ending with, matching, greater than, less than). */
export function compareValues(word: string, have: unknown, want: unknown, o: CompareOptions = {}): boolean {
  // A coupling word defined by a type, variant or profile, or for what it holds, comes first.
  const own = definitionOf('coupling', word, { ...o.at, holds: holdsOf(want) });
  if (own) return own.def(have, want);
  // A value type with a plain form compares by its definition: precision, tolerance, margin, about.
  // A margin or `about` with no type compares numbers.
  const typed =
    o.vtype && hasReading(o.vtype) ? o.vtype : o.margin !== undefined || o.about ? 'number' : undefined;
  if (typed) {
    const r = compareTyped(word === 'is' ? 'equals' : word, have, want, typed, {
      ...(o.margin !== undefined ? { margin: o.margin } : {}),
      ...(o.about ? { about: true } : {}),
    });
    if (r !== undefined) return r;
  }
  // is with a value: a word of its own that a project can define apart from
  // equals; with no definition of its own it means what equals means.
  if (word === 'is') return compareValues('equals', have, want, o);
  if (ORDER_WORDS[word] || word === 'longer than' || word === 'shorter than')
    return orderHolds(word, have, want, adverbDef(o.modifier, o.at).sees?.order === 'letters');
  // The comparison modifier: the one the comparison names, else the default (`numerically`:
  // whitespace-normalised and case-sensitive). One that compares raw text skips the clean-up of spacing.
  const m = adverbDef(o.modifier, o.at);
  const clean = m.sees?.spacing === 'raw' ? (s: string) => s : norm;
  const h = clean(String(have ?? ''));
  if (want instanceof RegExp || word === 'match') {
    const re = want instanceof RegExp ? want : new RegExp(String(want));
    const src = re.source;
    const anchored =
      word === 'equals'
        ? `^(?:${src})$`
        : word === 'starts with'
          ? `^(?:${src})`
          : word === 'ends with'
            ? `(?:${src})$`
            : src;
    return new RegExp(anchored, re.flags).test(h);
  }
  if (typeof have === 'number' && word === 'equals') return have === Number(want);
  const by = TEXT_WORDS[word];
  if (!by) throw new PbError('E_INPUT', `"${word}" does not compare values`);
  if (m.sees) return by(seeText(have, o.modifier, false, o.at), seeText(want, o.modifier, false, o.at));
  return m(h, clean(String(want ?? '')), word, by);
}

/** The words that compare two written or stored values in a step, the plan's `op` (`with` is a filter on things). */
export function comparesValues(word: string): boolean {
  return (
    word === 'is' || (word !== 'with' && !!TEXT_WORDS[word]) || !!ORDER_WORDS[word] || LENGTH_WORDS.has(word)
  );
}

const LENGTH_WORDS = new Set(['longer than', 'shorter than']);

const isNumberish = (v: unknown) =>
  typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)));

/**
 * Two values compared in a step (the plan's comparing word and adverb): numbers compare as numbers
 * first (12.50 equals 12.5) unless the adverb takes the text as written, with a margin when one is
 * given; the order and length words go by their one rule; every other word compares text as the
 * adverb sees it, line breaks following the right side.
 */
export function compareStated(
  word: string,
  left: unknown,
  right: unknown,
  o: { adverb?: string; numeric?: boolean; margin?: number } = {},
): boolean {
  const w = word === 'is' ? 'equals' : word;
  const m = adverbDef(o.adverb);
  if (ORDER_WORDS[w] || LENGTH_WORDS.has(w)) return orderHolds(w, left, right, m.sees?.order === 'letters');
  if (
    w === 'equals' &&
    (o.numeric || (m.sees?.spacing !== 'raw' && isNumberish(left) && isNumberish(right)))
  ) {
    const [ln, rn] = [Number(left), Number(right)];
    return o.margin !== undefined ? Math.abs(ln - rn) <= Math.abs(o.margin) : ln === rn;
  }
  const lines = typeof right === 'string' && hasLineBreak(right);
  const by = TEXT_WORDS[w];
  if (!by) throw new PbError('E_INPUT', `"${word}" does not compare values`);
  const [L, R] = [seeText(left, o.adverb, lines), seeText(right, o.adverb, lines)];
  return m.sees ? by(L, R) : m(L, R, w, by);
}

// ---------- positions ----------

/** The members a position takes, in order (a range written backwards comes back reversed). */
export function pickPosition<T>(set: T[], p: Position, warn?: (m: string) => void): T[] {
  const at = (x: { n: number; fromEnd?: boolean }) => (x.fromEnd ? set.length - x.n : x.n - 1);
  const a = at(p);
  if (!p.to) return a >= 0 && a < set.length ? [set[a]] : [];
  const b = at(p.to);
  const lo = Math.max(0, Math.min(a, b));
  const hi = Math.min(set.length - 1, Math.max(a, b));
  const out = lo <= hi ? set.slice(lo, hi + 1) : [];
  if (a > b) {
    if (!!p.fromEnd !== !!p.to.fromEnd)
      warn?.(
        `the range came out reversed with ${set.length} members (one end counts from the start, the other from the end)`,
      );
    return out.reverse();
  }
  return out;
}

/** Every Nth member: from the start, or from the end in reverse order. */
export function everyNth<T>(set: T[], p: Position): T[] {
  const out: T[] = [];
  if (p.n < 1) return out;
  if (p.fromEnd) for (let k = set.length - p.n; k >= 0; k -= p.n) out.push(set[k]);
  else for (let k = p.n - 1; k < set.length; k += p.n) out.push(set[k]);
  return out;
}

// ---------- the evaluator ----------

export class Evaluator<N> {
  readonly a: Adapter<N>;
  readonly opts: EvalOptions;
  constructor(a: Adapter<N>, opts: EvalOptions = {}) {
    this.a = a;
    this.opts = opts;
  }

  warn(m: string): void {
    this.opts.warn?.(m);
  }

  /** A quantifier's own definition when a project or profile overrides the shipped one. */
  quantifier(
    word: string,
    type?: string,
  ): { check?(p: number, n: number): boolean; act?<T>(items: T[]): T[] } | undefined {
    const d = definitionOf('quantifier', word, {
      ...(type ? { type } : {}),
      ...(this.opts.profiles ? { profiles: this.opts.profiles } : {}),
    });
    return d && !d.shipped ? d.def : undefined;
  }

  /** The members of an operand. */
  async set(o: Operand | Fixed<N>, scope?: N): Promise<Item<N>[]> {
    switch (o.kind) {
      case 'fixed':
        return o.nodes.map((node) => ({ node }));
      case 'value':
        return [{ value: plainValue(o, this.a) }];
      case 'list': {
        const out: Item<N>[] = [];
        for (const x of o.items) out.push(...(await this.set(x, scope)));
        return out;
      }
      case 'words':
        throw new PbError('E_INPUT', `"${o.text}" is not read yet: the line is read again first`);
      case 'it': {
        const r = await this.a.it?.(o.word);
        if (r === undefined) throw new PbError('E_INPUT', `"${o.word}" has nothing to refer to`);
        return Array.isArray(r) ? r.map((node) => ({ node: node as N })) : [{ value: r }];
      }
      case 'of': {
        const inside = await this.set(o.inside, scope);
        if (o.vtype === 'count') return [{ value: inside.length }];
        if (o.vtype === 'matches') {
          const out: Item<N>[] = [];
          // A value type in the pattern's place (`the phone matches in the Address`): its pattern
          // finds the candidates, its check keeps them.
          if (o.extra!.quote === 'kind') {
            for (const it of inside) {
              const t = 'node' in it ? await this.a.text(it.node) : String(it.value ?? '');
              const found = valuesIn(t, o.extra!.text);
              for (const v of o.first ? found.slice(0, 1) : found) out.push({ value: v });
            }
            return out;
          }
          const pv = plainValue(o.extra!, this.a);
          const re = new RegExp(pv instanceof RegExp ? pv.source : String(pv), 'g');
          for (const it of inside) {
            const t = 'node' in it ? await this.a.text(it.node) : String(it.value ?? '');
            for (const m of t.matchAll(re)) {
              out.push({ value: m[0] });
              if (o.first) break;
            }
          }
          return out;
        }
        return Promise.all(inside.map(async (it) => ({ value: await this.read(it, o.vtype) })));
      }
      case 'thing': {
        const nodes = await this.nodes(o, scope);
        if (o.vtype === 'count') return [{ value: nodes.length }];
        if (o.vtype)
          return Promise.all(
            nodes.map(async (node) => ({ value: await this.read({ node }, o.vtype, o.type) })),
          );
        return nodes.map((node) => ({ node }));
      }
    }
  }

  async read(it: Item<N>, vtype?: string, type?: string): Promise<unknown> {
    if (!('node' in it)) return vtype ? convert(it.value, vtype) : it.value;
    const raw = this.a.read ? await this.a.read(it.node, vtype, type) : await this.a.text(it.node);
    return vtype &&
      !['content', 'value', 'label', 'name', 'attribute'].includes(vtype) &&
      !vtype.startsWith('attribute:')
      ? convert(raw, vtype)
      : raw;
  }

  /** The elements a thing finds (without its quantifier: that is how they tally). */
  async nodes(th: Thing, scope?: N): Promise<N[]> {
    // An ordinal or a pick inside a quantifier works per member.
    if (th.position || th.pick !== undefined || th.nth) {
      const k = th.filters.findIndex(
        (f) =>
          f.kind === 'couple' &&
          f.object.kind === 'thing' &&
          (f.object.quant === 'every' || f.object.quant === 'any') &&
          f.word !== 'with' &&
          f.word !== 'contains',
      );
      if (k >= 0) {
        const f = th.filters[k] as Extract<Filter, { kind: 'couple' }>;
        const obj = f.object as Thing;
        const members = await this.nodes({ ...obj, quant: undefined, test: undefined }, scope);
        if (obj.quant === 'every' && !members.length) this.emptyEvery(obj);
        const out: N[] = [];
        for (const m of members) {
          const filters = th.filters.map((x, j) =>
            j === k ? ({ ...f, object: { kind: 'fixed', nodes: [m] } as unknown as Operand } as Filter) : x,
          );
          const got = await this.nodes({ ...th, filters }, scope);
          if (!got.length && obj.quant === 'every')
            this.warn(`one ${obj.type ?? 'member'} has no ${th.type ?? 'match'} at that position`);
          for (const g of got) {
            let seen = false;
            for (const x of out) if (await this.a.same(x, g)) seen = true;
            if (!seen) out.push(g);
          }
        }
        return out;
      }
    }
    let set: N[];
    let filters = th.filters;
    // Data elements are found inside the value an `in` or `of` names (`the Data Row in
    // {{orders}}`), or inside the data elements it names (`the Data Cell of the 2nd Data Row in …`).
    const dataRoot = isDataType(th.type)
      ? filters.findIndex((f) => f.kind === 'couple' && (f.word === 'in' || f.word === 'of') && !f.not)
      : -1;
    if (dataRoot >= 0) {
      const f = filters[dataRoot] as Extract<Filter, { kind: 'couple' }>;
      filters = filters.filter((_, j) => j !== dataRoot);
      const roots: unknown[] =
        f.object.kind === 'value'
          ? [new DataNode('Data Table', plainValue(f.object, this.a), 0)]
          : f.object.kind === 'thing'
            ? await this.nodes(f.object, scope)
            : [];
      set = [];
      for (const r of roots)
        set.push(...(await this.a.find(th.type, { ...(th.name ? { name: th.name } : {}), within: r as N })));
    } else {
      // with the identifier "Name" on a thing with no name in front is that name: one search, the
      // same one `the "Name" Textbox` makes. So is `where the identifier contains "Case"` and a
      // pattern in front: the finder's own name match in that mode.
      let name = th.name;
      let how: string | undefined;
      if (!name) {
        const k = filters.findIndex(
          (f) => f.kind === 'part' && f.part === 'identifier' && !f.not && f.object.kind === 'value',
        );
        if (k >= 0) {
          const f = filters[k] as Extract<Filter, { kind: 'part' }>;
          name = f.object as Value;
          how = identifierHow(f.word);
          filters = filters.filter((_, j) => j !== k);
        }
      }
      set = await this.a.find(th.type, {
        ...(name ? { name } : {}),
        ...(how ? { how } : {}),
        ...(th.query ? { query: th.query } : {}),
        ...(scope !== undefined ? { within: scope } : {}),
      });
    }
    for (const s of th.states)
      set = await this.keep(set, async (n) => (await this.a.state(n, s.state)) !== !!s.not);
    if (th.pick !== undefined) set = set.length >= th.pick ? [set[th.pick - 1]] : [];
    // A type word applies before the filters (the Cell number greater than 5, the Cell duration less
    // than 2 hours, the Textbox label matching /Name|Email/): a filter that compares a value is asked
    // of the thing read as that type, or of the part named.
    const typed = th.vtype && th.vtype !== 'count' ? th.vtype : undefined;
    for (const f of filters)
      set = await this.keep(set, async (n) =>
        typed && f.kind === 'couple' && (f.object.kind === 'value' || f.object.kind === 'list')
          ? this.claim({ value: await this.read({ node: n }, typed, th.type) }, f, scope, th.type)
          : this.filter(n, f, scope, th.type),
      );
    if (th.nth) set = everyNth(set, th.nth);
    else if (th.position) set = pickPosition(set, th.position, (m) => this.warn(m));
    return set;
  }

  /** Whether a member holds: yes, no, or why it could not be compared (blank, or unreadable). */
  async tryHolds(n: N, test: (n: N) => Promise<boolean>): Promise<boolean | PbError> {
    try {
      return await test(n);
    } catch (e) {
      if (!isNotComparable(e)) throw e;
      return e as PbError;
    }
  }

  /**
   * The members a test keeps. A member whose comparison cannot be made is left out: a blank one
   * (N/A, null, empty) quietly, any other with a warning in the run log. When no member at all
   * could be compared, the step fails saying so: a search never finds nothing by misreading.
   */
  async keep(set: N[], test: (n: N) => Promise<boolean>): Promise<N[]> {
    const out: N[] = [];
    const off: PbError[] = [];
    for (const n of set) {
      const r = await this.tryHolds(n, test);
      if (r === true) out.push(n);
      else if (r !== false) {
        off.push(r);
        if (!isBlankValue(r)) this.warn(`left out: ${r.message}`);
      }
    }
    if (set.length && off.length === set.length) {
      const why = off.find((e) => !isBlankValue(e)) ?? off[0];
      throw new PbError('E_INPUT', `none of the ${set.length} could be compared: ${why.message}`, {
        ...(why.possibleCause ? { possibleCause: why.possibleCause } : {}),
      });
    }
    return out;
  }

  /**
   * How many of a list's items must hold (quantity.ts): the joiner `and` is every one, `or` is at
   * least one, and a how-many word in front (none of, 2 of, at least 2 of) says it outright.
   */
  listHolds(list: Operand | Fixed<N>, results: boolean[]): boolean {
    const l = list.kind === 'list' ? list : undefined;
    const row = quantityOf(l?.how?.word ?? (l?.by === 'and' ? 'every' : 'some'));
    const passed = results.filter(Boolean).length;
    return row ? row.holds(passed, results.length, l?.how?.n ?? 0) : passed > 0;
  }

  /**
   * Is the owner itself of a type? An element is of an element
   * type (nothing is searched for); a value is of a value type.
   */
  async ofType(it: Item<N>, type: string): Promise<boolean> {
    // An element is not a number: what it holds is asked with a comparison word (the Cell contains
    // a number, the Cell equals a number) or of its value (the Cell content is a number).
    // A value type is written in lowercase, an element type with a capital (a rule of the grammar).
    if (/^[a-z]/.test(type)) return 'value' in it && isOfValueType(it.value, type);
    return 'node' in it && !!(await this.a.isType?.(it.node, type));
  }

  /** One answer per item of an object that names a kind of value (a number); other items compare as usual. */
  kindResults(word: string, have: unknown, object: Value | ValueList, how: CompareOptions): boolean[] {
    const items = object.kind === 'value' ? [object] : object.items;
    return items.map((x) =>
      x.kind === 'value' && x.quote === 'kind'
        ? holdsKind(word, have, x.text)
        : x.kind === 'value' && compareValues(word, have, plainValue(x, this.a, word), how),
    );
  }

  /** What a comparing word is held against: the values its object gives, a written one never nothing. */
  async wants(word: string, object: Operand | Fixed<N>, scope?: N): Promise<unknown[]> {
    if (object.kind === 'value') return [plainValue(object, this.a, word)];
    if (object.kind === 'list') {
      const out: unknown[] = [];
      for (const x of object.items) out.push(...(await this.wants(word, x, scope)));
      return out;
    }
    return (await this.set(object, scope)).map((x) => ('value' in x ? x.value : undefined));
  }

  /** The number a count names: written, or a template filled in now. */
  countNumber(n: unknown): number {
    if (n === undefined) return 0;
    return typeof n === 'number' ? n : Number(plainValue(n as Value, this.a));
  }

  emptyEvery(th: Thing): void {
    const how = this.opts.emptyEvery ?? 'fail';
    const msg = `every ${th.type ?? 'element'}: none was found, and every needs at least one`;
    if (how === 'fail')
      throw new PbError('E_NOT_FOUND', msg, {
        possibleCause: `this may be because nothing matched yet; "any ${th.type ?? 'element'}" is the form that allows none (the empty-set setting can lower this)`,
      });
    if (how === 'warn') this.warn(msg);
  }

  /**
   * A part of the thing against a value. The identifier is what the
   * type is found by: the adapter is asked which elements answer to the words, the way the text in
   * front of a type asks, so a type's own definition of its identifier (a list, an algorithm) is
   * the one place that decides. Any other part (the label, the text, the value, the content) is
   * read and compared; with no comparison word it equals.
   */
  async partHolds(
    it: Item<N>,
    f: { part: string; attr?: string; word?: string; object: Value | ValueList },
    scope?: N,
    type?: string,
  ): Promise<boolean> {
    if (!('node' in it))
      throw new PbError('E_INPUT', `"the ${f.part}" is a part of an element, not of a value`);
    const n = it.node;
    const values =
      f.object.kind === 'value' ? [f.object] : f.object.items.filter((x): x is Value => x.kind === 'value');
    const res: boolean[] = [];
    if (f.part === 'identifier') {
      for (const name of values) {
        let hit = false;
        const how = identifierHow(f.word);
        const found = await this.a.find(type, {
          name,
          ...(how ? { how } : {}),
          ...(scope !== undefined ? { within: scope } : {}),
        });
        for (const m of found) if (await this.a.same(m, n)) hit = true;
        res.push(hit);
      }
      return this.listHolds(f.object, res);
    }
    const have = await this.read({ node: n }, f.attr !== undefined ? `attribute:${f.attr}` : f.part, type);
    const how = this.compareOpts(f.object, type);
    const word = f.word ?? 'equals';
    for (const w of await this.wants(word, f.object, scope)) res.push(compareValues(word, have, w, how));
    return this.listHolds(f.object, res);
  }

  /** has a value: unset, null and empty text are no value; 0, false and spaces are values. */
  async valued(it: Item<N>): Promise<boolean> {
    if ('node' in it) return this.a.hasValue ? this.a.hasValue(it.node) : (await this.a.text(it.node)) !== '';
    return !(it.value === undefined || it.value === null || it.value === '');
  }

  /** Does one candidate pass one filter? */
  async filter(n: N, f: Filter, scope?: N, type?: string): Promise<boolean> {
    if (f.kind === 'any') {
      let hit = false;
      // One way that cannot be compared does not hold; another may.
      for (const x of f.items)
        if ((await this.tryHolds(n, (m) => this.filter(m, x, scope, type))) === true) hit = true;
      return hit !== !!f.not;
    }
    if (f.kind === 'state') return (await this.a.state(n, f.state)) !== !!f.not;
    if (f.kind === 'type') return (await this.ofType({ node: n }, f.type)) !== !!f.not;
    if (f.kind === 'valued') return (await this.valued({ node: n })) !== !!f.not;
    if (f.kind === 'part') return (await this.partHolds({ node: n }, f, scope, type)) !== !!f.not;
    return (await this.couple(n, f.word, f.object, f.and, scope, type)) !== !!f.not;
  }

  /** How a comparison against this object is made: its modifier, the type and the profiles. */
  compareOpts(object: Operand | Fixed<N>, type?: string): CompareOptions {
    const mod =
      object.kind === 'value'
        ? object.modifier
        : object.kind === 'list'
          ? object.items.map((x) => (x.kind === 'value' ? x.modifier : undefined)).find(Boolean)
          : undefined;
    const first =
      object.kind === 'value'
        ? object
        : object.kind === 'list'
          ? (object.items.find((x) => x.kind === 'value') as Value | undefined)
          : undefined;
    return {
      ...(mod || this.opts.modifier ? { modifier: mod ?? this.opts.modifier } : {}),
      at: { ...(type ? { type } : {}), ...(this.opts.profiles ? { profiles: this.opts.profiles } : {}) },
      ...(first?.vtype ? { vtype: first.vtype } : {}),
      ...(first?.margin !== undefined ? { margin: first.margin } : {}),
      ...(first?.about ? { about: true } : {}),
    };
  }

  async couple(
    n: N,
    word: string,
    object: Operand | Fixed<N>,
    and: Operand | undefined,
    scope?: N,
    type?: string,
  ): Promise<boolean> {
    if (object.kind === 'list' && object.items.some((x) => x.kind !== 'value')) {
      const parts = await Promise.all(
        object.items.map((x) => this.couple(n, word, x, undefined, scope, type)),
      );
      return this.listHolds(object, parts);
    }
    if ((object.kind === 'value' || object.kind === 'list') && hasKind(object)) {
      const how = this.compareOpts(object, type);
      return this.listHolds(
        object,
        this.kindResults(word === 'with' ? 'contains' : word, await this.a.text(n), object, how),
      );
    }
    if (object.kind === 'value' || object.kind === 'list' || object.kind === 'of') {
      const by = word === 'with' ? 'contains' : word;
      const wants = await this.wants(by, object, scope);
      const have = await this.a.text(n);
      const how = this.compareOpts(object, type);
      const res = wants.map((w) => compareValues(by, have, w, how));
      return this.listHolds(object, res);
    }
    if (word === 'with' || word === 'contains') {
      // Looking inside the candidate: the quantifier or a count says how many must pass.
      if (object.kind === 'fixed') {
        for (const m of object.nodes) if (await this.a.relate(m, 'in', n)) return true;
        return false;
      }
      if (object.kind !== 'thing') return false;
      const inner = await this.nodes({ ...object, quant: undefined, test: undefined, count: undefined }, n);
      const passes = async (m: N) => (object.test ? this.claim({ node: m }, object.test) : true);
      // The how-many word says how many must pass (quantity.ts); with none, one is enough. A member
      // with no test of its own passes, so `with 3 Cells` is "has exactly 3".
      const how = quantityIn(object);
      if (!how) {
        for (const m of inner) if (await passes(m)) return true;
        return false;
      }
      let passed = 0;
      for (const m of inner) if (await passes(m)) passed++;
      // every on nothing: a Row with no Cells drops out, as the table's row says.
      return how.row.holds(passed, inner.length, this.countNumber(how.n));
    }
    // A relation to things found on their own (in, of, near, before, after, between...).
    const others =
      object.kind === 'fixed'
        ? object.nodes
        : object.kind === 'thing'
          ? await this.nodes({ ...object, quant: undefined, test: undefined }, scope)
          : (await this.set(object, scope)).flatMap((x) => ('node' in x ? [x.node] : []));
    // The types on both sides, so the whole can define what `of` means.
    const types = {
      ...(type ? { self: type } : {}),
      ...(object.kind === 'thing' && object.type ? { other: object.type } : {}),
    };
    const rel = async (o: N) =>
      word === 'between'
        ? false
        : (word === 'in' && (await this.a.same(n, o))) || (await this.a.relate(n, word, o, types));
    if (word === 'between') {
      const ends = object.kind === 'thing' ? await this.nodes(object, scope) : others;
      const after = and ? (and.kind === 'thing' ? await this.nodes(and, scope) : []) : [];
      for (const x of ends)
        if (await this.a.relate(n, 'after', x))
          for (const y of after) if (await this.a.relate(n, 'before', y)) return true;
      return false;
    }
    const how = object.kind === 'thing' ? quantityIn(object) : undefined;
    if (!how) {
      for (const o of others) if (await rel(o)) return true;
      return false;
    }
    let related = 0;
    for (const o of others) if (await rel(o)) related++;
    return how.row.holds(related, others.length, this.countNumber(how.n));
  }

  /** Does one member pass a claim? */
  async claim(it: Item<N>, c: Claim, scope?: N, type?: string): Promise<boolean> {
    let r: boolean;
    switch (c.kind) {
      case 'all':
      case 'any': {
        const each: boolean[] = [];
        for (const x of c.items) each.push(await this.claim(it, x, scope, type));
        r = c.kind === 'all' ? each.every(Boolean) : each.some(Boolean);
        break;
      }
      case 'exists':
        r = true;
        break;
      case 'state':
        if ('node' in it) r = await this.a.state(it.node, c.state);
        else r = valueState(it.value, c.state, this.a.truth);
        break;
      case 'type':
        r = await this.ofType(it, c.type);
        break;
      case 'valued':
        r = await this.valued(it);
        break;
      case 'part':
        r = await this.partHolds(it, c, scope, type);
        break;
      case 'same': {
        // is the …: the first element the description finds (a plain singular takes the first match).
        const first = (await this.set(c.object, scope)).find((x) => 'node' in x);
        r = 'node' in it && !!first && 'node' in first && (await this.a.same(it.node, first.node));
        break;
      }
      case 'couple':
        if ('node' in it) r = await this.couple(it.node, c.is ? 'is' : c.word, c.object, c.and, scope, type);
        else if ((c.object.kind === 'value' || c.object.kind === 'list') && hasKind(c.object)) {
          r = this.listHolds(
            c.object,
            this.kindResults(c.is ? 'is' : c.word, it.value, c.object, this.compareOpts(c.object, type)),
          );
        } else {
          const by = c.is ? 'is' : c.word;
          const how = this.compareOpts(c.object, type);
          const wants = await this.wants(by, c.object, scope);
          r = this.listHolds(
            c.object,
            wants.map((w) => compareValues(by, it.value, w, how)),
          );
        }
        break;
    }
    return r !== !!c.not;
  }

  /**
   * A check: every passes when all members pass (empty: the setting, fail by
   * default), any when at least one does (false on empty), no when none does (true on empty). With
   * no quantifier, `the X` passes when one member passes; a plural or a count when all do.
   */
  async check(subject: Operand, given: Claim, scope?: N): Promise<CheckResult<N>> {
    // A subject read as a value type compares as that type: a value written on the other side with
    // no type of its own is read the same way (`the "Total" Text money is about 10`).
    const sv = subject.kind === 'thing' || subject.kind === 'value' ? subject.vtype : undefined;
    const claim = sv && sv !== 'count' && hasReading(sv) ? typedAs(given, sv) : given;
    // The subject's how-many word (quantity.ts): a wrapping word or a count. It is taken off before
    // the members are found, and then says how many of them must pass.
    const how = subject.kind === 'thing' ? quantityIn(subject) : undefined;
    const quant = how?.row.shape === 'wrap' ? (subject as Thing).quant : undefined;
    const inner =
      subject.kind === 'thing' && how ? { ...subject, quant: undefined, count: undefined } : subject;
    // A type word says how the thing is read where a value is compared. A state only elements have
    // (visible, checked), and `is the …`, are asked of the elements themselves:
    // `the Textbox label matching /Name|Email/ is visible`.
    const ofElements =
      inner.kind === 'thing' &&
      !!inner.vtype &&
      inner.vtype !== 'count' &&
      ((claim.kind === 'state' && !ofValues(claim.state)) || claim.kind === 'same');
    const members: Item<N>[] = ofElements
      ? (await this.nodes(inner as Thing, scope)).map((node) => ({ node }))
      : await this.set(inner, scope);
    if (claim.kind === 'exists' && !how) {
      const pass = members.length > 0 !== !!claim.not;
      const held = claim.not ? [] : members;
      return { pass, members: members.length, passed: held.length, held };
    }
    const held: Item<N>[] = [];
    const type = subject.kind === 'thing' ? subject.type : undefined;
    for (const m of members) if (await this.claim(m, claim, scope, type)) held.push(m);
    const passed = held.length;
    const n = members.length;
    let pass: boolean;
    let empty: CheckResult<N>['empty'];
    // A quantifier a project or profile defines its own way: its tally decides.
    const own = quant ? this.quantifier(quant, type) : undefined;
    if (own?.check) pass = own.check(passed, n);
    else if (how?.row.word === 'every' && !n) {
      // every on nothing: the one setting (fail by default), for checks, actions and loops alike.
      const onNone = this.opts.emptyEvery ?? 'fail';
      empty = onNone;
      pass = onNone !== 'fail';
      if (onNone === 'warn') this.warn(`every ${(subject as Thing).type ?? 'element'}: none was found`);
    } else if (how && (subject as Thing).count?.within !== undefined && how.row.shape === 'count') {
      // A count with a margin (`exactly 3 Rows within 1`): the number may be off by that much.
      const want = this.countNumber(how.n);
      const by = (subject as Thing).count!.within!;
      pass = [...Array(2 * by + 1).keys()].some((k) => how.row.holds(passed, n, want - by + k));
    } else if (how) pass = how.row.holds(passed, n, this.countNumber(how.n));
    else if (isPlural(subject)) pass = n > 0 && passed === n;
    else pass = passed > 0;
    return { pass, members: n, passed, held, ...(empty ? { empty } : {}) };
  }

  /**
   * What an action acts on: every and any act on each member; on an empty set every
   * fails (the setting), any does nothing; no acts on nothing (the "no action" label).
   */
  async targets(o: Operand, scope?: N): Promise<{ items: Item<N>[]; noAction?: 'no' | 'empty' }> {
    const quant = o.kind === 'thing' ? o.quant : undefined;
    const own = quant ? this.quantifier(quant, o.kind === 'thing' ? o.type : undefined) : undefined;
    if (own?.act) {
      const inner = o.kind === 'thing' ? { ...o, quant: undefined } : o;
      const items = own.act(await this.set(inner, scope));
      return items.length ? { items } : { items, noAction: quant === 'no' ? 'no' : 'empty' };
    }
    // The how-many word says what an action takes (quantity.ts): how many there must be at least,
    // how many are taken at most, in page order. A loop takes the same (for 3 Buttons).
    const how = o.kind === 'thing' ? quantityIn(o) : undefined;
    if (!how) return { items: await this.set(o, scope) };
    const th = o as Thing;
    // A word the table does not offer where a word acts (some): "at least one of them" names none.
    if (!how.row.act)
      throw new PbError('E_INPUT', `"${how.row.word}" does not say which to act on`, {
        possibleCause: `this may be because ${how.row.word} is a word for checks (at least one passes); an action takes "any" (each one that exists) or "every"`,
      });
    const want = this.countNumber(how.n);
    const take = how.row.take(want);
    if (take.none) return { items: [], noAction: 'no' };
    const items = await this.set({ ...th, quant: undefined, count: undefined }, scope);
    if (how.row.word === 'every') {
      if (!items.length) this.emptyEvery(th);
      return { items };
    }
    const said = `${how.row.shape === 'count' ? `${how.row.word === 'exactly' ? '' : `${how.row.word} `}${want} ` : `${how.row.word} `}${th.type ?? 'element'}`;
    if (items.length < take.atLeast)
      throw new PbError('E_NOT_FOUND', `${said}: ${items.length} found, and it needs ${take.atLeast}`, {
        possibleCause:
          'this may be because fewer matched than the step names; "any" takes whatever is there, and "at most" takes up to a number',
      });
    if (take.noMore && take.atMost !== undefined && items.length > take.atMost)
      throw new PbError(
        'E_INPUT',
        `${said}: ${items.length} found, and "the only" says there are exactly ${take.atMost}`,
        {
          possibleCause: 'this may be because more matched than expected; a bare count takes the first ones',
        },
      );
    const taken = take.atMost !== undefined ? items.slice(0, take.atMost) : items;
    return taken.length ? { items: taken } : { items: taken, noAction: 'empty' };
  }
}

interface CheckResult<N> {
  pass: boolean;
  members: number;
  passed: number;
  /** The members the claim held for: what `it` and `them` are after the check. */
  held: Item<N>[];
  /** An `every` on an empty set, and how the setting took it. */
  empty?: 'fail' | 'warn' | 'silent';
}

/** A state a value has too, asked of what is read where a type word reads the thing. */
const ofValues = (state: string): boolean => state === 'empty' || state === 'blank' || asksTruth(state);

/** States of a value: empty (nothing at all), blank (nothing but white space), and what it counts as. */
function valueState(v: unknown, state: string, truth?: (v: unknown) => boolean): boolean {
  if (truth && asksTruth(state)) return countsAs(v, state, truth);
  const s = v === undefined || v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v);
  switch (state) {
    case 'empty':
      return s === '' || (Array.isArray(v) && !v.length);
    case 'blank':
      return s.trim() === '';
    default:
      throw new PbError('E_INPUT', `"${state}" is a state of elements, not of values`, {
        possibleCause:
          'this may be because values take the states empty, blank, true, false, truthy and falsy',
      });
  }
}
