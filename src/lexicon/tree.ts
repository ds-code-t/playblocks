import { quantityOf } from './quantity.ts';

/** The how-many words that wrap what they count. Their meaning is one row each in quantity.ts. */
type Quantifier = 'every' | 'some' | 'any' | 'no';
/** The count words before a number: exactly is the default, never written. */
export type CountWord = 'exactly' | 'more than' | 'fewer than' | 'at least' | 'at most' | 'the only';

// ---------- the tree ----------

export interface Value {
  kind: 'value';
  /** The text inside its delimiters. */
  text: string;
  /**
   * double: a string; number: a plain number; template: {{x}}; slot: '...'; regex: /.../;
   * kind: `a number`, any value of the value type named in `text` (the Cell contains a number), as
   * the object of a comparison word.
   */
  quote: 'double' | 'number' | 'template' | 'slot' | 'regex' | 'kind';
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
  /** Its value type is not written: it is that of what it is held against (`the "Total" Text money is 10`). */
  held?: true;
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
  /** A count before the type: exactly (unwritten), more than, fewer than, at least, at most; and how far off it may be. */
  count?: { word: CountWord; n: number | Value; within?: number };
  /** States in front (filters before any pick). */
  states: { state: string; not?: boolean }[];
  /** The name: quoted text before the type (its associated text). */
  name?: Value;
  /** The element type, as defined (singular); undefined when only a name is given. */
  type?: string;
  /** Written as a plural (the whole set). */
  plural?: boolean;
  /** `Cell #2`: picks first. */
  pick?: number;
  /** A value type reading this thing (`Price number`, `Cells count`). */
  vtype?: string;
  /** `(the Cells containing "5") count`: the count of the whole description, written after it. */
  countAfter?: true;
  /** An in-chain quantifier's own test (`Row with every Cell checked`: checked). */
  test?: Claim;
  filters: Filter[];
  /** The article as typed (kept for writing back). */
  article?: string;
  /**
   * The head (states, name, type, pick) as a person typed it into the Workbench's rows: written as
   * it is between the how-many words and the filters, and read by the grammar with the line.
   */
  words?: string;
  /**
   * Found by a named selector from the project's selectors file rather than by its type (under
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
  /**
   * A part of the thing compared: `with the label "Name"`,
   * `with the identifier containing "Case"`. The identifier is what the type is found by, the text
   * in front of the type; with no comparison word it is exactly that match. The label is the label
   * itself. Any comparison word and modifier of the grammar fits; with none, the part equals.
   */
  | PartFilter
  | { kind: 'couple'; word: string; not?: boolean; object: Operand; and?: Operand }
  /**
   * Filters joined by `or`: a candidate passes when one of them does. All
   * that describes one thing is one list with one joiner; `and` is the plain list of filters.
   */
  | { kind: 'any'; items: Filter[]; not?: boolean };

/**
 * A part compared: `where the label is "Name"`, `where the identifier
 * contains /Case/`, `where the attribute "href" contains "/help"`. The comparison word is always
 * written (`is` kept as typed); `with` only relates things. A pattern in front of a type (`the
 * /^Case/ Field`) is `where the identifier contains /^Case/`, written back in front (`front`).
 */
export interface PartFilter {
  kind: 'part';
  part: string;
  /** The attribute's name, for `the attribute "href"`. */
  attr?: string;
  word?: string;
  /** Written with `is` (a word of its own that means equals unless defined). */
  is?: true;
  /** A pattern typed in front of the type. */
  front?: true;
  object: Value | ValueList;
  not?: boolean;
}

/** A value type wrapping what is on its right with `of`: `count of Rows`, `matches of /x/ in...`. */
interface OfWrapper {
  kind: 'of';
  vtype: string;
  /** `the /x/ match in …`: the first match only. */
  first?: true;
  /** The article as typed. */
  article?: string;
  /** An extra input (the pattern of `matches of`). */
  extra?: Value;
  inside: Operand;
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

export type Operand = Thing | Value | ValueList | OfWrapper | ItRef | Words;

export type Claim =
  | { kind: 'exists'; not?: boolean }
  | { kind: 'state'; state: string; not?: boolean }
  | { kind: 'type'; type: string; not?: boolean }
  /**
   * `has a value`, `has no value`: what the thing holds is not empty. 0, false and spaces are values;
   * unset, null and empty text are not.
   */
  | { kind: 'valued'; not?: boolean }
  /** A part compared, kept only when a where-filter is pushed back as a claim (no form of its own). */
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
}

/**
 * Does the operand mean one thing (`the Cell`, `a Cell`)? A singular with no word that says how many,
 * and no place that says which.
 */
export const meansOne = (o: Operand): o is Thing =>
  o.kind === 'thing' &&
  !o.quant &&
  !o.count &&
  !o.plural &&
  !o.nth &&
  !o.position &&
  o.pick === undefined &&
  o.vtype !== 'count';

/** Is the operand several things (the claim agrees with it)? */
export function isPlural(o: Operand): boolean {
  // A value type reading its left side (`Rows count`) is one value.
  if (o.kind === 'thing') {
    // A how-many word sets the number by its own row (quantity.ts): some Rows are, every Row is.
    if (o.quant) return quantityOf(o.quant)?.noun === 'many';
    return o.vtype !== 'count' && (!!o.plural || (o.count !== undefined && o.count.n !== 1));
  }
  if (o.kind === 'list') return o.by === 'and';
  return o.kind === 'it' && o.word === 'them';
}
