import { SCOPE_ATTR } from './ids.ts';
import type { Override } from './overrides.ts';
import type { SourceReport } from './sources.ts';

// Snapshot data shapes. The canonical tree is the only stored tree; everything
// else here is a projection computed from it.

/** A saved snapshot: canonical markup plus capture metadata. */
export interface SnapshotFile {
  v: 1;
  kind: 'browser' | 'desktop';
  viewport: { width: number; height: number };
  /** Canonical markup with data-pb-* capture attributes. */
  html: string;
  meta?: {
    url?: string;
    title?: string;
    app?: string;
    capturedAt?: string;
    /**
     * The document the page's main frame showed (DevTools' loader id). A ref names the same element in
     * two snapshots only within one document: another one may start the numbers again. A stored frame
     * holds none (the same page twice is one frame); a session's index does.
     */
    document?: string;
    /** Desktop: the window's DPI (96 at 100%, 120 at 125%, 144 at 150%). */
    dpi?: number;
    /** Desktop: how the boxes were measured: 'unaware' (scaled pixels), 'system' or 'per-monitor' (real pixels). */
    dpiAware?: 'unaware' | 'system' | 'per-monitor';
  };
  /** Screenshot file next to the snapshot, if any. */
  screenshot?: string;
  /** What a drawing of the page needs that the tree does not hold (a frame of a run or a saved check). */
  drawing?: Drawing;
  /** Where the snapshot was taken from; absent in older snapshots. */
  frame?: FrameOfReference;
  /** Nested frames: each iframe's content box inside the top viewport (offset, then scale). */
  frames?: NestedFrame[];
  /** What each source did in this capture: the first built the tree. */
  sources?: SourceReport[];
  /**
   * The definitions layer: what the project wrote on top of the
   * facts (overrides), kept apart from them; a Snapshot reads it on top when it is built.
   */
  layer?: { overrides?: Override[] };
  /** The visibility cut-offs the levels were worked out with (setting "visibility"); defaults when absent. */
  thresholds?: Partial<Thresholds>;
  /**
   * A focused mini composite: the element or region it focuses on, its box within
   * the parent composite, the parent's file; its nodes keep the parent's refs, order and boxes.
   */
  focus?: { ref?: string; box: Box; parent?: string; nodes: number; of: number };
}

/**
 * What a drawing of a page (the Drawable copy) needs beside its tree, read from outside at the same
 * moment. Each is an asset's name: its bytes are stored once, by their content, beside the frames.
 */
export interface Drawing {
  /** The page's style sheets, as text, in the order they apply. */
  sheets: string[];
  /** What the page shows by its address (pictures, fonts): the address and its asset. */
  assets: Record<string, string>;
  /** What a copy cannot draw (a canvas, a video, a frame in the window), by ref: its picture. */
  pictures: Record<string, string>;
}

/**
 * Visibility cut-offs: one inherited setting group.
 * opacity: multiplied down the tree, under this is transparent; size: a box under this (px) has
 * no size; sliver: a strip under this (px) at the screen edge is off screen; ink: text contrast
 * under this has no ink; veil: what lies over an element and hides this much of it (0 to 1) covers
 * it (a page dimmed behind a dialog), and less is looked through.
 */
export interface Thresholds {
  opacity: number;
  size: number;
  sliver: number;
  ink: number;
  /** Text drawn smaller than this (px, after zoom and scaling) cannot be read: hidden. */
  text: number;
  veil: number;
}

export const THRESHOLDS: Thresholds = { opacity: 0.05, size: 1, sliver: 8, ink: 1.05, text: 4, veil: 0.2 };

/**
 * The frame of reference of a capture. Boxes are in CSS pixels relative
 * to the viewport (page) or in window pixels (desktop); this says how that space sits in the
 * world, so pictures, frames and screens map onto it without guessing.
 */
