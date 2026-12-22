// Dates and times of day, and an amount of calendar time (months and years), whose length depends
// on the date it is added to. The one place a date or a time is read from text.
import { localeNow, NO_LOCALE, refused, type ValueTypeDef } from '../valuetypes.ts';

const DAY = 86_400_000;

const isReal = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const dayOf = (y: number, m: number, d: number) =>
  isReal(y, m, d) ? Date.UTC(y, m - 1, d) / DAY : refused(`no calendar has month ${m}, day ${d}`);

/** A date's plain form (days since 1970-01-01, the time of day as the fraction) as a JavaScript Date, in UTC. */
export const dateOf = (plain: unknown): Date => new Date(Math.round(Number(plain) * DAY));
/** A JavaScript Date as a date's plain form. */
const plainDate = (d: Date): number => d.getTime() / DAY;

const isoText = (p: unknown): string => {
  const iso = dateOf(p).toISOString();
  return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.replace('.000Z', 'Z');
};

/** A date some months later: the same day of the month, or the last one the month has. */
function monthsOn(plain: unknown, months: number): number {
  const d = dateOf(plain);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return plainDate(d);
}

const ISO = String.raw`(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})(?:[T ](?<hour>\d{2}):(?<minute>\d{2})(?::(?<second>\d{2}(?:\.\d+)?))?(?<zone>Z|[+-]\d{2}:?\d{2})?)?`;

const readIso = (g: Record<string, string | undefined>, t: string) => {
  const day = dayOf(Number(g.year), Number(g.month), Number(g.day));
  if (typeof day !== 'number' || g.hour === undefined) return day;
  const ms = Date.parse(`${t.trim().replace(' ', 'T')}${g.zone ? '' : 'Z'}`);
  return Number.isNaN(ms) ? refused(`no clock shows ${g.hour}:${g.minute}`) : ms / DAY;
};

/** A time of day as seconds after midnight (9:30 PM is 77400). */
function readClock(g: Record<string, string | undefined>) {
  const [h, min, sec] = [Number(g.hours), Number(g.minutes), Number(g.seconds ?? 0)];
  const half = g.half?.[0].toLowerCase();
  if (min > 59 || sec > 59 || (half ? h < 1 || h > 12 : h > 23))
    return refused(`no clock shows ${g.hours}:${g.minutes}${g.seconds ? `:${g.seconds}` : ''}`);
  return (half ? (h % 12) + (half === 'p' ? 12 : 0) : h) * 3600 + min * 60 + sec;
}

/** Seconds after midnight as a 24-hour time (`21:05`, with seconds when it has any). */
function clock(p: unknown): string {
  const n = Math.floor(Number(p));
  const two = (x: number) => String(x).padStart(2, '0');
  const s = n % 60;
  return `${two(Math.floor(n / 3600) % 24)}:${two(Math.floor((n % 3600) / 60))}${s ? `:${two(s)}` : ''}`;
}

/** An instant counted from 1970 in one unit, as a date. */
const epoch = (unit: string, size: number, digits: string): ValueTypeDef => ({
  name: `epoch-${unit}`,
  of: 'date',
  about: `A date written as the ${unit} since the start of 1970 (UTC), as programs count time.`,
  writings: [`-?${digits}`],
  takes: (v) => (typeof v === 'number' ? (v * size) / DAY : undefined),
  read: (_g, t) => (Number(t) * size) / DAY,
  write: (p) => String(Math.round((Number(p) * DAY) / size)),
  reads: size === 1 ? { '1700000000000': '1700000000000' } : { '1700000000': '1700000000' },
  refuses: { soon: 'date' },
});

