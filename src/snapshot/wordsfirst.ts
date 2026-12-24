// The words-first locator.
//
// The quoted words are found first (text nodes and names held in attributes, in the page, open
// shadow roots and same-origin frames), then each hit takes the type's routes to an element of the
// type: on it, linked (label for, wrapping label, aria-labelledby), shared box (the nearest box
// holding exactly one) and flat run (labels and controls in one box, taking turns), both told in
// `besides.ts` and never of a control with a label of its own, but for a column's title, which
// names the controls under it; column band (the cells under a column header), row label (a
// row named by its label cell, only when a clue marks a label column), value beside (a read-only
// value right of its label, else just below), linked name (a container named from elsewhere: a
// tab, aria-controls, aria-labelledby, a heading at its top) and heading before (or just before it;
// asked with linked name), attributes (names
// in id, name, title, href, src, data-testid and class, cleaned into words), glyph and icon name
// (a button named by its look) and picture (the drawn shape against reference icons).
// What is left goes through the human checks (shown, not behind an open modal dialog); the
// composite then decides among the final candidates (boxes, levels, cover) where a step needs it.
//
// `wordsFirst` runs on the frame, with the environment supplying boxes, visibility and roles.

import {
  type Category,
  type Description,
  GLOBAL_PREFIXES,
  ICON_MEANINGS,
  iconNamesOf,
  meaningsOfName,
  SEVERITIES,
  SEVERITY_SHAPES,
  withoutLibrary,
  wordsFit,
} from '../element-types/index.ts';
import { lettersIn, PbError } from '../registry/index.ts';
import { besides, calledBy, ligature } from './besides.ts';
import { columns, parentOf, ROW, TABLE, tableOf } from './columns.ts';
import type { Drawn } from './drawing.ts';
import { cssIn, cssIs, cssRead } from './framecss.ts';
import { byIdFrom, naming } from './ids.ts';
import { ATTR } from './model.ts';
import { pageOrder } from './order.ts';
import { INPUT_ROLES, OPENS_LIST, TAG_ROLES } from './roles.ts';
import { bodyOf } from './written.ts';

interface WordsQuery {
  /** The quoted words (absent for a type named by its look alone, or a column with no words). */
  words?: string;
  /** Whether words are the ones meant, as the step's quotes and comparison word have it. */
  fits?: (words: string) => boolean;
  /** They are to begin or end what is said: a piece of it that does says nothing of the whole. */
  whole?: boolean;
  /** The type's routes, in order. */
  routes: string[];
  /** A CSS selector that holds every element of the type (a superset; isType decides). */
  sel: string;
  /** The type's roles (empty: the selector alone decides). */
  roles: string[];
  /** The type's own CSS, when it is defined by one. */
  css?: string;
  /** Only elements with no words of their own. */
  wordless?: boolean;
  /** Named only through a column header (Column). */
  columnOnly?: boolean;
  /** Looked for in a line of a grid with no markup: words over it may be its column's title, whatever draws them. */
  inLine?: boolean;
  /** Human mode: words must be drawn, unless the type allows hidden names. */
  human: boolean;
  hiddenNames?: boolean;
  /** The icon meaning a look-named type stands for: glyphs and cleaned names. */
  look?: { means: string; glyphs: string[]; names: string[]; fingerprints?: string[]; tokens?: string[] };
  /** Attribute-name cleaning: platform prefixes and noise words to drop. */
  clean?: { prefixes: string[]; noise: string[]; pattern?: string };
  /** Several answers wanted (every, plurals): no single-answer checks. */
  every?: boolean;
  /** More attributes that hold names (a built-in profile's, such as data-automation-id). */
  attrs?: string[];
}

export interface WordsEnv {
  /** Where to look: documents and shadow roots, in page order. */
  roots: (Document | ShadowRoot)[];
  /** An element's box, in one frame of reference; undefined when it has none. */
  box: (
    el: Element,
  ) =>
    | { left: number; top: number; right: number; bottom: number; width: number; height: number }
    | undefined;
  /** Whether a person sees it (shown, opacity, visibility). */
  shown: (el: Element) => boolean;
  /** Whether a text node's words are drawn where a person sees them (not pushed out or clipped). */
  inked?: (text: Text) => boolean;
  roleOf: (el: Element) => string;
  /** Whether an element is of the type, when a query defines it (otherwise roles and css decide). */
  isType?: (el: Element) => boolean;
  /** The computed style values the label-column clue compares (optional). */
  style?: (el: Element) => string;
  /** What a control is called where its name is what a person knows it by: in an app's window (optional). */
  called?: (el: Element) => string | undefined;
  /** What an SVG icon's drawing shows, told from every meaning's icons (optional). */
  drawnAs?: (svg: Element) => Drawn | undefined;
}

interface WordsResult {
  found: Element[];
  /** One line per answer: how it was reached. */
  route: string[];
  /** Why nothing was found, when nothing was. */
  why?: string;
  /** Icons drawn as like the meaning looked for as another one, when nothing was found: neither is guessed. */
  either?: { el: Element; means: string[] }[];
}

/** Whether an element has words of its own on it that a person reads: any text but an icon font's. */
export function hasWords(el: Element): boolean {
  // A control's shown words are noted as it is read: none, where all of them are for screen readers.
  if (el.getAttribute('data-pb-shown') === '') return false;
  if (!(el.textContent ?? '').trim()) return false;
  const w = el.ownerDocument.createTreeWalker(el, 4);
  for (let n = w.nextNode(); n; n = w.nextNode())
    if ((n as Text).data.trim() && !ligature((n as Text).parentElement!)) return true;
  return false;
}

/** What an element's ::before and ::after draw, before and after its own text, and the name of a glyph drawn there. */
const drawn = (el: Element): { before: string; after: string; name: string } => ({
  before: el.getAttribute('data-pb-before') ?? '',
  after: el.getAttribute('data-pb-after') ?? '',
  name: el.getAttribute('data-pb-glyph-name') ?? '',
});

/** The tags of what stands in a line of words as a part of it, and what makes one a thing of its own. */
const PIECES = ['a', 'abbr', 'b', 'code', 'em', 'i', 'mark', 'small', 'span', 'strong', 'sub', 'sup', 'u'];
const NO_PIECE = 'input, select, textarea, button';
/** What stands in a line of words as a part of it: a link or a mark, with nothing in it but words. */
const PIECE = `:is(${PIECES.join(', ')}):not(:has(${NO_PIECE}))`;
/** The same of one element, with no selector read for it: asked of every element of a page. */
export const isPiece = (el: Element): boolean =>
  PIECES.includes(el.localName) && !(el.children.length && el.querySelector(NO_PIECE));

/** The texts in a part of the page, in its order. */
function* textsIn(n: Node): Generator<Text> {
  if (n.nodeType === 3) yield n as Text;
  else for (const c of n.childNodes) yield* textsIn(c);
}

/** Words with one space between each two, whatever white space the markup has. */
const norm = (s: string | null | undefined) => (s ?? '').replace(/[\s ​]+/g, ' ').trim();

