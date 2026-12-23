// One way to read a value. A text is read as a type by the ways the type and each type above it is
// written; what is read comes down the line again, each variant on the way saying whether it is one
// of it. The first that says no is named in the failure. `data` stands above every type and reads
// nothing: two types that share only that are read through the value's text.
import {
  isBlank,
  lineOf,
  localeNow,
  NO_LOCALE,
  notComparable,
  patternOf,
  Refused,
  useLocale,
  type ValueTypeDef,
  valueTypeDef,
  valueMembers,
  valueTypeNames,
  valueTypeTags,
} from './valuetypes.ts';
import {
  Kept,
  type Matched,
  type ReadAs,
  readAsOf,
  standsFor,
  TypedValue,
  writtenBy,
  writtenByOf,
} from './kept.ts';
import { BREAK, lookUnbroken, type Span } from './breaks.ts';
import { noMember, readsMember } from './members.ts';
import { PbError, valueShort, withArticle } from '../registry/index.ts';

type Groups = Record<string, string | undefined>;

/** A value read as a type: its plain form, and the type on its line whose writing it is. */
interface Read extends Matched {
  ok: true;
  plain: unknown;
}
/** A value that is not one of a type: the type on its line that says no, and why. */
interface NotRead {
  ok: false;
  level: string;
  why?: string;
  cause?: string;
  /**
   * It is one, and which value of it cannot be told (it could be two, or has more digits than a number
   * holds): what each value it could be is as the type, one that is none of a variant too.
   */
  could?: (Read | NotRead)[];
}

interface Pattern {
  whole: RegExp;
  find: RegExp;
}
const patterns = new WeakMap<ValueTypeDef, Pattern[]>();
/** A type's own writings, compiled once for each definition: the whole value, and in a text. */
function patternsOf(d: ValueTypeDef): Pattern[] {
  let out = patterns.get(d);
  if (!out) {
    out = (d.writings ?? []).map((w) => {
      const re = patternOf(w);
      const flags = re.flags.replace(/[gy]/g, '');
      return { whole: new RegExp(`^(?:${re.source})$`, flags), find: new RegExp(re.source, `${flags}g`) };
    });
    patterns.set(d, out);
  }
  return out;
}

const plain = (v: unknown): boolean =>
  Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null;

/**
 * A value as text: as it is written, a date the ISO way, a pattern's source; keys and lists as what they
 * were read as writes them (the text they came as while they are what it holds), else as JSON.
 */
export function textOf(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? '' : v.toISOString();
  if (v instanceof RegExp) return v.source;
  if (typeof v !== 'object') return String(v);
  if (!plain(v)) return v.toString === Object.prototype.toString ? JSON.stringify(v) : String(v);
  const by = writtenByOf(v);
  if (!by) return JSON.stringify(v);
  const line = lineOf(by.type);
  const was = typeof by.original === 'string' ? readText(line, by.original) : undefined;
  if (was?.ok && sameValue(was.plain, v)) return by.original as string;
  return (line.find((d) => d.write)?.write ?? JSON.stringify)(v);
}

const sameValue = (a: unknown, b: unknown): boolean =>
  a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

/** What the writings of one type make of a text: every plain form they give, or why none does. */
function readBy(
  line: ValueTypeDef[],
  at: number,
  text: string,
): { plain?: unknown; groups: Groups } | NotRead {
  const d = line[at];
  const got: { plain: unknown; groups: Groups }[] = [];
  const no: Refused[] = [];
  for (const [k, p] of patternsOf(d).entries()) {
    const m = p.whole.exec(text) ?? p.whole.exec(text.trim());
    if (!m) continue;
    const groups = m.groups ?? {};
    let v: unknown;
    if (d.read) v = d.read(groups, m[0], k);
    else {
      // Its parent reads what it is written as; with none that does, its plain form is the text.
      const above = readText(line.slice(at + 1), m[0]);
      const parent = line.slice(at + 1).find((x) => x.read);
      if (above?.ok) v = above.plain;
      else if (!parent) v = m[0];
      else if (Object.keys(groups).length) v = parent.read!(groups, m[0], -1);
      else
        v = new Refused(
          above?.why ?? `${withArticle(parent.name)} is not written so`,
          above?.cause,
          above?.could?.flatMap((r) => (r.ok ? [r.plain] : [])),
        );
    }
    if (v instanceof Refused) no.push(v);
    else if (v !== undefined && !got.some((g) => sameValue(g.plain, v))) got.push({ plain: v, groups });
  }
  if (got.length === 1) return got[0];
  if (got.length) {
    const write = line.slice(at).find((x) => x.write)?.write ?? textOf;
    return {
      ok: false,
      level: d.name,
      could: got.map((g) => ({ ok: true, plain: g.plain, level: d.name, groups: g.groups })),
      why: `it could be ${got.map((g) => write(g.plain)).join(' or ')}`,
      cause: line.slice(at).find((x) => x.ambiguous)?.ambiguous,
    };
  }
  const why = [...new Set(no.map((x) => x.why))].join(' and ');
  const could = no.flatMap((x) => x.could ?? []);
  return {
    ok: false,
    level: d.name,
    ...(why ? { why, cause: no.find((x) => x.cause)?.cause } : {}),
    ...(could.length
      ? { could: could.map((p): Read => ({ ok: true, plain: p, level: d.name, groups: {} })) }
      : {}),
  };
}

