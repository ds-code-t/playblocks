// Runs a Queries tree over any source (AGENTS.md principle 21: the core takes generic inputs; thin
// adapters know the sources). The page adapter lives in the steps module; the tests use a plain tree.
//
// The rules it follows:
// - every query word is a filter; finding nothing is an empty set, never a failure on its own;
// - front states filter first, then `#n` picks, then the filters after the type, then an ordinal,
//   a range or every Nth picks from what is left (counting restarts in the set it is given);
// - an ordinal or a pick inside a quantifier works per member (`the 2nd Cell in every Row`), and what a
//   check says of it is said of each, a member that has none there being one of which it is not so;
// - in a chain, `with` and `containing` look inside each candidate: `every` needs at least one and
//   all passing, `any` at least one passing, `no` none passing, a count the number left after the
//   filters;
// - as a check the two questions come in order: is the set empty, then how do the members tally.
import { PbError, withArticle } from '../registry/index.ts';
import {
  asksPart,
  between,
  compare,
  type CompareOptions,
  comparesValues,
  kindsHeld,
  noListInText,
  ORDER_WORDS,
  wayThat,
} from './compare.ts';
import { type MemberDef, memberRead, readsMember } from './members.ts';
import { standsFor } from './kept.ts';
import { plus } from './adding.ts';
import { findIn, type Place, putIn, type Sought } from './finding.ts';
import {
  asSecretAs,
  convert,
  handedOff,
  inDoubt,
  isBareNumber,
  isOf,
  plainOf,
  readAs,
  readThrough,
  textOf,
} from './reading.ts';
import { isBlankValue, isNoneOfIt, isNotComparable, partOf, valueTypeDef } from './valuetypes.ts';
import type {
  Claim,
  Filter,
  FoundValue,
  Operand,
  PartFilter,
  Position,
  Sum,
  Thing,
  Value,
  ValueList,
} from './tree.ts';
import { howManyHolds, howManyTaken, quantityIn, quantityOf } from './quantity.ts';
import { asksThing, isKindOfValue, looksInside, ofValues, placesThing } from './stands.ts';
import { eachNamed, isCount, isPlural, isPluralAlone, isValue, meansOne, ofIt, rangeOf } from './tree.ts';
import { definitionOf, typesSaying } from './definitions.ts';
import { fillsSlot, noneOfSlot } from './slot.ts';
import { TEXT_WORDS } from './text.ts';
import { asksTruth, countsAs, DataNode, isAnyThing, isDataType } from './data.ts';

/** What a relation is told of its two sides: their types, and whether the other side is several things named together. */
interface Sides {
  self?: string;
  other?: string;
  /** `in the 3rd to last Cells`: a thing is in them, too, by being one of them. */
  several?: boolean;
}

/**
 * Those found by a word that looks into a text, for each of what it is held against (`wants`), and `all` of them in
 * order; undefined for an empty text, which every one says. `innermost`: of several that stand one in another
 * they are the innermost alone, so any other is asked by what it is called.
 */
type Saying<N> = (
  word: string,
  wants: unknown[],
  adverb?: string,
) => Promise<{ all: N[]; each: ((n: N) => boolean)[]; innermost?: boolean } | undefined>;

export interface Adapter<N> {
  /** Every element of a type (any element when undefined), in page order, inside `within` when given. */
  /**
   * `how` is the comparison word the line writes for the name (`whose name contains "Case"`), by which it
   * and its modifier are compared; with none, it is the name in front of a type, or a pattern there that
   * a part of the name fits, and is no comparison. `so` is asked
   * of each before the innermost of those one in another is taken (`nests`). `by` is the thing asked for,
   * whose own words may say where it is looked for; with none, everything there is asked.
   */
  find(
    type: string | undefined,
    opts: {
      name?: Value;
      within?: N;
      how?: string;
      query?: string;
      so?: (n: N) => Promise<boolean>;
      by?: Thing;
      row?: Filter;
    },
  ): Promise<N[]>;
  /**
   * What a thing says of the row it is in, where no element is that row (a page that marks none): the thing is
   * found with it (`row`), and it is asked of nothing. Undefined where the row is one like any other.
   */
  inRow?(th: Thing): Promise<Filter | undefined>;
  /**
   * Whether elements of the type stand one in another and only the innermost is meant (the Text `Total 40`
   * and the Text `40` in it): which one that is hangs on what is said of its words, so that is asked first.
   */
  nests?(type: string | undefined): boolean;
  /**
   * Each way the words of an element of the type are read, where there are several (a Text's); its `text` is
   * one. `now`: none of one that something has to be opened for, since nobody reads it yet.
   */
  words?(n: N, type?: string, now?: boolean): string[];
  /**
   * How the elements of a type are found by their words, as a line that says no more of them does: by all they
   * are called and say. Undefined where that finds none by itself: of a type whose innermost is meant (`nests`),
   * which hangs on all that is said of it, but where the thing is found by them `first` (of those that are so,
   * where that is said). Each is then asked by what it is `called`.
   */
  saying?(
    type: string | undefined,
    opts: {
      within?: N;
      by?: Thing;
      query?: string;
      first?: true | ((n: N) => Promise<boolean>);
      row?: Filter;
    },
  ): Saying<N> | undefined;
  /** Each way an element is called or read, which a filter on its words looks through; `type`: of the one it is found by. */
  called?(n: N, type?: string): string[];
  /**
   * What a thing that is there no more said last, where something kept it (the browser's own dialog, for `the
   * Dialog`): where there is none, a claim of what the thing says is asked of that, and its words are read there.
   */
  saidLast?(th: Thing): string | undefined;
  /** A state of an element (checked, visible, red, empty, blank...), as its `type` says it shows; with none, as one it is of does. */
  state(n: N, state: string, type?: string): Promise<boolean>;
  /**
   * A relation between two elements, defined by the whole (hard rule): in, of, near, before, after,
   * above, below, left of, right of, overlaps. `of` falls back to `in` where a type defines nothing.
   */
  relate(n: N, word: string, other: N, sides?: Sides): Promise<boolean>;
  /**
   * The members of a set that stand so to one of the others at least, asked at once: a table of a
   * thousand rows has too many cells and columns to ask each pair. What is `near` comes the nearest
   * first. Undefined: each is asked (`relate`).
   */
  standing?(set: N[], word: string, others: N[], sides?: Sides): Promise<N[] | undefined>;
  /** The words of an element (its content), which a search in a text looks through. */
  text(n: N): Promise<string>;
  /**
   * What an element holds, as `word` compares it with a value: its text, where the adapter knows of nothing
   * else. Undefined where it holds nothing that can be told, which is no part of any text.
   */
  holds?(n: N, word: string, type?: string): Promise<unknown>;
  /**
   * Each way what a line says of an element's words is asked of it, what it holds first: a person may read more
   * there than that (a unit a style draws). With none, what it holds alone.
   */
  says?(n: N, word: string, type?: string): unknown[];
  /** What an element is read as: a member of it (`memberRead`), its value or its text; for a value type, its value. */
  read?(n: N, as?: string, type?: string): Promise<unknown>;
  /** How a type defines a member: the kind of value it is, and whether it is a list. */
  member?(member: string, type?: string): MemberDef | undefined;
  /** A member of what stands outside the elements (the Page's title, a Browser's cookie); undefined when its type is one. */
  outside?(of: Thing, member: string, name?: string): Promise<{ value: unknown } | undefined>;
  /** Two handles to the same element. */
  same(a: N, b: N): boolean | Promise<boolean>;
  /** Is the element of this type (the `is a Textbox` claim)? */
  isType?(n: N, type: string): Promise<boolean>;
  /**
   * Whether the element has a value: a field has one when
   * something is typed or chosen in it, anything else when it shows text or holds a field that has
   * one. Without this, an element has a value when its text is not empty.
   */
  hasValue?(n: N, type?: string): Promise<boolean>;
  /** A value as the run sees it ({{x}} resolved lazily, when reached; undefined when it finds nothing). */
  value?(v: Value): unknown;
  /** True when a double-quoted text holds a reference, which `value` fills (the lexicon reads none). */
  holdsReference?(text: string): boolean;
  /** Why a reference finds nothing, where that can be told. */
  nothing?(ref: string): string | undefined;
  /** How many are saved under the name a reference is (`{{rows}}'s count`); undefined for any other, and for a list or keys and values. */
  saved?(ref: string): number | undefined;
  /** What counts as true (`is true`, `is falsy`): the data side's one rule, a condition's too. */
  truth?(v: unknown): boolean;
  /**
   * The element a reference names ({{order}}, a loop's member), there now, and its type: none where it
   * is gone, undefined where it names no element. `itself`: no other element stands in for one that is gone.
   */
  named?(v: Value, itself: boolean): Promise<{ nodes: N[]; type: string } | undefined>;
  /**
   * The same of several references that belong together, each by itself: the page may draw them again while they are
   * asked, so that some of them are gone is told once a few looks in a row say it.
   */
  allNamed?(all: Value[]): Promise<({ nodes: N[]; type: string } | undefined)[]>;
  /** Each of what a reference's name keeps together (`save every Row as "rows"`), filled; undefined where it keeps one by itself. */
  together?(v: Value): Value[] | undefined;
  /**
   * Each of all that was saved under a reference's name, filled, as a loop over the name goes through them; undefined
   * where it was saved once, and where its last value is a list, which is what is gone through.
   */
  saves?(v: Value): Value[] | undefined;
  /** What a query finds in a stored value (`every '**.id' Data in {{orders}}`), one after the other. */
  query?(src: string, of: unknown): unknown[];
  /** The kept things a reference stands for on its own, where it holds a list of them, each filled; undefined for any other. */
  things?(v: Value): Value[] | undefined;
  /** What a thing finds that no type finds by itself (`the Item of the 3rd "Open" Button`); undefined for every other. */
  whole?(th: Thing): Promise<N[] | undefined>;
  /** What `it` and `them` stand for here. */
  it?(word: 'it' | 'them'): N[] | unknown | Promise<N[] | unknown>;
  /** How many of those `it` stands for the last look at it (`it`) did not find there. */
  gone?(): number;
  /** The evaluator of another surface, the one a thing says it is on. */
  elsewhere?(at: readonly object[]): Promise<Evaluator<N>>;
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
  /** Whether a state (`not` in front kept) is one of what does not show (hidden, not visible). */
  unseen?: (state: string) => boolean;
}

/**
 * One member of a set: an element, or a plain value. `none`: the value is plainly none of the type it
 * is read as, and this is why; a check of whether it is the same as one of the type answers no.
 * `doubt`: it could be two of the type it is read `as`, and this says so; it is as it was written, and
 * a comparison answers where the answer is the same for both. `several`: a member that is a list by
 * itself (a Dropdown's options), compared item by item. `at`: where in a text it was found.
 */
type Item<N> =
  | { node: N }
  | { value: unknown; none?: PbError; doubt?: PbError; as?: string; several?: true; at?: Place };

/** A comparison as it was made: what was read, and what it was held against, each with its answer, before `not`. */
export interface Compared {
  word: string;
  have: unknown;
  wants: unknown[];
  each: boolean[];
  /** Where it was held against several, how many of them had to be so. */
  list?: ValueList;
  how: CompareOptions;
  /** The check fails where it is so. */
  not?: boolean;
}

/** Told of the thing that a comparison is held against when it is not there, and how many of a list are not. */
interface Lost {
  thing?: string;
  n?: number;
  /** The others of the list decide it, whatever those that are not there would say. */
  decided?: boolean;
}

/** Whether what a filter holds a thing's words against is so of one; `lost` hears what that is held against and is not there. */
type Asks<N> = (n: N, lost?: Lost) => Promise<boolean>;

interface Fixed<N> {
  kind: 'fixed';
  nodes: N[];
  /** What they were found by: its type and its how-many word still say how a relation reads. */
  by?: Extract<Operand, { kind: 'thing' | 'it' }>;
  /** The reference a kept thing stands for: held against a value, it is the value the thing had when it was kept. */
  said?: Value;
  /** The one of several that a place is counted in now (`Cell #2 in every Row`): a pick counts those in it. */
  each?: true;
}

// ---------- values ----------

/** The refusal of `is a date` said of a thing: an element is a Cell, and never a date; what it holds may be. */
export function thingIsNoValue(type: string): PbError {
  const a = withArticle(type);
  return new PbError('E_UNSUPPORTED', `"is ${a}" asks what a thing itself is, and no thing is ${a}`, {
    possibleCause: `this may be because it is what the thing holds that is meant: it equals ${a}, or contains ${a} (that equals ${a}, in a description)`,
  });
}

/** A value as its line writes it. */
const writtenAs = (v: Value): string =>
  v.slot?.written ??
  (v.quote === 'template'
    ? `{{${v.text}}}`
    : v.quote === 'regex'
      ? `/${v.text}/${v.flags ?? ''}`
      : `"${v.text}"`);

/** The refusal where `what` needs a value and the written one finds nothing, naming it as written. */
export function foundNothing(v: Value, what: string, why?: string): PbError {
  return new PbError('E_TEMPLATE', `${what} needs a value, and ${writtenAs(v)} found nothing`, {
    possibleCause:
      why ?? 'this may be because nothing saved that value before this step, and it has no default',
  });
}

/** Something a value is made of is not there (yet): what is added, what is looked in, what is looked for. */
class NotThere extends PbError {
  readonly notThere = true;
  constructor(what: string, cause = 'nothing there matches the description yet') {
    super('E_NOT_FOUND', what, { possibleCause: `this may be because ${cause}` });
  }
}
/** Whether an error says that something a value is made of is not there: on a page it may come. */
export const isNotThere = (e: unknown): boolean => e instanceof NotThere;

/** The refusal to look in what a name keeps together, where that is not things alone. */
export const notEachAThing = (name: string): PbError =>
  new PbError('E_INPUT', `{{${name}}} keeps several, and not each of them is a thing on the page`, {
    possibleCause: `this may be because a value was kept there too; {{${name}[0]}} is the first of them, and "for all of {{${name}}}, …" goes through each`,
  });

/** The refusal of data that is looked for in nothing, or in a thing of the page. */
const noDataIn = (type = 'Data'): PbError =>
  new PbError('E_INPUT', `the ${type} is looked for in no stored value`, {
    possibleCause: `this may be because what holds it goes after \`in\` (the ${type} in {{orders}}), or is what the phrase before gives (get {{orders}}, then …)`,
  });

/** What is looked for, as a failure names it: the kind of value, the pattern or the text. */
export const foundName = (o: FoundValue): string =>
  o.what.quote === 'kind'
    ? o.what.text
    : o.what.quote === 'regex'
      ? `/${o.what.text}/${o.what.flags ?? ''} Match`
      : `${JSON.stringify(o.what.quote === 'template' ? `{{${o.what.text}}}` : o.what.text)} Match`;

/** A noun says how many of a set are meant, and which: of things on a page, or of what is found in a text. */
const isNoun = (o: Operand | Fixed<unknown>): o is Thing | FoundValue =>
  o.kind === 'thing' || o.kind === 'found';
/** A thing as a failure names it, or what is looked for in a text: its type, with the name it goes by (`Button "Save"`). */
export const nounName = (o: Thing | FoundValue): string =>
  o.kind === 'found' ? foundName(o) : `${o.type ?? 'element'}${o.name ? ` ${writtenAs(o.name)}` : ''}`;

/**
 * Why nothing may be as described where a thing is said to be in several at once (`the "Go" Button in every
 * Group`), as only a thing in groups in one another is; undefined where it is not. A place in it is one in each.
 */