/** Find elements of a type by the quoted words, words first. */
export function wordsFirst(q: WordsQuery, env: WordsEnv): WordsResult {
  const route: string[] = [];
  const same = (t: string | null | undefined) => !!q.fits?.(norm(t));
  const idOf = (el: Element) => {
    const t = norm(el.textContent).slice(0, 24);
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${t ? ` "${t}"` : ''}`;
  };
  const matches = (el: Element, sel: string) => {
    try {
      return !!el.matches && el.matches(sel);
    } catch {
      return false;
    }
  };
  const isType = (el: Element): boolean => {
    if (q.sel !== '*' && !cssIs(el, q.sel)) return false;
    if (env.isType) return env.isType(el);
    if (q.css && cssIs(el, q.css)) return true;
    if (!q.roles.length) return !q.css;
    return q.roles.includes(env.roleOf(el));
  };
  // Each box is searched once: many words may stand in one.
  const searched = new Map<Element | Document | ShadowRoot, Element[]>();
  const allOfType = (scope: Element | Document | ShadowRoot): Element[] => {
    let all = searched.get(scope);
    if (!all) {
      searched.set(scope, (all = cssIn(scope, q.sel).filter(isType)));
    }
    return all;
  };
  const ownWords = (el: Element) => norm(el.textContent);
  /** What a piece of a line of words (a link, a mark) stands in; any other element is it. */
  const lineOf = (el: Element): Element =>
    el.matches(PIECE) && el.parentElement && !isType(el) ? lineOf(el.parentElement) : el;
  // A drawn "*" marks a required control and is left out of the words used for matching.
  const noStar = (t: string) => (/^\s*\*\s*$/.test(t) ? '' : t);
  const typed = (el: Element): Element | undefined => {
    for (let e: Element | null = el, up = 0; e && up < 8; e = parentOf(e), up++) if (isType(e)) return e;
    return undefined;
  };
  const roots = env.roots;
  const CONTROL =
    'button, input:not([type=hidden]), select, textarea, [role=button], [role=checkbox], [role=radio], [role=textbox], [role=combobox], [role=switch], [role=slider], [role=spinbutton], [contenteditable=true]';

  // ---- names in attributes, cleaned into words ----
  const clean = (v: string, kind: string): string => {
    let s = v;
    if (kind === 'href' || kind === 'src' || kind === 'use') {
      // A fragment link or a sprite symbol: the fragment; otherwise the last path part, without
      // its extension, query or hash.
      const hash = s.indexOf('#');
      if (hash >= 0 && (kind === 'use' || hash === 0)) s = s.slice(hash + 1);
      else s = (s.split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '').replace(/\.[a-z0-9]{1,5}$/i, '');
    }
    // The consonant-pair pattern: `pxTable`, `czButton` drop their prefix.
    if (q.clean?.pattern) s = s.replace(new RegExp(q.clean.pattern), '');
    const words = s
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .replace(/[-_./:\d]+/g, ' ')
      .toLowerCase()
      .split(' ')
      .filter(Boolean);
    const pre = q.clean?.prefixes ?? [];
    const noise = q.clean?.noise ?? [];
    while (words.length > 1 && pre.includes(words[0])) words.shift();
    return words.filter((w) => !noise.includes(w)).join(' ');
  };
  const cleanSame = (v: string, kind: string) => {
    const c = clean(v, kind);
    if (!c || !q.words) return false;
    const want = q.words
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
    return c === want || c.replace(/ /g, '') === want.replace(/ /g, '');
  };

  // ---- 1. the words first ----
  const HIDDEN_ATTRS = ['aria-label', 'title', 'alt'];
  /** Words found: the element that holds them, how, and each text of it that is them. */
  interface Hit {
    el: Element;
    how: string;
    texts: Text[];
  }
  /** The words beside fields of the type that stand in several pieces of one line: texts, links and marks one after the other. */
  function* runsBeside(
    root: Document | ShadowRoot | Element,
  ): Generator<{ el: Element; words: string; texts: Text[] }> {
    const seen = new Set<Element>();
    for (const c of allOfType(root))
      for (let el = parentOf(c), up = 0; el && up < 3 && !seen.has(el); el = parentOf(el), up++) {
        seen.add(el);
        let run: Node[] = [];
        const said = () => {
          const texts = run.flatMap((n) => [...textsIn(n)]);
          return { el: el!, words: norm(texts.map((t) => t.data).join('')), texts };
        };
        for (const n of [...el.childNodes, undefined]) {
          if (n && (n.nodeType === 3 || (n.nodeType === 1 && (n as Element).matches(PIECE)))) {
            run.push(n);
            continue;
          }
          if (run.length > 1) yield said();
          run = [];
        }
      }
  }
  const hitsFor = (): Hit[] => {
    const out = new Map<Element, Hit>();
    const labels = new Map<Element, Hit>();
    const add = (el: Element, how: string, text?: Text) => {
      const hits = how === 'label' ? labels : out;
      const had = hits.get(el) ?? { el, how, texts: [] };
      if (text) had.texts.push(text);
      hits.set(el, had);
    };
    for (const r of roots) {
      const doc = 'documentElement' in r ? r : r.ownerDocument;
      const start = 'documentElement' in r ? (bodyOf(r) ?? r) : r;
      const w = doc.createTreeWalker(start, 4);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const p = (n as Text).parentElement;
        const words = (n as Text).data;
        if (!p || !words.trim() || ligature(p)) continue;
        // `City:` calls the field beside it City, and is itself no Text called so.
        const how = same(words) ? 'text' : same(calledBy(words)) ? 'label' : undefined;
        if (how && (!q.human || !env.inked || env.inked(n as Text))) add(p, how, n as Text);
      }
      for (const el of r.querySelectorAll('[placeholder]'))
        if (same(el.getAttribute(ATTR.words) ?? el.getAttribute('placeholder'))) add(el, 'placeholder');
      // Names only a screen reader hears count in human mode only for types that allow them.
      if (!q.human || q.hiddenNames)
        for (const el of r.querySelectorAll('[aria-label],[title],[alt]'))
          for (const a of HIDDEN_ATTRS) if (same(el.getAttribute(a))) add(el, a);
    }
    // Words split over inline pieces ("Sub" + "scribe"): whole texts of the type's elements and of
    // short boxes compared instead.
    if (!out.size)
      for (const r of roots)
        for (const el of allOfType(r)) {
          if (!same(ownWords(el))) continue;
          if (q.human && env.inked) {
            const w = el.ownerDocument.createTreeWalker(el, 4);
            let drawn = true;
            for (let n = w.nextNode(); n && drawn; n = w.nextNode())
              if ((n as Text).data.trim() && !env.inked(n as Text)) drawn = false;
            if (!drawn) continue;
          }
          add(el, 'whole text');
        }
    // A field's words cut in pieces by a link or a mark among them ("I agree to the" + "Terms").
    if (!out.size && q.routes.includes('shared box'))
      for (const run of roots.flatMap((r) => [...runsBeside(r)]))
        if (same(run.words) || same(calledBy(run.words))) {
          if (!q.human || !env.inked || run.texts.every(env.inked))
            add(run.el, 'words in pieces', run.texts[0]);
        }
    // Words drawn by::before or::after: a label from attr(), a unit, a badge count, an
    // icon's alt text; read with the element's own text in drawn order.
    if (!out.size)
      for (const r of roots)
        for (const el of r.querySelectorAll('[data-pb-before],[data-pb-after]')) {
          if (el.children.length > 3) continue;
          const d = drawn(el);
          if (!d.before && !d.after && !d.name) continue;
          const own = ownWords(el);
          const b = noStar(d.before);
          const a = noStar(d.after);
          if (!b && !a && !d.name) continue;
          const full = norm(`${b} ${own} ${a}`);
          const joined = norm(`${b}${own}${a}`);
          if (same(full) || same(joined))
            add(el, `drawn by ${[b ? '::before' : '', a ? '::after' : ''].filter(Boolean).join(' and ')}`);
          else if (d.name && same(d.name)) add(el, 'drawn glyph alt text');
        }
    return [...out.values(), ...labels.values()];
  };

  // ---- human checks ----
  const modal = (() => {
    for (const r of roots)
      for (const m of r.querySelectorAll('dialog[open], [aria-modal="true"]'))
        if (env.shown(m) && (m.getAttribute('aria-modal') === 'true' || matches(m, ':modal'))) return m;
    return undefined;
  })();
  const reachable = (el: Element) => {
    if (!modal) return true;
    for (let e: Element | null = el; e; e = parentOf(e)) if (e === modal) return true;
    return false;
  };
  const B = (el: Element) => env.box(el);
  const cx = (b: { left: number; width: number }) => b.left + b.width / 2;
  const cy = (b: { top: number; height: number }) => b.top + b.height / 2;
  const contains = (a: Element, b: Element) => {
    for (let e: Element | null = b; e; e = parentOf(e)) if (e === a) return true;
    return false;
  };

  // ---- 2. routes from a hit to an element of the type ----
  const CONTROL_SEL =
    'button, a[href], input:not([type="hidden"]), select, textarea, option, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="listbox"], [role="textbox"], [role="tab"], [role="option"], [role="menuitem"], [role="slider"]';
  const linked = (hit: Element): [Element | undefined, string] => {
    const label = hit.closest('label');
    if (label) {
      const f = label.getAttribute('for');
      if (f) {
        const c = byIdFrom(label, f);
        if (c && isType(c)) return [c, 'label for'];
      }
      const c = [...label.querySelectorAll('*')].find(isType);
      if (c) return [c, 'wrapping label'];
    }
    for (let e: Element | null = hit, up = 0; e && up < 2; e = e.parentElement, up++) {
      if (!e.id) continue;
      const by = naming(e, 'aria-labelledby').find(isType);
      if (by) return [by, 'aria-labelledby'];
    }
    return [undefined, ''];
  };
  const near = besides(env, { allOfType, isType, same });
  /** The fields a label calls whose `for` names the box round them: each that has no label of its own. */
  const inLabelledBox = (hit: Element): Element[] => {
    const label = hit.closest('label[for]');
    const box = label && byIdFrom(label, label.getAttribute('for')!);
    return box && !matches(box, CONTROL_SEL) ? allOfType(box).filter(near.bare) : [];
  };

  // ---- tables by boxes ----
  const leafCells = (scope: Element) =>
    [...scope.querySelectorAll('*')].filter(
      (e) => norm(e.textContent) && ![...e.children].some((c) => norm(c.textContent)) && env.shown(e),
    );
  const isHeaderish = (h: Element) => {
    // A title in a header cell is its column's or its row's, as the cell's role says.
    const cell = h.closest('th, [role=columnheader], [role=rowheader]');
    if (cell) return env.roleOf(cell) === 'columnheader';
    // A header row of plain words: the words share their line only with other plain words, and
    // values line up under them (column headers are never a read-only Field's label).
    const c = h.closest('td, [role=cell], [role=gridcell]') ?? h;
    const row = c.parentElement;
    const hb = B(c);
    if (!row || !hb) return false;
    const line = [...row.children].filter((k) => {
      const b = B(k);
      return !!b && Math.abs(cy(b) - cy(hb)) < hb.height / 2 + 2;
    });
    if (line.length < 2 || line.some((k) => k.matches(CONTROL) || k.querySelector(CONTROL))) return false;
    const t = tableOf(c);
    // Two values lined up under it are enough: stop counting there.
    let under = 0;
    for (const e of t.querySelectorAll('*')) {
      if (contains(c, e) || !norm(e.textContent) || [...e.children].some((x) => norm(x.textContent)))
        continue;
      const b = B(e);
      if (!b || b.top < hb.bottom - 2 || cx(b) < hb.left - 2 || cx(b) > hb.right + 2 || !env.shown(e))
        continue;
      if (++under >= 2) return true;
    }
    return false;
  };
  const { under, tableUnder, tablesUnder, headed: underTitle } = columns(env.box);
  const underHeader = (h: Element): Element[] => {
    if (!B(h)) return [];
    const t = tableUnder(h);
    const inColumn = (e: Element) => under(h, e);
    const typedIn = tablesUnder(h).flatMap(allOfType).filter(inColumn);
    if (typedIn.length) return typedIn;
    // A Field or a Column is a value cell under its header, whatever the type's own elements are.
    const cellsWanted =
      q.columnOnly ||
      q.routes.includes('value beside') ||
      (q.roles.length > 0 && q.roles.every((r) => r === 'cell' || r === 'gridcell'));
    if (!cellsWanted) return [];
    const cells = [...t.querySelectorAll('td, [role=cell], [role=gridcell], mat-cell')].filter(inColumn);
    if (cells.length) return cells;
    // Cells with no roles (div grids, custom tags): the leaf texts under the header.
    return leafCells(t).filter(inColumn);
  };
  /** Whether a cell sits under a column header of its table: it is then called by the header. */
  const headed = (c: Element): boolean => underTitle(c, (h) => env.roleOf(h) === 'columnheader');
  const valueBeside = (label: Element): [Element | undefined, string] => {
    const lb = B(label);
    if (!lb) return [undefined, ''];
    let scope: Element | null = label.closest('tr, dl, [role=row]');
    for (let a = label.parentElement, up = 0; !scope && a && up < 3; a = a.parentElement, up++)
      if (a.getElementsByTagName('*').length <= 40 && norm(a.textContent) !== norm(label.textContent))
        scope = a;
    scope ??= label.parentElement;
    if (!scope) return [undefined, ''];
    const cand = leafCells(scope).filter(
      (e) => e !== label && !e.closest(CONTROL) && !contains(e, label) && !contains(label, e),
    );
    const right = cand
      .filter((e) => {
        const b = B(e);
        return !!b && Math.abs(cy(b) - cy(lb)) < lb.height / 2 + 2 && b.left >= lb.right - 2;
      })
      .sort((a, b) => B(a)!.left - B(b)!.left);
    if (right[0]) return [right[0], 'value to the right'];
    const below = cand
      .filter((e) => {
        const b = B(e);
        return !!b && b.top >= lb.bottom - 2 && b.left < lb.right && b.right > lb.left;
      })
      .sort((a, b) => B(a)!.top - B(b)!.top);
    if (below[0]) return [below[0], 'value below'];
    return [undefined, ''];
  };

  // ---- rows named by a label column, only by a clue ----
  const cellsOf = (row: Element) =>
    [...row.children].filter(
      (c) =>
        c.matches('td, th, [role=cell], [role=gridcell], [role=rowheader], [role=columnheader]') ||
        norm(c.textContent),
    );
  // One answer per table per find; the clue is read on a sample of rows (the first 200 and this
  // one), so a table of 20,000 rows does not read every cell's style.
  const labelCols = new Map<Element, number>();
  const labelColumn = (row: Element): number => {
    const t = row.closest(TABLE) ?? row.parentElement;
    if (!t) return -1;
    const cells0 = cellsOf(row);
    for (let i = 0; i < cells0.length; i++) if (cells0[i].matches('th, [role=rowheader]')) return i;
    const had = labelCols.get(t);
    if (had !== undefined) return had;
    const k = labelColumnOf(t, row);
    labelCols.set(t, k);
    return k;
  };
  const labelColumnOf = (t: Element, row: Element): number => {
    const noHead = (r: Element) => !r.querySelector('th:not([scope=row]), [role=columnheader]');
    const head = [...t.querySelectorAll(ROW)].slice(0, 200).filter(noHead);
    const rows = head.includes(row) || !noHead(row) ? head : [...head, row];
    if (!rows.length) return -1;
    const cells = cellsOf(row);
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c.matches('th, [role=rowheader]')) return i;
    }
    if (rows.length < 2) return -1;
    const col = (i: number) => rows.map((r) => cellsOf(r)[i]).filter(Boolean);
    // Numbering running down a column (read on the first rows, in order).
    const first = head.map((r) => cellsOf(r)[0]).filter(Boolean);
    const nums = first.map((c) => Number(norm(c.textContent)));
    if (
      head.length >= 2 &&
      first.length === head.length &&
      nums.every((n, k) => Number.isInteger(n) && (k === 0 || n === nums[k - 1] + 1))
    )
      return 0;
    // A style kept down the column and unlike the other cells.
    if (env.style) {
      const width = Math.max(...rows.map((r) => cellsOf(r).length));
      for (let i = 0; i < Math.min(width, 2); i++) {
        const c = col(i);
        if (c.length !== rows.length) continue;
        const st = c.map((x) => env.style!(x));
        if (!st.every((x) => x === st[0])) continue;
        const others = rows.flatMap((r) => cellsOf(r).filter((_, k) => k !== i)).map((x) => env.style!(x));
        if (others.length && others.every((x) => x !== st[0])) return i;
      }
    }
    return -1;
  };

  // ---- containers named from elsewhere ----
  const HEAD = 'h1, h2, h3, h4, h5, h6, [role=heading], legend, caption';
  const PRESSED = 'a, button, [role=link], [role=button], [role=menuitem], [role=tab]';
  const linkedName = (hit: Element): [Element | undefined, string] => {
    const root = hit.getRootNode() as Document | ShadowRoot;
    const tab = hit.closest('[role=tab]');
    // A tab names its panel (aria-controls), else the panel at its place in the order.
    if (tab) {
      const ctl = (tab.getAttribute('aria-controls') ?? '').split(/\s+/).filter(Boolean);
      let panel: Element | undefined = ctl.map((id) => byIdFrom(tab, id)).find(Boolean) ?? undefined;
      let how = 'its tab (aria-controls)';
      if (!panel) {
        const list = tab.closest('[role=tablist]');
        const tabs = list ? [...list.querySelectorAll('[role=tab]')] : [];
        const panels = [...root.querySelectorAll('[role=tabpanel]')];
        const k = tabs.indexOf(tab);
        if (k >= 0 && tabs.length === panels.length) {
          panel = panels[k];
          how = 'its tab (paired by order)';
        }
      }
      if (panel) {
        if (isType(panel)) return [panel, how];
        const inner = allOfType(panel)[0];
        if (inner) return [inner, `${how}, inside its panel`];
      }
    }
    const ctl = hit.closest('[aria-controls]');
    if (ctl && !tab) {
      for (const id of (ctl.getAttribute('aria-controls') ?? '').split(/\s+/).filter(Boolean)) {
        const t = byIdFrom(ctl, id);
        if (t && isType(t)) return [t, 'aria-controls'];
      }
    }
    const [l, how] = linked(hit);
    if (l) return [l, how];
    // What a person presses calls itself, and no box round it: the first link of a menu is no name of the menu.
    const alone = norm(hit.textContent) && !hit.children.length && !hit.closest(PRESSED);
    const head = hit.closest(HEAD) ?? (alone ? hit : undefined);
    if (head) {
      // A heading at the top of the container (its first words), or just before it.
      for (let a = parentOf(head), up = 0; a && up < 4; a = parentOf(a), up++) {
        if (isType(a)) {
          const firstText = [...a.querySelectorAll('*')].find(
            (e) => norm(e.textContent) && !e.children.length,
          );
          // Not when the container also holds another heading of the same rank or higher: that is
          // another Section's label, and the container is their parent Section (the label rule).
          const rank = (h: Element) =>
            Number(/^h([1-6])$/i.exec(h.tagName)?.[1] ?? h.getAttribute('aria-level') ?? 2);
          const others = [...a.querySelectorAll(HEAD)].filter(
            (h) => h !== head && !contains(head, h) && rank(h) <= rank(head) && norm(h.textContent),
          );
          if (firstText && contains(head, firstText) && !others.length)
            return [a, `a heading at its top, ${up + 1} up`];
          break;
        }
      }
      let next: Element | null = q.routes.includes('heading before') ? head : null;
      for (let up = 0; next && up < 3; up++) {
        const sib = next.nextElementSibling;
        if (sib) {
          if (isType(sib)) return [sib, 'a heading just before it'];
          const inner = allOfType(sib)[0];
          if (inner && !norm(sib.textContent).replace(norm(inner.textContent), '').trim())
            return [inner, 'a heading just before it'];
          break;
        }
        next = next.parentElement;
      }
    }
    return [undefined, ''];
  };

  // ---- named by its look ----
  const fingerprint = (svg: Element): string => {
    const parts = [...svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse')].map(
      (p) => {
        const t = p.tagName.toLowerCase();
        const v =
          t === 'path'
            ? p.getAttribute('d')
            : ['cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'points', 'rx', 'ry']
                .map((a) => p.getAttribute(a) ?? '')
                .join(',');
        return `${t}:${(v ?? '')
          .replace(/\s+/g, ' ')
          .replace(/(\d+\.\d{2})\d+/g, '$1')
          .trim()}`;
      },
    );
    let h = 2166136261;
    const s = parts.join('|');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  };
  const iconNames = (el: Element): { v: string; kind: string }[] => {
    const out: { v: string; kind: string }[] = [];
    const take = (e: Element) => {
      for (const a of [
        'aria-label',
        'title',
        'data-icon',
        'data-testid',
        'name',
        'id',
        'icon',
        'svgicon',
        'fonticon',
      ])
        if (e.getAttribute(a)) out.push({ v: e.getAttribute(a)!, kind: a });
      for (const c of (e.getAttribute('class') ?? '').split(/\s+/).filter(Boolean))
        out.push({ v: c, kind: 'class' });
      const use = e.getAttribute('href') ?? e.getAttribute('xlink:href');
      if (e.tagName.toLowerCase() === 'use' && use) out.push({ v: use, kind: 'use' });
      if (e.tagName.toLowerCase() === 'img' && e.getAttribute('src'))
        out.push({ v: e.getAttribute('src')!, kind: 'src' });
      if (e.tagName.toLowerCase() === 'title' && norm(e.textContent))
        out.push({ v: norm(e.textContent), kind: 'svg title' });
      // Icon fonts by ligature (Material: <span class="material-icons">more_vert</span>).
      if (
        /material|icon|symbol/i.test(e.getAttribute('class') ?? '') &&
        !e.children.length &&
        norm(e.textContent)
      )
        out.push({ v: norm(e.textContent), kind: 'ligature' });
    };
    take(el);
    for (const e of el.querySelectorAll('*')) take(e);
    return out;
  };
  const lookOf = (el: Element): string | undefined => {
    const L = q.look!;
    const own = norm(el.textContent);
    if (own && L.glyphs.includes(own)) return `glyph "${own}"`;
    // A glyph drawn by::before or::after, on it or on a small part of it, and an icon-font
    // glyph named by the page's own stylesheet rule or the content's alt text.
    for (const e of [el, ...[...el.querySelectorAll('*')].filter((x) => !x.children.length).slice(0, 8)]) {
      const d = drawn(e);
      for (const [g, k] of [
        [norm(d.before), '::before'],
        [norm(d.after), '::after'],
      ])
        if (g && L.glyphs.includes(g)) return `glyph "${g}" drawn by ${k}`;
      if (d.name) {
        const c = clean(d.name, 'class')
          .split(' ')
          .filter(
            (w) =>
              ![
                'icon',
                'icons',
                'fa',
                'fas',
                'far',
                'bi',
                'pi',
                'k',
                'i',
                'x',
                'tool',
                'img',
                'glyph',
              ].includes(w),
          )
          .join(' ');
        if (c && L.names.includes(c)) return `drawn glyph named "${d.name}" (cleaned to "${c}")`;
        const words = norm(d.name).toLowerCase();
        if (L.names.includes(words)) return `drawn glyph's alt text "${d.name}"`;
      }
    }
    if (
      [...el.querySelectorAll('*')].some((e) => L.glyphs.includes(norm(e.textContent)) && !e.children.length)
    )
      return 'glyph inside';
    for (const { v, kind } of iconNames(el)) {
      const c = clean(v, kind);
      const words = c
        .split(' ')
        .filter(
          (w) =>
            ![
              'icon',
              'icons',
              'ico',
              'svg',
              'btn',
              'button',
              'material',
              'symbols',
              'outlined',
              'rounded',
              'sharp',
              'fa',
              'fas',
              'far',
              'bi',
              'mdi',
              'pi',
              'ti',
              'tabler',
              'lucide',
              'ph',
              'utility',
              'glyphicon',
              'ms',
            ].includes(w),
        )
        .join(' ');
      // "x" is a close sign only as the drawn glyph, a whole word, or an icon library's name for it
      // (`bi-x`, `fa-x`, `lucide-x`); never a bare class or a class prefix (Ext JS's `x-btn`).
      // A whole class token the type lists (Close Button: `x`) counts on a real button.
      if (
        kind === 'class' &&
        L.tokens?.includes(v.toLowerCase()) &&
        (el.getAttribute('class') ?? '').split(/\s+/).includes(v) &&
        el.matches('button, [role="button"], input[type="button"], input[type="reset"]')
      )
        return `class token "${v}" on a button`;
      if (
        words === 'x' &&
        kind === 'class' &&
        !/^(fa[srlbd]?|bi|mdi|ti|tabler|lucide|ph|heroicons?|icon|codicon|carbon|fluent|feather|ri|bx)[-_:]/i.test(
          v,
        )
      )
        continue;
      if (words && L.names.includes(words))
        return `${kind === 'aria-label' || kind === 'title' ? 'hidden name' : 'icon name'} "${v}" (${kind}, cleaned to "${words}")`;
    }
    if (L.fingerprints?.length)
      for (const svg of el.matches('svg') ? [el] : [...el.querySelectorAll('svg')]) {
        const f = fingerprint(svg);
        if (L.fingerprints.includes(f)) return `path fingerprint ${f}`;
      }
    return undefined;
  };
  /** The meanings the element's icon is drawn as, and how that was told: two where it could be either. */
  const drawnLike = (el: Element): { means: string[]; how: string } | undefined => {
    const svg = el.matches('svg') ? el : el.querySelector('svg');
    const drawn = svg && env.drawnAs?.(svg);
    if (!drawn) return undefined;
    const how = `picture like ${drawn.like}'s (${Math.round(drawn.share * 100)}% overlap)`;
    if (drawn.means.length === 1) return { means: drawn.means, how };
    // One that could be either is what its own name says, where it says one of the two.
    const named = iconNames(el).flatMap(({ v, kind }) => meaningsOfName(clean(v, kind)));
    const said = drawn.means.filter((m) => named.includes(m));
    return { means: said.length === 1 ? said : drawn.means, how };
  };

  // ---- the routes ----
  let found: Element[] = [];
  // A set beside the list: a page of 20,000 hits must not compare each with every one before it.
  const foundSet = new Set<Element>();
  /** Route lines kept per route kind: the first few in full, the rest counted. */
  const ROUTE_LINES = 25;
  let routeMore = 0;
  const why: string[] = [];
  let either: { el: Element; means: string[] }[] = [];
  const push = (el: Element | undefined, how: string) => {
    if (!el || foundSet.has(el)) return;
    found.push(el);
    foundSet.add(el);
    if (found.length <= ROUTE_LINES) route.push(`${idOf(el)}: ${how}`);
    else routeMore++;
  };
  const has = (r: string) => q.routes.includes(r);
  /** The ways a label with its colon calls something: never what the words themselves stand on. */
  const LABELS = ['linked', 'shared box', 'flat run', 'value beside'];
  const namesAnotherControl = (h: Element): boolean => {
    const own = h.closest(CONTROL_SEL);
    if (own && !isType(own)) return true;
    const label = h.closest('label');
    if (!label) return false;
    const f = label.getAttribute('for');
    const c = f ? byIdFrom(label, f) : label.querySelector(CONTROL_SEL);
    // A box round controls (a slider's rail) stands for what is in it.
    const named = f && c && !matches(c, CONTROL_SEL) ? [...c.querySelectorAll(CONTROL_SEL)] : c ? [c] : [];
    return !!named.length && !named.some(isType);
  };
  if (q.words !== undefined && !q.columnOnly) {
    const hits = hitsFor();
    route.push(`words "${q.words}": ${hits.length} hit${hits.length === 1 ? '' : 's'}`);
    for (const { el: h, how: by, texts } of hits) {
      const has = (r: string) => q.routes.includes(r) && (by !== 'label' || LABELS.includes(r));
      if (q.human && (by === 'text' || by === 'label') && !env.shown(h)) continue;
      const tag = by === 'text' || by === 'whole text' ? '' : ` (by ${by})`;
      // A text that begins or ends as is asked may be a piece of the words it stands in.
      const piece = q.whole && (by === 'text' || by === 'label');
      if (piece && !same(ownWords(lineOf(h))) && !same(calledBy(ownWords(lineOf(h))))) continue;
      if (has('on it') || has('on it without a header')) {
        const on = typed(h);
        if (on && piece && !same(ownWords(on))) continue;
        // Words of a table in it are that table's, a column's title among them.
        const table = has('on it') ? null : h.closest(TABLE);
        const inOther = !!on && !!table && on !== table && contains(on, table);
        // Under a column header the element is called by the header, never by its own words.
        if (on && !inOther && !has('on it') && headed(on)) continue;
        if (on && !inOther) {
          push(on, `on it${tag}`);
          continue;
        }
      }
      if (has('linked name')) {
        const [c, how] = linkedName(h);
        if (c) {
          push(c, `linked name: ${how}`);
          continue;
        }
      }
      if (has('linked')) {
        const [c, how] = linked(h);
        if (c) {
          const drawn = q.human && !env.shown(c) ? near.standIn(c) : undefined;
          push(drawn ?? c, `linked: ${how}${drawn ? ', and drawn in its place' : ''}`);
          continue;
        }
        const fields = inLabelledBox(h);
        for (const field of fields) push(field, 'linked: label for the box round it');
        if (fields.length) continue;
      }
      if (has('row label')) {
        const row = h.closest(ROW);
        if (row && isType(row)) {
          const cell = h.closest('td, th, [role=cell], [role=gridcell], [role=rowheader]');
          const k = cell ? cellsOf(row).indexOf(cell) : -1;
          const lc = k >= 0 ? labelColumn(row) : -1;
          if (k >= 0 && k === lc && norm(cell!.textContent) === norm(h.textContent)) {
            push(row, `row label (column ${k + 1} names its rows)`);
            continue;
          }
          if (row.getAttribute('aria-label') && same(row.getAttribute('aria-label'))) {
            push(row, 'row label (aria-label)');
            continue;
          }
        }
      }
      if (has('first cell')) {
        const row = h.closest(ROW);
        if (row && isType(row)) {
          const first = cellsOf(row)[0];
          if (first && (first === h || first.contains(h)) && same(first.textContent)) {
            push(row, 'first cell');
            continue;
          }
        }
      }
      // What stands in the title's own cell (what sorts or filters by the column) is the column's.
      if (has('in the header') && isHeaderish(h)) {
        const cell = h.closest('th, [role=columnheader]');
        const inside = cell ? allOfType(cell) : [];
        const innermost = inside.filter((e) => !inside.some((x) => x !== e && e.contains(x)));
        const own = innermost.length ? innermost : cell && isType(cell) ? [cell] : [];
        if (own.length) {
          for (const e of own) push(e, `in the header "${q.words}"`);
          continue;
        }
      }
      if (has('column band') && (q.columnOnly || q.inLine || isHeaderish(h))) {
        const cells = underHeader(
          h.closest('th, [role=columnheader], td, [role=cell], [role=gridcell]') ?? h,
        );
        if (cells.length) {
          for (const c of cells) push(c, `column band of "${q.words}"`);
          continue;
        }
      }
      // A row header in a sideways table names the value cells beside it.
      if (has('row band')) {
        const rh = h.closest('th, [role=rowheader]');
        const row = rh?.closest('tr, [role=row]');
        const isRowHeader = !!rh && env.roleOf(rh) === 'rowheader';
        if (isRowHeader && row) {
          const cells = [...row.querySelectorAll('td, [role=cell], [role=gridcell]')].filter(
            (c) => c !== rh && !contains(rh!, c),
          );
          if (cells.length) {
            for (const c of cells) push(c, `row band of "${q.words}"`);
            continue;
          }
        }
      }
      // Words on another control, or a label linked to one, name that control: they never reach a
      // different element of the type by climbing (or a label wrapping a plain select would name the
      // multi-select beside it).
      if (namesAnotherControl(h)) continue;
      if (has('shared box') || has('flat run')) {
        if (has('value beside') && isHeaderish(h)) continue;
        const title = near.columnTitle(h);
        if (title) {
          for (const c of near.fieldsUnder(title)) push(c, `under its column's title "${q.words}"`);
          continue;
        }
        // Words that stand in one element more than once are each tried where they stand.
        const places = texts.length
          ? texts.map((text) => ({ el: h, text }))
          : [{ el: h, behind: /::after$/.test(by) }];
        const met = places.map((p) => near.beside(p, has('value beside') ? 3 : 6, has('flat run')));
        for (const [fields, how] of met) for (const c of fields) push(c, how);
        if (met.some(([fields]) => fields.length)) continue;
      }
      if (has('value beside') && !isHeaderish(h)) {
        const [c, how] = valueBeside(h);
        if (c) push(c, how);
      }
    }
    // Called by its icon's own name, as an icon library writes it (`bi-truck`, `fa-truck`, `truck`).
    if (has('icon name') && (!q.human || q.hiddenNames)) {
      const want = clean(q.words, 'words');
      for (const r of want ? roots : [])
        for (const el of allOfType(r)) {
          if (foundSet.has(el)) continue;
          const named = iconNames(el).find(({ v, kind }) => withoutLibrary(clean(v, kind)) === want);
          if (named) push(el, `icon name "${named.v}" (${named.kind})`);
        }
    }
    if (has('attributes') && (!q.human || q.hiddenNames)) {
      for (const r of roots)
        for (const el of allOfType(r)) {
          if (foundSet.has(el)) continue;
          for (const a of [
            'title',
            'name',
            'id',
            'data-testid',
            'aria-label',
            'href',
            'src',
            ...(q.attrs ?? []),
          ])
            if (el.getAttribute(a) && cleanSame(el.getAttribute(a)!, a)) {
              push(
                el,
                `attribute ${a}="${el.getAttribute(a)}" cleaned to "${clean(el.getAttribute(a)!, a)}"`,
              );
              break;
            }
        }
    }
  }
  if (q.columnOnly && q.fits) {
    const heads: Element[] = [];
    const insideNamed = (e: Element) => [...e.children].some((c) => same(c.textContent));
    const titled = (cell: Element): boolean => {
      if (same(cell.textContent) || insideNamed(cell)) return true;
      const w = cell.ownerDocument.createTreeWalker(cell, 4);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (same((n as Text).data)) return true;
      return false;
    };
    for (const r of roots)
      for (const e of r.querySelectorAll(
        'th, [role=columnheader], td, [role=cell], [role=gridcell], div, span, mat-header-cell',
      )) {
        // A header cell is a header by its whole text or by a text in it, whatever draws it (a
        // button, a link) and whatever stands beside it there (an arrow, a filter).
        const cell = e.closest('th, [role=columnheader]');
        if (cell && cell !== e) continue;
        const named = cell ? titled(e) : same(e.textContent) && !insideNamed(e);
        if (named && isHeaderish(e)) heads.push(e);
      }
    route.push(`column "${q.words}": ${heads.length} header${heads.length === 1 ? '' : 's'}`);
    for (const c of heads.flatMap(underHeader)) push(c, `column band of "${q.words}"`);
  }
  if (q.look && q.words === undefined) {
    const all = roots.flatMap((r) => allOfType(r));
    for (const el of all) {
      const how = lookOf(el);
      if (how) push(el, `look: ${how}`);
    }
    if (!found.length && q.routes.includes('picture'))
      for (const el of all) {
        const drawn = drawnLike(el);
        if (!drawn?.means.includes(q.look.means)) continue;
        if (drawn.means.length === 1) push(el, `look: ${drawn.how}`);
        else either.push({ el, means: drawn.means });
      }
  }
  if (routeMore) route.push(`and ${routeMore} more by the same routes`);
  if (q.wordless) {
    found = found.filter((e) => !hasWords(e));
    either = either.filter((x) => !hasWords(x.el));
  }
  // ---- human checks on what is left ----
  if (q.human) {
    const hidden = found.filter((e) => !env.shown(e));
    if (hidden.length) {
      found = found.filter((e) => env.shown(e));
      route.push(`not shown: ${hidden.length}`);
      why.push(`${hidden.length} not shown`);
    }
    const behind = found.filter((e) => !reachable(e));
    if (behind.length) {
      found = found.filter(reachable);
      route.push(`behind the open dialog: ${behind.length}`);
      why.push(`${behind.length} behind the open dialog`);
    }
  }
  // Page order. A big set is ordered by one walk of each root; a small one compares pairs.
  if (found.length > 64) {
    const at = new Map<Element, number>();
    let i = 0;
    for (const r of roots) for (const e of r.querySelectorAll('*')) at.set(e, i++);
    found.sort((a, b) => (at.get(a) ?? i) - (at.get(b) ?? i));
  } else found.sort(pageOrder);
  if (!found.length) {
    const vg = roots
      .flatMap((r) => [...r.querySelectorAll('[aria-rowcount]')])
      .find((g) => Number(g.getAttribute('aria-rowcount')) > g.querySelectorAll('[role=row]').length);
    const nd = vg
      ? `not drawn: the grid has ${vg.getAttribute('aria-rowcount')} rows, ${vg.querySelectorAll('[role=row]').length} drawn`
      : undefined;
    if (q.human) either = either.filter((x) => env.shown(x.el) && reachable(x.el));
    return {
      found,
      route,
      why: nd ?? (why.length ? why.join('; ') : 'no match'),
      ...(either.length ? { either } : {}),
    };
  }
  return { found, route };
}