interface FrameOfReference {
  /** The page's scroll at capture (CSS pixels); 0,0 on the desktop. */
  scroll: { x: number; y: number };
  /**
   * The screen's pixels per box unit, when known: the monitor's scale. A page's is read from
   * outside, so a pixel ratio the page is only given (an emulated one) does not show in it.
   */
  scale?: number;
  /** Where the viewport or window sits on the screen, when known. */
  origin?: { x: number; y: number };
  /** When the tree was captured (ms since the epoch). */
  treeAt: number;
  /** When the picture kept with the snapshot was taken, if one was. */
  imageAt?: number;
  /** That picture's pixels per box unit (1 for CSS-scale page pictures). */
  imageScale?: number;
  /** Desktop: the visible screen (work area of the window's monitor), in the boxes' pixels, screen coordinates. */
  screen?: { x: number; y: number; w: number; h: number };
}

export interface NestedFrame {
  /** Ref prefix of the frame's nodes (f1, f2, ...). */
  prefix: string;
  /** Ref of the <iframe> element in its parent. */
  ref: string;
  offset: { x: number; y: number };
  scale: number;
}

export type Level = 'visible' | 'reachable' | 'hidden';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RevealAction {
  action: 'scroll' | 'expand' | 'open' | 'select' | 'hover' | 'resize' | 'dismiss';
  /** Node ref, or "page" / "window". */
  target: string;
  dx?: number;
  dy?: number;
  /** A box that its page scrolls itself: some go sideways only with Shift held. */
  own?: true;
  width?: number;
  height?: number;
}

export interface SNode {
  ref: string;
  el: Element;
  tag: string;
  role: string;
  name: string;
  text: string;
  value?: string;
  /** It holds a secret (a password's field, a card number's): what goes into it is one. */
  secret?: true;
  states: string[];
  level: Level;
  /** What a person does to see it, in the order they do it. */
  reveal?: RevealAction[];
  /** Why it is hidden, or what makes it reachable, in plain words ("display none", "covered by n4"). */
  why?: string;
  /** What hides it from sight (a ref), where nothing of it, or of its words, shows through. */
  cover?: string;
  /** What a click there lands on instead (a ref), where a person sees it all the same. */
  taker?: string;
  box?: Box;
  /** Where a press on it goes, when it takes no pointer itself: what the page draws for it (`faces.ts`). */
  press?: string;
  /** Where on that, from the corner of its box: only where the control is drawn on a part of it (a label). */
  pressAt?: { x: number; y: number };
  /**
   * A drop-down the page draws round its text box (`drawnlist.ts`): what it shows as chosen (`value` says it
   * too), what it says while nothing is, and the element all that is drawn in.
   */
  list?: { chosen: string; prompt?: string; drawn: string };
  /** The list it has open, where the page does not say which one that is (`listBeside`). */
  opens?: Element;
  /** A date or a time the page draws in parts (`drawndate.ts`): the kind of the browser's own field it is as. */
  date?: 'date' | 'datetime-local' | 'month' | 'time';
  /** Where on it a pointer lands on it, from the corner inside its border: only where its middle is covered. */
  spot?: { x: number; y: number };
  section?: string;
  /** What a control is called by: its own label, or words `near` it that a step finds it by (`nearwords.ts`). */
  label?: { ref: string; text: string; near?: true };
  fg?: [number, number, number];
  bg?: [number, number, number];
  contrast?: number;
  parent?: string;
  depth: number;
  order: number;
  /** Provenance: the source that added this node, when not the tree's own. */
  src?: string;
  /** Every source's claim per field, when more than the tree spoke. */
  claims?: Record<string, Claim[]>;
  /** Fields won by a source other than the tree's: field to source. */
  from?: Record<string, string>;
  /** Why sources disagree about this node (role, name, value, box). */
  suspect?: string[];
  /** How far another source's box is from this one: 0 the same, 1 apart. */
  residual?: number;
  /** What was left unchecked: "hit" (no hit test, over budget), "value" (cut at a length). */
  cut?: string;
  /** A value the kept frame cut: its full length. */
  valueLength?: number;
}

