// Dates and times as $ functions (Phase 52; pickleball's date language as the idea): plain-language
// arithmetic, formats with time zones, durations, business days, and comparing within a margin.
// Times go in as ISO text, epoch milliseconds or "now", "today", "tomorrow", "yesterday"; they
// come out as ISO text (UTC) unless formatted.
import { PbError } from '../registry/index.ts';

const UNITS: Record<string, number> = {
  ms: 1,
  millisecond: 1,
  s: 1000,
  sec: 1000,
  second: 1000,
  m: 60_000,
  min: 60_000,
  minute: 60_000,
  h: 3_600_000,
  hr: 3_600_000,
  hour: 3_600_000,
  d: 86_400_000,
  day: 86_400_000,
  w: 604_800_000,
  week: 604_800_000,
};

/** "2 hours 30 minutes", "1.5 hours", "-3 days", "90s" -> milliseconds. Months and years are calendar steps. */
export function durationMs(text: unknown): number {
  if (typeof text === 'number') return text;
  const t = String(text ?? '').trim();
  if (!t) throw new PbError('E_INPUT', 'an empty duration');
  let total = 0;
  let any = false;
  const re = /([+-]?\d+(?:\.\d+)?)\s*([a-z]+)/gi;
  let rest = t;
  for (const m of t.matchAll(re)) {
    const w = m[2].toLowerCase();
    const f = UNITS[w] ?? UNITS[w.replace(/s$/, '')];
    if (!f)
      throw new PbError('E_INPUT', `unknown time unit "${m[2]}" in "${t}"`, {
        possibleCause:
          'the unit may be misspelt (ms, seconds, minutes, hours, days, weeks; months and years: $addTime)',
      });
    total += Number(m[1]) * f;
    any = true;
    rest = rest.replace(m[0], '');
  }
  if (!any || rest.replace(/[\s,and]+/gi, '') !== '')
    throw new PbError('E_INPUT', `can't read the duration "${t}"`);
  return total;
}

/** A time from ISO text, epoch ms, or a word. */
export function timeOf(v: unknown): Date {
  if (v === undefined || v === null || v === '' || v === 'now') return new Date();
  if (v instanceof Date) return v;
  if (typeof v === 'number') return new Date(v);
  const w = String(v).trim().toLowerCase();
  const day = (n: number) => {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() + n);
    return d;
  };
  if (w === 'today') return day(0);
  if (w === 'tomorrow') return day(1);
  if (w === 'yesterday') return day(-1);
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime()))
    throw new PbError('E_INPUT', `can't read the time "${v}"`, {
      possibleCause:
        'the time may be written in another form (ISO text such as 2026-01-31T09:00:00Z, epoch ms, now, today)',
    });
  return d;
}

/** time plus a duration; months and years move the calendar ("1 month" from Jan 31 is the end of February). */
export function addTime(t: unknown, what: unknown): string {
  const d = new Date(timeOf(t));
  let text = String(what);
  for (const m of text.matchAll(/([+-]?\d+)\s*(months?|years?|mo|y)\b/gi)) {
    const n = Number(m[1]) * (/^y/i.test(m[2]) ? 12 : 1);
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + n);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    text = text.replace(m[0], '');
  }
  if (text.replace(/[\s,and]+/gi, '')) d.setTime(d.getTime() + durationMs(text));
  return d.toISOString();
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
 * hh, h, a (AM/PM), mm, ss, SSS, XXX (offset), and 'quoted text'. "iso" gives ISO text with the
 * zone's offset; "epoch" gives milliseconds.
 */
export function formatTime(t: unknown, pattern = 'iso', zone = 'UTC'): string | number {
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

/** Milliseconds as words: 9000000 -> "2 hours 30 minutes". */
export function humanDuration(ms: unknown): string {
  let n = Math.abs(Number(ms));
  const out: string[] = [];
  for (const [u, f] of [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
    ['second', 1000],
  ] as const) {
    const k = Math.floor(n / f);
    if (k) out.push(`${k} ${u}${k === 1 ? '' : 's'}`);
    n -= k * f;
  }
  if (n || !out.length) out.push(`${Math.round(n)} ms`);
  return `${Number(ms) < 0 ? '-' : ''}${out.join(' ')}`;
}

const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** True on a weekday that is not one of the holidays (a list of yyyy-mm-dd dates). */
export function isBusinessDay(t: unknown, holidays: unknown = []): boolean {
  const d = timeOf(t);
  const off = new Set(
    (Array.isArray(holidays) ? holidays : [holidays]).filter(Boolean).map((h) => ymd(timeOf(h))),
  );
  return !isWeekend(d) && !off.has(ymd(d));
}

/** n business days later (or earlier, for a negative n), skipping weekends and holidays. */
export function addBusinessDays(t: unknown, n: unknown, holidays: unknown = []): string {
  const d = new Date(timeOf(t));
  let left = Math.trunc(Number(n));
  const step = left < 0 ? -1 : 1;
  while (left !== 0) {
    d.setUTCDate(d.getUTCDate() + step);
    if (isBusinessDay(d, holidays)) left -= step;
  }
  return d.toISOString();
}

/** The next business day on or after a time. */
export function businessDayOnOrAfter(t: unknown, holidays: unknown = []): string {
  const d = new Date(timeOf(t));
  while (!isBusinessDay(d, holidays)) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

/** Milliseconds from a to b. */
export function timeBetween(a: unknown, b: unknown): number {
  return timeOf(b).getTime() - timeOf(a).getTime();
}

/** True when two times are within a margin of each other ("5 minutes"). */
export function withinTime(a: unknown, b: unknown, margin: unknown): boolean {
  return Math.abs(timeBetween(a, b)) <= durationMs(margin);
}

export const TIME_FUNCTIONS: Record<string, [(...a: unknown[]) => unknown, string]> = {
  time: [
    (t) => timeOf(t).toISOString(),
    '$time(x): a time as ISO text; x is ISO text, epoch ms, now, today, tomorrow or yesterday.',
  ],
  addTime: [
    addTime,
    '$addTime(t, "2 days 3 hours"): a time plus a duration; months and years move the calendar; negative goes back.',
  ],
  formatTime: [
    (t, p, z) => formatTime(t, p as string, z as string),
    '$formatTime(t, "yyyy-MM-dd HH:mm", "America/Phoenix"): a time formatted (yyyy MM dd HH mm ss SSS EEE MMM h a XXX, \'text\'), in a zone; "iso" or "epoch".',
  ],
  duration: [durationMs, '$duration("2 hours 30 minutes"): a duration in milliseconds.'],
  humanDuration: [humanDuration, '$humanDuration(ms): milliseconds as words ("2 hours 30 minutes").'],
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
