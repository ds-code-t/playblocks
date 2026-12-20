// Value types with a pattern: every value type has a
// regex in its definition, what a value of the type is matched against, so a value type can stand
// where a pattern stands (`the phone matches in the Address`, `the zip-code match in the Address`).
// Where a regex alone cannot settle it, the type's own check confirms each candidate; extraction
// keeps only what passes. A lenient form is a value type of its own (`loose-address`).
//
// One registry: the shipped types below, and any a project or profile adds with defineValueType.
// The core: plain functions and data (principle 21).
import { pathKind, pathProblem } from '../paths/kinds.ts';
import { PbError } from '../registry/index.ts';
import { US_CITY_NAMES, US_ZIP_CITIES } from './uscities.ts';
import { US_ZIP_BITS } from './uszips.ts';
import {
  COLOR_NAMES,
  COLOR_PATTERN,
  colorDistance,
  colorHex,
  colorHsl,
  colorName,
  colorRgb,
  parseColor,
  type Rgba,
} from './colors.ts';

export interface ValueTypeDef {
  name: string;
  /** What a value of the type looks like, as a regex source (no anchors: it finds it in text). */
  pattern: string;
  /** Flags for the pattern (i for any case). */
  flags?: string;
  /** Its own check on a candidate the pattern found (a real date, a ZIP code that exists). */
  check?: (text: string) => boolean;
  /** The type it is a variant of (`loose-address` of `address`): it keeps that type's tags. */
  of?: string;
  /** Its tags, from the tag library in force; a variant keeps its parent's and may add, never remove. */
  tags?: string[];
  /** One line on what it is. */
  about?: string;
  /** Example values: shown in the editor, and each must be recognised (a test of the definition). */
  examples?: string[];
  /** A value of the type, made up (for test data). */
  generate?: () => string;
  /** Its parts, by name (an address's street, city, state, ZIP code). */
  parts?: (text: string) => Record<string, string>;
  /** Where it was defined: PlayBlocks, or a project file. */
  from?: string;
  /** A check written as a regex the whole value must also match (a project's own check, from a file). */
  mustMatch?: string;
  /**
   * The value's plain form, what it is compared and converted by: a number on the type's scale (a
   * duration's milliseconds, a time's seconds after midnight) or the type's own (a colour's
   * channels). Undefined: the value is not one of the type. A variant reads its own writing into
   * its parent's plain form, and leaves anything else to its parent, so siblings compare and convert
   * through the parent.
   */
  read?: (v: unknown) => unknown;
  /** A plain form written as a value of this type (`#ff0000` for hex): what converting to it gives. */
  write?: (plain: unknown) => string;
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
   * A spelling of money with a sign: the currency the sign stands for (`$` is USD by PlayBlocks'
   * default; a project or profile gives its own `dollar-sign` to make it CAD).
   */
  currency?: string;
}

/**
 * The units of a duration, in milliseconds: a unit that says how a value is
 * written is a variant of its type, so `2 hours` is a duration written in hours. One row per unit;
 * the singular is read too (1 hour).
 */
export const DURATION_UNITS: Readonly<Record<string, number>> = {
  millisecond: 1,
  second: 1000,
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
};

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
const TYPES = new Map<string, ValueTypeDef>();
const SHIPPED = new Set<string>();
/** A profile's own value types (every word in the profile chain): name, then profile. */
const SCOPED = new Map<string, Map<string, ValueTypeDef>>();
/** The profiles in force, outermost first: the runner tells the lexicon (it knows the settings). */
let inForce: () => string[] = () => [];

/**
 * A comparison that cannot be made: a value with no order, no length, or not readable as its type
 * ("N/A" as a number). A check fails saying so; a filter leaves that item out.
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
function isBlank(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v !== 'string') return false;
  const t = v.trim().toLowerCase();
  return blanksNow().some((b) => b.trim().toLowerCase() === t);
}

/**
 * A value that cannot be compared as `name`: blank (no value there; a filter skips it quietly), or
 * unreadable, pointing to the locale when only a locale would read it.
 */
export function unreadable(v: unknown, name: string, msg?: string, cause?: string): PbError {
  if (isBlank(v)) {
    const e = notComparable(`${JSON.stringify(v ?? '')} is blank: there is no value to compare`);
    (e as PbError & { blank?: boolean }).blank = true;
    return e;
  }
  return notComparable(
    msg ?? `${JSON.stringify(v)} cannot be read as ${name}`,
    readsWithALocale(v, name)
      ? NO_LOCALE
      : (cause ??
          `this may be because the value is not written as ${name}; it is kept as written, never read as 0`),
  );
}

/** Where a failure that only a locale would settle points. */
const NO_LOCALE =
  "this may be because the project has no locale: choose one in the Locale list at the top of the project profile in the Workbench (or include one in profiles/default/profile.ts: includes: ['builtin:us'])";

/** Whether a value that cannot be read as a type would be read under some locale. */
function readsWithALocale(v: unknown, name: string): boolean {
  const now = localeNow;
  if (now().decimalMark || now().dateOrder) return false;
  try {
    for (const l of [
      { decimalMark: '.', dateOrder: 'month-first' },
      { decimalMark: ',', dateOrder: 'day-first' },
    ] as Locale[]) {
      localeNow = () => ({ ...now(), ...l });
      if (readAs(v, name) !== undefined) return true;
    }
    return false;
  } finally {
    localeNow = now;
  }
}

/** What the locale in force says (the settings a locale profile sets). */
export interface Locale {
  dateOrder?: 'month-first' | 'day-first';
  decimalMark?: '.' | ',';
  currencySigns?: Record<string, string>;
}
let localeNow: () => Locale = () => ({});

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

/**
 * Add or replace a value type (a project's or profile's own, or a change to a shipped one). With a
 * profile it applies where that profile is in force, over the project's and the shipped one.
 */
export function defineValueType(def: ValueTypeDef, opts: { profile?: string } = {}): void {
  try {
    new RegExp(def.pattern, def.flags);
  } catch (e) {
    throw new PbError(
      'E_INPUT',
      `value type "${def.name}": its pattern is not a regex (${(e as Error).message})`,
    );
  }
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(def.name))
    throw new PbError(
      'E_INPUT',
      `value type "${def.name}": a value type is lowercase, words joined by dashes`,
      {
        possibleCause:
          'this may be because element types start with a capital and value types do not (batch 18)',
      },
    );
  const must = def.mustMatch ? new RegExp(`^(?:${def.mustMatch})$`, def.flags) : undefined;
  const d = must && !def.check ? { ...def, check: (t: string) => must.test(t) } : def;
  if (opts.profile) {
    const by = SCOPED.get(def.name) ?? new Map<string, ValueTypeDef>();
    by.set(opts.profile, d);
    SCOPED.set(def.name, by);
  } else TYPES.set(def.name, d);
}

/** Take a project's own value type away (a shipped one cannot be removed). */
export function removeValueType(name: string, opts: { profile?: string } = {}): void {
  if (opts.profile) SCOPED.get(name)?.delete(opts.profile);
  else if (!SHIPPED.has(name)) TYPES.delete(name);
}