/** Capture attributes written by drivers. */
export const ATTR = {
  id: 'data-pb-id',
  box: 'data-pb-box',
  display: 'data-pb-display',
  hidden: 'data-pb-hidden',
  /** The element's own opacity when under 1; opacity multiplies down the tree. */
  opacity: 'data-pb-opacity',
  /** Its own clip or clip-path leaves nothing to paint. */
  clipped: 'data-pb-clipped',
  /** An app says that it stands on the screen, and not where. */
  unplaced: 'data-pb-unplaced',
  /** Its back is turned to the viewer, and is not drawn: a card's other side, with all that is on it. */
  away: 'data-pb-away',
  /** Hidden content shown by hovering this ref (a :hover style rule). */
  hoverBy: 'data-pb-hover-by',
  /** The words its style draws before what stands in it, and after (`::before`, `::after`). */
  before: 'data-pb-before',
  after: 'data-pb-after',
  /** Its own words stand out of its box, where nobody sees them, or are not drawn at all. */
  moved: 'data-pb-moved',
  /** The size text is drawn at (px), when under 8. */
  font: 'data-pb-font',
  /** The text's background colour came from a background image's average colour. */
  bgImage: 'data-pb-bgimg',
  /** At how many of the points looked at (five at most) a pointer lands on it. */
  hit: 'data-pb-hit',
  /**
   * How much of it what lies over it hides, where it shows the most: 0 none, 1 all. Without it,
   * nothing hides it where a pointer lands on it, and it shows nowhere where none does.
   */
  veil: 'data-pb-veil',
  /** A click handler sits on it (Chrome's `isClickable`), where its tag does not say it is clicked. */
  click: 'data-pb-click',
  /** What hides the most of it there. */
  cover: 'data-pb-cover',
  /** Where on it a press goes, from the corner inside its border: only where that is not its middle (it is covered, or something else it holds). */
  spot: 'data-pb-spot',
  /** It has no size of its own: its box is where its words are drawn. The element it is pressed on, where `spot` is then. */
  flat: 'data-pb-flat',
  /** What a pointer lands on in its place, where that is not what hides it. */
  taker: 'data-pb-taker',
  /** An open modal dialog (`:modal`): everything outside it is inert until it closes. */
  modal: 'data-pb-modal',
  /**
   * How its box treats what overflows it (one word, or two where it scrolls sideways and not up and
   * down, or the other way round); on a page's root, which ways the window does not scroll.
   */
  overflow: 'data-pb-ov',
  scroll: 'data-pb-scroll',
  /** Its style lets no person scroll it, and its page does, by a scrollbar it draws on it. */
  ownBar: 'data-pb-bar',
  pageScroll: 'data-pb-page-scroll',
  /**
   * What an element placed `absolute` or `fixed` is placed against ('' for the window), where a box
   * between the two cuts off what overflows it: that box does not cut this element.
   */
  against: 'data-pb-against',
  /** How it stays where it is while what is behind it scrolls (`fixed` or `sticky`): a bar, a banner. */
  stays: 'data-pb-stays',
  /**
   * Its own words are in no colour, so a person reads none of them: `all` where nothing else of it shows, `words`
   * where its box does, or what its style draws in it (a grey bar while it loads, a button under its spinner).
   */
  inkless: 'data-pb-inkless',
  fg: 'data-pb-fg',
  bg: 'data-pb-bg',
  /** The colour of an accent bar down its left side (two pixels or wider). */
  border: 'data-pb-border',
  path: 'data-pb-path',
  hash: 'data-pb-hash',
  value: 'data-pb-value',
  /** A field that holds a secret, a password's or a card number's, whether anything stands in it or not. */
  secret: 'data-pb-secret',
  /** A field whose style draws a dot for each letter in it (`-webkit-text-security`), as a password box does. */
  dots: 'data-pb-dots',
  /**
   * What a field's placeholder or a button's value reads as, where a style draws other letters (capitals); nothing
   * where it is a placeholder that no person sees (faded out, in no colour).
   */
  words: 'data-pb-words',
  checked: 'data-pb-checked',
  /** It has the focus, and whether the browser says so with a ring (`:focus-visible`: got to by a key, or a text box). */
  focused: 'data-pb-focused',
  ring: 'data-pb-ring',
  /**
   * The elements the page wrote in it, where they are others than those that stand in it here (`written.ts`): a
   * `<style>` that is left out, what is given to a component and drawn in its slot; the same of its shadow root, and
   * what is left out, by its tag and its attributes.
   */
  wrote: 'data-pb-wrote',
  root: 'data-pb-root',
  left: 'data-pb-left',
  /** A component whose definition has not come yet (`:not(:defined)`), and one that is a field of a form, which is `:enabled` or `:disabled`. */
  waiting: 'data-pb-waiting',
  field: 'data-pb-field',
  /** A field a person left invalid (the browser's `:user-invalid`). */
  userInvalid: 'data-pb-user-invalid',
  src: 'data-pb-src',
  from: 'data-pb-from',
  suspect: 'data-pb-suspect',
  residual: 'data-pb-residual',
  alt: 'data-pb-alt',
  cut: 'data-pb-cut',
  /** A value the kept frame cut (past 500 characters): its full length, and what tells it from another as long. */
  valueLength: 'data-pb-value-length',
  valueHash: 'data-pb-value-hash',
  /** The attributes the kept frame cut, by name: it holds how each begins (of a file written as an address its kind, `data:image/gif;base64…`). */
  short: 'data-pb-short',
  /**
   * Every source's claim per field, when a second source spoke: JSON
   * `{ field: [{ s: source, v: value }] }`. The resolved value stays in the markup; the tree's own
   * claim is the markup itself and is listed only once another source disagrees or agrees.
   */
  claims: 'data-pb-claims',
  /**
   * A window of its own that the app owns (a message box): Windows places it on the screen, so what
   * is inside it is judged against its own box, not against the app's window.
   */
  ownWindow: 'data-pb-own-window',
} as const;

