// Which attributes of a page's element the canonical markup keeps, whichever reader read it. The markup is the one stored tree
// of a page: queries, levels and identity read it, and a drawing of the page (the Drawable copy) is
// made from it, so it keeps every attribute a drawing needs (inline styles, sizes, an SVG's shapes)
// beside those a query reads. What is left out is `DROPPED_ATTRIBUTE` (`src/snapshot/framecss.ts`: a
// selector that asks one is refused). An attribute it cuts is named in a mark (`ATTR.short`); the read holds it whole.
import { createHash } from 'node:crypto';
import { keptShort } from '../registry/index.ts';
import { ATTR } from '../snapshot/index.ts';

/**
 * An attribute kept whole however long: a drawing needs all of it, or a step asks all of it (words, what
 * tells one element from another, an address). Any other holds data of the page's own, or what a hidden
 * field sends, and is cut at 500 characters.
 */
export const WHOLE_ATTRIBUTE =
  /^(?:style|d|points|transform|srcset|viewbox|class|id|for|part|href|src|alt|title|label|placeholder|aria-[\w-]+)$/i;
/** What draws the value of an input as its words, which are kept whole too. */
export const BUTTON_INPUT = /^(?:button|submit|reset)$/i;
/** The attributes that may name an address: a link's, a picture's, a font's, a poster's, a sheet's. */
export const ADDRESS_ATTRIBUTE = /^(?:src|poster|srcset|href|xlink:href|style)$/i;

/**
 * What the markup keeps of an attribute's value, by its name: all of it, what `cut` leaves of it, or of a file
 * written as an address (`data:`) that it is one. `words`: it is what a button says. It is the one rule of every
 * reader of a page, the one in the page too, which gets it by its text: nothing outside its body is used.
 */
export const attributeKept =
  (whole: RegExp, address: RegExp, cut: (value: string) => string) =>
  (name: string, value: string, words = false): string => {
    const long = value.length > 500;
    if ((long || name === 'src') && value.startsWith('data:') && address.test(name)) return 'data:…';
    return !long || words || whole.test(name) ? value : cut(value);
  };

/**
 * The marks of what a field holds: all of it, or of a long value its beginning, how long it is and what tells it
 * from another as long. The read holds that one whole.
 */
export function valueMarks(value: string): [mark: string, value: string][] {
  const begins = keptShort(value, 500);
  if (begins === value) return [[ATTR.value, value]];
  const hash = createHash('sha256').update(value).digest('hex').slice(0, 12);
  return [
    [ATTR.value, begins],
    [ATTR.valueLength, `${value.length}`],
    [ATTR.valueHash, hash],
  ];
}