type Severity = (typeof SEVERITIES)[number];

/** What is drawn as an icon: a picture, an icon font's element, a class that says so. */
const ICONS = 'svg, i, img, [class*="icon" i], [class*="material" i]';

/** The severity an icon stands for by the name its library gives it, as the look of that meaning lists it. */
function severityNamed(icon: Element): Severity | undefined {
  const names = [
    icon.getAttribute('data-icon'),
    ...(icon.getAttribute('class') ?? '').split(/\s+/),
    // An icon font's word (`<span class="material-icons">warning</span>`).
    icon.children.length ? '' : icon.textContent,
  ];
  for (const n of names) {
    const cleaned = cleanAttributeName(n ?? '', 'class', { prefixes: [], noise: [] });
    const means = meaningsOfName(cleaned);
    const shows = SEVERITIES.find((x) => means.includes(x));
    if (shows) return shows;
  }
  return undefined;
}

/**
 * The severity a status message or icon shows: the strongest clue first (aria-invalid, words in its
 * classes, ids and data attributes, the icon inside by name or by a built-in profile's shape, a glyph
 * drawn by::before or::after, a leading word). Colour never makes something a status message
 * or icon on its own: once one of those clues, or its role, or a status-like
 * class, has identified it as one, its colour decides which severity it is, everywhere.
 */