/** The facts that are PlayBlocks' own refs and numbers, and never a word of the page. */
const NUMBERS = [
  ATTR.id,
  ATTR.box,
  ATTR.veil,
  ATTR.cover,
  ATTR.taker,
  ATTR.spot,
  ATTR.flat,
  ATTR.against,
  ATTR.stays,
  ATTR.hoverBy,
  ATTR.inkless,
  ATTR.fg,
  ATTR.bg,
  ATTR.border,
  ATTR.scroll,
  ATTR.ownBar,
  ATTR.pageScroll,
  ATTR.opacity,
  ATTR.font,
  ATTR.valueLength,
  ATTR.valueHash,
  ATTR.residual,
  ATTR.wrote,
  ATTR.root,
  SCOPE_ATTR,
];
const FACT = new RegExp(` (?:${NUMBERS.join('|')})="[^"]*"`, 'g');
/** What stands in a fact's place while the words around it change: a letter no page is written in. */
const HELD = '\uE0F5';

/**
 * Markup with its page's words changed (a secret masked) and PlayBlocks' own facts as they were: a
 * secret of a few digits is in many a ref and a box, and an element whose ref changed is another one.
 */
export function withWords(html: string, change: (html: string) => string): string {
  if (change(html) === html) return html;
  const facts = html.match(FACT) ?? [];
  let i = 0;
  return change(html.replace(FACT, HELD)).replaceAll(HELD, () => facts[i++] ?? '');
}

/** One source's statement about one field of a node. */
export interface Claim {
  /** The source (registry name: dom, uia, ax-browser, ocr, override, ...). */
  s: string;
  v: unknown;
}
