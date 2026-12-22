// Dates and times as $ functions (pickleball's date language as the idea): plain-language
// arithmetic, formats with time zones, durations, business days, and comparing within a margin.
// A date, an amount of time and a number of days are read by the value types of those names, so an
// expression and a step read them alike; a time may also be epoch milliseconds or "now", "today",
// "tomorrow", "yesterday". They come out as ISO text (UTC) unless formatted.
import { convert, dateOf, durationMs, durationWords, partOf, plainOf, valuesIn } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';

/** A day a calendar has: JavaScript's end some 270,000 years from now. */
function onCalendar(d: Date): Date {
  if (Number.isNaN(d.getTime())) throw new PbError('E_TEMPLATE', 'no calendar goes that far');
  return d;
}

/** A time: ISO text or a date as the value type `date` reads it, epoch milliseconds, or a word. */
function timeOf(v: unknown): Date {
  if (typeof v === 'number') return onCalendar(new Date(v));
  const day = { yesterday: -1, today: 0, tomorrow: 1 }[String(v).trim().toLowerCase()];
  if (day !== undefined) {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() + day);
    return d;
  }
  if (String(v).trim().toLowerCase() === 'now') return new Date();
  return dateOf(plainOf(v, 'date'));
}

/**
 * A time plus an amount of time, or of calendar time, or both ("1 month 2 days"): months and years
 * move the calendar first ("1 month" from Jan 31 is the end of February), as the value type `date`
 * adds them. A sign counts for all that follows it, up to the next one ("-1 month 2 days" goes back by both).
 */
function addTime(t: unknown, what: unknown): string {
  const adds = partOf('date', 'adds')!;
  let plain = plainOf(timeOf(t), 'date');
  if (typeof what === 'number') plain = adds.duration(plain, durationMs(what), 1);
  else {
    const spans: number[] = [];
    let ms = 0;
    for (const { sign, text } of signed(String(what))) {
      const months = valuesIn(text, 'calendar-span');
      for (const m of months) spans.push(sign * (plainOf(m, 'calendar-span') as number));
      const rest = months
        .reduce((x, m) => x.replace(m, ''), text)
        .replace(/^(?:\s|,|\band\b)+|(?:\s|,|\band\b)+$/g, '');
      if (rest || !months.length) ms += sign * durationMs(rest);
    }
    for (const m of spans) plain = adds['calendar-span'](plain, m, 1);
    plain = adds.duration(plain, ms, 1);
  }
  return onCalendar(dateOf(plain)).toISOString();
}

/** The pieces of an amount, each with the sign in front of it. */
function signed(text: string): { sign: 1 | -1; text: string }[] {
  return text
    .trim()
    .split(/(?=(?<!\d)[+-]\s*\d)/)
    .map((x) => ({ sign: x.startsWith('-') ? -1 : 1, text: x.replace(/^[+-]\s*/, '') }));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The parts of a time in a zone (IANA name, "UTC" or "local"). */
function partsIn(d: Date, zone = 'UTC') {
  const tz = zone === 'local' ? undefined : zone;
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
    timeZoneName: 'longOffset',
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  const off = /GMT([+-]\d\d:\d\d)?/.exec(p.timeZoneName ?? '')?.[1] ?? '+00:00';
  return {
    y: p.year,
    M: p.month,
    d: p.day,
    H: p.hour,
    m: p.minute,
    s: p.second,
    E: p.weekday,
    off,
    ms: String(d.getUTCMilliseconds()).padStart(3, '0'),
  };
}

/**
 * Format a time: tokens yyyy, yy, MMMM is not used; MMM (Jan), MM, M, dd, d, EEE (Mon), HH, H,
 * hh, h, a, mm, ss, SSS, XXX (offset), and 'quoted text'. "iso" gives ISO text with the
 * zone's offset; "epoch" gives milliseconds.
 */
function formatTime(t: unknown, pattern = 'iso', zone = 'UTC'): string | number {
  const d = timeOf(t);
  if (pattern === 'epoch') return d.getTime();
  const p = partsIn(d, zone);
  if (pattern === 'iso')
    return `${p.y}-${p.M}-${p.d}T${p.H}:${p.m}:${p.s}${p.off === '+00:00' ? 'Z' : p.off}`;
  const h12 = ((Number(p.H) + 11) % 12) + 1;
  const tokens: Record<string, string> = {
    yyyy: p.y,
    yy: p.y.slice(2),
    MMM: MONTHS[Number(p.M) - 1],
    MM: p.M,
    M: String(Number(p.M)),
    dd: p.d,
    d: String(Number(p.d)),
    EEE: p.E,
    HH: p.H,
    H: String(Number(p.H)),
    hh: String(h12).padStart(2, '0'),
    h: String(h12),
    a: Number(p.H) < 12 ? 'AM' : 'PM',
    mm: p.m,
    ss: p.s,
    SSS: p.ms,
    XXX: p.off === '+00:00' ? 'Z' : p.off,
  };
  return pattern.replace(/'([^']*)'|yyyy|yy|MMM|MM|M|dd|d|EEE|HH|H|hh|h|a|mm|ss|SSS|XXX/g, (m, lit) =>
    lit !== undefined ? lit : tokens[m],
  );
}