/** A text read by the nearest type on a line that is written so: as it is written, else as a person reads it. */
function readText(line: ValueTypeDef[], text: string): Read | NotRead | undefined {
  const r = readWritten(line, text);
  const read = r?.ok ? text : text.replace(BREAK, '');
  return read === text ? r : readWritten(line, read);
}

function readWritten(line: ValueTypeDef[], text: string): Read | NotRead | undefined {
  // Text takes anything, so it reads only for itself and for a variant that writes any text its own
  // way (lowercase); for one written its own way (an email) it says nothing.
  const reads = (d: ValueTypeDef, i: number) => i === 0 || d.name !== 'text' || !!line[0].write;
  let no: NotRead | undefined;
  for (const [i, d] of line.entries()) {
    if (!d.writings || !reads(d, i)) continue;
    const r = readBy(line, i, text);
    if (!('ok' in r)) return { ok: true, plain: r.plain, level: d.name, groups: r.groups };
    if (r.could) return r;
    // The one that knows why says it; with none, the widest type on the line is named: it is not even that.
    if (!no?.why) no = r;
  }
  return no;
}

/** Down the line from the type that read it to the type asked: each says whether the value is one of it. */
function comeDown(line: ValueTypeDef[], r: Read, text: string | undefined): Read | NotRead {
  for (let i = line.findIndex((d) => d.name === r.level); i >= 0; i--) {
    const d = line[i];
    const why = d.narrows?.(r.plain);
    if (why) return { ok: false, level: d.name, why };
    // Where the plain form is the text itself, a variant is what its own writings say.
    if (!d.narrows && !d.write && d.name !== r.level && d.writings && typeof r.plain === 'string') {
      const read = text?.replace(BREAK, '');
      const own =
        read !== undefined && patternsOf(d).some((p) => p.whole.test(read) || p.whole.test(read.trim()));
      if (!own) return { ok: false, level: d.name };
    }
  }
  return r;
}

/** The nearest type two lines share, but for `text`, which every kind of text is under. */
const shared = (a: ValueTypeDef[], b: ValueTypeDef[]): ValueTypeDef | undefined =>
  a.find((d) => b.some((x) => x.name === d.name));

/** Read a value as a type: its plain form and the type that read it, or the type that says no and why. */
export function readValue(v: unknown, name: string): Read | NotRead {
  const line = lineOf(name);
  if (!line.length) throw new PbError('E_INPUT', `no value type "${name}"`);
  const typed = readAsOf(v);
  if (typed) {
    // Up to the type the two share, which is exact, and down again: never through text.
    const at = shared(line, lineOf(typed.type));
    if (at) {
      const { plain } = typed;
      const got = { ok: true as const, plain, level: at.name, groups: {} };
      const r = comeDown(line, got, typeof plain === 'string' ? plain : undefined);
      return r.ok ? { ...r, level: typed.level, groups: typed.groups } : r;
    }
    return readText(line, typed.text) ?? { ok: false, level: name };
  }
  if (v instanceof Kept) return readValue(standsFor(v), name);
  if (v === undefined || v === null) return { ok: false, level: name };
  if (typeof v !== 'string') {
    for (const d of line) {
      const p = d.takes?.(v);
      if (p !== undefined)
        return comeDown(line, { ok: true, plain: p, level: d.name, groups: {} }, undefined);
    }
  }
  const text = textOf(v);
  const r = readText(line, text);
  if (r?.ok) return comeDown(line, r, text);
  if (r?.could) return { ...r, could: r.could.map((x) => (x.ok ? comeDown(line, x, text) : x)) };
  if (r?.why && !isBareNumber(v)) return r;
  // A bare number is that many of the type's unit, when it is asked by name.
  const unit = line.find((d) => d.unit)?.unit;
  const by = line.find((d) => d.read);
  if (unit && by && isBareNumber(v)) {
    const p = by.read!({ bare: unit }, text, -1);
    const down = (plain: unknown) => comeDown(line, { ok: true, plain, level: name, groups: {} }, text);
    return p instanceof Refused
      ? {
          ok: false,
          level: name,
          why: p.why,
          cause: p.cause,
          ...(p.could ? { could: p.could.map(down) } : {}),
        }
      : down(p);
  }
  return r ?? { ok: false, level: name };
}

