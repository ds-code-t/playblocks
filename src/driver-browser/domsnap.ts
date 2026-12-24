// The browser snapshot's base:
// DevTools' DOMSnapshot, read from outside the page. One call gives the flat tree (open and closed
// shadow roots, slots resolved), every same-process frame, layout boxes, paint order, computed
// styles and live form values. This file turns that reply into the canonical markup the snapshot
// engine reads. Where DevTools cannot read the page, the reader in the page (inpage.ts) gives a
// reply of the same shape, and this file writes that one too: a page is read in two ways and
// written in one.
//
// Reading and writing are apart: `readDomTree` takes the reply apart and walks it for what must be
// read from the live page while the step lasts (the controls the markup names nothing, the canvases
// on show, the frames of other processes) and what a frame's drawing needs (the addresses, the
// elements a drawing cannot draw from the tree); the tree's `write` writes the markup, hit tests,
// colours and hover marks included, when the snapshot is wanted.
//
// Nothing here runs in the page or writes into it: hit tests come from paint order and boxes,
// hover rules from the style sheets DevTools hands over, focus and the top layer from DevTools. The
// reader in the page knows no paint order: its hit tests are asked of the page instead (`points`).
import type { CDPSession } from '@playwright/test';
import {
  ADDRESS_ATTRIBUTE,
  attributeKept,
  BUTTON_INPUT,
  clipsAll,
  holdsFixed,
  isSecretField,
  secretFields,
  inksOf,
  strengthOf,
  styledLetters,
  valueMarks,
  type WordsStyle,
  WHOLE_ATTRIBUTE,
} from '../driver/index.ts';
import { COLOR_WRITTEN, parseColor, type Rgba } from '../lexicon/index.ts';
import { KEPT_LETTERS, keptBegun, LastUsed, PbError } from '../registry/index.ts';
import { decodePng, type Image } from '../select/index.ts';
import {
  apartMark,
  ATTR,
  contrastRatio,
  cssHovered,
  DROPPED_ATTRIBUTE,
  FRAMED,
  type HeldRead,
  ID_SCOPED,
  NO_PROMPT,
  parseMarkup,
  saysWords,
  SCOPE_ATTR,
  THRESHOLDS,
  UNNAMED_BUTTON,
  LEFT_LETTERS,
  leftName,
  type Writes,
  wroteIn,
} from '../snapshot/index.ts';
import { type DrawnPart, UNDRAWABLE } from './frame.ts';
import { backsOf, isAslant } from './facing.ts';
import { PaintOrder, TABLE_PART } from './paint.ts';
import { framePrefix, refFor } from './refs.ts';

/** Styles read for every laid-out node, in this order. */
export const STYLES = [
  'display',
  'visibility',
  'opacity',
  'filter',
  'overflow-x',
  'overflow-y',
  'contain',
  // The colour words are filled with: `color`, where the style gives no other.
  '-webkit-text-fill-color',
  '-webkit-text-stroke-width',
  '-webkit-text-stroke-color',
  'text-shadow',
  'background-color',
  'background-image',
  'background-clip',
  'background-size',
  'mix-blend-mode',
  'font-size',
  'clip',
  'clip-path',
  'content-visibility',
  'pointer-events',
  // The hand over what is pressed: all that tells of a listener on the page's root.
  'cursor',
  'position',
  'border-left-width',
  'border-left-color',
  'text-transform',
  // Dots in the place of the letters, as a password box has them.
  '-webkit-text-security',
  'white-space-collapse',
  'float',
  'z-index',
  'order',
  'transform',
  'will-change',
  'rotate',
  'transform-style',
  'backface-visibility',
  // Light or dark: the browser's own canvas, and whether a frame's page lets what is round it show through.
  'color-scheme',
] as const;
type StyleName = (typeof STYLES)[number];

interface RareStrings {
  index: number[];
  value: number[];
}
interface RareBools {
  index: number[];
}
interface DsDoc {
  documentURL: number;
  title: number;
  frameId: number;
  nodes: {
    parentIndex: number[];
    nodeType: number[];
    shadowRootType?: RareStrings;
    nodeName: number[];
    nodeValue: number[];
    backendNodeId: number[];
    attributes: number[][];
    /** A text area's value as it is now (typed text included). */
    textValue?: RareStrings;
    inputValue?: RareStrings;
    inputChecked?: RareBools;
    optionSelected?: RareBools;
    /** The nodes a click handler sits on, links, and all of an editable region. */
    isClickable?: RareBools;
    contentDocumentIndex?: { index: number[]; value: number[] };
    pseudoType?: RareStrings;
  };
  layout: {
    nodeIndex: number[];
    styles: number[][];
    bounds: number[][];
    paintOrders?: number[];
    offsetRects?: number[][];
    scrollRects?: number[][];
    clientRects?: number[][];
    /** Each layout object's text, pseudo-elements' drawn content included. */
    text?: number[];
    /**
     * Only the reader in the page: the boxes of each element that is drawn in several. DevTools gives
     * the one rectangle round them.
     */
    parts?: { index: number[]; value: number[][][] };
  };
  /** The pieces each layout text is drawn in: a line's run each, with its box. */
  textBoxes?: { layoutIndex: number[]; bounds: number[][]; start: number[]; length: number[] };
  scrollOffsetX?: number;
  scrollOffsetY?: number;
  contentWidth?: number;
  contentHeight?: number;
}
export interface DsReply {
  documents: DsDoc[];
  strings: string[];
}

/** What the browser's own selector matching tells of the page's fields, by backend id. */
interface FieldsTold {
  /** Left invalid by a person (`:user-invalid`: edited, and failing the field's own rules). */
  invalid: Set<number>;
  /** Checkboxes the page ticks partly (`:indeterminate`): a dash, neither ticked nor not. */
  partly: Set<number>;
  /** The components that wait for their definition, and those that are a field of a form (`componentsTold`). */
  waiting?: Set<number>;
  formed?: Set<number>;
  /** What the browser draws, in its own language, on a submit or reset button the page gives no value. */
  words: Map<number, string>;
  /** The letters (`text-transform`) a placeholder has of its own, where a style gives it some. */
  letters?: Map<number, string>;
  /** Those the first line of a block has of its own (`::first-line`). */
  lines?: Map<number, string>;
  /** The fields whose placeholder no person sees: faded out or in no colour, where a style says so of it alone. */
  unprompted?: Set<number>;
}

/** What a page drew on a canvas (src/steps/canvastext.ts keeps the notes), and the canvas's own size. */
export interface CanvasNotes {
  notes: { text: string; x: number; y: number; w: number; h: number }[];
  w: number;
  h: number;
}

interface DomSnapOptions {
  /** Hit tests per capture; past this, elements in view are marked as not hit-tested. */
  maxHits: number;
  /** Include what sits in closed shadow roots (the recipe's closedRoots). */
  closedRoots: boolean;
  /** The viewport in CSS pixels. */
  viewport: { width: number; height: number };
  /**
   * The screen's pixels for one CSS pixel, the unit DOMSnapshot's boxes come in. Without it, the
   * top document's own box is measured against the viewport.
   */
  px?: number;
  /** Backend ids of the top-layer elements, and of the focused element, when known. */
  topLayer?: Set<number>;
  focused?: Focused;
  /** What the reply does not say of the page's fields, asked beside it (`fieldsTold`). */
  fields?: FieldsTold;
  /** Average colours of background images behind text, by backend id ("r,g,b"). */
  imageBg?: Map<number, string>;
  /** Selectors from the page's style sheets that show content on hover. */
  hoverRules?: HoverRule[];
  /**
   * The prefix of the process this reply comes from: '' for the top page, an out-of-process frame's
   * own prefix for its reply. Refs and the prefixes of same-process frames start with it.
   */
  prefix?: string;
  /** Offset of this capture's top document inside the top viewport (an out-of-process frame). */
  offset?: { x: number; y: number };
  /** Where a frame's page stands in the box of its element, by backend id: inside its border and its padding. */
  framed?: Map<number, Box>;
  /** What the page wrote in each component, by backend id (`givenTold`). */
  given?: Map<number, Written[]>;
}

/** The element that has the focus, by its backend id; `ring`: the browser draws a ring round it (`:focus-visible`). */
export interface Focused {
  id: number;
  ring: boolean;
}

/**
 * An element as its page wrote it: its backend id, its tag and its attributes; of one drawn nowhere, what is in it.
 * A text among them says no more than that it is one (`#text`).
 */
export type Written = [id: number, tag: string, attributes: [string, string][], inner?: Written[]];

/**
 * Whether a text holds a value that is masked wherever it is written (the steps module says): such a
 * text is written as the page wrote it, not in the letters a style draws, which no mask looks for.
 */
let holdsMasked: (text: string) => boolean = () => false;
/** Where such a value stands in a text: from, and up to. */
let maskedParts: (text: string) => [from: number, to: number][] = () => [];
export function useMaskedWords(holds: typeof holdsMasked, parts: typeof maskedParts): void {
  holdsMasked = holds;
  maskedParts = parts;
}

/** A reply taken apart and walked: what the step reads live, and the markup when it is wanted. */
export interface DomTree {
  count: number;
  /** Controls nothing in the markup names, for the accessibility tree to name. */
  noName: string[];
  /** Every ref written, each made from its element's backend node id (`refs.ts`). */
  refs: string[];
  /** Same-process frames, laid in place: prefix, the iframe's ref, offset. */
  frames: { prefix: string; ref: string; offset: { x: number; y: number }; scale: number }[];
  /** Iframes with no document here (out of process): ref and box, for the driver to fill. */
  outOfProcess: {
    ref: string;
    box: { x: number; y: number; w: number; h: number };
    /** Where the frame's document sits: inside the frame's border, with the size left for it. */
    inner: { x: number; y: number; w: number; h: number };
  }[];
  /** Canvases on show, for their drawn text (`apartMark` sits where it goes). */
  canvases: { ref: string; box: { x: number; y: number; w: number; h: number } }[];
  /** The attributes that may name an address, as the markup writes them (a frame's drawing reads them). */
  addresses: [string, string][];
  /** The elements a drawing cannot draw from the tree, with the box the markup gives them. */
  undrawable: DrawnPart[];
  /** Whether anything stands in an open shadow root, and a node in each closed one (`closedIn`). */
  shadow: { open: boolean; closed: number[] };
  url: string;
  title: string;
  scroll: { x: number; y: number };
  viewport: { width: number; height: number };
  /**
   * The points of the window its hit tests look at, for a reply that knows no paint order: who read it
   * asks the page what stands there, one over the other, and hands the answers to `write`.
   */
  points(): [number, number][];
  /**
   * The markup, written once when first asked for; `skippedHits` elements in view went untested;
   * `held` is what only the step's read holds (never written). `met`: what stands at each of `points`.
   */
  write(met?: Met[]): { html: string; skippedHits: number; held: HeldRead };
}

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META', 'BASE']);
/** Elements a person clicks whatever handlers they have: their tag says so, no mark is written. */
const CLICKED = /^(a|area|button|input|label|option|select|summary|textarea|html|body)$/;
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const CONTROL = /^(button|a|input|select|textarea|summary)$/;
/** The elements of a drawing that hold words. */
const SVG_WORDS = /^(text|tspan|textPath)$/;
/** How high a line of a drawing's words is, for the size of its letters. */
const LINE = 1.1;
const CONTROL_ROLE = /^(button|link|tab|menuitem|checkbox|radio|switch|option|combobox)$/;
const INTERESTING = /^(a|button|input|select|textarea|img|summary|label|option|iframe|frame)$/;

/** What a label can be the label of, and so press. */
const LABELLED = /^(button|input|select|textarea)$/i;
/** What holds a page of its own, or another program's drawing: a press on it goes in there. */
const HOLDS_PAGE = /^(iframe|frame|object|embed)$/i;
/** What says words that are no part of the document it is in: a page's own, or a drawing's. */
const SAYS_APART = /^(iframe|frame|object|embed|canvas)$/i;
/** What says the words written in it only where the browser cannot show the thing itself. */
const INSTEAD = /^(audio|canvas|iframe|meter|object|progress|video)$/i;
/** What `content-visibility` does nothing on: a part of a line, a table and its rows. */
const NEVER_LEFT_OUT = /^(inline|(inline-)?table|ruby.*)$/;

