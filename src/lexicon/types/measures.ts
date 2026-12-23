// Amounts in units: time, data, lengths, shares, and calendar time. A unit is a variant of its type,
// in which a bare number is that many of it (`"2" megabyte`).
import { plainOf } from '../reading.ts';
import { madeOf, Refused, refused, unsettled, type ValueTypeDef } from '../valuetypes.ts';
import { amountText, DIGITS, numberOr, numberText } from './number.ts';

/**
 * The units of a duration, in milliseconds: a unit that says how a value is written is a variant of
 * its type, so `2 hours` is a duration written in hours. One row per unit; the singular is read too
 * (1 hour).
 */
export const DURATION_UNITS: Readonly<Record<string, number>> = {
  millisecond: 1,
  second: 1000,
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
  week: 604_800_000,
};

/** The units of calendar time, in months. */
const CALENDAR_UNITS: Readonly<Record<string, number>> = { month: 1, year: 12 };

const literal = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface Measure {
  name: string;
  about: string;
  units: Record<string, number>;
  /** Other spellings of the units in text (`MB`, `px`, `%`), by the unit they are. */
  short: Record<string, string>;
  unit: string;
  /** Several amounts make one: `2 hours 30 minutes`. */
  several?: boolean;
  plural?: Record<string, string>;
  reads: Record<string, string>;
  refuses: Record<string, string>;
  tags?: string[];
  near?: ValueTypeDef['near'];
  /** How far apart two are the same: half of the last place one is written to; none unless given. */
  tolerance?: number;
  /** An amount as a person writes it. */
  write: NonNullable<ValueTypeDef['write']>;
  generate?: ValueTypeDef['generate'];
}

function measured(def: Measure): ValueTypeDef[] {
  const many = (u: string) => def.plural?.[u] ?? `${u}s`;
  const words = new Map<string, string>();
  for (const u of Object.keys(def.units)) for (const w of [u, many(u)]) words.set(w.toLowerCase(), u);
  for (const [w, u] of Object.entries(def.short)) words.set(w.toLowerCase(), u);
  const word = `(?:${[...words.keys()]
    .sort((a, b) => b.length - a.length)
    .map(literal)
    .join('|')})`;
  // A unit ends where its word does; the next amount may follow it at once (`1h30m`).
  const unit = def.several ? `${word}(?=(?:${DIGITS}\\s*${word})*(?![\\w%]))` : `${word}(?![\\w%])`;
  const one = `${DIGITS}\\s*${unit}`;
  const next = def.several ? `(?:(?:\\s*,\\s*|\\s+and\\s+|\\s*)${one})*` : '';
  // A comma right after a unit parts two amounts (`1h,30m`), and begins no decimal.
  const part = new RegExp(`(?!(?<=[a-z]),)(${DIGITS})\\s*(${unit})`, 'gi');
  const root: ValueTypeDef = {
    name: def.name,
    about: def.about,
    // An amount in units has an order (greater than, less than).
    tags: def.tags ?? ['orderable'],
    writings: [new RegExp(`(?<![\\d.,])(?<sign>[+-]?)${one}${next}`, 'i')],
    read: (g, text) => {
      // A bare number is in the unit asked for, or the type's own.
      const parts = g.bare
        ? [[text.replace(/^\s*[+-]/, ''), g.bare]]
        : [...text.matchAll(part)].map((m) => [m[1], words.get(m[2].toLowerCase())!]);
      const sign = /^\s*-/.test(text) ? -1 : 1;
      let sums = [0];
      let doubt: Refused | undefined;
      for (const [digits, u] of parts) {
        const n = madeOf(numberOr(digits), (x) => sign * x * def.units[u]);
        if (n instanceof Refused && !n.could) return n;
        if (n instanceof Refused) doubt ??= n;
        const each = n instanceof Refused ? (n.could as number[]) : [n];
        sums = sums.flatMap((sum) => each.map((x) => sum + x));
      }
      return doubt ? unsettled(doubt.why, doubt.cause, sums) : sums[0];
    },
    units: def.units,
    unit: def.unit,
    adds: { [def.name]: (p, amount, sign) => Number(p) + sign * Number(amount) },
    tolerance: def.tolerance ?? 0,
    near: def.near ?? { fraction: 0.05 },
    reads: def.reads,
    refuses: def.refuses,
    write: def.write,
    ...(def.generate ? { generate: def.generate } : {}),
  };
  const variants = Object.entries(def.units).map(([u, size]): ValueTypeDef => {
    const plain = def.write(2 * size);
    return {
      name: u,
      of: def.name,
      about: `A ${def.name} in ${many(u)}: a bare number is that many.`,
      unit: u,
      reads: { '2': plain, [`2 ${many(u)}`]: plain },
      refuses: { soon: def.name },
    };
  });
  return [root, ...variants];
}

/** An amount of time in milliseconds, as `duration` reads it ("2 hours 30 minutes", "90s"); a number is milliseconds. */
export const durationMs = (v: unknown): number => plainOf(v, 'duration') as number;

/** An amount of data in bytes, as `size` reads it ("2 GB", "500 megabytes"); a number is bytes. */
export const sizeBytes = (v: unknown): number => plainOf(v, 'size') as number;

