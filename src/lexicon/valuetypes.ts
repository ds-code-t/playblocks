// The value types: what each is made of, and which are in force. The types themselves are in
// `types/`, by family; one path reads a value as any of them (`reading.ts`) and one function
// compares two (`compare.ts`), both from the parts below and nothing else, so a type a project or a
// profile adds works exactly as a shipped one.
//
// They form a tree. `data` is its root: a value exactly as it was written or stored, so everything
// is a kind of it. A type with no `of` stands right under it.
import { PbError } from '../registry/index.ts';
import type { MemberDef } from './members.ts';

/** Why a value is not read as a type, as its definition says it (`no calendar has month 2, day 30`). */
export class Refused {
  readonly why: string;
  readonly cause?: string;
  /**
   * It is one, and which value it is cannot be told (`1,234` with no locale): the plain forms it could
   * be, so that what is the same of each of them can still be answered.
   */
  readonly could?: readonly unknown[];
  constructor(why: string, cause?: string, could?: readonly unknown[]) {
    this.why = why;
    if (cause) this.cause = cause;
    if (could) this.could = could;
  }
}
/** A definition's answer when a value is written like the type and is none: why not. */
export const refused = (why: string, cause?: string): Refused => new Refused(why, cause);
/** A definition's answer when a value is one of the type, and which one cannot be told: why not, and what it could be. */
export const unsettled = (why: string, cause: string | undefined, could: readonly unknown[]): Refused =>
  new Refused(why, cause, could);
/** What is made of a number that was read (an amount of money of it), or of each it could be. */
export const madeOf = <T>(n: number | Refused, make: (n: number) => T): T | Refused =>
  !(n instanceof Refused)
    ? make(n)
    : n.could
      ? unsettled(n.why, n.cause, (n.could as number[]).map(make))
      : n;

/** How near two numbers are that a comparison takes for one: what rounding in the arithmetic makes. */
export const ROUNDING = 1e-9;

/** The named groups of the writing a text matched; `bare` is the unit a bare number is read in. */
type Groups = Record<string, string | undefined>;

export interface ValueTypeDef {
  name: string;
  /** The type it is a variant of (`integer` of `number`): it keeps that type's parts and may only be stricter. */
  of?: string;
  /** One line on what it is. */
  about?: string;
  /** What several of it are called (`case-ids`), for a project's own type; a step names one where it says none. */
  plural?: string;
  /** Its tags, from the tag library in force; a variant keeps its parent's and may add, never remove. */
  tags?: string[];
  /**
   * The ways it is written, each a pattern of the whole value (no anchors); a named group is a
   * member (`(?<areaCode>…)` is its `area-code`). A text between slashes carries flags (`/ord-\d+/i`).
   * With none, it is written as its parent is.
   */
  writings?: (string | RegExp)[];
  /** Its parts, by name (a date's month, an address's street). */
  members?: Record<string, MemberDef>;
  /**
   * The value's plain form from the writing it matched, what it is compared and converted by: a
   * number on the type's scale (a duration's milliseconds) or the type's own (a colour's channels);
   * `refused(why)` when it is written like one and is none, undefined when this writing does not
   * count here (the locale rules it out). With none, a variant is read by its parent and any other
   * type's plain form is the text.
   */
  read?: (groups: Groups, text: string, writing: number) => unknown;
  /** The plain form of a value that is no text (a number, a Date, a list); undefined when it is none of the type. */
  takes?: (value: unknown) => unknown;
  /** A variant: why a value of its parent is not one of it (`it is not whole`), or undefined when it is. */
  narrows?: (plain: unknown) => string | undefined;
  /**
   * The plain form written as a value of this type (`#ff0000` for hex): what converting to it gives. `came`:
   * the text of the value it is made of, where it is a sum (a date keeps its offset from UTC).
   */
  write?: (plain: unknown, came?: string) => string;
  /** What two values are told the same by, when it is not the plain form (a phone's digits). */
  compared?: (plain: unknown) => unknown;
  /**
   * What can be added to a value and taken from it, by kind: the new plain form (sign is 1 or -1; `came` is the
   * value's text). A bare number, which says no unit, is taken only where `number` is one of them.
   */
  adds?: Record<string, (plain: unknown, amount: unknown, sign: 1 | -1, came?: string) => unknown>;
  /**
   * It says how a text is written, or takes any text (`lowercase`, `content`), and nothing of what the
   * text is: a value read as it is text like any other, compared as text is.
   */
  plainText?: true;
  /** Where a value that could be two things points (the locale that would settle it). */
  ambiguous?: string;
  /** Writings it reads, each with what it becomes: shown in the editor, and each is checked. */
  reads?: Record<string, string>;
  /** Writings it refuses, each with the type on its line that says no: each is checked. */
  refuses?: Record<string, string>;
  /** A value of the type, made up (for test data). */
  generate?: () => string;
  /** Where it was defined: PlayBlocks, or a project file. */
  from?: string;
  /** How far the first plain form is above the second; undefined when the two have no order. */
  diff?: (a: unknown, b: unknown) => number | undefined;
  /** How different two plain forms are (by default the size of `diff`). */
  distance?: (a: unknown, b: unknown) => number | undefined;
  /** How far apart two values may be and still be equal, as a distance: 0 for exact types. */
  tolerance?: number;
  /** How far `about` lets a value be from the one written: a fraction of it, and at least `by`. */
  near?: { fraction?: number; by?: number };
  /** The precision a comparison works at, on the plain scale: a minute-time compares whole minutes (60). */
  step?: number;
  /** The unit a bare number of the type is in (a duration's `5` is 5 milliseconds): one of its units. */
  unit?: string;
  /** Its units, by their singular word, in plain-form units each: each unit is a variant of the type. */
  units?: Record<string, number>;
  /**
   * A spelling of money with a sign: the currency the sign stands for (`$` is USD where the locale
   * says so; a project or profile gives its own `dollar-sign` to make it CAD).
   */
  currency?: string;
  /**
   * Not a kind of value but a way of handing one on (`mask`, `raw`): the value keeps its type, and
   * the template module's tagged value carries it.
   */
  hands?: boolean;
}