/** Put the shipped value types back (tests). */
export function resetValueTypes(): void {
  for (const k of [...TYPES.keys()]) if (!SHIPPED.has(k)) TYPES.delete(k);
  SCOPED.clear();
  for (const d of [...BUILT_IN, ...MEASURED]) TYPES.set(d.name, d);
}

/** The definition in force: the innermost profile's own, else the project's or the shipped one. */
export function valueTypeDef(name: string, profiles: string[] = inForce()): ValueTypeDef | undefined {
  const by = SCOPED.get(name);
  if (by) for (const p of [...profiles].reverse()) if (by.has(p)) return by.get(p);
  const d = TYPES.get(name);
  if (d) return d;
  // A unit in its many form (`hours`, `inches`) is the unit's variant.
  const unit = unitFamily(name)?.unit;
  return unit && unit !== name ? valueTypeDef(unit, profiles) : undefined;
}

/** A value type's tags in force: its own and, up its variant line (`of`), every parent's. */
export function valueTypeTags(name: string, profiles: string[] = inForce()): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (let at: string | undefined = name; at && !seen.has(at); ) {
    seen.add(at);
    const d = valueTypeDef(at, profiles);
    out.push(...(d?.tags ?? []));
    at = d?.of;
  }
  return [...new Set(out)];
}

/**
 * The tags of each value type PlayBlocks ships that carries any, its own and up its variant line,
 * whatever a project or a profile defines (a unit of a measured type is its type's, and gives none).
 */
export function shippedValueTypeTags(): Record<string, string[]> {
  const shipped = new Map([...BUILT_IN, ...MEASURED].map((d) => [d.name, d]));
  const out: Record<string, string[]> = {};
  for (const [name, d] of shipped) {
    if (d.of && shipped.get(d.of)?.units) continue;
    const tags: string[] = [];
    const seen = new Set<string>();
    for (
      let at: ValueTypeDef | undefined = d;
      at && !seen.has(at.name);
      at = at.of ? shipped.get(at.of) : undefined
    ) {
      seen.add(at.name);
      tags.push(...(at.tags ?? []));
    }
    if (tags.length) out[name] = [...new Set(tags)];
  }
  return out;
}

/** Every value type with a definition somewhere (the project's, the shipped ones, any profile's). */
export function valueTypeNames(): string[] {
  return [...new Set([...TYPES.keys(), ...[...SCOPED].filter(([, by]) => by.size).map(([n]) => n)])];
}

/** The profiles that define a value type of their own. */
export function valueTypeProfiles(name: string): string[] {
  return [...(SCOPED.get(name)?.keys() ?? [])];
}

/** Is the whole of the text a value of the type: the pattern matches all of it and the check passes? */
export function isWholeValue(text: string, name: string): boolean {
  const d = valueTypeDef(name);
  if (!d) return false;
  const t = text.trim();
  return new RegExp(`^(?:${d.pattern})$`, d.flags).test(t) && (d.check ? d.check(t) : true);
}

/** Every value of the type in the text, in order: the pattern finds the candidates, the check keeps them. */
export function valuesIn(text: string, name: string): string[] {
  const d = valueTypeDef(name);
  if (!d) throw new PbError('E_INPUT', `no value type "${name}"`);
  const re = new RegExp(d.pattern, `${(d.flags ?? '').replace('g', '')}g`);
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    const v = m[0].trim();
    if (v && (!d.check || d.check(v))) out.push(v);
  }
  return out;
}

// ---------- plain forms: comparing and converting by the definitions ----------

/** A field of a type's definition, its own or the nearest parent's (a variant inherits). */
function inherited<K extends keyof ValueTypeDef>(name: string, key: K): ValueTypeDef[K] | undefined {
  const seen = new Set<string>();
  for (let d = valueTypeDef(name); d && !seen.has(d.name); d = d.of ? valueTypeDef(d.of) : undefined) {
    seen.add(d.name);
    if (d[key] !== undefined) return d[key];
  }
  return undefined;
}

/** Does the type have a plain form (its own reading or a parent's), so definitions compare and convert it? */
export function hasReading(name: string): boolean {
  return inherited(name, 'read') !== undefined;
}

const unread = (p: unknown) => p === undefined || (typeof p === 'number' && Number.isNaN(p));

/**
 * The plain form of a value read as a type: its own reading, else its parent's, so a variant and
 * its siblings share one plain form. Undefined when the value is not one of the type.
 */
export function readAs(v: unknown, name: string): unknown {
  const seen = new Set<string>();
  for (let d = valueTypeDef(name); d && !seen.has(d.name); d = d.of ? valueTypeDef(d.of) : undefined) {
    seen.add(d.name);
    if (!d.read) continue;
    const p = d.read(v);
    if (!unread(p)) return p;
  }
  return undefined;
}

/** What `about` allows when a type says nothing: 5% of the value written. */
const NEAR: { fraction?: number; by?: number } = { fraction: 0.05 };

const numberDiff = (a: unknown, b: unknown) =>
  typeof a === 'number' && typeof b === 'number' ? a - b : undefined;

/**
 * Compare two values as a type, by its definition: both are read to their plain form, cut to the
 * type's precision, and compared with its tolerance (or the margin written, or what `about`
 * allows). One rule for every order word: equal is within the tolerance, greater than is more than
 * the tolerance above. Undefined when the type has no plain form or the word compares text.
 */
export function compareTyped(
  word: string,
  have: unknown,
  want: unknown,
  name: string,
  o: { margin?: unknown; about?: boolean } = {},
): boolean | undefined {
  if (!hasReading(name)) return undefined;
  const order = ['greater than', 'less than', 'at least', 'at most'].includes(word);
  if (!order && word !== 'equals' && word !== 'is') return undefined;
  const a = readAs(have, name);
  const b = readAs(want, name);
  // A value that cannot be read stays as written: "N/A" is no number, never 0, and the comparison
  // fails saying so.
  if (a === undefined || b === undefined) throw unreadable(a === undefined ? have : want, name);
  const step = inherited(name, 'step');
  const cut = (p: unknown) => (typeof p === 'number' && step ? Math.floor(p / step) * step : p);
  const x = cut(a);
  const y = cut(b);
  const diff = inherited(name, 'diff') ?? numberDiff;
  const distance =
    inherited(name, 'distance') ??
    ((p: unknown, q: unknown) => {
      const d = diff(p, q);
      return d === undefined ? undefined : Math.abs(d);
    });
  const near = inherited(name, 'near') ?? NEAR;
  const margin =
    o.margin === undefined
      ? undefined
      : typeof o.margin === 'number' || /^\s*[+-]?\d*\.?\d+\s*$/.test(String(o.margin))
        ? Math.abs(Number(o.margin))
        : distance(readAs(o.margin, name), readAs(0, name));
  // How big the value written is: its distance from zero on the type's scale.
  const zero = readAs(0, name);
  const size = zero === undefined ? 0 : (distance(y, zero) ?? 0);
  const tol =
    margin ??
    (o.about ? Math.max(near.by ?? 0, (near.fraction ?? 0) * size) : (inherited(name, 'tolerance') ?? 0));
  // Rounding in the arithmetic (0.1 + 0.2) is never a difference.
  const eps = 1e-9 * Math.max(1, size);
  if (!order) {
    const d = distance(x, y);
    return d !== undefined && d <= tol + eps;
  }
  const d = diff(x, y);
  if (d === undefined) {
    if (!inherited(name, 'diff') && typeof x !== 'number')
      throw new PbError('E_INPUT', `"${word}" does not compare a ${name}: its values have no order`, {
        possibleCause: `this may be because a ${name} is compared with equals or is (about, or within a margin)`,
      });
    return false;
  }
  if (word === 'greater than') return d > tol + eps;
  if (word === 'less than') return d < -tol - eps;
  if (word === 'at least') return d >= -tol - eps;
  return d <= tol + eps;
}

