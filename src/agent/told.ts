// What a live session tells and keeps holds no known secret: a mask works by value, so it is one place
// for every operation (`tellAs`: what one gives back, or fails with) and one for each file a session
// writes. What a line says of a page is taken from the page as it is kept (`toldPage` in the steps),
// where a value is masked before the line is cut; this is for everything else a page says: its console,
// its addresses, what a script read in it, an answer of DevTools.
import { REF_FORM } from '../snapshot/index.ts';
import { maskKnown, maskTyping, maskValue, withoutTyped } from '../template/index.ts';

/** What PlayBlocks itself points with: refs, fingerprints, boxes, rows and its files. No page says them. */
const POINTERS = new RegExp(
  [
    `\\b${REF_FORM.source}\\b`,
    '\\bfp:[0-9a-f]{12}\\b',
    '\\bwatch:\\d+\\b',
    '\\bsnap:s\\d+-\\d+\\b',
    '\\bbody:[0-9a-f]{12}\\b',
    '\\[-?\\d+(?:,-?\\d+){3}\\]',
    '\\.playblocks[\\\\/][\\w.\\\\/-]+',
  ].join('|'),
  'g',
);
/** What stands in a pointer's place while the words around it are masked: a letter no page is written in. */
const HELD = '\uE0F5';

/** A text with every known secret masked, and how one begins that a page is still answering to. */
const masked = (text: string): string => maskTyping(maskKnown(text));

/** The same with PlayBlocks' own pointers as they were: a secret of a few digits is in many a ref, and that leads somewhere. */
function toldText(text: string): string {
  if (masked(text) === text) return text;
  const pointers = text.match(POINTERS) ?? [];
  let i = 0;
  return masked(text.replace(POINTERS, HELD)).replaceAll(HELD, () => pointers[i++] ?? '');
}

/** What holds words by name: another object (a date, bytes) is no text. */
const isMap = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v));

/** What a session says (a text, a list, a map) as it may be told: no known secret in it. */
export function told<T>(said: T): T {
  const walk = (v: unknown): unknown =>
    typeof v === 'string'
      ? toldText(v)
      : Array.isArray(v)
        ? v.map(walk)
        : isMap(v)
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [toldText(k), walk(x)]))
          : v;
  return walk(said) as T;
}

/** A line of a page's console, or an address it asked for, as a row of the watch keeps it: none that tells how a secret begins. */
export const toldRow = (text: string): string => told(withoutTyped(text));

/** A value read off a page, whose numbers may be secrets too. */
export const toldValue = (value: unknown): unknown => maskValue(value);