/** Milliseconds as words: 9000000 is `2 hours 30 minutes`; what is less than a second is in `ms`. */
export function durationWords(ms: number): string {
  let left = Math.abs(ms);
  const out: string[] = [];
  for (const u of ['day', 'hour', 'minute', 'second']) {
    const n = Math.floor(left / DURATION_UNITS[u]);
    if (n) out.push(`${n} ${u}${n === 1 ? '' : 's'}`);
    left -= n * DURATION_UNITS[u];
  }
  if (left || !out.length) out.push(`${amountText(String(Math.round(left * 1000) / 1000))} ms`);
  return `${ms < 0 ? '-' : ''}${out.join(' ')}`;
}

/** Bytes in the largest unit that says them in two decimals or fewer: 2000000 is `2 MB`. */
function sizeWords(p: unknown): string {
  const bytes = Number(p);
  for (const [unit, size] of [
    ['TB', 1e12],
    ['GB', 1e9],
    ['MB', 1e6],
    ['KB', 1e3],
  ] as const) {
    if (Math.abs(bytes) >= size && bytes % (size / 100) === 0)
      return `${amountText(numberText(bytes / size))} ${unit}`;
  }
  return `${amountText(numberText(bytes))} ${Math.abs(bytes) === 1 ? 'byte' : 'bytes'}`;
}

/** Months as words: 24 is `2 years`. */
const calendarWords = (p: unknown): string => {
  const n = Number(p);
  const [by, word] = n && n % 12 === 0 ? [n / 12, 'year'] : [n, 'month'];
  return `${by} ${word}${Math.abs(by) === 1 ? '' : 's'}`;
};

export const MEASURES: ValueTypeDef[] = [
  ...measured({
    name: 'duration',
    about:
      'An amount of time, in one of its units or several (90 minutes, 2 hours 30 minutes); a bare number is milliseconds.',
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
      w: 'week',
    },
    unit: 'millisecond',
    several: true,
    write: (p) => durationWords(Number(p)),
    reads: {
      '90 minutes': '1 hour 30 minutes',
      '1.5 h': '1 hour 30 minutes',
      '2 hours 30 minutes': '2 hours 30 minutes',
      '1h30m': '1 hour 30 minutes',
      '250 ms': '250 ms',
    },
    refuses: { soon: 'duration', '2 months': 'duration', '1h30': 'duration' },
    generate: () => `${Math.floor(Math.random() * 120) + 1} minutes`,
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
    write: sizeWords,
    reads: { '2 MB': '2 MB', '512 bytes': '512 bytes', '1.5 GiB': '1610612736 bytes' },
    refuses: { large: 'size' },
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
    reads: { '16px': '16px', '2.54 cm': '96px', '1 inch': '96px' },
    refuses: { '2em': 'length' },
    // Written to a thousandth of a pixel, so one that is written and read back is the same.
    tolerance: 0.0005,
    write: (p) => `${amountText(String(Math.round(Number(p) * 1000) / 1000))}px`,
    generate: () => `${Math.floor(Math.random() * 400)}px`,
  }),
  ...measured({
    name: 'percentage',
    about: 'A share in percent: 50% and 50 percent are the same, and a bare number is percent.',
    units: { percent: 1 },
    short: { '%': 'percent' },
    plural: { percent: 'percent' },
    unit: 'percent',
    reads: { '50%': '50%', '12.5 percent': '12.5%' },
    refuses: { half: 'percentage' },
    write: (p) => `${amountText(String(Math.round(Number(p) * 1e6) / 1e6))}%`,
    generate: () => `${Math.floor(Math.random() * 101)}%`,
  }),
  {
    name: 'calendar-span',
    about:
      'Calendar time: months and years. How long one is depends on the date it is added to, so it is no duration: one month after January 31 is the end of February.',
    writings: [/(?<![\d.,])(?<sign>[+-]?)(?<amount>\d+)\s*(?<unit>months?|years?)\b/i],
    read: (g, t) => {
      if (g.bare && !/^\s*[+-]?\d+\s*$/.test(t)) return refused('it is not whole');
      const n = Number(g.bare ? t : g.amount);
      const size = CALENDAR_UNITS[g.bare ?? g.unit!.toLowerCase().replace(/s$/, '')];
      return (g.sign === '-' ? -n : n) * size;
    },
    write: calendarWords,
    adds: { 'calendar-span': (p, amount, sign) => Number(p) + sign * Number(amount) },
    units: CALENDAR_UNITS,
    unit: 'month',
    reads: { '1 month': '1 month', '2 years': '2 years', '18 months': '18 months' },
    refuses: { '1.5 months': 'calendar-span', '3 days': 'calendar-span' },
  },
  ...Object.entries(CALENDAR_UNITS).map(
    ([u, size]): ValueTypeDef => ({
      name: u,
      of: 'calendar-span',
      about: `Calendar time in ${u}s: a bare number is that many.`,
      unit: u,
      reads: { '2': calendarWords(2 * size), [`2 ${u}s`]: calendarWords(2 * size) },
      refuses: { '3 days': 'calendar-span' },
    }),
  ),
];