/**
 * Convert a value to a type by its definition: a value already written as the type stays exactly as
 * it came; any other is read (by the type, its parent, or through its text) and written in the
 * type's own form, or given as its plain form when the type writes none (a duration's
 * milliseconds). Undefined when the type has no plain form; a value that cannot be read is kept.
 */
export function convertTo(x: unknown, name: string): { value: unknown } | undefined {
  if (!hasReading(name)) return undefined;
  const write = inherited(name, 'write');
  if (write && typeof x === 'string' && isWholeValue(x, name)) return { value: x };
  let p = readAs(x, name);
  if (p === undefined && x !== undefined && x !== null && typeof x !== 'string') p = readAs(String(x), name);
  if (p === undefined) return { value: x };
  return { value: write ? write(p) : p };
}

// ---------- making values up ----------

const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
const STREETS = [
  'Main St',
  'Oak Ave',
  'Maple Dr',
  'Cedar Ln',
  'Washington St',
  'Lake Rd',
  'Hill St',
  'Park Ave',
];
const CITIES: Record<string, string> = {
  AZ: 'Phoenix',
  NY: 'New York',
  CA: 'Sacramento',
  TX: 'Austin',
  WA: 'Seattle',
  IL: 'Chicago',
  FL: 'Miami',
  CO: 'Denver',
  MA: 'Boston',
  GA: 'Atlanta',
  OR: 'Portland',
  OH: 'Columbus',
};
/** A ZIP code that exists, in the state given (the Census list, read by its prefix). */
function zipIn(state: string): string {
  const ranges = ZIP3.filter((r) => r[2] === state);
  for (let tries = 0; tries < 2000; tries++) {
    const [a, b] = pick(ranges);
    const n = (a + Math.floor(Math.random() * (b - a + 1))) * 100 + Math.floor(Math.random() * 100);
    const z = String(n).padStart(5, '0');
    if (zipExists(z)) return z;
  }
  return '85003';
}

// ---------- the shipped types ----------

/**
 * A number as written, by one rule: with both marks (1,234.50 or 1.234,50) the last is the decimal
 * mark; one mark written more than once groups thousands (1,234,567); one mark once is the decimal
 * mark (1,5 or 2.25), unless exactly three digits follow it (1,234), which reads either way and so
 * only where the locale gives the decimal mark. A group of thousands is three digits. Undefined
 * when the text is not a number written that way.
 */
function readNumeral(text: string, mark = localeNow().decimalMark): number | undefined {
  const m = /^([+-]?)([\d.,]*\d[\d.,]*|[.,]\d+)([eE][+-]?\d+)?$/.exec(text.trim());
  if (!m) return undefined;
  const body = m[2];
  const dots = body.split('.').length - 1;
  const commas = body.split(',').length - 1;
  let dec: string | undefined;
  if (mark) dec = mark;
  else if (dots && commas) dec = body.lastIndexOf('.') > body.lastIndexOf(',') ? '.' : ',';
  else if (dots + commas === 1) {
    const at = Math.max(body.indexOf('.'), body.indexOf(','));
    // 1,234 or 1.234: a thousands group or a decimal, read only by the locale's mark.
    if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(body) && at > 0) return undefined;
    dec = body[at];
  }
  const grp = dec === '.' ? ',' : '.';
  const parts = dec ? body.split(dec) : [body];
  if (parts.length > 2) return undefined;
  const [whole, frac = ''] = parts;
  if (!/^\d*$/.test(frac)) return undefined;
  if (whole.includes(grp) || (!dec && (dots || commas))) {
    const g = dec ? grp : dots ? '.' : ',';
    if (!new RegExp(`^\\d{1,3}(?:\\${g}\\d{3})+$`).test(whole)) return undefined;
  } else if (!/^\d*$/.test(whole)) return undefined;
  if (!whole && !frac) return undefined;
  const n = Number(`${m[1]}${whole.replace(/[.,]/g, '') || '0'}.${frac || '0'}${m[3] ?? ''}`);
  return Number.isFinite(n) ? n : undefined;
}

/** A number inside other writing ("$1,234.50", "-5 kg"): the first numeral in it, its sign before it. */
function numeralIn(text: string): number | undefined {
  const t = String(text ?? '');
  const m = /[\d.,]*\d[\d.,]*(?:[eE][+-]?\d+)?|[.,]\d+/.exec(t);
  if (!m) return undefined;
  const n = readNumeral(m[0].replace(/[.,]+$/, ''));
  return n !== undefined && /-[^\d]*$/.test(t.slice(0, m.index)) ? -n : n;
}
const isNumberText = (s: string) => readNumeral(s) !== undefined;
const realDate = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const isDateText = (s: string) => {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return realDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const dm = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  return (
    !!dm &&
    (realDate(Number(dm[3]), Number(dm[1]), Number(dm[2])) ||
      realDate(Number(dm[3]), Number(dm[2]), Number(dm[1])))
  );
};

/**
 * A date as days since 1970-01-01 (a time of day as the fraction of its day). Day and month written
 * either way round are read only when one reading is a date or both give the same day: a date that
 * could be either is never guessed.
 */
function dayOf(x: unknown): number | undefined {
  if (x instanceof Date) return Number.isNaN(x.getTime()) ? undefined : x.getTime() / 86_400_000;
  if (typeof x !== 'string') return undefined;
  const s = x.trim();
  const iso =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(s);
  if (iso) {
    if (!realDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))) return undefined;
    if (iso[4] === undefined)
      return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) / 86_400_000;
    const t = Date.parse(iso[7] ? s : `${s.replace(' ', 'T')}Z`);
    return Number.isNaN(t) ? undefined : t / 86_400_000;
  }
  const dm = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (!dm) return undefined;
  const [a, b, y] = [Number(dm[1]), Number(dm[2]), Number(dm[3])];
  const mdy = realDate(y, a, b) ? Date.UTC(y, a - 1, b) : undefined;
  const dmy = realDate(y, b, a) ? Date.UTC(y, b - 1, a) : undefined;
  // Either way round, it is read only where the locale says the order.
  const order = localeNow().dateOrder;
  if (mdy !== undefined && dmy !== undefined && mdy !== dmy) {
    const t = order === 'month-first' ? mdy : order === 'day-first' ? dmy : undefined;
    return t === undefined ? undefined : t / 86_400_000;
  }
  const t = mdy ?? dmy;
  return t === undefined ? undefined : t / 86_400_000;
}

