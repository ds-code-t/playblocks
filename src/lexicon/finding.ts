// What stands in a text: the values of a kind written in it, what a pattern matches, or a text as it is.
// One way to find them, for a step that reads them, one that loops over them and one that puts something
// else in their place. A value is looked through as it is written: a list, or keys and values, by each
// text it holds.
import { BREAK, lookUnbroken, type Span } from './breaks.ts';
import { lookIn, textOf } from './reading.ts';
import { Kept, standsFor, writtenAlike } from './kept.ts';
import { withArticle } from '../registry/index.ts';
import { lineOf } from './valuetypes.ts';

/** What is looked for in a text: the values of a kind, or what a pattern or a text matches. */
export type Sought = { type: string } | RegExp | string;

/** Why no value of a type is ever found in a text: nothing says how one is written, or any text is one. */
export function neverFound(type: string): string | undefined {
  const line = lineOf(type);
  if (line.some((d) => d.writings) && !line[0].plainText && !line[0].hands) return undefined;
  return line[0]?.plainText
    ? `any text is ${type}, so none is found in one`
    : `nothing says how ${withArticle(type)} is written, so none is found in a text`;
}

/** Where one was found: in which of the texts a value holds, and where in it. */
export interface Place extends Span {
  /** The text of the value it stands in, counted from the first. */
  in: number;
}

/** A list, or keys and values, which a kept value (a date, an element) is not: it is one value. */
const holdsMore = (v: unknown): v is object => v !== null && typeof v === 'object' && !(v instanceof Kept);

/** Each text a value holds, in order: its own, or those of its items and of the values under its keys. */
function textsOf(v: unknown): string[] {
  if (v instanceof Date || v instanceof RegExp || !holdsMore(v)) {
    const own = standsFor(v);
    return holdsMore(own) && own !== v
      ? textsOf(own)
      : own === undefined || own === null
        ? []
        : [textOf(own)];
  }
  return Object.values(v).flatMap(textsOf);
}

/** A pattern that says the sign where a word may break: it looks for it. */
const SAYS_BREAK = /\u00ad|\\(?:u00ad|xad|u\{0*ad\})/i;

/** The pieces of a text a pattern matches: the one group it captures, where it has one, else all of the match. */
function matchedIn(text: string, pattern: RegExp): Span[] {
  const re = new RegExp(pattern.source, [...new Set(`${pattern.flags.replace('y', '')}gd`)].join(''));
  const look = (read: string): Span[] =>
    [...read.matchAll(re)].flatMap((m) => {
      const [at, end] = m.indices?.[m.length === 2 ? 1 : 0] ?? [0, 0];
      return end > at ? [{ at, end, text: read.slice(at, end) }] : [];
    });
  return SAYS_BREAK.test(pattern.source) ? look(text) : lookUnbroken(text, look);
}

/** Everything looked for in a value, in the order it stands there. */
export function findIn(value: unknown, what: Sought): Place[] {
  return textsOf(value).flatMap((text, k) => {
    const spans =
      typeof what === 'string'
        ? matchedIn(
            text,
            new RegExp((what.replace(BREAK, '') || what).replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')),
          )
        : what instanceof RegExp
          ? matchedIn(text, what)
          : lookIn(text, what.type).kept;
    return spans.map((s) => ({ ...s, in: k }));
  });
}

/**
 * A value with other words where some of what it holds was found. A list, or keys and values, keeps its
 * shape, and what holds none of them stays what it is; the value itself is not changed.
 */
export function putIn(value: unknown, puts: { at: Place; text: string }[]): unknown {
  let k = -1;
  const made = (v: unknown): unknown => {
    if (holdsMore(v) && !(v instanceof Date) && !(v instanceof RegExp)) {
      if (Array.isArray(v)) return writtenAlike(v.map(made), v);
      return writtenAlike(Object.fromEntries(Object.entries(v).map(([key, x]) => [key, made(x)])), v);
    }
    const own = standsFor(v);
    if (holdsMore(own) && own !== v) return made(own);
    if (own === undefined || own === null) return v;
    k++;
    const here = puts.filter((p) => p.at.in === k).sort((a, b) => b.at.at - a.at.at);
    if (!here.length) return v;
    return here.reduce((text, p) => text.slice(0, p.at.at) + p.text + text.slice(p.at.end), textOf(own));
  };
  return made(value);
}
