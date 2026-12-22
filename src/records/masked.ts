// A run's files without its secrets, and with what PlayBlocks itself names things by as it was: the
// element a step acted on, a page, a picture, a run, a moment. A secret of a few digits is in many of
// them, and one that lost a part leads nowhere.
import { withPointers, withWords } from '../snapshot/index.ts';

const HEX = /^[0-9a-f]{8,40}$/;
/** What stands in a record under its own key alone, in a form the text around it does not tell. */
const NAMES: Record<string, RegExp> = { frame: HEX, img: HEX, fp: HEX, hash: HEX, sig: HEX, commit: HEX };

/** One text of a record with its secrets masked; the markup of a page keeps its refs and boxes. */
const textOf = (text: string, key: string | undefined, mask: (text: string) => string): string =>
  key && NAMES[key]?.test(text) ? text : key === 'html' ? withWords(text, mask) : withPointers(text, mask);

/** A record, or a part of one, with each of its texts masked, and its numbers as they are. */
export function maskedRecord<T>(value: T, mask: (text: string) => string): T {
  const walk = (v: unknown, key?: string): unknown =>
    typeof v === 'string'
      ? textOf(v, key, mask)
      : Array.isArray(v)
        ? v.map((x) => walk(x, key))
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]))
          : v;
  return walk(value) as T;
}

/** A JSON text with each text in it masked by itself: the rest of it, its numbers too, stays as it is written. */
export function maskedJson(json: string, mask: (text: string) => string): string {
  let key: string | undefined;
  return json.replace(/("(?:[^"\\]|\\.)*")(\s*:)?/g, (token, written: string, colon: string | undefined) => {
    let text: string;
    try {
      text = JSON.parse(written) as string;
    } catch {
      return token;
    }
    const out = textOf(text, colon ? undefined : key, mask);
    if (colon) key = text;
    return out === text ? token : `${JSON.stringify(out)}${colon ?? ''}`;
  });
}
