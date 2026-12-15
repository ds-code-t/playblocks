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
import { US_ZIP_BITS } from './uszips.ts';

export interface ValueTypeDef {
  name: string;
  /** What a value of the type looks like, as a regex source (no anchors: it finds it in text). */
  pattern: string;
  /** Flags for the pattern (i for any case). */
  flags?: string;
  /** Its own check on a candidate the pattern found (a real date, a ZIP code that exists). */
  check?: (text: string) => boolean;
  /** The type it is a variant of (`loose-address` of `address`): shown in the editor, nothing more. */
  of?: string;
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

/** The milliseconds a unit word stands for, in its one or many form (`hour`, `hours`), or undefined. */
export function unitOf(word: string): number | undefined {
  const w = word.toLowerCase();
  return DURATION_UNITS[w] ?? (w.endsWith('s') ? DURATION_UNITS[w.slice(0, -1)] : undefined);
}
/** The unit a word names (hours, hour, hrs, h …), or undefined. */
export function durationUnit(word: string): number | undefined {
  const w = word.toLowerCase();
  const unit = unitOf(w);
  if (unit !== undefined) return unit;
  return (
    {
      ms: 1,
      s: 1000,
      sec: 1000,
      secs: 1000,
      m: 60_000,
      min: 60_000,
      mins: 60_000,
      h: 3_600_000,
      hr: 3_600_000,
      hrs: 3_600_000,
      d: 86_400_000,
    } as Record<string, number>
  )[w];
}

const TYPES = new Map<string, ValueTypeDef>();
const SHIPPED = new Set<string>();
/** A profile's own value types (Dan, 2026-12-14 1:47 PM: every word in the profile chain): name, then profile. */
const SCOPED = new Map<string, Map<string, ValueTypeDef>>();
/** The profiles in force, outermost first: the runner tells the lexicon (it knows the settings). */
let inForce: () => string[] = () => [];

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
  for (const d of BUILT_IN) TYPES.set(d.name, d);
}

/** The definition in force: the innermost profile's own, else the project's or the shipped one. */
export function valueTypeDef(name: string, profiles: string[] = inForce()): ValueTypeDef | undefined {
  const by = SCOPED.get(name);
  if (by) for (const p of [...profiles].reverse()) if (by.has(p)) return by.get(p);
  return TYPES.get(name);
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

const plainNumber = (s: string) => s.trim().replace(/(?<=\d),(?=\d{3}\b)/g, '');
const isNumberText = (s: string) => {
  const t = plainNumber(s);
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(t) && Number.isFinite(Number(t));
};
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

/** A US address: the ZIP code exists, and its state is the one the address names. */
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
  return !!st && STATES.has(st) && zipExists(m[2]) && zipState(m[2]) === st;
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
    pattern: String.raw`[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?|[+-]?\.\d+`,
    check: isNumberText,
    about: 'A number: digits, with a sign, a decimal point and thousands commas as written',
    examples: ['42', '-3.5', '1,234.50'],
    generate: () => String(Math.round(Math.random() * 100000) / 100),
  },
  {
    name: 'float',
    about: 'A number with a decimal point.',
    of: 'number',
    pattern: String.raw`[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?|[+-]?\.\d+`,
    check: isNumberText,
    examples: ['0.5'],
  },
  {
    name: 'integer',
    about: 'A whole number.',
    of: 'number',
    pattern: String.raw`[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?![.\d])`,
    check: (s) => isNumberText(s) && Number.isInteger(Number(plainNumber(s))),
    examples: ['7', '-12', '1,000'],
    generate: () => String(Math.floor(Math.random() * 2000) - 1000),
  },
  {
    name: 'count',
    about: 'How many there are: a whole number from 0.',
    of: 'integer',
    pattern: String.raw`(?<![-+\d])\d+(?![.\d])`,
    check: (s) => /^\d+$/.test(s.trim()),
    examples: ['0', '12'],
    generate: () => String(Math.floor(Math.random() * 100)),
  },
  {
    name: 'date',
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
  },
  {
    name: 'time',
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
  },
  {
    name: 'color',
    about: 'A colour written as hex, rgb() or hsl().',
    pattern: String.raw`#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|(?:rgb|hsl)a?\([^)]*\)`,
    examples: ['#d32f2f', 'rgb(0, 128, 0)'],
    generate: () =>
      `#${Math.floor(Math.random() * 0xffffff)
        .toString(16)
        .padStart(6, '0')}`,
  },
  {
    name: 'email',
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
    pattern: String.raw`\b\d{1,6}\s+[A-Za-z0-9.'#-]+(?:\s+[A-Za-z0-9.'#-]+)*,\s*(?:[A-Za-z0-9.'#-]+(?:\s+[A-Za-z0-9.'#-]+)*,\s*)?[A-Za-z][A-Za-z .'-]*,\s*${STATE_WORD}\s+\d{5}(?:-\d{4})?\b`,
    check: addressHolds,
    about: 'A US street address whose ZIP code exists and belongs to the state it names (the US Census list)',
    examples: ['200 W Washington St, Phoenix, AZ 85003'],
    generate: () => {
      const st = pick(Object.keys(CITIES));
      return `${1 + Math.floor(Math.random() * 9000)} ${pick(STREETS)}, ${CITIES[st]}, ${st} ${zipIn(st)}`;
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
    about: 'A UUID: 32 hex digits in five groups.',
    pattern: String.raw`\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b`,
    examples: ['123e4567-e89b-12d3-a456-426614174000'],
    generate: () => crypto.randomUUID(),
  },
];

for (const d of BUILT_IN) {
  TYPES.set(d.name, d);
  SHIPPED.add(d.name);
}