/** What draws its whole box: a picture, a film, a page of its own. An SVG's shapes are told by their boxes too. */
const PICTURE =
  /^(img|video|canvas|iframe|frame|object|embed|path|rect|circle|ellipse|line|polyline|polygon|text|image|use)$/i;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escA = (s: string) => esc(s).replace(/"/g, '&quot;');
const r1 = (x: number) => Math.round(x * 10) / 10;

/** The colours met, as numbers: a page has a few and every element asks. None for one that is not read. */
const COLOURS = new Map<string, Rgba | undefined>();
function rgb(c: string | undefined): Rgba | undefined {
  if (!c) return undefined;
  if (!COLOURS.has(c)) {
    if (COLOURS.size > 2000) COLOURS.clear();
    COLOURS.set(c, readRgb(c));
  }
  return COLOURS.get(c);
}
function readRgb(c: string): Rgba | undefined {
  const read = parseColor(c);
  return read && { r: Math.round(read.r), g: Math.round(read.g), b: Math.round(read.b), a: read.a };
}
/** The colours of a background's picture where it is a gradient; none for any other picture, whose colours nobody tells. */
function gradientOf(image: string): string[] | undefined {
  if (/url\(|image-set\(|element\(/.test(image)) return undefined;
  return image.match(COLOR_WRITTEN) ?? undefined;
}
/** Whether one of a background's gradients is as large as its box, as a gradient is that says no size. */
const fillsBox = (size: string): boolean =>
  size.split(', ').some((s) => /^(?:auto|cover|contain|100%)(?: (?:auto|100%))?$/.test(s));
/**
 * How much of what is under it a background's picture hides: a gradient as much as its strongest
 * colour, any other picture all of it, since the reply does not say where it is see-through.
 */
function pictureTint(image: string | undefined): number {
  if (!image || image === 'none') return 0;
  return Math.max(...(gradientOf(image)?.map(strengthOf) ?? [1]));
}
const BLEND: Record<string, (a: number, b: number) => number> = {
  multiply: (a, b) => (a * b) / 255,
  screen: (a, b) => 255 - ((255 - a) * (255 - b)) / 255,
  darken: (a, b) => Math.min(a, b),
  lighten: (a, b) => Math.max(a, b),
  difference: (a, b) => Math.abs(a - b),
  exclusion: (a, b) => a + b - (2 * a * b) / 255,
};
/** How much words of a colour stand out on another. */
const contrastOf = (fg: string, bg: string): number => {
  const of = (c: string) => c.split(',').map(Number) as [number, number, number];
  return contrastRatio(of(fg), of(bg));
};
/** Whether words of a colour hardly show on another. */
const faint = (fg: string, bg: string): boolean => contrastOf(fg, bg) < 2;
/** As strong as a see-through ground has to be at least to take words out of sight that show on what is under it. */
const TINT = 0.25;
const mix = (c: string, backdrop: string, f: (a: number, b: number) => number) => {
  const a = c.split(',').map(Number);
  const b = backdrop.split(',').map(Number);
  return a.map((x, i) => Math.round(f(x, b[i]))).join(',');
};
const plain = ({ r, g, b }: Rgba): string => `${r},${g},${b}`;
/** A colour laid over what is under it ("r,g,b"): as much of each as it is strong. */
const laid = (c: Rgba, under: string): string =>
  mix(plain(c), under, (over, below) => below + (over - below) * c.a);
/** Of some colours the darkest and the lightest: between those two is how much any words stand out on them. */
const extremes = (colours: string[]): string[] => {
  const byLight = [...new Set(colours)].sort((a, b) => contrastOf('0,0,0', a) - contrastOf('0,0,0', b));
  return byLight.length > 2 ? [byLight[0]!, byLight.at(-1)!] : byLight;
};
function filterOpacity(f: string): number {
  let o = 1;
  for (const m of f.matchAll(/opacity\(\s*([\d.]+)(%?)\s*\)/g)) o *= Number(m[1]) / (m[2] ? 100 : 1);
  return o;
}
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The box round all of these; none of none. */
const boxRound = (all: Box[]): Box | undefined => {
  if (!all.length) return undefined;
  const [x, y] = [Math.min(...all.map((r) => r.x)), Math.min(...all.map((r) => r.y))];
  const right = Math.max(...all.map((r) => r.x + r.w));
  return { x, y, w: right - x, h: Math.max(...all.map((r) => r.y + r.h)) - y };
};
const middleOf = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2];
const within = (b: Box, x: number, y: number): boolean =>
  x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;

/** How many places across and down a box are looked at for the spot of it that shows the most. */
const ACROSS = 9;
/**
 * The spot of a box where a pointer lands on its element with the most room round it: `mine` says
 * whether it does at a point. Where that is told of these points alone (`known`), the one of them
 * nearest to the middle.
 */
function spotOn(
  b: Box,
  known: [number, number][],
  mine: (at: [number, number]) => boolean,
): [number, number] | undefined {
  const apart = ([x, y]: [number, number], [z, w]: [number, number]) => Math.hypot(x - z, y - w);
  const steps = Array.from({ length: ACROSS }, (_, k) => (k + 0.5) / ACROSS);
  const all = steps.flatMap((v) => steps.map((h): [number, number] => [b.x + b.w * h, b.y + b.h * v]));
  const middle: [number, number] = [b.x + b.w / 2, b.y + b.h / 2];
  const others = all.filter((p) => !mine(p));
  const room = ([x, y]: [number, number]) =>
    Math.min(x - b.x, b.x + b.w - x, y - b.y, b.y + b.h - y, ...others.map((o) => apart(o, [x, y])));
  let best: { at: [number, number]; room: number } | undefined;
  for (const at of all) {
    if (others.includes(at)) continue;
    const r = room(at);
    if (!best || r > best.room + 0.01 || (r > best.room - 0.01 && apart(at, middle) < apart(best.at, middle)))
      best = { at, room: r };
  }
  return best?.at ?? known.filter(mine).sort((p, q) => apart(p, middle) - apart(q, middle))[0];
}

/** The ways to treat what overflows that let no person scroll. */
const STILL = /^(hidden|clip)$/;
/** As thick as a scrollbar is at most, how deep the piece a person drags stands, and beside how many things. */
const SCROLLBAR = 20;
const BAR_DEPTH = 3;
const BESIDE = 12;

/** How many blanks a text ends with, of those a line drops at its end. */
const blanksAfter = (s: string): number => s.length - s.replace(/[ \t\n\r\f]+$/, '').length;

/** One run of drawn text: a piece of a text node on one line. */
interface Run extends Box {
  t: string;
  /** Where the piece starts in the node's layout text. */
  at: number;
}

/** One node of the reply, with what the serializer needs, linked across documents. */
interface Nd {
  i: number;
  doc: number;
  type: number;
  name: string;
  value: string;
  attrs: [string, string][];
  parent?: Nd;
  kids: Nd[];
  backend: number;
  shadow?: string;
  pseudo: boolean;
  /** before, after or marker. */
  pseudoKind?: string;
  /** The text its layout objects draw (pseudo-elements: their content, counters and attr() filled in). */
  ltext?: string;
  /** Its drawn runs, a text node's or a pseudo-element's, with the page's case, each with its box (CSS pixels). */
  runs?: Run[];
  style?: Record<StyleName, string>;
  /** Box in this document's viewport, CSS pixels. */
  box?: Box;
  /** The boxes it is drawn in where the reader tells them, none when it has just the one. */
  told?: Box[];
  paint?: number;
  offsetW?: number;
  offsetH?: number;
  scrollR?: number[];
  clientR?: number[];
  inputValue?: string;
  textValue?: string;
  checked?: boolean;
  selected?: boolean;
  clickable?: boolean;
  contentDoc?: number;
  ref?: string;
  /** Overflow clip from ancestors, in this document's viewport (hit tests). */
  clipTo?: Box;
  /** Its opacity, multiplied down from the elements round it, once it was asked for. */
  fade?: number;
  /** Whether it is a control or a label, or in one: all of that is pressed as one. */
  one?: boolean;
  /** Whether anything in it is pressed as itself, whatever it is in. */
  takers?: boolean;
  /** A text's or a piece's: whether its words are drawn in anything a person sees, once it was asked for. */
  inked?: boolean;
}

/** What words stand on: a colour, a picture's own (`image`) where it is known; neither: a picture that tells none. */
interface Ground {
  bg?: string;
  image?: boolean;
}

/**
 * One of the things words stand on, over the others: a colour, as strong as it is drawn there; those of a
 * gradient, of which any may lie at a place, or none (`some`), as of what a style cuts to a shape; none at all
 * for a picture that tells none.
 */
interface Layer {
  colours?: Rgba[];
  some?: boolean;
  image?: boolean;
}

/** Whether a box is cut to a shape, or stands aslant: it is not drawn at every place in it. */
const isShaped = (st: Nd['style']): boolean =>
  !!st && (!/^(?:none|inset\((?:0(?:px|%)? ?)+(?:round [^)]*)?\))?$/.test(st['clip-path']) || isAslant(st));

/** What colours an element, and all in it, gives together with what is behind it (`mix-blend-mode`). */
interface Blend {
  f: (a: number, b: number) => number;
  by: Nd;
}

/** What stands at a place in the window: an element, or what its style draws before or after it, and the boxes it is at. */
interface Target {
  /** The element a pointer lands on there. */
  el: Nd;
  /** What is drawn there: the element, or the piece its style draws, each in its own turn. */
  drawn: Nd;
  area: Box[];
  /** Whether it takes the pointer (`pointer-events`). */
  takes: boolean;
  /** How much of what is under it its colour or its picture hides: 0 none, 1 all. */
  tint: number;
  /** Where its own words stand, which hide what is under them too. */
  words: Run[];
}

/** The clips in force for what stands in an element: in its flow, placed `absolute`, and placed `fixed`. */
interface Clips {
  flow?: Box;
  absolute?: Box;
  fixed?: Box;
}

/** How much of an element what lies over it hides at a point, and what hides the most of it there. */
interface Veil {
  much: number;
  by?: Nd;
}

/** What the hit tests ask of a place in a document's window. */
interface Place {
  /**
   * The element a pointer lands on; `pressed`: that a press lands on, which the browser gives to the upper of
   * all that stands in the pixel from there on, where the place is between two.
   */
  top(doc: number, x: number, y: number, pressed?: boolean): Nd | undefined;
  /**
   * What lies over an element there; undefined where the element itself is not drawn there. `words`:
   * the element's own text stands there. `loose`: where it is drawn is not known in parts.
   */
  over(el: Nd, x: number, y: number, how: { words?: boolean; loose?: boolean }): Veil | undefined;
}

/** What the page said stands at a point, by ref, the first on top (`metInPage`). */
export type Met = string[];

/**
 * A reply with each of its documents as a page has it, whatever the browser shows as one. A drawing, or data, in a
 * frame or in the tab itself (`plan.svg`) has no root of a page's: its document stands as the root of what it holds.
 * And the elements of a page that is served as XML are named as any page's are (`BUTTON`), those of a drawing not.
 */
export function asPages(reply: DsReply): DsReply {
  const S = reply.strings;
  const named = new Map<string, number>();
  const called = (name: string): number => {
    if (!named.has(name)) named.set(name, S.includes(name) ? S.indexOf(name) : S.push(name) - 1);
    return named.get(name)!;
  };
  for (const { nodes: N } of reply.documents) {
    const root = N.parentIndex.findIndex((p, i) => p === 0 && N.nodeType[i] === 1);
    const name = S[N.nodeName[root]!];
    if (N.nodeType[0] !== 9 || root < 0 || name === 'HTML') continue;
    if (name !== 'html') [N.nodeType[0], N.nodeName[0]] = [1, called('HTML')];
    /** What stands in a drawing, and what in one holds a part of a page. */
    const drawn: boolean[] = [name !== 'html'];
    const opens: boolean[] = [];
    for (let i = root; i < N.nodeType.length; i++) {
      const [parent, own] = [N.parentIndex[i]!, S[N.nodeName[i]!]!];
      const [of, is] = [opens[parent] ? false : drawn[parent], N.nodeType[i] === 1];
      drawn[i] = (is && /^(?:svg|math)$/.test(own)) || !!of;
      opens[i] = is && own === 'foreignObject';
      if (is && !drawn[i] && !own.startsWith('::')) N.nodeName[i] = called(own.toUpperCase());
    }
  }
  return reply;
}

/** Capture the page's DOMSnapshot from outside. */
export async function captureDomSnapshot(cdp: CDPSession): Promise<DsReply> {
  return asPages(
    (await cdp.send('DOMSnapshot.captureSnapshot', {
      computedStyles: [...STYLES],
      includeDOMRects: true,
      includePaintOrder: true,
    })) as unknown as DsReply,
  );
}

/**
 * DevTools' DOM for one read's questions, enabled and its document asked for once: every node id
 * the read's questions use comes from this one document (asking again would forget them). Each
 * question below waits on it and they are sent together, so a browser on another machine is asked
 * in a few round trips, not one per call. Undefined: no DOM domain here.
 */
export function domRoot(cdp: CDPSession): Promise<number | undefined> {
  return Promise.all([cdp.send('DOM.enable'), cdp.send('DOM.getDocument', { depth: 0 })])
    .then(([, d]) => (d as { root: { nodeId: number } }).root.nodeId)
    .catch(() => undefined);
}

/** Each node's backend id, asked together. */
const backendsOf = (cdp: CDPSession, nodeIds: number[]): Promise<number[]> =>
  Promise.all(
    nodeIds.map(
      async (nodeId) =>
        ((await cdp.send('DOM.describeNode', { nodeId })) as { node: { backendNodeId: number } }).node
          .backendNodeId,
    ),
  );

/**
 * Top-layer elements (modal dialogs, open popovers, full screen), from DevTools. Best effort: a
 * failure leaves them unknown, never guessed.
 */
export async function topLayerOf(cdp: CDPSession, root: Promise<number | undefined>): Promise<Set<number>> {
  try {
    if ((await root) === undefined) return new Set();
    const { nodeIds } = (await cdp.send('DOM.getTopLayerElements')) as { nodeIds: number[] };
    return new Set(await backendsOf(cdp, nodeIds));
  } catch {
    // An older Chromium without the call: no top layer known.
    return new Set();
  }
}

/**
 * The element that has the focus, by its backend id, found by DevTools' own selector matching
 * (`:focus`) with no script in the page. The top document is asked first, then each frame's
 * document in the reply (only the document that holds the focus has a match). A shadow host matches
 * when the focus is inside its root, so its root is asked next; a closed root only when the capture
 * reads closed roots (otherwise its host stands for it). Best effort: a failure leaves the focus
 * unknown, never guessed.
 */
export async function focusedNode(
  cdp: CDPSession,
  reply: DsReply | Promise<DsReply>,
  closedRoots: boolean,
  root: Promise<number | undefined>,
): Promise<Focused | undefined> {
  let ring = false;
  const match = async (scope: number) => {
    const [at, seen] = await Promise.all(
      [':focus', ':focus-visible'].map(
        async (selector) => (await cdp.send('DOM.querySelector', { nodeId: scope, selector })).nodeId,
      ),
    );
    if (at) ring = at === seen;
    return at;
  };
  const pushed = async (backendNodeIds: number[]) =>
    (
      (await cdp.send('DOM.pushNodesByBackendIdsToFrontend', { backendNodeIds })) as {
        nodeIds: number[];
      }
    ).nodeIds;
  try {
    const top = await root;
    if (top === undefined) return undefined;
    let at = await match(top);
    if (!at) {
      const frames = (await reply).documents.slice(1).map((d) => d.nodes.backendNodeId[0]);
      const docs = frames.length ? await pushed(frames) : [];
      at = (await Promise.all(docs.map((id) => (id ? match(id).catch(() => 0) : 0)))).find(Boolean) ?? 0;
    }
    if (!at) return undefined;
    for (let hop = 0; ; hop++) {
      const { node } = (await cdp.send('DOM.describeNode', { nodeId: at })) as {
        node: {
          backendNodeId: number;
          shadowRoots?: { nodeId: number; backendNodeId: number; shadowRootType?: string }[];
        };
      };
      const inside = node.shadowRoots?.find(
        (r) => r.shadowRootType === 'open' || (r.shadowRootType === 'closed' && closedRoots),
      );
      if (!inside || hop > 50) return { id: node.backendNodeId, ring };
      const next = await match(inside.nodeId || (await pushed([inside.backendNodeId]))[0]);
      // The host itself has the focus.
      if (!next) return { id: node.backendNodeId, ring };
      at = next;
    }
  } catch {
    return undefined;
  }
}

const INVALID = ':user-invalid';
const PARTLY = 'input[type="checkbox" i]:indeterminate';

/** The submit and reset buttons of the reply that the page gives no value, by backend id. */
function unnamedButtons(reply: DsReply, closedRoots: boolean): number[] {
  const S = reply.strings;
  const is = (i: number, word: RegExp) => word.test(S[i] ?? '');
  return reply.documents.flatMap(({ nodes: N }) => {
    const unread = new Set(
      N.shadowRootType?.index.filter((_, k) => {
        const kind = S[N.shadowRootType!.value[k]];
        return kind === 'user-agent' || (kind === 'closed' && !closedRoots);
      }),
    );
    return N.nodeName.flatMap((name, i) => {
      if (S[name] !== 'INPUT' || unread.has(i)) return [];
      const own = N.attributes[i] ?? [];
      const names = own.filter((_, k) => k % 2 === 0);
      const type = names.findIndex((a) => is(a, /^type$/i));
      const unnamed =
        type >= 0 && is(own[type * 2 + 1], /^(submit|reset)$/i) && !names.some((a) => is(a, /^value$/i));
      return unnamed ? [N.backendNodeId[i]] : [];
    });
  });
}

/**
 * A node in each closed shadow root of the reply, by DevTools' number for it: which names the root, since the
 * reply says that a node is in one and not in which. That is a root of the element around it: of one that is in no
 * closed root itself, and in one, of a custom element.
 */
function closedIn(reply: DsReply): number[] {
  return reply.documents.flatMap(({ nodes: N }) => {
    const { index = [], value = [] } = N.shadowRootType ?? {};
    const inside = new Set(index.filter((_, k) => reply.strings[value[k]!] === 'closed'));
    const hosts = new Set<number>();
    return [...inside].flatMap((i) => {
      const host = N.parentIndex[i]!;
      // What stands in a root comes before what its element is given.
      if (hosts.has(host) || (inside.has(host) && !reply.strings[N.nodeName[host]!]?.includes('-')))
        return [];
      hosts.add(host);
      return [N.backendNodeId[i]!];
    });
  });
}

/** Where a page's fields stand beside its top document: the other documents of the reply, and what may hold a shadow root. */
function fieldPlaces(reply: DsReply, closedRoots: boolean): { documents: number[]; hosts: number[] } {
  const documents: number[] = [];
  const hosts = new Set<number>();
  reply.documents.forEach((d, di) => {
    const N = d.nodes;
    const rootOf = new Map<number, string>();
    N.shadowRootType?.index.forEach((i, k) => {
      rootOf.set(i, reply.strings[N.shadowRootType!.value[k]]);
    });
    const seen = new Set<number>();
    N.nodeName.forEach((name, i) => {
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(reply.strings[name])) return;
      const root = rootOf.get(i);
      if (!root) {
        if (di > 0 && !documents.includes(N.backendNodeId[0])) documents.push(N.backendNodeId[0]);
        return;
      }
      if (root === 'user-agent' || (root === 'closed' && !closedRoots)) return;
      // The reply says that a node is in a shadow root, not in which: it is the root of the nearest
      // element around it that has one, which a custom element does, and the outermost always.
      for (let at = N.parentIndex[i]; at >= 0 && !seen.has(at); at = N.parentIndex[at]) {
        seen.add(at);
        const outermost = !rootOf.has(at);
        if (outermost || reply.strings[N.nodeName[at]].includes('-')) hosts.add(N.backendNodeId[at]);
        if (outermost) break;
      }
    });
  });
  return { documents, hosts: [...hosts] };
}

/** Each frame's document and each shadow root that holds a field, for DevTools to look in beside the top document. */
export async function fieldRoots(
  cdp: CDPSession,
  reply: DsReply | Promise<DsReply>,
  closedRoots: boolean,
  root: Promise<number | undefined>,
): Promise<number[]> {
  const { documents, hosts } = fieldPlaces(await reply, closedRoots);
  if (!(documents.length || hosts.length) || (await root) === undefined) return [];
  const roots = await Promise.all(
    hosts.map(async (backendNodeId) => {
      const { node } = (await cdp.send('DOM.describeNode', { backendNodeId })) as {
        node: { shadowRoots?: { backendNodeId: number; shadowRootType?: string }[] };
      };
      return (node.shadowRoots ?? [])
        .filter((r) => r.shadowRootType !== 'user-agent')
        .map((r) => r.backendNodeId);
    }),
  );
  const { nodeIds } = (await cdp.send('DOM.pushNodesByBackendIdsToFrontend', {
    backendNodeIds: [...documents, ...roots.flat()],
  })) as { nodeIds: number[] };
  return nodeIds.filter(Boolean);
}

/**
 * What the reply does not say of the page's fields: which a person left invalid, which boxes the
 * page ticks partly, and what stands on a button with no value. The browser matches the selectors,
 * from outside, with no script in the page: in the top document while the reply is on its way, then
 * in each frame's document and each shadow root that holds a field (`others`, of `fieldRoots`); a
 * button is asked what it draws. Best effort: a failure leaves a field untold.
 */
export async function fieldsTold(
  cdp: CDPSession,
  reply: DsReply | Promise<DsReply>,
  closedRoots: boolean,
  root: Promise<number | undefined>,
  others: Promise<number[]>,
): Promise<FieldsTold> {
  const told: FieldsTold = { invalid: new Set(), partly: new Set(), words: new Map() };
  const match = async (nodeId: number, selector: string) =>
    ((await cdp.send('DOM.querySelectorAll', { nodeId, selector })) as { nodeIds: number[] }).nodeIds;
  const tell = async (nodeId: number) => {
    const [invalid, partly] = await Promise.all([match(nodeId, INVALID), match(nodeId, PARTLY)]);
    const [i, p] = await Promise.all([backendsOf(cdp, invalid), backendsOf(cdp, partly)]);
    for (const id of i) told.invalid.add(id);
    for (const id of p) told.partly.add(id);
  };
  // One question for both in each: most hold neither.
  const elsewhere = async () =>
    Promise.all(
      (await others).map(async (id) => {
        if ((await match(id, `${INVALID}, ${PARTLY}`)).length) await tell(id);
      }),
    );
  interface Drawn {
    nodeType: number;
    nodeValue: string;
    children?: Drawn[];
    shadowRoots?: Drawn[];
  }
  const textOf = (n: Drawn): string =>
    n.nodeType === 3 ? n.nodeValue : [...(n.shadowRoots ?? []), ...(n.children ?? [])].map(textOf).join('');
  const words = async () => {
    await Promise.all(
      unnamedButtons(await reply, closedRoots).map(async (backendNodeId) => {
        const asked = await cdp.send('DOM.describeNode', { backendNodeId, depth: -1, pierce: true });
        told.words.set(backendNodeId, textOf(asked.node as Drawn));
      }),
    );
  };
  const top = await root;
  if (top === undefined) return told;
  await Promise.all([tell(top), elsewhere(), words()].map((p) => p.catch(() => undefined)));
  return told;
}

/** What the browser said of the components of a document: the names it knows, each with whether it is a field of a form. */
const knownNames = new WeakMap<CDPSession, Map<number, Map<string, boolean>>>();

/**
 * Which components of the page wait for their definition, and which are a field of a form: no attribute says so. Each
 * name is asked of once in a document, where one so called stands, since a component is what its name was defined to
 * be; one that is defined stays so. Best effort: what is not told is defined, and no field.
 */
export async function componentsTold(
  cdp: CDPSession,
  reply: DsReply,
  root: Promise<number | undefined>,
): Promise<Required<Pick<FieldsTold, 'waiting' | 'formed'>>> {
  const told = { waiting: new Set<number>(), formed: new Set<number>() };
  const known = knownNames.get(cdp) ?? new Map<number, Map<string, boolean>>();
  knownNames.set(cdp, known);
  const documents = new Set(reply.documents.map((d) => d.nodes.backendNodeId[0]!));
  for (const id of known.keys()) if (!documents.has(id)) known.delete(id);
  const pushed = async (backendNodeIds: number[]): Promise<number[]> =>
    ((await cdp.send('DOM.pushNodesByBackendIdsToFrontend', { backendNodeIds })) as { nodeIds: number[] })
      .nodeIds;
  await Promise.all(
    reply.documents.map(async ({ nodes: N }, di) => {
      const called = new Map<string, number[]>();
      N.nodeName.forEach((s, i) => {
        const name = reply.strings[s]!;
        if (N.nodeType[i] !== 1 || !/^[^:].*-/.test(name)) return;
        const all = called.get(name);
        if (all) all.push(i);
        else called.set(name, [i]);
      });
      if (!called.size) return;
      const page = N.backendNodeId[0]!;
      const names = known.get(page) ?? new Map<string, boolean>();
      known.set(page, names);
      const inRoot = new Set(N.shadowRootType?.index);
      /** Where to look for one of each name: the document, or what may hold the shadow root one stands in. */
      const at = new Map<number, string[]>();
      for (const [name, all] of called) {
        if (names.has(name)) continue;
        const add = (place: number) => at.set(place, [...(at.get(place) ?? []), name]);
        const plain = all.find((i) => !inRoot.has(i));
        if (plain !== undefined) {
          add(-1);
          continue;
        }
        for (let up = N.parentIndex[all[0]!]!; up >= 0; up = N.parentIndex[up]!) {
          const outermost = !inRoot.has(up);
          if (outermost || reply.strings[N.nodeName[up]!]!.includes('-')) add(N.backendNodeId[up]!);
          if (outermost) break;
        }
      }
      const scopes = async (place: number): Promise<number[]> => {
        if (place < 0) return di ? pushed([page]) : [(await root) ?? 0];
        const { node } = await cdp.send('DOM.describeNode', { backendNodeId: place });
        const roots = ((node as Told).shadowRoots ?? []).filter((r) => r.shadowRootType !== 'user-agent');
        return roots.length ? pushed(roots.map((r) => r.backendNodeId)) : [];
      };
      const waits = new Set<string>();
      const answered = new Map<string, boolean>();
      await Promise.all(
        [...at].map(async ([place, some]) => {
          for (const nodeId of (await scopes(place)).filter(Boolean)) {
            const one = async (of: string[], is: string): Promise<boolean> => {
              const tags = of.map((name) => name.toLowerCase().replace(/[^\w-]/g, '\\$&')).join(', ');
              const selector = `:is(${tags})${is}`;
              return !!(await cdp.send('DOM.querySelector', { nodeId, selector })).nodeId;
            };
            // Most pages wait for none, and few components are fields: one question for all of them first.
            const which = async (is: string): Promise<string[]> => {
              if (!(await one(some, is))) return [];
              const each = await Promise.all(some.map((name) => one([name], is)));
              return some.filter((_, k) => each[k]);
            };
            const [waiting, formed, here] = await Promise.all([
              which(':not(:defined)'),
              which(':is(:enabled, :disabled)'),
              which(''),
            ]);
            for (const name of waiting) waits.add(name);
            for (const name of here) answered.set(name, answered.get(name) || formed.includes(name));
          }
        }),
      ).catch(() => undefined);
      for (const [name, isField] of answered) if (!waits.has(name)) names.set(name, isField);
      for (const [name, all] of called)
        for (const i of all) {
          if (waits.has(name)) told.waiting.add(N.backendNodeId[i]!);
          else if (names.get(name)) told.formed.add(N.backendNodeId[i]!);
        }
    }),
  );
  return told;
}

/**
 * Where the page of each frame of the reply stands in the box of its element, by backend id: inside
 * its border and its padding, which the reply does not tell. A frame that went away is left out.
 */
export async function framesTold(cdp: CDPSession, reply: DsReply): Promise<Map<number, Box>> {
  const out = new Map<number, Box>();
  const frames = reply.documents.flatMap(({ nodes: N }) =>
    N.nodeName.flatMap((name, i) =>
      /^i?frame$/i.test(reply.strings[name] ?? '') ? [N.backendNodeId[i]!] : [],
    ),
  );
  await Promise.all(
    frames.map(async (backendNodeId) => {
      const got = await cdp.send('DOM.getBoxModel', { backendNodeId }).catch(() => undefined);
      if (!got) return;
      const { border, content } = got.model;
      const [x, y] = [content[0]! - border[0]!, content[1]! - border[1]!];
      out.set(backendNodeId, { x, y, w: content[2]! - content[0]!, h: content[5]! - content[1]! });
    }),
  );
  return out;
}

/** An element as DevTools' DOM tells it. */
interface Told {
  backendNodeId: number;
  nodeType: number;
  nodeName: string;
  attributes?: string[];
  childNodeCount?: number;
  children?: Told[];
  shadowRoots?: Told[];
  shadowRootType?: string;
  contentDocument?: Told;
}

/** So many nodes of a page are told in the time one component is asked. */
const NODES_AN_ASK = 25;

/**
 * What the page wrote in each component, by backend id: the reply has every element where it is drawn, and none
 * that no slot takes. Asked is whatever may have a shadow root, since the reply does not always say: one by one, or
 * the page as a whole where that is sooner. What no slot takes is told with all that stands in it. Best effort:
 * what is not told counts where it is drawn, and a blank that no slot shows is not told.
 */
export async function givenTold(cdp: CDPSession, reply: DsReply): Promise<Map<number, Written[]>> {
  const told = new Map<number, Written[]>();
  const hosts = new Set<number>();
  const drawn = new Set<number>();
  for (const { nodes: N } of reply.documents) {
    for (const id of N.backendNodeId) drawn.add(id);
    const roots = new Map(
      N.shadowRootType?.index.map((i, k) => [i, reply.strings[N.shadowRootType!.value[k]!]]),
    );
    if (!roots.size) continue;
    // The reply says that a node is in a shadow root, not in which: what holds one and is in none is a component,
    // and what is in one too may be, where it is called as a component is.
    const isNamed = (i: number) => N.nodeType[i] === 1 && reply.strings[N.nodeName[i]!]!.includes('-');
    const holds = new Set(N.parentIndex);
    N.parentIndex.forEach((p, i) => {
      if (isNamed(i) && !holds.has(i)) hosts.add(N.backendNodeId[i]!);
      const kind = roots.get(i);
      if (p >= 0 && kind && kind !== 'user-agent' && (!roots.has(p) || isNamed(p)))
        hosts.add(N.backendNodeId[p]!);
    });
  }
  const ask = (backendNodeId: number, depth: number, pierce = false): Promise<Told | undefined> =>
    cdp.send('DOM.describeNode', { backendNodeId, depth, pierce }).then(
      ({ node }) => node as Told,
      () => undefined,
    );
  const elementsIn = (n: Told): Told[] => n.children?.filter((c) => c.nodeType === 1) ?? [];
  const writtenIn = (n: Told): Written[] =>
    n.children?.flatMap((c): Written[] =>
      c.nodeType === 1 ? [writtenAs(c)] : c.nodeType === 3 ? [[-1, '#text', []]] : [],
    ) ?? [];
  const writtenAs = (n: Told): Written => {
    const { backendNodeId, nodeName, attributes = [] } = n;
    const said = attributes.flatMap((name, k): [string, string][] =>
      k % 2 ? [] : [[name, attributes[k + 1] ?? '']],
    );
    const inner = drawn.has(backendNodeId) ? [] : writtenIn(n);
    return inner.length ? [backendNodeId, nodeName, said, inner] : [backendNodeId, nodeName, said];
  };
  const tell = (n: Told): Told[] => {
    const inner = n.shadowRoots?.filter((r) => r.shadowRootType !== 'user-agent') ?? [];
    if (inner.length) told.set(n.backendNodeId, writtenIn(n));
    return [...inner, ...elementsIn(n), ...(n.contentDocument ? [n.contentDocument] : [])];
  };
  if (hosts.size * NODES_AN_ASK > drawn.size) {
    const page = await ask(reply.documents[0]!.nodes.backendNodeId[0]!, -1, true);
    for (let all = page ? [page] : []; all.length; ) all = all.flatMap(tell);
    return told;
  }
  await Promise.all(
    [...hosts].map(async (id) => {
      const node = await ask(id, 1);
      if (!node) return;
      // What no slot takes is told whole, since nothing else says what stands in it.
      const all = node.children?.map(async (c) =>
        c.childNodeCount && !drawn.has(c.backendNodeId) ? ((await ask(c.backendNodeId, -1)) ?? c) : c,
      );
      tell({ ...node, children: all && (await Promise.all(all)) });
    }),
  );
  return told;
}

/** A style sheet of the page: its text, and where it comes from. */
export interface SheetText {
  text: string;
  /** The element that holds it (a <style> or a <link>), by its backend id in the reply. */
  owner?: number;
  /** Its address (a linked sheet), against which its own addresses are read. */
  url?: string;
  /** Made by a script (adopted, not in the document). */
  made: boolean;
  /** The page's own sheet (not the browser's or an extension's). */
  regular: boolean;
}

/**
 * Every style sheet DevTools lists, as text, cross-origin ones included (the in-page fallback cannot
 * read those). Read once per capture: the hover rules come from them, and a frame's drawing keeps them.
 */
export async function styleSheetsOf(cdp: CDPSession): Promise<SheetText[]> {
  const headers: {
    styleSheetId: string;
    ownerNode?: number;
    sourceURL?: string;
    isConstructed?: boolean;
    origin?: string;
  }[] = [];
  const onAdd = (e: { header: (typeof headers)[number] }) => headers.push(e.header);
  cdp.on('CSS.styleSheetAdded', onAdd);
  try {
    // Sent together, in order: the DOM domain is on before the CSS domain asks for it.
    await Promise.all([cdp.send('DOM.enable'), cdp.send('CSS.enable')]);
  } catch {
    return [];
  } finally {
    cdp.off('CSS.styleSheetAdded', onAdd);
  }
  // Every sheet's text asked for together.
  const texts = await Promise.all(
    headers.slice(0, 200).map((h) =>
      cdp
        .send('CSS.getStyleSheetText', { styleSheetId: h.styleSheetId })
        .then((r) => (r as { text: string }).text)
        .catch(() => undefined),
    ),
  );
  const out: SheetText[] = [];
  for (const [i, h] of headers.slice(0, 200).entries()) {
    const text = texts[i];
    // A sheet that went away.
    if (text === undefined) continue;
    out.push({
      text,
      ...(h.ownerNode !== undefined ? { owner: h.ownerNode } : {}),
      ...(h.sourceURL ? { url: h.sourceURL } : {}),
      made: !!h.isConstructed,
      regular: (h.origin ?? 'regular') === 'regular',
    });
  }
  void cdp.send('CSS.disable').catch(() => {});
  return out;
}

/** The pieces of an element that a style draws in a way of their own, and how a sheet's selector says them. */
const PIECES = {
  placeholder: /::?(?:-webkit-input-|-moz-|-ms-input-)?placeholder(?![\w-])/i,
  'first-line': /::?first-line(?![\w-])/i,
};
type Piece = keyof typeof PIECES;

/** The fields and the blocks a rule's selector is of, matched by the browser: in the top document, then in the `others`. */
async function matchedBy(
  cdp: CDPSession,
  root: Promise<number | undefined>,
  others: Promise<number[]>,
  on: string,
  of: Piece,
): Promise<number[]> {
  const top = await root.catch(() => undefined);
  if (top === undefined) return [];
  // A placeholder is asked of the fields that have one: `::placeholder` alone is on every element.
  const selector = of === 'placeholder' ? `:is(${on})[placeholder]` : on;
  const roots = [top, ...(await others.catch(() => []))];
  const found = await Promise.all(
    roots.map((nodeId) =>
      cdp
        .send('DOM.querySelectorAll', { nodeId, selector })
        .then((r) => (r as { nodeIds: number[] }).nodeIds)
        .catch(() => []),
    ),
  );
  return found.flat();
}

/**
 * The letters a sheet gives the placeholders alone (`.find::placeholder { text-transform: uppercase }`),
 * or the first lines alone, by the backend id of the element: the reply tells an element's style, not
 * these. Asked only where a sheet has such a rule.
 */
export async function lettersApart(
  cdp: CDPSession,
  root: Promise<number | undefined>,
  others: Promise<number[]>,
  sheets: SheetText[],
  of: Piece,
): Promise<Map<number, string> | undefined> {
  const rules = sheets.flatMap((s) => letterRulesIn(s.text, of));
  if (!rules.length) return undefined;
  const out = new Map<number, string>();
  // In the sheets' order: a later rule has the last word.
  for (const { on, letters } of rules)
    for (const id of await backendsOf(cdp, await matchedBy(cdp, root, others, on, of))) out.set(id, letters);
  return out;
}

/**
 * The fields whose placeholder no person sees: one a style fades out, or gives no colour, while the label lies in
 * its place or the field loads. Where a sheet has such a rule, the browser is asked how it draws the placeholder of
 * the fields the rule is for, since another may have the last word.
 */
export async function unpromptedFields(
  cdp: CDPSession,
  root: Promise<number | undefined>,
  others: Promise<number[]>,
  sheets: SheetText[],
): Promise<Set<number> | undefined> {
  const rules = sheets.flatMap((s) => promptRulesIn(s.text));
  if (!rules.some((r) => r.fades)) return undefined;
  // Fields that the very same rules are for are drawn alike: one of them is asked.
  const ruled = new Map<number, number[]>();
  const found = await Promise.all(rules.map(({ on }) => matchedBy(cdp, root, others, on, 'placeholder')));
  for (const [k, ids] of found.entries()) for (const id of ids) ruled.set(id, [...(ruled.get(id) ?? []), k]);
  const alike = new Map<string, number[]>();
  for (const [id, by] of ruled) {
    if (!by.some((k) => rules[k]!.fades)) continue;
    const group = alike.get(by.join());
    if (group) group.push(id);
    else alike.set(by.join(), [id]);
  }
  const out = new Set<number>();
  if (!alike.size) return out;
  interface Told {
    backendNodeId: number;
    attributes?: string[];
    children?: Told[];
    shadowRoots?: Told[];
  }
  /** Whether it is the browser's own element that draws the placeholder. */
  const draws = ({ attributes: a = [] }: Told) =>
    a.some((x, i) => i % 2 === 0 && x === 'pseudo' && /^(?:-webkit-input-)?placeholder$/.test(a[i + 1]!));
  const all = (n: Told): Told[] => [n, ...[...(n.shadowRoots ?? []), ...(n.children ?? [])].flatMap(all)];
  // DevTools tells the style of an element of the browser's own too, while its style domain is on.
  const on = cdp.send('CSS.enable');
  const seen = async (nodeId: number): Promise<boolean> => {
    const { node } = (await cdp.send('DOM.describeNode', { nodeId, depth: -1, pierce: true })) as {
      node: Told;
    };
    const prompt = all(node).find(draws);
    if (!prompt) return true;
    const pushed = await cdp.send('DOM.pushNodesByBackendIdsToFrontend', {
      backendNodeIds: [prompt.backendNodeId],
    });
    await on;
    const { computedStyle } = await cdp.send('CSS.getComputedStyleForNode', { nodeId: pushed.nodeIds[0]! });
    return promptSeen(Object.fromEntries(computedStyle.map(({ name, value }) => [name, value])));
  };
  await Promise.all(
    [...alike.values()].map(async (ids) => {
      if (await seen(ids[0]!).catch(() => true)) return;
      for (const id of await backendsOf(cdp, ids)) out.add(id);
    }),
  );
  void cdp.send('CSS.disable').catch(() => {});
  return out;
}

/** Whether a person sees a placeholder drawn so. */
export const promptSeen = (style: Record<string, string>): boolean =>
  style.visibility === 'visible' &&
  Number(style.opacity) >= THRESHOLDS.opacity &&
  strengthOf(style['-webkit-text-fill-color'] ?? '') >= THRESHOLDS.opacity;

/** What parts nothing in a style sheet, whatever it holds: a letter written with a `\\`, and a text. */
const WHOLE = String.raw`\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'`;
const IN_SELECTOR = new RegExp(`${WHOLE}|[()[\\],&]`, 'g');
const IN_SHEET = new RegExp(String.raw`${WHOLE}|/\*[\s\S]*?\*/|\burl\(\s*(?!["'\s])[^)]*\)|[{};]`, 'g');

/** A selector's parts, by its commas; one in brackets (`:is(a, b)`) parts nothing. */
function partsOfSelector(selector: string): string[] {
  const out: string[] = [];
  let [deep, from] = [0, 0];
  for (const { 0: mark, index } of selector.matchAll(IN_SELECTOR)) {
    if (/^[([]$/.test(mark)) deep++;
    else if (/^[)\]]$/.test(mark)) deep--;
    else if (mark === ',' && !deep) {
      out.push(selector.slice(from, index));
      from = index + 1;
    }
  }
  return [...out, selector.slice(from)];
}

/** What a rule that stands in another is on, by itself: `&` is what that one is on, and with none it is in it. */
const ruleIn = (selector: string, around: string): string =>
  partsOfSelector(selector)
    .map((part) => {
      let named = false;
      const whole = part.trim().replace(IN_SELECTOR, (mark) => {
        named ||= mark === '&';
        return mark === '&' ? `:is(${around})` : mark;
      });
      return named ? whole : `:is(${around}) ${whole}`;
    })
    .join(', ');

/** A rule of a style sheet, whatever it stands in: what it is on, and what it says. */
interface SheetRule {
  on: string;
  says: string;
}
/** The at-rules that hold rules of the page's own, each for where or when it is asked. */
const HOLDS_RULES = /^@(?:media|supports|layer|container|scope)\b/i;
const sheetsRead = new LastUsed<SheetRule[]>(20);

/** The rules of a style sheet, in its order, one that stands in another as it is by itself (`.a { &:hover { … } }`). */
const rulesIn = (css: string): SheetRule[] =>
  sheetsRead.get(css, () => {
    const out: SheetRule[] = [];
    /** What is open at a place: what it is on, and its rule; `off`: it says nothing of an element (`@font-face`). */
    const open: { on?: string; rule?: SheetRule; off?: true }[] = [];
    let from = 0;
    const said = (to: number) => {
      const text = css
        .slice(from, to)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .trim();
      from = to + 1;
      return text;
    };
    for (const { 0: mark, index } of css.matchAll(IN_SHEET)) {
      if (mark === '{') {
        const [says, { on: around, off } = {}] = [said(index), open.at(-1)];
        const holds = says.startsWith('@');
        if (off || (holds && !HOLDS_RULES.test(says))) {
          open.push({ off: true });
          continue;
        }
        const on = holds || around === undefined ? (holds ? around : says) : ruleIn(says, around);
        const rule = on === undefined ? undefined : { on, says: '' };
        if (rule) out.push(rule);
        open.push({ on, rule });
      } else if (mark === ';' || mark === '}') {
        const says = said(index);
        const { rule } = (mark === '}' ? open.pop() : open.at(-1)) ?? {};
        if (rule && says) rule.says += `${says};`;
      }
    }
    return out.filter((r) => r.says);
  });

/** Each rule of a style sheet for a piece of an element: what it is on, and what it says. */
function* pieceRules(css: string, of: Piece): Generator<SheetRule> {
  if (!css.includes(of)) return;
  for (const { on: selector, says } of rulesIn(css))
    for (const part of selector.includes(of) ? partsOfSelector(selector) : []) {
      const piece = part.search(PIECES[of]);
      if (piece < 0) continue;
      // With nothing right in front of it, it is a piece of any element there (`.a ::placeholder`).
      const front = part.slice(0, piece).trimStart();
      const rest = part.slice(piece).replace(PIECES[of], '').trim();
      yield { on: `${front}${/(?:^|[\s>+~])$/.test(front) ? '*' : ''}${rest}`, says };
    }
}

/** How strong a thing of such an `opacity` is drawn, a number or a part of a hundred. */
const asStrong = (opacity: string): number => strengthOf(`rgb(0 0 0 / ${opacity})`);

/** What a rule says of a property, the last time it does. */
const saidOf = (says: string, property: string): string | undefined =>
  [...says.matchAll(new RegExp(`(?:^|[;{])\\s*${property}\\s*:\\s*([^;!}]+)`, 'gi'))]
    .map((m) => m[1]!.trim())
    .at(-1);

/** The rules of a style sheet that give a placeholder, or a first line, letters of its own. */
export function letterRulesIn(css: string, of: Piece): { on: string; letters: string }[] {
  return [...pieceRules(css, of)].flatMap(({ on, says }) => {
    const letters = saidOf(says, 'text-transform');
    return letters ? [{ on, letters }] : [];
  });
}

/** The rules of a style sheet for how a placeholder shows, and whether one may leave nothing of it to see. */
export function promptRulesIn(css: string): { on: string; fades: boolean }[] {
  const none =
    /^(?:transparent|#[\da-f]{3}0|#[\da-f]{6}0[\da-c]|.*[,/]\s*(?:0|0?\.0\d*|[0-4](?:\.\d+)?%)\s*\))$/i;
  return [...pieceRules(css, 'placeholder')].flatMap(({ on, says }) => {
    const [opacity, visibility, ...colours] = [
      'opacity',
      'visibility',
      'color',
      '-webkit-text-fill-color',
    ].map((property) => saidOf(says, property));
    if (![opacity, visibility, ...colours].some(Boolean)) return [];
    const faded = !!opacity && asStrong(opacity) < THRESHOLDS.opacity;
    return [{ on, fades: faded || visibility === 'hidden' || colours.some((c) => !!c && none.test(c)) }];
  });
}

/** A rule that shows something while the mouse is over what it says (`.row:hover .edit`). */
interface HoverRule {
  on: string;
  /** It turns it round (a card that flips): what shows is its other side. */
  turns?: true;
  /** The element that holds its sheet, by its backend id: the rule is of that one's document. */
  owner?: number;
}

/** Rules that show content on hover ("menu:hover .items { display: block }") in the page's sheets. */
export function hoverRulesOfSheets(sheets: SheetText[]): HoverRule[] {
  return sheets.flatMap(({ text, owner }) =>
    hoverRulesIn(text).map((r) => (owner === undefined ? r : { ...r, owner })),
  );
}

/**
 * The sheets a drawing of the top document applies, in the order the document holds them: the
 * page's own, held by an element of the document itself (a sheet inside a shadow root styles only
 * that root, and one made by a script is not in the document), each with its addresses made whole.
 */
export function documentSheets(reply: DsReply, sheets: SheetText[]): string[] {
  const d = reply.documents[0];
  if (!d) return [];
  const N = d.nodes;
  const at = new Map<number, number>();
  N.backendNodeId.forEach((b, i) => {
    at.set(b, i);
  });
  const shadow = new Set(N.shadowRootType?.index ?? []);
  const inShadow = (i: number) => {
    for (let p = N.parentIndex[i]; p >= 0; p = N.parentIndex[p]) if (shadow.has(p)) return true;
    return false;
  };
  const docUrl = reply.strings[d.documentURL] ?? '';
  return sheets
    .filter(
      (s) => s.regular && !s.made && s.owner !== undefined && at.has(s.owner) && !inShadow(at.get(s.owner)!),
    )
    .sort((a, b) => at.get(a.owner!)! - at.get(b.owner!)!)
    .map((s) =>
      s.text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, _q, u: string) => {
        if (u.startsWith('data:') || u.startsWith('#')) return m;
        try {
          return `url("${new URL(u, s.url || docUrl).href}")`;
        } catch {
          return m;
        }
      }),
    );
}

