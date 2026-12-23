// Which attributes of a page's element the canonical markup keeps, whichever reader read it. The markup is the one stored tree
// of a page: queries, levels and identity read it, and a drawing of the page (the Drawable copy) is
// made from it, so it keeps every attribute a drawing needs (inline styles, sizes, an SVG's shapes)
// beside those a query reads. What is left out is `DROPPED_ATTRIBUTE` (`src/snapshot/framecss.ts`: a
// selector that asks one is refused).

/**
 * An attribute kept whole however long: a drawing needs all of it, or a step asks all of it (words, what
 * tells one element from another, an address). Any other holds data of the page's own, or what a hidden
 * field sends, and is cut at 500 characters.
 */
export const WHOLE_ATTRIBUTE =
  /^(?:style|d|points|transform|srcset|viewbox|class|id|for|part|href|src|alt|title|label|placeholder|aria-[\w-]+)$/i;
/** What draws the value of an input as its words, which are kept whole too. */
export const BUTTON_INPUT = /^(?:button|submit|reset)$/i;
