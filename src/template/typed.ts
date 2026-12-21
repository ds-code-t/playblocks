// A secret on its way into a page. A mask looks for the whole value, and while a secret is typed the
// page holds its beginnings, one letter more at each key: a page that repeats what is typed shows
// them, logs them and sends them. So for as long as a secret is typed, nothing a page says that tells
// how it begins is kept: the change log notes the page once the text is whole (the change feed), no
// picture is looked at (the bell), and an event or a row of the watch says `[redacted]`.
import { maskedValues } from './resolve.ts';

/** A page still answers the last key this long after it (ms). */
const TAIL_MS = 300;

/** The secrets being typed: the text up to the end of each, where in it it starts, and when it is over. */
const typing = new Set<{ text: string; from: number; until: number }>();

/** Give a text to a page by typing it: `type` is told whether the text holds a masked value. */
export async function typed<T>(text: string, type: (secret: boolean) => Promise<T>): Promise<T> {
  const now = maskedValues().flatMap(({ value, anyCase }) => {
    const from = anyCase ? text.toLowerCase().indexOf(value.toLowerCase()) : text.indexOf(value);
    return from < 0 ? [] : [{ text: text.slice(0, from + value.length), from, until: Infinity }];
  });
  for (const t of now) typing.add(t);
  try {
    return await type(now.length > 0);
  } finally {
    for (const t of now) t.until = Date.now() + TAIL_MS;
  }
}

/** Whether a secret is typed into a page now, or was a moment ago. */
export function secretTyped(): boolean {
  for (const t of typing) if (t.until < Date.now()) typing.delete(t);
  return typing.size > 0;
}

/** Whether a text tells how a secret being typed begins (the whole of it is masked as any secret is). */
function tells(text: string): boolean {
  for (const t of typing) {
    const secret = t.text.slice(t.from);
    for (const v of new Set([secret, encodeURIComponent(secret)])) {
      const rest = text.split(v).join(' ');
      // Three letters of it anywhere, or fewer standing alone: one letter is in every text.
      if (v.length > 3 && rest.includes(v.slice(0, 3))) return true;
      if (rest.split(/[^\p{L}\p{N}]+/u).some((w) => w && w.length < 3 && w !== v && v.startsWith(w)))
        return true;
    }
    // Typed on after other words: its first letter with them.
    if (
      t.from &&
      text
        .split(t.text)
        .join(' ')
        .includes(t.text.slice(0, t.from + 1))
    )
      return true;
  }
  return false;
}

/** A page's words (a text, a list, a map) as they may be kept: while a secret is typed, not how it begins. */
export function withoutTyped<T>(value: T): T {
  if (!secretTyped()) return value;
  if (typeof value === 'string') {
    if (!tells(value)) return value;
    // An address keeps the place it goes to.
    const place = /^[a-z]+:\/\/[^?#]*(?=[?#])/i.exec(value)?.[0];
    return (place && !tells(place) ? `${place}?[redacted]` : '[redacted]') as T;
  }
  if (Array.isArray(value)) return value.map(withoutTyped) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutTyped(v)])) as T;
  return value;
}