/** The document a ref is of, by the prefix it has there. */
const docIn = (ref: string): string => ref.replace(/n\d+$/, '');

/** The rules of a style sheet that show something, or turn it round, while the mouse is over what they say. */
export function hoverRulesIn(css: string): HoverRule[] {
  if (!css.includes(':hover')) return [];
  return rulesIn(css).flatMap(({ on, says }) => {
    if (!on.includes(':hover')) return [];
    const [display, visibility, opacity, transform, rotate] = [
      'display',
      'visibility',
      'opacity',
      'transform',
      'rotate',
    ].map((property) => saidOf(says, property));
    const shows =
      (display && display !== 'none') || visibility === 'visible' || (!!opacity && asStrong(opacity) > 0);
    const turns =
      !shows && (/rotate(?:[XY]|3d)\s*\(/i.test(transform ?? '') || /^[xy]\b/i.test(rotate ?? ''));
    if (!shows && !turns) return [];
    return partsOfSelector(on)
      .filter((part) => part.includes(':hover'))
      .map((part) => ({ on: part.trim(), ...(turns ? { turns } : {}) }));
  });
}

/** Whether the browser is told to leave out what is in an element (`content-visibility: hidden`), and does. */
const leavesOut = ({ style: st }: Nd): boolean =>
  st?.['content-visibility'] === 'hidden' && !NEVER_LEFT_OUT.test(st.display) && !TABLE_PART.test(st.display);

/** Turn a DOMSnapshot reply into canonical markup with data-pb-* capture attributes. */
export function readDomTree(reply: DsReply, opts: DomSnapOptions): DomTree {
  const S = reply.strings;
  const str = (i: number | undefined) => (i === undefined || i < 0 ? '' : (S[i] ?? ''));
  const prefix0 = opts.prefix ?? '';
  const docs: Nd[][] = [];
  /** How far each document has scrolled. */
  const scrollOf: { x: number; y: number }[] = [];
  // The screen's pixels for one CSS pixel: the top document's own box against the viewport.
  const rootAt = reply.documents[0]?.layout.nodeIndex.indexOf(0) ?? -1;
  const rootW = rootAt >= 0 ? reply.documents[0].layout.bounds[rootAt][2] : 0;
  const scale = opts.px ?? (rootW > 0 && opts.viewport.width > 0 ? rootW / opts.viewport.width : 1);
  // A page's elements share a few sets of styles: each set is one object, never written to.
  const styles = new Map<string, Nd['style']>();
  const styleOfNode = (read: number[]): Nd['style'] => {
    const key = read.join();
    let st = styles.get(key);
    if (!st)
      styles.set(key, (st = Object.fromEntries(STYLES.map((s, k) => [s, str(read[k])])) as Nd['style']));
    return st;
  };
  // Build the nodes of every document.
  reply.documents.forEach((d, di) => {
    const N = d.nodes;
    const list: Nd[] = N.nodeName.map((nm, i) => {
      const flat = N.attributes[i] ?? [];
      const attrs: [string, string][] = [];
      for (let k = 0; k + 1 < flat.length; k += 2) attrs.push([str(flat[k]), str(flat[k + 1])]);
      return {
        i,
        doc: di,
        type: N.nodeType[i],
        name: str(nm),
        value: str(N.nodeValue[i]),
        attrs,
        kids: [],
        backend: N.backendNodeId[i],
        pseudo: false,
      };
    });
    N.shadowRootType?.index.forEach((x, k) => {
      list[x].shadow = str(N.shadowRootType!.value[k]);
    });
    N.pseudoType?.index.forEach((x, k) => {
      list[x].pseudo = true;
      list[x].pseudoKind = str(N.pseudoType!.value[k]);
    });
    N.inputValue?.index.forEach((x, k) => {
      list[x].inputValue = str(N.inputValue!.value[k]);
    });
    N.textValue?.index.forEach((x, k) => {
      list[x].textValue = str(N.textValue!.value[k]);
    });
    for (const x of N.inputChecked?.index ?? []) list[x].checked = true;
    for (const x of N.optionSelected?.index ?? []) list[x].selected = true;
    for (const x of N.isClickable?.index ?? []) list[x].clickable = true;
    N.contentDocumentIndex?.index.forEach((x, k) => {
      list[x].contentDoc = N.contentDocumentIndex!.value[k];
    });
    list.forEach((n, i) => {
      const p = N.parentIndex[i];
      if (p >= 0) {
        n.parent = list[p];
        list[p].kids.push(n);
      }
    });
    // Boxes: the document's own viewport, CSS pixels. DOMSnapshot reports every document of the
    // reply in the screen's pixels and in document coordinates, its scroll offsets too.
    const L = d.layout;
    const sx = (d.scrollOffsetX ?? 0) / scale;
    const sy = (d.scrollOffsetY ?? 0) / scale;
    scrollOf.push({ x: sx, y: sy });
    L.nodeIndex.forEach((ni, li) => {
      const n = list[ni];
      const t = L.text?.[li];
      if (t !== undefined && t >= 0 && S[t]) n.ltext = (n.ltext ?? '') + S[t];
      // What a style draws comes in several rows: its own box, then the pieces of what stands in it.
      if (n.box) return;
      const b = L.bounds[li];
      n.box = { x: b[0] / scale - sx, y: b[1] / scale - sy, w: b[2] / scale, h: b[3] / scale };
      if (L.styles[li]?.length) n.style = styleOfNode(L.styles[li]);
      n.paint = L.paintOrders?.[li];
      const off = L.offsetRects?.[li];
      if (off?.length) [n.offsetW, n.offsetH] = [off[2], off[3]];
      if (L.scrollRects?.[li]?.length) n.scrollR = L.scrollRects[li];
      if (L.clientRects?.[li]?.length) n.clientR = L.clientRects[li];
      if (L.parts) n.told = [];
    });
    L.parts?.index.forEach((li, k) => {
      list[L.nodeIndex[li]].told = L.parts!.value[k].map(([x, y, w, h]) => ({
        x: x / scale - sx,
        y: y / scale - sy,
        w: w / scale,
        h: h / scale,
      }));
    });
    // Each text's runs as drawn: the layout text (the page's case) cut where each line's run is.
    // Chrome lists them as they stand on the line, which is not how right-to-left text reads.
    const T = d.textBoxes;
    const boxes = new Map<number, number[]>();
    T?.layoutIndex.forEach((li, k) => {
      const at = boxes.get(li);
      if (at) at.push(k);
      else boxes.set(li, [k]);
    });
    for (const [li, ks] of boxes) {
      const n = list[L.nodeIndex[li]];
      const text = S[L.text?.[li] ?? -1];
      if (!T || !n || !text) continue;
      ks.sort((x, y) => T.start[x] - T.start[y]);
      // A run starts at its place in the page's text and is as long as what it draws, and the two
      // differ where a letter is drawn as two (`ß` in capitals). So each is cut where the one before
      // ends, past the blanks that fell away between them. A first letter drawn apart is not in it.
      const own = n.value ? n.value.slice(Math.max(0, n.value.length - text.length)) : text;
      let at = T.start[ks[0]];
      ks.forEach((k, i) => {
        const next = ks[i + 1];
        const run = text.substr(at, T.length[k]);
        const b = T.bounds[k];
        // Drawn at no size (`scale(0)`, `font-size: 0`), it is nothing a person reads.
        if (run && b[2] > 0 && b[3] > 0)
          (n.runs ??= []).push({
            // A piece stands on one line: a line break of the page's source in it is drawn as a blank.
            t: run.replace(/[\n\r\f]/g, ' '),
            at,
            x: b[0] / scale - sx,
            y: b[1] / scale - sy,
            w: b[2] / scale,
            h: b[3] / scale,
          });
        if (next !== undefined)
          at +=
            run.length + Math.max(0, blanksAfter(own.slice(T.start[k], T.start[next])) - blanksAfter(run));
      });
      // The pieces of a drawing's words come as large as they are times the scale it is drawn at: they fill their text's box.
      const round = SVG_WORDS.test(n.parent?.name ?? '') && n.box && n.runs && boxRound(n.runs);
      if (round) {
        const { x, y, w, h } = n.box!;
        for (const r of n.runs!) {
          [r.x, r.w] = [x + ((r.x - round.x) * w) / round.w, (r.w * w) / round.w];
          [r.y, r.h] = [y + ((r.y - round.y) * h) / round.h, (r.h * h) / round.h];
        }
      }
    }
    // What the browser does not paint (a closed <details>, what stands under content-visibility:
    // hidden) has no layout until a script of the page measures it: it is read the same after that.
    const bare = (n: Nd) => {
      n.box = n.style = n.paint = n.ltext = n.runs = n.told = undefined;
      n.kids.forEach(bare);
    };
    for (const n of list) {
      const shut = n.name === 'DETAILS' && !n.attrs.some(([k]) => k === 'open');
      if (!shut && !leavesOut(n)) continue;
      const title = shut ? n.kids.find((k) => k.name === 'SUMMARY') : undefined;
      for (const k of n.kids) if (k !== title && !k.pseudo) bare(k);
    }
    docs.push(list);
  });

  /** What shows its back in each document: a card's other side, not drawn where its style says so. */
  const backs = docs.map(backsOf);
  const gone = (n: Nd): boolean => backs[n.doc].gone.has(n);

  const ofEl = (n: Nd | undefined) => {
    let p = n;
    while (p && p.type !== 1) p = p.parent;
    return p;
  };
  const attr = (n: Nd, a: string) => n.attrs.find(([k]) => k.toLowerCase() === a)?.[1] ?? null;
  const styleOf = (n: Nd | undefined) => (n?.type === 1 ? n.style : ofEl(n?.parent)?.style);
  /**
   * Whether the words of a text, or of a piece a style draws, are drawn in anything a person sees: a colour, a
   * line round the letters, their shadow, or the ground behind them cut to their shape (a heading in a gradient).
   */
  const inked = (n: Nd): boolean => (n.inked ??= drawsWords(n));
  const drawsWords = (n: Nd): boolean =>
    // A drawing's words take their colour as its shapes do.
    SVG_WORDS.test(ofEl(n)?.name ?? '') || inks(n).length > 0;
  /** The colours the words of an element are drawn in, less those no person sees. */
  const inks = (n: Nd): string[] => inksOf(stylesRound(n), THRESHOLDS.opacity, strengthOf);
  /** What words are drawn with, by the style nearest to them, then by those round it. */
  function* stylesRound(n: Nd): Generator<WordsStyle> {
    for (let e: Nd | undefined = n.pseudo ? n : ofEl(n); e; e = ofEl(e.parent)) if (e.style) yield e.style;
  }
  /** Whether a box's ground is cut to the shape of its words: it is their colour, and none behind them. */
  const isTheirs = (st: Nd['style']): boolean => /\btext$/.test(st?.['background-clip'] ?? '');
  /**
   * Whether a style gives a box a picture, or a colour that shows on what it is laid on: one of the very colour
   * that lies under it is told from nothing.
   */
  const hasGround = (n: Nd): boolean => {
    if (!n.style || isTheirs(n.style)) return false;
    if (pictureTint(n.style['background-image']) >= THRESHOLDS.opacity) return true;
    if (strengthOf(n.style['background-color']) < THRESHOLDS.opacity) return false;
    const own = rgb(n.style['background-color']);
    const lost = (under?: string) => !!own && !!under && laid(own, under) === under;
    return !lost(effectiveBg(n.parent).bg) || !lost(groundUnder(n, plain(own!), undefined, true).bg);
  };
  /** Whether a person reads a text of an element that is there itself: it is in ink, and not faded out. */
  const readIn = (n: Nd, text: Nd): boolean =>
    inked(text) && (fadeOf(text) >= THRESHOLDS.opacity || fadeOf(n) < THRESHOLDS.opacity);
  const linedBy = (s: Nd['style']): boolean =>
    (s?.['border-left-width'] ?? '0px') !== '0px' && strengthOf(s!['border-left-color']) > 0;
  /** Whether a style draws something in an element that shows with none of its own words, or in their place. */
  const drawsIn = (el: Nd): boolean =>
    el.kids.some(
      (k) =>
        k.pseudo &&
        !!k.box?.w &&
        !!k.box.h &&
        k.style?.visibility !== 'hidden' &&
        (hasGround(k) || linedBy(k.style) || !!pseudoDrawn(k).trim()),
    );
  /** Whether an element is hidden itself (`visibility`), and its style draws something there that is not. */
  const drawnInPlace = (el: Nd): boolean =>
    /^(?:hidden|collapse)$/.test(el.style?.visibility ?? '') && drawsIn(el);
  /** What of an element shows with none of its own words: its ground, its line, or what its style draws in it. */
  const showsBeside = (el: Nd): boolean => linedBy(el.style) || hasGround(el) || drawsIn(el);
  /** The style that says how the letters in a node are drawn: the nearest round it, since that is inherited. */
  const lettersOn = (n: Nd): Nd['style'] => {
    let e = ofEl(n);
    while (e && !e.style) e = ofEl(e.parent);
    return e?.style;
  };
  /** The dots a style draws in the place of the letters in a node (`disc`), as in a password box; else nothing. */
  const dotsIn = (n: Nd): string => (lettersOn(n)?.['-webkit-text-security'] ?? '').replace('none', '');
  /** A text in the letters a style draws. */
  const styled = (n: Nd, text: string): string =>
    styledLetters(text, `${lettersOn(n)?.['text-transform']} ${dotsIn(n)}`);
  /**
   * The first line of a block whose style draws it in letters of its own (`::first-line`): its texts and
   * their runs are written as drawn there. A box of its own in the line (an inline block, a float) is no
   * part of it, and a text with other letters than the block's keeps them.
   */
  const firstLine = (block: Nd, letters: string): void => {
    const plain = block.style?.['text-transform'];
    let line: Run | undefined;
    /** Whether the line may go on after an element's content. */
    const through = (e: Nd): boolean =>
      e.kids.every((k) => {
        if (k.type === 1 && !k.pseudo)
          return /^(inline|block|list-item|flow-root|contents)$/.test(k.style?.display ?? '') &&
            (k.style?.float ?? 'none') === 'none' &&
            !/absolute|fixed/.test(k.style?.position ?? '')
            ? through(k)
            : true;
        if (k.type !== 3 || !k.runs?.length || k.ltext === undefined) return true;
        const on = k.runs.filter((r) => r.y + r.h / 2 < (line ??= k.runs![0]!).y + line.h);
        if (on.length && (e.style ?? block.style)?.['text-transform'] === plain) {
          let [text, from] = ['', 0];
          for (const r of k.runs) {
            const drawn = on.includes(r) ? styledLetters(r.t, letters) : r.t;
            text += k.ltext.slice(from, r.at);
            from = r.at + r.t.length;
            r.at = text.length;
            r.t = drawn;
            text += drawn;
          }
          k.ltext = text + k.ltext.slice(from);
        }
        return on.length === k.runs.length;
      });
    through(block);
  };
  if (opts.fields?.lines?.size)
    for (const list of docs)
      for (const n of list) {
        const letters = n.type === 1 && n.style ? opts.fields.lines.get(n.backend) : undefined;
        if (letters) firstLine(n, letters);
      }
  /** The first letters the page draws apart (`::first-letter`), by the element whose text begins with it. */
  const apart = new Map<Nd, Nd>();
  for (const list of docs)
    for (const n of list) if (n.pseudoKind === 'first-letter' && n.parent) apart.set(n.parent, n);
  /** The letter of a text node that is drawn apart from it, else nothing. */
  const letterApart = (n: Nd): string => {
    for (let p = apart.size ? n.parent : undefined; p; p = p.parent) {
      const letter = apart.get(p);
      if (!letter) continue;
      for (let i = letter.i + 1; i < n.i; i++) {
        const m = docs[n.doc][i];
        if (m.type === 3 && m.value.trim() && !isAncestor(letter, m)) return '';
      }
      return (letter.ltext ?? '') + letter.kids.map((k) => k.ltext ?? '').join('');
    }
    return '';
  };
  let masked: Set<Nd> | undefined;
  /**
   * Whether a text holds a masked value, or a part of one that tags cut in two (`Sek<b>ret</b>`), each
   * in a box of its own or not: the page's texts are looked through in a row, once.
   */
  const inMasked = (n: Nd): boolean => {
    if (!masked) {
      masked = new Set();
      for (const list of docs) {
        const texts = list.filter((x) => x.type === 3);
        const parts = maskedParts(texts.map((x) => x.value).join('')).sort((a, b) => a[0] - b[0]);
        let at = 0;
        for (const t of parts.length ? texts : []) {
          const end = at + t.value.length;
          if (parts.some(([from, to]) => from < end && to > at)) masked.add(t);
          at = end;
        }
      }
    }
    return masked.has(n);
  };
  /**
   * A text node's words in the letters a person reads: what the browser drew of it (a style's
   * capitals, dots), or what its style would. A text that holds a masked value stays as the page wrote it,
   * so the mask, which looks for the value, finds it, but for one that shows dots alone.
   */
  const words = (n: Nd): string => {
    // What a text area began with is a value, whatever its style: of one that holds a secret its mask alone.
    if (n.parent?.name === 'TEXTAREA') return n.value && secret(n.parent) ? '******' : n.value;
    if (n.ltext === n.value) return n.value;
    const drawn = n.ltext === undefined ? styled(n, n.value) : letterApart(n) + n.ltext;
    return drawn !== n.value && !dotsIn(n) && inMasked(n) ? n.value : drawn;
  };
  /** Whether a field has a placeholder that no person sees: faded out or in no colour, alone or with the field. */
  const unprompted = (n: Nd): boolean =>
    !!attr(n, 'placeholder') && (!!opts.fields?.unprompted?.has(n.backend) || fadeOf(n) < THRESHOLDS.opacity);
  /** The words a field or a button draws from an attribute (a placeholder, a value), in the same letters. */
  const attributeWords = (n: Nd): string => {
    const tag = n.name.toLowerCase();
    const type = (attr(n, 'type') ?? '').toLowerCase();
    const text =
      tag === 'input' && BUTTON_INPUT.test(type)
        ? attr(n, 'value') === null && UNNAMED_BUTTON[type]
          ? (opts.fields?.words.get(n.backend) ?? UNNAMED_BUTTON[type])
          : (n.inputValue ?? attr(n, 'value'))
        : ((tag === 'input' && !NO_PROMPT.test(type)) || tag === 'textarea') && !unprompted(n)
          ? attr(n, 'placeholder')
          : '';
    if (!text) return '';
    // A placeholder is never drawn as dots, though what is typed over it is.
    const drawn =
      text === attr(n, 'placeholder')
        ? styledLetters(text, opts.fields?.letters?.get(n.backend) ?? lettersOn(n)?.['text-transform'] ?? '')
        : styled(n, text);
    return drawn !== text && holdsMasked(text) ? text : drawn;
  };
  const textIn = (n: Nd, of: (text: Nd) => string): string =>
    n.type === 3
      ? of(n)
      : n.kids
          .filter((k) => !k.pseudo)
          .map((k) => textIn(k, of))
          .join('');
  const textOf = (n: Nd): string => textIn(n, words);
  /** An element's text as the page wrote it. */
  const writtenText = (n: Nd): string => textIn(n, (t) => t.value);
  /**
   * The host of the shadow root a node sits in (DevTools lists a shadow root's nodes under their
   * host, each marked with the root's kind), undefined in the document itself. A root nested in
   * another root is taken as the outer one's: DevTools does not tell them apart.
   */
  const hosts = new Map<Nd, Nd | undefined>();
  const hostOf = (n: Nd): Nd | undefined => {
    if (hosts.has(n)) return hosts.get(n);
    let h: Nd | undefined;
    for (let x: Nd | undefined = n; x?.parent; x = x.parent)
      if (x.shadow && x.shadow !== 'user-agent' && !x.parent.shadow) {
        h = x.parent;
        break;
      }
    hosts.set(n, h);
    return h;
  };
  /** An id as it is looked up from a node: in the node's own shadow root. */
  const idKey = (from: Nd, id: string) => `${hostOf(from)?.i ?? -1}:${id}`;
  // Ids per document and shadow root, for labels and aria-labelledby.
  const byId = docs.map((list) => {
    const m = new Map<string, Nd>();
    for (const n of list) {
      const id = n.type === 1 ? attr(n, 'id') : null;
      if (id && !m.has(idKey(n, id))) m.set(idKey(n, id), n);
    }
    return m;
  });
  // Each document's labels, listed once by the id they point at (`for`), in document order.
  const labelsFor = docs.map((list) => {
    const m = new Map<string, Nd[]>();
    for (const n of list) {
      const id = n.type === 1 && n.name === 'LABEL' ? attr(n, 'for') : null;
      if (!id) continue;
      const k = idKey(n, id);
      const a = m.get(k);
      if (a) a.push(n);
      else m.set(k, [n]);
    }
    return m;
  });
  const labelled = new Map<Nd, Nd[]>();
  /** A control's labels, in document order: those that point at its id, and those that wrap it. */
  const labelsOf = (n: Nd): Nd[] => {
    let out = labelled.get(n);
    if (out) return out;
    const id = attr(n, 'id');
    out = id ? [...(labelsFor[n.doc].get(idKey(n, id)) ?? [])] : [];
    for (let p = n.parent; p; p = p.parent)
      if (p.type === 1 && p.name === 'LABEL' && !out.includes(p)) out.push(p);
    if (out.length > 1) out.sort((a, b) => a.i - b.i);
    labelled.set(n, out);
    return out;
  };
  const isAncestor = (a: Nd, n: Nd) => {
    for (let p = n.parent; p; p = p.parent) if (p === a) return true;
    return false;
  };
  /**
   * What a pseudo-element draws: its layout text and its anonymous children's,
   * kept only when drawn (laid out, visible, opacity above 0, font size above 0) where a person sees it. The
   * alt-text form (`content: "\f00d" / "Close"`) is drawn as its glyph; the name is read from the content itself.
   */
  const drawnMemo = new Map<Nd, string>();
  const pseudoDrawn = (p: Nd): string => {
    let drawn = drawnMemo.get(p);
    if (drawn === undefined) {
      drawn = drawnIn(p);
      if (drawn && p.pseudoKind !== 'marker' && outOfSight(p)) drawn = '';
      drawnMemo.set(p, drawn);
    }
    return drawn;
  };
  const drawnIn = (p: Nd): string => {
    const st = p.style;
    if (!p.box || gone(p) || !inked(p)) return '';
    if (st && (st.visibility !== 'visible' || Number(st.opacity) === 0)) return '';
    if (st && Number.parseFloat(st['font-size']) === 0) return '';
    const parts: string[] = [];
    const walk = (m: Nd) => {
      if (m.ltext) parts.push(m.ltext);
      for (const k of m.kids) walk(k);
    };
    walk(p);
    return parts.join('');
  };
  const nothing = (b: Box) => b.w < THRESHOLDS.size || b.h < THRESHOLDS.size;
  /** How large an element is drawn beside the size it has (`zoom`, a scale): its scrolling is told in its own pixels. */
  const drawnAt = (n: Nd, b: Box): number =>
    n.offsetW && Math.abs(b.w - n.offsetW) > 1 ? b.w / n.offsetW : 1;
  /** Above or left of where a page begins, no scroll brings it in: neither the page's nor that of a box around it. */
  const offPage = (n: Nd, b: Box): boolean => {
    let { x, y } = scrollOf[n.doc];
    if (b.x + b.w + x > 0 && b.y + b.h + y > 0) return false;
    for (let e = ofEl(n.parent); e && e.name !== 'HTML'; e = ofEl(e.parent)) {
      const [s, c] = [e.scrollR, e.clientR];
      if (!e.box || !s || !c || STILL.test(overflowOf(e))) continue;
      const drawn = drawnAt(e, e.box);
      x += scrolled(e, e.box, 'x', s[0], s[2] - c[2]) * drawn;
      y += scrolled(e, e.box, 'y', s[1], s[3] - c[3]) * drawn;
    }
    return b.x + b.w + x <= 0 || b.y + b.h + y <= 0;
  };
  /** The colour letters are filled with; those drawn by their line, their shadow or the ground in their shape have none. */
  const lettersOf = ({ '-webkit-text-fill-color': fill }: NonNullable<Nd['style']>) =>
    strengthOf(fill) >= THRESHOLDS.opacity ? rgb(fill) : undefined;
  /**
   * How large an element's own words are drawn, in the window's pixels. A drawing has a scale of its own, which
   * nothing says: there the line they stand on tells it, along whichever side it runs.
   */
  const drawnSize = (el: Nd): number | undefined => {
    const { style: st, box, offsetH } = el;
    if (!SVG_WORDS.test(el.name))
      return st && offsetH && box?.h ? Number.parseFloat(st['font-size']) * (box.h / offsetH) : undefined;
    const lines = el.kids.flatMap(({ type, value, box }) =>
      type === 3 && box && value.trim() ? [Math.max(box.h, box.w / value.trim().length)] : [],
    );
    return lines.length ? Math.max(...lines) / LINE : undefined;
  };
  const clippedAway = ({ style: st }: Nd): boolean => !!st && clipsAll(st.clip, st['clip-path']);
  /**
   * Whether a column's title only went off with its rows: a box that no person scrolls sideways cuts it off there,
   * wherever on the page that box stands, and the page brings it back with them, by whatever way it moves it.
   */
  const alongRows = (el: Nd, at: Box): boolean => {
    let title: Nd | undefined = el;
    while (title && title.name !== 'TH' && attr(title, 'role') !== 'columnheader') title = ofEl(title.parent);
    for (let e = title && ofEl(title.parent); e; e = ofEl(e.parent))
      if (e.box && STILL.test(overflowOf(e).split(' ')[0]) && nothing(intersect(at, e.box)!)) return true;
    return false;
  };
  /** Whether an element's own words stand out of its box where nobody sees them (`text-indent: -999px`), as a picture in their place has it. */
  const wordsMoved = (el: Nd): boolean => {
    const runs = el.kids.flatMap((k) => (k.type === 3 ? (k.runs ?? []) : []));
    const at = boxRound(runs);
    if (!at || !el.box || clippedAway(el) || offPage(el, el.box)) return false;
    const part = intersect(at, el.box)!;
    const out = nothing(part);
    if (offPage(el, at)) return out || !alongRows(el, at);
    // A line of one pixel at an edge shows nothing of a word (a box for screen readers alone).
    const sliver = (part.h <= 1 && part.h < at.h / 2) || (part.w <= 1 && part.w < at.w / 2);
    return (out || sliver) && STILL.test(overflowOf(el)) && !nothing(el.box);
  };
  /** Whether the words right in an element are there for a browser that cannot show the thing (a film, a drawing). */
  const saidInstead = (el: Nd): boolean =>
    INSTEAD.test(el.name) && !el.kids.some((k) => k.type === 3 && k.box);
  /**
   * Whether no person sees the words a style draws in an element, for where they stand and how they look, as
   * the element itself is asked (`#level` of the snapshot): squeezed to nothing, cut away, moved off the page,
   * past what cuts them off, too small to read, or in the colour of what they stand on. What hides the element
   * hides them too, and is told of it.
   */
  const outOfSight = (p: Nd): boolean => {
    const [st, own] = [p.style, ofEl(p.parent)];
    if (!st || !p.box || !own?.box) return false;
    if (clippedAway(p)) return true;
    const { runs = [] } = p;
    if (!p.box.w || !p.box.h) return true;
    // Where the words themselves are: a box may be wider than they are, or stand where they do not.
    let at = boxRound(runs) ?? p.box;
    if (STILL.test(overflowOf(p))) at = intersect(at, p.box)!;
    // What stands between them and the page, from the inside out, but for what they are placed past.
    let how: string | undefined = st.position;
    for (let e: Nd | undefined = own; e && !nothing(at); e = ofEl(e.parent)) {
      const placed = how === 'fixed' || how === 'absolute';
      if (placed && !holdsPlaced(e) && (how === 'fixed' || e.style?.position === 'static')) continue;
      how = e.style?.position;
      if (!e.box || !STILL.test(overflowOf(e))) continue;
      if (e !== own && nothing(intersect(own.box, e.box)!)) break;
      at = intersect(at, e.box)!;
    }
    if (nothing(at)) return true;
    if (offPage(p, at) && !offPage(p, own.box)) return true;
    // Fixed beside the window, no scroll brings it in.
    if (staysOf(p) === 'fixed' && staysOf(own) !== 'fixed') {
      const { w, h } = windowOf(p.doc);
      if (nothing(intersect(at, { x: 0, y: 0, w, h })!)) return true;
    }
    const size = Number.parseFloat(st['font-size']) * (p.offsetH ? p.box.h / p.offsetH : 1);
    if (size < THRESHOLDS.text) return true;
    const ink = inkOn(p);
    return !!ink?.bg && contrastOf(ink.fg, ink.bg) < THRESHOLDS.ink;
  };
  /** The colour an element's own words show in, and what they stand on, as the page blends them; none where no colour says that they do. */
  const inkOn = (el: Nd): (Ground & { fg: string }) | undefined => {
    const own = el.style && lettersOf(el.style);
    let fg = own && `${own.r},${own.g},${own.b}`;
    let { bg, image }: Ground = effectiveBg(el);
    const blend = blendOf(el);
    if (fg && blend) return { fg, ...groundUnder(el, fg, blend) };
    const lost = !!fg && faint(fg, bg!);
    if (fg && (lost || mayLieOver(el, fg))) {
      const under = groundUnder(el, fg);
      if (lost || (under.bg && faint(fg, under.bg))) ({ bg, image } = under);
    }
    if (bg) fg = shownIn(el, fg, bg);
    return fg ? { fg, bg, image } : undefined;
  };
  /** Whether an element's own words have the colour of what they stand on, where its style draws something in their place. */
  const lostInGround = (el: Nd): boolean => {
    const { fg, bg } = (drawsIn(el) && inkOn(el)) || {};
    return !!fg && !!bg && contrastOf(fg, bg) < THRESHOLDS.ink;
  };
  /** An element's drawn pseudo content by kind: { before, after, marker }. */
  const pseudoOf = (n: Nd): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const k of n.kids)
      if (k.pseudo && k.pseudoKind && /^(before|after|marker)$/.test(k.pseudoKind)) {
        const t = pseudoDrawn(k);
        if (t) out[k.pseudoKind] = (out[k.pseudoKind] ?? '') + t;
      }
    return out;
  };
  /**
   * Where what an element of no size holds shows: the boxes in it that a person sees, less those placed away from
   * the rest (a menu that hangs off a row), unless there are no others.
   */
  const blocksIn = (n: Nd): Box[] => {
    const seen: { box: Box; placed: boolean }[] = [];
    const look = (m: Nd): void => {
      for (const k of m.kids) {
        if (k.pseudo || k.shadow === 'user-agent' || SKIP.has(k.name) || attr(k, 'data-pb-overlay') !== null)
          continue;
        if (k.type === 11 || k.name === 'SLOT' || (k.style && k.style.visibility !== 'visible')) look(k);
        else if (k.type === 1 && !gone(k) && !cutAway(k) && fadeOf(k) >= THRESHOLDS.opacity) {
          const box = placeOf(k);
          if (box && !nothing(box))
            seen.push({ box, placed: /absolute|fixed/.test(k.style?.position ?? '') });
        }
      }
    };
    look(n);
    const here = seen.filter((s) => !s.placed);
    return (here.length ? here : seen).map((s) => s.box);
  };
  const placed = new Map<Nd, Box | undefined>();
  /**
   * Where an element is: one of no size is where the words right in it are drawn, those its slots show too, unless
   * it cuts them off itself, else where the blocks in it are, and one that holds nothing where its style draws its
   * words (a count at a corner). One that is hidden but for what its style draws in its place is where that is.
   */
  const placeOf = (n: Nd): Box | undefined => {
    if (!placed.has(n)) placed.set(n, readPlace(n));
    return placed.get(n);
  };
  const readPlace = (n: Nd): Box | undefined => {
    if (drawnInPlace(n)) {
      const seen = (k: Nd) => k.style?.visibility === 'visible' && !!k.box && !nothing(k.box);
      const inIt = n.kids.filter(seen);
      if (inIt.every((k) => k.pseudo)) return inIt[0]?.box ?? n.box;
    }
    if (n.box && !nothing(n.box)) return n.box;
    const right = (m: Nd): Run[] =>
      m.kids.flatMap((k) => (k.type === 3 ? runsOf(k) : k.type === 11 || k.name === 'SLOT' ? right(k) : []));
    if (overflowOf(n) === 'visible') {
      const words = boxRound(right(n));
      if (words && !nothing(words)) return words;
      const blocks = n.type === 1 && !isWindow(n) ? boxRound(blocksIn(n)) : undefined;
      if (blocks) return blocks;
    }
    if (n.kids.some((k) => !k.pseudo && (k.type !== 3 || k.value.trim()))) return n.box;
    const drawn = n.kids.find((k) => k.box && /before|after/.test(k.pseudoKind ?? ''));
    return drawn && saysWords(pseudoDrawn(drawn)) ? drawn.box : n.box;
  };
  /** Whether an element shows nothing of the words in it: a style cuts it to nothing, or to a pixel (for screen readers alone). */
  const cutAway = (n: Nd): boolean =>
    n.type === 1 &&
    (clippedAway(n) ||
      (!!n.box &&
        // Of one pixel as its style says it, however large it is drawn (`zoom`).
        Math.min(Math.max(n.box.w, n.box.h), Math.max(n.offsetW ?? Infinity, n.offsetH ?? Infinity)) <= 1 &&
        overflowOf(n) !== 'visible' &&
        n.kids.some((k) => !!textOf(k).trim())));
  /**
   * Text drawn inside an element's box, in visible ink, as it is read on another (`of`: what a label calls). Words
   * for screen readers go with those that show (`Cart` and `3 items`); by themselves they are none.
   */
  const inkText = (n: Nd, of = n): string => {
    const box = n.box;
    // Not laid out yet (inside a closed details, content-visibility): the words it will show.
    if (!box) return textOf(n).replace(/\s+/g, ' ').trim();
    if (!box.w || !box.h) return '';
    const out: { words: string; node?: Nd }[] = [];
    let read = false;
    const walk = (m: Nd, away: boolean) => {
      // Content the style draws is part of its owner's words.
      if (m.pseudo) {
        if (m.pseudoKind === 'before' || m.pseudoKind === 'after') {
          const t = pseudoDrawn(m).trim();
          if (t) out.push({ words: t });
          read ||= !!t && !away;
        }
        return;
      }
      if (m.type === 3) {
        if (!m.value.trim() || !m.box || (gone(m) && !gone(n))) return;
        const st = styleOf(m);
        if (st && (st.visibility !== 'visible' || Number(st.opacity) === 0)) return;
        if ((st && Number.parseFloat(st['font-size']) === 0) || !readIn(of, m)) return;
        const on = ofEl(m);
        if (on && lostInGround(on)) return;
        const q = m.box;
        if (
          q.x + q.w > box.x + 1 &&
          q.x < box.x + box.w - 1 &&
          q.y + q.h > box.y + 1 &&
          q.y < box.y + box.h - 1
        ) {
          out.push({ words: words(m), node: m });
          read ||= !away;
        }
        return;
      }
      const cut = away || (m !== n && cutAway(m));
      // DevTools lists what is drawn after an element before what stands in it.
      const last = (k: Nd) => k.pseudoKind === 'after';
      for (const k of m.kids) if (!last(k)) walk(k, cut);
      for (const k of m.kids) if (last(k)) walk(k, cut);
    };
    walk(n, false);
    if (!read) return '';
    return out.map((o, i) => (i ? between(out[i - 1].node, o.node) : '') + o.words).join('');
  };
  /** What stands between two texts drawn one after the other: nothing where they touch (`Sek<b>ret</b>`). */
  const between = (a: Nd | undefined, b: Nd | undefined): string => {
    const [last, first] = [a?.runs?.at(-1), b?.runs?.[0]];
    return a && b && last && first ? joinOf({ run: last, node: a }, { run: first, node: b }) : ' ';
  };
  const shownWords = (n: Nd): string => {
    const parts = [inkText(n)];
    for (const l of labelsOf(n)) parts.push(inkText(l, n));
    for (const id of (attr(n, 'aria-labelledby') ?? '').split(/\s+/).filter(Boolean)) {
      const t = byId[n.doc].get(idKey(n, id));
      if (t) parts.push(inkText(t, n));
    }
    // A button's words are in its own colour; a field's prompt has one of its own.
    if (!BUTTON_INPUT.test(attr(n, 'type') ?? '') || inked(n)) parts.push(attributeWords(n));
    return parts.filter(Boolean).join(' | ').replace(/\s+/g, ' ').trim();
  };
  const fieldLike = (n: Nd) => ({
    nodeType: 1,
    id: attr(n, 'id') ?? '',
    getAttribute: (a: string) => attr(n, a),
    labels: labelsOf(n).map((l) => ({ textContent: writtenText(l) })),
    ownerDocument: {
      defaultView: {
        getComputedStyle: () => ({ getPropertyValue: (name: string) => n.style?.[name as StyleName] ?? '' }),
      },
      getElementById: (id: string) => {
        const t = byId[n.doc].get(idKey(n, id));
        return t ? { textContent: writtenText(t) } : null;
      },
    },
  });
  const secretDefs = secretFields();
  const secret = (n: Nd) => isSecretField(fieldLike(n), secretDefs);
  /** What only the step's read holds, by ref: values masked or cut in the markup, and the text as drawn. */
  const held: HeldRead = { values: new Map(), drawn: new Map(), attributes: new Map() };
  /** A text node's drawn runs, where a person can read them: not in a part the markup leaves out. */
  const runsOf = (n: Nd): Run[] => {
    if (n.shadow === 'user-agent' || (n.shadow === 'closed' && !opts.closedRoots)) return [];
    const v = n.parent?.style?.visibility;
    if (!n.runs || v === 'hidden' || v === 'collapse') return [];
    // A masked value is read as the page wrote it, so that the mask finds it in what a step says.
    const wrote = n.value.slice(Math.max(0, n.value.length - (n.ltext ?? '').length));
    return n.ltext !== wrote && n.ltext?.toLowerCase() === wrote.toLowerCase() && inMasked(n)
      ? n.runs.map((r) => ({ ...r, t: wrote.substr(r.at, r.t.length) }))
      : n.runs;
  };
  /** `join`: what stands between a run and the one before it, the same in every element that holds both. */
  type Drawn = { run: Run; node: Nd; join?: string };
  const runsMemo = new Map<Nd, Drawn[]>();
  /**
   * Every drawn run inside an element, in the order of its tree: its own document only, no content the
   * page's style adds, and none of a side turned away from the viewer but for what stands on it.
   */
  const runsIn = (n: Nd): Drawn[] => {
    let got = runsMemo.get(n);
    if (got) return got;
    got = [];
    for (const k of n.kids) {
      const letter = k.pseudoKind === 'first-letter';
      if ((k.pseudo && !letter) || (gone(k) && !gone(n))) continue;
      if (k.type === 3 || letter) for (const run of runsOf(k)) got.push({ run, node: k });
      else if (k.type === 1 || k.type === 11) {
        if (k.type === 1 && SKIP.has(k.name)) continue;
        for (const r of runsIn(k)) got.push(r);
      }
    }
    runsMemo.set(n, got);
    return got;
  };
  /**
   * What the page's text holds between two runs when both are in one flow of text, so a lower one is
   * the same line wrapped: a space where one fell away at the break, nothing where a word or a code
   * wraps inside itself. Undefined when a line break, a box of its own or a picture parts them.
   */
  const wrapped = (a: Drawn, b: Drawn): string | undefined => {
    const end = a.run.at + a.run.t.length;
    /** A line break that the page keeps as one, in a `pre` say, in what is not drawn of a text. */
    const kept = (n: Nd, from?: number, to?: number) =>
      /[\n\r]/.test(n.ltext?.slice(from, to) ?? '') &&
      /^(preserve|break)/.test(n.parent?.style?.['white-space-collapse'] ?? '');
    if (a.node === b.node) return kept(a.node, end, b.run.at) ? undefined : b.run.at > end ? ' ' : '';
    if (kept(a.node, end) || kept(b.node, 0, b.run.at)) return undefined;
    const above = new Set<Nd>();
    for (let p = b.node.parent; p; p = p.parent) above.add(p);
    let p = a.node.parent;
    for (; p && !above.has(p); p = p.parent) if (p.style && p.style.display !== 'inline') return undefined;
    if (!p || /flex|grid/.test(p.style?.display ?? '')) return undefined;
    let fell = b.run.at > 0 || end < (a.node.ltext?.length ?? 0);
    for (let i = a.node.i + 1; i < b.node.i; i++) {
      const m = docs[a.node.doc][i];
      if (m.type === 3) {
        if (kept(m)) return undefined;
        fell ||= !!m.ltext;
      } else if (
        m.box &&
        (m.name === 'BR' || m.pseudo || m.style?.display !== 'inline' || (m.box.w > 0 && !runsIn(m).length))
      )
        return undefined;
    }
    return fell ? ' ' : '';
  };
  /**
   * The text a person reads in an element, as drawn: the runs in order. Text that wraps reads as it
   * is written (`wrapped`), any other run that starts lower begins a new line, runs on one line with a
   * gap between them are spaced, and runs that touch are joined.
   */
  const joinOf = (a: Drawn, b: Drawn): string => {
    const spaced = /\s$/.test(a.run.t) || /^\s/.test(b.run.t);
    const below = b.run.y >= a.run.y + a.run.h * 0.5;
    // A blank that fell away with the next run no lower: the line broke at the end of a column.
    const fell = !spaced && (b.run.at > 0 || a.run.at + a.run.t.length < (a.node.ltext?.length ?? 0));
    const text = a.node === b.node || below || fell ? wrapped(a, b) : undefined;
    if (text !== undefined) return spaced ? '' : text;
    if (below) return '\n';
    const gap = Math.max(b.run.x - (a.run.x + a.run.w), a.run.x - (b.run.x + b.run.w));
    return !spaced && (gap > 1 || besides(a.node, b.node)) ? ' ' : '';
  };
  /**
   * Whether one of two texts on a line stands in a box of its own that the line only runs beside (a
   * float, a badge placed over a corner, a cell): it is no part of the other's words however near it
   * is. The items of a flex box or a grid are, where they touch (`$`, `12`, `.99`).
   */
  const besides = (a: Nd, b: Nd): boolean => {
    const above = new Set<Nd>();
    for (let p = b.parent; p; p = p.parent) above.add(p);
    const boxed = (n: Nd, top: Nd | undefined): boolean => {
      for (let p = n.parent; p && p !== top; p = p.parent) {
        const st = p.style;
        if (!st || /^(inline|contents)/.test(st.display)) continue;
        if (/absolute|fixed/.test(st.position) || !/flex|grid/.test(ofEl(p.parent)?.style?.display ?? ''))
          return true;
      }
      return false;
    };
    let top = a.parent;
    while (top && !above.has(top)) top = top.parent;
    return boxed(a, top) || boxed(b, top);
  };
  /**
   * What stands in each element that says words of its own, apart from the document's: the page in a frame, the
   * drawing on a canvas. Its place in the text is kept by a mark, for the snapshot to put its words there.
   */
  const saidApart = new Map<Nd, Nd[]>();
  for (const list of docs)
    for (const n of list)
      if (n.type === 1 && SAYS_APART.test(n.name))
        for (let p = n.parent; p; p = p.parent) {
          const of = saidApart.get(p);
          if (of) of.push(n);
          else saidApart.set(p, [n]);
        }
  /** The element a drawn run is right in. */
  const holderOf = ({ node }: Drawn): Nd | undefined => (node.pseudo ? node.parent : ofEl(node));
  /**
   * Undefined where nothing is drawn, or where the words right on it are all that is not to be seen: they are
   * its own. Less the words right in any of `away`.
   */
  const drawnText = (n: Nd, away?: ReadonlySet<Nd>): string | undefined => {
    const all = away ? runsIn(n).filter((r) => !away.has(holderOf(r)!)) : runsIn(n);
    const apart = (saidApart.get(n) ?? []).filter((k) => k.ref);
    if (!all.length && !apart.length) return away && '';
    let runs = all.every(({ node }) => readIn(n, node)) ? all : all.filter(({ node }) => readIn(n, node));
    if (!runs.length) {
      if (all.some(({ node }) => node.parent === n)) runs = all;
      else if (!apart.length) return '';
    }
    let out = '';
    let next = 0;
    /** The marks of what says its own words, up to a place in the page: each a line by itself. */
    const marksTo = (i: number): boolean => {
      const from = next;
      while (next < apart.length && apart[next]!.i < i) out += `\n${apartMark(apart[next++]!.ref!)}\n`;
      return next > from;
    };
    for (let i = 0; i < runs.length; i++) {
      // Between two that follow each other in the page, it is the same in every element that holds both.
      if (!marksTo(runs[i].node.i) && i)
        out += runs === all ? (runs[i].join ??= joinOf(all[i - 1], all[i])) : joinOf(runs[i - 1], runs[i]);
      out += runs[i].run.t;
    }
    marksTo(Infinity);
    const text = out
      .split('\n')
      .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
    return text || undefined;
  };
  const isControl = (n: Nd): boolean =>
    CONTROL.test(n.name.toLowerCase()) || CONTROL_ROLE.test(attr(n, 'role') ?? '');
  const unnamedControl = (n: Nd): boolean => {
    const tag = n.name.toLowerCase();
    const role = attr(n, 'role') ?? '';
    if (!isControl(n)) return false;
    if (tag === 'a' && attr(n, 'href') === null && !role) return false;
    if (tag === 'input' && (attr(n, 'type') ?? '').toLowerCase() === 'hidden') return false;
    if (attr(n, 'aria-label') || attr(n, 'aria-labelledby') || attr(n, 'title')) return false;
    if (textOf(n).trim()) return false;
    const hasAlt = (m: Nd): boolean =>
      m.kids.some(
        (k) =>
          (k.type === 1 && k.name === 'IMG' && !!attr(k, 'alt')) ||
          (k.type === 1 && k.name.toLowerCase() === 'title' && n.kids.length > 0) ||
          hasAlt(k),
      );
    if (hasAlt(n)) return false;
    if (tag === 'input' && (labelsOf(n).length || attributeWords(n))) return false;
    if (tag === 'textarea' && attr(n, 'placeholder')) return false;
    if ((tag === 'select' || tag === 'textarea') && labelsOf(n).length) return false;
    return true;
  };
  /**
   * The colour that says whether an element's words show on their ground: the letters' own (`own`), unless it is
   * the ground's and the words are drawn in another too (white letters with a dark line round them). None where
   * they have no colour of their own and show all the same, or are drawn in a picture, whose colours nothing says.
   */
  const shownIn = (el: Nd, own: string | undefined, bg: string): string | undefined => {
    const shows = (c: string) => contrastOf(c, bg) >= THRESHOLDS.ink;
    if (own && shows(own)) return own;
    const colours = inks(el).map((c) => {
      const ink = rgb(c);
      return ink && laid(ink, bg);
    });
    if (!colours.every((c) => c !== undefined)) return undefined;
    const seen = colours.find(shows);
    return own ? (seen ?? own) : seen ? undefined : colours[0];
  };
  const laidOutBelow = (n: Nd): boolean => n.kids.some((k) => !!k.box || laidOutBelow(k));
  const noLayoutKind = (
    el: Nd,
    hiddenAncestor: boolean,
    unpainted: boolean,
  ): 'none' | 'unpainted' | 'contents' | 'nobox' => {
    if (hiddenAncestor) return 'none';
    if (unpainted) return 'unpainted';
    const tag = el.name;
    if (tag === 'OPTION' || tag === 'OPTGROUP') return 'nobox';
    for (let p = el.parent; p; p = p.parent)
      if (p.type === 1 && p.name === 'DETAILS' && attr(p, 'open') === null) {
        // The summary is painted; the rest of a closed details is not.
        let q: Nd | undefined = el;
        while (q && q.parent !== p) q = q.parent;
        if (q?.name !== 'SUMMARY') return 'unpainted';
      }
    if (laidOutBelow(el)) return 'contents';
    return 'none';
  };
  /** Whether what an element draws is a picture. A shape with no filling is only its line. */
  const isPicture = (n: Nd): boolean =>
    PICTURE.test(n.name) && !/^(none|transparent)$/.test(attr(n, 'fill') ?? '');
  /** The colour of a box's picture, where that is known. */
  const pictured = (n: Nd): Rgba | undefined => {
    if (isTheirs(n.style)) return undefined;
    const bi = n.style?.['background-image'];
    const avg = bi && bi !== 'none' ? opts.imageBg?.get(n.backend) : undefined;
    return avg ? rgb(`rgb(${avg})`) : undefined;
  };
  /** The colour a box is filled with, see-through or not; none that no person sees. */
  const filled = (n: Nd): Rgba | undefined => {
    const c = isTheirs(n.style) ? undefined : rgb(n.style?.['background-color']);
    return c && c.a >= THRESHOLDS.opacity ? c : undefined;
  };
  /** The element each document stands in, where it is a frame of another one read here. */
  const frameOf = new Map<number, Nd>();
  for (const list of docs) for (const n of list) if (n.contentDoc !== undefined) frameOf.set(n.contentDoc, n);
  const rootOf = (di: number): Nd | undefined => docs[di]?.find((n) => n.name === 'HTML');
  /** The schemes an element is drawn in, as its style says, else as its page does for all that say none. */
  const schemesOf = (n: Nd): { light: boolean; dark: boolean } => {
    const own = n.style?.['color-scheme'];
    const page = () =>
      docs[n.doc]!.find((m) => m.name === 'META' && /^color-scheme$/i.test(attr(m, 'name') ?? ''));
    const says = (own && own !== 'normal' ? own : attr(page() ?? n, 'content')) ?? '';
    return { light: /\blight\b/i.test(says), dark: /\bdark\b/i.test(says) };
  };
  /** Whether the person likes pages dark: one that has both schemes has light words by itself then. */
  let likesDark: boolean | undefined;
  const isDark = (n: Nd | undefined): boolean => {
    const { light, dark } = n ? schemesOf(n) : { light: true, dark: false };
    if (!light || !dark) return dark;
    return (likesDark ??= docs.some((_, di) => {
      const root = rootOf(di);
      const both = root && schemesOf(root);
      const words = both?.light && both.dark && rgb(root!.style?.['-webkit-text-fill-color']);
      return !!words && contrastOf(plain(words), '0,0,0') > contrastOf(plain(words), '255,255,255');
    }));
  };
  /**
   * The element a document stands in where what is round that shows through it: a frame whose page is in the same
   * scheme. One in another has a canvas of its own.
   */
  const showsThrough = (di: number): Nd | undefined => {
    const frame = frameOf.get(di);
    return frame && isDark(frame) === isDark(rootOf(di)) ? frame : undefined;
  };
  /** What is under everything in a document: the browser's own canvas, or in a frame what the frame stands on. */
  const canvasOf = (di: number): Ground & { bg: string } => {
    const frame = showsThrough(di);
    return frame ? effectiveBg(frame) : { bg: isDark(rootOf(di)) ? '18,18,18' : '255,255,255' };
  };
  const grounded = new Map<Nd | number, Ground & { bg: string }>();
  /** The colour behind an element: what the boxes round it are filled with, each laid over the one round it. */
  const effectiveBg = (n: Nd | undefined, di = n?.doc ?? 0): Ground & { bg: string } => {
    const el = ofEl(n);
    const known = grounded.get(el ?? di);
    if (known) return known;
    const [avg, own] = [el && pictured(el), el && filled(el)];
    const under = avg || own?.a === 1 ? undefined : el ? effectiveBg(el.parent, di) : canvasOf(di);
    const over = avg ?? own;
    const ground = over ? { bg: laid(over, under?.bg ?? '0,0,0'), image: !!avg || under?.image } : under!;
    grounded.set(el ?? di, ground);
    return ground;
  };
  /**
   * What a box, a picture or a piece a style draws gives the words over it to stand on, the first on top; a frame
   * `asBox`, what it gives the page in it.
   */
  const layersOf = (n: Nd, asBox = false): Layer[] => {
    const avg = pictured(n);
    if (avg) return [{ colours: [avg], image: true }];
    if (isPicture(n) && !asBox) return [{}];
    if (isTheirs(n.style)) return [];
    const [picture, ground] = [n.style?.['background-image'], n.style?.['background-color']];
    const layers: Layer[] = [];
    if (pictureTint(picture) >= THRESHOLDS.opacity) {
      const colours = gradientOf(picture!)?.map(rgb);
      // Where each of its colours is solid and it fills its box, nothing under it shows.
      const some = !colours?.every((c) => c?.a === 1) || !fillsBox(n.style!['background-size']);
      layers.push(colours?.every((c) => c) ? { colours: colours as Rgba[], some } : {});
    }
    const own = filled(n);
    if (own) layers.push({ colours: [own] });
    // One written in a way that is not read is there all the same.
    else if (ground && !rgb(ground) && strengthOf(ground) >= THRESHOLDS.opacity) layers.push({});
    return layers;
  };
  /** What these, the first on top, come to for words of a colour; the last has nothing under it. */
  const standing = (layers: Layer[], fg: string): Ground => {
    const last = layers.findIndex((l) => !l.some && !(l.colours && l.colours[0]!.a < 1));
    const seen = layers.slice(0, last + 1);
    if (seen.some((l) => !l.colours)) return {};
    const colours = seen.reduceRight<string[]>(
      (under, { colours, some }) =>
        extremes([...(some ? under : []), ...under.flatMap((u) => colours!.map((c) => laid(c, u)))]),
      ['0,0,0'],
    );
    const best = colours.reduce((a, b) => (contrastOf(fg, b) > contrastOf(fg, a) ? b : a));
    // On a gradient that shows them somewhere, which colour is under them is not told.
    if (colours.length > 1 && contrastOf(fg, best) >= THRESHOLDS.ink) return {};
    return { bg: best, image: seen.some((l) => l.image) };
  };
  /** What gives a ground, by the rows of the page it crosses; what crosses many is in every row. And what each gives. */
  const grounds: Map<number | 'all', Nd[]>[] = [];
  const given = new Map<Nd, Layer[]>();
  const groundsAt = (di: number, y: number): Nd[] => {
    const row = (at: number) => Math.floor(at / 256);
    if (!grounds[di]) {
      const rows = (grounds[di] = new Map());
      const put = (k: number | 'all', n: Nd) => (rows.get(k) ?? rows.set(k, []).get(k)!).push(n);
      for (const n of docs[di]) {
        if (n.type !== 1 || !n.box || n.style?.visibility !== 'visible') continue;
        const layers = layersOf(n);
        if (!layers.length) continue;
        given.set(n, layers);
        const [from, to] = [row(n.box.y), row(n.box.y + n.box.h)];
        if (to - from > 64) put('all', n);
        else for (let k = from; k <= to; k++) put(k, n);
      }
    }
    return [...(grounds[di].get('all') ?? []), ...(grounds[di].get(row(y)) ?? [])];
  };
  /** The window's own ground is under everything, wherever it ends. */
  const isWindow = (n: Nd): boolean => n.name === 'HTML' || n.name === 'BODY';
  /** Whether a box is at a place, by each part it is drawn in. */
  const isAt = (n: Nd, x: number, y: number): boolean => {
    const parts = partsOf(n);
    return (parts?.length ? parts : [n.box!]).some((b) => within(b, x, y));
  };
  /** The lines an element's own words are drawn in, the first of them. */
  const ownLines = (el: Nd): Box[] => {
    // What a style draws holds its words itself; the page in a frame is all over it.
    const runs: Box[] = el.pseudo
      ? (el.runs ?? [])
      : el.contentDoc !== undefined && el.box
        ? [el.box]
        : runsIn(el).flatMap(({ node, run }) => (node.parent === el ? [run] : []));
    return runs.slice(0, 5);
  };
  /**
   * What words of a colour hardly show on, by that colour and the row of the page: a ground of nearly the same, or
   * one that shows some of what is under it, but for a tint, which takes no words out of sight that show without it.
   */
  const alike = new Map<string, Nd[]>();
  /**
   * Whether words that show on the boxes round them may lie on something of their own colour that is none of
   * those: a sheet beside them, drawn between the two, or a gradient, which the colour of a box round them says
   * nothing of. Only then is it worked out what is under them.
   */
  const mayLieOver = (el: Nd, fg: string): boolean => {
    const [line] = ownLines(el);
    if (!line) return false;
    const [x, y] = [line.x + line.w / 2, line.y + line.h / 2];
    const key = `${el.doc} ${Math.floor(y / 256)} ${fg}`;
    let near = alike.get(key);
    if (!near) {
      const hides = ({ colours }: Layer) =>
        colours?.some((c) => c.a >= TINT && (c.a < 1 || faint(fg, plain(c))));
      near = groundsAt(el.doc, y).filter((n) => !isWindow(n) && given.get(n)!.some(hides));
      alike.set(key, near);
    }
    const order = orderOf(el.doc);
    // The reader in the page knows no layers, so not what is drawn between two others.
    const over = (n: Nd) =>
      order.holds(n, el) ? given.get(n)!.some((l) => (l.colours?.length ?? 0) > 1) : el.paint !== undefined;
    return near.some((n) => within(n.box!, x, y) && over(n));
  };
  /**
   * What an element's words stand on: what is drawn last under them, which may be no box round them (a
   * button's own ::before, a box beside them, a photo), and what shows through that. Of several places,
   * the one that shows them best. Of words the page blends with what is behind them, their colour there too.
   * `box`: what the element's own box is laid on, in the place of its words.
   */
  const groundUnder = (el: Nd, fg: string, blend?: Blend, box = false): Ground & { fg?: string } => {
    cutOff();
    const order = orderOf(el.doc);
    const inFrame = el.contentDoc !== undefined && !!el.box;
    const last: Layer[] = [];
    let dialog: Nd | undefined;
    for (let e: Nd | undefined = el; e && !dialog; e = ofEl(e.parent))
      if (opts.topLayer?.has(e.backend)) dialog = e;
      else if (isWindow(e)) last.push(...layersOf(e));
    const frame = showsThrough(el.doc);
    // Nobody knows here what a frame read by itself stands on, nor how a dialog's backdrop dims the page under it.
    const { bg, image }: Ground = frame
      ? groundUnder(frame, fg)
      : dialog || (opts.prefix && !el.doc)
        ? {}
        : canvasOf(el.doc);
    last.push(bg ? { colours: [rgb(`rgb(${bg})`)!], image } : {});
    /**
     * How strong a thing is drawn beside the words: what fades the both of them counts for neither. And whether it
     * may be drawn round a place and not at it: cut to a shape, or turned, where its box says less than that.
     */
    const drawnAs = (n: Nd): { much: number; some: boolean } => {
      let [much, some] = [1, false];
      for (let e: Nd | undefined = n; e && !order.holds(e, el); e = e.parent)
        if (e.type === 1) {
          much *= opacityOf(e.style);
          some ||= isShaped(e.style);
        }
      return { much, some };
    };
    const at = (near: Nd[], x: number, y: number): Ground & { fg?: string } => {
      const cut = (n: Nd) => !!n.clipTo && !within(n.clipTo, x, y);
      const away = cut(el);
      const under = near.filter((n) => {
        if (!isAt(n, x, y) || (box && n === el)) return false;
        // A box round it cuts it off there, and not the words; and what a dialog lies over shows through it as dimmed.
        if ((!away && cut(n)) || (dialog && !order.holds(dialog, n))) return false;
        // The reader in the page knows no layers: what is placed behind says so.
        const behind = n.paint === undefined && Number(n.style?.['z-index']) < 0;
        return behind || order.compare(n, el, x, y) <= 0;
      });
      under.sort((a, b) => order.compare(b, a));
      const layers = (of: Nd[]): Layer[] =>
        of.flatMap((n) => {
          const { much, some } = drawnAs(n);
          if (much < THRESHOLDS.opacity) return [];
          // A picture's colour is taken from the window as it is drawn, faded and all.
          return (n === el && inFrame ? layersOf(n, true) : given.get(n)!).map((l) => ({
            ...l,
            colours: l.image ? l.colours : l.colours?.map((c) => ({ ...c, a: c.a * much })),
            some: l.some || some,
          }));
        });
      const along = (n: Nd) => !!blend && order.holds(blend.by, n);
      const beyond = blend ? [...layers(under.filter((n) => !along(n))), ...last] : [];
      // The browser's own canvas is no part of the page: over that alone there is nothing to blend with.
      if (!blend || beyond.length < 2) return standing([...layers(under), ...last], fg);
      // The words and the grounds blended with them are held against what is behind them all. Where the canvas
      // shows through that, they are blended in part: with which colour is not told.
      const solid = beyond.slice(0, -1).some((l) => !l.some && l.colours?.[0]?.a === 1);
      const behind = solid ? standing(beyond, fg) : {};
      if (!behind.bg) return {};
      const blended = (c: Rgba): Rgba => ({ ...rgb(`rgb(${mix(plain(c), behind.bg!, blend.f)})`)!, a: c.a });
      const own = layers(under.filter(along)).map((l) => ({ ...l, colours: l.colours?.map(blended) }));
      const ink = mix(fg, behind.bg, blend.f);
      return {
        ...standing([...own, { colours: [rgb(`rgb(${behind.bg})`)!], image: behind.image }], ink),
        fg: ink,
      };
    };
    const places = (box ? [el.box!] : ownLines(el)).flatMap((line) => {
      const [y, end] = [line.y + line.h / 2, line.x + line.w];
      const near = groundsAt(el.doc, y).filter(
        (n) => !isWindow(n) && n.box!.x < end && line.x < n.box!.x + n.box!.w,
      );
      // Where one of them ends in the line, both ends of it are looked at too.
      const ends = near.some((n) => n.box!.x > line.x || n.box!.x + n.box!.w < end);
      return (ends ? [0.5, 0.1, 0.9] : [0.5]).map((part) => at(near, line.x + line.w * part, y));
    });
    if (!places.length) return { bg: effectiveBg(el).bg };
    const shows = (g: Ground & { fg?: string }) => contrastOf(g.fg ?? fg, g.bg!);
    return places.reduce((a, b) => (!a.bg || (b.bg && shows(b) <= shows(a)) ? a : b));
  };
  /** How the page blends an element's words with what is behind them, and the element all of which it blends so. */
  const blendOf = (n: Nd): Blend | undefined => {
    for (let e: Nd | undefined = n; e; e = ofEl(e.parent)) {
      const m = e.style?.['mix-blend-mode'];
      if (m && m !== 'normal') return BLEND[m] && { f: BLEND[m], by: e };
    }
    return undefined;
  };

  /**
   * The boxes an element is drawn in, where its one box is not the whole of the truth: DevTools gives
   * an inline element that runs over several lines, and a block broken over two columns, the
   * rectangle round all its parts, which holds what stands beside them. A box for each piece of each
   * line; none where the parts cannot be told (columns); undefined where the one box is right.
   */
  const partsMemo = new Map<Nd, Box[] | undefined>();
  const partsOf = (n: Nd): Box[] | undefined => {
    if (!partsMemo.has(n)) partsMemo.set(n, n.box && readParts(n, n.box));
    return partsMemo.get(n);
  };
  const readParts = (n: Nd, own: Box): Box[] | undefined => {
    if (n.told) return n.told.length ? n.told : undefined;
    // An inline box has no client size of its own; an image, a field, an inline block has.
    const [border = 0, , width = 0, height = 0] = n.clientR ?? [];
    // Wider over all its columns than one of them and its borders, by more than any scrollbar.
    if (width || height) return (n.offsetW ?? 0) - width - 2 * border > 60 ? [] : undefined;
    if (n.style?.display !== 'inline') return undefined;
    const lines: Box[] = [...(n.runs ?? [])];
    const others: Box[] = [];
    const gather = (kids: Nd[]) => {
      for (const k of kids)
        if (k.type === 3) lines.push(...(k.runs ?? []));
        // display: contents has no box; what it holds is laid out here.
        else if (!k.box) gather(k.kids);
        // Out of the lines: it is hit as itself.
        else if (k.style?.position !== 'absolute' && k.style?.position !== 'fixed')
          others.push(...(partsOf(k) ?? [k.box]));
    };
    gather(n.kids);
    // Lines that make a box wider than the block they are in stand in two columns.
    let block = n.parent;
    while (block && !block.clientR?.[2]) block = block.parent;
    const apart =
      block?.box && block.offsetW && own.w > (block.clientR![2] * block.box.w) / block.offsetW + 1;
    // In a later column DevTools gives a text the lines of the first: the box is the better answer.
    if (!lines.every((l) => within(own, l.x + l.w / 2, l.y + l.h / 2))) return apart ? [] : undefined;
    const drawn = [...lines, ...others].map((p) => intersect(own, p)!).filter((p) => p.w > 0 && p.h > 0);
    let top = Infinity;
    let end = -Infinity;
    let lowest = -Infinity;
    let middle = Infinity;
    for (const p of drawn) {
      top = Math.min(top, p.y);
      end = Math.max(end, p.y + p.h);
      lowest = Math.max(lowest, p.y);
      middle = Math.min(middle, p.y + p.h / 2);
    }
    // On one line, every piece starts above the middle of every other.
    if (!drawn.length || lowest < middle) return undefined;
    if (apart) return [];
    // Its padding and border above and below, which each line of it has.
    const above = top - own.y;
    const below = own.y + own.h - end;
    return drawn.map((p) => ({ ...p, y: p.y - above, h: p.h + above + below }));
  };

  /** Whether a node stands in a line: a text, or a box of a line that does not float. */
  const inLine = (k: Nd): boolean =>
    k.type === 3 || !k.style || (/^inline/.test(k.style.display) && !/left|right/.test(k.style.float));
  /** Whether the mouse is drawn as a hand over an element. */
  const hand = (n: Nd): boolean => {
    let e: Nd | undefined = n;
    while (e && !e.style) e = ofEl(e.parent);
    return e?.style?.cursor === 'pointer';
  };
  /** Whether an element is pressed as itself wherever it is: a control, a label, what listens for a click or holds something that does. */
  const takesPress = (k: Nd): boolean =>
    isControl(k) ||
    k.name === 'LABEL' ||
    !!k.clickable ||
    HOLDS_PAGE.test(k.name) ||
    (/^(VIDEO|AUDIO)$/.test(k.name) && attr(k, 'controls') !== null) ||
    (k.name === 'IMG' && attr(k, 'usemap') !== null);
  /** Whether anything an element holds is pressed as itself. */
  const holdsTaker = (n: Nd): boolean =>
    (n.takers ??= n.kids.some(
      (k) => k.type !== 3 && !k.pseudo && (takesPress(k) || (hand(k) && !hand(n)) || holdsTaker(k)),
    ));
  /** Whether an element is a control or a label, or in one. */
  const inOne = (n: Nd): boolean => {
    const up = ofEl(n.parent);
    return (n.one ??= isControl(n) || n.name === 'LABEL' || (!!up && inOne(up)));
  };
  /**
   * How much of what an element holds is pressed as the element: what stands in its own lines, its blocks too,
   * or all of a control, of a label and of what is in one, whose parts are pressed as one.
   */
  type Whole = 'lines' | 'blocks' | 'one';
  const fields = new Map<Nd, Nd | undefined>();
  /** The one field a press on a label goes to: the one its `for` names, else the first in it. */
  const fieldOf = (label: Nd): Nd | undefined => {
    if (!fields.has(label)) {
      const isField = (k: Nd) => LABELLED.test(k.name) && !/^hidden$/i.test(attr(k, 'type') ?? '');
      const first = (n: Nd): Nd | undefined => {
        for (const k of n.kids) {
          const found = isField(k) ? k : first(k);
          if (found) return found;
        }
        return undefined;
      };
      const id = attr(label, 'for');
      const named = id === null ? first(label) : byId[label.doc].get(idKey(label, id));
      fields.set(label, named && isField(named) ? named : undefined);
    }
    return fields.get(label);
  };
  /** Whether something an element holds is pressed as itself, not as the element. The field of a label is the label's. */
  const isApart = (k: Nd, el: Nd, whole: Whole): boolean =>
    takesPress(k)
      ? !(el.name === 'LABEL' && fieldOf(el) === k)
      : whole !== 'one' && ((hand(k) && !hand(el)) || (whole === 'lines' && !inLine(k)));
  /** Where the words of an element are drawn, its style's too, and where what it holds apart from them is. */
  const linesOf = (el: Nd, whole: Whole): { words: Run[]; others: Box[] } => {
    const words: Run[] = [];
    const others: Box[] = [];
    const placed = (n: Nd): Box[] => (n.box ? [n.box] : n.kids.flatMap(placed));
    const say = (n: Nd, runs: Run[]) => words.push(...(inked(n) ? runs.filter((r) => r.t.trim()) : []));
    const gather = (n: Nd) => {
      for (const k of n.kids)
        if (k.type === 3) say(k, runsOf(k));
        else if (k.pseudo) {
          if (/before|after/.test(k.pseudoKind ?? '') && saysWords(pseudoDrawn(k))) say(k, k.runs ?? []);
        } else if (k.type === 1 && isApart(k, el, whole)) others.push(...placed(k));
        else if (!cutAway(k)) gather(k);
    };
    gather(el);
    return { words, others };
  };
  /** Whether an element is part of a line and holds a block or a float (a link round a heading). */
  const roundBlock = (n: Nd): boolean =>
    n.style?.display === 'inline' && !n.clientR?.[2] && n.kids.some((k) => !inLine(k) || roundBlock(k));
  /**
   * Where a pointer lands on an element itself: the boxes it is drawn in. One of a line round a block
   * is only its lines: the block is hit as itself, and so is what floats.
   */
  const landing = (n: Nd): Box[] => {
    if (!roundBlock(n)) return partsOf(n) ?? (n.box ? [n.box] : []);
    const boxes = (m: Nd): Box[] =>
      m.kids.flatMap((k) =>
        k.type === 3
          ? (k.runs ?? [])
          : !inLine(k)
            ? []
            : !k.box || k.style?.display === 'inline'
              ? boxes(k)
              : [k.box],
      );
    return boxes(n);
  };

  /**
   * The element whose style says how a document's window scrolls: the root, or the body where the
   * root's says nothing. That one is no box that cuts off; a body beside a root that says is.
   */
  const sayers = docs.map((list) => {
    const html = list.find((n) => n.type === 1 && n.name === 'HTML');
    const says = (n: Nd) => n.style?.['overflow-x'] !== 'visible' || n.style['overflow-y'] !== 'visible';
    return html?.style && !says(html) ? (html.kids.find((k) => k.name === 'BODY' && k.style) ?? html) : html;
  });
  const barsOf = new Map<Nd, { x: boolean; y: boolean }>();
  /** Whether a page scrolls a box one way itself: its style lets no person, and the page draws a scrollbar on it. */
  const drawsBar = (n: Nd, axis: 'x' | 'y'): boolean => {
    let bars = barsOf.get(n);
    if (!bars) {
      const more = (way: 'x' | 'y') => STILL.test(n.style?.[`overflow-${way}`] ?? '') && holdsMore(n, way);
      const [x, y] = [more('x'), more('y')];
      // A scrollbar stands in the box, or beside it in what is round the two, which holds little else.
      const beside = x || y ? [n.parent, ofEl(n.parent)?.parent].flatMap((p) => p?.kids ?? []) : [];
      const around = [n, ...(beside.length <= BESIDE ? beside : [])];
      bars = { x: x && around.some((e) => hasBar(n, e, 'x')), y: y && around.some((e) => hasBar(n, e, 'y')) };
      barsOf.set(n, bars);
    }
    return bars[axis];
  };
  /** Whether a box holds more than it shows one way, and is long enough for a scrollbar to stand on it. */
  const holdsMore = ({ scrollR: s, clientR: c, box }: Nd, axis: 'x' | 'y'): boolean => {
    const k = axis === 'x' ? 2 : 3;
    return !!s && !!c && !!box && c[k] >= 40 && s[k] > c[k] + 1;
  };
  /**
   * Whether something that stands in `e`, or `e` itself, is what a person drags on a scrollbar of a box: thin, at
   * the box's edge, with no words, and as long as the box's share of what it holds. What stands in what the box
   * holds goes along with that, as the line under a tab does, and is none.
   */
  const hasBar = (n: Nd, e: Nd, axis: 'x' | 'y', deep = 0): boolean => {
    if (e.type !== 1) return false;
    const [along, size, across, thick] =
      axis === 'x' ? (['x', 'w', 'y', 'h'] as const) : (['y', 'h', 'x', 'w'] as const);
    const [k, at] = axis === 'x' ? [2, 0] : [3, 1];
    const [box, bar] = [n.box!, e.box];
    const [holds, shows, gone] = [n.scrollR![k], n.clientR![k], n.scrollR![at]];
    if (e !== n && bar && bar[thick] >= 2 && bar[thick] <= SCROLLBAR && bar[size] >= 8) {
      const share = (box[size] * shows) / holds;
      const way = (box[size] - bar[size]) * (gone / (holds - shows));
      // One of a long list is no shorter than a person can take hold of: where it stands tells it then.
      const least =
        bar[size] > share && bar[size] <= 48 && near(bar[along] - box[along], way, box[size] / 20);
      const inside = bar[along] >= box[along] - 4 && bar[along] + bar[size] <= box[along] + box[size] + 4;
      const ends = [bar[across] - box[across], box[across] + box[thick] - bar[across] - bar[thick]];
      const edge = ends.some((d) => d >= -SCROLLBAR && d <= SCROLLBAR);
      if ((least || near(bar[size], share, share / 10)) && inside && edge && !saysAny(e)) return true;
    }
    if (e !== n && bar && bar[size] > box[size] + 1) return false;
    return deep < BAR_DEPTH && e.kids.some((x) => hasBar(n, x, axis, deep + 1));
  };
  const near = (a: number, b: number, off: number): boolean => Math.abs(a - b) <= Math.max(4, off);
  const saysAny = (e: Nd): boolean => e.kids.some((x) => (x.type === 3 ? !!x.value.trim() : saysAny(x)));

  /**
   * How an element's box treats what overflows it: one word, or two (sideways, then up and down) where
   * it scrolls one way and not the other. A box that is part of a line cuts off nothing, whatever its
   * style says (a picture's, a field's, does), and the window's own is asked for with `ofWindow`. One whose
   * style lets no person scroll, and whose page scrolls it by a scrollbar it draws itself, scrolls.
   */
  const overflowOf = (n: Nd, ofWindow = false): string => {
    const st = n.style;
    if (!st || (st.display === 'inline' && !n.clientR?.[2])) return 'visible';
    if (!ofWindow && (n.name === 'HTML' || n === sayers[n.doc])) return 'visible';
    const [x, y] = [
      drawsBar(n, 'x') ? 'auto' : st['overflow-x'],
      drawsBar(n, 'y') ? 'auto' : st['overflow-y'],
    ];
    if (x !== 'visible' && y !== 'visible' && STILL.test(x) !== STILL.test(y)) return `${x} ${y}`;
    if (y !== 'visible') return y;
    if (x !== 'visible') return x;
    return st.contain !== 'none' && /\b(?:paint|strict|content)\b/.test(st.contain) ? 'clip' : 'visible';
  };

  /**
   * What an element placed `absolute` or `fixed` is placed against, where a box between the two cuts
   * off what is in it: that box does not cut this one. `by` is the element, none for the window.
   */
  const placedPast = (n: Nd): { by?: Nd } | undefined => {
    const how = n.style?.position;
    if (how !== 'absolute' && how !== 'fixed') return undefined;
    let past = false;
    for (let p = ofEl(n.parent); p; p = ofEl(p.parent)) {
      if (!p.style) continue;
      if ((how === 'absolute' && p.style.position !== 'static') || holdsPlaced(p))
        return past ? { by: p } : undefined;
      past ||= overflowOf(p) !== 'visible';
    }
    return past ? {} : undefined;
  };
  /**
   * How far a box, or a document's window (`root`), has scrolled from the start of what it holds. One
   * that begins at its other end (a chat with its newest line below, what reads from right to left)
   * counts from 0 down: `more` is how much further it holds than it shows.
   */
  const scrolled = (n: Nd, box: Box, axis: 'x' | 'y', at: number, more: number): number =>
    more > 1 && (at < 0 || (at === 0 && beginsAtEnd(n, box, axis))) ? at + more : at;
  /** Whether what a box holds beyond its edges, not scrolled yet, all stands before it and none after it. */
  const beginsAtEnd = (n: Nd, box: Box, axis: 'x' | 'y'): boolean => {
    const size = axis === 'x' ? 'w' : 'h';
    let before = false;
    /** Looks through what stands in an element, up to the first that stands after the box. */
    const after = (m: Nd): boolean =>
      m.kids.some((k) => {
        if (k.style?.position === 'fixed' || placedPast(k)) return false;
        if (k.box && k.box.w > 0 && k.box.h > 0) {
          if (k.box[axis] + k.box[size] > box[axis] + box[size] + 1) return true;
          before ||= k.box[axis] < box[axis] - 1;
        }
        return overflowOf(k) === 'visible' && after(k);
      });
    return !after(n) && before;
  };
  const holdsPlaced = (n: Nd): boolean => n.style?.display !== 'inline' && holdsFixed(n.style);
  /** How an element stays where it is while what is behind it scrolls: fixed to the window, or stuck in its box. */
  const staysOf = (n: Nd): string | undefined => {
    const how = n.style?.position;
    if (how === 'sticky') return how;
    if (how !== 'fixed') return undefined;
    for (let p = ofEl(n.parent); p; p = ofEl(p.parent)) if (holdsPlaced(p)) return undefined;
    return how;
  };

  /** The size of the window a document shows in, the only place its hit tests look. */
  const windowOf = (di: number): { w: number; h: number } => {
    const b = di ? docs[di][0]?.box : undefined;
    return { w: b?.w ?? opts.viewport.width, h: b?.h ?? opts.viewport.height };
  };

  /** What is drawn over what in a document, worked out when first asked for. */
  const orders: PaintOrder[] = [];
  const orderOf = (di: number): PaintOrder => (orders[di] ??= new PaintOrder(docs[di]));

  /**
   * Overflow clips from ancestors, for the hit tests (top-down). A box cuts off what is placed against it or
   * against something in it, not what is placed against a box round it.
   */
  const clipFor = (n: Nd, around: Clips) => {
    const st = n.style;
    let mine =
      st?.position === 'fixed' ? around.fixed : st?.position === 'absolute' ? around.absolute : around.flow;
    // Cut away by its own clip, or its back turned and not drawn, it is where no pointer lands, and
    // so is all that stands in it.
    const nowhere = gone(n) || (st && clipsAll(st.clip, st['clip-path']));
    if (nowhere) mine = { x: 0, y: 0, w: 0, h: 0 };
    n.clipTo = mine;
    let next = around;
    if (nowhere) next = { flow: mine, absolute: mine, fixed: mine };
    else if (st) {
      const cuts = n.type === 1 && n.box && overflowOf(n) !== 'visible';
      const flow = cuts ? intersect(mine, n.box!) : mine;
      const holds = holdsPlaced(n);
      if (holds || flow !== around.flow || st.position !== 'static')
        next = {
          flow,
          absolute: holds || st.position !== 'static' ? flow : around.absolute,
          fixed: holds ? flow : around.fixed,
        };
    }
    for (const k of n.kids) clipFor(k, next);
  };
  let clipped = false;
  /** Works out what cuts off each element, once, when a hit test first asks. */
  const cutOff = (): void => {
    if (!clipped) for (const list of docs) if (list[0]) clipFor(list[0], {});
    clipped = true;
  };
  // Hit-test grids: made when the markup is written, for its hit tests.
  const hitTests = (): Place => {
    cutOff();
    // Hit-test grids: what stands in the window, per document, bucketed by 64 px cells.
    const CELL = 64;
    const grids = docs.map((list, di) => {
      const g = new Map<string, Target[]>();
      const win = { x: 0, y: 0, ...windowOf(di) };
      const inWindow = (b: Box) => b.x < win.w && b.y < win.h && b.x + b.w > 0 && b.y + b.h > 0;
      const put = (el: Nd, drawn: Nd) => {
        if (!inWindow(drawn.box!)) return;
        const area: Box[] = [];
        const cells = new Set<string>();
        for (const own of landing(drawn)) {
          const b = intersect(win, drawn.clipTo ? intersect(drawn.clipTo, own)! : own)!;
          if (b.w <= 0 || b.h <= 0) continue;
          area.push(b);
          for (let x = Math.floor(b.x / CELL); x <= Math.floor((b.x + b.w) / CELL); x++)
            for (let y = Math.floor(b.y / CELL); y <= Math.floor((b.y + b.h) / CELL); y++)
              cells.add(`${x},${y}`);
        }
        const target = targetOf(el, drawn, area);
        for (const k of cells) {
          const a = g.get(k);
          if (a) a.push(target);
          else g.set(k, [target]);
        }
      };
      for (const n of list) {
        if (n.type !== 1 || !n.box || n.pseudo || n.paint === undefined) continue;
        if (n.style?.visibility === 'visible' && !TABLE_PART.test(n.style.display)) put(n, n);
        // What a style draws before or after an element (a × at its corner, a clear or a dimming sheet
        // over a card) is where a click lands on the element too, over or under the rest as it is drawn.
        for (const k of n.kids) if (k.pseudo && k.box && k.style?.visibility === 'visible') put(n, k);
      }
      return g;
    });
    const near = (doc: number, x: number, y: number): Target[] =>
      grids[doc].get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? [];
    const there = (t: Target, x: number, y: number) => t.area.some((b) => within(b, x, y));
    return {
      top(doc, x, y, pressed) {
        const [right, low] = [x + 1, y + 1];
        const apart = (a: number, b: number) => Math.floor(a / CELL) !== Math.floor(b / CELL);
        // A pixel stands in one cell but where it runs over the edge of it.
        const met =
          pressed && (apart(x, right) || apart(y, low))
            ? new Set([x, right].flatMap((a) => [y, low].flatMap((b) => near(doc, a, b))))
            : near(doc, x, y);
        const lands = (t: Target) =>
          pressed
            ? t.area.some((b) => b.x < right && b.y < low && x < b.x + b.w && y < b.y + b.h)
            : there(t, x, y);
        let best: Target | undefined;
        for (const t of met)
          if (t.takes && lands(t) && (!best || orderOf(doc).compare(t.drawn, best.drawn, x, y) >= 0))
            best = t;
        return best?.el;
      },
      over(el, x, y, { words, loose }) {
        const order = orderOf(el.doc);
        let own: Target | undefined;
        const others: Target[] = [];
        for (const t of near(el.doc, x, y)) {
          // What its own style draws is part of it, and hides its words alone.
          const mine = words ? t.drawn === el : order.holds(el, t.el);
          if (!there(t, x, y)) continue;
          if (!mine) {
            const seen = t.drawn.pseudo ? { ...t, ...ownLook(t, el) } : t;
            if (seen.tint || seen.words.length) others.push(seen);
          } else if (!own || order.compare(t.drawn, own.drawn, x, y) > 0) own = t;
        }
        if (!own && !loose) return undefined;
        const over = others.filter((t) => order.compare(t.drawn, own?.drawn ?? el, x, y) > 0);
        over.sort((a, b) => order.compare(b.drawn, a.drawn, x, y));
        return veilOf(over, x, y);
      },
    };
  };
  const takesPointer = (n: Nd): boolean => n.style?.['pointer-events'] !== 'none';
  const opacityOf = (st: Nd['style']): number =>
    st ? Number(st.opacity) * (st.filter && st.filter !== 'none' ? filterOpacity(st.filter) : 1) : 1;
  const fadeOf = (n: Nd): number =>
    (n.fade ??= (n.type === 1 ? opacityOf(n.style) : 1) * (n.parent ? fadeOf(n.parent) : 1));
  /**
   * How much of what is under it an element's box, or a piece its style draws, hides. What lets the
   * pointer through is looked through too (a rim, a tint for the mouse over it), but for a colour
   * nothing shows through.
   */
  const tintOf = (n: Nd): number => {
    const fade = fadeOf(n);
    const colour = strengthOf(n.style?.['background-color'] ?? 'rgba(0, 0, 0, 0)') * fade;
    if (!takesPointer(n)) return colour >= 1 - THRESHOLDS.opacity ? colour : 0;
    return Math.max(colour, (isPicture(n) ? 1 : pictureTint(n.style?.['background-image'])) * fade);
  };
  const targetOf = (el: Nd, drawn: Nd, area: Box[]): Target => {
    const takes = takesPointer(drawn);
    const tint = tintOf(drawn);
    const words: Run[] = takes && tint < 1 ? [...(drawn.runs ?? [])] : [];
    if (takes && tint < 1) for (const k of drawn.kids) if (k.runs) words.push(...k.runs);
    return { el, drawn, area, takes, tint, words };
  };
  /**
   * What a piece a style draws hides of an element under it. Words an element's style draws are its own
   * words too. And what a control's style draws over the words in it (a colour while the mouse is over
   * it) is how the control looks: it hides them only where next to nothing shows through.
   */
  const ownLook = ({ el, tint, words }: Omit<Target, 'drawn' | 'area' | 'takes'>, of: Nd) => {
    const looks = isControl(el) && (el === of || isAncestor(el, of));
    return {
      tint: looks && tint < 1 - THRESHOLDS.opacity ? 0 : tint,
      words: looks || el === of ? [] : words,
    };
  };
  /**
   * What these, the first on top, hide of what is under them at a point: by their colour, their
   * picture, or the words they have there.
   */
  const veilOf = (over: Target[], x: number, y: number): Veil => {
    let through = 1;
    let most = 0;
    let by: Nd | undefined;
    for (const t of over) {
      const hides = t.words.some((r) => within(r, x, y))
        ? Math.max(t.tint, strengthOf(t.drawn.style?.['-webkit-text-fill-color'] ?? '') * fadeOf(t.drawn))
        : t.tint;
      through *= 1 - hides;
      if (hides > most) [most, by] = [hides, t.el];
    }
    return { much: 1 - through, ...(by ? { by } : {}) };
  };
  let place: Place = { top: () => undefined, over: () => undefined };

  const refs: string[] = [];
  /** The elements a mark names (what covers another), each with its ref once every one has its own. */
  const marked: Nd[] = [];
  const refOf = (mark: string, n: Nd): string => `\u0001${mark} ${marked.push(n) - 1}\u0001`;
  const noName: string[] = [];
  const frames: DomTree['frames'] = [];
  const outOfProcess: DomTree['outOfProcess'] = [];
  const canvases: DomTree['canvases'] = [];
  const addresses: [string, string][] = [];
  const undrawable: DrawnPart[] = [];
  let count = 0;
  let hits = 0;
  let skipped = 0;
  const vw = opts.viewport.width;
  const vh = opts.viewport.height;
  /** Writes what a field holds: a long value's beginning, all of which the read holds. */
  const holds = (ref: string, value: string, parts: string[]) => {
    const marks = valueMarks(value);
    if (marks.length > 1) held.values.set(ref, value);
    for (const [mark, v] of marks) parts.push(` ${mark}="${escA(v)}"`);
  };
  const kept = attributeKept(WHOLE_ATTRIBUTE, ADDRESS_ATTRIBUTE, KEPT_LETTERS, keptBegun);
  /** An attribute's value as the markup writes it, or undefined where it is left out. */
  const written = (el: Nd, k: string, v: string): string | undefined => {
    if (DROPPED_ATTRIBUTE.test(k)) return undefined;
    if (k !== 'value') return kept(k, v);
    return v && secret(el) ? '******' : kept(k, v, BUTTON_INPUT.test(attr(el, 'type') ?? ''));
  };

  // What components show in their slots, each where the page wrote it.
  const givenIn = opts.given ?? new Map<number, Written[]>();
  const givenTo = new Set([...givenIn.values()].flatMap((all) => all.flatMap(([id]) => (id < 0 ? [] : id))));
  const byBackend = new Map(
    docs.flatMap((list) => list.flatMap((n) => (givenTo.has(n.backend) ? [[n.backend, n] as const] : []))),
  );
  /** One that no slot takes is nowhere in the reply. */
  const nowhere = ([backend, name, attrs, inner = []]: Written): Nd => ({
    i: -1,
    doc: -1,
    type: name === '#text' ? 3 : 1,
    name,
    value: '',
    attrs,
    kids: inner.map(nowhere),
    backend,
    pseudo: false,
  });
  /** The reply says of what stands in a root only that it does: one in another kind of root than what holds it is in that one's. */
  const hasRoot = (n: Nd): boolean =>
    n.kids.some((k) => !!k.shadow && k.shadow !== 'user-agent' && k.shadow !== n.shadow);
  /** Whether a slot shows a text by what its component was given: it stands in no shadow root, as the slot does. */
  const isGiven = (text: Nd, slot: Nd): boolean => text.shadow !== slot.shadow;
  /** The components whose slots show a text they were given, a blank too, which nothing else tells of. */
  const blanksTo = new Set(
    docs.flatMap((list) =>
      list.flatMap((n) => {
        if (n.name !== 'SLOT' || !n.kids.some((k) => k.type === 3 && isGiven(k, n))) return [];
        let host = n.parent;
        while (host && host.shadow === n.shadow) host = host.parent;
        return host ? [host] : [];
      }),
    ),
  );
  const givenBy = (n: Nd): Nd[] | undefined =>
    givenIn.get(n.backend)?.map((w) => byBackend.get(w[0]) ?? nowhere(w)) ?? (hasRoot(n) ? [] : undefined);
  const writes: Writes<Nd> = {
    inner: (n) => n.kids.filter((k) => k.type === 1 && !givenTo.has(k.backend)),
    given: (n) => givenBy(n)?.filter((g) => g.type === 1),
    words: (n) =>
      blanksTo.has(n) ||
      (givenBy(n) ?? n.kids).some((k) => k.type === 3 && (n.name !== 'SLOT' || !isGiven(k, n))),
    kind(n) {
      if (n.pseudo || n.shadow === 'user-agent' || attr(n, 'data-pb-overlay') !== null) return 'none';
      if (n.shadow === 'closed' && !opts.closedRoots) return 'none';
      return n.name === 'SLOT' ? 'slot' : n.ref ? 'kept' : 'out';
    },
    ref: (n) => n.ref!,
    said: (n) => [n.name, n.attrs],
  };
  /** The marks of an element in which the page wrote others than those that stand in it here. */
  const wrote = (el: Nd): string => {
    const others = (k: Nd) => k.name === 'SLOT' || SKIP.has(k.name.toUpperCase());
    if (!givenIn.has(el.backend) && !el.kids.some(others) && !hasRoot(el)) return '';
    const whole = new Map(held.attributes!.get(el.ref!));
    const holds = (at: number, name: string, value: string) => void whole.set(leftName(at, name), value);
    const marks = wroteIn(el, writes, ATTR, DROPPED_ATTRIBUTE, LEFT_LETTERS, holds);
    if (whole.size) held.attributes!.set(el.ref!, whole);
    return marks.map(([mark, value]) => ` ${mark}="${escA(value)}"`).join('');
  };

  // One walk for both: reading (`write` false) gathers the lists, writing gives the markup.
  /** The prefix of the refs of each document. */
  const prefixes = new Map<number, string>();
  const serDoc = (di: number, prefix: string, off: { x: number; y: number }, write: boolean): string => {
    const list = docs[di];
    prefixes.set(di, prefix);
    const htmlNode = list.find((n) => n.type === 1 && n.name === 'HTML');
    if (!htmlNode) return '';
    const out: string[] = [];
    const d = reply.documents[di];
    const { w: dvw, h: dvh } = windowOf(di);

    const inWindow = (x: number, y: number) => x >= 0 && y >= 0 && x < dvw && y < dvh;
    /** Looks where an element's own words stand, at five places of them at most, until one is told enough by. */
    const atWords = (el: Nd, look: (x: number, y: number, of: Nd) => boolean): void => {
      // Words in no colour (an icon button's, under the icon) are seen nowhere.
      const runs = runsIn(el).filter(({ node }) => inked(node));
      if (!runs.length) return;
      let long = 0;
      for (const { run } of runs) long += run.w;
      for (const part of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        let k = 0;
        let from = 0;
        while (k < runs.length - 1 && from + runs[k].run.w < long * part) from += runs[k++].run.w;
        const { run } = runs[k];
        const of = holderOf(runs[k]);
        const [x, y] = [run.x + long * part - from, run.y + run.h / 2];
        if (of && inWindow(x, y) && look(x, y, of)) return;
      }
    };
    /** What a pointer lands on at a point, but for PlayBlocks' own overlay, which is no part of the page. */
    const topAt = ([x, y]: [number, number], pressed = false): Nd | undefined => {
      const top = place.top(di, x, y, pressed);
      return top && !overlayed(top) ? top : undefined;
    };
    /** The part of the window an element shows in: what cuts it off, a box that scrolls say, leaves of it. */
    const viewOf = (el: Nd): Box => intersect(el.clipTo, { x: 0, y: 0, w: dvw, h: dvh })!;
    /**
     * Where a person presses an element that has words, where the middle of it is something else it holds (a
     * button in it, a card on the page) or cannot be told, since only a part of it is in the window: on those
     * words, the longest that nothing lies over. They are those right in it; of one that fits in the window and
     * has none (an item whose words stand in a box of their own beside its button), those in its blocks. One of no
     * size is pressed on those whatever its middle is, which may be a gap or an edge between two of them, or on what
     * else it shows.
     */
    const onWords = (el: Nd, box: Box): [number, number] | undefined => {
      if (!el.kids.some((k) => k.type === 1 && !k.pseudo)) return undefined;
      let whole: Whole = inOne(el) ? 'one' : 'lines';
      let { words, others } = linesOf(el, whole);
      const inBlocks = !words.length && whole === 'lines';
      const flat = !el.box || nothing(el.box);
      // A row is pressed on a cell of it (`faces.ts`).
      if (inBlocks && (el.name === 'TR' || box.h > dvh)) return undefined;
      if (!flat && !(inBlocks ? holdsTaker(el) : others.length && words.length)) return undefined;
      const parts = partsOf(el);
      if (parts?.length === 0) return undefined;
      /** Whether a press there lands on the element: on its box, or on what stands in its lines. */
      const itself = (at: [number, number]): boolean => {
        const top = topAt(at, true);
        // One of no size is only its words, over what it stands in.
        if (flat && top && isAncestor(top, el)) return words.some((r) => within(r, ...at));
        let n = top;
        while (n && n !== el) n = isApart(n, el, whole) ? undefined : ofEl(n.parent);
        return !!n;
      };
      const b = parts?.[0] ?? box;
      const middle = middleOf(b);
      const view = viewOf(el);
      const shows = intersect(view, b)!;
      const inSight = shows.w >= b.w && shows.h >= b.h;
      if (inBlocks) {
        whole = 'blocks';
        if (!flat && inSight && itself(middle)) return undefined;
        ({ words, others } = linesOf(el, whole));
        // What is placed away from the rest is no part of where it is.
        if (flat) words = words.filter((r) => within(b, ...middleOf(r)));
        else if (!others.length || !words.length) return undefined;
      }
      if (!words.length) return inSight && !itself(middle) ? spotOn(shows, [], itself) : undefined;
      const at = words
        .toSorted((p, q) => q.w - p.w)
        .slice(0, 5)
        .map(middleOf);
      const here = at.filter((p) => within(view, ...p));
      const free = here.find(itself);
      if (inSight) {
        if (!(flat && whole !== 'lines') && itself(middle)) return undefined;
      } else if ((shows.w <= 0 || shows.h <= 0) && b.w <= dvw && b.h <= dvh) {
        if (!others.some((o) => within(o, ...middle))) return undefined;
      }
      // Nothing says what lies over words that are out of sight; where all of them are covered, the rest of it is left.
      return free ?? (here.length ? spotOn(shows, here, itself) : at[0]);
    };
    /**
     * What an element of no size is pressed on at a place: what of it a pointer lands on there, or, where something
     * else lies over it, what of it stands under that, so the press is refused as any other's is; its words, which
     * nothing in it holds, on the nearest it stands in that is there. None where something lies over those, or where
     * it is scrolled away in a box: it is brought back by itself first.
     */
    const heldAt = (el: Nd, at: [number, number]): Nd | undefined => {
      if (el.clipTo && !within(el.clipTo, ...at)) return undefined;
      const holds = (m: Nd) => !!m.ref && !!m.box && within(m.box, ...at);
      const round = (from: Nd | undefined): Nd | undefined => {
        let e = from;
        while (e && !holds(e)) e = ofEl(e.parent);
        return e;
      };
      const inIt = (m: Nd): Nd | undefined => {
        for (const k of m.kids) {
          const found = holds(k) ? k : inIt(k);
          if (found) return found;
        }
        return undefined;
      };
      const top = topAt(at, true);
      if (top && isAncestor(el, top)) return round(top);
      const about = () => round(ofEl(el.parent));
      if (top) return isAncestor(top, el) ? about() : inIt(el);
      return inIt(el) ?? about();
    };
    const hitTest = (el: Nd, b: Box, ownText: boolean) => {
      const five = (b: Box): [number, number][] => [
        [b.x + b.w / 2, b.y + b.h / 2],
        [b.x + Math.min(3, b.w / 4), b.y + Math.min(3, b.h / 4)],
        [b.x + b.w - Math.min(3, b.w / 4), b.y + Math.min(3, b.h / 4)],
        [b.x + Math.min(3, b.w / 4), b.y + b.h - Math.min(3, b.h / 4)],
        [b.x + b.w - Math.min(3, b.w / 4), b.y + b.h - Math.min(3, b.h / 4)],
      ];
      // An element over several lines: the middle of its first pieces, then round the first of them.
      const parts = partsOf(el);
      const inside = (
        parts?.length
          ? [...parts.slice(0, 5).flatMap((p) => five(p).slice(0, 1)), ...five(parts[0]).slice(1)].slice(0, 5)
          : five(b)
      ).filter(([x, y]) => inWindow(x, y));
      // What stands beside a box that cuts it off lies over none of it: of a long one, the part that shows is asked.
      const cut = el.clipTo;
      const shows =
        cut && (parts?.length ? parts : [b]).map((p) => intersect(cut, p)!).find((p) => !nothing(p));
      const seen = shows ? inside.filter((at) => within(cut!, ...at)) : inside;
      const pts = seen.length || !shows ? seen : five(shows).filter((at) => inWindow(...at));
      // Where its parts cannot be told, what is found behind it is taken as itself.
      const loose = parts?.length === 0 || roundBlock(el) || !el.box || nothing(el.box);
      let count = 0;
      let taker: Nd | undefined;
      for (const [x, y] of pts) {
        const top = topAt([x, y]);
        if (!top) continue;
        if (top === el || isAncestor(el, top) || (loose && isAncestor(top, el))) count++;
        else taker ??= top;
      }
      // A person sees it where its words are; one with no words of its own, where its box is. Where
      // nothing hides it at one place, no other place shows more of it.
      let veil: Veil | undefined;
      const look = (v: Veil | undefined): boolean => {
        if (v && (!veil || v.much < veil.much)) veil = v;
        return veil?.much === 0;
      };
      if (ownText) atWords(el, (x, y, of) => look(place.over(of, x, y, { words: true })));
      if (!veil) pts.some(([x, y]) => look(place.over(el, x, y, { loose })));
      // Where its middle is covered and it takes the pointer beside that, a person presses there.
      const mine = (at: [number, number]): boolean => {
        const top = topAt(at);
        return !!top && (top === el || isAncestor(el, top));
      };
      const middle = pts[0];
      const spot =
        count &&
        !loose &&
        middle &&
        within(intersect({ x: 0, y: 0, w: dvw, h: dvh }, b)!, ...middle) &&
        !mine(middle)
          ? spotOn(intersect({ x: 0, y: 0, w: dvw, h: dvh }, parts?.[0] ?? b)!, pts, mine)
          : undefined;
      return { tested: pts.length, count, taker, veil, spot };
    };
    const overlayed = (m: Nd) => {
      for (let p: Nd | undefined = m; p; p = p.parent)
        if (p.type === 1 && attr(p, 'data-pb-overlay') !== null) return true;
      return false;
    };

    const ser = (el: Nd, hiddenAncestor: boolean, unpaintedAncestor: boolean) => {
      if (SKIP.has(el.name.toUpperCase()) || el.pseudo) return;
      if (attr(el, 'data-pb-overlay') !== null) return;
      if (el.shadow === 'user-agent') return;
      if (el.shadow === 'closed' && !opts.closedRoots) return;
      // A slot is replaced by what it shows.
      if (el.name === 'SLOT') {
        for (const k of el.kids) serNode(k, hiddenAncestor, unpaintedAncestor);
        return;
      }
      // The ref is made from the live element, so it stays the same in every capture while it lives.
      const ref = refFor(prefix, el.backend);
      const tag = el.name.toLowerCase();
      const st = el.style;
      // No layout object: DOMSnapshot has no styles for it either. Told apart by where it sits:
      // inside a closed <details> or under content-visibility: hidden it is laid out but not
      // painted; with laid-out children it is display: contents; an <option> is drawn by the
      // browser's own list; anything else is display: none.
      const kind = st ? 'styled' : noLayoutKind(el, hiddenAncestor, unpaintedAncestor);
      const displayNone = st ? st.display === 'none' : kind === 'none';
      // content-visibility: hidden skips painting what is inside.
      const unpaintedHere = unpaintedAncestor;
      const leftOut = leavesOut(el);
      const hidden = hiddenAncestor || displayNone || unpaintedHere || kind === 'unpainted';
      const b = placeOf(el);
      const clipsOverflow = !!st && (st['overflow-x'] !== 'visible' || st['overflow-y'] !== 'visible');
      const boxed =
        !hidden && !!b && (b.w > 0 || b.h > 0 || (clipsOverflow && el.kids.some((k) => k.type === 1)));
      if (!write) {
        count++;
        el.ref = ref;
        refs.push(ref);
        for (const [k, v0] of el.attrs)
          if (ADDRESS_ATTRIBUTE.test(k)) {
            const v = written(el, k, v0);
            if (v) addresses.push([k, v]);
          }
        if (noName.length < 50 && unnamedControl(el)) noName.push(ref);
        if (boxed && b && UNDRAWABLE.test(tag))
          undrawable.push({ ref, x: b.x + off.x, y: b.y + off.y, w: b.w, h: b.h });
      }
      if (write) {
        const drawn = drawnText(el);
        if (drawn !== undefined) held.drawn.set(ref, drawn);
        const parts: string[] = [`<${tag} data-pb-id="${ref}"`];
        if (el.shadow === 'closed') parts.push(' data-pb-closed="1"');
        // Ids resolve inside their own shadow root, as in the page.
        const host = hostOf(el);
        if (host && el.attrs.some(([k]) => ID_SCOPED.test(k)))
          parts.push(` ${SCOPE_ATTR}="${refFor(prefix, host.backend)}"`);
        // Drawn pseudo content, on the owner: words, glyphs, required marks, units, counts.
        const styled = pseudoOf(el);
        for (const [k, v] of Object.entries(styled)) parts.push(` data-pb-${k}="${escA(v)}"`);
        const styleSays = saysWords(`${styled.before ?? ''}${styled.after ?? ''}`);
        /** The attributes the markup cuts, as the page has them. */
        const cut: [string, string][] = [];
        for (const [k, v0] of el.attrs) {
          // An option says whether it is chosen now, not whether the markup chose it.
          if (tag === 'option' && k.toLowerCase() === 'selected') continue;
          const v = written(el, k, v0);
          if (v === undefined) continue;
          parts.push(` ${k}="${escA(v)}"`);
          if (v !== v0 && v !== '******') cut.push([k, v0]);
        }
        if (cut.length) {
          parts.push(` ${ATTR.short}="${escA(cut.map(([k]) => k).join(' '))}"`);
          held.attributes!.set(ref, new Map(cut));
        }
        const own = attributeWords(el);
        if (own ? own !== attr(el, 'value') && own !== attr(el, 'placeholder') : unprompted(el))
          parts.push(` data-pb-words="${escA(own)}"`);
        if (tag === 'option' && el.selected) parts.push(' selected=""');
        if (el.clickable && !CLICKED.test(tag)) parts.push(' data-pb-click="1"');
        if (displayNone && !hiddenAncestor) parts.push(' data-pb-display="none"');
        const parentSt = ofEl(el.parent)?.style;
        const vis = st?.visibility;
        // What its style draws in the place of its words is seen, and so is the element, without them.
        const inPlace = drawnInPlace(el);
        if ((vis === 'hidden' || vis === 'collapse') && !inPlace) parts.push(' data-pb-hidden="1"');
        else if (st && (parentSt?.visibility === 'hidden' || parentSt?.visibility === 'collapse'))
          parts.push(' data-pb-hidden="0"');
        if (st) {
          const opacity = opacityOf(st);
          if (opacity < 1) parts.push(` data-pb-opacity="${Math.round(opacity * 1000) / 1000}"`);
          if (cutAway(el)) parts.push(' data-pb-clipped="1"');
          if (gone(el)) parts.push(' data-pb-away="1"');
        }
        if (opts.topLayer?.has(el.backend)) {
          if (tag === 'dialog' && attr(el, 'popover') === null) parts.push(' data-pb-modal="1"');
          parts.push(' data-pb-top="1"');
        }
        if (isControl(el) && !hiddenAncestor) {
          const seen = shownWords(el);
          parts.push(` data-pb-shown="${escA(seen)}"`);
        }
        // Of one with no size too: what it holds is placed with it.
        const past = !hidden && b ? placedPast(el) : undefined;
        if (past) parts.push(` data-pb-against="${past.by ? refFor(prefix, past.by.backend) : ''}"`);
        if (boxed && b) {
          parts.push(` data-pb-box="${r1(b.x + off.x)},${r1(b.y + off.y)},${r1(b.w)},${r1(b.h)}"`);
          const ov = overflowOf(el);
          if (ov !== 'visible') {
            parts.push(` data-pb-ov="${ov}"`);
            if (drawsBar(el, 'x') || drawsBar(el, 'y')) parts.push(' data-pb-bar="1"');
            const s = el.scrollR ?? [0, 0, b.w, b.h];
            const c = el.clientR ?? [0, 0, b.w, b.h];
            const [x, y] = [scrolled(el, b, 'x', s[0], s[2] - c[2]), scrolled(el, b, 'y', s[1], s[3] - c[3])];
            const drawn = drawnAt(el, b);
            const told = [x, y, s[2], s[3], c[2], c[3]].map((px) => r1(px * drawn));
            parts.push(` data-pb-scroll="${told.join(',')}"`);
          }
          const stays = staysOf(el);
          if (stays) parts.push(` data-pb-stays="${stays}"`);
          // An accent bar down its left side (a status message's colour): kept beside its colours.
          if (st && Number.parseFloat(st['border-left-width']) >= 2) {
            const bc = rgb(st['border-left-color']);
            if (bc) parts.push(` data-pb-border="${bc.r},${bc.g},${bc.b}"`);
          }
          const ownText = el.kids.some((k) => k.type === 3 && k.value.trim());
          const px = drawnSize(el);
          // Words too small to read in an element that shows something beside them are put out of sight alone.
          const tiny = px !== undefined && px < THRESHOLDS.text && showsBeside(el);
          // What the browser leaves out is drawn nowhere, nor what it says where it cannot show a thing.
          if (ownText && (leftOut || saidInstead(el) || inPlace || tiny || wordsMoved(el)))
            parts.push(' data-pb-moved="1"');
          if (ownText && !inked(el))
            parts.push(` data-pb-inkless="${st && showsBeside(el) ? 'words' : 'all'}"`);
          else if (ownText && st) {
            const ink = inkOn(el);
            if (ink && lostInGround(el)) parts.push(' data-pb-inkless="words"');
            else if (ink) {
              parts.push(` data-pb-fg="${ink.fg}"`);
              if (ink.bg) parts.push(` data-pb-bg="${ink.bg}"${ink.image ? ' data-pb-bgimg="1"' : ''}`);
            }
            if (px !== undefined && px < 8 && !tiny)
              parts.push(` data-pb-font="${Math.round(px * 10) / 10}"`);
          }
          const inView = b.x + b.w > 0 && b.y + b.h > 0 && b.x < dvw && b.y < dvh;
          const interesting = ownText || styleSays || INTERESTING.test(tag) || attr(el, 'role') !== null;
          let spot = b.w >= 1 && b.h >= 1 ? onWords(el, b) : undefined;
          if (inView && interesting && hits >= opts.maxHits && b.w >= 1 && b.h >= 1) {
            skipped++;
            parts.push(' data-pb-cut="hit"');
          } else if (inView && interesting && b.w >= 1 && b.h >= 1) {
            hits++;
            const h = hitTest(el, b, ownText);
            if (h.tested) {
              parts.push(` data-pb-hit="${h.count}"`);
              const much = Math.round((h.veil?.much ?? 0) * 100) / 100;
              const cover = much ? h.veil!.by : undefined;
              if (much || (h.veil && !h.count)) parts.push(` data-pb-veil="${much}"`);
              if (cover) parts.push(refOf('cover', cover));
              if (h.veil && !h.count && h.taker && h.taker !== cover) parts.push(refOf('taker', h.taker));
              spot ??= h.spot;
            }
          }
          let on: Nd | undefined = el;
          if (b !== el.box) {
            on = heldAt(el, (spot ??= middleOf(b)));
            parts.push(` data-pb-flat="${on?.ref ?? ''}"`);
          }
          if (spot && on) {
            const [left = 0, top = 0] = on.clientR ?? [];
            parts.push(` data-pb-spot="${r1(spot[0] - on.box!.x - left)},${r1(spot[1] - on.box!.y - top)}"`);
          }
        }
        if (tag === 'input' || tag === 'textarea' || tag === 'select') {
          const type = (attr(el, 'type') ?? '').toLowerCase();
          if (tag === 'input' && (type === 'checkbox' || type === 'radio'))
            parts.push(` data-pb-checked="${opts.fields?.partly.has(el.backend) ? 'mixed' : !!el.checked}"`);
          else if (tag === 'select') {
            const opts2 = el.kids
              .flatMap((k) => (k.name === 'OPTGROUP' ? k.kids : [k]))
              .filter((k) => k.name === 'OPTION');
            // Every option chosen, as the page reads them: their words, joined.
            const chosen = opts2.filter((o) => o.selected);
            if (!chosen.length && attr(el, 'multiple') === null && opts2[0]) chosen.push(opts2[0]);
            const picked = chosen.map((o) => textOf(o).replace(/\s+/g, ' ').trim()).join(', ');
            holds(ref, picked, parts);
          } else {
            const v =
              el.inputValue ??
              el.textValue ??
              (tag === 'textarea' ? writtenText(el) : (attr(el, 'value') ?? ''));
            if (dotsIn(el)) parts.push(' data-pb-dots="1"');
            // The step's read holds the value in full; the kept frame masks a secret and cuts a long one.
            const hides = secret(el);
            if (hides) parts.push(' data-pb-secret="1"');
            if (hides && v) {
              parts.push(' data-pb-value="******"');
              held.values.set(ref, v);
            } else holds(ref, v, parts);
          }
        }
        if (opts.focused?.id === el.backend)
          parts.push(` data-pb-focused="1"${opts.focused.ring ? ' data-pb-ring="1"' : ''}`);
        if (opts.fields?.invalid.has(el.backend)) parts.push(' data-pb-user-invalid="1"');
        if (opts.fields?.waiting?.has(el.backend)) parts.push(' data-pb-waiting="1"');
        if (opts.fields?.formed?.has(el.backend)) parts.push(' data-pb-field="1"');
        if (HOLDS_PAGE.test(tag)) parts.push(` data-pb-frame="${ref}"`);
        if (tag === 'html') {
          const pw = d.contentWidth !== undefined ? d.contentWidth / scale : dvw;
          const ph = d.contentHeight !== undefined ? d.contentHeight / scale : dvh;
          // What shows of the viewport: the root's client size leaves the scrollbars out.
          const [w, h] = [Math.min(el.clientR?.[2] || dvw, dvw), Math.min(el.clientR?.[3] || dvh, dvh)];
          const shows = { x: 0, y: 0, w, h };
          const x = scrolled(el, shows, 'x', (d.scrollOffsetX ?? 0) / scale, pw - w);
          const y = scrolled(el, shows, 'y', (d.scrollOffsetY ?? 0) / scale, ph - h);
          parts.push(` data-pb-page-scroll="${[r1(x), r1(y), ...[pw, ph, w, h].map(Math.round)].join(',')}"`);
          // Which ways the window does not scroll for a person.
          const says = overflowOf(sayers[di] ?? el, true).split(' ');
          if (says.some((o) => STILL.test(o)))
            parts.push(` data-pb-ov="${says.map((o) => (STILL.test(o) ? 'hidden' : 'auto')).join(' ')}"`);
        }
        parts.push(wrote(el), '>');
        out.push(parts.join(''));
      }
      // A same-process frame's document, laid in place, in front of what an object says instead of it;
      // an out-of-process one is left to the driver.
      if (HOLDS_PAGE.test(tag) && !hidden && b) {
        const [cx, cy, cw, ch] = el.clientR ?? [0, 0, b.w, b.h];
        const own = opts.framed?.get(el.backend) ?? { x: cx, y: cy, w: cw, h: ch };
        const at = { x: b.x + off.x + own.x, y: b.y + off.y + own.y };
        if (el.contentDoc !== undefined && docs[el.contentDoc]) {
          const fp = framePrefix(prefix0, el.backend);
          if (!write) frames.push({ prefix: fp, ref, offset: { x: at.x, y: at.y }, scale: 1 });
          const inner = serDoc(el.contentDoc, fp, at, write);
          if (write) out.push(frameMarkup(inner));
        } else if (!write)
          outOfProcess.push({
            ref,
            box: { x: b.x + off.x, y: b.y + off.y, w: b.w, h: b.h },
            inner: { ...at, w: own.w, h: own.h },
          });
      }
      for (const k of el.kids) serNode(k, hidden, unpaintedHere || leftOut);
      // Text drawn on a canvas (steps/canvastext.ts): filled in by the driver, which asks the page.
      if (tag === 'canvas' && !hidden && b) {
        if (!write) canvases.push({ ref, box: { x: b.x + off.x, y: b.y + off.y, w: b.w, h: b.h } });
        else out.push(apartMark(ref));
      }
      if (write && !VOID.test(tag)) out.push(`</${tag}>`);
    };
    const serNode = (c: Nd, hidden: boolean, unpainted: boolean) => {
      if (c.type === 3) {
        if (c.shadow === 'user-agent' || (c.shadow === 'closed' && !opts.closedRoots)) return;
        if (write) out.push(esc(words(c)));
      } else if (c.type === 1) ser(c, hidden, unpainted);
      else if (c.type === 9 || c.type === 11) for (const k of c.kids) serNode(k, hidden, unpainted);
    };
    ser(htmlNode, false, false);
    return out.join('');
  };

  const origin = opts.offset ?? { x: 0, y: 0 };
  serDoc(0, prefix0, origin, false);
  held.less = (refs, shown) => {
    const away = new Set<Nd>();
    const round = new Set<Nd>();
    for (const n of docs.flat()) if (n.ref && refs.has(n.ref)) away.add(n);
    for (const n of away)
      if (n.kids.some((k) => !!k.runs?.length))
        for (let p = ofEl(n.parent); p && !round.has(p); p = ofEl(p.parent)) round.add(p);
    // One that shows without its own words says the rest of what stands in it.
    for (const n of away) if (shown.has(n.ref!)) round.add(n);
    const texts = [...round].flatMap((n): [string, string][] =>
      n.ref && (!away.has(n) || shown.has(n.ref)) && held.drawn.has(n.ref)
        ? [[n.ref, drawnText(n, away)!]]
        : [],
    );
    runsMemo.clear();
    return texts;
  };
  let markup: { html: string; skippedHits: number; held: HeldRead } | undefined;
  /** The markup with these hit tests, each element's cover still to be named. */
  const serWith = (at: Place): string => {
    cutOff();
    place = at;
    hits = 0;
    skipped = 0;
    marked.length = 0;
    return serDoc(0, prefix0, origin, true);
  };
  const point = (x: number, y: number) => `${x},${y}`;
  let asked: Map<string, [number, number]> | undefined;
  const points = (): [number, number][] => {
    if (!asked) {
      const at = new Map<string, [number, number]>();
      const ask = (x: number, y: number) => void at.set(point(x, y), [x, y]);
      serWith({
        top(_doc, x, y) {
          ask(x, y);
          return undefined;
        },
        over(_el, x, y) {
          ask(x, y);
          return undefined;
        },
      });
      asked = at;
    }
    return [...asked.values()];
  };
  /**
   * The hit tests where the page said what stands at each point, one over the other. It names
   * elements alone: a sheet a style draws is its element's, and what lets the pointer through is not
   * in it, so what lies over that is told by the order of the page.
   */
  const answered = (met: Met[]): Place => {
    const byRef = new Map(docs[0].flatMap((n) => (n.ref ? [[n.ref, n] as const] : [])));
    const at = new Map(
      [...(asked?.keys() ?? [])].map((k, i) => [k, (met[i] ?? []).flatMap((ref) => byRef.get(ref) ?? [])]),
    );
    const there = (x: number, y: number) => at.get(point(x, y)) ?? [];
    return {
      top: (_doc, x, y) => there(x, y)[0],
      over(el, x, y, { words, loose }) {
        const all = there(x, y);
        const own = all.findIndex((n) => n === el || (!words && isAncestor(el, n)));
        if (own < 0 && takesPointer(el) && !loose) return undefined;
        const over = own < 0 ? all.filter((n) => n.i > el.i && !isAncestor(el, n)) : all.slice(0, own);
        return veilOf(
          over.map((n) => {
            const sheets = n.kids.filter((k) => k.pseudo && k.box && within(k.box, x, y));
            // An element round it is over it with its sheet, not with its own box.
            const box = !(sheets.length && isAncestor(n, el)) && landing(n).some((b) => within(b, x, y));
            const tints = sheets.map((k) => ownLook({ el: n, tint: tintOf(k), words: [] }, el).tint);
            return { ...targetOf(n, n, []), tint: Math.max(box ? tintOf(n) : 0, ...tints) };
          }),
          x,
          y,
        );
      },
    };
  };
  const writeMarkup = (met?: Met[]) => {
    const html0 = serWith(met ? answered(met) : hitTests());
    // Name what covers each covered element, now that every element has a ref.
    let html = html0.replace(/\u0001(\w+) (\d+)\u0001/g, (_m, mark: string, k: string) => {
      let c: Nd | undefined = marked[Number(k)];
      while (c && !c.ref) c = c.parent;
      return c?.ref ? ` data-pb-${mark}="${c.ref}"` : '';
    });
    if (opts.hoverRules?.length) {
      // One that shows its back now has the mouse over it: its front comes back when the mouse leaves.
      const turned = new Set(
        docs.flatMap((list, di) => list.filter((n) => backs[di].back.has(n)).map((n) => n.ref)),
      );
      const owners = new Set(opts.hoverRules.map((r) => r.owner));
      const docOf = new Map(
        docs.flatMap((list, di) =>
          list.filter((n) => owners.has(n.backend)).map((n) => [n.backend, prefixes.get(di)] as const),
        ),
      );
      html = markHoverBy(html, opts.hoverRules, (r, ref, host) => {
        const at = docIn(ref);
        // A sheet that a script made has no element, and may be any document's.
        const its = r.owner === undefined ? at : docOf.get(r.owner);
        return at === its && docIn(host) === at && (!r.turns || !turned.has(ref));
      });
    }
    runsMemo.clear();
    partsMemo.clear();
    return { html, skippedHits: skipped, held };
  };
  const d0 = reply.documents[0];
  return {
    points,
    write: (met) => (markup ??= writeMarkup(met)),
    count,
    noName,
    refs,
    frames,
    outOfProcess,
    canvases,
    addresses,
    undrawable,
    shadow: {
      open: docs.some((nodes) => nodes.some((n) => n.shadow === 'open')),
      closed: closedIn(reply),
    },
    url: str(d0?.documentURL),
    title: str(d0?.title),
    scroll: { x: (d0?.scrollOffsetX ?? 0) / scale, y: (d0?.scrollOffsetY ?? 0) / scale },
    viewport: { width: vw, height: vh },
  };
}