/** A number and nothing else: it says no unit and no currency. */
export const isBareNumber = (v: unknown): boolean =>
  typeof v === 'number' ||
  (typeof v === 'string' && /^\s*[+-]?(?:\d[\d.,]*|[.,]\d+)(?:[eE][+-]?\d+)?\s*$/.test(v));

/** Whether some locale would read a value that none in force reads. */
function readsWithALocale(v: unknown, name: string): boolean {
  const now = localeNow;
  if (now().decimalMark || now().dateOrder) return false;
  try {
    return (
      [
        { decimalMark: '.', dateOrder: 'month-first' },
        { decimalMark: ',', dateOrder: 'day-first' },
      ] as const
    ).some((l) => {
      useLocale(() => ({ ...now(), ...l }));
      return readValue(v, name).ok;
    });
  } finally {
    useLocale(now);
  }
}

/** Why a masked value is not read: what it could be, or what of it is wrong, says the value. */
const unsaid = (r: NotRead): string =>
  r.could
    ? ': it could be more than one, and is masked'
    : ': it is masked, so what is wrong with it is not said';

/** A value shown in a failure: text in quotes, anything else as it is written, told short. */
export const shown = (v: unknown): string => valueShort(typeof v === 'object' ? textOf(v) : (v ?? ''));

/** The member of a type that is itself of a kind (money's `amount` is a number), when one is. */
const memberOfKind = (type: string, kind: string): string | undefined =>
  Object.entries(valueMembers(type)).find(([, m]) => m.kind === kind)?.[0];

/**
 * The failure for a value that is not one of a type: blank (no value is there; a filter skips it
 * quietly), or which type says no and why, pointing to the locale when only a locale would read it.
 */
function unreadable(v: unknown, name: string, r: NotRead): PbError {
  if (isBlank(v))
    return Object.assign(notComparable(`${shown(v)} is blank: there is no value to read as ${name}`), {
      blank: true,
      none: true,
    });
  const typed = readAsOf(v)?.type;
  const other =
    typeof v === 'string' ? writtenAs(v).filter((t) => !lineOf(name).some((d) => d.name === t)) : [];
  const at = r.level === name ? '' : `${r.level}: `;
  const masked = handing.masked(v);
  const why = r.why
    ? masked
      ? unsaid(r)
      : `: ${at}${r.why}`
    : typed
      ? `: it is ${withArticle(typed)}`
      : other.length
        ? `: it is written as ${other.join(' or ')}`
        : at
          ? `: it is not written as ${r.level}`
          : '';
  const part = typed && memberOfKind(typed, name);
  const e = notComparable(
    `${shown(v)} cannot be read as ${name}${why}`,
    (masked ? undefined : r.cause) ??
      (part ? `this may be because a part of it is meant: its ${part} is one` : undefined) ??
      (readsWithALocale(v, name)
        ? NO_LOCALE
        : `this may be because the value is not written as ${name}; a value that is not one is never read as 0 or guessed`),
  );
  if (!r.could) return Object.assign(e, { none: true });
  doubts.set(e, { value: v, as: name });
  return e;
}

/** What a value that could be two things was, and the type it was read as, by the failure that says so. */
const doubts = new WeakMap<object, { value: unknown; as: string }>();
/** The value an error says could be more than one of a type: what is the same of each can still be answered. */
export const inDoubt = (e: unknown): { value: unknown; as: string } | undefined =>
  typeof e === 'object' && e !== null ? doubts.get(e) : undefined;

