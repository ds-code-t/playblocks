import { isQueried } from './data.ts';
import { memberRead } from './members.ts';
import { quantityOf } from './quantity.ts';
import type { Slot } from './slot.ts';

/** How many there are of a set, which is one value whatever the set holds. */
export const isCount = (vtype: string | undefined): boolean => vtype === memberRead('count');

/** The how-many words that wrap what they count. Their meaning is one row each in quantity.ts. */
type Quantifier = 'every' | 'some' | 'any' | 'no';
/** The count words before a number: exactly is the default, never written. */
export type CountWord =
  | 'first'
  | 'exactly'
  | 'more than'
  | 'fewer than'
  | 'at least'
  | 'at most'
  | 'the only';

// ---------- the tree ----------

export interface Value {
  kind: 'value';
  /** The text inside its delimiters. */
  text: string;
  /** What stands after a pattern's closing slash (`/abc/i`). */
  flags?: string;
  /**
   * double: a string; single: a value in single quotes, as it is written; number: a plain number;
   * template: {{x}}; regex: /.../;
   * kind: `a number`, any value of the value type named in `text` (the Cell contains a number), as
   * the object of a comparison word.
   */
  quote: 'double' | 'single' | 'number' | 'template' | 'regex' | 'kind';
  /** A kind of value (`quote: 'kind'`): what is said of it (`a number that is greater than 9`). */
  that?: Claim;
  /** A value type after it: "5" number, {{x}} number. */
  vtype?: string;
  /** Value types it is read as first, in order, before `vtype` (`"{{x}}" date text`: date). */
  via?: string[];
  /** A comparison modifier after it, by its adverb: `"x" loosely` (written before the verb in a step). */
  modifier?: string;
  /** A margin written after it, as written (`5 within 1`, `2 hours within 10 minutes`). */
  margin?: string;
  /** Written after `about`: as near as its value type allows. */
  about?: true;
  /** Written in a slot (`'number: {{x}}'`): the kinds of what may fill it. */
  slot?: Slot;
  /** A slot that is filled: what its reference gave, once for each look. */
  filled?: { value: unknown };
  /** Its value type is not written: it is that of what it is held against (`the "Total" Text money is 10`). */
  held?: true;
  /** It is among the words that say which thing is meant, so each reference in it has to find something. */
  names?: true;
}

export interface ValueList {
  kind: 'list';
  /** The joiner between the items: and (every one) or or (at least one). */
  by: 'and' | 'or';
  /**
   * A how-many word in front of the list: none of, 2 of, at least 2 of. It
   * says how many of the items must hold, in place of the joiner; the word is a row of quantity.ts.
   */
  how?: { word: string; n?: number };
  /** Its names that hold a list are the items of it already (`Evaluator.counted`). */
  counted?: true;
  items: Operand[];
}

/** A position: a number counted from the start or the end, with an optional `to` end (a range). */
export interface Position {
  n: number;
  fromEnd?: boolean;
  to?: { n: number; fromEnd?: boolean };
}

export interface Thing {
  kind: 'thing';
  /** every / any / no: wraps the description to its right. */
  quant?: Quantifier;
  /** every Nth: with quant every. */
  nth?: Position;
  /** An ordinal or a range wrapping everything after it. */
  position?: Position;
  /** A count before the type: exactly, more than, fewer than, at least, at most, the only, or a plain number (first); and how far off it may be. */
  count?: { word: CountWord; n: number | Value; within?: number };
  /** States in front (filters before any pick). */
  states: { state: string; not?: boolean }[];
  /** The name: quoted text before the type (its associated text). */
  name?: Value;
  /** The element type, as defined (singular); undefined when only a name is given. */
  type?: string;
  /** Any of these types, where a slot takes several (`'Button/Link: {{x}}'`). */
  oneOf?: string[];
  /**
   * What it is taken from, found first: `it` (`it in the 2nd Row`), or a group in parentheses (`(the 2nd
   * Row) containing "A"`). It has no type or name of its own, and its filters are asked of these alone.
   */
  among?: Operand;
  /** Written as a plural (the whole set). */
  plural?: boolean;
  /** `Cell #2`: picks first. */
  pick?: number;
  /** What it is read as: a value type (`Price number`), or a member read off it (`the Cells' count`, `memberRead`). */
  vtype?: string;
  /** A comparison modifier, by its adverb: how the value read off it is compared (`loosely equals the 1st Cell text`). */
  modifier?: string;
  /** `(the Link containing "Docs")'s "href" attribute`: found by all in the parentheses first, then read; its filters ask nothing of what is read. */
  readAfter?: true;
  /** An in-chain quantifier's own test (`Row with every Cell checked`: checked). */
  test?: Claim;
  filters: Filter[];
  /**
   * Another surface it says it is on (`in the "Alice" Browser`), as the adapter takes it: it is found
   * there, and read there, whatever it is held against. An empty one is where the line itself is.
   */
  elsewhere?: readonly object[];
  /** It is looked for all over the place it is in (`in the Default Context`), also where a thing that names no place is not. */
  everywhere?: boolean;
  /** The article as typed (kept for writing back). */
  article?: string;
  /** The words of the line that name it, kept where its `description` is asked for. */
  said?: string;
  /**
   * The head (states, name, type, pick) as a person typed it into the Workbench's rows: written as
   * it is between the how-many words and the filters, and read by the grammar with the line.
   */
  words?: string;
  /**
   * FoundValue by a named selector of the project's rather than by its type (under
   * the hood): `the @ui.nameBox`, written `@ui.nameBox` here. A query written in the step went
   *: a query belongs in a type's definition.
   */
  query?: string;
}

