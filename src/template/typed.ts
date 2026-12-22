// A secret on its way into a page. A mask looks for the whole value, and while a secret is typed the
// page holds its beginnings, one letter more at each key: a page that repeats what is typed shows
// them, logs them and sends them, and a server's answer to an early key may come long after the last.
// Two things keep them out of what a run keeps:
//
// - For as long as a secret is typed, and until the page has answered what it asked meanwhile, nothing
//   a page says that tells how it begins is kept: the change log notes no such text (the change feed),
//   no picture is looked at (the bell), and an event or a row of the watch says `[redacted]`.
// - A page seen to repeat a secret (the change feed's observer) may do so again: from then on, while
//   the test runs, how the secret begins is masked by value too, wherever the secret is.
import { getTestScope } from '../data/index.ts';
import { maskBeginnings, maskedValues } from './resolve.ts';

/** A page still answers the last key this long after it, when it asked nothing (ms). */
const TAIL_MS = 300;

/** A secret in a text being typed: the text up to its end, and where in it it starts. */
interface TypedSecret {
  text: string;
  from: number;
}

/** A text with a secret in it on its way into a page, as the page's change feed follows it. */
interface Typing {
  readonly secrets: TypedSecret[];
  /** Whether a text tells how one of its secrets begins, whenever it is asked. */
  tells(text: string): boolean;
  /** The page asked something meanwhile: its answer may tell, until `answered`. */
  asked(): void;
  answered(): void;
  /**
   * The page repeats what is typed, `own` letters of each secret's beginning being words of its own
   * before the first letter was typed (`Password` in front of `Password123`): those stay.
   */
  repeats(own: number[]): void;
}

/** The secrets a page may still tell of, and until when; `half` while the letters go in. */
const typing = new Set<TypedSecret & { until: number; half: boolean }>();

/** Give a text to a page by typing it: `type` is told of the masked values in it, if any. */
export async function typed<T>(text: string, type: (typing?: Typing) => Promise<T>): Promise<T> {
  const now = maskedValues().flatMap(({ value, anyCase }) => {
    const from = anyCase ? text.toLowerCase().indexOf(value.toLowerCase()) : text.indexOf(value);
    return from < 0
      ? []
      : [{ text: text.slice(0, from + value.length), from, until: Infinity, half: true, value }];
  });
  if (!now.length) return type();
  const owner = getTestScope();
  const until = (at: number) => {
    for (const t of now) {
      t.until = at;
      typing.add(t);
    }
  };
  let asked = false;
  until(Infinity);
  try {
    return await type({
      secrets: now.map(({ text: t, from }) => ({ text: t, from })),
      tells: (words) => now.some((t) => begins(words, t.text, t.from)),
      asked: () => {
        asked = true;
        until(Infinity);
      },
      answered: () => {
        if (asked) until(Date.now());
      },
      repeats: (own) => {
        for (const [i, t] of now.entries()) maskBeginnings(t.value, Math.max(3, (own[i] ?? 0) + 1), owner);
      },
    });
  } finally {
    for (const t of now) t.half = false;
    if (!asked) until(Date.now() + TAIL_MS);
  }
}

/** Whether a page may tell of a secret now: one is typed into it, or it has not answered yet. */
export function secretTyped(): boolean {
  for (const t of typing) if (t.until < Date.now()) typing.delete(t);
  return typing.size > 0;
}

/**
 * What tells how a secret begins whose letters go in now: a picture taken meanwhile shows the field
 * half filled, and no mask of the whole finds that. Asked before a page is read, for what it reads.
 */
export function halfTyped(): (text: string) => boolean {
  const now = [...typing].filter((t) => t.half);
  return (text) => now.some((t) => begins(text, t.text, t.from));
}

/**
 * Whether a text tells how a secret typed as `typed.slice(from)` begins, the whole of it left out (it
 * is masked as any secret is): three letters of it anywhere, or fewer standing alone, since one
 * letter is in every text. `own` letters of it are the page's own words, and tell nothing in a text.
 * It runs in the tab too (serialized: nothing outside its body is used).
 */
export function begins(text: string, typed: string, from: number, own = 0): boolean {
  const secret = typed.slice(from);
  for (const v of new Set([secret, encodeURIComponent(secret)])) {
    const rest = text.split(v).join(' ');
    const least = Math.max(3, own + 1);
    if (v.length > least && rest.includes(v.slice(0, least))) return true;
    if (rest.split(/[^\p{L}\p{N}]+/u).some((w) => w && w.length < 3 && w !== v && v.startsWith(w)))
      return true;
  }
  // Typed on after other words: its first letter with them.
  return (
    !!from &&
    text
      .split(typed)
      .join(' ')
      .includes(typed.slice(0, from + 1))
  );
}

/**
 * A text that may tell how a secret begins, as it may be kept: `[redacted]` where it does. An address
 * keeps the place it goes to, up to the part that tells.
 */
export function withoutBeginnings(text: string, tells: (text: string) => boolean): string {
  if (!tells(text)) return text;
  const [, site, path] = /^([a-z][\w+.-]*:\/\/[^/?#\s]*)([^?#\s]*)\S*$/i.exec(text) ?? [];
  if (!site || tells(site)) return '[redacted]';
  const parts = path.split('/');
  const at = parts.findIndex(tells);
  return `${site}${at < 0 ? `${path}?` : `${parts.slice(0, at).join('/')}/`}[redacted]`;
}

/** A page's words (a text, a list, a map) as they may be kept: while a secret is typed, not how it begins. */
export function withoutTyped<T>(value: T): T {
  if (!secretTyped()) return value;
  if (typeof value === 'string') {
    return withoutBeginnings(value, (t) => [...typing].some((x) => begins(t, x.text, x.from))) as T;
  }
  if (Array.isArray(value)) return value.map(withoutTyped) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutTyped(v)])) as T;
  return value;
}
