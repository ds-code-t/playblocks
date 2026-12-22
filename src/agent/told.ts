// What a live session tells and keeps holds no known secret: a mask works by value, so it is one place
// for every operation (`tellAs`: what one gives back, or fails with) and one for each file a session
// writes. What a line says of a page is taken from the page as it is kept (`toldPage` in the steps),
// where a value is masked before the line is cut; this is for everything else a page says: its console,
// its addresses, what a script read in it, an answer of DevTools.
import { withPointers } from '../snapshot/index.ts';
import { maskKnown, maskName, maskSaid, maskTyping, maskValue, withoutTyped } from '../template/index.ts';

/** A text with PlayBlocks' own pointers as they were: a secret of a few digits is in many a ref, and that leads somewhere. */
const butPointers = (mask: (text: string) => string) => (text: string) => withPointers(text, mask);

/** What holds words by name: another object (a date, bytes) is no text. */
const isMap = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v));

/** Each text of a value (a text, a list, a map) as `text` tells it, and each name in a map as `name` does. */
function toldBy<T>(said: T, text: (t: string) => string, name: (t: string) => string): T {
  const walk = (v: unknown): unknown =>
    typeof v === 'string'
      ? text(v)
      : Array.isArray(v)
        ? v.map(walk)
        : isMap(v)
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [name(k), walk(x)]))
          : v;
  return walk(said) as T;
}

/**
 * What a session says (a text, a list, a map) as it may be told: no known secret in it, and nothing a page
 * says of how one begins that it repeats or may still be answering to. The names in a map and the words
 * round a page's are PlayBlocks' own, and stay.
 */
export const told = <T>(said: T): T => toldBy(said, butPointers(maskSaid), butPointers(maskName));

/** A text of the page's own alone: how a secret begins is masked wherever it stands. */
const pageText = (text: string): string => maskTyping(maskKnown(text));

/** A line of a page's console, or an address it asked for, as a row of the watch keeps it: none that tells how a secret begins. */
export const toldRow = (text: string): string => told(withoutTyped(text));

/** A value a script read in a page: every text and name in it is the page's, and its numbers may be secrets too. */
export const toldValue = (value: unknown): unknown =>
  toldBy(maskValue(value), butPointers(pageText), butPointers(pageText));

/** An answer of DevTools: its texts are the page's, and the names in it the protocol's or a page's. */
export const toldAnswer = <T>(answer: T): T => toldBy(answer, butPointers(pageText), butPointers(maskSaid));