/** Why a value is not one of a type, as a failure says it; undefined when it is one. */
export function whyNot(v: unknown, name: string): PbError | undefined {
  const r = readValue(v, name);
  return r.ok ? undefined : unreadable(v, name, r);
}

/** The plain form of a value read as a type; a value that is not one of it stops the step, saying why. */
export function plainOf(v: unknown, name: string): unknown {
  const r = readValue(v, name);
  if (r.ok) return r.plain;
  throw unreadable(v, name, r);
}

/** The plain form as text, in the type's own writing when it has one. */
const written = (p: unknown, name: string): string => (lineOf(name).find((d) => d.write)?.write ?? textOf)(p);

/** What hands a value on by the ways that are no kind of value (`mask`, `raw`). */
interface HandingOn {
  on(v: unknown, way: string): unknown;
  /** The value as a comparison uses it: what was put round it comes off. */
  off(v: unknown): unknown;
  /** A value read as another type: what a secret reads as is a secret too. */
  through(v: unknown, read: (v: unknown) => unknown): unknown;
  /** Whether a value holds a secret, so that a failure may not say what it could be. */
  masked(v: unknown): boolean;
}
let handing: HandingOn = {
  on: (v) => v,
  off: (v) => v,
  through: (v, read) => read(v),
  masked: () => false,
};
/** Who hands values on: the steps module, with the template's tagged values. */
export function useHandingOn(h: HandingOn): void {
  handing = h;
}
/** Whether a value holds a secret: a failure never shows it. */
export const holdsSecret = (v: unknown): boolean => handing.masked(v);
/** What is made of a value: of a secret, a secret too. `make` is given it with nothing put round it. */
export const asSecretAs = (v: unknown, make: (bare: unknown) => unknown): unknown => handing.through(v, make);
/** A value without what `mask` or `raw` put round it, for a comparison. */
export const handedOff = (v: unknown): unknown => handing.off(v);

/**
 * Convert a value to a type: up to the type the two share and down again, or through its text. What
 * comes of it is a value of that type: a number, true or false, keys and lists, a pattern and plain text
 * are JavaScript's own, and any other (a date, money, a phone) keeps its type and its original. A
 * value that is not one of the type stops the step.
 */
export function convert(v: unknown, name: string): unknown {
  const line = lineOf(name);
  if (!line.length) throw new PbError('E_INPUT', `no value type "${name}"`);
  // What a value holds is the value itself.
  if (line[0].name === 'value') return v instanceof TypedValue ? v : standsFor(v);
  // One that is read before it is handed on (a key) is read with nothing put round it.
  if (line[0].hands) return handing.on(line[0].writings ? plainOf(handing.off(v), name) : v, line[0].name);
  if (line[0].name === 'data') return v;
  return handing.through(v, (x) => (name === 'text' ? textOf(x) : typedAs(x, line)));
}

/** A value read as the first type of a line, as it is kept. */
function typedAs(x: unknown, line: ValueTypeDef[]): unknown {
  const { name } = line[0];
  const typed = readAsOf(x);
  if (typed?.type === name) return x;
  const r = readValue(x, name);
  if (!r.ok) throw unreadable(x, name, r);
  return keptAs({ type: name, original: typed ? typed.original : standsFor(x), plain: r.plain }, r);
}

/**
 * A value of a type from what it was read as: how it is written is how it came, where that is written
 * the type's own way, else as the type writes it.
 */
export function keptAs(read: ReadAs, by: Matched = matchedBy(read)): unknown {
  const { type, original, plain: p } = read;
  const line = lineOf(type);
  // What JavaScript has a kind of its own for needs nothing put round it.
  const own = typeOf(p);
  if (own && line.some((d) => d.name === own))
    return own === 'structure' ? writtenBy(copyOf(p as object), { type, original }) : p;
  const text =
    typeof original === 'string' && isOf(original, type) && !isBareNumber(original)
      ? original
      : (line.find((d) => d.write)?.write ?? textOf)(p);
  // A way of writing text (lowercase) says nothing of what the text is.
  return line[0].plainText ? text : new TypedValue({ ...read, ...by, text }, partsOf(type, p, by, original));
}

/** Keys, values or a list copied one level deep, so that what is said of it is said of it alone. */
const copyOf = (v: object): object => (Array.isArray(v) ? [...v] : { ...v });