const TYPES = new Map<string, ValueTypeDef>();
const SHIPPED = new Map<string, ValueTypeDef>();
/** A profile's own value types (every word in the profile chain): name, then profile. */
const SCOPED = new Map<string, Map<string, ValueTypeDef>>();
/** The profiles in force, outermost first: the runner tells the lexicon (it knows the settings). */
let inForce: () => string[] = () => [];

/** Ship PlayBlocks' own types (`types/`): they are in force everywhere, and cannot be removed. */
export function shipValueTypes(defs: ValueTypeDef[]): void {
  for (const d of defs) {
    SHIPPED.set(d.name, d);
    TYPES.set(d.name, d);
  }
}

/**
 * A unit word in its one or many form (`megabyte`, `megabytes`, `inches`, `percent`): the value
 * type it measures and its size in that type's plain units, from the units of every value type in
 * force. Time is one of them (duration).
 */
export function unitFamily(word: string): { vtype: string; unit: string; size: number } | undefined {
  const w = word.toLowerCase();
  const singular = [w, w.replace(/es$/, ''), w.replace(/s$/, ''), w === 'feet' ? 'foot' : w];
  for (const name of valueTypeNames()) {
    const by = SCOPED.get(name);
    const own = by && [...inForce()].reverse().find((p) => by.has(p));
    const units = (own ? by.get(own) : TYPES.get(name))?.units;
    if (!units) continue;
    for (const u of singular) if (units[u] !== undefined) return { vtype: name, unit: u, size: units[u] };
  }
  return undefined;
}

/** How many milliseconds a unit of time is, of the durations in force (`minutes` is 60000); undefined when it is no unit of time. */
export function spanUnit(word: string): number | undefined {
  const family = unitFamily(word);
  return family && lineOf(family.vtype).some((d) => d.name === 'duration') ? family.size : undefined;
}

/**
 * A comparison or a conversion that cannot be made: a value with no order, no length, or not one of
 * its type ("N/A" as a number). A step fails saying so; a filter leaves that item out.
 */
export function notComparable(msg: string, possibleCause?: string): PbError {
  const e = new PbError('E_INPUT', msg, possibleCause ? { possibleCause } : {});
  (e as PbError & { notComparable?: boolean }).notComparable = true;
  return e;
}