export type Filter =
  | { kind: 'state'; state: string; not?: boolean }
  /** `that is a Row`: a type check as a filter; nothing is searched for. */
  | { kind: 'type'; type: string; not?: boolean }
  /** `that has a value`, `that has no value`. */
  | { kind: 'valued'; not?: boolean }
  /** A claim about a member of it: `whose label is "Name"`. */
  | PartFilter
  | { kind: 'couple'; word: string; not?: boolean; object: Operand; and?: Operand }
  /**
   * Filters joined by `or`: a candidate passes when one of them does. All
   * that describes one thing is one list with one joiner; `and` is the plain list of filters.
   */
  | { kind: 'any'; items: Filter[]; not?: boolean };

/**
 * A claim about something read off the thing: `whose label is "Name"`, `whose "href" attribute
 * contains "/help"`, `whose total money is greater than 5`. A pattern in front of a type (`the
 * /^Case/ Field`) is one about its name, written back in front (`front`).
 */
export interface PartFilter {
  kind: 'part';
  /** What is read off it, in order: a member (`memberRead`), then the value types it is read as. */
  read: string[];
  claim: Claim;
  /** A pattern typed in front of the type. */
  front?: true;
  not?: boolean;
}

/** What is read off what is inside: a member (`memberRead`) or a value type. */
interface OfWrapper {
  kind: 'of';
  vtype: string;
  /** A comparison modifier, by its adverb, as a thing's. */
  modifier?: string;
  inside: Operand;
}

/**
 * What is found in a text: the values of a kind written in it (`every zip-code in "{{address}}"`), or
 * what a pattern or a text matches (`the first /R-\d+/ Match in …`). How many of them, and which, is
 * said as it is of things.
 */
export interface FoundValue
  extends Pick<Thing, 'quant' | 'nth' | 'position' | 'count' | 'plural' | 'article'> {
  kind: 'found';
  /** What is looked for: a kind of value (`quote: 'kind'`), a pattern, or a text. */
  what: Value;
  /** The text it is looked for in: a value, or what a thing shows. */
  inside: Operand;
  /** What is said of each one found (`every number in "{{t}}" that is greater than 9`). */
  that?: Claim;
  /** A comparison modifier, by its adverb, as a thing's. */
  modifier?: string;
}

/**
 * A value with amounts added to it and taken from it, left to right (`"{{shipped}}" date plus 3 days
 * minus 2 hours`): it is of its left side's kind.
 */
export interface Sum extends Pick<Value, 'modifier' | 'margin' | 'about'> {
  kind: 'sum';
  of: Operand;
  adds: { by: Operand; minus?: true }[];
}

interface ItRef {
  kind: 'it';
  word: 'it' | 'them';
}

/**
 * Words as a person typed them into a piece of the Workbench's rows: written into the line as they
 * are, and read by the grammar when the line is read. Never run: the evaluator refuses it.
 */
interface Words {
  kind: 'words';
  text: string;
}

export type Operand = Thing | FoundValue | Value | Sum | ValueList | OfWrapper | ItRef | Words;

export type Claim =
  | { kind: 'exists'; not?: boolean }
  | { kind: 'state'; state: string; not?: boolean }
  | { kind: 'type'; type: string; not?: boolean }
  /**
   * `has a value`, `has no value`: what the thing holds is not empty. 0, false and spaces are values;
   * unset, null and empty text are not.
   */
  | { kind: 'valued'; not?: boolean }
  /** A claim about a member, as a filter is asked of what it describes. */
  | PartFilter
  /** `is the 2nd checked Row`: the same element as the one found. */
  | { kind: 'same'; object: Operand; not?: boolean }
  /** `is` set: written `is "Open"`: a comparison word of its own, equals by default. */
  | { kind: 'couple'; word: string; not?: boolean; object: Operand; and?: Operand; is?: true }
  /**
   * Claims joined by `and` (all) or `or` (any), or a group of them:
   * `is visible and (checked or enabled)`, `contains "A" and is enabled`.
   */
  | { kind: 'all' | 'any'; items: Claim[]; not?: boolean };