/** The writing a value came as: whose it is, and its groups, for the members that are read from them. */
function matchedBy({ type, original }: ReadAs): Matched {
  if (typeof original === 'string')
    for (const d of lineOf(type))
      for (const p of patternsOf(d)) {
        const m = p.whole.exec(original) ?? p.whole.exec(original.trim());
        if (m) return { level: d.name, groups: m.groups ?? {} };
      }
  return { level: type, groups: {} };
}

const camel = (member: string) => member.replace(/-(.)/g, (_, c: string) => c.toUpperCase());

/**
 * How each member of a value is worked out, by name: from its plain form, or the group of the writing
 * it matched. One read off a secret (`whole`, the value as it came) is a secret too.
 */
function partsOf(
  type: string,
  plain: unknown,
  { level, groups }: Matched,
  whole: unknown,
): Record<string, () => unknown> {
  const has = new Map(Object.entries(valueMembers(type)));
  // A group a definition says nothing of is a member all the same.
  for (const g of Object.keys(groups)) {
    const k = g.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    if (!has.has(k) && !lineOf(level)[0].read) has.set(k, { kind: 'text' });
  }
  return Object.fromEntries(
    [...has].map(([k, m]) => [
      k,
      () => {
        const x = m.from ? m.from(plain, groups) : groups[camel(k)];
        if (x === undefined || x === '') return undefined;
        const part = typeof x === 'string' && m.kind && valueTypeDef(m.kind) ? convert(x, m.kind) : x;
        return handing.through(whole, () => part);
      },
    ]),
  );
}

/** Is a value of a type, as it stands: the question `is a number` asks, and reading one answers. */
export function isOf(v: unknown, name: string): boolean {
  const line = lineOf(name);
  if (!line.length || (line[0].hands && !line[0].writings))
    throw new PbError('E_INPUT', `"is ${withArticle(name)}" cannot be asked: ${name} is no kind of value`, {
      possibleCause: `this may be because ${name} reads something off a thing or hands a value on; the kinds that can be asked are ${valueTypeNames()
        .filter((n) => valueTypeDef(n)?.writings)
        .join(', ')}`,
    });
  if (line[0].name === 'data') return true;
  const typed = readAsOf(v);
  if (typed) return lineOf(typed.type).some((d) => d.name === name) || isOf(typed.text, name);
  if (v instanceof Kept) return isOf(standsFor(v), name);
  if (typeof v !== 'string') {
    if (v === undefined || v === null) return false;
    if (!line.some((d) => d.takes?.(v) !== undefined) && !(typeof v === 'number' && line.some((d) => d.unit)))
      return false;
    return readValue(v, name).ok;
  }
  const r = readValue(v, name);
  // One that could be two of a wider type may be none of this one: 1,234 is a number, and maybe no integer.
  if (!r.ok) return !!r.could && r.level === line[0].name;
  // A variant with writings of its own is what is written so: "red" is a color, and no hex.
  return r.level === name || r.level === line[0].name || !line[0].writings;
}

/** The kinds of value right under `data` that a text is wholly written as (`"$40"` is money), text itself left out. */
export function writtenAs(text: string): string[] {
  return valueTypeNames().filter((n) => {
    const d = valueTypeDef(n);
    if (!d || d.of || d.hands || !d.writings || !valueTypeTags(n).length || n === 'text' || n === 'key')
      return false;
    const r = readText([d], text);
    return !!r && (r.ok || !!r.could);
  });
}

/** Every value of a type in a text, in order, as written. */
export const valuesIn = (text: string, name: string): string[] => lookIn(text, name).kept.map((s) => s.text);

/**
 * The values of a type in a text, in order, and what is only written like one: its own writings (its
 * parent's when it has none) are looked for as one, the longest first where two start together, and what
 * reads is kept.
 */
export function lookIn(text: string, name: string): { kept: Span[]; dropped: Span[] } {
  const line = lineOf(name);
  if (!line.length) throw new PbError('E_INPUT', `no value type "${name}"`);
  const by = line.find((d) => d.writings);
  const spans = lookUnbroken(text, (read) =>
    (by ? patternsOf(by) : [])
      .flatMap((p) =>
        [...read.matchAll(p.find)].map((m): Span => {
          const own = m[0].trim();
          const at = m.index + m[0].indexOf(own);
          return { at, end: at + own.length, text: own };
        }),
      )
      .filter((s) => s.text),
  ).sort((a, b) => a.at - b.at || b.end - a.end);
  const kept: Span[] = [];
  const dropped: Span[] = [];
  for (const s of spans) {
    if (kept.some((k) => s.at < k.end && k.at < s.end)) continue;
    const r = readValue(s.text, name);
    // Keys and lists hold their texts as they are written.
    const own = r.ok && plain(Object(r.plain)) ? { ...s, text: text.slice(s.at, s.end) } : s;
    (r.ok || r.could ? kept : dropped).push(own);
  }
  const apart = dropped.filter(
    (s, i) => ![...kept, ...dropped.slice(0, i)].some((k) => s.at < k.end && k.at < s.end),
  );
  return { kept, dropped: apart };
}

