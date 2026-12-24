// The Snapshot: canonical tree plus its pure projections (node list, levels,
// sections, labels, colors). Same input, same output.
import type * as HtmlParser from 'htmlparser2';
import type * as Linkedom from 'linkedom';
import { pointedNumber } from '../lexicon/index.ts';
import { lazyModule, PbError } from '../registry/index.ts';
import { isListOf, opensOf } from './belongs.ts';
import { CELL, columns, movedTogether, TABLE } from './columns.ts';
import { drawnDate } from './drawndate.ts';
import { drawnList, listBeside, pickedIn, pressedThrough } from './drawnlist.ts';
import { inSight } from './order.ts';
import { faceOf } from './faces.ts';
import { behind, isUntold, showsNow } from './shown.ts';
import { onlyStyleWords, textsOn, wordsUnseen } from './stylewords.ts';
import { type HeldRead, heldRead, withApart } from './held.ts';
import { keepsItsWords, nearWords } from './nearwords.ts';
import { beginningOf, FRAMED, holdWhole, isBody, isFrame } from './written.ts';
import {
  ATTR,
  type Box,
  type Claim,
  type Level,
  type RevealAction,
  type SNode,
  type SnapshotFile,
  THRESHOLDS,
  type Thresholds,
} from './model.ts';
import {
  buttonWords,
  CONTROLS,
  contentText,
  controlValue,
  explicitLabel,
  holdsPointed,
  type InStates,
  inStatesOf,
  INTERACTIVE,
  Known,
  LANDMARKS,
  NAME_FROM_CONTENT,
  nameOf,
  norm,
  roleOf,
  shut,
  statesOf,
} from './roles.ts';

// Loaded on first use: importing PlayBlocks stays light.
const linkedom = lazyModule<typeof Linkedom>('linkedom');
/** What reads markup for it. */
const htmlparser = lazyModule<typeof HtmlParser>('htmlparser2', 'linkedom');

/**
 * The form of an element's ref, unanchored: `n12` (the page's own or a desktop window's), each frame
 * level a capture from outside goes through before it (`f812n35`, `f812f40n50`), and a grafted web
 * page's prefix (`w1f812n35`).
 */
export const REF_FORM = /(?:w\d+)?(?:f\d+)*n\d+/;

/**
 * The class of linkedom's that keeps a map of event listeners for every node and attribute it makes:
 * half the time a big page's tree took to build, and most of the memory a collection walks. Nothing
 * listens to a snapshot's elements, so a tree parsed here is made without them.
 */
let listening: { node: object; events: object } | undefined;
class NoListeners {}

/** A tag that opens, to the parser: it closes those it is not to stand in, of the `stack` of those open, the last first. */
interface Opens {
  stack: string[];
  emitOpenTag(name: string): void;
}

/**
 * The snapshot engine's DOM parser, for whoever reads a page's markup. That closes each element itself, and has one
 * in the other as the page does: a box to tick in a button, or by a script a `<div>` in a `<p>`. So a tag that opens
 * closes nothing here, where the parser by itself would end a button at an `<input>`.
 */
export function parseMarkup(html: string): Document {
  if (!listening) {
    let node: object = linkedom.parseHTML('<p></p>').document.createElement('p').constructor;
    const events = linkedom.EventTarget as unknown as object;
    while (Object.getPrototypeOf(node) !== events && Object.getPrototypeOf(node))
      node = Object.getPrototypeOf(node);
    listening = { node, events: Object.getPrototypeOf(node) };
  }
  const opens = htmlparser.Parser.prototype as unknown as Opens;
  const { emitOpenTag } = opens;
  opens.emitOpenTag = function (name) {
    const { stack } = this;
    this.stack = [];
    emitOpenTag.call(this, name);
    stack.unshift(...this.stack);
    this.stack = stack;
  };
  Object.setPrototypeOf(listening.node, NoListeners);
  try {
    const doc = linkedom.parseHTML(html).document as unknown as Document;
    // Some hold nothing as HTML is read, so the page in one stands behind it there.
    if (/<(?:frame|embed)\b/i.test(html))
      for (const frame of doc.querySelectorAll('frame, embed')) {
        const page = frame.nextElementSibling;
        if (page?.localName === FRAMED.html) frame.append(page);
      }
    return doc;
  } finally {
    opens.emitOpenTag = emitOpenTag;
    Object.setPrototypeOf(listening.node, listening.events);
  }
}

/** Provenance written by the merge engine and cut marks written by drivers. */
function provenance(n: SNode, el: Element): void {
  const src = el.getAttribute(ATTR.src);
  if (src) n.src = src;
  const from = el.getAttribute(ATTR.from);
  if (from)
    n.from = Object.fromEntries(
      from
        .split(';')
        .filter(Boolean)
        .map((p) => p.split('=') as [string, string]),
    );
  const suspect = el.getAttribute(ATTR.suspect);
  if (suspect) n.suspect = suspect.split(' ').filter(Boolean);
  const residual = el.getAttribute(ATTR.residual);
  if (residual) n.residual = Number(residual);
  const cut = el.getAttribute(ATTR.cut);
  if (cut) n.cut = cut;
  const length = el.getAttribute(ATTR.valueLength);
  if (length) {
    n.valueLength = Number(length);
    n.cut ??= 'value';
    // Its beginning alone, but for one long word, of which it is all that is known.
    if (n.value !== '…') n.value = n.value && beginningOf(n.value);
  }
  const claims = el.getAttribute(ATTR.claims);
  if (claims) {
    try {
      n.claims = JSON.parse(claims);
    } catch {
      // A damaged attribute: the resolved values still stand.
    }
  }
}

/** Add one source's claim on one field to an element's claims (replacing that source's older one). */
export function addClaim(el: Element, field: string, source: string, value: unknown): void {
  let all: Record<string, Claim[]> = {};
  try {
    all = JSON.parse(el.getAttribute(ATTR.claims) ?? '{}');
  } catch {
    all = {};
  }
  const list = (all[field] ?? []).filter((c) => c.s !== source);
  list.push({ s: source, v: value });
  all[field] = list;
  el.setAttribute(ATTR.claims, JSON.stringify(all));
}

/** Elements whose whole content never shows, whatever is in it. */
const HOLDS_NOTHING_SHOWN = new Set([
  'head',
  'pb-head',
  'script',
  'style',
  'template',
  'noscript',
  // What a drawing keeps for other parts of it.
  'defs',
  'symbol',
]);
/** What shows without words: a picture, a drawing. */
const SHOWS = /^(img|svg|canvas|video|object|embed|iframe)$/;
const NEVER_SHOWN = new Set([
  'head',
  'pb-head',
  'script',
  'style',
  'template',
  'noscript',
  'meta',
  'link',
  'title',
  'base',
]);

/**
 * What an element is in: said by the elements around it and handed down as the tree is walked, so
 * no element climbs its ancestors to ask. The first group counts the element itself in.
 */
interface Within extends InStates {
  /** In an element whose content never shows (head, script, template). */
  never: boolean;
  /** Something here is hidden or closed, so what it takes to show it is worked out. */
  folded: boolean;
  /** Hidden by computed visibility: the nearest marker decides, "0" shows again. */
  unseen: boolean;
  /** Opacity multiplied down from the ancestors. */
  opacity: number;
  clipped: boolean;
  /** The app's window of its own it is in. */
  own?: Box;
  /** What stays where it is while the page scrolls (a bar, a panel): the nearest it is in. */
  stays?: SNode;
  /** It stands in something fixed to its page's window, which no scrolling of that page moves. */
  fixed?: boolean;
  // From here on, only what is around the element.
  frame?: SNode;
  /** The boxes that scroll or clip what is in them, the nearest first. */
  cuts?: Cut;
  landmark?: SNode;
}

/** A box that scrolls or clips what is in it, and the next one around it. */
interface Cut {
  node: SNode;
  how: string;
  /** How far it has scrolled, the size of what it holds, and its own without its scrollbars. */
  scroll: string | null;
  /** A frame: the window of a page of its own, which cuts off whatever stands in that page. */
  frame?: true;
  /** Of a frame: it stands in something fixed to the window of the page it is in. */
  fixed?: boolean;
  out?: Cut;
}

/** How far a person scrolls a box, or a page's window, each way from where it is. */
interface Range {
  min: { x: number; y: number };
  max: { x: number; y: number };
}
const STILL: Range = { min: { x: 0, y: 0 }, max: { x: 0, y: 0 } };
/** How far what a box cuts off goes one way with another box, which is what a person scrolls. */
interface Along extends Range {
  target: string;
  axis: 'x' | 'y';
}

/**
 * The range of a box by how far it has scrolled, the size of what it holds and its own, and by its
 * overflow: one word, or one for sideways and one for up and down.
 */