/** Whether an error is a comparison that cannot be made (a filter leaves the item out). */
export function isNotComparable(e: unknown): boolean {
  return !!(e as { notComparable?: boolean } | null)?.notComparable;
}

/**
 * Whether an error says that a value is plainly none of the type it is read as: a check of whether it
 * is the same as one answers no. A value that is one, and could be two (`1,234`), is not: it stops.
 */
export function isNoneOfIt(e: unknown): boolean {
  return !!(e as { none?: boolean } | null)?.none;
}

/** Whether the comparison could not be made because the value is blank (a filter skips it quietly). */
export function isBlankValue(e: unknown): boolean {
  return !!(e as { blank?: boolean } | null)?.blank;
}

/** The writings that mean no value is there (the `blanks` setting): empty, N/A, NA, null, nil, a lone dash. */
export const BLANKS = ['', 'N/A', 'NA', 'null', 'nil', '-', '–', '—'];
let blanksNow: () => string[] = () => BLANKS;

/** Who says which writings are blank (the step runner, from its settings). */
export function useBlanks(f: () => string[]): void {
  blanksNow = f;
}

/** Whether a value is blank: nothing, or one of the blank writings (case not counted, spaces trimmed). */
export function isBlank(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v !== 'string') return false;
  const t = v.trim().toLowerCase();
  return blanksNow().some((b) => b.trim().toLowerCase() === t);
}

/** Where a failure that only a locale would settle points. */
export const NO_LOCALE =
  "this may be because the project has no locale: choose one in the Locale list at the top of the project profile in the Workbench (or include one in profiles/default/profile.ts: includes: ['builtin:us'])";

/** What the locale in force says (the settings a locale profile sets). */
interface Locale {
  dateOrder?: 'month-first' | 'day-first';
  decimalMark?: '.' | ',';
  currencySigns?: Record<string, string>;
}
export let localeNow: () => Locale = () => ({});

/** Who says what the locale in force is (the step runner, from its settings). */
export function useLocale(f: () => Locale): void {
  localeNow = f;
}

/** The profiles in force where a word is used now, outermost first. */
export function profilesInForce(): string[] {
  return inForce();
}

/** Who says which profiles are in force (the step runner, at start). */
export function useProfilesInForce(f: () => string[]): void {
  inForce = f;
}

/** Run something with these profiles in force (a definition tried, a file's examples checked). */
export function withProfiles<T>(profiles: string[], f: () => T): T {
  const was = inForce;
  inForce = () => profiles;
  try {
    return f();
  } finally {
    inForce = was;
  }
}

/** A writing's pattern: a text between slashes carries its flags (`/ord-\d+/i`). */
export function patternOf(writing: string | RegExp): RegExp {
  if (writing instanceof RegExp) return writing;
  const slashed = /^\/(.+)\/([a-z]+)$/s.exec(writing);
  return slashed ? new RegExp(slashed[1], slashed[2].replace('g', '')) : new RegExp(writing);
}

/**
 * Add or replace a value type (a project's or profile's own, or a change to a shipped one). With a
 * profile it applies where that profile is in force, over the project's and the shipped one.
 */
export function defineValueType(def: ValueTypeDef, opts: { profile?: string } = {}): void {
  for (const w of def.writings ?? [])
    try {
      patternOf(w);
    } catch (e) {
      throw new PbError(
        'E_INPUT',
        `value type "${def.name}": its writing ${String(w)} is not a regex (${(e as Error).message})`,
      );
    }
  if (!def.writings?.length && !def.of)
    throw new PbError(
      'E_INPUT',
      `value type "${def.name}": it says neither how it is written nor what it is a variant of`,
    );
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(def.name))
    throw new PbError(
      'E_INPUT',
      `value type "${def.name}": a value type is lowercase, words joined by dashes`,
      {
        possibleCause: 'this may be because element types start with a capital and value types do not',
      },
    );
  if (opts.profile) {
    const by = SCOPED.get(def.name) ?? new Map<string, ValueTypeDef>();
    by.set(opts.profile, def);
    SCOPED.set(def.name, by);
  } else TYPES.set(def.name, def);
}

