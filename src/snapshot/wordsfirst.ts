// The words-first locator (batch 5, G105, G109 to G111, G113; Dan, voice, 2026-12-07 01:12 to 02:00,
// locked;, prototype `scripts/proglocator.js`).
//
// The quoted words are found first (text nodes and names held in attributes, in the page, open
// shadow roots and same-origin frames), then each hit takes the type's routes to an element of the
// type: on it, linked (label for, wrapping label, aria-labelledby), shared box (the nearest box
// holding exactly one), flat run (labels and controls in one box paired by order; the drawn boxes
// win when order and boxes disagree), column band (the cells under a column header), row label (a
// row named by its label cell, only when a clue marks a label column), value beside (a read-only
// value right of its label, else just below), linked name (a container named from elsewhere: a
// tab, aria-controls, aria-labelledby, a heading at its top or just before it), attributes (names
// in id, name, title, href, src, data-testid and class, cleaned into words), glyph and icon name
// (a button named by its look) and picture (the drawn shape against reference icons).
// What is left goes through the human checks (shown, not behind an open modal dialog); the
// composite then decides among the final candidates (boxes, levels, cover) where a step needs it.
//
// `wordsFirst` is plain JavaScript in a TypeScript file: it is sent to the page as text (the pb=
// engine, an isolated world) and also runs on a snapshot, with the environment supplying boxes,
// visibility and roles. No closures over module scope; everything it needs is inside it or in env.

import {
  type Category,
  type Description,
  GLOBAL_PREFIXES,
  ICON_MEANINGS,
  iconNamesOf,
  namePattern,
  SEVERITY_SHAPES,
} from '../describe/index.ts';
import { ICON_REFS } from './iconrefs.ts';
import { INPUT_ROLES, TAG_ROLES } from './roles.ts';

export interface WordsQuery {
  /** The quoted words (absent for a type named by its look alone, or a column with no words). */
  words?: string;
  /** A pattern for the words (source and flags), as the step's quotes and comparison word make it. */
  re?: [string, string];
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
  /** A column header's words: keep the elements under it (the context "in the "Price" Column"). */
  column?: [string, string];
  /** A row label's words, where rows have no row markup: keep what lies in its horizontal band. */
  row?: [string, string];
  /** Human mode: words must be drawn, unless the type allows hidden names. */
  human: boolean;
  hiddenNames?: boolean;
  /** The icon meaning a look-named type stands for: glyphs and cleaned names. */
  look?: { glyphs: string[]; names: string[]; refs?: string[][]; fingerprints?: string[]; tokens?: string[] };
  /** Attribute-name cleaning: platform prefixes and noise words to drop. */
  clean?: { prefixes: string[]; noise: string[]; pattern?: string };
  /** Several answers wanted (every, plurals): no single-answer checks. */
  every?: boolean;
  /** The type's query as the page engine's tree, when a query defines the type (opaque here). */
  typeTree?: unknown;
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
  /** Rasterise SVG markup to a small mask (in the page only; optional). */
  raster?: (svg: Element | string) => Uint8Array | undefined;
  /**
   * What an element's::before and::after draw, and the name of a drawn icon-font glyph (from
   * the page's own stylesheet, or the alt-text form). Unset: read from the snapshot's data-pb-before
   * and data-pb-after attributes.
   */
  pseudo?: (el: Element) => { before: string; after: string; name: string };
}

export interface WordsResult {
  found: Element[];
  /** One line per answer: how it was reached. */
  route: string[];
  /** Why nothing was found, when nothing was. */
  why?: string;
}