function rangeOf(scroll: number[], how: string): Range {
  const [x = 0, y = 0, w = 0, h = 0, cw = 0, ch = 0] = scroll;
  const [across, down = across] = how.split(' ').map((o) => !/^(hidden|clip)$/.test(o));
  return {
    min: { x: across ? Math.min(0, -x) : 0, y: down ? Math.min(0, -y) : 0 },
    max: { x: across ? Math.max(0, w - cw - x) : 0, y: down ? Math.max(0, h - ch - y) : 0 },
  };
}
const numbers = (s: string | null | undefined): number[] => (s ? s.split(',').map(Number) : []);

/** A box that lets no person scroll what is in it, either way. */
const holdsStill = (how: string): boolean => how.split(' ').every((o) => /^(hidden|clip)$/.test(o));
/** One that lets no person scroll it sideways, or up and down, whatever it does the other way. */
const stillAcross = (how: string): boolean => /^(hidden|clip)\b/.test(how);
const stillDown = (how: string): boolean => /\b(hidden|clip)$/.test(how);

/** How an element cuts off what is in it: by its own overflow, or as the window of a frame's page. */
function cutOf(node: SNode, out: Cut | undefined, fixed: boolean | undefined): Cut | undefined {
  const { el, tag } = node;
  if (!node.box || tag === 'html' || tag === 'pb-frame') return out;
  if (isFrame(el)) {
    const page = el.firstElementChild;
    const still = /^(no|off|noscroll)$/i.test(el.getAttribute('scrolling') ?? '');
    return {
      node,
      how: still ? 'hidden' : (page?.getAttribute(ATTR.overflow) ?? 'auto'),
      scroll: page?.getAttribute(ATTR.pageScroll) ?? null,
      frame: true,
      ...(fixed ? { fixed } : {}),
      out,
    };
  }
  const how = el.getAttribute(ATTR.overflow);
  return how ? { node, how, scroll: el.getAttribute(ATTR.scroll), out } : out;
}

const NOTHING_AROUND: Within = {
  off: false,
  inert: false,
  busy: false,
  never: false,
  folded: false,
  unseen: false,
  opacity: 1,
  clipped: false,
};

export function parseBox(s: string | null): Box | undefined {
  if (!s) return undefined;
  const [x, y, w, h] = s.split(',').map(Number);
  return [x, y, w, h].some(Number.isNaN) ? undefined : { x, y, w, h };
}

function parseRgb(s: string | null): [number, number, number] | undefined {
  if (!s) return undefined;
  const p = s.split(',').map(Number);
  return p.length >= 3 && !p.some(Number.isNaN) ? [p[0], p[1], p[2]] : undefined;
}

function luminance([r, g, b]: [number, number, number]): number {
  const c = [r, g, b].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}

function intersect(a: Box, b: Box): Box | undefined {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(a.x + a.w, b.x + b.w);
  const btm = Math.min(a.y + a.h, b.y + b.h);
  return r > x && btm > y ? { x, y, w: r - x, h: btm - y } : undefined;
}

/**
 * How far to scroll a box into a clip along one axis (negative: up or left): to the middle, as a person
 * does, clear of the bars that stay at the edges, as far as the range goes. Where the range does not bring in
 * all of it (a row that hangs off the left of a list), to its end, when more than a strip of it (`least`)
 * shows there; else undefined. The range never goes below zero: a page a scrollbar's width narrower than the
 * window has nothing to scroll sideways, not a negative amount (which would send headed sessions to resize the
 * window).
 */
export function scrollDelta(
  b: Box,
  clip: Box,
  axis: 'x' | 'y',
  min: number,
  max: number,
  least = THRESHOLDS.sliver,
): number | undefined {
  min = Math.min(0, min);
  max = Math.max(0, max);
  const [p, size, cp, csize] = axis === 'x' ? [b.x, b.w, clip.x, clip.w] : [b.y, b.h, clip.y, clip.h];
  let d = 0;
  if (p < cp) d = p - cp;
  else if (p + size > cp + csize) d = Math.min(p - cp, p + size - (cp + csize));
  if (!d) return 0;
  const far = Math.min(max, Math.max(min, d));
  if (Math.abs(d - far) > 0.5) {
    const part = Math.min(p - far + size, cp + csize) - Math.max(p - far, cp);
    return part >= Math.min(least, size / 2) ? Math.round(far) : undefined;
  }
  const middle = p + size / 2 - (cp + csize / 2);
  return Math.round(size < csize ? Math.min(max, Math.max(min, middle)) : d);
}

/** As wide as a scrollbar is at most: how far a head and its rows may stand apart at the end of their way. */
const SCROLLBAR = 20;
/** How far a head may stand higher or lower than the box round it: a border. */
const BORDER = 1.5;

/** What a person scrolls: the page, a list, a frame's window, with how far it goes each way. */
interface Scroller extends Range {
  target: string;
  box: Box;
}

/** The window on a regular monitor (CSS pixels): what a person could make it as large as. */
const MONITOR = { w: 1920, h: 1080 };

/** A text as it is drawn, each line of it tidied by itself: a line's end is one that a person sees. */
const linesOf = (drawn: string): string => drawn.split('\n').map(norm).filter(Boolean).join('\n');

/**
 * An element's words as a read gives them drawn; without it, those of the markup. Where all that stands in
 * it is out of sight (`''`), only what its style draws there is left.
 */
const textNow = (el: Element, drawn: string | undefined, known: Known): string =>
  linesOf(drawn ?? '') || (drawn === '' ? '' : contentText(el, known)) || onlyStyleWords(el);

/** Whether an element is taken off the page (`display: none`, `hidden`): an option of a list is then not offered. */
export function notDisplayed(el: Element): boolean {
  if (el.getAttribute(ATTR.display) === 'none') return true;
  if (el.hasAttribute('hidden') && !el.hasAttribute(ATTR.display)) return true;
  const style = el.getAttribute('style') ?? '';
  return /display\s*:\s*none/i.test(style);
}

export class Snapshot {
  readonly file: SnapshotFile;
  readonly doc: Document;
  readonly nodes: SNode[] = [];
  readonly byRef = new Map<string, SNode>();
  readonly byEl = new Map<Element, SNode>();
  /** What the drop-downs the page draws show as chosen: words that label nothing. */
  readonly #chosen = new Set<Element>();
  readonly hasGeometry: boolean;
  readonly viewport: Box;

  /** Lays the definitions layer on the facts (set by overrides.ts, so the engine needs no import cycle). */
  static layer?: (file: SnapshotFile) => string;

  /** The visibility cut-offs this snapshot's levels use (the file's, else the defaults). */
  readonly #cut: Thresholds;
  /** How far the page has scrolled, its whole size, and the window's without its scrollbars. */
  readonly #pageScroll: number[];
  /** How far a person scrolls the page from here, and how far they could if its style let them. */
  readonly #pageRange: Range;
  readonly #pageHolds: Range;

