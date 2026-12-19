// Which attributes of a page's element the canonical markup keeps, for both readers of a browser page
// (DevTools' DOMSnapshot from outside, and the reader in the page). The markup is the one stored tree
// of a page: queries, levels and identity read it, and a drawing of the page (the Drawable copy) is
// made from it, so it keeps every attribute a drawing needs (inline styles, sizes, an SVG's shapes)
// beside those a query reads. Left out: the page's scripts (event handlers), what only a script
// checks (nonce, integrity), a frame's document written as text (`srcdoc`: the frame's own tree is
// read in place), and PlayBlocks' own marks, which the readers write themselves.
//
// Both are patterns by their source text, so the reader in the page builds the same ones.

/** An attribute the markup never keeps. */
export const DROPPED_ATTRIBUTE = '^(?:on[\\w-]*|nonce|integrity|srcdoc|data-pb-[\\w-]*)$';

/** An attribute kept whole however long (a drawing needs all of it); any other is cut at 500 characters. */
export const WHOLE_ATTRIBUTE = '^(?:style|d|points|transform|srcset|viewbox)$';