/** Find elements of a type by the quoted words, words first. */
export function wordsFirst(q: WordsQuery, env: WordsEnv): WordsResult {
  const route: string[] = [];
  const norm = (s: string | null | undefined) => (s ?? '').replace(/[\s ​]+/g, ' ').trim();
  const re = q.re ? new RegExp(q.re[0], q.re[1]) : undefined;
  const same = (t: string | null | undefined) => (re ? re.test(norm(t)) : false);
  const parentOf = (e: Element): Element | null =>
    e.parentElement ?? ((e.parentNode as ShadowRoot | null)?.host as Element | undefined) ?? null;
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
    if (q.sel !== '*' && !matches(el, q.sel) && !(q.css && matches(el, q.css))) return false;
    if (env.isType) return env.isType(el);
    if (q.css && matches(el, q.css)) return true;
    if (!q.roles.length) return !q.css;
    return q.roles.includes(env.roleOf(el));
  };
  const allOfType = (scope: Element | Document | ShadowRoot): Element[] => {
    try {
      return [...scope.querySelectorAll(q.sel)].filter(isType);
    } catch {
      return [...scope.querySelectorAll('*')].filter(isType);
    }
  };
  const ownWords = (el: Element) => norm(el.textContent);
  // Drawn pseudo content: before, own text, after, as a person reads them.
  const drawn = (el: Element): { before: string; after: string; name: string } =>
    env.pseudo
      ? env.pseudo(el)
      : {
          before: el.getAttribute('data-pb-before') ?? '',
          after: el.getAttribute('data-pb-after') ?? '',
          name: el.getAttribute('data-pb-glyph-name') ?? '',
        };
  // A drawn "*" marks a required control and is left out of the words used for matching.
  const noStar = (t: string) => (/^\s*\*\s*$/.test(t) ? '' : t);
  // Material ligature words are icon names, not words on the screen.
  const ligature = (p: Element) => !!p.closest('[class*="material-icons"],[class*="material-symbols"]');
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
    // The consonant-pair pattern (B10-1, row 10): `pxTable`, `czButton` drop their prefix.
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
  const hitsFor = (): { el: Element; how: string }[] => {
    const out: { el: Element; how: string }[] = [];
    const seen = new Set<Element>();
    const add = (el: Element, how: string) => {
      if (!seen.has(el)) {
        seen.add(el);
        out.push({ el, how });
      }
    };
    for (const r of roots) {
      const doc = (r as Document).body ? (r as Document) : (r as ShadowRoot).ownerDocument;
      const start = (r as Document).body ?? r;
      const w = doc.createTreeWalker(start, 4);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const p = (n as Text).parentElement;
        if (!p || !(n as Text).data.trim() || ligature(p)) continue;
        if (same((n as Text).data) && (!q.human || !env.inked || env.inked(n as Text))) add(p, 'text');
      }
      for (const el of r.querySelectorAll('[placeholder]'))
        if (same(el.getAttribute('placeholder'))) add(el, 'placeholder');
      // Names only a screen reader hears count in human mode only for types that allow them.
      if (!q.human || q.hiddenNames)
        for (const el of r.querySelectorAll('[aria-label],[title],[alt]'))
          for (const a of HIDDEN_ATTRS) if (same(el.getAttribute(a))) add(el, a);
    }
    // Words split over inline pieces ("Sub" + "scribe"): whole texts of the type's elements and of
    // short boxes compared instead.
    if (!out.length)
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
    // Words drawn by::before or::after: a label from attr(), a unit, a badge count, an
    // icon's alt text; read with the element's own text in drawn order.
    if (!out.length)
      for (const r of roots)
        for (const el of r.querySelectorAll(env.pseudo ? '*' : '[data-pb-before],[data-pb-after]')) {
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
    return out;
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
  const linked = (hit: Element): [Element | undefined, string] => {
    const doc = hit.ownerDocument;
    const label = hit.closest('label');
    if (label) {
      const f = label.getAttribute('for');
      if (f) {
        const c = (label.getRootNode() as Document).getElementById?.(f) ?? doc.getElementById(f);
        if (c && isType(c)) return [c, 'label for'];
      }
      const c = [...label.querySelectorAll('*')].find(isType);
      if (c) return [c, 'wrapping label'];
    }
    for (let e: Element | null = hit, up = 0; e && up < 2; e = e.parentElement, up++) {
      if (!e.id) continue;
      const r = e.getRootNode() as Document | ShadowRoot;
      for (const by of r.querySelectorAll('[aria-labelledby]'))
        if ((by.getAttribute('aria-labelledby') ?? '').split(/\s+/).includes(e.id) && isType(by))
          return [by, 'aria-labelledby'];
    }
    return [undefined, ''];
  };
  const climb = (hit: Element, maxUp: number, flat: boolean): [Element | undefined, string] => {
    for (let a = parentOf(hit), up = 1; a && up <= maxUp; a = parentOf(a), up++) {
      if (a.tagName === 'HTML') break;
      const inside = allOfType(a);
      if (inside.length === 1) return [inside[0], `shared box, ${up} up`];
      if (inside.length > 1) {
        if (!flat) return [undefined, ''];
        const kids = [...a.children];
        const at = kids.findIndex((k) => contains(k, hit));
        if (at < 0) return [undefined, ''];
        const isCtl = (k: Element) => isType(k) || allOfType(k).length > 0;
        const ctlIn = (k: Element) => (isType(k) ? k : allOfType(k)[0]);
        // Several labels in one box: pair by order (label first: the control after it; control
        // first: the one before it). The drawn boxes win when they disagree: a control on the
        // label's own line, right after it, beats the one order picks.
        const firstFilled = kids.find((k) => isCtl(k) || norm(k.textContent));
        const labelFirst = !!firstFilled && !isCtl(firstFilled);
        const byOrder = labelFirst ? kids.slice(at + 1).find(isCtl) : kids.slice(0, at).reverse().find(isCtl);
        let pick = byOrder && ctlIn(byOrder);
        let how = `flat run (${labelFirst ? 'label' : 'control'} first), ${up} up`;
        const hb = B(hit);
        if (hb && pick) {
          const pb = B(pick);
          const line = (e: Element) => {
            const b = B(e);
            return !!b && Math.abs(cy(b) - cy(hb)) < Math.max(hb.height, b.height) / 2 + 2;
          };
          if (pb && !line(pick)) {
            const onLine = inside
              .filter((c) => line(c))
              .map((c) => ({ c, d: (B(c)?.left ?? 0) - hb.right }))
              .filter((x) => x.d >= -2)
              .sort((x, y) => x.d - y.d)[0];
            if (onLine) {
              pick = onLine.c;
              how = `flat run, drawn boxes (beside on its line), ${up} up`;
            }
          }
        }
        return pick ? [pick, how] : [undefined, ''];
      }
    }
    return [undefined, ''];
  };

  // ---- tables by boxes ----
  const TABLE = 'table, [role=table], [role=grid], [role=treegrid]';
  const leafCells = (scope: Element) =>
    [...scope.querySelectorAll('*')].filter(
      (e) => norm(e.textContent) && ![...e.children].some((c) => norm(c.textContent)) && env.shown(e),
    );
  const tableOf = (h: Element): Element | undefined => {
    const t = h.closest(TABLE);
    if (t) return t;
    // No table markup (div grids, div rows, custom tags): the box a few levels up, below the body.
    let a: Element = h;
    for (let up = 0; up < 3; up++) {
      const p = parentOf(a);
      if (!p || p.tagName === 'BODY' || p.tagName === 'HTML') break;
      a = p;
    }
    return a;
  };
  const isHeaderish = (h: Element) => {
    const cell = h.closest('th, [role=columnheader], [role=rowheader]');
    if (cell) {
      // A row header (scope=row, or a th beside value cells in its row) names its row, not a column.
      if (cell.matches('[scope=row], [role=rowheader]')) return false;
      if (cell.matches('[scope=col], [role=columnheader]') || cell.closest('thead')) return true;
      const tr = cell.parentElement;
      return (
        !tr ||
        ![...tr.children].some((c) => c.matches('td, [role=cell], [role=gridcell]') && norm(c.textContent))
      );
    }
    // A header row of plain words: the words share their line only with other plain words, and
    // values line up under them (research: column headers are never a read-only Field's label).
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
    if (!t) return false;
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
  const underHeader = (h: Element): Element[] => {
    const hb = B(h);
    const t = tableOf(h);
    if (!hb || !t) return [];
    const inBand = (e: Element) => {
      const b = B(e);
      return !!b && cx(b) >= hb.left - 2 && cx(b) <= hb.right + 2 && b.top >= hb.top - 2 && !contains(e, h);
    };
    const typedIn = allOfType(t).filter((e) => inBand(e) && !contains(h, e) && e !== h);
    if (typedIn.length) return typedIn;
    // A Field or a Column is a value cell under its header, whatever the type's own elements are.
    const cellsWanted =
      q.columnOnly ||
      q.routes.includes('value beside') ||
      q.roles.every((r) => r === 'cell' || r === 'gridcell');
    if (!cellsWanted) return [];
    const cells = [...t.querySelectorAll('td, [role=cell], [role=gridcell], mat-cell')].filter(
      (e) => inBand(e) && !contains(h, e) && B(e)!.top >= hb.bottom - 2,
    );
    if (cells.length) return cells;
    // Cells with no roles (div grids, custom tags): the leaf texts under the header.
    return leafCells(t).filter((e) => inBand(e) && !contains(h, e) && B(e)!.top >= hb.bottom - 2);
  };
  /** Whether a cell sits under a column header of its table: it is then called by the header. */
  const headed = (c: Element): boolean => {
    const t = tableOf(c);
    const cb = B(c);
    if (!t || !cb) return false;
    return [...t.querySelectorAll('th, [role=columnheader]')].some((h) => {
      const hb = B(h);
      return (
        !!hb &&
        h !== c &&
        !contains(h, c) &&
        cx(cb) >= hb.left - 2 &&
        cx(cb) <= hb.right + 2 &&
        cb.top >= hb.bottom - 2
      );
    });
  };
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
  const ROWSEL = 'tr, [role=row]';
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
    const head = [...t.querySelectorAll(ROWSEL)].slice(0, 200).filter(noHead);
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
  const linkedName = (hit: Element): [Element | undefined, string] => {
    const doc = hit.ownerDocument;
    const root = hit.getRootNode() as Document | ShadowRoot;
    const tab = hit.closest('[role=tab]');
    // A tab names its panel (aria-controls), else the panel at its place in the order.
    if (tab) {
      const ctl = (tab.getAttribute('aria-controls') ?? '').split(/\s+/).filter(Boolean);
      let panel: Element | undefined =
        ctl.map((id) => (root as Document).getElementById?.(id) ?? doc.getElementById(id)).find(Boolean) ??
        undefined;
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
        const t = (root as Document).getElementById?.(id) ?? doc.getElementById(id);
        if (t && isType(t)) return [t, 'aria-controls'];
      }
    }
    const [l, how] = linked(hit);
    if (l) return [l, how];
    const head = hit.closest(HEAD) ?? (norm(hit.textContent) && hit.children.length === 0 ? hit : undefined);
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
      let next: Element | null = head;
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
      // A whole class token the type lists (Close Button: `x`) counts on a real button (row 11).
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
  const pictureOf = (el: Element): string | undefined => {
    const L = q.look!;
    if (!env.raster || !L.refs?.length) return undefined;
    const svg = el.matches('svg') ? el : el.querySelector('svg');
    if (!svg) return undefined;
    const mine = env.raster(svg);
    if (!mine) return undefined;
    let best = 0;
    for (const [lib, markup] of L.refs) {
      const ref = env.raster(markup);
      if (!ref) continue;
      let inter = 0;
      let uni = 0;
      for (let i = 0; i < mine.length; i++) {
        const a = mine[i] > 0;
        const b = ref[i] > 0;
        if (a && b) inter++;
        if (a || b) uni++;
      }
      const iou = uni ? inter / uni : 0;
      if (iou > best) best = iou;
      if (iou >= 0.62) return `picture like ${lib}'s (${Math.round(iou * 100)}% overlap)`;
    }
    return undefined;
  };

  // ---- the routes ----
  let found: Element[] = [];
  // A set beside the list: a page of 20,000 hits must not compare each with every one before it.
  const foundSet = new Set<Element>();
  /** Route lines kept per route kind: the first few in full, the rest counted. */
  const ROUTE_LINES = 25;
  let routeMore = 0;
  const why: string[] = [];
  const push = (el: Element | undefined, how: string) => {
    if (!el || foundSet.has(el)) return;
    found.push(el);
    foundSet.add(el);
    if (found.length <= ROUTE_LINES) route.push(`${idOf(el)}: ${how}`);
    else routeMore++;
  };
  const has = (r: string) => q.routes.includes(r);
  const CONTROL_SEL =
    'button, a[href], input:not([type="hidden"]), select, textarea, option, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="listbox"], [role="textbox"], [role="tab"], [role="option"], [role="menuitem"], [role="slider"]';
  const namesAnotherControl = (h: Element): boolean => {
    const own = h.closest(CONTROL_SEL);
    if (own && !isType(own)) return true;
    const label = h.closest('label');
    if (!label) return false;
    const f = label.getAttribute('for');
    const doc = h.ownerDocument;
    const c = f
      ? ((label.getRootNode() as Document).getElementById?.(f) ?? doc.getElementById(f))
      : label.querySelector(CONTROL_SEL);
    return !!c && !isType(c);
  };
  if (q.words !== undefined && !q.columnOnly) {
    const hits = hitsFor();
    route.push(`words "${q.words}": ${hits.length} hit${hits.length === 1 ? '' : 's'}`);
    for (const { el: h, how: by } of hits) {
      if (q.human && by === 'text' && !env.shown(h)) continue;
      const tag = by === 'text' || by === 'whole text' ? '' : ` (by ${by})`;
      if (has('on it') || has('on it without a header')) {
        const on = typed(h);
        // Under a column header the element is called by the header, never by its own words.
        if (on && !has('on it') && headed(on)) continue;
        if (on) {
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
          push(c, `linked: ${how}`);
          continue;
        }
      }
      if (has('row label')) {
        const row = h.closest(ROWSEL);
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
        const row = h.closest(ROWSEL);
        if (row && isType(row)) {
          const first = cellsOf(row)[0];
          if (first && (first === h || first.contains(h)) && same(first.textContent)) {
            push(row, 'first cell');
            continue;
          }
        }
      }
      if (has('column band') && (q.columnOnly || !!q.row || isHeaderish(h))) {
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
        const rh = h.closest('th[scope=row], [role=rowheader], th');
        const row = rh?.closest('tr, [role=row]');
        const isRowHeader =
          !!rh &&
          !!row &&
          (rh.matches('[scope=row], [role=rowheader]') ||
            (rh.tagName === 'TH' &&
              !!row.querySelector('td, [role=cell], [role=gridcell]') &&
              !row.querySelector('th ~ th')));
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
      // different element of the type by climbing (batch 10 build: `the "Fruit" multiselect_Dropdown`
      // took the multi-select beside the plain one its label wraps).
      if (namesAnotherControl(h)) continue;
      if (has('shared box') || has('flat run')) {
        if (has('value beside') && isHeaderish(h)) continue;
        const [c, how] = climb(h, has('value beside') ? 3 : 6, has('flat run'));
        if (c) {
          push(c, how);
          continue;
        }
      }
      if (has('value beside') && !isHeaderish(h)) {
        const [c, how] = valueBeside(h);
        if (c) push(c, how);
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
  if (q.columnOnly || q.column) {
    const words = q.columnOnly ? q.words : undefined;
    const colRe = q.column ? new RegExp(q.column[0], q.column[1]) : re;
    if (colRe) {
      const heads: Element[] = [];
      for (const r of roots)
        for (const e of r.querySelectorAll(
          'th, [role=columnheader], td, [role=cell], [role=gridcell], div, span, mat-header-cell',
        ))
          if (
            colRe.test(norm(e.textContent)) &&
            ![...e.children].some((c) => colRe.test(norm(c.textContent))) &&
            (e.matches('th, [role=columnheader]') || isHeaderish(e))
          )
            heads.push(e);
      const under = heads.flatMap((h) => underHeader(h));
      if (q.columnOnly) {
        route.push(`column "${words}": ${heads.length} header${heads.length === 1 ? '' : 's'}`);
        for (const c of under) push(c, `column band of "${words}"`);
      } else {
        const keep = new Set(under);
        found = found.filter((e) => keep.has(e));
        route.push(`in the column: ${found.length} left`);
      }
    }
  }
  if (q.look && q.words === undefined) {
    const all = roots.flatMap((r) => allOfType(r));
    for (const el of all) {
      const how = lookOf(el);
      if (how) push(el, `look: ${how}`);
    }
    if (!found.length && q.routes.includes('picture'))
      for (const el of all) {
        const how = pictureOf(el);
        if (how) push(el, `look: ${how}`);
      }
  }
  if (q.row) {
    // Rows with no row markup (div grids): the row is the horizontal band of its label's words.
    const rre = new RegExp(q.row[0], q.row[1]);
    let label: Element | undefined;
    for (const r of roots) {
      if (label) break;
      const doc = (r as Document).body ? (r as Document) : (r as ShadowRoot).ownerDocument;
      const w = doc.createTreeWalker((r as Document).body ?? r, 4);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const p = (n as Text).parentElement;
        if (p && rre.test(norm((n as Text).data)) && env.shown(p)) {
          label = p;
          break;
        }
      }
    }
    const rb = label ? B(label) : undefined;
    found = rb
      ? found.filter((e) => {
          const b = B(e);
          return !!b && Math.abs(cy(b) - cy(rb)) < rb.height / 2 + 2;
        })
      : [];
    route.push(rb ? `row band of "${norm(label!.textContent)}": ${found.length} left` : 'no row label');
  }
  if (routeMore) route.push(`and ${routeMore} more by the same routes`);
  if (q.wordless) found = found.filter((e) => !norm(e.textContent));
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
  // Page order. A big set is ordered by one walk of each root (compareDocumentPosition on 20,000
  // elements of a big page took 1.4 s); a small one compares pairs.
  if (found.length > 64) {
    const at = new Map<Element, number>();
    let i = 0;
    for (const r of roots) for (const e of r.querySelectorAll('*')) at.set(e, i++);
    found.sort((a, b) => (at.get(a) ?? i) - (at.get(b) ?? i));
  } else
    found.sort((a, b) => {
      if (a === b) return 0;
      const p = a.compareDocumentPosition(b);
      return p & 4 ? -1 : p & 2 ? 1 : 0;
    });
  if (!found.length) {
    const vg = roots
      .flatMap((r) => [...r.querySelectorAll('[aria-rowcount]')])
      .find((g) => Number(g.getAttribute('aria-rowcount')) > g.querySelectorAll('[role=row]').length);
    const nd = vg
      ? `not drawn: the grid has ${vg.getAttribute('aria-rowcount')} rows, ${vg.querySelectorAll('[role=row]').length} drawn`
      : undefined;
    return { found, route, why: nd ?? (why.length ? why.join('; ') : 'no match') };
  }
  return { found, route };
}

/**
 * What an element's ::before and ::after draw in a live page (batch 10, G141; research
 *): the computed content of each, when drawn (not display none,
 * visible, opacity above 0, a font size), with strings and attr() read; the alt-text form
 * (`"\f00d" / "Close"`) gives the name; a private-use glyph (an icon font) is named through the
 * page's own stylesheet rule that sets it (same-origin sheets; `.fa-xmark::before{content:"\f00d"}`
 * and custom properties such as Font Awesome 6's `--fa`). Plain JavaScript: also sent to the page.
 */
export function drawnPseudo(el: Element): { before: string; after: string; name: string } {
  const out = { before: '', after: '', name: '' };
  const doc = el.ownerDocument as Document & { __pbGlyphs?: Map<string, string> };
  const view = doc?.defaultView;
  if (!view || typeof view.getComputedStyle !== 'function') return out;
  const PUA = /[\uE000-\uF8FF]/;
  const glyphs = (): Map<string, string> => {
    if (doc.__pbGlyphs) return doc.__pbGlyphs;
    const m = new Map<string, string>();
    const classOf = (sel: string) => {
      const cs = sel.match(/\.([A-Za-z_][\w-]*)/g) ?? [];
      return cs.length ? cs[cs.length - 1].slice(1) : '';
    };
    const walk = (rules: CSSRuleList) => {
      for (const r of Array.from(rules)) {
        const sr = r as CSSStyleRule & { cssRules?: CSSRuleList };
        if (sr.style && sr.selectorText) {
          const vals: string[] = [sr.style.getPropertyValue('content')];
          for (let i = 0; i < sr.style.length; i++) {
            const p = sr.style[i];
            if (p.startsWith('--')) vals.push(sr.style.getPropertyValue(p));
          }
          for (const v of vals)
            for (const ch of (v ?? '').match(/[\uE000-\uF8FF]/g) ?? []) {
              const c = classOf(sr.selectorText.split(',')[0]);
              if (c && !m.has(ch)) m.set(ch, c);
            }
        }
        if (sr.cssRules) walk(sr.cssRules);
      }
    };
    for (const sh of Array.from(doc.styleSheets ?? [])) {
      try {
        walk(sh.cssRules);
      } catch {
        // a cross-origin sheet cannot be read here
      }
    }
    try {
      Object.defineProperty(doc, '__pbGlyphs', { value: m, configurable: true });
    } catch {
      // a frozen document: no cache
    }
    return m;
  };
  const parse = (c: string) => {
    const texts: string[] = [];
    const alts: string[] = [];
    let alt = false;
    let i = 0;
    while (i < c.length) {
      const ch = c[i];
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        let t = '';
        while (j < c.length && c[j] !== ch) {
          if (c[j] === '\\' && j + 1 < c.length) {
            const hex = /^[0-9a-fA-F]{1,6}/.exec(c.slice(j + 1));
            if (hex) {
              t += String.fromCodePoint(Number.parseInt(hex[0], 16));
              j += 1 + hex[0].length;
              if (c[j] === ' ') j++;
              continue;
            }
            t += c[j + 1];
            j += 2;
            continue;
          }
          t += c[j++];
        }
        (alt ? alts : texts).push(t);
        i = j + 1;
        continue;
      }
      if (ch === '/') {
        alt = true;
        i++;
        continue;
      }
      const a = /^attr\(\s*([\w-]+)[^)]*\)/.exec(c.slice(i));
      if (a) {
        (alt ? alts : texts).push(el.getAttribute(a[1]) ?? '');
        i += a[0].length;
        continue;
      }
      const other = /^[\w-]+(\([^)]*\))?/.exec(c.slice(i));
      i += other ? other[0].length : 1;
    }
    return { text: texts.join(''), alt: alts.join('') };
  };
  for (const k of ['before', 'after'] as const) {
    let cs: CSSStyleDeclaration;
    try {
      cs = view.getComputedStyle(el, `::${k}`);
    } catch {
      continue;
    }
    const c = cs?.content;
    if (!c || c === 'none' || c === 'normal') continue;
    if (cs.display === 'none' || cs.visibility !== 'visible' || Number(cs.opacity) === 0) continue;
    if (Number.parseFloat(cs.fontSize) === 0) continue;
    const { text, alt } = parse(c);
    if (!text && !alt) continue;
    out[k] = text;
    if (alt) out.name = alt;
    else if (PUA.test(text)) out.name = glyphs().get(text.match(PUA)![0]) ?? '';
  }
  return out;
}

/**
 * The severity a status message or icon shows: the strongest clue first (aria-invalid, words in its
 * classes, ids and data attributes, the icon inside by name or by a built-in profile's shape, a glyph
 * drawn by::before or::after, a leading word). Colour never makes something a status message
 * or icon on its own: once one of those clues, or its role, or a status-like
 * class, has identified it as one, its colour decides which severity it is, everywhere. Plain
 * JavaScript: also sent to the page, where it reads computed styles; on a snapshot it reads the
 * captured colours and pseudo content.
 */
export function severityOf(el: Element): 'error' | 'warning' | 'info' | 'success' | undefined {
  const WORDS: [RegExp, 'error' | 'warning' | 'info' | 'success'][] = [
    [/(^|[^a-z])(error|danger|invalid|critical|fail(ed|ure)?|negative)([^a-z]|$)/, 'error'],
    [/(^|[^a-z])(warning|warn|caution|attention)([^a-z]|$)/, 'warning'],
    [/(^|[^a-z])(success|ok|done|positive|confirm(ed|ation)?)([^a-z]|$)/, 'success'],
    [/(^|[^a-z])(info|information|notice|neutral|help)([^a-z]|$)/, 'info'],
  ];
  const GLYPHS: [RegExp, 'error' | 'warning' | 'info' | 'success'][] = [
    [/^[⚠\u26A0]\uFE0F?$/, 'warning'],
    [/^[✕✖❌⛔⊗ⓧ⨂]\uFE0F?$/, 'error'],
    [/^[✓✔✅☑]\uFE0F?$/, 'success'],
    [/^[ℹⓘ]\uFE0F?$/, 'info'],
  ];
  const live =
    !el.hasAttribute('data-pb-id') && typeof el.ownerDocument?.defaultView?.getComputedStyle === 'function';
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
  const drawnOf = (e: Element) =>
    live
      ? drawnPseudo(e)
      : {
          before: e.getAttribute('data-pb-before') ?? '',
          after: e.getAttribute('data-pb-after') ?? '',
          name: e.getAttribute('data-pb-glyph-name') ?? '',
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
  const icons = [...el.querySelectorAll('svg, i, img, [class*="icon" i], [class*="material" i]')];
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
    if (typeof SEVERITY_SHAPES !== 'undefined')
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
    const d = drawnOf(e);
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
    const hue = (c: string | null | undefined): 'error' | 'warning' | 'info' | 'success' | undefined => {
      const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/.exec(c ?? '');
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
      if (live) {
        const cs = e.ownerDocument.defaultView!.getComputedStyle(e);
        return [cs.fill, cs.borderLeftColor, cs.backgroundColor, cs.color];
      }
      return [e.getAttribute('fill'), e.getAttribute('data-pb-bg'), e.getAttribute('data-pb-fg')].filter(
        Boolean,
      ) as string[];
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

/** A hash of an SVG's normalised shapes: the same icon wherever it is reused. */
export function svgFingerprint(svg: Element): string {
  const norm = (s: string | null) =>
    (s ?? '')
      .replace(/\s+/g, ' ')
      .replace(/(\d+\.\d{2})\d+/g, '$1')
      .trim();
  const parts = [...svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse')].map((p) => {
    const t = p.tagName.toLowerCase();
    const v =
      t === 'path'
        ? p.getAttribute('d')
        : ['cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'points', 'rx', 'ry']
            .map((a) => p.getAttribute(a) ?? '')
            .join(',');
    return `${t}:${norm(v)}`;
  });
  let h = 2166136261;
  const s = parts.join('|');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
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
export function typeSelector(roles: string[], css?: string): string {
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

export interface WordsOptions {
  human: boolean;
  /** Attribute-name cleaning lists (settings names.prefixes and names.noise). */
  clean?: { prefixes: string[]; noise: string[]; pattern?: string };
  /** The column a context names ("in the "Price" Column"). */
  column?: Description;
  /** A row named where rows have no markup ("in the "Di" Row" on a div grid): its band. */
  row?: Description;
  /** Reference pictures for the picture match (on by default). */
  pictures?: boolean;
  /** The type's query as the page engine's tree (query-defined types). */
  typeTree?: unknown;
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
  if (d.text === undefined && !cat.look && !o.column) return undefined;
  const mode = d.mode ?? 'normal';
  const how = d.match === 'starts' ? 'starts' : d.match === 'ends' ? 'ends' : d.exact ? 'is' : 'contains';
  const re =
    d.text === undefined
      ? undefined
      : d.match === 'regex'
        ? new RegExp(`^(?:${d.text})$`, mode === 'ignore-case' ? 'i' : '')
        : namePattern(d.text, mode, how);
  const look = cat.look ? ICON_MEANINGS[cat.look] : undefined;
  const rowRe =
    o.row?.text !== undefined
      ? namePattern(o.row.text, o.row.mode ?? 'normal', o.row.exact ? 'is' : 'contains')
      : undefined;
  const colRe =
    o.column?.text !== undefined
      ? namePattern(o.column.text, o.column.mode ?? 'normal', o.column.exact ? 'is' : 'contains')
      : undefined;
  return {
    ...(d.text !== undefined ? { words: d.text } : {}),
    ...(re ? { re: [re.source, re.flags] as [string, string] } : {}),
    routes: [...routes],
    sel: typeSelector(cat.roles, cat.css),
    roles: cat.roles,
    ...(cat.css ? { css: cat.css } : {}),
    ...(cat.wordless ? { wordless: true } : {}),
    ...(cat.columnOnly ? { columnOnly: true } : {}),
    ...(colRe ? { column: [colRe.source, colRe.flags] as [string, string] } : {}),
    ...(rowRe ? { row: [rowRe.source, rowRe.flags] as [string, string] } : {}),
    human: o.human,
    ...(cat.hiddenNames ? { hiddenNames: true } : {}),
    ...(look && cat.look
      ? {
          look: {
            glyphs: look.glyphs,
            names: iconNamesOf(cat.look),
            ...(o.pictures !== false && ICON_REFS[cat.look] ? { refs: ICON_REFS[cat.look] } : {}),
            ...(cat.fingerprints ? { fingerprints: cat.fingerprints } : {}),
            ...(cat.lookTokens?.length ? { tokens: cat.lookTokens.map((t) => t.toLowerCase()) } : {}),
          },
        }
      : {}),
    clean: o.clean ?? { prefixes: NAME_PREFIXES, noise: NAME_NOISE },
    ...(o.typeTree ? { typeTree: o.typeTree } : {}),
    ...(o.attrs?.length ? { attrs: o.attrs } : {}),
    ...(d.every || d.plural ? { every: true } : {}),
  };
}