  constructor(file: SnapshotFile) {
    if (!file || typeof file.html !== 'string') {
      // A raw desktop tree (scripts/composite-dump.ts --desktop) is the sources' own reading, not a
      // snapshot yet: say what to open instead.
      const raw = file as unknown as { meta?: unknown; states?: unknown[] };
      if (raw && raw.meta && Array.isArray(raw.states))
        throw new PbError('E_INPUT', 'this is a raw desktop tree, not a snapshot', {
          possibleCause:
            'this may be because the file is the raw tree; the .snapshot.json beside it is the snapshot (or uiaToMarkup converts the tree)',
        });
      throw new PbError('E_INPUT', 'snapshot needs html');
    }
    this.file = file;
    this.#cut = { ...THRESHOLDS, ...(file.thresholds ?? {}) };
    // The definitions layer on top of the facts (overrides.ts sets the hook); file.html stays raw.
    const facts = file.layer?.overrides?.length && Snapshot.layer ? Snapshot.layer(file) : file.html;
    const html = /<html[\s>]/i.test(facts) ? facts : `<html><body>${facts}</body></html>`;
    this.doc = parseMarkup(html);
    holdWhole(this.doc, heldRead(file)?.attributes);
    this.viewport = { x: 0, y: 0, w: file.viewport?.width ?? 1280, h: file.viewport?.height ?? 720 };
    this.hasGeometry = !!this.doc.querySelector(`[${ATTR.box}]`);
    this.#pageScroll = (
      this.root.getAttribute(ATTR.pageScroll) ?? `0,0,${this.viewport.w},${this.viewport.h}`
    )
      .split(',')
      .map(Number);
    const [sx, sy, w, h, cw, ch] = this.#pageScroll;
    const page = [sx!, sy!, w!, h!, cw || this.viewport.w, ch || this.viewport.h];
    this.#pageHolds = rangeOf(page, 'auto');
    this.#pageRange = rangeOf(page, this.root.getAttribute(ATTR.overflow) ?? 'auto');
    this.#build();
  }

  /**
   * Why this snapshot looks reduced, if it does: a desktop window of real size that shows
   * fewer than two controls. Steps name it when nothing matches, instead of a bare "not found".
   */
  get reduced(): string | undefined {
    if (this.file.kind !== 'desktop') return undefined;
    const root = this.nodes.find((n) => n.box && n.tag !== 'html' && n.tag !== 'body');
    if (!root?.box || root.box.w < 200 || root.box.h < 200) return undefined;
    const controls = this.nodes.filter((n) => INTERACTIVE.has(n.role) && n.level !== 'hidden').length;
    if (controls >= 2) return undefined;
    return `the window shows ${controls} control${controls === 1 ? '' : 's'}: its accessibility tree looks reduced (a locked or hidden desktop, or an app that exposes little)`;
  }

  /**
   * What is at a point (shaped like a map server's "what is here"): nodes whose
   * box holds (x, y), the top-most first (inner before outer, then later in the page), and only those
   * a person could see there unless `all`. `buffer` widens each box by that many units.
   */
  at(x: number, y: number, opts: { all?: boolean; buffer?: number; count?: number } = {}): SNode[] {
    const b = opts.buffer ?? 0;
    const hits = this.nodes.filter(
      (n) =>
        n.box &&
        n.tag !== 'html' &&
        !isBody(n.el) &&
        (opts.all || n.level === 'visible') &&
        x >= n.box.x - b &&
        x <= n.box.x + n.box.w + b &&
        y >= n.box.y - b &&
        y <= n.box.y + n.box.h + b,
    );
    // A cover (something the hit tests showed on top of another node) hides what lies under it at
    // this point: containers are not hit-tested, so without this they would read as visible there.
    if (!opts.all) {
      const covers = this.#coversAt(x, y, b);
      if (covers.length) {
        const kept = hits.filter((h) =>
          covers.every((c) => c === h || c.el.contains(h.el) || h.el.contains(c.el)),
        );
        hits.length = 0;
        hits.push(...kept);
      }
    }
    // Paint order: the top layer (a modal dialog, an open popover, full screen) paints above
    // everything, whatever its place in the page; then inner before outer, later before earlier.
    const top = (n: SNode) => (n.el.closest('[data-pb-top="1"]') ? 1 : 0);
    hits.sort((p, q) => top(q) - top(p) || q.depth - p.depth || q.order - p.order);
    return opts.count ? hits.slice(0, opts.count) : hits;
  }

  #covers?: SNode[];
  #coversAt(x: number, y: number, b: number): SNode[] {
    if (!this.#covers) {
      const refs = new Set(this.nodes.map((n) => n.cover));
      this.#covers = [...refs].map((r) => this.byRef.get(r ?? '')).filter((c): c is SNode => !!c);
    }
    return this.#covers.filter(
      (c) =>
        c.box &&
        c.level === 'visible' &&
        x >= c.box.x - b &&
        x <= c.box.x + c.box.w + b &&
        y >= c.box.y - b &&
        y <= c.box.y + c.box.h + b,
    );
  }

  /**
   * Nodes in reading order: rows from the top, each row left to right, as a
   * person reads the screen; beside document order, which CSS order, grids and absolute positioning
   * can scramble. Two boxes share a row when their vertical middles are within half the smaller
   * height. Nodes without a box keep their document place at the end.
   */
  readingOrder(nodes: SNode[] = this.nodes): SNode[] {
    const boxed = nodes.filter((n) => n.box && n.box.w > 0 && n.box.h > 0);
    const rest = nodes.filter((n) => !boxed.includes(n));
    const mid = (n: SNode) => n.box!.y + n.box!.h / 2;
    const sorted = [...boxed].sort((a, b) => mid(a) - mid(b) || a.order - b.order);
    const rows: SNode[][] = [];
    for (const n of sorted) {
      const row = rows.at(-1);
      const ref = row?.[0];
      if (row && ref && Math.abs(mid(n) - mid(ref)) <= Math.min(n.box!.h, ref.box!.h) / 2) row.push(n);
      else rows.push([n]);
    }
    return [...rows.flatMap((r) => r.sort((a, b) => a.box!.x - b.box!.x || a.order - b.order)), ...rest];
  }

  /**
   * A short hash of a node and everything inside it (role, name, value, states, box), to tell at a
   * glance whether a part of the screen changed between two snapshots.
   */
  subtreeHash(ref: string): string {
    const n = this.node(ref);
    let h = 2166136261;
    const add = (s: string) => {
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
    };
    const walk = (x: SNode) => {
      add(
        `${x.tag}|${x.role}|${x.name}|${x.value ?? ''}|${x.states.join(',')}|${x.box ? [x.box.x, x.box.y, x.box.w, x.box.h].map(Math.round).join(',') : ''};`,
      );
      for (const c of this.nodes) if (c.parent === x.ref) walk(c);
    };
    walk(n);
    return h.toString(16).padStart(8, '0');
  }

  static fromJson(json: string | SnapshotFile): Snapshot {
    return new Snapshot(typeof json === 'string' ? (JSON.parse(json) as SnapshotFile) : json);
  }

  get root(): Element {
    return this.doc.documentElement;
  }

  /**
   * What an element holds, in full: a secret field's value and a long one as the step's read holds
   * them in memory, else the value the markup keeps. For the step's own check only: never written
   * or shown (a node's `value` is the kept frame's).
   */
  heldValue(n: SNode): string | undefined {
    if (n.list || n.date || buttonWords(n.el) !== undefined) return n.value;
    // One a correction gave in its place is neither masked nor cut.
    const hid = n.secret || n.valueLength !== undefined;
    return (hid ? heldRead(this.file)?.values.get(n.ref) : undefined) ?? n.value;
  }

  /**
   * What an element holds, in full, as a step reads it and a person writes it: the number of a number field, a
   * slider or a bar has the decimal mark of the locale in force (`1,5`), where `heldValue` has the browser's point.
   */
  writtenValue(n: SNode): string | undefined {
    const held = this.heldValue(n);
    return held !== undefined && !n.list && !n.date && holdsPointed(n.el) ? pointedNumber(held) : held;
  }

  /**
   * What a secret field holds (a password, a card number, a one-time code), where the read this came
   * from has it: its markup says `******`. Undefined for every other element.
   */
  heldSecret(n: SNode): string | undefined {
    return n.secret && heldRead(this.file)?.values.get(n.ref);
  }

  /**
   * Whether what an element holds is its beginning alone here, or not here at all: a stored page cuts a long
   * value, and an app says to nobody what stands in its password box.
   */
  untoldValue(n: SNode): 'cut' | 'secret' | undefined {
    if (n.valueLength !== undefined && !heldRead(this.file)?.values.has(n.ref)) return 'cut';
    return isUntold(n) ? 'secret' : undefined;
  }

  node(ref: string): SNode {
    const n = this.byRef.get(ref);
    if (!n)
      throw new PbError('E_STALE_REF', `no node "${ref}" in this snapshot`, {
        possibleCause: 'this may be because the ref is from an earlier snapshot',
      });
    return n;
  }

  /** Ancestors of a node, nearest first. */
  ancestors(n: SNode): SNode[] {
    const out: SNode[] = [];
    for (
      let p = n.parent ? this.byRef.get(n.parent) : undefined;
      p;
      p = p.parent ? this.byRef.get(p.parent) : undefined
    )
      out.push(p);
    return out;
  }

  #build(): void {
    const held = heldRead(this.file);
    let i = 0;
    // Refs written by the capture win; generated ones never collide with them.
    let given: Set<string> | undefined;
    const taken = (ref: string) => {
      given ??= new Set([...this.doc.querySelectorAll(`[${ATTR.id}]`)].map((e) => e.getAttribute(ATTR.id)!));
      return this.byRef.has(ref) || given.has(ref);
    };
    // The document stays as it is while its nodes are made.
    const known = new Known(this.doc);
    const staying = this.file.html.includes(ATTR.stays);
    const within: Within[] = [];
    const walk = (el: Element, parent: SNode | undefined, depth: number, around: Within) => {
      let ref = el.getAttribute(ATTR.id);
      if (!ref || this.byRef.has(ref)) {
        ref = `n${i}`;
        while (taken(ref)) ref = `n${++i}`;
        el.setAttribute(ATTR.id, ref);
      }
      const date = drawnDate(el);
      const role = date?.value === undefined ? roleOf(el) : 'textbox';
      const at = this.#withinOf(el, around);
      const n: SNode = {
        ref,
        el,
        tag: el.localName.toLowerCase(),
        role,
        name: nameOf(el, role, known),
        // A read held in memory gives the text as drawn (`heldValue` gives its values in full).
        text: buttonWords(el) ?? textNow(el, held?.drawn.get(ref), known),
        value: controlValue(el),
        ...(el.hasAttribute(ATTR.secret) ? { secret: true } : {}),
        states: statesOf(el, role, at, known),
        level: 'visible',
        box: parseBox(el.getAttribute(ATTR.box)),
        fg: parseRgb(el.getAttribute(ATTR.fg)),
        bg: parseRgb(el.getAttribute(ATTR.bg)),
        parent: parent?.ref,
        depth,
        order: i++,
      };
      if (date) {
        n.date = date.kind;
        n.value = date.value;
        n.text = '';
        if (date.off && !n.states.includes(date.off)) n.states.push(date.off);
      }
      if (n.fg && n.bg) n.contrast = contrastRatio(n.fg, n.bg);
      const spot = numbers(el.getAttribute(ATTR.spot));
      if (spot.length === 2) n.spot = { x: spot[0], y: spot[1] };
      provenance(n, el);
      this.nodes.push(n);
      this.byRef.set(ref, n);
      this.byEl.set(el, n);
      if (n.box && el.hasAttribute(ATTR.ownWindow)) at.own = n.box;
      if (staying && n.box && el.hasAttribute(ATTR.stays)) {
        this.#staying.push((at.stays = n));
        at.fixed ||= el.getAttribute(ATTR.stays) === 'fixed';
      }
      within.push(at);
      if (!el.firstElementChild) return;
      const inside: Within = { ...at };
      if (isFrame(n.el)) inside.frame = n;
      if (LANDMARKS.has(role)) inside.landmark = n;
      inside.cuts = cutOf(n, at.cuts, at.fixed);
      if (inside.cuts?.frame && inside.cuts !== at.cuts) inside.fixed = false;
      for (const c of inSight(el)) walk(c, n, depth + 1, inside);
    };
    walk(this.root, undefined, 0, NOTHING_AROUND);
    this.nodes.forEach((n, k) => {
      this.#level(n, within[k]!);
    });
    this.#faces(known);
    this.#wordLevels(within);
    this.#frameLevels(within);
    this.#chainReveals();
    this.#modalLevels();
    this.#textsShown(held);
    if (held) this.#saysApart();
    this.#sections(within);
    this.#labels(known);
  }

  /**
   * The text of what shows, less the parts of it that do not: a shut tab's, a menu's items, what a style cuts
   * away or takes off the page. Of a page read with its text as drawn, that read says it without them.
   */
  #textsShown(held: HeldRead | undefined): void {
    // What a list shows as chosen is seen, open or shut.
    const chosen = (n: SNode) => n.tag === 'option' && n.states.includes('selected');
    const shows = (n: SNode) => showsNow(n) || (n.level !== 'hidden' && chosen(n));
    const unseen = new Set(this.nodes.filter((n) => !shows(n)).map((n) => n.el));
    if (held?.less) {
      const away = this.nodes.filter((n) => held.drawn.get(n.ref) && (unseen.has(n.el) || wordsUnseen(n.el)));
      const shown = away.filter((n) => !unseen.has(n.el));
      const refs = (some: SNode[]) => new Set(some.map((n) => n.ref));
      if (away.length)
        for (const [ref, text] of held.less(refs(away), refs(shown))) held.drawn.set(ref, text);
      held.less = undefined;
    }
    /** The texts of some, less the words of these. */
    const without = (away: ReadonlySet<Element>, of: (n: SNode) => boolean) => {
      const known = new Known(this.doc);
      known.unseen = away;
      const holding = new Set<Element>();
      for (const { el } of this.nodes) {
        const from = shut(el) || wordsUnseen(el) ? el : away.has(el) ? el.parentElement : null;
        for (let e = from; e && !holding.has(e); e = e.parentElement) holding.add(e);
      }
      // A list's own text is its options, open or shut.
      for (const n of this.nodes)
        if (n.text && holding.has(n.el) && of(n) && n.tag !== 'select')
          n.text = textNow(n.el, held?.drawn.get(n.ref), known);
    };
    without(unseen, shows);
    // What is still to be opened says what shows once it is.
    if (this.nodes.some(behind))
      without(new Set(this.nodes.filter((n) => n.level === 'hidden').map((n) => n.el)), behind);
  }

  /** Puts the words of a frame's page, and those drawn on a canvas, in the text of what they stand in, where they show. */
  #saysApart(): void {
    // From the last to the first, so a page is told whole before what holds its frame.
    for (const n of this.nodes.toReversed()) {
      const said = withApart(n.text, (ref) => {
        const at = this.byRef.get(ref);
        if (!at || !(behind(n) ? at.level !== 'hidden' : showsNow(at))) return '';
        const page = at.el.firstElementChild;
        if (page?.localName === FRAMED.html) return this.byEl.get(page)!.text;
        return at.tag === 'object' ? '' : at.text;
      });
      if (said !== n.text) n.text = linesOf(said);
    }
  }

  /** What an element is in, from what its parent is in and what it says itself. */
  #withinOf(el: Element, around: Within): Within {
    const tag = el.localName.toLowerCase();
    const mark = el.getAttribute(ATTR.hidden);
    const fades = el.getAttribute(ATTR.opacity);
    const cut = el.getAttribute(ATTR.clipped);
    const parent = el.parentElement;
    return {
      ...around,
      ...inStatesOf(el, around),
      never: around.never || HOLDS_NOTHING_SHOWN.has(tag),
      folded:
        around.folded ||
        mark === '1' ||
        tag === 'option' ||
        (tag !== 'summary' &&
          parent?.localName.toLowerCase() === 'details' &&
          !parent.hasAttribute('open')) ||
        notDisplayed(el),
      unseen: mark === null ? around.unseen : mark !== '0',
      opacity: fades === null ? around.opacity : around.opacity * Number(fades),
      clipped: cut === null ? around.clipped : cut !== '0',
      cuts: around.cuts && this.#cutsOn(el, around.cuts),
    };
  }

  /** The boxes that cut an element off: not those between it and what it is placed against. */
  #cutsOn(el: Element, cuts: Cut): Cut | undefined {
    const against = el.getAttribute(ATTR.against);
    if (against === null) return cuts;
    const by = this.byRef.get(against);
    let c: Cut | undefined = cuts;
    while (c && !c.frame && (!by || c.node.depth > by.depth)) c = c.out;
    return c;
  }

  // ---------- levels ----------

  /** Reveal steps that make a collapsed ancestor show its content, or undefined if none can. */
  #collapsedReveal(n: SNode): { actions: RevealAction[]; blocked: boolean } {
    const actions: RevealAction[] = [];
    let blocked = false;
    const chain = [n, ...this.ancestors(n)];
    for (const a of chain) {
      const el = a.el;
      const tag = a.tag;
      const parentEl = el.parentElement;
      // Content of a closed <details> (everything except its summary).
      if (
        parentEl?.tagName.toLowerCase() === 'details' &&
        !parentEl.hasAttribute('open') &&
        tag !== 'summary'
      ) {
        const summary = [...parentEl.children].find((c) => c.tagName.toLowerCase() === 'summary');
        if (summary) actions.unshift({ action: 'expand', target: this.byEl.get(summary)!.ref });
        else blocked = true;
        continue;
      }
      // Options of a closed select.
      if (tag === 'option') {
        const sel = el.closest('select');
        if (sel && !sel.hasAttribute('multiple') && Number(sel.getAttribute('size') ?? 0) <= 1) {
          actions.unshift({ action: 'open', target: this.byEl.get(sel)!.ref });
          continue;
        }
      }
      const none = notDisplayed(el);
      // A container hidden by visibility hides its children unless the node itself shows again.
      if (none || (this.#topHidden(el) && this.#visHidden(n.el))) {
        // Hidden twice on one element (display none and visibility hidden): one toggle shows only
        // half of it, so it stays hidden.
        const r = none && this.#topHidden(el) ? undefined : this.#revealer(el);
        if (r) actions.unshift(r);
        else blocked = true;
      }
    }
    return { actions, blocked };
  }

  /** Hidden by computed visibility (inherited): the nearest marker decides; "0" shows again. */
  #visHidden(el: Element): boolean {
    const m = el.closest(`[${ATTR.hidden}]`);
    return !!m && m.getAttribute(ATTR.hidden) !== '0';
  }

  /** The topmost element of a visibility-hidden run (the container that hid it), not its children. */
  #topHidden(el: Element): boolean {
    if (el.getAttribute(ATTR.hidden) !== '1') return false;
    const p = el.parentElement;
    return !p || !this.#visHidden(p);
  }

  /**
   * What a person does to show a hidden container (multi-step reveals): the control that names it (aria-controls on an expand button or a
   * tab), a :hover rule, a tab panel's tab by order, or an expand button just before it.
   */
  #revealer(el: Element): RevealAction | undefined {
    const ref = (e: Element | null | undefined) => (e ? this.byEl.get(e)?.ref : undefined);
    const id = el.getAttribute('id');
    if (id) {
      const named = [...this.doc.querySelectorAll('[aria-controls]')].filter((c) =>
        (c.getAttribute('aria-controls') ?? '').split(/\s+/).includes(id),
      );
      const tab = named.find(
        (c) => c.getAttribute('role') === 'tab' && c.getAttribute('aria-selected') !== 'true',
      );
      if (tab && ref(tab)) return { action: 'select', target: ref(tab)! };
      const exp = named.find((c) => c.getAttribute('aria-expanded') === 'false');
      if (exp && ref(exp)) return { action: 'expand', target: ref(exp)! };
      if (named.length) return undefined;
    }
    // A closed popover: the button that names it with popovertarget opens it.
    if (id && el.hasAttribute('popover')) {
      const opener = [...this.doc.querySelectorAll('[popovertarget]')].find(
        (c) => c.getAttribute('popovertarget') === id && c.getAttribute('popovertargetaction') !== 'hide',
      );
      if (opener && ref(opener)) return { action: 'open', target: ref(opener)! };
    }
    const hover = el.getAttribute(ATTR.hoverBy);
    if (hover && this.byRef.has(hover)) return { action: 'hover', target: hover };
    const parent = el.parentElement;
    if (el.getAttribute('role') === 'tabpanel' && parent) {
      // A panel with no aria-controls link: tabs and panels in order, or the one unselected tab. The
      // tabs may sit next to the panels' own container: look up to two levels for them.
      let scope: Element = parent;
      for (let up = 0; up < 2 && !scope.querySelector('[role="tab"]') && scope.parentElement; up++)
        scope = scope.parentElement;
      const tabs = [...scope.querySelectorAll('[role="tab"]')];
      const panels =
        scope === parent
          ? [...parent.children].filter((c) => c.getAttribute('role') === 'tabpanel')
          : [...scope.querySelectorAll('[role="tabpanel"]')];
      const off = tabs.filter((t) => t.getAttribute('aria-selected') !== 'true');
      const t =
        tabs.length === panels.length ? tabs[panels.indexOf(el)] : off.length === 1 ? off[0] : undefined;
      if (t && t.getAttribute('aria-selected') !== 'true' && ref(t))
        return { action: 'select', target: ref(t)! };
      return undefined;
    }
    // An expand button right before the hidden container (frameworks often give no aria-controls).
    // Hidden siblings in between are passed over; anything else ends the search, and a button that
    // names another panel with aria-controls is not this one's.
    let sib = el.previousElementSibling;
    for (let i = 0; sib && i < 4; i++, sib = sib.previousElementSibling) {
      const c = sib.matches('[aria-expanded]') ? sib : sib.querySelector('[aria-expanded]');
      if (c) {
        if (c.hasAttribute('aria-controls') || c.getAttribute('aria-expanded') !== 'false') return undefined;
        const r = ref(c);
        return r ? { action: 'expand', target: r } : undefined;
      }
      if (!notDisplayed(sib) && sib.getAttribute(ATTR.hidden) !== '1') return undefined;
    }
    return undefined;
  }

  /** What a page moves together: a head with its rows, and columns that stay with the rows of the others. */
  readonly #together = movedTogether();
  readonly #along = new Map<Element, Along | undefined>();
  /** The tables a page draws over another for the columns that stay, each cell with the one it says again. */
  readonly #again = new Map<Element, [Element, Element][]>();

  /**
   * How far a head goes sideways, and columns that stay up and down, in the box that cuts them off, which no
   * person scrolls: the page moves them along with the box the rows scroll in. A head stands in a table of its
   * own, or alone in that box of its grid; and only where it stands over its rows.
   */
  #movedAlong(n: SNode, { node: box, how }: Cut): Along | undefined {
    const table = stillAcross(how) ? n.el.closest(TABLE) : undefined;
    if (!table) return undefined;
    const part = box.el.contains(table) ? table : box.el;
    if (!this.#along.has(part)) {
      const head = this.#together.across(table, box.el);
      const [over, under] = [head?.still, head?.goes].map((e) => e && this.byEl.get(e)?.box);
      let along =
        over && under && Math.abs(over.x - under.x) <= SCROLLBAR
          ? this.#scrolls(head!.goes, box, 'x')
          : undefined;
      if (part === table && holdsStill(how)) {
        const { rows, again } = this.#together.beside(table);
        for (const r of head ? [] : rows) along ??= this.#scrolls(r, box, 'y');
        if (again) this.#again.set(table, again);
      }
      this.#along.set(part, along);
    }
    return this.#along.get(part);
  }

  /** The box round an element, beside another, that a person scrolls one way. */
  #scrolls(rows: Element, beside: SNode, axis: 'x' | 'y'): Along | undefined {
    for (let e = rows.parentElement; e && !e.contains(beside.el); e = e.parentElement) {
      const how = e.getAttribute(ATTR.overflow);
      const at = this.byEl.get(e);
      if (!how || !at || (axis === 'x' ? stillAcross(how) : stillDown(how))) continue;
      const { min, max } = rangeOf(numbers(e.getAttribute(ATTR.scroll)), how);
      const only = (p: Range['min']) => ({ ...STILL.min, [axis]: p[axis] });
      return { target: at.ref, axis, min: only(min), max: only(max) };
    }
    return undefined;
  }

  /** The wheel turned over what a person scrolls, so far each way. */
  #turn(target: string, dx: number, dy: number): RevealAction {
    const own = this.byRef.get(target)?.el.hasAttribute(ATTR.ownBar);
    return { action: 'scroll', target, dx, dy, ...(own ? { own } : {}) };
  }

  #level(n: SNode, at: Within): void {
    const el = n.el;
    if (NEVER_SHOWN.has(n.tag) || at.never) {
      n.level = 'hidden';
      return;
    }
    if (n.tag === 'input' && (el.getAttribute('type') ?? '').toLowerCase() === 'hidden') {
      n.level = 'hidden';
      return;
    }
    const collapsed = at.folded ? this.#collapsedReveal(n) : { actions: [], blocked: false };
    const hide = (why: string) => {
      n.level = 'hidden';
      n.why = why;
    };
    if (collapsed.blocked) {
      const none = [n, ...this.ancestors(n)].some((a) => notDisplayed(a.el));
      hide(none ? 'display none' : 'visibility hidden');
      return;
    }
    if (!collapsed.actions.length && at.unseen) {
      hide('visibility hidden');
      return;
    }
    if (at.opacity < this.#cut.opacity) {
      // Faded out until the mouse is over its area (`.help:hover .tip { opacity: 1 }`): a hover
      // shows it.
      const faded = [n, ...this.ancestors(n)].find(
        (a) =>
          a.el.getAttribute(ATTR.opacity) !== null && this.byRef.has(a.el.getAttribute(ATTR.hoverBy) ?? ''),
      );
      if (!faded || collapsed.actions.length) {
        hide('transparent');
        return;
      }
      n.level = 'reachable';
      n.reveal = [{ action: 'hover', target: faded.el.getAttribute(ATTR.hoverBy)! }];
      return;
    }
    if (at.clipped) {
      hide('clipped to nothing');
      return;
    }
    if (el.hasAttribute(ATTR.away)) {
      // A card that turns while the mouse is over it shows this side then.
      const turns = [n, ...this.ancestors(n)].find((a) =>
        this.byRef.has(a.el.getAttribute(ATTR.hoverBy) ?? ''),
      );
      if (!turns || collapsed.actions.length) {
        hide('its side is turned away');
        return;
      }
      n.level = 'reachable';
      n.reveal = [{ action: 'hover', target: turns.el.getAttribute(ATTR.hoverBy)! }];
      return;
    }
    const reveal: RevealAction[] = [...collapsed.actions];
    if (this.hasGeometry && !collapsed.actions.length) {
      const b = n.box;
      if (!b || b.w < this.#cut.size || b.h < this.#cut.size) {
        if (n.tag === 'html' || isBody(n.el)) n.level = 'visible';
        else hide('no size');
        return;
      }
      const inkless =
        (n.contrast !== undefined && n.contrast < this.#cut.ink) || el.getAttribute(ATTR.inkless) === 'all';
      if (inkless && n.text && !el.children.length) {
        hide(el.hasAttribute(ATTR.bgImage) ? 'no ink (the same colour as the image behind it)' : 'no ink');
        return;
      }
      const font = Number(el.getAttribute(ATTR.font));
      if (el.hasAttribute(ATTR.font) && n.text && font < this.#cut.text) {
        hide(`too small to read (${font} px)`);
        return;
      }
      // Scroll containers from the inside out, then the page. A person goes the other way: the page
      // first, since the wheel turns over a list only where the list is in the window.
      let cur: Box = { ...b };
      let opened = false;
      let fixed = at.fixed;
      const least = this.#cut.sliver;
      /** What cuts all but a strip of it off for good: where nothing lies over that, it is what hides it. */
      let cutBy: string | undefined;
      /** A strip at an edge (under 8 px and under half the element) counts as out of sight. */
      const strip = (part: Box) =>
        (part.h < least && part.h < cur.h / 2) || (part.w < least && part.w < cur.w / 2);
      /** What shows of it, but not a line of one pixel at an edge (the titles a grid keeps behind its head). */
      const shown = (part: Box | undefined) =>
        part && ((part.h <= 1 && part.h < cur.h / 2) || (part.w <= 1 && part.w < cur.w / 2))
          ? undefined
          : part;
      for (let c = at.cuts; c; c = c.out) {
        const a = c.node as SNode & { box: Box };
        const along = this.#movedAlong(n, c);
        const still = holdsStill(c.how) && !along;
        const part = shown(intersect(cur, a.box));
        const stays = fixed && c.frame;
        if (c.frame) fixed = c.fixed;
        // What a head cuts off at its edge is pressed where it stands while the place of a press shows (its middle,
        // or its words beside something else it holds). Else, and for a field, which goes where its text does, the
        // rows are scrolled for it first: the browser would move the head alone, and each title would stand over
        // another column. A title that no scroll brings in whole is pressed in the middle of what shows of it. So
        // is what stands in columns that stay, cut off above or below.
        const [at, size] = along?.axis === 'y' ? (['y', 'h'] as const) : (['x', 'w'] as const);
        const cut = along && part && part[size] < cur[size] - 1;
        const press = cur[at] + (n.spot?.[at] ?? b[size] / 2);
        const shows = press > a.box[at] && press < a.box[at] + a.box[size];
        const middle = { x: b.w / 2, y: b.h / 2 };
        const inPart = part && { ...middle, [at]: part[at] + part[size] / 2 - cur[at] };
        const field = CONTROLS.has(n.role);
        const moves = cut && (field || (!shows && (!!n.spot || cur[size] <= a.box[size])));
        if (part && !moves && (still || a.box.w < least || a.box.h < least || !strip(part))) {
          if (cut) n.spot ??= shows ? middle : inPart;
          if (still && strip(part)) cutBy ??= a.ref;
          continue;
        }
        if (still || stays) {
          // A collapsed panel (zero or small height, clipped) that an expand control opens.
          const r = a.box.w < 1 || a.box.h < 1 || a.box.h < cur.h ? this.#revealer(a.el) : undefined;
          if (r) {
            reveal.unshift(r);
            opened = true;
            break;
          }
          hide(`outside the clipping box ${a.ref}`);
          return;
        }
        const { min, max } = along ?? rangeOf(numbers(c.scroll), c.how);
        // The last title may stay cut at its edge: a head is a little wider than its rows (their borders). What goes
        // along one way goes nowhere the other way, and may stand a border further there than its box.
        const go = (axis: 'x' | 'y') => {
          const goes = !along || axis === along.axis;
          const enough = !along ? least : goes ? Math.min(SCROLLBAR, cur[size] / 2) : BORDER;
          const d = scrollDelta(cur, a.box, axis, min[axis], max[axis], enough);
          return goes || d === undefined ? d : 0;
        };
        const [dx, dy] = [go('x'), go('y')];
        if (dx === undefined || dy === undefined) {
          if (part) continue;
          hide(along ? `outside the clipping box ${a.ref}` : `out of reach in ${a.ref}`);
          return;
        }
        if (dx || dy) reveal.unshift(this.#turn(along?.target ?? a.ref, dx, dy));
        else if (moves && !field && !shows) n.spot = inPart;
        cur = { ...cur, x: cur.x - dx, y: cur.y - dy };
      }
      // A window of its own the app owns is placed by Windows on the screen: what is inside it is
      // judged against that window, not the app's (a message box centred on the monitor is seen).
      const own = at.own;
      const seen = intersect(cur, own ?? this.viewport);
      const [sx = 0, sy = 0] = this.#pageScroll;
      // What is fixed to the window goes nowhere with the page.
      const { min, max } = fixed ? STILL : this.#pageRange;
      const [ox, oy] = fixed ? [0, 0] : [sx, sy];
      const away = !seen || strip(seen);
      // Above or left of the page's start, or fixed beside the window: no scroll brings it in.
      if (
        !opened &&
        !(own && seen) &&
        (cur.x + ox + cur.w <= 0 || cur.y + oy + cur.h <= 0 || (fixed && away))
      ) {
        // An off-canvas panel slid out of the page: an expand control that names it brings it in.
        const panel = [n, ...this.ancestors(n)].find((a) => a.el.getAttribute('id') && this.#revealer(a.el));
        const r = panel && this.#revealer(panel.el);
        if (!r) {
          hide('off the page');
          return;
        }
        reveal.unshift(r);
        opened = true;
      }
      if (opened) {
        // Its place after opening is not known yet: the reveal stops at the open step.
      } else if (away) {
        const dx = scrollDelta(cur, this.viewport, 'x', min.x, max.x, least);
        const dy = scrollDelta(cur, this.viewport, 'y', min.y, max.y, least);
        if (dx !== undefined && dy !== undefined) {
          reveal.unshift({ action: 'scroll', target: 'page', dx, dy });
        } else {
          const [w, h] = [Math.ceil(cur.x + cur.w), Math.ceil(cur.y + cur.h)];
          const size = { width: Math.max(this.viewport.w, w), height: Math.max(this.viewport.h, h) };
          // A page whose style lets no person scroll: a larger window shows a little more of it.
          const held = this.root.hasAttribute(ATTR.overflow);
          if (held) this.#behindStill.push(n);
          if (held && (size.width > MONITOR.w || size.height > MONITOR.h)) {
            hide('out of the window, and the page does not scroll');
            return;
          }
          reveal.unshift({ action: 'resize', target: 'window', ...size });
        }
      } else if (!reveal.length && this.#hid(n)) {
        const c = this.byRef.get(el.getAttribute(ATTR.cover) ?? '');
        // Inert content is seen but takes no clicks: the hit test finds what is behind it.
        if (at.inert && (!c || c.el.contains(el))) {
          // visible, not interactive
        } else if (!c) {
          hide(cutBy ? `all but an edge of it is outside the clipping box ${cutBy}` : 'covered');
          return;
        } else {
          n.cover = c.ref;
          reveal.push(this.#past(n, at, c));
        }
      }
    }
    n.level = reveal.length ? 'reachable' : 'visible';
    if (reveal.length) n.reveal = reveal;
    else if (el.getAttribute(ATTR.hit) === '0') {
      const taker = el.getAttribute(ATTR.taker) ?? el.getAttribute(ATTR.cover);
      if (taker) n.taker = taker;
    }
  }

  /**
   * Whether what lies over an element hides it from sight. A page dimmed behind a dialog is hidden, by
   * the cut-off; a picture under a tint is a picture still, until next to nothing of it shows.
   */
  #hid(n: SNode): boolean {
    const hit = n.el.getAttribute(ATTR.hit);
    if (hit === null) return false;
    const veil = Number(n.el.getAttribute(ATTR.veil) ?? (hit === '0' ? 1 : 0));
    return veil > 0 && veil >= (n.role === 'img' ? 1 - this.#cut.opacity : this.#cut.veil);
  }

  /** What a person does with what covers an element: scrolls it clear, or puts the cover away. */
  #past(n: SNode, at: Within, cover: SNode): RevealAction {
    return (
      this.#backToColumn(n, at) ?? this.#clearOf(n, at, cover) ?? { action: 'dismiss', target: cover.ref }
    );
  }

  /**
   * A title that went to the edge of its box and stuck there, under the others that did: the box is turned back
   * to where its column stands. Undefined for anything else, and where the column is there.
   */
  #backToColumn(n: SNode, at: Within): RevealAction | undefined {
    const table = n.role === 'columnheader' && this.#barOf(n) === n ? n.el.closest(TABLE) : undefined;
    if (!table) return undefined;
    const { under } = columns((e) => {
      const b = this.byEl.get(e)?.box;
      return b && { left: b.x, top: b.y, right: b.x + b.w, width: b.w };
    });
    const cell = [...table.querySelectorAll(CELL)].find(
      (e) => !e.matches(`[${ATTR.stays}]`) && under(n.el, e),
    );
    const stands = cell && this.byEl.get(cell)?.box;
    for (let c = at.cuts; stands && c && !c.frame; c = c.out) {
      const { min, max } = rangeOf(numbers(c.scroll), c.how);
      const dx = scrollDelta(stands, c.node.box!, 'x', min.x, max.x);
      if (dx) return this.#turn(c.node.ref, dx, 0);
    }
    return undefined;
  }

  /** What stands out of the window of a page whose style lets no person scroll it. */
  readonly #behindStill: SNode[] = [];

  /**
   * What is called by the words in it is seen where they are: a heading round a link, a cell round a
   * badge, a button round its label lies under what covers every word in it, though its box shows
   * beside them.
   */
  #wordLevels(within: Within[]): void {
    if (!this.nodes.some((n) => n.cover)) return;
    /** What stands in each element: whether anything there shows, and what covers the words that do not. */
    const inside = new Map<string, { shows: boolean; cover?: SNode }>();
    // From the last to the first, so what an element holds is told before it.
    for (let k = this.nodes.length - 1; k >= 0; k--) {
      const n = this.nodes[k]!;
      const it = inside.get(n.ref) ?? { shows: false };
      const words = n.level !== 'hidden' && !!this.#ownText(n);
      if (words || SHOWS.test(n.tag) || CONTROLS.has(n.role) || n.el.hasAttribute('data-pb-before')) {
        if (n.cover) it.cover ??= this.byRef.get(n.cover);
        else if (n.level !== 'hidden') it.shows = true;
      }
      if (!words && !it.shows && it.cover && n.level === 'visible' && NAME_FROM_CONTENT.has(n.role)) {
        n.level = 'reachable';
        n.cover = it.cover.ref;
        n.reveal = [this.#past(n, within[k]!, it.cover)];
        n.taker = undefined;
      }
      if (!n.parent || (!it.shows && !it.cover)) continue;
      const up = inside.get(n.parent);
      if (!up) inside.set(n.parent, it);
      else {
        up.shows ||= it.shows;
        up.cover ??= it.cover;
      }
    }
  }

  #barOf(n: SNode): SNode | undefined {
    const el = n.el.closest(`[${ATTR.stays}]`);
    return el ? this.byEl.get(el) : undefined;
  }

  /** What stays in place while the page scrolls, in the order of the page. */
  readonly #staying: SNode[] = [];
  #bars?: SNode[];
  /**
   * What stays in place in front of the page: bars, banners, panels and the sheets behind them. One
   * that something of the page shows through (a picture behind the page) is not in front of it.
   */
  #barsOver(): SNode[] {
    if (this.#bars) return this.#bars;
    const covering = new Set<SNode | undefined>();
    const met: SNode[] = [];
    // Hit tests look at what is in the window alone.
    for (const n of this.nodes) {
      if (!n.box || !intersect(n.box, this.viewport)) continue;
      if (!n.el.hasAttribute(ATTR.hit)) continue;
      if (!this.#hid(n)) met.push(n);
      else {
        const cover = this.byRef.get(n.el.getAttribute(ATTR.cover) ?? '');
        if (cover) covering.add(this.#barOf(cover));
      }
    }
    const within = (n: Box, b: Box) =>
      n.x >= b.x && n.y >= b.y && n.x + n.w <= b.x + b.w && n.y + n.h <= b.y + b.h;
    this.#bars = this.#staying.filter(
      (b) =>
        covering.has(b) ||
        !met.some((n) => within(n.box!, b.box!) && !b.el.contains(n.el) && !this.#barOf(n)),
    );
    return this.#bars;
  }

  /** The boxes that move an element as they scroll, the nearest first: none beyond what stays in place. */
  #scrollers(at: Within): Scroller[] {
    const out: Scroller[] = [];
    for (let c = at.cuts; c; c = c.out) {
      if (at.stays && !at.stays.el.contains(c.node.el)) return out;
      if (c.scroll) out.push({ target: c.node.ref, box: c.node.box!, ...rangeOf(numbers(c.scroll), c.how) });
      if (c.frame) return out;
    }
    if (!at.stays) out.push({ target: 'page', box: this.viewport, ...this.#pageRange });
    return out;
  }

  /**
   * What a person does with an element behind something that stays in place (a cookie banner, a
   * table's own header): scroll until it stands clear of all such. Undefined where the cover moves
   * with the element, or no scrolling clears it (a panel over the whole window). One longer than what
   * they leave free is brought there by its beginning, where its words start.
   */
  #clearOf(n: SNode, at: Within, cover: SNode): RevealAction | undefined {
    const bar = this.#barOf(cover);
    if (!bar?.box || !n.box || bar.el.contains(n.el)) return undefined;
    const bars = this.#barsOver().filter((b) => !b.el.contains(n.el));
    const b = n.box;
    for (const s of this.#scrollers(at)) {
      const show = intersect(s.box, this.viewport);
      if (!show) continue;
      for (const axis of ['y', 'x'] as const) {
        const size = axis === 'y' ? 'h' : 'w';
        if (b[size] > show[size]) continue;
        for (const to of [
          show[axis] + (show[size] - b[size]) / 2,
          bar.box[axis] - b[size] - 1,
          bar.box[axis] + bar.box[size] + 1,
        ]) {
          const by = Math.round(Math.min(s.max[axis], Math.max(s.min[axis], b[axis] - to)));
          const there = { ...b, [axis]: b[axis] - by };
          if (!by || there[axis] < show[axis] - 1 || there[axis] + b[size] > show[axis] + show[size] + 1)
            continue;
          if (bars.some((o) => intersect(o.box!, there))) continue;
          return this.#turn(s.target, axis === 'x' ? by : 0, axis === 'y' ? by : 0);
        }
      }
      for (const axis of ['y', 'x'] as const) {
        const by = this.#beginningClear(n, b, show, s, bars, axis);
        if (by) return this.#turn(s.target, axis === 'x' ? by : 0, axis === 'y' ? by : 0);
      }
    }
    return undefined;
  }

  /** How far to scroll so that a thing begins right behind the bars at the edge it is read from; none where it cannot. */
  #beginningClear(n: SNode, b: Box, show: Box, s: Scroller, bars: SNode[], axis: 'x' | 'y'): number {
    const size = axis === 'y' ? 'h' : 'w';
    // Told from the edge it is read from: from the right, where its words are.
    const turned = axis === 'x' && n.el.closest('[dir]')?.getAttribute('dir') === 'rtl';
    const span = (x: Box): [number, number] =>
      turned ? [-x[axis] - x[size], -x[axis]] : [x[axis], x[axis] + x[size]];
    let [from, to] = span(show);
    const beside = { ...b, [axis]: show[axis], [size]: show[size] };
    const over = bars.flatMap((o) => intersect(o.box!, beside) ?? []).map(span);
    const least = this.#cut.sliver;
    for (const [start, end] of over.sort((x, y) => x[0] - y[0])) {
      // A border, or a line of the page beside a bar, is no place to stand.
      if (start - from < least) from = Math.max(from, end + 1);
      else {
        to = start;
        break;
      }
    }
    const first = span(b)[0];
    const by = (turned ? -1 : 1) * (first - from);
    const scroll = Math.round(Math.min(s.max[axis], Math.max(s.min[axis], by)));
    const there = first - (turned ? -scroll : scroll);
    return there >= from - 1 && there <= to - least ? scroll : 0;
  }

  /**
   * What a page draws a second time, over its table, for the columns that stay is there once: in its row, seen and
   * pressed where it is drawn again.
   */
  #seenAgain(): void {
    const all = (e: Element) => [e, ...e.querySelectorAll('*')].flatMap((x) => this.byEl.get(x) ?? []);
    for (const [table, cells] of this.#again) {
      const under = cells[0]?.[1].closest(TABLE);
      const unseen = (t: Element | null) => !t || this.byEl.get(t)?.level === 'hidden';
      const covered = (c: Element) =>
        under?.contains(this.byRef.get(this.byEl.get(c)?.cover ?? '')?.el ?? null);
      // Of two in one place that are never seen at once (a slide faded out over the next), neither is a copy.
      if (!under || unseen(table) || unseen(under) || cells.some(([c]) => covered(c))) continue;
      for (const [cell, own] of cells) {
        const [drawn, there] = [all(cell), all(own)];
        const alike = drawn.length === there.length && drawn.every((d, i) => d.tag === there[i].tag);
        for (const [i, n] of (alike ? there : there.slice(0, 1)).entries()) {
          const { level, reveal, why, cover, taker, box, ref, press = ref, pressAt } = drawn[i];
          Object.assign(n, { level, reveal: reveal && [...reveal], why, cover, taker, box, press, pressAt });
        }
      }
      for (const n of all(table)) {
        n.level = 'hidden';
        n.why = 'drawn a second time, over the table it stands in';
        n.reveal = undefined;
      }
    }
  }

  /** A control the page draws itself is seen, and pressed, where its drawing is. */
  #faces(known: Known): void {
    if (!this.hasGeometry) return;
    for (const n of this.nodes) {
      // The words of one of no size are pressed where they are, on what it stands in.
      const on = this.byRef.get(n.el.getAttribute(ATTR.flat) ?? '');
      if (on) {
        n.press = on.ref;
        n.pressAt = n.spot;
      }
      const list = drawnList(this, n, known);
      if (list) {
        const { drawn, chosen, prompt, box, press, open } = list;
        n.level = drawn.level;
        n.reveal = drawn.reveal && [...drawn.reveal];
        n.why = drawn.why;
        n.cover = drawn.cover;
        n.taker = undefined;
        n.box = box;
        n.value = chosen;
        n.list = { chosen, ...(prompt ? { prompt } : {}), drawn: drawn.ref };
        if (press) n.press = press.ref;
        if (open !== undefined) n.states.push(open ? 'expanded' : 'collapsed');
        for (const e of [drawn.el, ...drawn.el.querySelectorAll('*')]) this.#chosen.add(e);
        continue;
      }
      const through = pressedThrough(this, n);
      if (through) n.press = through.ref;
      const face = faceOf(this, n, known);
      if (!face) continue;
      const { drawn, at, seen = drawn } = face;
      n.level = seen.level;
      n.reveal = seen.reveal && [...seen.reveal];
      n.why = undefined;
      n.cover = seen.cover;
      n.taker = face.taker;
      // Drawn by the style of its label, it stands where it is itself.
      if (at) n.pressAt = at;
      else n.box = drawn.box;
      if (!face.own) n.press = drawn.ref;
    }
    this.#seenAgain();
    const boxes = this.nodes.filter((n) => n.role === 'combobox' && n.level !== 'hidden');
    const open = boxes.filter((n) => n.states.includes('expanded'));
    if (!open.length) return;
    // Those that name no list have the one beside them.
    const free = this.nodes.filter(
      (l) =>
        l.role === 'listbox' &&
        l.tag !== 'select' &&
        l.level !== 'hidden' &&
        !boxes.some((n) => isListOf(l, n)),
    );
    for (const n of open) {
      if (!opensOf(n).length) n.opens = listBeside(this, n, free)?.el;
      for (const o of pickedIn(this, n, opensOf(n))) o.states.push('selected');
    }
  }

  /**
   * A frame's content is only as visible as the frame: a frame's own hit tests cannot see a modal
   * dialog or a cover in the page around it. Content of a hidden frame is hidden; content of a frame
   * that must be opened or uncovered first needs the frame's steps for it before its own. Scrolling
   * is not one of them: each element's own steps bring it into view through every box around it.
   */
  #frameLevels(within: Within[]): void {
    for (const [k, n] of this.nodes.entries()) {
      const { frame } = within[k]!;
      if (n.level === 'hidden') continue;
      if (!frame || frame.level === 'visible') continue;
      if (frame.level === 'hidden') {
        n.level = 'hidden';
        n.reveal = undefined;
        continue;
      }
      const first = (frame.reveal ?? []).filter((r) => r.action !== 'scroll' && r.action !== 'resize');
      if (!first.length) continue;
      n.level = 'reachable';
      n.reveal = [...first, ...(n.reveal ?? [])];
    }
  }

  /**
   * An open modal dialog makes everything outside it inert, wherever it is (deep test): the hit
   * tests only see what lies under the dialog's box, so a node elsewhere (off screen, in a scroller)
   * needs the dialog closed first, before its own reveal steps.
   */
  #modalLevels(): void {
    this.#lockedLevels();
    const modals = this.nodes.filter((m) => m.el.getAttribute(ATTR.modal) === '1' && m.level === 'visible');
    if (!modals.length) return;
    for (const n of this.nodes) {
      if (n.level === 'hidden') continue;
      for (const m of modals) {
        if (m === n || m.el.contains(n.el) || n.el.contains(m.el)) continue;
        if (n.reveal?.some((r) => r.action === 'dismiss' && r.target === m.ref)) continue;
        n.level = 'reachable';
        n.reveal = [{ action: 'dismiss', target: m.ref }, ...(n.reveal ?? [])];
      }
    }
  }

  /**
   * An open dialog often holds the page behind it still: what stands out of the window then is reached
   * by closing the dialog and scrolling, as it was before.
   */
  #lockedLevels(): void {
    if (!this.#behindStill.length) return;
    const dialog = this.nodes.find(
      (m) => /^(dialog|alertdialog)$/.test(m.role) && m.level === 'visible' && !!m.box,
    );
    const { min, max } = this.#pageHolds;
    for (const n of dialog ? this.#behindStill : []) {
      if (dialog!.el.contains(n.el) || n.el.contains(dialog!.el)) continue;
      const dx = scrollDelta(n.box!, this.viewport, 'x', min.x, max.x, this.#cut.sliver);
      const dy = scrollDelta(n.box!, this.viewport, 'y', min.y, max.y, this.#cut.sliver);
      if (dx === undefined || dy === undefined) continue;
      n.level = 'reachable';
      n.why = undefined;
      n.reveal = [
        { action: 'dismiss', target: dialog!.ref },
        { action: 'scroll', target: 'page', dx, dy },
      ];
    }
  }

  /** An expand/open target that is itself off screen must be revealed first. */
  #chainReveals(): void {
    for (const n of this.nodes) {
      for (let guard = 0; guard < 5; guard++) {
        const first = n.reveal?.[0];
        if (!first || !/^(expand|open|select|hover)$/.test(first.action)) break;
        const t = this.byRef.get(first.target);
        if (!t || t.level === 'visible') break;
        if (t.level === 'hidden') {
          n.level = 'hidden';
          n.reveal = undefined;
          break;
        }
        const before = t.reveal ?? [];
        n.reveal = [...before, ...n.reveal!];
        if (!before[0] || !/^(expand|open|select|hover)$/.test(before[0].action)) break;
      }
    }
  }

  // ---------- pre-map: sections ----------

  #sections(within: Within[]): void {
    let lastHeading = '';
    const titles = new Map<SNode, string>();
    const titleOf = (a: SNode): string => {
      let t = titles.get(a);
      if (t === undefined)
        titles.set(
          a,
          (t = a.name || norm(a.el.querySelector('h1,h2,h3,h4,h5,h6,legend,caption')?.textContent) || a.role),
        );
      return t;
    };
    for (const [k, n] of this.nodes.entries()) {
      if (n.role === 'heading' && n.level !== 'hidden') lastHeading = n.name;
      const { landmark } = within[k]!;
      n.section = landmark ? titleOf(landmark) : lastHeading || undefined;
    }
  }

  // ---------- pre-map: labels ----------

  #ownText(n: SNode): string {
    const parts = textsOn(n.el);
    return parts.length ? norm(parts.join(' ')) : '';
  }

  /** What each control is called where the page does not say it on the control: its label, else words near it. */
  #labels(known: Known): void {
    const bare: SNode[] = [];
    for (const c of this.nodes) {
      if (!CONTROLS.has(c.role)) continue;
      const text = explicitLabel(c.el, known);
      if (text) {
        const el = c.el.closest('label') ?? known.labelsOf(c.el)[0];
        c.label = { ref: (el ? this.byEl.get(el)! : c).ref, text };
      } else if (!c.el.hasAttribute('aria-label') && !c.el.hasAttribute('aria-labelledby')) bare.push(c);
    }
    if (!bare.length) return;
    const names = (c: SNode, at: SNode, words: string) => {
      c.label = { ref: at.ref, text: words, near: true };
      const hint = norm(
        c.el.getAttribute(ATTR.words) || c.el.getAttribute('placeholder') || c.el.getAttribute('title'),
      );
      if (!c.name || c.name === hint) c.name = words;
    };
    // A label of a box round a control says it of what is in the box (a slider's thumb in its rail).
    for (const at of this.nodes) {
      if (at.tag !== 'label' || at.level === 'hidden') continue;
      const box = this.#labelled(at, known);
      const words = box && !CONTROLS.has(box.role) && textsOn(at.el).length ? contentText(at.el, known) : '';
      if (words) for (const c of bare) if (c.el !== box!.el && box!.el.contains(c.el)) names(c, at, words);
    }
    /** What stands in a control or in the label of one is that control's: its words call none beside it. */
    const kept = new Set<string>();
    const texts = this.nodes.filter((n) => {
      if (
        kept.has(n.parent ?? '') ||
        keepsItsWords(n.role) ||
        (n.tag === 'label' && this.#ownedLabel(n, known))
      ) {
        kept.add(n.ref);
        return false;
      }
      // Text found only in pixels (OCR) never names a control of the tree: a menu word read above an
      // editor is not its label. Neither do the words a drop-down shows as chosen.
      return n.level !== 'hidden' && !n.src && !this.#chosen.has(n.el) && !!this.#ownText(n);
    });
    const left = bare.filter((c) => !c.label);
    for (const [c, { at, words }] of nearWords(this, left, texts, known)) names(c, at, words);
  }

  /** What a label says whose it is: what its `for` names, else the first control in it. */
  #labelled(label: SNode, known: Known): SNode | undefined {
    const id = label.el.getAttribute('for');
    const el = id
      ? known.byId(label.el, id)
      : [...label.el.querySelectorAll('*')].find((e) => INTERACTIVE.has(this.byEl.get(e)?.role ?? ''));
    return el ? this.byEl.get(el) : undefined;
  }

  /** Whether a label says whose it is, and that one is there for a person to see. */
  #ownedLabel(label: SNode, known: Known): boolean {
    const n = this.#labelled(label, known);
    return !!n && n.level !== 'hidden';
  }

  /** Nodes at or above a level: human mode sees visible + reachable. */
  inView(mode: 'human' | 'full'): SNode[] {
    return mode === 'full' ? this.nodes : this.nodes.filter((n) => n.level !== 'hidden');
  }

  levelCounts(): Record<Level, number> {
    const c: Record<Level, number> = { visible: 0, reachable: 0, hidden: 0 };
    for (const n of this.nodes) c[n.level]++;
    return c;
  }
}