/** A reply read only for where things are: the tree, its texts and typed values, the boxes, the texts' shadows and what is zoomed. */
export async function captureBoxes(cdp: CDPSession): Promise<DsReply> {
  return asPages(
    (await cdp.send('DOMSnapshot.captureSnapshot', {
      computedStyles: ['text-shadow', 'zoom'],
    })) as unknown as DsReply,
  );
}

/** What is looked for in a page's texts. */
export interface Sought {
  /** Whether a text holds it. */
  holds(text: string): boolean;
  /** Where in a page's texts, read in a row, it stands: a tag may cut it in two (`Sek<b>ret</b>`). */
  across?(texts: string): [from: number, to: number][];
  /** Which of a page's fields hold it together, a part each, by what they hold in a row. */
  together?(fields: string[]): Iterable<number>;
}

/** Where a text that shows it stands, with the shadows its style casts and how far it is zoomed in its document. */
interface Hit {
  /** The node, by DevTools' number for it. */
  backend: number;
  doc: number;
  box: Box;
  shadow: string;
  zoom: number;
}

/** A frame element, by DevTools' backend node id: the document it stands in, and how far it is zoomed there. */
export interface FrameElement {
  backend: number;
  doc: number;
  zoom: number;
}

/** The attributes a browser draws as text: in an empty field, in place of a picture, and an option's or a group's in a list. */
const DRAWN_ATTRIBUTES: Record<string, RegExp> = {
  placeholder: /./,
  alt: /./,
  label: /^(OPTION|OPTGROUP)$/,
};