export const DATES: ValueTypeDef[] = [
  {
    name: 'date',
    tags: ['dated'],
    about:
      'A real calendar date, with a time of day when one is written: ISO ("2026-12-12", "2026-12-12T09:30Z"), or day and month either way round, where only one way is a date or the locale says which.',
    writings: [
      ISO,
      // Month first and day first: two writings, and the locale takes one away.
      String.raw`(?<!\d)(?<month>\d{1,2})[/.-](?<day>\d{1,2})[/.-](?<year>\d{4})(?!\d)`,
      String.raw`(?<!\d)(?<day>\d{1,2})[/.-](?<month>\d{1,2})[/.-](?<year>\d{4})(?!\d)`,
    ],
    read: (g, t, at) => {
      if (at === 0) return readIso(g, t);
      const order = localeNow().dateOrder;
      if (order && order !== (at === 1 ? 'month-first' : 'day-first')) return undefined;
      return dayOf(Number(g.year), Number(g.month), Number(g.day));
    },
    takes: (v) => (v instanceof Date && !Number.isNaN(v.getTime()) ? plainDate(v) : undefined),
    write: isoText,
    members: {
      year: {
        kind: 'integer',
        about: 'its year',
        from: (p) => dateOf(p).getUTCFullYear(),
        example: `ensure "2026-12-24" date's year is 2026`,
      },
      month: {
        kind: 'integer',
        about: 'its month, from 1',
        from: (p) => dateOf(p).getUTCMonth() + 1,
        example: `ensure "2026-12-24" date's month is 12`,
      },
      day: {
        kind: 'integer',
        about: 'its day of the month',
        from: (p) => dateOf(p).getUTCDate(),
        example: `ensure "2026-12-24" date's day is 24`,
      },
    },
    adds: {
      duration: (p, amount, sign) => Number(p) + (sign * Number(amount)) / DAY,
      'calendar-span': (p, amount, sign) => monthsOn(p, sign * Number(amount)),
    },
    ambiguous: NO_LOCALE,
    reads: {
      '2026-12-12': '2026-12-12',
      '13/10/2026': '2026-10-13',
      '2026-12-12T09:30Z': '2026-12-12T09:30:00Z',
    },
    refuses: { '2026-02-30': 'date', '12/10/2026': 'date', '1700000000000': 'date' },
    generate: () =>
      isoText(
        Date.UTC(
          2020 + Math.floor(Math.random() * 8),
          Math.floor(Math.random() * 12),
          1 + Math.floor(Math.random() * 28),
        ) / DAY,
      ),
    near: { by: 1 },
  },
  {
    name: 'iso-date',
    of: 'date',
    about: 'A date written the ISO way: year, month and day, and the time after a T ("2026-12-12").',
    writings: [ISO],
    read: readIso,
    write: isoText,
    reads: { '2026-12-12': '2026-12-12', '13/10/2026': '2026-10-13' },
    refuses: { '2026-02-30': 'iso-date' },
  },
  epoch('milliseconds', 1, String.raw`\d{10,}`),
  epoch('seconds', 1000, String.raw`\d{7,}`),
  {
    name: 'time',
    tags: ['dated'],
    about: 'A time of day: hours and minutes, with seconds and AM or PM as written.',
    writings: [
      String.raw`(?<![\d:])(?<hours>\d{1,2}):(?<minutes>\d{2})(?::(?<seconds>\d{2}))?(?:\s?(?<half>[AaPp])\.?[Mm]\.?)?(?![\d:])`,
    ],
    read: readClock,
    write: clock,
    members: {
      hours: {
        kind: 'integer',
        about: 'its hours, from 0 to 23',
        from: (p) => Math.floor(Number(p) / 3600),
        example: `ensure "9:30 PM" time's hours is 21`,
      },
      minutes: {
        kind: 'integer',
        about: 'its minutes',
        from: (p) => Math.floor((Number(p) % 3600) / 60),
        example: `ensure "9:30 PM" time's minutes is 30`,
      },
      seconds: {
        kind: 'integer',
        about: 'its seconds',
        from: (p) => Math.floor(Number(p) % 60),
        example: `ensure "21:05:10" time's seconds is 10`,
      },
    },
    adds: {
      duration: (p, amount, sign) =>
        (((Number(p) + (sign * Number(amount)) / 1000) % 86_400) + 86_400) % 86_400,
    },
    reads: { '9:30': '09:30', '21:05:10': '21:05:10', '9:30 PM': '21:30' },
    refuses: { '25:00': 'time', '13:00 PM': 'time', noon: 'time' },
    generate: () => clock(Math.floor(Math.random() * 1440) * 60),
    near: { by: 300 },
  },
  {
    name: 'minute-time',
    of: 'time',
    about: 'A time of day to the minute: seconds are not counted when it is compared.',
    writings: [
      String.raw`(?<![\d:])(?<hours>\d{1,2}):(?<minutes>\d{2})(?:\s?(?<half>[AaPp])\.?[Mm]\.?)?(?![\d:])`,
    ],
    read: readClock,
    write: (p) => clock(Math.floor(Number(p) / 60) * 60),
    reads: { '10:05': '10:05', '9:30 PM': '21:30', '10:05:30': '10:05' },
    refuses: { '25:00': 'minute-time' },
    step: 60,
  },
];