export function inAllAtOnce(o: Operand): string | undefined {
  if (o.kind !== 'thing' || o.position || o.nth || o.pick !== undefined) return undefined;
  for (const f of o.filters) {
    if (f.kind !== 'couple' || f.not || f.word !== 'in') continue;
    if (f.object.kind === 'list' && f.object.how?.word === 'every')
      return `it says that one ${o.type ?? 'element'} is in all of several things at once; "in any of" is in one or another of them`;
    if (f.object.kind !== 'thing') continue;
    const how = quantityIn(f.object);
    if (!how || (how.row.word !== 'every' && howManyTaken(how, Number(how.n)).atLeast < 2)) continue;
    const it = `${o.type ?? 'element'}`;
    const place = `in ${how.row.word}${how.row.shape === 'count' ? ` ${how.n}` : ''} ${nounName(f.object)}`;
    return `it says that one ${it} is ${place} at once; a place in front of the line is gone through one after the other (${place}, …)`;
  }
  return undefined;
}

/**
 * Which of a thing's filters says that its place is one in each of several (`the 1st Cell in every Row`, `in the
 * 2nd Row of any Table`); undefined where the place is one among them all.
 */
function inEach(th: Thing): Extract<Filter, { kind: 'couple' }> | undefined {
  if (!th.position && !th.nth && th.pick === undefined) return undefined;
  for (const f of th.filters)
    if (
      f.kind === 'couple' &&
      f.object.kind === 'thing' &&
      f.word !== 'with' &&
      f.word !== 'contains' &&
      (f.object.quant === 'every' || f.object.quant === 'any' || inEach(f.object))
    )
      return f;
  return undefined;
}

/** Whether a thing, or what is found in one, is one in every one of several: what is said of it is said of each. */
function inEvery(o: Operand): boolean {
  if (o.kind === 'found') return !!(o.position || o.nth) && saysEvery(o.inside);
  const f = o.kind === 'thing' ? inEach(o) : undefined;
  return !!f && saysEvery(f.object);
}
const saysEvery = (o: Operand): boolean => (o.kind === 'thing' && o.quant === 'every') || inEvery(o);

/** A claim held against one in every one of several (`is the 1st Cell text in every Row`) is held against each. */
function againstEach(c: Claim): Claim {
  if (c.not) return c;
  if (c.kind === 'all' || c.kind === 'any') return { ...c, items: c.items.map(againstEach) };
  const o = c.kind === 'couple' ? c.object : undefined;
  return o && (o.kind === 'thing' || o.kind === 'found') && inEvery(o)
    ? ({ ...c, object: { ...o, plural: true } } as Claim)
    : c;
}

/** The refusal of a plural where one is there: it means more than one, as in plain English. */
export const notSeveral = (type: string, said: string, n: number, one = type): PbError =>
  new PbError('E_NOT_FOUND', `"${type}" means more than one; ${n} found: ${said}`, {
    possibleCause: n
      ? `this may be because a plural asks for more than one, and only one is here (the ${one}, or any ${one}, takes one)`
      : undefined,
  });

/** What a range names, as a failure says it: `the first 2 Row`, `Row 2 to 4`. */
const rangeName = (o: Thing | FoundValue, many: number): string => {
  const { n, to, fromEnd } = o.position!;
  const [first, last] = [Math.min(n, to!.n), Math.max(n, to!.n)];
  if (first === 1) return `the ${fromEnd ? 'last' : 'first'} ${many} ${nounName(o)}`;
  return `${nounName(o)} ${first} to ${last}${fromEnd ? ' from the end' : ''}`;
};

/** A range says how many are meant (`the first 2 Rows`): one that holds fewer is not there yet, and never passed over. */
function refuseShort(o: Operand, n: number): void {
  const many = rangeOf(o);
  if (many === undefined || n >= many) return;
  throw new NotThere(
    `${rangeName(o as Thing | FoundValue, many)}: ${n} found, and it needs ${many}`,
    'fewer are there than the line names; "any" takes whatever is there, and "at most" takes up to a number',
  );
}

/** A plural alone says neither how many nor each of them, so an action takes none: it stops at several, and at one. */
function refusePlural(o: Operand, n: number): void {
  if (!n || o.kind !== 'thing' || !isPluralAlone(o)) return;
  throw n > 1 ? severalFit(n, nounName(o)) : notSeveral(o.type ?? 'element', nounName(o), n);
}

/** What a written value gives, before any kind of value reads it: undefined where its reference finds nothing. */
function givenBy<N>(v: Value, a: Adapter<N>): unknown {
  // A pattern is a RegExp, compared by is (whole), contains, starts with, ends with.
  if (v.quote === 'regex') return new RegExp(v.text, v.flags);
  if (v.filled) return v.filled.value;
  if (v.quote === 'number') return Number(v.text);
  const refers = v.quote === 'template' || (v.quote === 'double' && a.value && a.holdsReference?.(v.text));
  return refers ? a.value?.(v) : v.text;
}

/**
 * What a written value is, read as its types. `against` is the comparing word it is held against: a
 * reference that finds nothing is refused there, since every text contains an empty one, and a masked
 * or raw value is compared by what it stands for.
 */
function plainValue<N>(v: Value, a: Adapter<N>, against?: string): unknown {
  let x = givenBy(v, a);
  if (v.quote === 'regex') return x;
  if (x === undefined && against !== undefined) throw foundNothing(v, `"${against}"`, a.nothing?.(v.text));
  // A bare number held against money is an amount of whichever currency that is in.
  if (v.held && v.vtype && isBareNumber(x) && partOf(v.vtype, 'unit') && partOf(v.vtype, 'write')) {
    plainOf(x, v.vtype);
    return x;
  }
  x = readThrough(x, [...(v.via ?? []), v.vtype]);
  return against === undefined ? x : handedOff(x);
}

/** A value read, or, where it is plainly none of the type it is read as, or could be two of it, that and why. */
async function orNone(
  read: () => unknown,
): Promise<{ value: unknown; none?: PbError; doubt?: PbError; as?: string }> {
  try {
    return { value: await read() };
  } catch (e) {
    const could = inDoubt(e);
    if (could) return { ...could, doubt: e as PbError };
    if (!isNoneOfIt(e)) throw e;
    return { value: undefined, none: e as PbError };
  }
}

/** None of a set could be compared: the set cannot be told, and what holds it is left out in turn. */
class NoneCompared extends PbError {
  constructor(off: PbError[]) {
    const first = off.find((e) => !isBlankValue(e)) ?? off[0];
    const why = first instanceof NoneCompared ? first.root : first;
    super('E_INPUT', `none of the ${off.length} could be compared: ${why.message}`, {
      ...(why.possibleCause ? { possibleCause: why.possibleCause } : {}),
    });
    this.root = why;
    this.open = off.some(leavesOpen);
    Object.assign(this, { notComparable: true, ...(off.every(isBlankValue) ? { blank: true } : {}) });
  }
  /** What could not be compared, and why. */
  readonly root: PbError;
  /** Whether one of them leaves the answer open. */
  readonly open: boolean;
}

/**
 * Whether a comparison that cannot be made leaves the answer open: of a value that could be two, or that has no
 * such order. One of a value that is plainly none of the type (`Loading` as a number) says nothing either way.
 */
export const leavesOpen = (e: unknown): boolean =>
  e instanceof NoneCompared ? e.open : isNotComparable(e) && !isNoneOfIt(e);

/** What a check of several stops with where those it cannot compare would decide it: first one that leaves it open. */
const undecided = (off: PbError[]): PbError => off.find(leavesOpen) ?? off[0]!;

const hasKind = (o: Value | ValueList): boolean =>
  o.kind === 'value' ? o.quote === 'kind' : o.items.some((x) => x.kind === 'value' && x.quote === 'kind');

/**
 * A claim whose written values with no value type of their own are read as `vtype`, where the word
 * tells two values the same or puts them in an order; a word that looks into a text takes them as text.
 */
function typedAs(c: Claim, vtype: string): Claim {
  const value = (o: Operand): Operand =>
    o.kind === 'value' && !o.vtype && o.quote !== 'kind' && o.quote !== 'regex'
      ? { ...o, vtype, held: true }
      : o.kind === 'list'
        ? { ...o, items: o.items.map(value) }
        : // What nothing is added to (a label's text) says nothing of what a sum is of.
          o.kind === 'sum' && partOf(vtype, 'adds')
          ? { ...o, of: value(o.of) }
          : o;
  if (c.kind === 'couple')
    return comparesAmounts(c)
      ? { ...c, object: value(c.object), ...(c.and ? { and: value(c.and) } : {}) }
      : c;
  if (c.kind === 'all' || c.kind === 'any') return { ...c, items: c.items.map((x) => typedAs(x, vtype)) };
  return c;
}

/** The value type a value read as one is compared by: none for a way of handing it on, and for any value (`data`). */
const comparedAs = (vtype: string | undefined): string | undefined => {
  const def = vtype === undefined ? undefined : valueTypeDef(vtype);
  return def && !def.hands && def.name !== 'data' ? vtype : undefined;
};

/** Whether a claim compares two values by what they are, not a text by what it holds. */
const comparesAmounts = (c: Extract<Claim, { kind: 'couple' }>): boolean =>
  !!c.is || c.word === 'equals' || c.word === 'between' || !!ORDER_WORDS[c.word];

/** What a comparison is held against, as a check says that it is not there. */
const heldName = (o: Operand | undefined): string =>
  o?.kind === 'found'
    ? `the ${foundName(o)} it is held against`
    : o?.kind === 'thing' && o.type
      ? `the ${o.name ? `"${o.name.text}" ` : ''}${o.type} it is held against`
      : 'what it is held against';

/** Whether a filter or a claim says what a thing's words are or hold; one that denies it, or that nothing meets, does not. */
export function ofWords(f: Filter | Claim): f is Extract<Filter, { kind: 'couple' }> {
  if (f.kind !== 'couple' || f.not || f.and || !TEXT_WORDS[f.word]) return false;
  const { object } = f;
  const plain = (o: Operand): boolean => isValue(o) && !(isNoun(o) && quantityIn(o));
  if (object.kind !== 'list') return plain(object);
  const none = object.items.map(() => false);
  return object.items.every(plain) && !listHolds(object, none);
}

/** Whether a filter or a claim says that a thing holds another; one that denies it, or says how many it holds, does not. */
function ofHolding(f: Filter | Claim): f is Extract<Filter, { kind: 'couple' }> {
  if (f.kind !== 'couple' || f.not || f.and || (f.word !== 'contains' && f.word !== 'with')) return false;
  const object = f.object as Operand | Fixed<unknown>;
  if (object.kind === 'thing') return !object.vtype && !object.test && !quantityIn(object);
  return object.kind === 'fixed' || object.kind === 'it';
}

/**
 * A claim on a thing's words or on what it holds, alone or with more joined by `and`, as the filters that say
 * the same; undefined for any other.
 */
function innerFilters(c: Claim): Filter[] | undefined {
  const all = c.kind === 'all' && !c.not ? c.items : [c];
  const filters = all.filter((x): x is Filter & Claim => !['exists', 'same', 'all', 'any'].includes(x.kind));
  if (filters.length !== all.length || !all.some((x) => ofWords(x) || ofHolding(x))) return undefined;
  return filters.map((f) => (ofWords(f) ? { ...f, held: true as const } : f));
}

/** A filter made of a claim: it asks what a thing holds, and not also what it is called (`innerFilters`). */
const ofClaim = (f: object): boolean => 'held' in f;

/** What a filter holds a thing's words against, as words that say which thing is meant; what a claim does is none of them. */
function sayingWhich<F extends Filter>(f: F): F {
  if (f.kind !== 'couple' || ofClaim(f)) return f;
  const names = (o: Operand): Operand =>
    o.kind === 'value' ? { ...o, names: true } : o.kind === 'list' ? { ...o, items: o.items.map(names) } : o;
  return { ...f, object: names(f.object) };
}

/** What a value is held against by its words: a written one, a list, or a kept thing's as it was kept. */
const readsWords = (o: Operand | Fixed<unknown>): boolean =>
  o.kind === 'value' || o.kind === 'list' || (o.kind === 'fixed' && !!o.said);

/** Whether a claim holds what a thing says against a value. */
const asksWords = (c: Claim): boolean =>
  c.kind === 'couple' &&
  comparesValues(c.word) &&
  (c.object.kind === 'value' ||
    (c.object.kind === 'list' && c.object.items.every((x) => x.kind === 'value')));
/** Of how many that a claim did not hold for it is told what they say. */
const SAW = 6;

/** Whether a claim asks nothing but how what a thing says compares; `read`: of its words as a value, or whether that is empty. */
const ofSaying = (c: Claim, read: boolean): boolean => {
  if (c.kind === 'all' || c.kind === 'any') return c.items.every((x) => ofSaying(x, read));
  return c.kind === 'couple' ? !asksThing(c) : read && c.kind === 'state' && ofValues(c.state);
};

/** What a thing is read as before its filters that compare a value are asked (`the Cell number containing "4"`). */
const filtersRead = (th: Thing): string | undefined =>
  th.readAfter || isCount(th.vtype) ? undefined : th.vtype;

/** Whether a filter's words are held against values alone, or one kind of value: what is asked of a thing in one go. */
const isAskable = (o: Operand | Fixed<unknown>): boolean =>
  o.kind === 'list' ? !hasKind(o) && o.items.every(isValue) : o.kind !== 'fixed' && isValue(o);

/** Whether a word looks into the words of a thing, for a text, a pattern or a kind of value in them. */
const looksInWords = (word: string): boolean => !!TEXT_WORDS[word] && asksPart(word);

const NAME = memberRead('name');
/**
 * A filter that says what a thing is called, with a written value: the finder's own name match, as
 * for the words in front of a type, so what a type is found by decides in one place.
 */
function saysName(
  f: Filter | PartFilter,
): { word: string; names: Value[]; object: Value | ValueList; front?: true } | undefined {
  if (f.kind !== 'part' || f.read.length !== 1 || f.read[0] !== NAME) return undefined;
  const c = f.claim;
  if (c.kind !== 'couple' || c.and || (c.object.kind !== 'value' && c.object.kind !== 'list'))
    return undefined;
  const names =
    c.object.kind === 'value' ? [c.object] : c.object.items.filter((x): x is Value => x.kind === 'value');
  if (
    names.some((x) => x.quote === 'kind') ||
    (c.object.kind === 'list' && names.length !== c.object.items.length)
  )
    return undefined;
  return { word: c.is ? 'is' : c.word, names, object: c.object, ...(f.front ? { front: true } : {}) };
}

/** Why `it`, or one of `them`, is not there. */
export const WHY_GONE =
  'this may be because the page removed, hid or redrew it, and neither its ids nor the texts of its row point to an element now; a step that names it again finds it fresh';

/** What a failure says of those of `it` that are not there, of so many. */
export const goneSaid = (gone: number, of: number): string =>
  of === 1 ? 'it was removed' : `${gone} of them ${gone > 1 ? 'are' : 'is'} gone or out of sight`;

/** The refusal of a name whose things have all gone, each by its own reference. */
export const nothingLeft = (gone: string[]): PbError =>
  new PbError('E_NOT_FOUND', `${gone.join(', ')} ${gone.length > 1 ? 'are' : 'is'} there no more`, {
    possibleCause: WHY_GONE,
  });

/** A thing or a found value that is not there, as a failure says it. */
const noneSaid = (o: Thing | FoundValue): string => `no ${nounName(o)} was found`;

/** Several fit what `the` says is one: what they fit, and what tells them apart. */
export const severalFit = (n: number, what: string, before = ''): PbError =>
  new PbError('E_AMBIGUOUS', `${before}${n} elements match ${what}`, {
    possibleCause:
      'this may be because nothing in the description tells them apart: "the" is the one meant (an ordinal, the 2nd ..., or a place, in the "..." Table, says which; "a" takes the first that fits, "every" all of them)',
  });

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