/** A time of day as seconds after midnight (9:30 PM is 77400). */
function secondsOf(x: unknown): number | undefined {
  if (typeof x !== 'string') return undefined;
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s?(?:([AaPp])\.?[Mm]\.?)?$/.exec(x.trim());
  if (!m) return undefined;
  let h = Number(m[1]);
  const [min, sec] = [Number(m[2]), Number(m[3] ?? 0)];
  if (min > 59 || sec > 59) return undefined;
  if (m[4]) {
    if (h < 1 || h > 12) return undefined;
    h = (h % 12) + (/p/i.test(m[4]) ? 12 : 0);
  } else if (h > 23) return undefined;
  return h * 3600 + min * 60 + sec;
}

/** Seconds after midnight as a 24-hour time (`21:05`, with seconds when asked). */
function clock(p: number, seconds: boolean): string {
  const h = Math.floor(p / 3600) % 24;
  const m = Math.floor((p % 3600) / 60);
  const s = Math.floor(p % 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(h)}:${two(m)}${seconds ? `:${two(s)}` : ''}`;
}

let zipBits: Uint8Array | undefined;
/** Does a five-digit US ZIP code exist (the Census ZIP Code Tabulation Areas)? */
export function zipExists(zip: string): boolean {
  const m = /^(\d{5})(?:-\d{4})?$/.exec(zip.trim());
  if (!m) return false;
  zipBits ??= Uint8Array.from(atob(US_ZIP_BITS), (c) => c.charCodeAt(0));
  const n = Number(m[1]);
  return (zipBits[n >> 3] & (1 << (n & 7))) !== 0;
}

/**
 * The state (or territory) a ZIP code's first three digits are given to by the US Postal Service:
 * ranges of prefixes, the few exceptions listed first. Military codes (AA, AE, AP) are included.
 */
const ZIP3: [number, number, string][] = [
  [5, 5, 'NY'],
  [6, 7, 'PR'],
  [8, 8, 'VI'],
  [9, 9, 'PR'],
  [10, 27, 'MA'],
  [28, 29, 'RI'],
  [30, 38, 'NH'],
  [39, 49, 'ME'],
  [50, 54, 'VT'],
  [55, 55, 'MA'],
  [56, 59, 'VT'],
  [60, 69, 'CT'],
  [70, 89, 'NJ'],
  [90, 99, 'AE'],
  [100, 149, 'NY'],
  [150, 196, 'PA'],
  [197, 199, 'DE'],
  [200, 200, 'DC'],
  [201, 201, 'VA'],
  [202, 205, 'DC'],
  [206, 219, 'MD'],
  [220, 246, 'VA'],
  [247, 268, 'WV'],
  [270, 289, 'NC'],
  [290, 299, 'SC'],
  [300, 319, 'GA'],
  [320, 339, 'FL'],
  [340, 340, 'AA'],
  [341, 349, 'FL'],
  [350, 369, 'AL'],
  [370, 385, 'TN'],
  [386, 397, 'MS'],
  [398, 399, 'GA'],
  [400, 427, 'KY'],
  [430, 459, 'OH'],
  [460, 479, 'IN'],
  [480, 499, 'MI'],
  [500, 528, 'IA'],
  [530, 549, 'WI'],
  [550, 567, 'MN'],
  [569, 569, 'DC'],
  [570, 577, 'SD'],
  [580, 588, 'ND'],
  [590, 599, 'MT'],
  [600, 629, 'IL'],
  [630, 658, 'MO'],
  [660, 679, 'KS'],
  [680, 693, 'NE'],
  [700, 714, 'LA'],
  [716, 729, 'AR'],
  [730, 732, 'OK'],
  [733, 733, 'TX'],
  [734, 749, 'OK'],
  [750, 799, 'TX'],
  [800, 816, 'CO'],
  [820, 831, 'WY'],
  [832, 838, 'ID'],
  [840, 847, 'UT'],
  [850, 865, 'AZ'],
  [870, 884, 'NM'],
  [885, 885, 'TX'],
  [889, 898, 'NV'],
  [900, 961, 'CA'],
  [962, 966, 'AP'],
  [967, 968, 'HI'],
  [969, 969, 'GU'],
  [970, 979, 'OR'],
  [980, 994, 'WA'],
  [995, 999, 'AK'],
];
export function zipState(zip: string): string | undefined {
  const n = Number(zip.trim().slice(0, 3));
  return ZIP3.find(([a, b]) => n >= a && n <= b)?.[2];
}

const STATES = new Set(ZIP3.map((r) => r[2]));
const STATE_NAMES: Record<string, string> = {
  alabama: 'AL',
  alaska: 'AK',
  arizona: 'AZ',
  arkansas: 'AR',
  california: 'CA',
  colorado: 'CO',
  connecticut: 'CT',
  delaware: 'DE',
  'district of columbia': 'DC',
  florida: 'FL',
  georgia: 'GA',
  hawaii: 'HI',
  idaho: 'ID',
  illinois: 'IL',
  indiana: 'IN',
  iowa: 'IA',
  kansas: 'KS',
  kentucky: 'KY',
  louisiana: 'LA',
  maine: 'ME',
  maryland: 'MD',
  massachusetts: 'MA',
  michigan: 'MI',
  minnesota: 'MN',
  mississippi: 'MS',
  missouri: 'MO',
  montana: 'MT',
  nebraska: 'NE',
  nevada: 'NV',
  'new hampshire': 'NH',
  'new jersey': 'NJ',
  'new mexico': 'NM',
  'new york': 'NY',
  'north carolina': 'NC',
  'north dakota': 'ND',
  ohio: 'OH',
  oklahoma: 'OK',
  oregon: 'OR',
  pennsylvania: 'PA',
  'rhode island': 'RI',
  'south carolina': 'SC',
  'south dakota': 'SD',
  tennessee: 'TN',
  texas: 'TX',
  utah: 'UT',
  vermont: 'VT',
  virginia: 'VA',
  washington: 'WA',
  'west virginia': 'WV',
  wisconsin: 'WI',
  wyoming: 'WY',
  'puerto rico': 'PR',
  guam: 'GU',
  'virgin islands': 'VI',
};
const stateCode = (s: string) => {
  const t = s.trim().replace(/\.$/, '');
  return /^[A-Za-z]{2}$/.test(t) ? t.toUpperCase() : STATE_NAMES[t.toLowerCase()];
};

let zipCities: Map<number, string> | undefined;
let prefixCities: Map<number, Set<string>> | undefined;
/** A place name as compared: case, dots and apostrophes aside, St, Ft and Mt spelt out. */
function placeKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.'’]/g, '')
    .replace(/-/g, ' ')
    .replace(/\bst\b/g, 'saint')
    .replace(/\bft\b/g, 'fort')
    .replace(/\bmt\b/g, 'mount')
    .replace(/\s+/g, ' ')
    .trim();
}
function cities(): Map<number, string> {
  if (zipCities) return zipCities;
  const names = US_CITY_NAMES.split('|');
  zipCities = new Map();
  prefixCities = new Map();
  let zip = 0;
  for (const e of US_ZIP_CITIES.split(',')) {
    const [gap, i] = e.split('.');
    zip += Number.parseInt(gap, 36);
    const name = names[Number.parseInt(i, 36)];
    zipCities.set(zip, name);
    const p = Math.floor(zip / 100);
    const set = prefixCities.get(p) ?? new Set<string>();
    set.add(placeKey(name));
    prefixCities.set(p, set);
  }
  return zipCities;
}
/** The place a US ZIP code belongs to (GeoNames), or undefined when the list does not have it. */
function zipCity(zip: string): string | undefined {
  const m = /^(\d{5})(?:-\d{4})?$/.exec(zip.trim());
  return m ? cities().get(Number(m[1])) : undefined;
}
/**
 * Does a city name fit a ZIP code? It is the code's place, or the place of another code with the
 * same first three digits (the same mail area: a neighbourhood's own name is often accepted there).
 * A code the list does not have fits any city.
 */
function cityFitsZip(city: string, zip: string): boolean {
  const own = zipCity(zip);
  if (own === undefined) return true;
  const key = placeKey(city);
  if (key === placeKey(own)) return true;
  return prefixCities?.get(Math.floor(Number(zip.trim().slice(0, 5)) / 100))?.has(key) ?? false;
}

/**
 * A US address: the ZIP code exists, its state is the one the address names, and a city it names
 * fits the code.
 */
function addressHolds(text: string): boolean {
  const m = /,?\s*([A-Za-z][A-Za-z .]*?)\s*,?\s+(\d{5})(?:-\d{4})?\s*$/.exec(text);
  if (!m) return false;
  const st = stateCode(
    m[1]
      .split(',')
      .pop()!
      .trim()
      .split(/\s{2,}/)
      .pop()!,
  );
  if (!(st && STATES.has(st) && zipExists(m[2]) && zipState(m[2]) === st)) return false;
  const city = addressParts(text).city;
  return city === undefined || cityFitsZip(city, m[2]);
}

/** An address's parts: number, street, city, state, ZIP code (read from its end). */
function addressParts(text: string): Record<string, string> {
  const m =
    /^\s*(\d{1,6})\s+(.+?),\s*(?:(.+?),\s*)?([A-Za-z][A-Za-z .]*?)\s*,?\s+(\d{5}(?:-\d{4})?)\s*$/.exec(text);
  if (!m) return {};
  return {
    number: m[1],
    street: m[2],
    ...(m[3] ? { city: m[3] } : {}),
    state: stateCode(m[4]) ?? m[4],
    zip: m[5],
  };
}

const STATE_WORD = `(?:[A-Z]{2}|${Object.keys(STATE_NAMES)
  .map((n) => n.replace(/(^|\s)\w/g, (c) => c.toUpperCase()).replace(/ /g, '\\s'))
  .join('|')})`;

const BUILT_IN: ValueTypeDef[] = [
  {
    name: 'number',
    tags: ['orderable'],
    pattern: String.raw`[+-]?(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d+)?(?:[eE][+-]?\d+)?|[+-]?[.,]\d+`,
    check: isNumberText,
    about:
      'A number: digits, with a sign, a decimal mark and thousands groups as written (1,234.50 or 1.234,50); 1,234 alone reads only where the locale gives the decimal mark',
    examples: ['42', '-3.5', '1,234.50'],
    generate: () => String(Math.round(Math.random() * 100000) / 100),
    // Read leniently: what is not part of a number goes ("$1,234.50" is 1234.5).
    read: (x) => (typeof x === 'number' ? x : (numeralIn(String(x ?? '')) ?? Number.NaN)),
    tolerance: 0,
    near: { fraction: 0.05 },
  },
  {
    name: 'float',
    about: 'A number with a decimal point.',
    of: 'number',
    pattern: String.raw`[+-]?(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d+)?(?:[eE][+-]?\d+)?|[+-]?[.,]\d+`,
    check: isNumberText,
    examples: ['0.5'],
  },
  {
    name: 'integer',
    about: 'A whole number.',
    of: 'number',
    pattern: String.raw`[+-]?(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?![.,]?\d)`,
    check: (s) => Number.isInteger(readNumeral(s)),
    examples: ['7', '-12', '1,000,000'],
    read: (x) => Math.trunc(numeralIn(String(x ?? '')) ?? Number.NaN),
    generate: () => String(Math.floor(Math.random() * 2000) - 1000),
  },
  {
    name: 'count',
    about: 'How many there are: a whole number from 0.',
    of: 'integer',
    pattern: String.raw`(?<![-+\d])\d+(?![.\d])`,
    check: (s) => /^\d+$/.test(s.trim()),
    examples: ['0', '12'],
    read: (x) => (Array.isArray(x) ? x.length : x === '' || x === null ? Number.NaN : Number(x)),
    generate: () => String(Math.floor(Math.random() * 100)),
  },
  {
    name: 'date',
    tags: ['orderable'],
    pattern: String.raw`\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}`,
    check: isDateText,
    about: 'A real calendar date: ISO (2026-12-12), or day and month either way round',
    examples: ['2026-12-12', '12/10/2026'],
    generate: () =>
      new Date(
        Date.UTC(
          2020 + Math.floor(Math.random() * 8),
          Math.floor(Math.random() * 12),
          1 + Math.floor(Math.random() * 28),
        ),
      )
        .toISOString()
        .slice(0, 10),
    parts: (t): Record<string, string> => {
      const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
      return iso ? { year: iso[1], month: iso[2], day: iso[3] } : {};
    },
    read: dayOf,
    write: (p) => new Date(Number(p) * 86_400_000).toISOString().slice(0, 10),
    near: { by: 1 },
  },
  {
    name: 'time',
    tags: ['orderable'],
    about: 'A time of day: hours and minutes, with seconds and AM or PM as written.',
    pattern: String.raw`\b\d{1,2}:\d{2}(?::\d{2})?(?:\s?[AaPp]\.?[Mm]\.?)?`,
    check: (s) => {
      const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s?([AaPp])?/.exec(s);
      if (!m) return false;
      const h = Number(m[1]);
      return (m[4] ? h >= 1 && h <= 12 : h <= 23) && Number(m[2]) <= 59 && Number(m[3] ?? 0) <= 59;
    },
    examples: ['9:30', '21:05:10', '9:30 PM'],
    generate: () =>
      `${Math.floor(Math.random() * 24)}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`,
    parts: (t): Record<string, string> => {
      const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t);
      return m ? { hours: m[1], minutes: m[2], ...(m[3] ? { seconds: m[3] } : {}) } : {};
    },
    read: secondsOf,
    write: (p) => clock(Number(p), Number(p) % 60 !== 0),
    near: { by: 300 },
  },
  {
    name: 'minute-time',
    of: 'time',
    about: 'A time of day to the minute: seconds are not counted when it is compared.',
    pattern: String.raw`\b\d{1,2}:\d{2}(?!:\d)(?:\s?[AaPp]\.?[Mm]\.?)?`,
    examples: ['10:05', '9:30 PM'],
    step: 60,
    write: (p) => clock(Number(p), false),
  },
  {
    name: 'color',
    about:
      'A colour: red, green and blue with transparency, written as hex, rgb(), hsl() or a CSS colour name, and compared by how different it looks (a difference a person can just notice counts as the same).',
    pattern: COLOR_PATTERN,
    flags: 'i',
    check: (t) => parseColor(t) !== undefined,
    examples: ['#d32f2f', 'rgb(0, 128, 0)', 'rebeccapurple'],
    generate: () =>
      `#${Math.floor(Math.random() * 0xffffff)
        .toString(16)
        .padStart(6, '0')}`,
    parts: (t): Record<string, string> => {
      const c = parseColor(t);
      return c
        ? {
            red: String(Math.round(c.r)),
            green: String(Math.round(c.g)),
            blue: String(Math.round(c.b)),
            alpha: String(c.a),
            hex: colorHex(c),
            name: colorName(c),
          }
        : {};
    },
    read: (x) => parseColor(x),
    write: (p) => colorRgb(p as Rgba),
    distance: (a, b) => colorDistance(a as Rgba, b as Rgba),
    tolerance: 2.3,
    near: { by: 10 },
  },
  {
    name: 'hex',
    of: 'color',
    about: 'A colour written as hex (#rrggbb, with two more digits when it is see-through).',
    pattern: String.raw`#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b`,
    examples: ['#ff0000', '#00800080'],
    write: (p) => colorHex(p as Rgba),
  },
  {
    name: 'rgb',
    of: 'color',
    about: 'A colour written as rgb(), or rgba() when it is see-through: the form a browser reports.',
    pattern: String.raw`rgba?\([^)]*\)`,
    flags: 'i',
    examples: ['rgb(255, 0, 0)', 'rgba(0, 128, 0, 0.5)'],
    write: (p) => colorRgb(p as Rgba),
  },
  {
    name: 'hsl',
    of: 'color',
    about: 'A colour written as hsl() (hue, saturation, lightness), or hsla() when it is see-through.',
    pattern: String.raw`hsla?\([^)]*\)`,
    flags: 'i',
    examples: ['hsl(0, 100%, 50%)'],
    write: (p) => colorHsl(p as Rgba),
  },
  {
    name: 'color-name',
    of: 'color',
    about: 'A colour written as a CSS colour name; converting to it gives the name that looks closest.',
    pattern: String.raw`\b(?:${[...COLOR_NAMES.keys()].sort((a, b) => b.length - a.length).join('|')})\b`,
    flags: 'i',
    examples: ['red', 'cornflowerblue'],
    write: (p) => colorName(p as Rgba),
  },
  {
    name: 'email',
    tags: ['sized'],
    about: 'An email address.',
    pattern: String.raw`[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}`,
    examples: ['ada@example.com'],
    generate: () => `user${Math.floor(Math.random() * 1e6)}@example.com`,
    parts: (t) => {
      const [user, domain] = t.split('@');
      return { user: user ?? '', domain: domain ?? '' };
    },
  },
  {
    name: 'url',
    tags: ['sized'],
    about: 'A web address.',
    pattern: String.raw`https?://[^\s"'<>]+[^\s"'<>.,;:!?)]`,
    examples: ['https://example.com/help'],
    generate: () => `https://example.com/${pick(['help', 'orders', 'account', 'cart'])}`,
    parts: (t) => {
      try {
        const u = new URL(t);
        return {
          scheme: u.protocol.replace(':', ''),
          host: u.host,
          path: u.pathname,
          ...(u.search ? { query: u.search.slice(1) } : {}),
        };
      } catch {
        return {};
      }
    },
  },
  {
    name: 'path',
    tags: ['sized'],
    about:
      'A file or folder path: relative with "/" (uploads/report.pdf, the same on every OS, from the project folder), or absolute on one OS (C:\\Users\\dan\\report.pdf on Windows, /home/dan/report.pdf on Linux and Mac). Steps check it for the machine they run on.',
    pattern: String.raw`(?<![\w:/\\.])(?:(?:[A-Za-z]:[\\/]|\\\\|~/|\.{1,2}/|/)(?:[\w.()&%+@-]+[\\/])*[\w.()&%+@-]*[\w%+@-][\\/]?|(?:[\w.()&%+@-]+[\\/])+[\w()&%+@-]+\.[A-Za-z][A-Za-z0-9]{0,7})(?![\w/\\])`,
    check: (t) => {
      const kind = pathKind(t);
      return !pathProblem(t, kind === 'windows' || kind === 'unc' ? 'windows' : 'linux');
    },
    examples: [
      'uploads/report.pdf',
      'C:\\Users\\dan\\report.pdf',
      '/home/dan/report.pdf',
      '~/Downloads/r&d.csv',
    ],
    generate: () =>
      `uploads/${pick(['report', 'invoice', 'photo', 'notes'])}.${pick(['pdf', 'png', 'csv', 'txt'])}`,
    parts: (t) => {
      const name = t.replace(/[\\/]+$/, '').replace(/^.*[\\/]/, '');
      const folder = t.slice(0, t.length - name.length).replace(/[\\/]+$/, '');
      const dot = name.lastIndexOf('.');
      return {
        kind: pathKind(t),
        ...(folder ? { folder } : {}),
        name,
        ...(dot > 0 ? { extension: name.slice(dot + 1) } : {}),
      };
    },
  },
  {
    name: 'phone',
    tags: ['sized'],
    pattern: String.raw`(?:\+1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b`,
    check: (s) => {
      const d = s.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
      return d.length === 10 && /^[2-9]\d{2}[2-9]/.test(d);
    },
    about: 'A US phone number (ten digits; area code and exchange do not start with 0 or 1)',
    examples: ['(602) 555-0143', '+1 602 555 0143'],
    generate: () =>
      `(${pick(['602', '480', '212', '415', '312'])}) 555-${String(Math.floor(Math.random() * 9000) + 1000)}`,
    parts: (t) => {
      const d = t.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
      return { 'area code': d.slice(0, 3), exchange: d.slice(3, 6), line: d.slice(6) };
    },
  },
  {
    name: 'zip-code',
    tags: ['sized'],
    pattern: String.raw`\b\d{5}(?:-\d{4})?\b`,
    check: zipExists,
    about: 'A US ZIP code that exists (the US Census ZIP Code Tabulation Areas)',
    examples: ['85004', '10001-1234'],
    generate: () => zipIn(pick(Object.keys(CITIES))),
    parts: (t) => {
      const [zip, plus4] = t.split('-');
      return { zip: zip ?? '', ...(plus4 ? { 'plus four': plus4 } : {}), state: zipState(t) ?? '' };
    },
  },
  {
    name: 'address',
    tags: ['sized'],
    pattern: String.raw`\b\d{1,6}\s+[A-Za-z0-9.'#-]+(?:\s+[A-Za-z0-9.'#-]+)*,\s*(?:[A-Za-z0-9.'#-]+(?:\s+[A-Za-z0-9.'#-]+)*,\s*)?[A-Za-z][A-Za-z .'-]*,\s*${STATE_WORD}\s+\d{5}(?:-\d{4})?\b`,
    check: addressHolds,
    about:
      "A US street address whose ZIP code exists (the US Census list), belongs to the state it names, and fits the city it names (GeoNames: the code's place or another in its mail area)",
    examples: ['200 W Washington St, Phoenix, AZ 85003'],
    generate: () => {
      const st = pick(Object.keys(CITIES));
      const zip = zipIn(st);
      return `${1 + Math.floor(Math.random() * 9000)} ${pick(STREETS)}, ${zipCity(zip) ?? CITIES[st]}, ${st} ${zip}`;
    },
    parts: addressParts,
  },
  {
    name: 'loose-address',
    of: 'address',
    pattern: String.raw`\b\d{1,6}\s+[^\n,]+(?:,\s*[^\n,]+){1,3}?,?\s+\d{5}(?:-\d{4})?\b`,
    flags: 'i',
    about: 'Anything that looks like a US street address with a five-digit code; nothing is checked',
    examples: ['12 Nowhere Rd, Springfield 99999'],
    parts: addressParts,
  },
  {
    name: 'uuid',
    tags: ['sized'],
    about: 'A UUID: 32 hex digits in five groups.',
    pattern: String.raw`\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b`,
    examples: ['123e4567-e89b-12d3-a456-426614174000'],
    generate: () => crypto.randomUUID(),
  },
];