/** Take a project's or a profile's own value type away: a shipped one of that name is in force again. */
export function removeValueType(name: string, opts: { profile?: string } = {}): void {
  const shipped = SHIPPED.get(name);
  if (opts.profile) SCOPED.get(name)?.delete(opts.profile);
  else if (shipped) TYPES.set(name, shipped);
  else TYPES.delete(name);
}

/** The value type PlayBlocks ships under a name, as its parts. */
export function shippedValueType(name: string): Omit<ValueTypeDef, 'name'> | undefined {
  const { name: _n, ...parts } = SHIPPED.get(name) ?? {};
  return SHIPPED.has(name) ? parts : undefined;
}

/** Put the shipped value types back (tests). */
export function resetValueTypes(): void {
  TYPES.clear();
  SCOPED.clear();
  for (const [k, d] of SHIPPED) TYPES.set(k, d);
}

/** The definition in force: the innermost profile's own, else the project's or the shipped one. */
export function valueTypeDef(name: string, profiles?: string[]): ValueTypeDef | undefined {
  // The profiles in force are asked for only where one defines the type: finding them costs.
  const by = SCOPED.get(name);
  if (by?.size) for (const p of [...(profiles ?? inForce())].reverse()) if (by.has(p)) return by.get(p);
  const d = TYPES.get(name);
  if (d) return d;
  // A unit in its many form (`hours`, `inches`) is the unit's variant.
  const unit = unitFamily(name)?.unit;
  return unit && unit !== name ? valueTypeDef(unit, profiles) : undefined;
}

/** A type and every type it is a variant of, nearest first (`count`, `integer`, `number`). */
export function lineOf(name: string, profiles?: string[]): ValueTypeDef[] {
  const out: ValueTypeDef[] = [];
  for (
    let d = valueTypeDef(name, profiles);
    d && !out.includes(d);
    d = d.of ? valueTypeDef(d.of, profiles) : undefined
  )
    out.push(d);
  return out;
}

/** Whether of two value types one is a kind of the other, or they are the same (`integer` and `number`). */
export const sameLine = (a: string, b: string): boolean =>
  lineOf(a).some((d) => d.name === b) || lineOf(b).some((d) => d.name === a);

/** A part of a type's definition, its own or the nearest one's it is a variant of. */
export function partOf<K extends keyof ValueTypeDef>(name: string, key: K): ValueTypeDef[K] | undefined {
  return lineOf(name).find((d) => d[key] !== undefined)?.[key];
}

const tagsOf = (line: ValueTypeDef[]): string[] => [...new Set(line.flatMap((d) => d.tags ?? []))];

/** A value type's tags in force: its own and, up its variant line (`of`), every parent's. */
export const valueTypeTags = (name: string, profiles?: string[]): string[] => tagsOf(lineOf(name, profiles));

/**
 * Each value type PlayBlocks ships as a word is made from: its name, the type it is a variant of and
 * its own tags, whatever a project or a profile defines. A unit of a measured type is left out: it
 * is a word of its own kind.
 */
export function shippedValueTypes(): {
  name: string;
  of?: string;
  tags: string[];
  members: Record<string, MemberDef>;
}[] {
  return [...SHIPPED.values()]
    .filter((d) => !SHIPPED.get(d.of ?? '')?.units?.[d.name])
    .map((d) => ({
      name: d.name,
      ...(d.of ? { of: d.of } : {}),
      tags: d.tags ?? [],
      members: d.members ?? {},
    }));
}

/** A value type's members in force, by name: its own and, up its variant line, every parent's, the nearest one's first. */
export function valueMembers(name: string, profiles?: string[]): Record<string, MemberDef> {
  return Object.assign(
    {},
    ...lineOf(name, profiles)
      .toReversed()
      .map((d) => d.members ?? {}),
  );
}

/** Every value type with a definition somewhere (the project's, the shipped ones, any profile's). */
export function valueTypeNames(): string[] {
  return [...new Set([...TYPES.keys(), ...[...SCOPED].filter(([, by]) => by.size).map(([n]) => n)])];
}

/** The profiles that define a value type of their own. */
export function valueTypeProfiles(name: string): string[] {
  return [...(SCOPED.get(name)?.keys() ?? [])];
}

/** One of a list, at random (for making values up). */
export const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
