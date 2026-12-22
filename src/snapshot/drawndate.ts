// A date or a time a page draws in parts (Material UI, React Aria and what is built on it): a group of
// parts a person types in one by one, each saying its number and between which it lies. A person sees
// one field, as the browser's own date field is one, so the group is one: it holds the date its parts
// make. What a part is told by its numbers alone, since its label is in the page's language.

/** One part of such a field, by what it says of its number. */
export interface NumberPart {
  min: number;
  max: number;
  /** Its number now; none while it is empty. */
  now?: number;
}

/**
 * What each part of a field holds (`year`, `month`, `day`, `hour`, `minute`, `second`, `millisecond`, and
 * `ampm`, the half of the day), by its numbers and the part after it: a 1 to 12 in front of the minutes is
 * an hour, else a month. Undefined where one is none of these.
 */
export function partKinds(parts: readonly NumberPart[]): string[] | undefined {
  const sixty = (p?: NumberPart) => p?.min === 0 && p.max === 59;
  const kinds = parts.map((p, i): string | undefined => {
    if (sixty(p)) return sixty(parts[i - 1]) ? 'second' : 'minute';
    if (p.min === 0 && p.max === 999) return 'millisecond';
    if (p.min === 0 && p.max === 1) return 'ampm';
    if (sixty(parts[i + 1]) && [11, 12, 23, 24].includes(p.max)) return 'hour';
    if (p.min === 1 && p.max === 12) return 'month';
    if (p.min === 1 && p.max >= 28 && p.max <= 31) return 'day';
    return p.max === 99 || p.max === 9999 ? 'year' : undefined;
  });
  return kinds.every((k) => k !== undefined) ? (kinds as string[]) : undefined;
}

/** A field drawn in parts, as the browser's own kinds of input tell theirs. */
export interface DrawnDate {
  kind: 'date' | 'datetime-local' | 'month' | 'time';
  /** What it holds, as such an input does (`2026-12-24T09:30`): '' while a part is empty. None where it holds two dates. */
  value?: string;
  off?: 'disabled' | 'read-only';
}

const digits = (n: number, long = 2): string => String(n).padStart(long, '0');

/** The field a group of parts is; undefined for every other element. */
export function drawnDate(el: Element): DrawnDate | undefined {
  if (el.getAttribute('role') !== 'group' || el.querySelector('[role="group"]')) return undefined;
  const drawn = [...el.querySelectorAll('[role="spinbutton"]')];
  const number = (e: Element, name: string) => Number(e.getAttribute(name) || Number.NaN);
  const parts = drawn.map((e): NumberPart => {
    const now = number(e, 'aria-valuenow');
    const [min, max] = [number(e, 'aria-valuemin'), number(e, 'aria-valuemax')];
    return { min, max, ...(Number.isNaN(now) ? {} : { now }) };
  });
  const kinds = partKinds(parts);
  if (!kinds) return undefined;
  const has = (k: string) => kinds.includes(k);
  const [day, time] = [has('year') && has('month'), has('hour') && has('minute')];
  if (!day && !time) return undefined;
  const kind = !day ? 'time' : time ? 'datetime-local' : has('day') ? 'date' : 'month';
  const every = (name: string, value: string) => drawn.every((e) => e.getAttribute(name) === value);
  const off = every('aria-disabled', 'true')
    ? 'disabled'
    : every('aria-readonly', 'true') || every('contenteditable', 'false')
      ? 'read-only'
      : undefined;
  const field: DrawnDate = { kind, ...(off ? { off } : {}) };
  if (new Set(kinds).size < kinds.length) return field;
  if (parts.some((p) => p.now === undefined)) return { ...field, value: '' };
  const of = (k: string): number => parts[kinds.indexOf(k)]?.now ?? 0;
  const year = of('year') + (parts[kinds.indexOf('year')]?.max === 99 ? 2000 : 0);
  const hour = has('ampm') ? (of('hour') % 12) + 12 * of('ampm') : of('hour') % 24;
  const date = `${digits(year, 4)}-${digits(of('month'))}${has('day') ? `-${digits(of('day'))}` : ''}`;
  const clock = `${digits(hour)}:${digits(of('minute'))}${of('second') ? `:${digits(of('second'))}` : ''}`;
  return { ...field, value: [...(day ? [date] : []), ...(time ? [clock] : [])].join('T') };
}