/** What a relation's two sides are, for the adapter: the whole on the right defines what `in` and `of` mean. */
const sidesOf = (self: string | undefined, other: Operand | Fixed<unknown>): Sides => ({
  ...(self ? { self } : {}),
  ...(other.kind === 'thing' && other.type ? { other: other.type } : {}),
  ...(other.kind !== 'fixed' && isPlural(other) ? { several: true } : {}),
});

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

  /** How many comparisons have been answered, whatever the answer. */
  #answered = 0;
  /** A comparison made: one that cannot be is no answer, and says why. */
  answer<T>(made: () => T): T {
    const r = made();
    this.#answered++;
    return r;
  }

  /** The thing whose words were to be looked in, where there is none. */
  #notThere: Thing | undefined;

  /** Each of every one of several that has nothing at the place a line names in it, as a failure says it. */
  #without: string[] = [];
  private hasNone(place: Thing, what: string): void {
    const why = `one ${place.type ?? 'member'} has no ${what} at that position`;
    this.#without.push(why);
    this.warn(why);
  }

  /** What the description of the last check or action was held against and is not there, by its name. */
  lostIn: string | undefined;

  /** The last comparison made with what a claim is held against, for a failure to say more of. */
  #compared: Compared | undefined;
  /**
   * What was read, in each of the `ways` it is, held against each of what an object gave. A failure says of it the
   * way that says one of them, else what the thing holds.
   */
  private each(
    word: string,
    ways: readonly unknown[],
    wants: unknown[],
    how: CompareOptions,
    of: Operand | Fixed<N>,
  ): boolean[] {
    const said = wants.map((w) => wayThat(ways, (have) => this.answer(() => compare(word, have, w, how))));
    const [have] = [...said.flatMap((way) => (way ? [way.have] : [])), ways[0]];
    const each = said.map((way) => !!way);
    this.#compared = { word, have, wants, each, how, ...(of.kind === 'list' ? { list: of } : {}) };
    return each;
  }

  /** Why the first member asked whether it is the same as a value is none of that value's type. */
  #because: (() => string) | undefined;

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

  /**
   * Of what a thing found, what its article means: `the` is the one meant, so two that fit are an
   * error, and `a` is the first that fits. One thing `near` another is the nearest. With a word or a
   * place that says how many, all of them.
   */
  meant<T>(o: Operand, found: T[]): T[] {
    if (found.length < 2 || !meansOne(o)) return found;
    if (o.article === 'a') return found.slice(0, 1);
    if (o.kind === 'found')
      throw new PbError('E_AMBIGUOUS', `${found.length} were found, and "the ${foundName(o)}" names one`, {
        possibleCause: `this may be because nothing says which is meant: a place does (the first ${foundName(o)} in …), "a" takes the first, and "every" all of them`,
      });
    if (o.filters.some((f) => f.kind === 'couple' && f.word === 'near' && !f.not)) return found.slice(0, 1);
    throw severalFit(found.length, nounName(o));
  }

  /**
   * The elements of what is named already (`it`, a group), each found as its own article and how-many word
   * mean it, before anything said after them is asked.
   */
  async named(o: Operand, scope?: N): Promise<N[]> {
    const out: N[] = [];
    const add = async (nodes: N[]): Promise<void> => {
      for (const n of nodes) {
        let seen = false;
        for (const x of out) seen ||= await this.a.same(x, n);
        if (!seen) out.push(n);
      }
    };
    if (o.kind === 'list') {
      for (const x of o.items) await add(await this.named(x, scope));
      return out;
    }
    const { items } = await this.targets(o, scope, true);
    await add(
      items.map((x) => {
        if ('node' in x) return x.node;
        throw new PbError('E_INPUT', 'what is said after a value describes nothing', {
          possibleCause:
            'this may be because `it` is a value here (what a save or a get gave), and `in …` or `containing …` after it describes a thing on the page',
        });
      }),
    );
    return out;
  }

  /** Whether a claim asks whether the thing is there, or says that it does not show. */
  ofPresence(c: Claim): boolean {
    return c.kind === 'exists' || this.ofAbsence(c);
  }

  /** Whether a claim says that the thing is not there, or does not show: true of nothing at all. */
  ofAbsence(c: Claim): boolean {
    if (c.kind === 'exists') return !!c.not;
    return c.kind === 'state' && !!this.opts.unseen?.(c.not ? `not ${c.state}` : c.state);
  }

  /** Whether a claim holds for a thing that is not there: one that says so, or that it does not show. */
  ofGone(c: Claim, not = false): boolean {
    const no = not !== !!c.not;
    if (c.kind !== 'all' && c.kind !== 'any')
      return (c.kind === 'exists' || c.kind === 'state') && this.ofAbsence({ ...c, not: no });
    const each = c.items.map((x) => this.ofGone(x, no));
    return (c.kind === 'all') !== no ? each.every(Boolean) : each.some(Boolean);
  }

  /**
   * The members of an operand. `asked`: they are what a claim is made of, so one that is plainly none
   * of the type it is read as, or could be two of it, is handed on saying so; anywhere else it stops
   * the step.
   */
  async set(o: Operand | Fixed<N>, scope?: N, asked = false): Promise<Item<N>[]> {
    const member = asked ? orNone : async (read: () => unknown) => ({ value: await read() });
    switch (o.kind) {
      case 'fixed':
        return o.nodes.map((node) => ({ node }));
      case 'value': {
        const each = this.eachThing(o);
        const f = each === o ? await this.inSlot(o) : each;
        if (f.kind !== 'value') return this.set(f, scope, asked);
        const many = isCount(f.vtype) && f.quote === 'template' ? this.a.saved?.(f.text) : undefined;
        if (many !== undefined) return [{ value: many }];
        return (await this.offKept(f, member)) ?? [await member(() => plainValue(f, this.a))];
      }
      case 'list': {
        const out: Item<N>[] = [];
        for (const x of o.items) out.push(...(await this.set(x, scope, asked)));
        return out;
      }
      case 'words':
        throw new PbError('E_INPUT', `"${o.text}" is not read yet: the line is read again first`);
      case 'it': {
        const r = await this.a.it?.(o.word);
        if (r === undefined) throw new PbError('E_INPUT', `"${o.word}" has nothing to refer to`);
        // A check counts those that are gone, and what is taken from among them may be none.
        if (!asked && this.a.gone?.() && Array.isArray(r) && !r.length)
          throw new PbError('E_STALE_REF', goneSaid(1, 1), { possibleCause: WHY_GONE });
        return Array.isArray(r) ? r.map((node) => ({ node: node as N })) : [{ value: r }];
      }
      case 'of': {
        const found = await this.set(o.inside, scope, asked && o.inside.kind === 'it');
        if (!asked && !isCount(o.vtype)) refuseShort(o.inside, found.length);
        const inside = this.meant(o.inside, found);
        const at = this.kindOf(o.inside);
        const type = o.inside.kind === 'thing' ? o.inside.type : undefined;
        // How many of a set: of the things found, or of what one value of them holds.
        if (isCount(o.vtype) && (found.length !== 1 || 'node' in found[0] || o.inside.kind === 'found'))
          return [{ value: found.length }];
        return Promise.all(inside.map((it) => this.readItem(it, o.vtype, type, member, at)));
      }
      case 'sum':
        return this.added(o, scope, asked);
      case 'found': {
        const type = o.what.quote === 'kind' ? o.what.text : undefined;
        const found = await this.foundIn(o, scope);
        return Promise.all(
          found.map(async ({ whole, at }) => ({
            // What is found in a masked text is masked too.
            ...(await member(() => asSecretAs(whole, () => (type ? convert(at.text, type) : at.text)))),
            at,
          })),
        );
      }
      case 'thing': {
        // What says it is on another surface is found, and read, there.
        if (o.elsewhere) return (await this.over(o)).set({ ...o, elsewhere: undefined }, undefined, asked);
        const m = readsMember(o.vtype);
        const out = m && (await this.a.outside?.(o, m.member, m.name));
        if (out) return [out];
        const nodes = await this.nodes(o, scope);
        if (isCount(o.vtype)) return [{ value: nodes.length }];
        if (!nodes.length && o.vtype && !asked) return this.saidLast(o, member);
        // The words that found it are the line's own.
        if (m?.member === 'description' && o.said !== undefined) return nodes.map(() => ({ value: o.said }));
        if (o.vtype)
          return Promise.all(nodes.map((node) => this.readItem({ node }, o.vtype, o.type, member)));
        return nodes.map((node) => ({ node }));
      }
    }
  }

  /**
   * What a thing that is there no more said last, read as the kind of value the line names; none where nothing
   * kept that. A part of the thing is read of one that is there.
   */
  private async saidLast(
    { vtype, elsewhere, ...o }: Thing,
    member: Parameters<Evaluator<N>['readItem']>[3],
  ): Promise<Item<N>[]> {
    if (elsewhere) return (await this.over({ ...o, elsewhere })).saidLast({ ...o, vtype }, member);
    const value = isCount(vtype) || readsMember(vtype) ? undefined : this.a.saidLast?.(o);
    return value === undefined ? [] : [await this.readItem({ value }, vtype, o.type, member)];
  }

  /**
   * A value with its amounts added and taken away, left to right, by its own kind (`plus`). Each is one
   * value: one that is not there yet, or that a name holds nothing for, stops the sum.
   */
  async added(o: Sum, scope: N | undefined, asked: boolean): Promise<Item<N>[]> {
    const of = this.meant(o.of, await this.set(o.of, scope, asked));
    const amounts: { by: unknown; sign: 1 | -1 }[] = [];
    for (const x of of.length ? o.adds : [])
      amounts.push({ by: await this.one(x.by, x.minus ? 'minus' : 'plus', scope), sign: x.minus ? -1 : 1 });
    return of.map((it) => {
      // None of the kind it is read as stays none of it; which one it is of two is not to be guessed.
      if ('none' in it && it.none) return it;
      if ('doubt' in it && it.doubt) throw it.doubt;
      const left = this.valueIn(it, o.of, o.adds[0].minus ? 'minus' : 'plus');
      // What is made of a secret is one, on either side.
      const sum = (v: unknown, by: unknown, sign: 1 | -1): unknown =>
        asSecretAs(v, (x) => asSecretAs(by, (y) => plus(x, y, sign)));
      return { value: amounts.reduce((v, { by, sign }) => sum(v, by, sign), left) };
    });
  }

  /** The one value an operand gives, for a word that takes one. */
  async one(o: Operand, word: string, scope?: N): Promise<unknown> {
    const found = this.meant(o, await this.set(o, scope));
    if (!found.length) throw new NotThere(`nothing was found for "${word}"`);
    if (found.length > 1)
      throw new PbError('E_AMBIGUOUS', `"${word}" takes one value, and ${found.length} were found`);
    return this.valueIn(found[0], o, word);
  }

  /** What a member of a set is worth as a value; nothing at all is said to be missing. */
  valueIn(it: Item<N>, o: Operand, word: string): unknown {
    if ('node' in it)
      throw new PbError('E_INPUT', `"${word}" takes a value, and this is a thing`, {
        possibleCause:
          'this may be because what it holds is meant: a kind of value goes right after it (the "Total" Cell money)',
      });
    if (it.value !== undefined && it.value !== null) return it.value;
    throw o.kind === 'value' ? foundNothing(o, `"${word}"`) : new NotThere(`nothing was found for "${word}"`);
  }

  /** What is looked for in a text: a kind of value, a pattern, or the words themselves. */
  sought(o: FoundValue): Sought {
    if (o.what.quote === 'kind') return { type: o.what.text };
    const what = plainValue({ ...o.what, names: true }, this.a);
    if (what === undefined || what === null || what === '')
      throw foundNothing(o.what, 'what is looked for in a text');
    return what instanceof RegExp ? what : textOf(handedOff(what));
  }

  /** The values an operand gives to be looked in: a thing's words, or a value as it is. */
  async lookedIn(o: Operand, scope?: N): Promise<unknown[]> {
    const out: unknown[] = [];
    const there = this.meant(o, await this.set(o, scope));
    const found =
      !there.length && o.kind === 'thing' && !o.vtype
        ? await this.saidLast(o, async (read) => ({ value: await read() }))
        : there;
    for (const it of found) {
      const v = 'node' in it ? await this.a.text(it.node) : it.value;
      if (v === undefined && o.kind === 'value') throw foundNothing(o, '"in"');
      out.push(v);
    }
    if (!out.length && o.kind === 'thing') this.#notThere = o;
    return out;
  }

  /**
   * What is found in a text, in the order it stands there: those of which what is said holds, and of
   * them the ones in the places named. `whole` is the value one was found in.
   */
  async foundIn(o: FoundValue, scope?: N): Promise<{ whole: unknown; at: Place }[]> {
    const what = this.sought(o);
    const type = o.what.quote === 'kind' ? o.what.text : undefined;
    const that = o.that && (type ? typedAs(o.that, type) : o.that);
    const placed = async (wholes: unknown[]): Promise<{ whole: unknown; at: Place }[]> => {
      let set = wholes.flatMap((whole) => findIn(handedOff(whole), what).map((at) => ({ whole, at })));
      if (that)
        set = await this.keep(set, async ({ at }) =>
          this.claim(type ? await orNone(() => convert(at.text, type)) : { value: at.text }, that, scope),
        );
      if (o.nth) return everyNth(set, o.nth);
      return o.position ? pickPosition(set, o.position, (m) => this.warn(m)) : set;
    };
    const texts = await this.lookedIn(o.inside, scope);
    // A place in every one of several is one in each (`the 1st number in every Row`), as a thing's is.
    const of = o.inside.kind === 'thing' ? o.inside : undefined;
    if (!of || !(of.quant === 'every' || of.quant === 'any' || inEach(of))) return placed(texts);
    const out: { whole: unknown; at: Place }[] = [];
    for (const whole of texts) {
      const got = await placed([whole]);
      if (!got.length && inEvery(o)) this.hasNone(of, foundName(o));
      out.push(...got);
    }
    return out;
  }

  /**
   * A value with something else in the place of what is found in it: a value, or each one found read as
   * another kind (`as`). How many are taken, and which, is said as it is for an action. The value it
   * looks in stays as it is.
   */
  async replaced(o: FoundValue, by: { value: Operand } | { as: string }, scope?: N): Promise<unknown> {
    const [whole, ...more] = await this.lookedIn(o.inside, scope);
    if (whole === undefined) throw new NotThere('there is nothing to replace in');
    if (more.length)
      throw new PbError('E_AMBIGUOUS', `one value is made anew at a time, and ${more.length + 1} were found`);
    // Looked at once: what is found stands in that very value.
    const inside: Value = { kind: 'value', quote: 'template', text: '', filled: { value: whole } };
    const { items } = await this.targets({ ...o, inside }, scope, true);
    if (!items.length && !o.quant && !o.count)
      throw new NotThere(`no ${foundName(o)} was found`, 'the text holds none');
    const put = 'as' in by ? undefined : await this.one(by.value, 'with', scope);
    const puts = items.flatMap((it) =>
      'at' in it && it.at
        ? [{ at: it.at, text: textOf('as' in by ? convert(it.at.text, by.as) : handedOff(put)) }]
        : [],
    );
    const made = asSecretAs(whole, (bare) => putIn(bare, puts));
    return puts.length ? asSecretAs(put, () => made) : made;
  }

  /** The evaluator where a thing says it is. */
  async over(o: Thing): Promise<Evaluator<N>> {
    if (this.a.elsewhere) return this.a.elsewhere(o.elsewhere!);
    throw new PbError('E_UNSUPPORTED', `the ${o.type ?? 'element'} is said to be where nothing can be read`);
  }

  /** The kind of value an operand is read as, when the line says one: its value type, or its member's kind. */
  kindOf(o: Operand): string | undefined {
    if (o.kind === 'sum') return this.kindOf(o.of);
    if (o.kind === 'found') return o.what.quote === 'kind' ? o.what.text : undefined;
    if (o.kind !== 'thing' && o.kind !== 'value' && o.kind !== 'of') return undefined;
    const m = readsMember(o.vtype);
    if (!m) return comparedAs(o.vtype);
    return this.memberKind(m.member, o.kind === 'thing' ? o.type : undefined);
  }

  /** The kind of value a member of a type is; none for a list, whose items are compared one by one. */
  memberKind(member: string, type?: string): string | undefined {
    const def = this.a.member?.(member, type);
    return def?.kind && !def.several && valueTypeDef(def.kind) ? def.kind : undefined;
  }

  /** One thing or value read as a value type or a member, as a member of the set it stands for. */
  async readItem(
    it: Item<N>,
    vtype: string | undefined,
    type: string | undefined,
    member: (read: () => unknown) => Promise<{ value: unknown; none?: PbError }>,
    as?: string,
  ): Promise<Item<N>> {
    const m = readsMember(vtype);
    const got = await member(() => this.read(it, vtype, type, as));
    return m && 'node' in it && this.a.member?.(m.member, type)?.several ? { ...got, several: true } : got;
  }

  async read(it: Item<N>, vtype?: string, type?: string, as?: string): Promise<unknown> {
    if (!('node' in it)) return readAs(it.value, vtype, as);
    const raw = this.a.read ? await this.a.read(it.node, vtype, type) : await this.a.text(it.node);
    const m = readsMember(vtype);
    if (!m) return readAs(raw, vtype);
    const kind = this.a.member?.(m.member, type)?.kind;
    return kind && !Array.isArray(raw) ? readAs(raw, kind) : raw;
  }

  /**
   * A slot filled (`'Button/number: {{x}}'`), as what its kinds make of what its reference holds: the
   * kept element, the thing a text names, or the value, read as the one kind it fits. What is no slot,
   * or is filled already, is what it is. `asThing`: it stands where only a thing does.
   */
  async inSlot(o: Value, asThing = false, itself = false): Promise<Operand> {
    const { slot, ...bare } = o;
    if (!slot || o.filled) return o;
    const { things = [], values = [] } = slot;
    const read = [...(o.via ?? []), ...(o.vtype ? [o.vtype] : [])];
    const kept =
      things.length || !values.length
        ? await this.a.named?.({ ...bare, via: undefined, vtype: undefined }, itself)
        : undefined;
    if (kept && !things.length) return bare;
    if (kept) {
      const isOne = async (type: string): Promise<boolean> =>
        kept.type === type || (!!kept.nodes[0] && !!(await this.a.isType?.(kept.nodes[0], type)));
      // One that is there no more is told so where it is looked for.
      for (const type of kept.nodes.length ? things : []) if (await isOne(type)) return bare;
      if (!kept.nodes.length) return bare;
      if (asThing || !values.length) throw noneOfSlot(slot, o.text, withArticle(kept.type));
    }
    const value = this.a.value?.(bare);
    const is = fillsSlot(value, slot, o.text, asThing);
    if (is.is === 'value') {
      const [vtype, ...via] = [...(is.type ? [is.type] : []), ...read].reverse();
      const { vtype: _v, via: _a, ...rest } = bare;
      return {
        ...rest,
        filled: { value },
        ...(vtype ? { vtype } : {}),
        ...(via.length ? { via: via.reverse() } : {}),
      };
    }
    const named: Thing = {
      kind: 'thing',
      states: [],
      filters: [],
      article: 'the',
      name: { kind: 'value', quote: 'single', text: is.text },
      ...(things.length === 1 ? { type: things[0] } : { oneOf: things }),
    };
    const [first, ...more] = read;
    return more.reduce<Operand>(
      (inside, vtype) => ({ kind: 'of', vtype, inside }),
      first ? { ...named, vtype: first } : named,
    );
  }

  /** What is read off things (`the "Color" Dropdown's options`), or made or found, each value by itself. */
  async readOff(o: Operand): Promise<unknown[]> {
    const found =
      o.kind === 'thing' && o.count ? (await this.targets(o)).items : this.meant(o, await this.set(o));
    if (!found.length && meansOne(o)) {
      throw new NotThere(noneSaid(o));
    }
    return found.flatMap((it) => ('value' in it ? (itemsHeld(it.value) ?? [it.value]) : []));
  }

  /**
   * A reference that holds a list of kept things is each of them, as `them` is: all of them are acted on, and
   * asked. How many they are, and what they are as a structure, is asked of the list.
   */
  eachThing(o: Operand): Operand {
    const items = this.eachUnder(o, this.a.things);
    return items ? { kind: 'list', by: 'and', items } : o;
  }

  /** Each of what a reference holds, as `each` tells them apart, read as the reference is (`{{rows}}'s label`). */
  private eachUnder(o: Operand, each: Adapter<N>['things']): Value[] | undefined {
    if (o.kind !== 'value') return undefined;
    const { vtype, via, ...bare } = o;
    const [first = vtype] = via ?? [];
    return isCount(first) || first === 'structure' ? undefined : each?.(bare)?.map((x) => ({ ...o, ...x }));
  }

  /** What a member of a kept thing is made of, where it is a list (`{{color}}'s options`): each of it; else itself. */
  private async listOff(o: Value): Promise<Value[]> {
    if (!readsMember(o.via?.[0] ?? o.vtype)) return [o];
    const read = await this.set(o, undefined, true);
    const items = read.length === 1 && 'value' in read[0] ? itemsHeld(read[0].value) : undefined;
    return items?.map((value) => ({ kind: 'value', quote: 'template', text: '', filled: { value } })) ?? [o];
  }

  /**
   * What the how-many word of a list counts (`none of {{l}}`, `any of ("a" and {{l}})`): a name is all that was
   * saved under it, and one that holds a list its items, as in a loop. With no such word, each of the list is what
   * it is written as.
   */
  async counted(o: ValueList): Promise<Operand[]> {
    if (!o.how || o.counted) return o.items;
    const out: Operand[] = [];
    for (const x of o.items) {
      if (x.kind !== 'value' && isValue(x)) {
        const read = await this.readOff(x).catch((e) => {
          if (!isNotThere(e)) throw e;
        });
        // One read off what is not there is asked as it is, as in a list with no such word.
        if (!read) out.push(x);
        for (const value of read ?? [])
          out.push({ kind: 'value', quote: 'template', text: '', filled: { value } });
        continue;
      }
      const kept = this.eachUnder(x, this.a.saves) ?? this.eachUnder(x, this.a.together);
      if (kept || (x.kind === 'value' && readsMember(x.via?.[0] ?? x.vtype))) {
        for (const one of kept ?? [x as Value]) out.push(...(await this.listOff(one)));
        continue;
      }
      const f = x.kind === 'value' ? await this.inSlot(x) : x;
      const items = f.kind === 'value' && f.quote !== 'kind' ? itemsHeld(givenBy(f, this.a)) : undefined;
      if (!items || x.kind !== 'value') {
        out.push(f);
        continue;
      }
      // A slot's kind is that of the list. Each goes by its place in it, which names it where it is an element.
      const { slot: _, ...one } = x;
      for (const [k, value] of items.entries())
        out.push({ ...one, text: `${x.text}[${k}]`, filled: { value } });
    }
    return out;
  }

  /** The slots of an operand filled, those of a list one by one. */
  async filled<O extends Operand | Fixed<N>>(o: O, asThing = false): Promise<O> {
    if (o.kind === 'list') {
      const items: Operand[] = [];
      for (const x of await this.counted(o)) items.push(await this.filled(x, asThing));
      return { ...o, items, ...(o.how ? { counted: true } : {}) };
    }
    return o.kind === 'value' && o.slot ? ((await this.inSlot(o, asThing)) as O) : o;
  }

  /**
   * An operand where a thing is asked for: a reference that names an element is that element, and
   * everything else is what it is.
   */
  async thingOf<O extends Operand | Fixed<N>>(named: O, itself = false): Promise<O> {
    const given = named.kind === 'fixed' ? named : (this.eachThing(named) as O);
    const o = given.kind === 'value' && given.slot ? ((await this.inSlot(given, true, itself)) as O) : given;
    if (o.kind === 'list') {
      const items: Operand[] = [];
      const all = await this.counted(o);
      for (const x of itself ? all : await this.heldNow(all))
        items.push(await this.thingOf(x as Operand, itself));
      if (!o.how) return { ...o, items };
      // Each of what a name keeps is one of several things named together, so a thing is in it by being it, too.
      const named = (items as (Operand | Fixed<N>)[]).map((x) =>
        x.kind === 'fixed' && x.by?.kind === 'thing' ? { ...x, by: { ...x.by, plural: true } } : x,
      );
      return { ...o, items: named as Operand[], counted: true };
    }
    if (o.kind !== 'value' || o.vtype) return o;
    const kept = await this.a.named?.(o, itself);
    return kept ? (this.asFixed(kept) as unknown as O) : o;
  }

  /**
   * What a thing is said to hold: a kept thing is that very element, whatever others say its words; a
   * reference to a value, one read as a kind of value, and one compared by its words are what they are.
   */
  async heldIn<O extends Operand | Fixed<N>>(given: O): Promise<O> {
    const o = await this.filled(given.kind === 'fixed' ? given : (this.eachThing(given) as O));
    if (o.kind === 'list') {
      const items: Operand[] = [];
      for (const x of o.items) items.push(await this.heldIn(x));
      return { ...o, items };
    }
    if (o.kind !== 'value' || o.modifier) return o;
    const kept = (await this.thingOf<Operand | Fixed<N>>(o)) as Operand | Fixed<N>;
    return (kept.kind === 'fixed' ? { ...kept, said: o } : o) as O;
  }

  /** Whether a claim is that a kept thing is inside its own (`contains {{k}}`), which only a thing answers. */
  holdsKept(c: Claim): boolean {
    if (c.kind === 'all' || c.kind === 'any') return c.items.some((x) => this.holdsKept(x));
    if (c.kind !== 'couple' || !looksInside(c.word)) return false;
    const all = c.object.kind === 'list' ? c.object.items : [c.object];
    return all.some((x) => (x as Operand | Fixed<N>).kind === 'fixed');
  }

  /** Of several things to act on or to be in, those that one name keeps as the elements they are now, looked for together. */
  private async heldNow(items: Operand[]): Promise<(Operand | Fixed<N>)[]> {
    const kept = items.filter((x): x is Value => x.kind === 'value' && !!x.filled && !x.vtype && !x.slot);
    const now = kept.length > 1 ? await this.a.allNamed?.(kept) : undefined;
    if (!now) return items;
    return items.map((x) => {
      const at = now[kept.indexOf(x as Value)];
      return at ? this.asFixed(at) : x;
    });
  }

  /** Elements a name keeps, as what a relation is to; `plural`: several that are named together. */
  private asFixed({ nodes, type }: { nodes: N[]; type: string }, plural?: true): Fixed<N> {
    const by: Thing = { kind: 'thing', type, ...(plural ? { plural } : {}), states: [], filters: [] };
    return { kind: 'fixed', nodes, by };
  }

  /** The elements a reference names; undefined for one that holds a value. */
  async kept(q: Value): Promise<N[] | undefined> {
    const o = (await this.thingOf(q)) as Operand | Fixed<N>;
    this.noNothing(o);
    return o.kind === 'fixed' ? o.nodes : undefined;
  }

  /** A thing is asked for: a reference that names none and holds nothing is told as that, never as a value. */
  private noNothing(o: Operand | Fixed<N>): void {
    if (o.kind === 'value' && o.quote === 'template' && !o.filled && this.a.value?.(o) === undefined)
      throw foundNothing(o, 'the step', this.a.nothing?.(o.text));
  }

  /**
   * A member of a kept element (`{{row}}'s label`): the element is found again and read as it is now.
   * Undefined for a value that is none, and for one read as a kind of value first.
   */
  async offKept(
    o: Value,
    member: (read: () => unknown) => Promise<{ value: unknown; none?: PbError }>,
  ): Promise<Item<N>[] | undefined> {
    const [first, ...rest] = [...(o.via ?? []), o.vtype];
    if (!readsMember(first)) return undefined;
    const kept = (await this.thingOf({ ...o, via: undefined, vtype: undefined })) as Operand | Fixed<N>;
    if (kept.kind !== 'fixed') return undefined;
    const type = kept.by?.kind === 'thing' ? kept.by.type : undefined;
    const kind = this.memberKind(readsMember(first)?.member as string, type);
    return Promise.all(
      kept.nodes.map(async (node) => {
        const read = await this.readItem({ node }, first, type, member);
        return rest.length && 'value' in read
          ? member(() => readThrough(read.value, [...(kind ? [kind] : []), ...rest]))
          : read;
      }),
    );
  }

  /**
   * What is read off a name as a kind of value (`{{total}} number`), read off the thing the name holds: of how
   * things stood, what was kept of it tells nothing. A member is read off that thing as it is (`offKept`).
   */
  private async offThing(o: Operand): Promise<Operand> {
    if (o.kind !== 'value' || !o.vtype) return o;
    const { vtype, via = [], ...bare } = o;
    const kept = readsMember(via[0] ?? vtype)
      ? undefined
      : ((await this.thingOf(bare)) as Operand | Fixed<N>);
    if (kept?.kind !== 'fixed') return o;
    return [...via, vtype].reduce<Operand>(
      (inside, kind) => ({ kind: 'of', vtype: kind, inside }),
      kept as unknown as Operand,
    );
  }

  /**
   * What a name keeps together, as what a thing of a type is in (`every Row in {{rows}}`): the elements, any of
   * which it may be, or, of stored data, the list. Undefined for anything else.
   */
  private async allOf(o: Operand, type: string | undefined): Promise<Operand | undefined> {
    const each = o.kind === 'value' ? this.a.together?.(o) : undefined;
    if (!each) return undefined;
    if (isDataType(type) || isAnyThing(type))
      return { ...(o as Value), filled: { value: each.map((x) => x.filled!.value) } };
    const kept = (await this.a.allNamed?.(each)) ?? [];
    const things = kept.filter((x) => x !== undefined);
    if (!things.length) return undefined;
    if (things.length < kept.length) throw notEachAThing((o as Value).text);
    const nodes = things.flatMap((x) => x.nodes);
    return this.asFixed({ nodes, type: things[0].type }, true) as unknown as Operand;
  }

  /**
   * A filter or a claim with its slots filled, whose place words, and those that look inside a thing, are to
   * the elements its references name; `type`: of the thing it is asked of; `read`: it is of what is read off a
   * thing, whose words alone it asks.
   */
  async placedAt<R extends Filter | Claim>(
    f: R,
    described: boolean,
    type?: string,
    read = false,
  ): Promise<R> {
    if (f.kind === 'any' || f.kind === 'all') {
      const items: (Filter | Claim)[] = [];
      for (const x of f.items) items.push(await this.placedAt(x, described, type, read));
      return { ...f, items } as R;
    }
    if (f.kind === 'part') return { ...f, claim: await this.placedAt(f.claim, false, undefined, true) };
    if (f.kind === 'same') return { ...f, object: await this.filled(f.object, true) };
    if (f.kind !== 'couple') return f;
    const places = placesThing(f.word, described);
    const isRoot = isDataType(type) && (f.word === 'in' || f.word === 'of');
    const to = async (o: Operand): Promise<Operand> => {
      const all = f.word === 'in' ? await this.allOf(o, type) : undefined;
      if (all) return all;
      // Data is looked for in what a name holds, also where that is a thing.
      if (isRoot && o.kind === 'value') return this.filled(o);
      if (looksInside(f.word) && !read) return this.heldIn(o);
      if (places && this.a.named) return this.thingOf(o);
      // A list a value is held against is its value; what is read off the things in it, that of each.
      return this.filled(o.kind === 'value' && o.vtype ? this.eachThing(o) : o, places);
    };
    return { ...f, object: await to(f.object), ...(f.and ? { and: await to(f.and) } : {}) };
  }

  /**
   * The elements a thing finds (without its quantifier: that is how they tally). `now`: a check asks which
   * say something, so of those told by their words the ones that show.
   */
  async nodes(given: Thing, scope?: N, now = false): Promise<N[]> {
    if (given.elsewhere)
      return (await this.over(given)).nodes({ ...given, elsewhere: undefined }, undefined, now);
    const placed: Filter[] = [];
    for (const f of given.filters) placed.push(await this.placedAt(sayingWhich(f), true, given.type));
    const th = { ...given, filters: placed };
    // An ordinal or a pick inside a quantifier works per member.
    const each = inEach(th);
    if (each) {
      const obj = each.object as Thing;
      const every = inEvery(th);
      const members = await this.nodes({ ...obj, quant: undefined, test: undefined }, scope);
      if (obj.quant === 'every' && !members.length) this.emptyEvery(nounName(obj));
      const out: N[] = [];
      for (const m of members) {
        const filters = th.filters.map((x) =>
          x === each
            ? ({ ...x, object: { kind: 'fixed', nodes: [m], each: true } as unknown as Operand } as Filter)
            : x,
        );
        const got = await this.nodes({ ...th, filters }, scope, now);
        if (!got.length && every) this.hasNone(obj, th.type ?? 'match');
        if (got.length) refuseShort(th, got.length);
        for (const g of got) {
          let seen = false;
          for (const x of out) if (await this.a.same(x, g)) seen = true;
          if (!seen) out.push(g);
        }
      }
      return out;
    }
    // An Item is told by what it is the item of: the finder finds it whole.
    const whole = scope === undefined ? await this.a.whole?.(th) : undefined;
    if (whole)
      return this.saysNow(th, now) ? whole.filter((n) => this.a.words!(n, th.type, true).length) : whole;
    // A type word applies before the filters (the Cell number greater than 5, the Cell duration less
    // than 2 hours, the Textbox label matching /Name|Email/): a filter that compares a value is asked
    // of the thing read as that type, or of the part named.
    const typed = filtersRead(th);
    let set: N[];
    const row = scope === undefined && !th.among ? await this.a.inRow?.(th) : undefined;
    let filters = row ? th.filters.filter((f) => f !== row) : th.filters;
    // whose name is "Name" on a thing with no name in front is that name: one search, the same one
    // `the "Name" Textbox` makes. So is `whose name contains "Case"` and a pattern in front: the
    // finder's own name match in that mode.
    let called: { name?: Value; how?: string } = th.name ? { name: th.name } : {};
    // What is named already is searched for no more: each is asked what it is called.
    if (!th.name && !th.among) {
      const k = filters.findIndex(
        (f) => f.kind === 'part' && !f.not && !f.claim.not && saysName(f)?.object.kind === 'value',
      );
      const said = k >= 0 ? saysName(filters[k]) : undefined;
      if (said && !this.isEmpty(said.names[0])) {
        called = this.calledBy(said, said.names[0]);
        filters = filters.filter((_, j) => j !== k);
      }
    }
    // Data elements are found inside the value an `in` or `of` names (`the Data Row in
    // {{orders}}`), or inside the data elements it names (`the Data Cell of the 2nd Data Row in …`).
    // Any Thing in a stored value is one of the items it holds.
    const stored = (o: Operand | Fixed<N>) =>
      o.kind === 'value' || (o.kind === 'thing' && isDataType(o.type));
    const dataRoot = filters.findIndex(
      (f) =>
        f.kind === 'couple' &&
        (f.word === 'in' || f.word === 'of') &&
        !f.not &&
        (isDataType(th.type) || (isAnyThing(th.type) && stored(f.object))),
    );
    if (dataRoot >= 0) {
      const { object } = filters[dataRoot] as Extract<Filter, { kind: 'couple' }>;
      filters = filters.filter((_, j) => j !== dataRoot);
      if (!stored(object)) throw noDataIn(th.type);
      const roots: unknown[] =
        object.kind === 'value'
          ? [new DataNode('Data Table', plainValue(object, this.a), 0)]
          : await this.nodes(object as Thing, scope);
      set = [];
      for (const r of roots) set.push(...(await this.a.find(th.type, { ...called, within: r as N })));
    } else {
      if (isDataType(th.type) && scope === undefined && !th.among) throw noDataIn(th.type);
      const find = async (so?: (n: N) => Promise<boolean>): Promise<N[]> => {
        const of = (type: string | undefined): Promise<N[]> =>
          this.a.find(type, {
            by: th,
            ...called,
            ...(th.query ? { query: th.query } : {}),
            ...(scope !== undefined ? { within: scope } : {}),
            ...(so ? { so } : {}),
            ...(row ? { row } : {}),
          });
        const all = await of(th.oneOf ? th.oneOf[0] : th.type);
        // One of several types: what two of them find alike is found once.
        for (const type of th.oneOf?.slice(1) ?? [])
          for (const n of await of(type)) {
            let seen = false;
            for (const x of all) seen ||= await this.a.same(x, n);
            if (!seen) all.push(n);
          }
        return all;
      };
      const first =
        th.among || th.pick !== undefined || called.name || typed
          ? -1
          : filters.findIndex((f) => ofWords(f) && looksInWords(f.word));
      const f = filters[first] as Extract<Filter, { kind: 'couple' }> | undefined;
      const rest = f && !now ? await this.saidOf({ ...th, filters }, scope, now, f) : undefined;
      const asked =
        f && isAskable(f.object) && !(now && this.a.nests?.(th.type))
          ? await this.wordsAsked(f.word, f.object, th, { scope, row, first: rest?.so ?? true })
          : undefined;
      // Those `rest` asked of each are asked, but where none could be compared, which is said below.
      if (asked?.all) {
        const done = rest && (asked.all.length || !rest.off());
        filters = filters.filter((x) => x !== f && !(done && ofWords(x)));
      }
      const said = th.among || asked?.all ? undefined : await this.saidOf({ ...th, filters }, scope, now);
      set = th.among
        ? await this.named(th.among, scope)
        : asked?.all
          ? await this.keep(asked.all, (n) => asked.ask(n))
          : await find(said?.so);
      if (said && (set.length || !said.off())) filters = filters.filter((f) => !ofWords(f));
      // Why none could be compared is told of those no other of the type is in.
      else if (said) set = await find();
    }
    for (const s of th.states)
      set = await this.keep(set, async (n) => (await this.a.state(n, s.state, th.type)) !== !!s.not);
    if (th.pick !== undefined) {
      const place = filters.find(
        (f) =>
          f.kind === 'couple' &&
          (f.object as Operand | Fixed<N>).kind === 'fixed' &&
          (f.object as unknown as Fixed<N>).each,
      );
      if (place) set = await this.keep(set, (n) => this.filter(n, place, scope, th.type));
      set = set.length >= th.pick ? [set[th.pick - 1]] : [];
    }
    for (const written of filters) {
      if (!set.length) break;
      const once = set.length > 1 ? await this.foundOnce(written, scope) : written;
      const f = typed ? once : await this.byWords(once, th, scope);
      set =
        (await this.standing(set, f, th.type)) ??
        (await this.keep(set, async (n) =>
          typed && f.kind === 'couple' && readsWords(f.object)
            ? this.claim(await this.readItem({ node: n }, typed, th.type, orNone), f, scope, th.type)
            : this.filter(n, f, scope, th.type),
        ));
    }
    if (th.nth) set = everyNth(set, th.nth);
    else if (th.position) set = pickPosition(set, th.position, (m) => this.warn(m));
    return set;
  }

  /**
   * Whether only the ones that show are meant, of a type told by its words (`nests`): a check asks which say
   * something, and no word of the line asks for one out of sight.
   */
  private saysNow(th: Thing, now: boolean): boolean {
    if (!now || !this.a.words || !this.a.nests?.(th.type)) return false;
    const states = [...th.states, ...th.filters.filter((f) => f.kind === 'state')];
    return !states.some((s) => this.ofAbsence({ ...s, kind: 'state' }));
  }

  /**
   * What a line says of the words of a thing that stands in others of its type, of its states and of a kept
   * thing in it, as one question asked of each element: of those it holds for, the innermost is the one
   * meant. Undefined where none of it is said, or the type's elements are each a thing of their own. `off`:
   * whether the words of one could not be compared. `now`: of those that show (`saysNow`). `first`: a filter
   * the finder asks of each itself, which is left out here.
   */
  async saidOf(
    th: Thing,
    scope?: N,
    now = false,
    first?: Filter,
  ): Promise<{ so: (n: N) => Promise<boolean>; off: () => boolean } | undefined> {
    const words = th.filters.filter((f) => f !== first && ofWords(f)) as Extract<
      Filter,
      { kind: 'couple' }
    >[];
    const kept = th.filters.filter((f) => ofHolding(f) && f.object.kind !== 'thing');
    const typed = filtersRead(th);
    /** Of what a step's own words look through, what it is called is a part. */
    const names = words.map((f) => !typed && !ofClaim(f) && looksInWords(f.word));
    if (!(first || words.length || kept.length) || readsMember(typed) || !this.a.nests?.(th.type))
      return undefined;
    const lost: Lost = {};
    const asks = await Promise.all(words.map((f) => this.asked(f.word, f.object, scope, th.type, lost)));
    if (lost.thing) this.lostIn ??= lost.thing;
    const states = [...th.states, ...th.filters.filter((f) => f.kind === 'state')];
    const holds = await Promise.all(kept.map((f) => this.foundOnce(f, scope)));
    const shows = this.saysNow(th, now);
    let off = false;
    const so = async (n: N): Promise<boolean> => {
      const ways = this.a.words?.(n, th.type, shows) ?? [await this.a.text(n)];
      if (shows && !ways.length) return false;
      const called = names.some(Boolean) ? (this.a.called?.(n, th.type) ?? ways) : ways;
      for (const [i, ask] of asks.entries()) {
        let held = false;
        for (const way of names[i] ? called : ways) {
          const r: boolean | PbError =
            held || (await this.tryHolds(way, async (w) => ask(typed ? readAs(w, typed) : w)));
          held = r === true;
          off ||= typeof r !== 'boolean';
        }
        if (!held) return false;
      }
      for (const s of states) if ((await this.a.state(n, s.state, th.type)) === !!s.not) return false;
      for (const f of holds) if (!(await this.filter(n, f, scope, th.type))) return false;
      return true;
    };
    return { so, off: () => off };
  }

  /** What a filter's words were made ready to be asked by (`byWords`), by what they are held against. */
  #asks = new WeakMap<object, Asks<N>>();

  /**
   * A filter whose words are asked of all that a thing is called and says, as the finder finds it by them: a
   * line that names it so finds the same ones, whatever else it asks. What they are held against is read once.
   */
  private async byWords(f: Filter, th: Thing, scope?: N): Promise<Filter> {
    if (f.kind === 'any') {
      const items: Filter[] = [];
      for (const x of f.items) items.push(await this.byWords(x, th, scope));
      return { ...f, items };
    }
    if (f.kind !== 'couple' || f.and || !looksInWords(f.word)) return f;
    const how = this.compareOpts(f.object, th.type);
    const ready = async <T extends Operand>(object: T): Promise<T> => {
      if (!isAskable(object)) return object;
      const own = { ...object };
      this.#asks.set(own, (await this.wordsAsked(f.word, object, th, { scope, how }))!.ask);
      return own;
    };
    const { object } = f;
    if (object.kind !== 'list' || isAskable(object)) return { ...f, object: await ready(object) };
    const items: Operand[] = [];
    for (const x of object.items) items.push(await ready(x));
    return { ...f, object: { ...object, items } };
  }

  /**
   * What a word that looks into a thing's words asks of each: which the finder finds by it (`saying`, every one
   * of them `all`), or, where it finds none by itself, whether one of the ways the thing is `called` says it.
   * `first`: the thing is found by it, so of those one in another the innermost is; of those that are so. Then
   * it is undefined, and nothing is read, where the finder finds none by it.
   */
  private async wordsAsked(
    word: string,
    object: Operand,
    th: Thing,
    {
      scope,
      how = this.compareOpts(object, th.type),
      first,
      row,
    }: { scope?: N; how?: CompareOptions; first?: true | ((n: N) => Promise<boolean>); row?: Filter },
  ): Promise<{ all?: N[]; ask: Asks<N> } | undefined> {
    const kind = object.kind === 'value' && object.quote === 'kind' ? object : undefined;
    const ways = (kind ? [] : (th.oneOf ?? [th.type])).map((type) =>
      this.a.saying?.(type, {
        by: th,
        ...(th.query ? { query: th.query } : {}),
        ...(scope !== undefined ? { within: scope } : {}),
        ...(first ? { first } : {}),
        ...(row ? { row } : {}),
      }),
    );
    const finds = ways.filter((x) => !!x);
    const findable = finds.length > 0 && finds.length === ways.length;
    if (first && !findable) return undefined;
    const by = word === 'with' ? 'contains' : word;
    const lost: Lost = {};
    const wants = kind ? [] : await this.wants(by, object, scope, lost);
    if (lost.thing) this.lostIn ??= lost.thing;
    // The finder finds none by a list, whatever the page says.
    if (asksPart(by) && wants.some(Array.isArray)) throw noListInText(by, how.called);
    const sets: NonNullable<Awaited<ReturnType<Saying<N>>>>[] = [];
    for (const find of findable ? finds : []) {
      const got = await find(by, wants, how.adverb);
      if (got) sets.push(got);
    }
    const told = findable && sets.length === finds.length;
    const whole = told && !sets.some((x) => x.innermost);
    // One that cannot be compared one way may be the other; where none holds, why it cannot is told.
    const oneWay = async (n: N, test: (way: unknown) => boolean | Promise<boolean>): Promise<boolean> => {
      let off: PbError | undefined;
      for (const way of this.a.called?.(n, th.among ? undefined : (th.type ?? 'Element')) ?? [
        await this.holds(n, word, th.type),
      ]) {
        const r = await this.tryHolds(way, async (w) => test(w));
        if (r === true) return true;
        if (typeof r !== 'boolean') off ??= r;
      }
      if (off) throw off;
      return false;
    };
    const ask = async (n: N, gone: Lost = {}): Promise<boolean> => {
      if (kind)
        return oneWay(n, async (way) => (await this.kindResults(by, way, kind, how, scope)).some(Boolean));
      const results: boolean[] = [];
      for (const [i, want] of wants.entries())
        results.push(
          (told && this.answer(() => sets.some((x) => x.each[i]!(n)))) ||
            (!whole && (await oneWay(n, (way) => this.answer(() => compare(by, way, want, how))))),
        );
      Object.assign(gone, lost);
      return this.objectHolds(object, results, gone);
    };
    if (!told) return { ask };
    const all = sets[0]!.all.slice();
    // What two of several types find alike is found once.
    for (const { all: more } of sets.slice(1))
      for (const n of more) if (!sets[0]!.each.some((has) => has(n))) all.push(n);
    return { all, ask };
  }

  /**
   * What a comparing word asks of a text, what it is held against read once for all that are asked: of one that is
   * read in several `ways`, each thing it is held against, whether one of them says it.
   */
  async asked(
    word: string,
    object: Operand | Fixed<N>,
    scope?: N,
    type?: string,
    lost?: Lost,
  ): Promise<(...ways: unknown[]) => Promise<boolean>> {
    const by = word === 'with' ? 'contains' : word;
    const how = this.compareOpts(object, type);
    if ((object.kind === 'value' || object.kind === 'list') && hasKind(object))
      return async (have, ...more) => {
        const results = await this.kindResults(by, have, object, how, scope, lost);
        for (const way of more) {
          const also = await this.kindResults(by, way, object, how, scope).catch((e) => {
            if (!isNotComparable(e)) throw e;
            return [];
          });
          for (const [i, r] of also.entries()) results[i] ||= r;
        }
        return this.objectHolds(object, results, lost);
      };
    const wants = await this.wants(by, object, scope, lost);
    return async (...ways) => this.objectHolds(object, this.each(by, ways, wants, how, object), lost);
  }

  /**
   * What a thing is placed by: looked for where the thing is, so that its order counts there, and where that
   * holds none, among all (`the Row with exactly 2 Cells in the "Orders" Section`).
   */
  async beside(o: Thing, scope?: N): Promise<N[]> {
    const own = await this.nodes(o, scope);
    const all = own.length || scope === undefined ? own : await this.nodes(o);
    if (all.length) refuseShort(o, all.length);
    return all;
  }

  /**
   * A relation with what it is to already found: a set asked how each member stands to other things
   * (`in`, `of`, `near`), or to what `it` stands for, finds those things once, not once for each member.
   */
  async foundOnce<R extends Filter | Claim>(f: R, scope?: N): Promise<R> {
    if (f.kind !== 'couple') return f;
    const inside = f.word === 'with' || f.word === 'contains';
    const found = async (o: Operand): Promise<Operand> => {
      const fixed = (nodes: N[], by: Fixed<N>['by']) => ({ kind: 'fixed', nodes, by }) as unknown as Operand;
      if (o.kind === 'it') {
        const all = await this.set(o, scope);
        const nodes = all.flatMap((x) => ('node' in x ? [x.node] : []));
        return nodes.length === all.length ? fixed(nodes, o) : o;
      }
      if (inside || o.kind !== 'thing' || o.vtype) return o;
      const plain = f.word === 'between' ? o : { ...o, quant: undefined, test: undefined };
      return fixed(await this.beside(plain, scope), o);
    };
    return { ...f, object: await found(f.object), ...(f.and ? { and: await found(f.and) } : {}) };
  }

  /**
   * The members that stand to one of the things a relation is to, asked of the whole set at once
   * where the adapter can; undefined when each has to be asked (a how-many word, another relation).
   */
  async standing(set: N[], f: Filter | Claim, type?: string): Promise<N[] | undefined> {
    if (f.kind !== 'couple' || !this.a.standing) return undefined;
    const to = f.object as Operand | Fixed<N>;
    if (to.kind !== 'fixed' || !to.by || (to.by.kind === 'thing' && quantityIn(to.by))) return undefined;
    const hit = await this.a.standing(set, f.word, to.nodes, sidesOf(type, to.by));
    if (!hit || !f.not) return hit;
    const standing = new Set(hit);
    return set.filter((n) => !standing.has(n));
  }

  /** Whether a member holds: yes, no, or why it could not be compared (blank, or unreadable). */
  async tryHolds<T>(n: T, test: (n: T) => Promise<boolean>): Promise<boolean | PbError> {
    try {
      return await test(n);
    } catch (e) {
      if (!isNotComparable(e)) throw e;
      return e as PbError;
    }
  }

  /**
   * The members a test keeps. A member whose comparison cannot be made is left out: a blank one
   * (N/A, null, empty) quietly, any other with a warning in the run log. When not one could be
   * compared (one with nothing to compare, as a header Row has no Cell, is no answer), the set itself
   * cannot be told: the step fails saying so, since a search never finds nothing by misreading, and
   * where the set is what one member of another holds (the Cells of a Row), that member is the one
   * left out.
   */
  async keep<T>(set: T[], test: (n: T) => Promise<boolean>): Promise<T[]> {
    const out: T[] = [];
    const off: PbError[] = [];
    let told = false;
    for (const n of set) {
      const before = this.#answered;
      const r = await this.tryHolds(n, test);
      if (typeof r === 'boolean' && this.#answered > before) told = true;
      if (r === true) out.push(n);
      else if (r !== false) {
        off.push(r);
        // What a set inside it was left out for has been said.
        if (!isBlankValue(r) && !(r instanceof NoneCompared)) this.warn(`left out: ${r.message}`);
      }
    }
    if (off.length && !out.length && !told) throw new NoneCompared(off);
    return out;
  }

  /**
   * Is the owner itself of a type? An element is of an element type (nothing is searched for); a
   * value, a data element's too, is of a value type.
   */
  async ofType(it: Item<N>, type: string): Promise<boolean> {
    if (isKindOfValue(type)) {
      if ('value' in it) return !it.none && isOf(it.value, type);
      if (it.node instanceof DataNode) return isOf(it.node.value, type);
      throw thingIsNoValue(type);
    }
    return 'node' in it && !!(await this.a.isType?.(it.node, type));
  }

  /**
   * One answer per item of an object that names a kind of value (`a number`, `a number that is
   * greater than 9`): one of that kind stands there and is as the line says. Other items compare
   * as usual.
   */
  async kindResults(
    word: string,
    have: unknown,
    object: Value | ValueList,
    how: CompareOptions,
    scope?: N,
    lost?: Lost,
  ): Promise<boolean[]> {
    const holds = async (x: Operand): Promise<boolean | undefined> => {
      if (x.kind !== 'value') {
        const wants = await this.wants(word, x, scope, lost);
        return wants.length
          ? this.objectHolds(
              x,
              wants.map((w) => this.answer(() => compare(word, have, w, how))),
            )
          : undefined;
      }
      if (x.quote !== 'kind') return this.answer(() => compare(word, have, plainValue(x, this.a, word), how));
      const found = this.answer(() => kindsHeld(word, have, x.text));
      if (!x.that) return found.length > 0;
      // What is compared with it is read as it is.
      const said = typedAs(x.that, x.text);
      for (const v of found) if (await this.claim({ value: readAs(v, x.text) }, said)) return true;
      return false;
    };
    const items = object.kind === 'value' ? [object] : object.items;
    return (await Promise.all(items.map(holds))).filter((r) => r !== undefined);
  }

  /**
   * What a comparing word is held against: the values its object gives, a written one never nothing. A
   * thing that is not there gives none, which `lost` hears.
   */
  async wants(word: string, given: Operand | Fixed<N>, scope?: N, lost?: Lost): Promise<unknown[]> {
    const object = await this.filled(given.kind === 'fixed' && given.said ? given.said : given);
    if (object.kind === 'value') {
      const kept = await this.offKept(object, async (read) => ({ value: await read() }));
      if (!kept) return [plainValue(object, this.a, word)];
      return kept.map((x) => ('value' in x ? x.value : undefined));
    }
    if (object.kind === 'list') {
      const out: unknown[] = [];
      for (const x of object.items) out.push(...(await this.wants(word, x, scope, lost)));
      return out;
    }
    const found = await this.set(object, scope);
    // One said with a how-many word, or with `a`, may be none.
    const said = object.kind === 'fixed' ? object.by : object;
    const may =
      (said?.kind === 'thing' || said?.kind === 'found') && (quantityIn(said) || said.article === 'a');
    const missing = found.length ? ((said && rangeOf(said as Operand)) ?? 0) - found.length : 1;
    if (missing > 0 && lost && !may) {
      lost.thing ??= heldName(said);
      lost.n = (lost.n ?? 0) + missing;
    }
    // Held against `a zip-code in …`, any of them will do.
    const any = object.kind === 'fixed' || (object.kind === 'found' && object.article === 'a');
    const out: unknown[] = [];
    // A thing beside a value is what the thing holds (`"Ada Lovelace" contains the "Name" Textbox`).
    const type = said?.kind === 'thing' ? said.type : undefined;
    for (const x of any ? found : this.meant(object, found))
      out.push('node' in x ? await this.holds(x.node, 'is', type) : x.value);
    return out;
  }

  /** What an element holds, as a word compares it with a value. */
  async holds(n: N, word: string, type?: string): Promise<unknown> {
    return this.a.holds ? this.a.holds(n, word, type) : this.a.text(n);
  }

  /** Each way what a word asks of an element's words is asked of it; a word that puts values in order asks what it holds. */
  private async ways(n: N, word: string, type?: string): Promise<unknown[]> {
    const ofWords = word === 'is' || !!TEXT_WORDS[word];
    return (ofWords && this.a.says?.(n, word, type)) || [await this.holds(n, word, type)];
  }

  /** What an element says, as a failure of a claim of its words shows it: the way it is read that says so, else its words. */
  private async shownOf(n: N, c: Claim, type?: string): Promise<unknown> {
    if (c.kind !== 'couple') return this.a.text(n);
    const object = c.object.kind === 'list' ? { ...c.object, how: { word: 'any' as const } } : c.object;
    const said: Claim = { ...c, not: false, object };
    for (const way of await this.ways(n, c.is ? 'is' : c.word, type))
      if ((await this.tryHolds(way, (value) => this.claim({ value }, said, undefined, type))) === true)
        return way;
    return this.a.text(n);
  }

  /** How many a set has to be done on at least where it is acted on: as many as its number says, and one of any other. */
  leastDone(o: Operand): number {
    const how = isNoun(o) ? quantityIn(o) : undefined;
    return how ? howManyTaken(how, this.countNumber(how.n)).atLeast : (rangeOf(o) ?? 1);
  }

  /** The number a count names: written, or a template filled in now. */
  countNumber(n: unknown): number {
    if (n === undefined) return 0;
    return typeof n === 'number' ? n : Number(plainValue(n as Value, this.a));
  }

  /**
   * Whether a claim holds, by what each value its object gives came to. One of a list that is not there could
   * be like it or not: where that would decide it (a list joined by `and`, `none of (…)`), it does not hold,
   * and `lost` hears where the others decide it (`decided`).
   */
  objectHolds(o: Operand | Fixed<N>, results: boolean[], lost: Lost = {}): boolean {
    const { n } = lost;
    if (n) {
      const [first, ...more] = Array.from({ length: n + 1 }, (_, like) =>
        this.objectHolds(o, [...results, ...Array.from({ length: n }, (_, k) => k < like)]),
      );
      lost.decided = more.every((r) => r === first);
      return lost.decided && !!first;
    }
    const how = isNoun(o) ? quantityIn(o) : undefined;
    const passed = results.filter(Boolean).length;
    if (how) return howManyHolds(how, passed, results.length, this.countNumber(how.n));
    if (o.kind === 'fixed' || !isNoun(o)) return listHolds(o, results);
    return passed > 0 && (!o.plural || passed === results.length);
  }

  emptyEvery(name: string, why?: string): void {
    const how = this.opts.emptyEvery ?? 'fail';
    const msg = `every ${name}: none was found, and every needs at least one`;
    if (how === 'fail')
      throw new PbError('E_NOT_FOUND', msg, {
        possibleCause: `this may be because ${why ?? `nothing matched yet (any ${name} allows none; the empty-set setting can lower this)`}`,
      });
    if (how === 'warn') this.warn(msg);
  }

  /**
   * A claim about something read off a thing or a value. What it is called is the finder's to say:
   * the adapter is asked which elements answer to the words, the way the words in front of a type
   * ask, so what a type is found by is the one place that decides. Anything else is read, and the
   * claim is made of what was read; so is a name held against an empty text, which finds nothing.
   */
  async partHolds(it: Item<N>, f: PartFilter, scope?: N, type?: string): Promise<boolean> {
    const said = 'node' in it ? saysName(f) : undefined;
    if (said && 'node' in it && !said.names.some((name) => this.isEmpty(name))) {
      const res: boolean[] = [];
      for (const name of said.names) {
        let hit = false;
        const found = await this.a.find(type, {
          ...this.calledBy(said, name),
          ...(scope !== undefined ? { within: scope } : {}),
        });
        for (const m of found) if (await this.a.same(m, it.node)) hit = true;
        res.push(hit);
      }
      return listHolds(said.object, res) !== !!f.claim.not;
    }
    let cur = it;
    let as: string | undefined;
    for (const vtype of f.read) {
      if ('none' in cur && cur.none) break;
      // Nothing more can be read of one that could be two.
      if ('doubt' in cur && cur.doubt) throw cur.doubt;
      cur = await this.readItem(cur, vtype, type, orNone, as);
      const m = readsMember(vtype);
      const kind = m ? this.memberKind(m.member, type) : vtype;
      as = comparedAs(kind);
    }
    return this.claim(cur, as ? typedAs(f.claim, as) : f.claim, scope, type);
  }

  /**
   * A list by itself (a Dropdown's options) against what a word holds: to be these, all of them in
   * this order, or to contain them, in any. Values joined by `and` are one list; any other joining
   * asks each on its own.
   */
  async listed(
    have: unknown[],
    c: Extract<Claim, { kind: 'couple' }>,
    scope?: N,
    type?: string,
    lost?: Lost,
  ): Promise<boolean> {
    const word = c.is ? 'equals' : c.word;
    if (word !== 'equals' && word !== 'contains')
      throw new PbError('E_INPUT', `a list is not compared by "${word}"`, {
        possibleCause:
          'this may be because its items are meant: a list is some values, or contains them (the "Colour" Dropdown\'s options contain "Blue")',
      });
    const whole = word === 'equals';
    const how = this.compareOpts(c.object, type);
    const same = (x: unknown, want: unknown) => this.answer(() => compare('equals', x, want, how));
    const holds = async (o: Operand): Promise<boolean | undefined> => {
      if (o.kind === 'list' && !(whole && o.by === 'and' && !o.how)) {
        const each = await Promise.all(o.items.map(holds));
        const known = each.filter((r) => r !== undefined);
        const held: Lost = { n: each.length - known.length };
        const r = this.objectHolds(o, known, held);
        if (o === c.object && lost) lost.decided = held.decided;
        return r;
      }
      if (o.kind === 'value' && o.quote === 'kind') {
        const of = have.filter((x) => kindsHeld('equals', x, o.text).length > 0);
        return whole ? have.length > 0 && of.length === have.length : of.length > 0;
      }
      const gone: Lost = {};
      const wants = (await this.wants(word, o, scope, gone)).flat();
      if (gone.thing) {
        if (lost) lost.thing ??= gone.thing;
        return undefined;
      }
      if (whole) return wants.length === have.length && wants.every((w, i) => same(have[i], w));
      return wants.length > 0 && wants.every((w) => have.some((x) => same(x, w)));
    };
    return !!(await holds(c.object));
  }

  /** has a value: unset, null and empty text are no value; 0, false and spaces are values. */
  async valued(it: Item<N>, type?: string): Promise<boolean> {
    if ('node' in it)
      return this.a.hasValue ? this.a.hasValue(it.node, type) : (await this.a.text(it.node)) !== '';
    return ![undefined, null, ''].includes(standsFor(it.value) as string);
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
    if (f.kind === 'state') return (await this.a.state(n, f.state, type)) !== !!f.not;
    if (f.kind === 'type') return (await this.ofType({ node: n }, f.type)) !== !!f.not;
    if (f.kind === 'valued') return (await this.valued({ node: n }, type)) !== !!f.not;
    if (f.kind === 'part') return (await this.partHolds({ node: n }, f, scope, type)) !== !!f.not;
    const lost: Lost = {};
    const r = await this.couple(n, f.word, f.object, f.and, scope, type, lost);
    if (lost.thing && !r && !lost.decided) {
      this.lostIn ??= lost.thing;
      return false;
    }
    return r !== !!f.not;
  }

  /** Whether a name is written as an empty text, or its reference holds one. */
  private isEmpty(name: Value): boolean {
    const x = name.quote === 'regex' ? undefined : plainValue(name, this.a);
    return x !== undefined && x !== null && !textOf(x).trim();
  }

  /**
   * What a filter says a thing is called, for the finder: by the line's word, and the modifier it writes or
   * the one in force. A pattern in front of a type only names it, as words there do.
   */
  calledBy(by: { word: string; front?: true }, name: Value): { name: Value; how?: string } {
    if (by.front) return { name };
    const modifier = name.modifier ?? this.opts.modifier;
    return { name: { ...name, ...(modifier ? { modifier } : {}) }, how: by.word };
  }

  /** How a comparison against this object is made: its modifier, the type and the profiles. */
  compareOpts(object: Operand | Fixed<N>, type?: string): CompareOptions {
    const adverb = (o: Operand): string | undefined =>
      o.kind === 'list'
        ? o.items.map(adverb).find(Boolean)
        : o.kind === 'it' || o.kind === 'words'
          ? undefined
          : o.modifier;
    const by = object.kind === 'fixed' ? object.by : object;
    const mod = by && adverb(by);
    const first =
      object.kind === 'value'
        ? object
        : object.kind === 'list'
          ? (object.items.find((x) => x.kind === 'value') as Value | undefined)
          : undefined;
    const said = object.kind === 'sum' ? object : first;
    return {
      ...(mod || this.opts.modifier ? { adverb: mod ?? this.opts.modifier } : {}),
      at: { ...(type ? { type } : {}), ...(this.opts.profiles ? { profiles: this.opts.profiles } : {}) },
      ...(comparedAs(first?.vtype) ? { as: first!.vtype } : {}),
      ...(said?.margin !== undefined ? { margin: said.margin } : {}),
      ...(said?.about ? { about: true } : {}),
      ...(object.kind === 'value'
        ? { called: object.quote === 'template' ? `{{${object.text}}}` : `"${object.text}"` }
        : {}),
      because: (why) => {
        this.#because ??= why;
      },
    };
  }

  /** Is what was read between two values, the ends included? One end that is not there answers no. */
  async within(
    have: unknown,
    from: Operand,
    to: Operand,
    scope?: N,
    type?: string,
    as?: string,
    lost?: Lost,
  ): Promise<boolean> {
    const [[low], [high]] = [
      await this.wants('between', from, scope, lost),
      await this.wants('between', to, scope, lost),
    ];
    const how = { ...(as ? { as } : {}), ...this.compareOpts(from, type) };
    return this.answer(() => low !== undefined && high !== undefined && between(have, low, high, how));
  }

  /** Of a thing the line gives no type (`it`), the one it is of that says a comparing word its own way. */
  async typeSaying(n: N, word: string): Promise<string | undefined> {
    for (const type of typesSaying(word, this.opts.profiles)) if (await this.a.isType?.(n, type)) return type;
    return undefined;
  }

  async couple(
    n: N,
    word: string,
    object: Operand | Fixed<N>,
    and: Operand | undefined,
    scope?: N,
    type?: string,
    lost?: Lost,
  ): Promise<boolean> {
    const ask = this.#asks.get(object);
    if (ask) return ask(n, lost);
    if (object.kind === 'list' && object.items.some((x) => x.kind !== 'value' || this.#asks.has(x))) {
      const parts = await Promise.all(
        object.items.map(async (x) => {
          const gone: Lost = {};
          const r = await this.couple(n, word, x, undefined, scope, type, gone);
          if (!gone.thing || r) return r;
          if (lost) lost.thing ??= gone.thing;
          return undefined;
        }),
      );
      const known = parts.filter((r) => r !== undefined);
      const held: Lost = { n: parts.length - known.length };
      const r = this.objectHolds(object, known, held);
      if (lost) lost.decided = held.decided;
      return r;
    }
    if (word === 'between' && object.kind !== 'fixed' && isValue(object) && and && isValue(and))
      return this.within(await this.holds(n, word, type), object, and, scope, type, undefined, lost);
    // A value read off a thing is a text to hold against, and no thing to look for in this one.
    if (object.kind === 'list' || (object.kind !== 'fixed' && isValue(object)))
      return (await this.asked(word, object, scope, type ?? (await this.typeSaying(n, word)), lost))(
        ...(await this.ways(n, word, type)),
      );
    if (word === 'with' || word === 'contains') {
      // Looking inside the candidate: the quantifier or a count says how many must pass.
      if (object.kind === 'fixed') {
        for (const m of object.nodes) if (await this.a.relate(m, 'in', n)) return true;
        const kept = object.said?.text;
        if (kept !== undefined)
          this.#because ??= () =>
            object.nodes.length
              ? `{{${kept}}} itself is looked for; {{${kept}.text}} is its words`
              : `{{${kept}}} is there no more`;
        return false;
      }
      // What `it` stands for: an element that is inside the candidate, or a value that stands in its text.
      if (object.kind !== 'thing') {
        for (const x of await this.set(object, scope))
          if ('node' in x && (await this.a.relate(x.node, 'in', n))) return true;
          else if ('value' in x) {
            const how = this.compareOpts(object, type);
            const has = (have: unknown) => this.answer(() => compare('contains', have, x.value, how));
            if (wayThat(await this.ways(n, word, type), has)) return true;
          }
        return false;
      }
      let inner = await this.nodes(
        { ...object, quant: undefined, test: undefined, count: undefined },
        n,
        true,
      );
      // Nothing holds one of its own type by being it (a Text is in whatever else says its words).
      if (object.type === type) inner = await this.keep(inner, async (m) => !(await this.a.same(m, n)));
      // One that says where it is was looked for all over that place.
      if (object.elsewhere) inner = await this.keep(inner, async (m) => this.a.relate(m, 'in', n));
      const test = object.test && (await this.placedAt(object.test, false));
      const passes = async (m: N) => (test ? this.claim({ node: m }, test) : true);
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
      return howManyHolds(how, passed, inner.length, this.countNumber(how.n));
    }
    // A relation to things found on their own (in, of, near, before, after, between...).
    const others =
      object.kind === 'fixed'
        ? object.nodes
        : object.kind === 'thing'
          ? await this.beside({ ...object, quant: undefined, test: undefined }, scope)
          : (await this.set(object, scope)).flatMap((x) => ('node' in x ? [x.node] : []));
    const said = object.kind === 'fixed' ? object.by : object.kind === 'thing' ? object : undefined;
    const sides = sidesOf(type, said ?? object);
    const rel = async (o: N) => word !== 'between' && this.a.relate(n, word, o, sides);
    if (word === 'between') {
      const ends = object.kind === 'thing' ? await this.beside(object, scope) : others;
      const to = and as Operand | Fixed<N> | undefined;
      const after =
        to?.kind === 'fixed' ? to.nodes : to?.kind === 'thing' ? await this.beside(to, scope) : [];
      for (const x of ends)
        if (await this.a.relate(n, 'after', x))
          for (const y of after) if (await this.a.relate(n, 'before', y)) return true;
      return false;
    }
    const how = said?.kind === 'thing' ? quantityIn(said) : undefined;
    if (!how) {
      for (const o of others) if (await rel(o)) return true;
      return false;
    }
    let related = 0;
    for (const o of others) if (await rel(o)) related++;
    return howManyHolds(how, related, others.length, this.countNumber(how.n));
  }

  /** Does one member pass a claim? */
  async claim(given: Item<N>, c: Claim, scope?: N, type?: string): Promise<boolean> {
    // A value is asked as it is used, without what `mask` or `raw` put round it; claims joined take it as it came.
    const it =
      'node' in given || c.kind === 'all' || c.kind === 'any'
        ? given
        : { ...given, value: handedOff(given.value) };
    let r: boolean;
    // None of the type it is read as: it is not the same as any value of it, and nothing else can be asked.
    const none = 'none' in it ? it.none : undefined;
    if (none && !['all', 'any', 'type', 'exists'].includes(c.kind)) {
      if (c.kind !== 'couple' || !(c.is || c.word === 'equals')) throw none;
      this.#because ??= () => none.message;
      return this.answer(() => !!c.not);
    }
    // It could be two of the type it is read as: only a comparison of its value can be the same for both.
    const doubt = 'doubt' in it ? it.doubt : undefined;
    const typed = 'as' in it && it.as ? { as: it.as } : {};
    const lost: Lost = {};
    if (doubt && !['all', 'any'].includes(c.kind)) {
      const as = c.kind === 'couple' && comparesAmounts(c) ? this.compareOpts(c.object, type) : undefined;
      if (!as || (as.as && as.as !== typed.as)) throw doubt;
    }
    switch (c.kind) {
      case 'all':
      case 'any':
        // Left to right, and no further than the answer: a claim not reached is not asked.
        r = c.kind === 'all';
        for (const x of c.items)
          if ((await this.claim(it, x, scope, type)) !== r) {
            r = !r;
            break;
          }
        break;
      case 'exists':
        r = true;
        break;
      case 'state':
        if ('node' in it) r = await this.a.state(it.node, c.state, type);
        else r = valueState(it.value, c.state, this.a.truth);
        break;
      case 'type':
        r = await this.ofType(it, c.type);
        break;
      case 'valued':
        r = await this.valued(it, type);
        break;
      case 'part':
        r = await this.partHolds(it, c, scope, type);
        break;
      case 'same': {
        const held = { ...typed, ...this.compareOpts(c.object, type) };
        if ('value' in it) {
          // A value is no thing: it is what the thing holds (`{{price}} is the 2nd Cell`).
          if (it.several) {
            const said: Claim = { kind: 'couple', word: 'equals', object: c.object };
            r = await this.listed(it.value as unknown[], said, scope, type, lost);
          } else {
            const wants = await this.wants('is', c.object, scope, lost);
            r = this.objectHolds(c.object, this.each('is', [it.value], wants, held, c.object), lost);
          }
          break;
        }
        // is the …: the element the description finds. A list may hold a value beside a thing, and the
        // value is what this one holds.
        const found = await this.set(c.object, scope);
        const nodes = c.object.kind === 'list' ? found : found.filter((x) => 'node' in x);
        const isOne = async (x: Item<N> | undefined): Promise<boolean> => {
          if (!x) return false;
          if ('node' in x) return this.a.same(it.node, x.node);
          const holds = await this.holds(it.node, 'is', type);
          return this.answer(() => compare('is', holds, x.value, held));
        };
        // One of several things (`is none of the Rows`, `is any of (the "A" Button and the "B" Button)`):
        // asked of each, and the how-many word says how many it must be.
        const how = c.object.kind === 'thing' ? quantityIn(c.object) : undefined;
        if (how || c.object.kind === 'list') {
          const each = await Promise.all(nodes.map(isOne));
          r = how
            ? howManyHolds(how, each.filter(Boolean).length, each.length, this.countNumber(how.n))
            : listHolds(c.object, each);
          break;
        }
        r = await isOne(this.meant(c.object, nodes)[0]);
        break;
      }
      case 'couple':
        if ('node' in it)
          r = await this.couple(it.node, c.is ? 'is' : c.word, c.object, c.and, scope, type, lost);
        else if (it.several && Array.isArray(it.value)) r = await this.listed(it.value, c, scope, type, lost);
        else if (c.word === 'between' && isValue(c.object) && c.and && isValue(c.and))
          r = await this.within(it.value, c.object, c.and, scope, type, it.as, lost);
        else if ((c.object.kind === 'value' || c.object.kind === 'list') && hasKind(c.object)) {
          const by = c.is ? 'is' : c.word;
          const how = this.compareOpts(c.object, type);
          r = this.objectHolds(
            c.object,
            await this.kindResults(by, it.value, c.object, how, scope, lost),
            lost,
          );
        } else {
          const by = c.is ? 'is' : c.word;
          const how = { ...typed, ...this.compareOpts(c.object, type) };
          const wants = await this.wants(by, c.object, scope, lost);
          r = this.objectHolds(c.object, this.each(by, [it.value], wants, how, c.object), lost);
        }
        break;
    }
    if ((c.kind === 'couple' || c.kind === 'same') && this.#compared) this.#compared.not = !!c.not;
    // Held against what is not there, it is neither like it nor unlike it.
    if (lost.thing && !r && !lost.decided) {
      this.#because ??= () => `${lost.thing} is not there`;
      this.lostIn ??= lost.thing;
      return false;
    }
    return r !== !!c.not;
  }

  /** A check of a list whose items are asked one by one: how many of them held says whether it does. */
  async eachAsked(asked: ValueList, said: Claim, scope?: N, stood?: true): Promise<CheckResult<N>> {
    const each: CheckResult<N>[] = [];
    // One that no comparison can be made of, or that could be two of what it names, may count or not.
    const off: PbError[] = [];
    let none: string | undefined;
    // What is read off a thing that is not there might be as said or not (`none of (the "A" Cell text and …)`).
    let gone = 0;
    for (const x of await this.counted(asked)) {
      const r = await this.check(x, said, scope, stood).catch((e) => {
        if (!isNotComparable(e) && (e as PbError).code !== 'E_AMBIGUOUS') throw e;
        off.push(e as PbError);
      });
      if (r) each.push(r);
      if (r && !r.pass && !r.members && isNoun(x)) {
        none ??= noneSaid(x);
        if (isValue(x)) gone++;
      }
    }
    const held = each.filter((r) => r.pass).length;
    const tally = (more: number): boolean =>
      listHolds(
        asked,
        Array.from({ length: each.length + off.length }, (_, k) => k < held + more),
      );
    const told = tally(0);
    if (off.some((_, k) => tally(k + 1) !== told)) throw undecided(off);
    const pass = told && Array.from({ length: gone }, (_, k) => tally(k + 1)).every(Boolean);
    // Where none may hold, those that did not say nothing of why.
    const not = pass || (asked.how?.word === 'no' && !told) ? [] : each.filter((r) => !r.pass);
    const because = not.find((r) => r.because)?.because ?? (not.length ? none : undefined);
    const saw = not.flatMap((r) => r.saw ?? []);
    const compared = not.length === 1 ? not[0].compared : undefined;
    return {
      pass,
      members: each.length + off.length,
      passed: each.filter((r) => r.pass).length,
      held: each.flatMap((r) => r.held),
      ...(because ? { because } : {}),
      ...(saw.length ? { saw } : {}),
      ...(compared ? { compared } : {}),
    };
  }

  /**
   * A check: every passes when all members pass (empty: the setting, fail by
   * default), any when at least one does (false on empty), no when none does (true on empty). With
   * no quantifier, `the X` is asked of the one it names, and `a X` passes when one does; a plural or
   * a count passes when all do. That `the X` is not there, or does not show, holds when no X does.
   * Where it asks how what is asked `stood`, a reference is the thing it names.
   */
  async check(asked: Operand, said: Claim, scope?: N, stood?: true): Promise<CheckResult<N>> {
    // Each of a list is asked by itself: one that is not there is not left out, and one may say how many of its
    // own are meant (`no "Error" Text and no Warning`).
    asked = this.eachThing(asked);
    if (asked.kind === 'list') return this.eachAsked(asked, said, scope, stood);
    // A claim only a thing answers is made of the element a reference names; that it is not there, or
    // does not show, of that very element.
    const given = againstEach(await this.placedAt(said, false));
    const ofThing = stood || asksThing(said) || this.holdsKept(given);
    if (stood) asked = await this.offThing(asked);
    const about = ofThing ? await this.thingOf(asked, this.ofPresence(said)) : await this.filled(asked);
    if (asksThing(said) && said.kind !== 'exists') this.noNothing(about);
    const kept = (about as Operand | Fixed<N>).kind === 'fixed' ? (about as unknown as Fixed<N>) : undefined;
    const subject: Operand = kept?.by ?? about;
    // A subject read as a value type compares as that type: a value written on the other side with
    // no type of its own is read the same way (`the "Total" Text money is about 10`).
    const sv = this.kindOf(subject);
    const readsAs =
      subject.kind === 'thing' || subject.kind === 'value' || subject.kind === 'of'
        ? subject.vtype
        : undefined;
    const claim = sv ? typedAs(given, sv) : given;
    // The subject's how-many word (quantity.ts): a wrapping word or a count. It is taken off before
    // the members are found, and then says how many of them must pass.
    const how = isNoun(subject) ? quantityIn(subject) : undefined;
    const quant = how?.row.shape === 'wrap' ? (subject as Thing | FoundValue).quant : undefined;
    const inner = isNoun(subject) && how ? { ...subject, quant: undefined, count: undefined } : subject;
    // A type word says how the thing is read where a value is compared. A state only elements have
    // (visible, checked), and `is the …`, are asked of the elements themselves:
    // `the Textbox label matching /Name|Email/ is visible`.
    const ofElements =
      inner.kind === 'thing' &&
      !!inner.vtype &&
      !isCount(inner.vtype) &&
      ((claim.kind === 'state' && !ofValues(claim.state)) || claim.kind === 'same');
    this.#notThere = undefined;
    this.lostIn = undefined;
    this.#without = [];
    let found: Item<N>[] = ofElements
      ? (await this.nodes(inner as Thing, scope)).map((node) => ({ node }))
      : await this.set(kept ?? inner, scope, true);
    if (!found.length && inner.kind === 'thing' && ofSaying(claim, !!inner.vtype))
      found = await this.saidLast(inner, orNone);
    /** Where nothing is as described, the thing that the description is held against, which is not there. */
    const lostIn = found.length ? undefined : (this.lostIn as string | undefined);
    this.#because = undefined;
    // `it` is all the phrase before was on: each is asked, one that is gone as a thing that is not there is.
    const its = ofIt(subject);
    // Of one in every one of several, each is asked, and one that has none there is as one that is gone.
    const every = inEvery(subject);
    const without = every && !how && found.length ? this.#without : [];
    const gone = its ? (this.a.gone?.() ?? 0) : without.length;
    const goneSo = this.ofGone(claim) ? gone : 0;
    const each = eachNamed(subject);
    const absent = (meansOne(subject) || (each && !isPlural(subject))) && this.ofAbsence(claim);
    // Of a group (`(the 2nd Row or the 3rd Row) containing "Zed"`), where none is as said, none is there.
    const noneSo =
      !found.length && subject.kind === 'thing' && !!subject.among && !how && this.ofAbsence(claim);
    // `a` in a check is any one that is as the check says.
    const members =
      absent || (meansOne(subject) && subject.article === 'a') ? found : this.meant(subject, found);
    // A range names so many (`the first 2 Rows`): a claim of fewer holds only where it is that they are not there.
    const range = isCount(readsAs) ? undefined : rangeOf(subject.kind === 'of' ? subject.inside : subject);
    const few = range && members.length < range && !this.ofGone(claim) ? range : 0;
    if (claim.kind === 'exists' && !how) {
      // What is not there reads as nothing: an attribute nothing sets, a cookie never kept, a name nothing was saved as.
      const names = readsMember(readsAs) || (subject.kind === 'value' && subject.quote === 'template');
      const there = members.filter((m) => 'node' in m || !names || m.value !== undefined);
      const pass = claim.not ? !there.length : there.length > 0 && !gone && !few;
      const held = claim.not ? [] : there;
      const lacks = !pass && !there.length && members.length > 0;
      if (pass) this.lookedBy(subject, lostIn, !there.length);
      return {
        pass,
        members: there.length && (few || there.length + without.length),
        passed: held.length,
        held,
        ...(!pass && without.length ? { because: without[0] } : {}),
        ...(lostIn ? { lostIn } : {}),
        ...(lacks ? { lacks: true as const } : {}),
      };
    }
    const held: Item<N>[] = [];
    // A kept thing is asked as what it is, as `it` is, whatever type it was found by.
    const type = subject.kind === 'thing' && !kept ? subject.type : undefined;
    const once = members.length > 1 ? await this.foundOnce(claim, scope) : claim;
    const nodes = members.flatMap((m) => ('node' in m ? [m.node] : []));
    // How many of them say so, or hold what is said: one whose words run over others in it is one too (the
    // Text `Total 40`, the one round a Link), and stands for those.
    const howMany = how && how.row.word !== 'every' && inner.kind === 'thing' && !readsAs;
    const say = howMany && this.a.nests?.(type) ? innerFilters(claim) : undefined;
    const stand =
      howMany && say
        ? await this.nodes({ ...inner, filters: [...inner.filters, ...say] }, scope, true)
        : nodes.length === members.length
          ? await this.standing(nodes, once, type)
          : undefined;
    // Members that no comparison can be made of: each may count or not.
    const off: PbError[] = [];
    /** What was compared of the first it holds for, and of the first it does not. */
    const told: { held?: Compared; not?: Compared } = {};
    if (stand) held.push(...stand.map((node) => ({ node })));
    else
      for (const m of members) {
        this.#compared = undefined;
        const r = await this.tryHolds(m, (x) => this.claim(x, once, scope, type));
        if (r === true) held.push(m);
        else if (r) off.push(r);
        if (typeof r === 'boolean') told[r ? 'held' : 'not'] ??= this.#compared as Compared | undefined;
      }
    const passed = held.length + goneSo;
    const n = members.length + gone;
    let empty: CheckResult<N>['empty'];
    // A quantifier a project or profile defines its own way: its tally decides.
    const own = quant ? this.quantifier(quant, type) : undefined;
    const tally = (passed: number): boolean =>
      own?.check
        ? own.check(passed, n)
        : how
          ? howManyHolds(how, passed, n, this.countNumber(how.n))
          : absent || each || every || isPlural(subject) || its
            ? (absent || noneSo || n > 0) && passed === n
            : noneSo || passed > 0;
    let pass: boolean;
    if (!own?.check && how?.row.word === 'every' && !n) {
      // every on nothing: the one setting (fail by default), for checks, actions and loops alike.
      const onNone = this.opts.emptyEvery ?? 'fail';
      empty = onNone;
      pass = onNone !== 'fail';
      if (onNone === 'warn') this.warn(`every ${nounName(subject as Thing | FoundValue)}: none was found`);
    } else {
      pass = !few && tally(passed);
      // A check stops only where what cannot be compared would decide it.
      if (!few && off.some((_, k) => tally(passed + k + 1) !== pass)) throw undecided(off);
    }
    const because = pass
      ? undefined
      : ((this.#because as (() => string) | undefined)?.() ??
        (gone > goneSo && tally(n) ? (without[0] ?? goneSaid(gone, n)) : undefined) ??
        (few && n ? `only ${n} of ${few} ${n > 1 ? 'are' : 'is'} there` : undefined) ??
        (kept && !kept.nodes.length && asked.kind === 'value'
          ? `{{${asked.text}}} is there no more`
          : undefined));
    // `no email in the "Contact" Section` is so of a page with no such Section, and its name may be wrong.
    const nowhere = this.#notThere as Thing | undefined;
    if (pass && subject.kind === 'found' && nowhere)
      this.warn(
        `no ${foundName(subject)} was found because nothing was there to look in: no ${nounName(nowhere)}`,
      );
    if (pass) this.lookedBy(subject, lostIn, !members.length);
    // Those it does not hold of say why; where fewer would have to hold (`no`, `at most 2`), those it holds of.
    const tooMany = !pass && passed > 0 && !empty && tally(0);
    const saw: unknown[] = [];
    for (const m of pass ? [] : members)
      if (held.includes(m) !== tooMany) continue;
      else if ('value' in m) saw.push(...(m.none ? [] : [m.value]));
      else if (!stand && saw.length < SAW && asksWords(claim))
        saw.push(await this.shownOf(m.node, claim, type));
    return {
      pass,
      members: n && (few || n),
      passed,
      held,
      ...(empty ? { empty } : {}),
      ...(because ? { because } : {}),
      ...(lostIn ? { lostIn } : {}),
      ...(saw.length ? { saw } : {}),
      ...(!pass && tooMany && told.held ? { compared: { ...told.held, not: !told.held.not } } : {}),
      ...(!pass && !tooMany && told.not ? { compared: told.not } : {}),
    };
  }

  /**
   * A check that holds since nothing is as described, where the description is held against what is not there
   * (its name may be wrong), or `none` can be so, in several places at once.
   */
  private lookedBy(o: Operand, lostIn?: string, none = false): void {
    if (!isNoun(o)) return;
    const why = lostIn ? `${lostIn} is not there` : none ? inAllAtOnce(o) : undefined;
    if (why) this.warn(`no ${nounName(o)} is as described, and ${why}`);
  }

  /** Whether what takes several things takes all of them, or the first there is: the joiner says, or `all of` and `any of`. */
  takesEvery(o: ValueList): boolean {
    const how = quantityOf(o.how?.word ?? (o.by === 'or' ? 'any' : 'every'));
    if (how?.word !== 'every' && how?.word !== 'any')
      throw new PbError(
        'E_INPUT',
        `"${how?.word === 'no' ? 'none' : o.how!.word} of (…)" goes with a check, not with an action`,
        {
          possibleCause:
            'this may be because it says how many of them a check holds for; an action names what it acts on, all of them (and) or the first there is (or)',
        },
      );
    return how.word === 'every';
  }

  /**
   * What an action takes of several things, each as it says itself (`no "A" Button and 2 "B" Buttons`): all
   * of them, or, joined by `or`, the first there is. One that is not there yet leaves none, to be waited for;
   * of what one name holds, what is gone is left out while others are there, as of `them`.
   */
  private async ofSeveral(
    o: ValueList,
    scope?: N,
    asked = false,
    acts = false,
  ): ReturnType<Evaluator<N>['targets']> {
    const every = this.takesEvery(o);
    const items: Item<N>[] = [];
    let idle: 'no' | 'empty' | undefined;
    let late = false;
    const gone: string[] = [];
    const all = await this.counted(o);
    for (const [k, x] of (await this.heldNow(all)).entries()) {
      const was = all[k]!;
      const got = await this.targets(x as Operand, scope, asked, acts).catch((e) => {
        if (every || (e as PbError).code !== 'E_NOT_FOUND') throw e;
        return { items: [], noAction: undefined };
      });
      if (!every && got.items.length) return got;
      items.push(...got.items);
      if (got.noAction) idle ??= got.noAction;
      else if (!got.items.length && was.kind === 'value' && was.filled) gone.push(`{{${was.text}}}`);
      else late ||= !got.items.length;
    }
    if (gone.length && !items.length && !late) throw nothingLeft(gone);
    if (late) return { items: [] };
    if (gone.length) this.warn(`${gone.join(', ')} gone; left out`);
    return items.length || !idle ? { items } : { items, noAction: idle };
  }

  /**
   * What an action acts on: every and any act on each member; on an empty set every
   * fails (the setting), any does nothing; no acts on nothing (the "no action" label). `asked`: as for `set`;
   * `acts`: for a word that acts, which takes no plural alone.
   */
  async targets(
    given: Operand,
    scope?: N,
    asked = false,
    acts = false,
  ): Promise<{ items: Item<N>[]; noAction?: 'no' | 'empty' }> {
    const meant = this.eachThing(given);
    if (meant.kind === 'list') return this.ofSeveral(meant, scope, asked, acts);
    const o = await this.thingOf(meant);
    this.noNothing(o);
    this.lostIn = undefined;
    const quant = isNoun(o) ? o.quant : undefined;
    const own = quant ? this.quantifier(quant, o.kind === 'thing' ? o.type : undefined) : undefined;
    if (own?.act) {
      const inner = isNoun(o) ? { ...o, quant: undefined } : o;
      const items = own.act(await this.set(inner, scope, asked));
      return items.length ? { items } : { items, noAction: quant === 'no' ? 'no' : 'empty' };
    }
    // The how-many word says what an action takes (quantity.ts): how many there must be at least,
    // how many are taken at most, in page order. A loop takes the same (for 3 Buttons).
    const how = isNoun(o) ? quantityIn(o) : undefined;
    if (!how) {
      const items = this.meant(o, await this.set(o, scope, asked));
      refuseShort(o, items.length);
      if (acts) refusePlural(o, items.length);
      // Of a group joined by `or`, the first that is as said.
      const one = o.kind === 'thing' && !!o.among && !eachNamed(o);
      return { items: one ? items.slice(0, 1) : items };
    }
    const th = o as Thing | FoundValue;
    const name = nounName(th);
    // A word the table does not offer where a word acts (some): "at least one of them" names none.
    if (!how.row.act)
      throw new PbError('E_INPUT', `"${how.row.word}" does not say which to act on`, {
        possibleCause: `this may be because ${how.row.word} is a word for checks (at least one passes); an action takes "any" (each one that exists) or "every"`,
      });
    const want = this.countNumber(how.n);
    const take = howManyTaken(how, want);
    if (take.none) return { items: [], noAction: 'no' };
    const items = await this.set({ ...th, quant: undefined, count: undefined }, scope, asked);
    if (how.row.word === 'every') {
      if (!items.length) this.emptyEvery(name, inAllAtOnce(th));
      return { items };
    }
    const { word } = how.row;
    const said = `${word === 'first' ? '' : `${word} `}${how.row.shape === 'count' ? `${want} ` : ''}${name}`;
    if (items.length < take.atLeast)
      throw new PbError('E_NOT_FOUND', `${said}: ${items.length} found, and it needs ${take.atLeast}`, {
        possibleCause:
          'this may be because fewer matched than the step names; "any" takes whatever is there, and "at most" takes up to a number',
      });
    if (take.noMore && take.atMost !== undefined && items.length > take.atMost) {
      const { atMost } = take;
      const most = how.within || word === 'at most' || word === 'fewer than' ? 'at most' : 'exactly';
      // How many there are may still change, and is waited for as a check of it is.
      const code = take.noMore === 'in time' ? 'E_NOT_FOUND' : 'E_INPUT';
      const there = word === 'the only' ? '"the only" says there are' : 'there are to be';
      throw new PbError(code, `${said}: ${items.length} found, and ${there} ${most} ${atMost}`, {
        possibleCause: `this may be because more matched than expected; ${word === 'the only' ? 'a bare count takes' : `"the first ${atMost}" goes to`} the first ones`,
      });
    }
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
  /** It does not hold, and a member is none of the type it was compared as: why. */
  because?: string;
  /** Nothing is as described, and what the description is held against is not there: its name. */
  lostIn?: string;
  /** It does not hold, and values were compared: what was read, for the failure to say. */
  saw?: unknown[];
  /** The comparison that tells why, of the first of them; `not`: it was not to be so. */
  compared?: Compared;
  /** The thing is there, and what is asked of it (an attribute, a cookie) is not. */
  lacks?: true;
}

/** The items a value stands for where a word says how many of them: those of a list; undefined for a value by itself. */
export const itemsHeld = (v: unknown): unknown[] | undefined => (Array.isArray(v) ? v : undefined);

/**
 * How many of a list's items must hold (quantity.ts): the joiner `and` is every one, `or` is at
 * least one, and a how-many word in front (none of, 2 of, at least 2 of) says it outright.
 */
export function listHolds(list: object, results: boolean[]): boolean {
  const { by, how } = list as Partial<Pick<ValueList, 'by' | 'how'>>;
  const row = quantityOf(how?.word ?? (by === 'and' ? 'every' : 'some'));
  const passed = results.filter(Boolean).length;
  return row ? row.holds(passed, results.length, how?.n ?? 0) : passed > 0;
}

/** States of a value: empty (nothing at all), blank (nothing but white space), and what it counts as. */
function valueState(given: unknown, state: string, truth?: (v: unknown) => boolean): boolean {
  const v = standsFor(given);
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