/** What a text stands in that no style draws. */
const NEVER_DRAWN = /^(?:SCRIPT|STYLE|TEMPLATE|NOSCRIPT|TITLE)$/i;

/**
 * Where the reply's page draws a text or holds a typed value that shows what is sought: a text node
 * (the text as written, and as drawn, and texts in a row that show it together), a text box, a text
 * area, an empty field's placeholder, a picture's words, an option of a list, by its text or its label. Every
 * document of the reply is searched, shadow roots and same-process frames included. A hit is a box
 * in its own document's window, in the reply's pixels (the screen's). `frames` names, for each
 * further document, the frame element that holds it; `hosts` are the frame elements whose document
 * is not in the reply (another process), `closed` a node in each closed shadow root (`closedIn`), and
 * `away` the texts that show it and are not drawn now.
 */
export function textShowing(
  reply: DsReply,
  sought: Sought,
): {
  hits: Hit[];
  frames: Map<number, FrameElement>;
  hosts: FrameElement[];
  closed: number[];
  away: FrameElement[];
} {
  const S = reply.strings;
  const str = (i: number | undefined) => (i === undefined || i < 0 ? '' : (S[i] ?? ''));
  const hits: Hit[] = [];
  const frames = new Map<number, FrameElement>();
  const hosts: FrameElement[] = [];
  const away: FrameElement[] = [];
  reply.documents.forEach((d, doc) => {
    const N = d.nodes;
    const L = d.layout;
    const layoutOf = new Map<number, number>();
    L.nodeIndex.forEach((ni, li) => {
      if (!layoutOf.has(ni)) layoutOf.set(ni, li);
    });
    /** How far an element is zoomed: by its own style and by all it stands in. */
    const zoomOf = (ni: number): number => {
      let zoom = 1;
      for (let p = ni; p >= 0; p = N.parentIndex[p]) {
        const li = N.nodeType[p] === 1 ? layoutOf.get(p) : undefined;
        zoom *= (li !== undefined && Number(str(L.styles?.[li]?.[1]))) || 1;
      }
      return zoom;
    };
    const sx = d.scrollOffsetX ?? 0;
    const sy = d.scrollOffsetY ?? 0;
    const seen = new Set<number>();
    const add = (ni: number) => {
      const li = layoutOf.get(ni);
      if (li === undefined || seen.has(li)) return li !== undefined;
      seen.add(li);
      const b = L.bounds[li];
      if (b[2] > 0 && b[3] > 0)
        hits.push({
          backend: N.backendNodeId[ni],
          doc,
          box: { x: b[0] - sx, y: b[1] - sy, w: b[2], h: b[3] },
          shadow: str(L.styles?.[li]?.[0]),
          zoom: zoomOf(ni),
        });
      return true;
    };
    /** A list draws its chosen option's words itself: the option has no box, the list has. */
    const addDrawn = (ni: number) => {
      if (add(ni)) return;
      let p = ni;
      while (
        p >= 0 &&
        str(N.nodeName[p]) !== 'SELECT' &&
        /^(#text|OPTION|OPTGROUP)$/.test(str(N.nodeName[p]))
      )
        p = N.parentIndex[p];
      if (p >= 0 && str(N.nodeName[p]) === 'SELECT') add(p);
      else if (p >= 0 && !NEVER_DRAWN.test(str(N.nodeName[p])))
        away.push({ backend: N.backendNodeId[ni], doc, zoom: zoomOf(p) });
    };
    const framed = new Set<number>();
    N.contentDocumentIndex?.index.forEach((ni, k) => {
      framed.add(ni);
      frames.set(N.contentDocumentIndex!.value[k], { backend: N.backendNodeId[ni], doc, zoom: zoomOf(ni) });
    });
    N.nodeName.forEach((nm, ni) => {
      const name = str(nm);
      if ((name === 'IFRAME' || name === 'FRAME') && !framed.has(ni) && layoutOf.has(ni))
        hosts.push({ backend: N.backendNodeId[ni], doc, zoom: zoomOf(ni) });
    });
    // The document's texts in a row, and where each starts in it.
    let row = '';
    const texts: { ni: number; at: number }[] = [];
    N.nodeType.forEach((t, ni) => {
      if (t !== 3) return;
      const text = str(N.nodeValue[ni]);
      texts.push({ ni, at: row.length });
      row += text;
      if (sought.holds(text)) addDrawn(ni);
    });
    for (const [from, to] of sought.across?.(row) ?? []) {
      let k = texts.findLastIndex((t) => t.at <= from);
      for (; k >= 0 && k < texts.length && texts[k].at < to; k++) add(texts[k].ni);
    }
    L.text?.forEach((t, li) => {
      if (t >= 0 && sought.holds(str(t))) add(L.nodeIndex[li]);
    });
    const fields = [N.inputValue, N.textValue]
      .flatMap((rare) => rare?.index.map((ni, k) => ({ ni, text: str(rare.value[k]) })) ?? [])
      .sort((a, b) => a.ni - b.ni);
    for (const { ni, text } of fields) if (sought.holds(text)) add(ni);
    for (const i of sought.together?.(fields.map((f) => f.text)) ?? []) add(fields[i].ni);
    N.attributes?.forEach((pairs, ni) => {
      for (let k = 0; k + 1 < pairs.length; k += 2)
        if (
          DRAWN_ATTRIBUTES[str(pairs[k]).toLowerCase()]?.test(str(N.nodeName[ni])) &&
          sought.holds(str(pairs[k + 1]))
        )
          addDrawn(ni);
    });
  });
  return { hits, frames, hosts, closed: closedIn(reply), away };
}

/**
 * What the reply leaves out and is read beside it: the elements with a background image and text
 * inside (their image's colour is the text's background), each with its box in the viewport.
 */
export function imagesBehindText(reply: DsReply): { backend: number; box: Box; css: string }[] {
  const images: { backend: number; box: Box; css: string }[] = [];
  const d = reply.documents[0];
  if (!d) return images;
  const S = reply.strings;
  const N = d.nodes;
  const bgAt = STYLES.indexOf('background-image');
  const hasText = new Set<number>();
  N.nodeType.forEach((t, i) => {
    if (t === 3 && (S[N.nodeValue[i]] ?? '').trim())
      for (let p = N.parentIndex[i]; p >= 0; p = N.parentIndex[p]) hasText.add(p);
  });
  d.layout.nodeIndex.forEach((ni, li) => {
    if (images.length >= 40) return;
    const bi = S[d.layout.styles[li]?.[bgAt] ?? -1] ?? '';
    if (!/url\(/.test(bi) || !hasText.has(ni)) return;
    const b = d.layout.bounds[li];
    images.push({
      backend: N.backendNodeId[ni],
      css: bi,
      box: { x: b[0] - (d.scrollOffsetX ?? 0), y: b[1] - (d.scrollOffsetY ?? 0), w: b[2], h: b[3] },
    });
  });
  return images;
}

/**
 * The average colour of a picture, or of one box of it, "r,g,b": what DevTools paints behind a
 * text, from the window's own picture. See-through pixels are left out; undefined when none is left.
 * A large area is sampled on a grid of 64 by 64.
 */
export function averageColour(img: Image, box?: Box): string | undefined {
  const x0 = Math.max(0, Math.floor(box?.x ?? 0));
  const y0 = Math.max(0, Math.floor(box?.y ?? 0));
  const x1 = Math.min(img.width, Math.ceil(box ? box.x + box.w : img.width));
  const y1 = Math.min(img.height, Math.ceil(box ? box.y + box.h : img.height));
  const dx = Math.max(1, Math.ceil((x1 - x0) / 64));
  const dy = Math.max(1, Math.ceil((y1 - y0) / 64));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = y0; y < y1; y += dy)
    for (let x = x0; x < x1; x += dx) {
      const i = (y * img.width + x) * 4;
      if (img.data[i + 3] < 128) continue;
      r += img.data[i];
      g += img.data[i + 1];
      b += img.data[i + 2];
      n++;
    }
  return n ? `${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)}` : undefined;
}

/**
 * The colour of a background image not on screen, from its data alone: a PNG data URL decoded, or
 * an SVG painted in one solid colour. Anything else is not known (never guessed).
 */
export function imageColourOf(css: string): string | undefined {
  const url = /url\(["']?([^"')]+)["']?\)/.exec(css)?.[1];
  if (!url?.startsWith('data:')) return undefined;
  const comma = url.indexOf(',');
  const head = url.slice(5, comma);
  const body = url.slice(comma + 1);
  if (/^image\/png;base64$/i.test(head)) {
    try {
      return averageColour(decodePng(Buffer.from(body, 'base64')));
    } catch {
      return undefined; // A PNG this reader does not decode: not known.
    }
  }
  if (/^image\/svg\+xml/i.test(head)) {
    const svg = /;base64$/i.test(head)
      ? Buffer.from(body, 'base64').toString('utf8')
      : decodeURIComponent(body);
    const fills = new Set(
      [...svg.matchAll(/fill\s*[=:]\s*["']?(#[0-9a-f]{3,6})\b/gi)].map((m) => m[1].toLowerCase()),
    );
    if (fills.size !== 1) return undefined;
    let hex = [...fills][0].slice(1);
    if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
    if (hex.length !== 6) return undefined;
    return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(',');
  }
  return undefined;
}

function intersect(a: Box | undefined, b: Box): Box | undefined {
  if (!a) return b;
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(a.x + a.w, b.x + b.w);
  const btm = Math.min(a.y + a.h, b.y + b.h);
  return { x, y, w: Math.max(0, r - x), h: Math.max(0, btm - y) };
}

/** A frame's document as markup that sits inside its <iframe> element. */
export function frameMarkup(html: string): string {
  return html
    .replace(/^<html\b/, `<${FRAMED.html}`)
    .replace(/<\/html>$/, `</${FRAMED.html}>`)
    .replace(/<head\b/, `<${FRAMED.head}`)
    .replace(/<\/head>/, `</${FRAMED.head}>`)
    .replace(/<body\b/, `<${FRAMED.body}`)
    .replace(/<\/body>(?![\s\S]*<\/body>)/, `</${FRAMED.body}>`);
}

/**
 * Mark content a hover reveals (data-pb-hover-by="<ref of the element to hover>"): what the page's own style
 * rules find in the markup, its places counted as the page wrote them.
 */
function markHoverBy(
  html: string,
  rules: HoverRule[],
  counts: (rule: HoverRule, ref: string, host: string) => boolean,
): string {
  const doc = parseMarkup(html);
  const marks = new Map<string, string>();
  for (const r of rules) {
    try {
      for (const [el, over] of cssHovered(doc, r.on)) {
        const [ref, host] = [el, over].map((e) => e.getAttribute(ATTR.id));
        if (ref && host && !marks.has(ref) && counts(r, ref, host)) marks.set(ref, host);
      }
    } catch (e) {
      // What a style draws beside an element (`::after`), or a word no kept page is asked by.
      if (!(e instanceof PbError)) throw e;
    }
  }
  if (!marks.size) return html;
  return html.replace(/(<[a-z][\w-]*\s+data-pb-id="([^"]+)")/g, (m, open: string, ref: string) =>
    marks.has(ref) ? `${open} ${ATTR.hoverBy}="${marks.get(ref)}"` : m,
  );
}