export interface Check {
  subject: Operand;
  claim: Claim;
  /** The claim popped out of the subject's own filters, or `exists` was taken. */
  popped?: 'filter' | 'exists';
  /** It asks how its subject stood: a reference there is the thing it names, not the value kept of it. */
  stood?: true;
}

/** Is the operand a value, however it is come by, and no thing on a page? */
export const isValue = (o: Operand): boolean =>
  o.kind === 'thing' ? !!o.vtype : ['value', 'sum', 'found', 'of'].includes(o.kind);

/** Is the operand several values, all of which are meant (`("a" and "b")`)? */
export const areValues = (o: Operand): boolean =>
  o.kind === 'list' && o.by === 'and' && !o.how && o.items.every(isValue);

/**
 * Does the operand mean one thing (`the Cell`, `a Cell`)? A singular with no word that says how many,
 * and no place that says which.
 */
export const meansOne = (o: Operand): o is Thing | FoundValue =>
  (o.kind === 'thing' || o.kind === 'found') &&
  !o.quant &&
  !o.count &&
  !o.plural &&
  !o.nth &&
  !o.position &&
  (o.kind === 'found' || (o.pick === undefined && !o.among && !isCount(o.vtype)));

/**
 * How many a range says are meant: `the first 2 Rows` are two, from the one place to the other. Undefined for one
 * place, and for a range counted from both ends (`the 2nd to last Rows`), which holds as many as there are.
 */
export const rangeOf = (o: Operand): number | undefined => {
  const p = o.kind === 'thing' || o.kind === 'found' ? o.position : undefined;
  return p?.to && !p.fromEnd === !p.to.fromEnd ? Math.abs(p.n - p.to.n) + 1 : undefined;
};

/**
 * Is it a plural alone (`the Rows`), which says that there are several, and neither how many nor which? One Data
 * and several are written alike, so it says nothing of how many.
 */
export const isPluralAlone = (o: Operand): o is Thing | FoundValue =>
  (o.kind === 'found' || (o.kind === 'thing' && !isQueried(o.type))) &&
  !!o.plural &&
  meansOne({ ...o, plural: undefined });

/** A thing taken from what is named already, all of which it means: each of `them`, or, of a group joined by `or`, one. */
export const eachNamed = (o: Operand): boolean =>
  o.kind === 'thing' && !!o.among && !(o.among.kind === 'list' && o.among.by === 'or' && !o.among.how);

/**
 * Is a claim about the operand one about each `it` stands for: `it` or `them`, some of them (`any of
 * them`), or what is read off them? What is said after them may leave some out.
 */
export function ofIt(o: Operand): boolean {
  if (o.kind === 'thing')
    return !!o.among && ofIt(o.among) && !(o.states.length || o.filters.length || o.position || o.nth);
  if (o.kind === 'of') return !isCount(o.vtype) && ofIt(o.inside);
  return o.kind === 'sum' ? ofIt(o.of) : o.kind === 'it';
}

/** Does the operand mean every one `it` stands for: `it`, `them`, `all of them`? */
export const allOfIt = (o: Operand): boolean =>
  o.kind === 'it' || (o.kind === 'thing' && o.quant === 'every' && !o.vtype && ofIt(o));

/** Is the operand several things (the claim agrees with it)? */
export function isPlural(o: Operand): boolean {
  // What is read off things together (`the Rows' count`) is one value.
  if (o.kind === 'thing') {
    // A how-many word sets the number by its own row (quantity.ts): some Rows are, every Row is.
    if (o.quant) return quantityOf(o.quant)?.noun === 'many';
    if (o.among && !o.count) return !isCount(o.vtype) && isPlural(o.among);
    return !isCount(o.vtype) && (!!o.plural || (o.count !== undefined && o.count.n !== 1));
  }
  if (o.kind === 'found') {
    if (o.quant) return quantityOf(o.quant)?.noun === 'many';
    return !!o.plural || (o.count !== undefined && o.count.n !== 1);
  }
  if (o.kind === 'list') return o.by === 'and';
  // What is read off several is several (`the Rows' prices`), but for how many there are.
  if (o.kind === 'of') return !isCount(o.vtype) && isPlural(o.inside);
  if (o.kind === 'sum') return isPlural(o.of);
  return o.kind === 'it' && o.word === 'them';
}