export function severityOf(el: Element): Severity | undefined {
  const WORDS: [RegExp, Severity][] = [
    [/(^|[^a-z])(error|danger|invalid|critical|fail(ed|ure)?|negative)([^a-z]|$)/, 'error'],
    [/(^|[^a-z])(warning|warn|caution|attention)([^a-z]|$)/, 'warning'],
    [/(^|[^a-z])(success|ok|done|positive|confirm(ed|ation)?)([^a-z]|$)/, 'success'],
    [/(^|[^a-z])(info|information|notice|neutral|help)([^a-z]|$)/, 'info'],
  ];
  const GLYPHS: [RegExp, Severity][] = [
    [/^[⚠\u26A0]\uFE0F?$/, 'warning'],
    [/^[✕✖❌⛔⊗ⓧ⨂]\uFE0F?$/, 'error'],
    [/^[✓✔✅☑]\uFE0F?$/, 'success'],
    [/^[ℹⓘ]\uFE0F?$/, 'info'],
  ];
  const words = (v: string | null) =>
    (v ?? '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[-_.]+/g, ' ')
      .toLowerCase();
  const by = (v: string) => {
    for (const [re, sev] of WORDS) if (re.test(v)) return sev;
    return undefined;
  };
  const glyph = (t: string) => {
    const g = t.trim();
    for (const [re, sev] of GLYPHS) if (re.test(g)) return sev;
    return undefined;
  };
  if (el.getAttribute('aria-invalid') === 'true') return 'error';
  const attrs = [
    el.getAttribute('class'),
    el.getAttribute('id'),
    ...[...el.attributes]
      .filter((a) => a.name.startsWith('data-') && !a.name.startsWith('data-pb-'))
      .map((a) => `${a.name} ${a.value}`),
  ]
    .map(words)
    .join(' ');
  const fromAttrs = by(attrs);
  if (fromAttrs) return fromAttrs;
  const own = el.matches(ICONS) ? severityNamed(el) : undefined;
  if (own) return own;
  const icons = [...el.querySelectorAll(ICONS)];
  for (const i of icons) {
    const n = words(
      [
        i.getAttribute('aria-label'),
        i.getAttribute('title'),
        i.getAttribute('class'),
        i.getAttribute('data-icon'),
        i.children.length ? '' : i.textContent,
      ]
        .filter(Boolean)
        .join(' '),
    );
    const s = by(
      n
        .replace(/report problem|exclamation triangle|triangle exclamation|alert triangle/, 'warning')
        .replace(/check circle|circle check|task alt|checkmark circle/, 'success')
        .replace(/circle exclamation|exclamation circle|alert circle|error outline|error circle/, 'error'),
    );
    if (s) return s;
    // A built-in profile's status icon shape (Fluent v9's ErrorCircle, Warning, Info).
    for (const p of i.matches('path') ? [i] : [...i.querySelectorAll('path')]) {
      const hit = SEVERITY_SHAPES[(p.getAttribute('d') ?? '').replace(/\s+/g, '')];
      if (hit) return hit;
    }
  }
  // A glyph drawn by::before or::after, on it or on an icon or small part inside it.
  let drawnGlyph = false;
  for (const e of [
    el,
    ...icons,
    ...[...el.querySelectorAll('span, b, strong')].filter((x) => !x.children.length),
  ].slice(0, 12)) {
    const d = drawn(e);
    for (const t of [d.before, d.after]) {
      const s = glyph(t);
      if (s) return s;
      if (t.trim()) drawnGlyph = true;
    }
    if (d.name) {
      const s = by(
        words(d.name)
          .replace(/exclamation triangle|triangle exclamation/, 'warning')
          .replace(/check circle|circle check/, 'success')
          .replace(/exclamation circle|circle exclamation|xmark circle|times circle/, 'error'),
      );
      if (s) return s;
      drawnGlyph = true;
    }
  }
  const lead = /^\s*(error|warning|caution|info|information|note|success|done)\b\s*[:!-]/i.exec(
    el.textContent ?? '',
  );
  if (lead) {
    const w = lead[1].toLowerCase();
    return w === 'error'
      ? 'error'
      : w === 'warning' || w === 'caution'
        ? 'warning'
        : w === 'success' || w === 'done'
          ? 'success'
          : 'info';
  }
  const role = el.getAttribute('role');
  // Identified as a status message or icon by something other than colour: its role, a status-like
  // class or tag, or an icon inside it. Only then does colour decide the severity.
  const statusLike =
    role === 'alert' ||
    role === 'alertdialog' ||
    role === 'status' ||
    /(^|[^a-z])(alert|message|msg|notification|notice|toast|banner|callout|snackbar|status|flash|feedback|validation|messagebar|message bar|inline notification)([^a-z]|$)/.test(
      attrs,
    ) ||
    ((el.tagName === 'svg' || el.tagName === 'SVG' || el.tagName === 'I') &&
      !!el.closest('[role=alert],[role=status]'));
  if (
    statusLike ||
    ((icons.length || drawnGlyph) && el.children.length <= 6 && (el.textContent ?? '').trim().length <= 300)
  ) {
    const hue = (c: string | null | undefined): Severity | undefined => {
      // rgb() as a browser gives it, or the frame's own r,g,b.
      const m =
        /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/.exec(c ?? '') ??
        /^\s*([\d.]+),([\d.]+),([\d.]+)(?:,([\d.]+))?\s*$/.exec(c ?? '');
      let r: number;
      let g: number;
      let b: number;
      if (m) {
        if (m[4] !== undefined && Number(m[4]) < 0.2) return undefined;
        [r, g, b] = [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
      } else {
        const h = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.exec((c ?? '').trim());
        if (!h) return undefined;
        const x = h[1].length === 3 ? h[1].replace(/./g, '$&$&') : h[1];
        [r, g, b] = [0, 2, 4].map((k) => Number.parseInt(x.slice(k, k + 2), 16) / 255);
      }
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const l = (max + min) / 2;
      const d = max - min;
      if (d < 0.12 || l < 0.12 || l > 0.95) return undefined;
      const sat = d / (1 - Math.abs(2 * l - 1));
      if (sat < 0.3) return undefined;
      let H = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      H = (H * 60 + 360) % 360;
      if (H >= 340 || H < 18) return 'error';
      if (H < 60) return 'warning';
      if (H >= 80 && H < 170) return 'success';
      if (H >= 185 && H < 260) return 'info';
      return undefined;
    };
    const colours = (e: Element): string[] => {
      return [
        e.getAttribute('fill'),
        e.getAttribute('data-pb-border'),
        // Its letters say more than its ground, which may be the card it stands on.
        e.getAttribute('data-pb-fg'),
        e.getAttribute('data-pb-bg'),
      ].filter(Boolean) as string[];
    };
    for (const e of [...icons, el])
      for (const c of colours(e)) {
        const s = hue(c);
        if (s) return s;
      }
  }
  if (role === 'alert' || role === 'alertdialog') return 'error';
  if (role === 'status') return 'info';
  return undefined;
}

/**
 * Attribute values cleaned into words: split at camelCase humps, -, _,., / and digits;
 * leading platform prefixes and noise words dropped; href and src by their last path part.
 */
export function cleanAttributeName(
  v: string,
  kind: string,
  lists: { prefixes: string[]; noise: string[]; pattern?: string },
): string {
  let s = v;
  if (kind === 'href' || kind === 'src' || kind === 'use') {
    // A fragment link or a sprite symbol: the fragment; otherwise the last path part, without
    // its extension, query or hash.
    const hash = s.indexOf('#');
    if (hash >= 0 && (kind === 'use' || hash === 0)) s = s.slice(hash + 1);
    else s = (s.split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '').replace(/\.[a-z0-9]{1,5}$/i, '');
  }
  if (lists.pattern) s = s.replace(new RegExp(lists.pattern), '');
  const words = s
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[-_./:\d]+/g, ' ')
    .toLowerCase()
    .split(' ')
    .filter(Boolean);
  while (words.length > 1 && lists.prefixes.includes(words[0])) words.shift();
  return words.filter((w) => !lists.noise.includes(w)).join(' ');
}

/** The default lists for attribute-name cleaning (settings `names.prefixes` and `names.noise`). */
/**
 * Framework namespaces that carry no meaning: `x-btn` (Ext JS), `k-button`
 * (Kendo), `ag-cell`, `slds-`, `mat-`, `mdc-`, `ant-`, `Mui`, `pi`, `px`/`py`/`pz` (Pega).
 */
export const NAME_PREFIXES = GLOBAL_PREFIXES;
export const NAME_NOISE = ['btn', 'icon', 'ico', 'img', 'lbl', 'txt', 'div', 'container', 'wrapper'];

// ---------- building a query (Node side) ----------

/** A CSS selector holding every element that can have one of these roles (a superset). */
function typeSelector(roles: string[], css?: string): string {
  if (!roles.length) return css ?? '*';
  const parts = new Set<string>();
  for (const r of roles) {
    parts.add(`[role="${r}"]`);
    for (const [tag, role] of Object.entries(TAG_ROLES)) if (role === r) parts.add(tag);
    for (const [type, role] of Object.entries(INPUT_ROLES))
      if (role === r) parts.add(`input[type="${type}" i]`);
    if (r === 'textbox') parts.add('input:not([type])').add('[contenteditable="true"]');
    if (r === 'link') parts.add('a[href]').add('area[href]');
    if (r === 'combobox' || r === 'listbox') parts.add('select');
    if (r === 'combobox') parts.add(OPENS_LIST);
    if (r === 'img') parts.add('img').add('svg');
    if (r === 'region') parts.add('section');
    if (r === 'banner') parts.add('header');
    if (r === 'contentinfo') parts.add('footer');
    if (r === 'rowheader') parts.add('th');
    if (r === 'cell' || r === 'gridcell') parts.add('td');
  }
  if (css) parts.add(css);
  return [...parts].join(', ');
}

/** How many letters a name may have. A longer one is a whole text, and a failure would say all of it. */
const LONGEST_NAME = 10_000;

/** Whether words with one space between each two are what a description says: a line it breaks is a space there. */
export function asRead(d: Description): (words: string) => boolean {
  if (d.pattern) return wordsFit(d);
  const words = d.text!;
  if (words.length > LONGEST_NAME)
    throw new PbError(
      'E_INPUT',
      `nothing is found by a name of ${lettersIn(words)} letters: ${LONGEST_NAME} is the most`,
      {
        possibleCause:
          'this may be because the name is a whole text; a thing is found by some words of it too (the Row containing "…")',
      },
    );
  return wordsFit({ ...d, text: words.replace(/\s*\n\s*/g, ' ') });
}

interface WordsOptions {
  human: boolean;
  /** Attribute-name cleaning lists (settings names.prefixes and names.noise). */
  clean?: { prefixes: string[]; noise: string[]; pattern?: string };
  /** Looked for in a line of a grid with no markup. */
  inLine?: boolean;
  /** Whether an icon with no name is known by its drawing (on by default). */
  pictures?: boolean;
  /** More attributes holding names. */
  attrs?: string[];
}

/**
 * The words-first query for a description and its resolved type, or undefined when the type has
 * no routes for it (a type defined by text alone, a description without words or look).
 */
export function wordsQueryFor(d: Description, cat: Category, o: WordsOptions): WordsQuery | undefined {
  const routes = cat.routes;
  if (!routes?.length) return undefined;
  if (d.text === undefined && !cat.look) return undefined;
  const look = cat.look ? ICON_MEANINGS[cat.look] : undefined;
  const { css } = cat;
  // One that a kept page cannot be asked is refused here, and never found on nothing.
  if (css) cssRead(css);
  return {
    ...(d.text !== undefined ? { words: d.text, fits: asRead(d) } : {}),
    ...(d.match === 'starts with' || d.match === 'ends with' ? { whole: true } : {}),
    routes: routes.filter((r) => o.pictures !== false || r !== 'picture'),
    sel: typeSelector(cat.roles, css),
    roles: cat.roles,
    ...(css ? { css } : {}),
    ...(cat.wordless ? { wordless: true } : {}),
    ...(cat.columnOnly ? { columnOnly: true } : {}),
    ...(o.inLine ? { inLine: true } : {}),
    human: o.human,
    ...(cat.hiddenNames ? { hiddenNames: true } : {}),
    ...(look && cat.look
      ? {
          look: {
            means: cat.look,
            glyphs: look.glyphs,
            names: iconNamesOf(cat.look),
            ...(cat.fingerprints ? { fingerprints: cat.fingerprints } : {}),
            ...(cat.lookTokens?.length ? { tokens: cat.lookTokens.map((t) => t.toLowerCase()) } : {}),
          },
        }
      : {}),
    clean: o.clean ?? { prefixes: NAME_PREFIXES, noise: NAME_NOISE },
    ...(o.attrs?.length ? { attrs: o.attrs } : {}),
    ...(d.every || d.plural ? { every: true } : {}),
  };
}