/**
 * A value type measured in units: a number and a unit word or its short form ("2 MB", "2
 * megabytes"), read to the type's plain unit. Each unit is a variant of the type: a bare number read
 * as that unit (`"2" megabyte`) is that many of it.
 */
function measured(def: {
  name: string;
  about: string;
  units: Record<string, number>;
  /** Other spellings of the units in text (`MB`, `px`, `%`), by the unit they are. */
  short: Record<string, string>;
  unit: string;
  examples: string[];
  plural?: Record<string, string>;
  near?: ValueTypeDef['near'];
  write?: ValueTypeDef['write'];
  generate?: ValueTypeDef['generate'];
}): ValueTypeDef[] {
  const words = new Map<string, number>();
  for (const [u, size] of Object.entries(def.units)) {
    words.set(u, size);
    words.set(def.plural?.[u] ?? `${u}s`, size);
  }
  for (const [w, u] of Object.entries(def.short)) words.set(w.toLowerCase(), def.units[u]);
  const alt = [...words.keys()]
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const num = String.raw`[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
  const re = new RegExp(`^(${num})\\s*(${alt})?$`, 'i');
  const read = (x: unknown, size = def.units[def.unit]): number | undefined => {
    if (typeof x === 'number') return x * size;
    const m = re.exec(String(x ?? '').trim());
    if (!m) return undefined;
    const n = Number(m[1].replace(/,/g, ''));
    return m[2] ? n * words.get(m[2].toLowerCase())! : n * size;
  };
  const root: ValueTypeDef = {
    name: def.name,
    about: def.about,
    pattern: `${num}\\s*(?:${alt})(?![\\w%])`,
    flags: 'i',
    examples: def.examples,
    check: (t) => read(t) !== undefined,
    read: (x) => read(x),
    units: def.units,
    unit: def.unit,
    // An amount in units has an order (greater than, less than).
    tags: ['orderable'],
    tolerance: 0,
    near: def.near ?? NEAR,
    ...(def.write ? { write: def.write } : {}),
    ...(def.generate ? { generate: def.generate } : {}),
  };
  const variants = Object.entries(def.units).map(
    ([u, size]): ValueTypeDef => ({
      name: u,
      of: def.name,
      about: `A ${def.name} in ${def.plural?.[u] ?? `${u}s`}: a bare number is that many.`,
      pattern: num,
      examples: ['2'],
      read: (x) =>
        typeof x === 'number' || /^\s*[+-]?[\d,]*\.?\d+\s*$/.test(String(x ?? ''))
          ? read(String(x).replace(/,/g, ''), size)
          : undefined,
    }),
  );
  return [root, ...variants];
}

const MEASURED: ValueTypeDef[] = [
  ...measured({
    name: 'duration',
    about: 'An amount of time, in any of its units; a bare number is milliseconds.',
    units: DURATION_UNITS,
    short: {
      ms: 'millisecond',
      s: 'second',
      sec: 'second',
      secs: 'second',
      m: 'minute',
      min: 'minute',
      mins: 'minute',
      h: 'hour',
      hr: 'hour',
      hrs: 'hour',
      d: 'day',
    },
    unit: 'millisecond',
    examples: ['90 minutes', '1.5 h', '250 ms'],
  }),
  ...measured({
    name: 'size',
    about: 'An amount of data: bytes, kilobytes (1000 bytes), megabytes and up, or KiB and MiB (1024).',
    units: {
      byte: 1,
      kilobyte: 1e3,
      megabyte: 1e6,
      gigabyte: 1e9,
      terabyte: 1e12,
      kibibyte: 1024,
      mebibyte: 1024 ** 2,
      gibibyte: 1024 ** 3,
    },
    short: {
      B: 'byte',
      KB: 'kilobyte',
      MB: 'megabyte',
      GB: 'gigabyte',
      TB: 'terabyte',
      KiB: 'kibibyte',
      MiB: 'mebibyte',
      GiB: 'gibibyte',
    },
    unit: 'byte',
    examples: ['2 MB', '512 bytes', '1.5 GiB'],
    generate: () => `${Math.floor(Math.random() * 900) + 1} KB`,
  }),
  ...measured({
    name: 'length',
    about:
      'A length on the screen, in CSS units: pixels, points, millimetres, centimetres or inches (96 pixels to the inch).',
    units: { pixel: 1, point: 96 / 72, millimeter: 96 / 25.4, centimeter: 96 / 2.54, inch: 96 },
    short: { px: 'pixel', pt: 'point', mm: 'millimeter', cm: 'centimeter' },
    plural: { inch: 'inches' },
    unit: 'pixel',
    examples: ['16px', '2.54 cm', '1 inch'],
    write: (p) => `${Math.round(Number(p) * 1000) / 1000}px`,
    generate: () => `${Math.floor(Math.random() * 400)}px`,
  }),
  ...measured({
    name: 'percentage',
    about: 'A share in percent: 50% and 50 percent are the same, and a bare number is percent.',
    units: { percent: 1 },
    short: { '%': 'percent' },
    plural: { percent: 'percent' },
    unit: 'percent',
    examples: ['50%', '12.5 percent'],
    write: (p) => `${Math.round(Number(p) * 1e6) / 1e6}%`,
    generate: () => `${Math.floor(Math.random() * 101)}%`,
  }),
  ...moneyTypes(),
];

/**
 * Money: an amount with its currency's sign or code ($12.50, 12.50 USD). Each spelling is a variant
 * of money, as colour has hex and rgb: a sign's variant says which currency its sign stands for
 * (`$` is USD by PlayBlocks' default; a project or profile gives its own `dollar-sign` to say CAD).
 * Amounts in two different currencies are never compared (no rates are guessed); dollars and cents
 * are its units.
 */
function moneyTypes(): ValueTypeDef[] {
  const MONEY_SIGNS: [string, string, string][] = [
    // A sign the locale does not name ($, ¥) stands only for itself.
    ['dollar-sign', '$', '$'],
    ['euro-sign', '€', 'EUR'],
    ['pound-sign', '£', 'GBP'],
    ['yen-sign', '¥', '¥'],
  ];
  const codes = 'USD|EUR|GBP|JPY|CAD|AUD|CHF|CNY|INR|MXN';
  /**
   * The currency each sign stands for now: the sign's variant, or a variant of it in force (a
   * project's `cad-dollar`, of `dollar-sign`, with `currency: CAD`); the most specific one says.
   */
  const signs = (): Record<string, string> => {
    const depth = (name: string, of: string): number => {
      let n = 0;
      for (let d = valueTypeDef(name); d; d = d.of ? valueTypeDef(d.of) : undefined, n++)
        if (d.name === of) return n;
      return -1;
    };
    const out: Record<string, string> = {};
    for (const [name, sign, fallback] of MONEY_SIGNS) {
      let best: { d: number; cur: string } | undefined;
      for (const t of valueTypeNames()) {
        const cur = valueTypeDef(t)?.currency;
        const d = cur ? depth(t, name) : -1;
        if (cur && d >= 0 && (!best || d > best.d)) best = { d, cur };
      }
      out[sign] = best?.cur ?? localeNow().currencySigns?.[sign] ?? fallback;
    }
    return out;
  };
  // Thousands and decimals either way round; readNumeral reads them by the locale's decimal mark.
  const num = String.raw`(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d+)?`;
  const readMoney = (x: unknown): { n: number; cur?: string } | undefined => {
    if (typeof x === 'number') return { n: x };
    if (x && typeof x === 'object' && 'n' in x) return x as { n: number; cur?: string };
    const t = String(x ?? '').trim();
    // In its units: `50 cents`, `10 dollars`.
    const u = new RegExp(`^([+-]?${num})\\s*(dollars?|cents?)$`, 'i').exec(t);
    if (u) {
      const n = readNumeral(u[1]);
      return n === undefined ? undefined : { n: n * (/^c/i.test(u[2]) ? 0.01 : 1), cur: signs().$ };
    }
    const m =
      new RegExp(`^([+-]?)\\s*([$€£¥])\\s*([+-]?)(${num})$`).exec(t) ??
      new RegExp(`^([+-]?)()()(${num})\\s*(${codes})?$`, 'i').exec(t) ??
      new RegExp(`^(${codes})\\s*([+-]?)(${num})$`, 'i').exec(t);
    if (!m) return undefined;
    if (/^[A-Z]{3}$/i.test(m[1])) {
      const n = readNumeral(`${m[2]}${m[3]}`);
      return n === undefined ? undefined : { n, cur: m[1].toUpperCase() };
    }
    const neg = m[1] === '-' || m[3] === '-';
    const cur = m[2] ? signs()[m[2]] : m[5]?.toUpperCase();
    const n = readNumeral(m[4]);
    return n === undefined ? undefined : { n: (neg ? -1 : 1) * n, ...(cur ? { cur } : {}) };
  };
  const diff = (a: unknown, b: unknown) => {
    const x = a as { n: number; cur?: string };
    const y = b as { n: number; cur?: string };
    if (x.cur && y.cur && x.cur !== y.cur) {
      // A sign that stands only for itself ($ with no locale) is no currency to tell apart from one.
      const bare = [x.cur, y.cur].find((c) => !/^[A-Z]{3}$/.test(c));
      if (bare)
        throw notComparable(
          `${bare} and ${[x.cur, y.cur].find((c) => c !== bare)} cannot be compared: which currency ${bare} is, the locale says`,
          NO_LOCALE,
        );
      return undefined;
    }
    return x.n - y.n;
  };
  /** The sign a currency is written with, when a sign stands for it. */
  const signOf = (cur: string): string | undefined => Object.entries(signs()).find(([, c]) => c === cur)?.[0];
  const amount = (x: { n: number }) => Math.abs(x.n).toFixed(2);
  const neg = (x: { n: number }) => (x.n < 0 ? '-' : '');
  return [
    {
      name: 'money',
      tags: ['orderable'],
      about:
        'An amount of money with its currency sign or code ($12.50, 12.50 EUR); a bare number is in the main unit. Two currencies are never compared.',
      pattern: String.raw`[+-]?[$€£¥]\s?[+-]?${num}|[+-]?${num}\s?(?:${codes})\b|\b(?:${codes})\s?[+-]?${num}`,
      flags: 'i',
      examples: ['$12.50', '-$3', '40 EUR'],
      check: (t) => readMoney(t) !== undefined,
      read: readMoney,
      write: (p) => {
        const x = p as { n: number; cur?: string };
        const cur = x.cur ?? signs().$;
        const sign = signOf(cur);
        return sign ? `${neg(x)}${sign}${amount(x)}` : `${neg(x)}${amount(x)} ${cur}`;
      },
      diff,
      tolerance: 0,
      near: NEAR,
      units: { dollar: 1, cent: 0.01 },
      unit: 'dollar',
      generate: () => `$${(Math.random() * 500).toFixed(2)}`,
    },
    // Each spelling of money is a variant: read by money, written its own way.
    ...MONEY_SIGNS.map(
      ([name, sign, cur]): ValueTypeDef => ({
        name,
        of: 'money',
        about:
          cur === sign
            ? `Money written with ${sign}, which stands for itself unless the locale says which currency it is (the us locale: $ is USD), or a project or profile does (its own ${name} with a currency).`
            : `Money written with ${sign}, which stands for ${cur} unless a project or profile says otherwise (its own ${name} with another currency).`,
        pattern: `[+-]?\\${sign}\\s?[+-]?${num}`,
        ...(cur === sign ? {} : { currency: cur }),
        examples: [`${sign}12.50`],
        // Another currency keeps its own writing: no rate is guessed.
        write: (p) => {
          const x = p as { n: number; cur?: string };
          if (x.cur && x.cur !== signs()[sign]) return `${neg(x)}${amount(x)} ${x.cur}`;
          return `${neg(x)}${sign}${amount(x)}`;
        },
      }),
    ),
    {
      name: 'amount-code',
      of: 'money',
      about: 'Money written as the amount, then its currency code (12.50 EUR).',
      pattern: String.raw`[+-]?${num}\s?(?:${codes})\b`,
      flags: 'i',
      examples: ['40 EUR'],
      write: (p) => {
        const x = p as { n: number; cur?: string };
        return `${neg(x)}${amount(x)} ${x.cur ?? signs().$}`;
      },
    },
    {
      name: 'code-amount',
      of: 'money',
      about: 'Money written as its currency code, then the amount (EUR 12.50).',
      pattern: String.raw`\b(?:${codes})\s?[+-]?${num}`,
      flags: 'i',
      examples: ['EUR 40'],
      write: (p) => {
        const x = p as { n: number; cur?: string };
        return `${x.cur ?? signs().$} ${neg(x)}${amount(x)}`;
      },
    },
    ...[
      ['dollar', 1],
      ['cent', 0.01],
    ].map(
      ([u, size]): ValueTypeDef => ({
        name: u as string,
        of: 'money',
        about: `Money in ${u}s: a bare number is that many.`,
        pattern: num,
        examples: ['2'],
        read: (x) =>
          typeof x === 'number' || /^\s*[+-]?[\d,]*\.?\d+\s*$/.test(String(x ?? ''))
            ? { n: Number(String(x).replace(/,/g, '')) * (size as number) }
            : undefined,
      }),
    ),
  ];
}

for (const d of [...BUILT_IN, ...MEASURED]) {
  TYPES.set(d.name, d);
  SHIPPED.add(d.name);
}
