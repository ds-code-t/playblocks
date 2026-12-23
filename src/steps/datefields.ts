// What a field that holds a date, a time or a number takes: the text a step gives, read by the value types of
// the lexicon, and written the way the field holds its value.
import { convert, dateOf, plainOf, readValue } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';

const two = (n: number): string => String(n).padStart(2, '0');

/** The week of a day, as a week field holds it: weeks start on Monday, and a year's first holds its first Thursday. */
function weekOf(plain: unknown): string {
  const d = dateOf(plain);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const first = Date.UTC(d.getUTCFullYear(), 0, 1);
  return `${d.getUTCFullYear()}-W${two(Math.ceil(((d.getTime() - first) / 86_400_000 + 1) / 7))}`;
}

/** A time of day in seconds, as a time field holds it. */
const clockOf = (s: number): string =>
  `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}${s % 60 ? `:${two(s % 60)}` : ''}`;

/**
 * A text as a field of one of these kinds holds it: `12/24/2026` is `2026-12-24` in a date field,
 * `2026-12` in a month field and `2026-W52` in a week field, and `9:30 PM` is `21:30` in a time field.
 * A text that says no such value stops the step, naming what it cannot be read as.
 */
export function asHeld(text: string, kind: string): string {
  const t = text.trim();
  if (!t) return '';
  if (kind === 'time') return clockOf(Number(plainOf(t, 'time')));
  if ((kind === 'month' && /^\d{4}-\d\d$/.test(t)) || (kind === 'week' && /^\d{4}-W\d\d$/.test(t))) return t;
  const plain = plainOf(t, 'date');
  if (kind === 'week') return weekOf(plain);
  // What is read off a secret is a secret too: the conversion hands that on.
  const iso = String(convert(t, 'iso-date'));
  if (kind === 'month') return iso.slice(0, 7);
  if (kind === 'date') return iso.slice(0, 10);
  const time = /[T ](\d\d:\d\d(?::\d\d)?)/.exec(iso)?.[1];
  if (!time)
    throw new PbError('E_INPUT', `"${t}" says no time of day, and the field takes a date and a time`, {
      possibleCause: 'this may be because the time is written after the date (2026-12-24T09:30)',
    });
  return `${iso.slice(0, 10)}T${time}`;
}

/** A text as a field takes it: a number the way the browser's own field for one holds it (`1,5` is `1.5`), any other as it is. */
export function asTaken(text: string, field: { number?: true }): string {
  const read = field.number ? readValue(text, 'number') : undefined;
  return read?.ok ? String(read.plain) : text;
}