/** A value's members, by name; one it does not have is left out. */
export function membersOf(v: unknown, name: string): Record<string, unknown> {
  const r = readValue(v, name);
  if (!r.ok) return {};
  return Object.fromEntries(
    Object.entries(partsOf(name, r.plain, r, v)).flatMap(([k, get]) => {
      const x = get();
      return x === undefined ? [] : [[k, x]];
    }),
  );
}

/**
 * One member of a value read as a type (`"{{due}}" date's month`). With no type said, a value that is
 * one by itself (a list, a Date) is read as that; a text is no kind of value until a step says which.
 */
export function memberOf(v: unknown, member: string, as?: string): unknown {
  const type = as && as !== 'data' ? as : typeOf(v);
  if (!type && (v === undefined || v === null || v === ''))
    throw new PbError('E_TEMPLATE', `there is nothing to read the ${member} of`, {
      possibleCause: 'this may be because nothing was saved under that name before this step',
    });
  if (!type)
    throw new PbError(
      'E_INPUT',
      `${shown(v)} is text: nothing says which kind of value its ${member} is a part of`,
      {
        possibleCause: `this may be because the kind goes before its member ("{{due}}" date's month)`,
      },
    );
  const has = Object.keys(valueMembers(type));
  const r = readValue(v, type);
  if (!r.ok) throw unreadable(v, type, r);
  const part = partsOf(type, r.plain, r, v)[member];
  if (!part) throw noMember(member, `the value type ${type}`, has);
  return part();
}

/** A value read as a value type, or a member read off it: `as` is the kind of value it was read as before. */
export function readAs(x: unknown, vtype: string | undefined, as?: string): unknown {
  const m = readsMember(vtype);
  if (m) return memberOf(x, m.member, Array.isArray(x) ? undefined : as);
  return vtype && valueTypeDef(vtype) ? convert(x, vtype) : x;
}

/** A value read through types and members in turn (`"{{due}}" date's month`). */
export function readThrough(x: unknown, types: readonly (string | undefined)[]): unknown {
  let as: string | undefined;
  let v = x;
  for (const t of types) {
    v = readAs(v, t, as);
    as = readsMember(t) ? undefined : (t ?? as);
  }
  return v;
}

/** The value type a value has by itself: what it was read as, or what JavaScript says it is; a text has none until a step says. */
export function typeOf(v: unknown): string | undefined {
  const typed = readAsOf(v)?.type;
  if (typed) return typed;
  if (v instanceof Kept) return typeOf(standsFor(v));
  if (typeof v === 'number') return 'number';
  if (typeof v === 'boolean') return 'boolean';
  if (v instanceof Date) return 'date';
  if (v instanceof RegExp) return 'regex';
  return v !== null && typeof v === 'object' && plain(v) ? 'structure' : undefined;
}

/**
 * What a type's examples say that the type does not do, in words: each writing it reads with what
 * it becomes, each it refuses with the type on its line that says no.
 */
export function wrongExamples(name: string): string[] {
  const d = valueTypeDef(name);
  const out: string[] = [];
  for (const [text, want] of Object.entries(d?.reads ?? {})) {
    const r = readValue(text, name);
    // What only the locale settles is settled where the project's locale is in force.
    if (!r.ok && r.could) continue;
    if (!r.ok) out.push(unreadable(text, name, r).message);
    else if (written(r.plain, name) !== want)
      out.push(`"${text}" reads as ${written(r.plain, name)}, not ${want}`);
  }
  for (const [text, level] of Object.entries(d?.refuses ?? {})) {
    const r = readValue(text, name);
    if (r.ok) out.push(`"${text}" is read as ${written(r.plain, name)}, and ${level} should refuse it`);
    else if (r.level !== level) out.push(`"${text}" is refused by ${r.level}, not by ${level}`);
  }
  return out;
}