const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** The weekdays off work, as yyyy-mm-dd: the holidays (a list of dates, or one) that fall on no weekend. */
const daysOff = (holidays: unknown): Set<string> =>
  new Set(
    (Array.isArray(holidays) ? holidays : [holidays])
      .map((h) => timeOf(h))
      .filter((d) => !isWeekend(d))
      .map(ymd),
  );
const worked = (d: Date, off: Set<string>): boolean => !isWeekend(d) && !off.has(ymd(d));

/** True on a weekday that is not one of the holidays (a list of dates). */
function isBusinessDay(t: unknown, holidays: unknown = []): boolean {
  return worked(timeOf(t), daysOff(holidays));
}

/** n business days later (or earlier, for a negative n), skipping weekends and holidays. */
function addBusinessDays(t: unknown, n: unknown, holidays: unknown = []): string {
  const d = new Date(timeOf(t));
  const days = plainOf(n, 'integer') as number;
  const off = daysOff(holidays);
  const step = days < 0 ? -1 : 1;
  const on = (by: number) => {
    d.setUTCDate(d.getUTCDate() + by * step);
    return ymd(onCalendar(d));
  };
  let left = Math.abs(days);
  while (left > 0) {
    // Whole weeks at once, five days of work in each, less the days off among them; the last days one
    // at a time, so that it ends on one that is worked.
    const weeks = Math.floor((left - 1) / 5);
    if (weeks) {
      const ends = [ymd(d), on(weeks * 7)];
      const [from, to] = step > 0 ? ends : ends.toReversed();
      const within = (h: string) => (step > 0 ? h > from && h <= to : h >= from && h < to);
      left -= weeks * 5 - [...off].filter(within).length;
    } else {
      on(1);
      if (worked(d, off)) left--;
    }
  }
  return d.toISOString();
}

/** The next business day on or after a time. */
function businessDayOnOrAfter(t: unknown, holidays: unknown = []): string {
  const d = new Date(timeOf(t));
  const off = daysOff(holidays);
  while (!worked(d, off)) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

/** Milliseconds from a to b. */
function timeBetween(a: unknown, b: unknown): number {
  return timeOf(b).getTime() - timeOf(a).getTime();
}

/** True when two times are within a margin of each other ("5 minutes"). */
function withinTime(a: unknown, b: unknown, margin: unknown): boolean {
  return Math.abs(timeBetween(a, b)) <= durationMs(margin);
}

const FUNCTIONS: Record<string, [(...a: unknown[]) => unknown, string]> = {
  time: [
    (t) => timeOf(t).toISOString(),
    '$time(x): a time as ISO text; x is ISO text, epoch ms, now, today, tomorrow or yesterday.',
  ],
  addTime: [
    addTime,
    '$addTime(t, "2 days 3 hours"): a time plus a duration; months and years move the calendar; a sign counts for all that follows it ("-1 month 2 days" goes back by both).',
  ],
  formatTime: [
    (t, ...how) => formatTime(t, ...(how as [string?, string?])),
    '$formatTime(t, "yyyy-MM-dd HH:mm", "America/Phoenix"): a time formatted (yyyy MM dd HH mm ss SSS EEE MMM h a XXX, \'text\'), in a zone; "iso" or "epoch".',
  ],
  duration: [(t) => convert(t, 'duration'), '$duration("2 hours 30 minutes"): a duration in milliseconds.'],
  humanDuration: [
    (ms) => durationWords(durationMs(ms)),
    '$humanDuration(ms): milliseconds as words ("2 hours 30 minutes").',
  ],
  timeBetween: [timeBetween, '$timeBetween(a, b): milliseconds from a to b.'],
  withinTime: [withinTime, '$withinTime(a, b, "5 minutes"): true when two times are that close.'],
  isBusinessDay: [
    isBusinessDay,
    '$isBusinessDay(t, holidays): a weekday not in the holidays (a list of dates).',
  ],
  addBusinessDays: [
    addBusinessDays,
    '$addBusinessDays(t, n, holidays): n business days later, skipping weekends and holidays.',
  ],
  businessDayOnOrAfter: [
    businessDayOnOrAfter,
    '$businessDayOnOrAfter(t, holidays): that day, or the next business day.',
  ],
};

/**
 * The time functions, each asked only with what it is given: a name that finds nothing is refused,
 * never read as today, as no holidays or as the format there is by default.
 */
export const TIME_FUNCTIONS: typeof FUNCTIONS = Object.fromEntries(
  Object.entries(FUNCTIONS).map(([name, [fn, help]]) => [
    name,
    [
      (...given: unknown[]) => {
        for (let i = 0; i < Math.max(given.length, fn.length); i++)
          if (given[i] === undefined || given[i] === null)
            throw new PbError(
              'E_TEMPLATE',
              `$${name} was given nothing in its ${['first', 'second', 'third', 'fourth'][i]} place`,
              {
                possibleCause:
                  'this may be because nothing saved that name before this step, or it is written another way; the time it is now is "now", and the day it is "today"',
              },
            );
        return fn(...given);
      },
      help,
    ],
  ]),
);
