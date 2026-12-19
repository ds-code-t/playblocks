// Queries on a live page. A query compiles to ordinary Playwright locators wherever it can
// (AND is locator.and, OR is locator.or, >> searches inside), so auto-waiting, strict mode and
// expect retries all work. Parts Playwright has no native form for (NOT and colour) run in
// the pb= selector engine, which evaluates them inside the page in an isolated world.
import { SEVERITY_SHAPES } from '../describe/index.ts';
import { type FrameLocator, type Locator, type Page, selectors } from '@playwright/test';
import { type Description, getCategory, NEW_STATES, parseDescription } from '../describe/index.ts';
import { PbError } from '../registry/index.ts';
import {
  CONTAINER_SEL,
  IDENTITY_KEYS,
  KEY_ATTRS,
  KEY_GROUP_MAX,
  KEY_SPOTS_MAX,
  keyBook,
  keyEntry,
  MEMBER_SEL,
  sameOf,
} from '../snapshot/index.ts';
import { type Node, namedSelectors, operandKind, parseQuery } from '../select/index.ts';
import { feedMarksSource } from '../watch/index.ts';
import {
  COLOR_RE,
  deltaE,
  INPUT_ROLES,
  NAME_FROM_CONTENT,
  nameOf,
  norm,
  parseColor,
  roleOf,
  drawnPseudo,
  severityOf,
  TAG_ROLES,
  type WordsQuery,
  wordsFirst,
  wordsQueryFor,
  xpathEngine,
} from '../snapshot/index.ts';

type Root = Page | Locator | FrameLocator;

/** In-page operand forms (JSON, sent to the pb= engine). */
type PageOperand =
  | { k: 'css'; v: string }
  | { k: 'xpath'; v: string }
  | { k: 'text'; v: string; exact: boolean }
  | { k: 'role'; roles: string[]; name?: string; exact: boolean; states: string[] }
  | { k: 'color'; which: 'fg' | 'bg'; rgb: [number, number, number]; tol: number }
  /** The words are shown in ink a person can see (human mode names). */
  | { k: 'shown'; v: string; exact?: boolean; letters?: boolean; cs?: boolean }
  | { k: 'name'; re: string; flags: string }
  /** What the element holds, against the step's pattern: what is typed in a field, the options chosen in a dropdown, else its text. */
  | { k: 'held'; re: string; flags: string }
  /** Placed under, above or near a box (area relations; nothing is written into the page). */
  | { k: 'rel'; rel: 'under' | 'above' | 'near'; box: [number, number, number, number] }
  /** Not inside any of these boxes (areas left out with "not in"). */
  | { k: 'outside'; boxes: [number, number, number, number][] }
  /** Holds a value (what is typed or chosen now, not the attribute) or is empty. */
  | { k: 'filled'; want: boolean }
  /** The words-first locator: the quoted words first, then the type's routes. */
  | { k: 'words'; q: WordsQuery }
  /** The severity an element shows (error, warning, info, success). */
  | { k: 'severity'; v: string }
  /** No words of its own (an icon button). */
  | { k: 'wordless' }
  /** Shown or not (visible and displayed keep the shown ones, invisible the hidden ones). */
  | { k: 'shownState'; want: boolean }
  /** A state word's built-in meaning: the one predicate of filters and checks. */
  | { k: 'state'; s: string; not?: boolean };

export type PageTree =
  | { op: 'operand'; o: PageOperand }
  | { op: 'and' | 'or'; args: PageTree[] }
  | { op: 'not'; arg: PageTree }
  | { op: 'within'; scope: PageTree; inner: PageTree };

const ROLE_RE = /^role=([\w-]+)(?:\[name(\*?)=["']([^"']*)["']\])?$/;

const WORDS_RE = /^words=(?:([^:"]+):)?"([\s\S]*)"$/;
const SEVERITY_RE = /^severity=(error|warning|info|success)$/i;

/** The kinds of operand Playwright's own selectors cannot run: PlayBlocks' engine in the page does. */
const ENGINE_KINDS = new Set(['fg', 'bg', 'words', 'severity']);

function needsEngine(n: Node): boolean {
  if (n.op === 'operand') return ENGINE_KINDS.has(operandKind(n.src).kind);
  if (n.op === 'not') return true;
  if (n.op === 'within') return needsEngine(n.scope) || needsEngine(n.inner);
  return n.args.some(needsEngine);
}

/** Expand named selectors (@Name) into their trees. */
function expand(n: Node, seen: string[] = []): Node {
  if (n.op === 'operand') {
    const m = /^@([\w.-]+)$/.exec(n.src);
    if (!m) return n;
    const body = namedSelectors()[m[1]];
    if (!body) throw new PbError('E_INPUT', `unknown named selector @${m[1]}`);
    if (seen.includes(m[1]))
      throw new PbError('E_INPUT', `named selector cycle: @${[...seen, m[1]].join(' -> @')}`);
    return expand(parseQuery(body), [...seen, m[1]]);
  }
  if (n.op === 'not') return { op: 'not', arg: expand(n.arg, seen) };
  if (n.op === 'within') return { op: 'within', scope: expand(n.scope, seen), inner: expand(n.inner, seen) };
  return { op: n.op, args: n.args.map((a) => expand(a, seen)) };
}

/** Turn one operand into its in-page form; descriptions must be simple (category, text, states). */
function pageOperand(src: string, human = true): PageOperand {
  const s = src.trim();
  const kind = operandKind(s);
  const shape = (example: string): never => {
    throw new PbError('E_INPUT', `not a ${kind.label} operand: ${s} (${example})`);
  };
  if (kind.snapshot)
    throw new PbError(
      'E_UNSUPPORTED',
      `${kind.label} operands run through the select op or a snapshot for now: ${s}`,
    );
  if (kind.kind === 'severity') {
    const sv = SEVERITY_RE.exec(s) ?? shape(kind.example);
    return { k: 'severity', v: sv[1].toLowerCase() };
  }
  if (kind.kind === 'words') {
    const wm = WORDS_RE.exec(s) ?? shape(kind.example);
    // words=Textbox:"Email" (or words="Save" for any element): the words-first route, written in a query.
    const type = (wm[1] ?? 'element').trim();
    const cat = getCategory(type);
    if (!cat) throw new PbError('E_INPUT', `unknown element type "${type}" in ${s}`);
    const q = wordsQueryFor(
      { exact: true, states: [], context: [], text: wm[2] },
      { ...cat, routes: cat.routes ?? ['on it'] },
      { human },
    );
    if (!q) throw new PbError('E_INPUT', `the type "${type}" has no route for words: ${s}`);
    return { k: 'words', q };
  }
  if (kind.kind === 'css') return { k: 'css', v: s.slice(4) };
  if (kind.kind === 'xpath') {
    if (s.startsWith('xpath3='))
      throw new PbError('E_UNSUPPORTED', `XPath 3 runs on a snapshot (the select op) for now: ${s}`);
    return { k: 'xpath', v: s.startsWith('xpath1=') ? s.slice(7) : s.startsWith('xpath=') ? s.slice(6) : s };
  }
  if (kind.kind === 'text') {
    const raw = s.slice(5);
    const exact = /^["'].*["']$/.test(raw);
    return { k: 'text', v: exact ? raw.slice(1, -1) : raw, exact };
  }
  if (kind.kind === 'role') {
    const rm = ROLE_RE.exec(s) ?? shape(kind.example);
    return { k: 'role', roles: [rm[1]], name: rm[3], exact: !rm[2], states: [] };
  }
  if (kind.kind === 'fg' || kind.kind === 'bg') {
    const cm = COLOR_RE.exec(s) ?? shape(kind.example);
    return {
      k: 'color',
      which: cm[1].toLowerCase() as 'fg',
      rgb: parseColor(cm[2]),
      tol: cm[3] ? Number(cm[3]) : 10,
    };
  }
  if (kind.kind === 'builtin') return { k: 'state', s: s.slice(kind.prefix.length) };
  if (kind.kind === 'named')
    throw new PbError('E_INPUT', `the named selector ${s} is expanded before it runs: write it in a query`);
  const d = parseDescription(s);
  if (d.ordinal !== undefined || d.context.length)
    throw new PbError(
      'E_INPUT',
      `inside NOT or a colour query, describe elements without ordinals or context: ${s}`,
      {
        possibleCause:
          'this may be because ordinals and context mean nothing inside NOT or a colour query (outside it they do: the "Orders" Table >> role=link AND NOT text=Draft)',
      },
    );
  const cat = d.category ? getCategory(d.category) : undefined;
  if (d.category && !cat) throw new PbError('E_INPUT', `unknown element category "${d.category}"`);
  if (cat?.query)
    throw new PbError('E_INPUT', `a category defined by a query cannot be used inside NOT: ${s}`);
  if (cat?.css) return { k: 'css', v: cat.css };
  if (!cat?.roles.length) {
    if (d.text === undefined)
      throw new PbError('E_INPUT', `an element without a category needs quoted text: ${s}`);
    return { k: 'text', v: d.text, exact: d.exact };
  }
  return { k: 'role', roles: cat.roles, name: d.text, exact: d.exact, states: d.states };
}

/** A query as the in-page engine's tree (named selectors expanded), or undefined when it has parts
 * the engine cannot run (ordinals, relations, pictures). Used to tell an element's type in the page. */
export function pageTreeOf(q: string): PageTree | undefined {
  try {
    return toPageTree(expand(parseQuery(q)));
  } catch {
    return undefined;
  }
}

function toPageTree(n: Node): PageTree {
  if (n.op === 'operand') return { op: 'operand', o: pageOperand(n.src) };
  if (n.op === 'not') return { op: 'not', arg: toPageTree(n.arg) };
  if (n.op === 'within') return { op: 'within', scope: toPageTree(n.scope), inner: toPageTree(n.inner) };
  return { op: n.op, args: n.args.map(toPageTree) };
}

// ---------- the in-page engine ----------

/** Source of the pb= engine, built from the same role and colour code the snapshot uses. */
function engineSource(): string {
  const fn = (f: (...a: never[]) => unknown) => f.toString();
  return `(() => {
  const INPUT_ROLES = ${JSON.stringify(INPUT_ROLES)};
  const TAG_ROLES = ${JSON.stringify(TAG_ROLES)};
  const NAME_FROM_CONTENT = new Set(${JSON.stringify([...NAME_FROM_CONTENT])});
  const ATTR = { value: 'data-pb-value', checked: 'data-pb-checked' };
  const SEVERITY_SHAPES = ${JSON.stringify(SEVERITY_SHAPES)};
  const norm = ${fn(norm)};
  ${fn(roleOf)}
  function textOf(el) { return norm(el.textContent); }
  function byIds(doc, ids) { return ids.split(/\\s+/).map((id) => doc.getElementById(id)).filter(Boolean).map(textOf).join(' '); }
  function explicitLabel(el) {
    const doc = el.ownerDocument; const id = el.getAttribute('id');
    if (id) for (const l of doc.querySelectorAll('label[for]')) if (l.getAttribute('for') === id) return textOf(l);
    const wrap = el.closest('label');
    if (wrap) return norm([...wrap.childNodes].filter((n) => n !== el && !(n.contains && n.contains(el))).map((n) => n.textContent).join(' '));
    return '';
  }
  ${fn(nameOf)}
  ${fn(deltaE)}
  ${fn(wordsFirst)}
  ${fn(drawnPseudo)}
  ${fn(severityOf)}
  // Whether a document is as it was: asked of the page's change feed, whose observer is the only
  // one a page carries (this engine watches nothing itself).
  const marksOf = ${feedMarksSource()};
  // The places to look, listed again when nodes came or went in the document.
  const ROOTS = new WeakMap();
  function rootsOf(doc) {
    const mark = marksOf(doc).tree;
    let c = ROOTS.get(doc);
    if (!c || c.mark !== mark) {
      const roots = [doc];
      for (let i = 0; i < roots.length; i++) for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
      ROOTS.set(doc, (c = { mark, roots }));
    }
    return c.roots;
  }
  // A small mask of an SVG icon, drawn synchronously from its shapes (the picture match).
  const MASKS = new Map();
  function raster(svg) {
    const key = typeof svg === 'string' ? svg : null;
    if (key && MASKS.has(key)) return MASKS.get(key);
    let el = svg;
    try {
      if (typeof svg === 'string') el = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
      const N = 24;
      const cv = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(N, N) : Object.assign(document.createElement('canvas'), { width: N, height: N });
      const g = cv.getContext('2d');
      const vb = (el.getAttribute('viewBox') || '0 0 24 24').split(/[\\s,]+/).map(Number);
      const sc = N / Math.max(vb[2] || 24, vb[3] || 24);
      g.setTransform(sc, 0, 0, sc, -vb[0] * sc, -vb[1] * sc);
      const fillOf = (e) => { for (let x = e; x && x.getAttribute; x = x.parentNode) { const f = x.getAttribute('fill'); if (f) return f; } return '#000'; };
      const strokeOf = (e) => { for (let x = e; x && x.getAttribute; x = x.parentNode) { const f = x.getAttribute('stroke'); if (f) return f; } return 'none'; };
      const widthOf = (e) => { for (let x = e; x && x.getAttribute; x = x.parentNode) { const w = x.getAttribute('stroke-width'); if (w) return Number(w); } return 1; };
      for (const p of el.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse')) {
        const t = p.tagName.toLowerCase(); const a = (n) => Number(p.getAttribute(n) || 0);
        let path;
        if (t === 'path') path = new Path2D(p.getAttribute('d') || '');
        else { path = new Path2D();
          if (t === 'circle') path.arc(a('cx'), a('cy'), a('r'), 0, Math.PI * 2);
          else if (t === 'ellipse') path.ellipse(a('cx'), a('cy'), a('rx'), a('ry'), 0, 0, Math.PI * 2);
          else if (t === 'rect') path.rect(a('x'), a('y'), a('width'), a('height'));
          else if (t === 'line') { path.moveTo(a('x1'), a('y1')); path.lineTo(a('x2'), a('y2')); }
          else { const pts = (p.getAttribute('points') || '').trim().split(/[\\s,]+/).map(Number); for (let i = 0; i + 1 < pts.length; i += 2) i ? path.lineTo(pts[i], pts[i + 1]) : path.moveTo(pts[i], pts[i + 1]); if (t === 'polygon') path.closePath(); }
        }
        const f = fillOf(p); const st = strokeOf(p);
        if (f !== 'none' && t !== 'line' && t !== 'polyline') { g.fillStyle = '#000'; g.fill(path); }
        if (st !== 'none') { g.strokeStyle = '#000'; g.lineWidth = widthOf(p) || 1; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(path); }
      }
      const d = g.getImageData(0, 0, N, N).data;
      // Ink kept as a mask, moved and scaled to its own bounding box so size and padding do not count.
      let [x0, y0, x1, y1] = [N, N, -1, -1];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (d[(y * N + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      if (x1 < 0) return undefined;
      const out = new Uint8Array(16 * 16);
      const w = x1 - x0 + 1, h = y1 - y0 + 1, s = Math.max(w, h);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const sx = x0 + Math.floor((x + 0.5) * s / 16) - Math.floor((s - w) / 2), sy = y0 + Math.floor((y + 0.5) * s / 16) - Math.floor((s - h) / 2);
        out[y * 16 + x] = sx >= 0 && sy >= 0 && sx < N && sy < N && d[(sy * N + sx) * 4 + 3] > 60 ? 1 : 0;
      }
      if (key) MASKS.set(key, out);
      return out;
    } catch { return undefined; }
  }
  const SHOWN = (el) => { try { return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); } catch { return true; } };
  // One predicate per state word: the built-in meaning a filter and a check share.
  const NEW_STATE_FNS = { ${NEW_STATES.filter((x) => x.dom)
    .map((x) => `${JSON.stringify(x.name)}: ${x.dom!.toString()}`)
    .join(', ')} };
  function deepActive(doc) { let a = doc.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; }
  function isDisabled(el) { return (typeof el.matches === 'function' && el.matches(':disabled')) || !!el.closest('[aria-disabled="true"]'); }
  function isReadonly(el) { return el.readOnly === true || el.getAttribute('aria-readonly') === 'true'; }
  function isFilled(el) {
    const v = el.value;
    return typeof v === 'string' && el.tagName !== 'BUTTON' && el.tagName !== 'LI' && el.tagName !== 'OPTION' ? v !== '' : !!(el.textContent || '').trim();
  }
  function isEditable(el) {
    if (isDisabled(el) || isReadonly(el)) return false;
    const t = el.tagName;
    if (t === 'INPUT') return !/^(button|submit|reset|checkbox|radio|file|image|hidden|range|color)$/i.test(el.type);
    if (t === 'TEXTAREA' || t === 'SELECT' || el.isContentEditable) return true;
    return ['textbox', 'searchbox', 'combobox', 'spinbutton'].includes(el.getAttribute('role') || '');
  }
  // An option a person could pick: shown, or in a dropdown that is shown and can be opened.
  function optionPickable(el) {
    if (isDisabled(el)) return false;
    if (SHOWN(el)) return true;
    const sel = el.closest('select');
    if (sel) return SHOWN(sel) && !isDisabled(sel);
    const lb = el.closest('[role="listbox"], datalist');
    if (!lb) return false;
    const r = lb.getRootNode();
    const id = lb.id;
    const owners = id && r.querySelectorAll ? [...r.querySelectorAll('[aria-controls], [aria-owns], input[list]')].filter((o) => (o.getAttribute('aria-controls') || o.getAttribute('aria-owns') || o.getAttribute('list') || '').split(/\\s+/).includes(id)) : [];
    const box = lb.parentElement && lb.parentElement.closest('[role="combobox"]');
    if (box) owners.push(box);
    return owners.some((o) => SHOWN(o) && !isDisabled(o));
  }
  function stateIs(el, s) {
    const a = (n) => el.getAttribute(n);
    switch (s) {
      case 'checked': return el.checked === true || a('aria-checked') === 'true';
      case 'unchecked': return !(el.checked === true || a('aria-checked') === 'true' || a('aria-checked') === 'mixed');
      case 'disabled': return isDisabled(el);
      case 'enabled': return !isDisabled(el);
      case 'expanded': return a('aria-expanded') === 'true' || (el.tagName === 'DETAILS' && el.open);
      case 'collapsed': return a('aria-expanded') === 'false' || (el.tagName === 'DETAILS' && !el.open);
      case 'selected': return el.selected === true || a('aria-selected') === 'true';
      // A "*" drawn by its label's::before or::after marks it required too.
      case 'required': return el.required === true || a('aria-required') === 'true' || [...(el.labels || [])].some((l) => [l, ...l.querySelectorAll('span, abbr, b')].some((x) => { const d = drawnPseudo(x); return /^\\s*\\*\\s*$/.test(d.before) || /^\\s*\\*\\s*$/.test(d.after); }));
      case 'readonly': return isReadonly(el);
      case 'editable': return isEditable(el);
      case 'focused': return el === deepActive(el.ownerDocument);
      case 'filled': return isFilled(el);
      case 'empty': return !isFilled(el);
      case 'present': return el.isConnected;
      case 'visible': case 'displayed': return SHOWN(el);
      case 'invisible': return !SHOWN(el);
      case 'pickable': return optionPickable(el);
    }
    const f = NEW_STATE_FNS[s];
    return f ? !!f(el) : false;
  }
  const WORDS_LAST = new Map();
  function words(q, scope) {
    const doc = scope[0] ? scope[0].ownerDocument : document;
    const env = {
      ...(q.typeTree ? { isType: (el) => run(q.typeTree, [el]).length > 0 } : {}),
      roots: rootsOf(doc),
      box: (el) => { const r = el.getBoundingClientRect(); return r.width || r.height ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : undefined; },
      shown: SHOWN,
      inked: (n) => {
        const p = n.parentElement;
        if (!p) return false;
        const b = p.getBoundingClientRect();
        const r = n.ownerDocument.createRange();
        r.selectNodeContents(n);
        return [...r.getClientRects()].some((q) => q.right > b.left + 1 && q.left < b.right - 1 && q.bottom > b.top + 1 && q.top < b.bottom - 1);
      },
      roleOf,
      style: (el) => { const cs = getComputedStyle(el); return [cs.fontWeight, cs.fontStyle, cs.backgroundColor, cs.color].join('|'); },
      raster,
      pseudo: drawnPseudo,
    };
    const r = wordsFirst(q, env);
    WORDS_LAST.set(JSON.stringify(q), r.route);
    const set = new Set(r.found);
    return scope.filter((e) => set.has(e));
  }
  function toLab([r, g, b]) {
    const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const [R, G, B] = [lin(r), lin(g), lin(b)];
    const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
    const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
    const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
  }
  const OVERLAY = '[data-pb-overlay], [data-pb-overlay] *';
  const rgbOf = (s) => { const m = /rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)(?:,\\s*([\\d.]+))?/.exec(s || ''); return m && (m[4] === undefined || Number(m[4]) > 0) ? [Number(m[1]), Number(m[2]), Number(m[3])] : undefined; };
  function bgOf(el) { for (let e = el; e; e = e.parentElement) { const c = rgbOf(getComputedStyle(e).backgroundColor); if (c) return c; } return [255, 255, 255]; }
  function all(root) {
    const out = [];
    const walk = (r) => { for (const e of r.querySelectorAll('*')) { out.push(e); if (e.shadowRoot) walk(e.shadowRoot); } };
    walk(root);
    return out.filter((e) => !e.matches(OVERLAY));
  }
  const nt = (s) => norm(s).toLowerCase();
  // Text a person can see on or for an element: its own text nodes that are drawn inside its box
  // (not pushed away, clipped or transparent), the visible text of its labels, a shown placeholder,
  // and a button's value. Names only a screen reader hears (aria-label) are not here.
  // A label's own drawn words: the text of a control it wraps (a dropdown's options, a field's
  // text) is the control's, not the label's.
  const IN_CONTROL = 'select, option, optgroup, datalist, textarea, [role="listbox"], [role="option"]';
  function inkText(el, ownOnly) {
    const out = [];
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return '';
    const w = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const p = n.parentElement;
      if (!p || !n.nodeValue.trim()) continue;
      if (ownOnly && p.closest(IN_CONTROL) && el.contains(p.closest(IN_CONTROL))) continue;
      const cs = getComputedStyle(p);
      if (cs.visibility !== 'visible' || Number(cs.opacity) === 0 || parseFloat(cs.fontSize) === 0) continue;
      const c = rgbOf(cs.color); if (!c) continue;
      const r = el.ownerDocument.createRange(); r.selectNodeContents(n);
      const seen = [...r.getClientRects()].some((q) => q.right > box.left + 1 && q.left < box.right - 1 && q.bottom > box.top + 1 && q.top < box.bottom - 1);
      if (seen) out.push(n.nodeValue);
    }
    return out.join(' ');
  }
  // Labels found from the labels' side: Chromium's element.labels walks the whole document the
  // first time it is read for each element.
  function labelsOf(e) {
    const r = e.getRootNode();
    const all = r.getElementsByTagName ? r.getElementsByTagName('label') : r.querySelectorAll('label');
    const out = [];
    for (const l of all) if (l.control === e) out.push(l);
    return out;
  }
  function shownText(el) { return nt(shownParts(el).join(' ')); }
  function shownParts(el) {
    const parts = [inkText(el)];
    const doc = el.ownerDocument;
    for (const l of labelsOf(el)) parts.push(inkText(l, true));
    const lb = el.getAttribute('aria-labelledby');
    if (lb) for (const id of lb.split(/\\s+/)) { const t = doc.getElementById(id); if (t) parts.push(inkText(t)); }
    // A placeholder names a field even once it holds a value: it was the name the person read.
    if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.placeholder) parts.push(el.placeholder);
    if (el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type) && el.value) parts.push(el.value);
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
      const lab = el.closest('label'); if (lab) parts.push(inkText(lab, true));
    }
    // An option of a dropdown that is shown and can be opened: a person reads it by opening it.
    if ((el.tagName === 'OPTION' || el.getAttribute('role') === 'option') && !parts[0] && optionPickable(el)) parts.push(norm(el.textContent));
    return parts.filter(Boolean);
  }
  function states(el, role) {
    const s = [];
    const a = (n) => el.getAttribute(n);
    const checked = el.checked === true || a('aria-checked') === 'true';
    if (checked) s.push('checked'); else if (['checkbox','radio','switch'].includes(role)) s.push('unchecked');
    if (el.disabled || a('aria-disabled') === 'true') s.push('disabled'); else s.push('enabled');
    if (el.selected || a('aria-selected') === 'true') s.push('selected');
    if (a('aria-expanded') === 'true' || (el.tagName === 'DETAILS' && el.open)) s.push('expanded');
    else if (a('aria-expanded') === 'false' || el.tagName === 'DETAILS') s.push('collapsed');
    if (el.required || a('aria-required') === 'true') s.push('required');
    if (el.readOnly || a('aria-readonly') === 'true') s.push('readonly');
    if (el === el.ownerDocument.activeElement) s.push('focused');
    return s;
  }
  function operand(o, scope) {
    switch (o.k) {
      case 'css': { const set = new Set(); for (const e of scope) if (e.matches(o.v)) set.add(e); return scope.filter((e) => set.has(e)); }
      case 'xpath': {
        const doc = scope[0] ? scope[0].ownerDocument : document;
        const r = doc.evaluate(o.v, doc, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        const set = new Set(); for (let i = 0; i < r.snapshotLength; i++) set.add(r.snapshotItem(i));
        return scope.filter((e) => set.has(e));
      }
      case 'text': {
        const want = nt(o.v);
        const hits = scope.filter((e) => { const t = nt(e.textContent); return o.exact ? t === want : t.includes(want); });
        const set = new Set(hits);
        return hits.filter((e) => !hits.some((x) => x !== e && e.contains(x) && set.has(x)));
      }
      case 'role': return scope.filter((e) => {
        const role = roleOf(e);
        if (!o.roles.includes(role)) return false;
        if (o.name !== undefined) { const n = nt(nameOf(e, role)), w = nt(o.name); if (o.exact ? n !== w : !n.includes(w)) return false; }
        const st = states(e, role);
        return o.states.every((s) => st.includes(s));
      });
      case 'name': {
        // The accessible name as the snapshot engine computes it, against the step's pattern: used
        // on very large pages instead of the browser-side name, which reads every element's labels
        //.
        const re = new RegExp(o.re, o.flags);
        return scope.filter((e) => re.test(nameOf(e, roleOf(e))));
      }
      case 'held': {
        const re = new RegExp(o.re, o.flags);
        return scope.filter((e) => {
          const t = e.tagName === 'SELECT'
            ? Array.from(e.selectedOptions).map((x) => (x.text || '').trim()).join(', ')
            : e.tagName === 'INPUT' || e.tagName === 'TEXTAREA'
              ? e.value || ''
              : (e.innerText != null ? e.innerText : e.textContent) || '';
          return re.test(t.trim());
        });
      }
      case 'shown': {
        // ~letters~ quotes compare letters and digits only, as the name match itself does.
        // Double quotes and backticks keep case; single quotes and tildes do not (the match modes).
        const base = o.cs ? (x) => norm(x) : nt;
        const f = o.letters ? (x) => nt(x).replace(/[^\\p{L}\\p{N}]+/gu, '') : base;
        const want = f(o.v);
        return scope.filter((e) => (o.exact ? shownParts(e).some((p) => f(p) === want) : f(shownParts(e).join(' ')).includes(want)));
      }
      case 'rel': {
        const [L, T, R, B] = o.box;
        return scope.filter((el) => {
          const v = el.getBoundingClientRect();
          const w = el.ownerDocument.defaultView || window;
          const r = { left: v.left + w.scrollX, top: v.top + w.scrollY, right: v.right + w.scrollX, bottom: v.bottom + w.scrollY, width: v.width, height: v.height };
          if (!r.width && !r.height) return false;
          // The anchor itself, what holds it and what it holds are not placed relative to it.
          if (r.left <= L + 1 && r.top <= T + 1 && r.right >= R - 1 && r.bottom >= B - 1) return false;
          if (r.left >= L - 1 && r.top >= T - 1 && r.right <= R + 1 && r.bottom <= B + 1) return false;
          if (o.rel === 'under') return r.top >= B - 1;
          if (o.rel === 'above') return r.bottom <= T + 1;
          const dx = Math.max(L - r.right, r.left - R, 0);
          const dy = Math.max(T - r.bottom, r.top - B, 0);
          return Math.hypot(dx, dy) <= 50;
        });
      }
      case 'outside': return scope.filter((el) => {
        const v = el.getBoundingClientRect();
        const w = el.ownerDocument.defaultView || window;
        const r = { left: v.left + w.scrollX, top: v.top + w.scrollY, right: v.right + w.scrollX, bottom: v.bottom + w.scrollY, width: v.width, height: v.height };
        return !o.boxes.some(([L, T, R, B]) => r.left >= L - 1 && r.top >= T - 1 && r.right <= R + 1 && r.bottom <= B + 1 && (r.width || r.height));
      });
      case 'words': return words(o.q, scope);
      case 'severity': return scope.filter((e) => severityOf(e) === o.v);
      case 'wordless': return scope.filter((e) => !norm(e.textContent));
      case 'shownState': return scope.filter((e) => SHOWN(e) === o.want);
      case 'state': return scope.filter((e) => stateIs(e, o.s) === !o.not);
      case 'filled': return scope.filter((e) => {
        const v = e.value;
        const has = typeof v === 'string' && e.tagName !== 'BUTTON' && e.tagName !== 'LI'
          ? v !== ''
          : !!(e.textContent || '').trim();
        return has === o.want;
      });
      case 'color': return scope.filter((e) => {
        const cs = getComputedStyle(e);
        const have = o.which === 'fg' ? rgbOf(cs.color) : bgOf(e);
        return have ? deltaE(have, o.rgb) <= o.tol : false;
      });
    }
    return [];
  }
  function run(t, scope) {
    switch (t.op) {
      case 'operand': return operand(t.o, scope);
      case 'not': { const minus = new Set(run(t.arg, scope)); return scope.filter((e) => !minus.has(e)); }
      case 'and': { let out = scope; for (const a of t.args) { if (!out.length) break; out = run(a, out); } return out; }
      case 'or': { const set = new Set(); for (const a of t.args) for (const e of run(a, scope)) set.add(e); return scope.filter((e) => set.has(e)); }
      case 'within': { const outer = run(t.scope, scope); const inside = new Set(); for (const o of outer) for (const e of all(o)) inside.add(e); return run(t.inner, scope.filter((e) => inside.has(e))); }
    }
    return [];
  }
  // A "self" body filters the element it is chained on (loc.locator('pb=...')), instead of
  // searching the whole document and intersecting: an AND that costs one test per candidate
  // (Grok's Casita retest, 2026-12-06: on a page of 20,000 rows, each whole-document pass of the
  // shown operand cost seconds, and a step resolves its locator several times).
  // Pins: on a page where finding an element is slow, a step finds it once and holds it for the
  // rest of the step ("pinSet" is chained on the found element; "pin" gives it back), \`it\` asks the
  // pin for the element the step before acted on, and a loop holds each item by one. The held
  // element is given back by the one identity check (src/snapshot/same.ts, put here as it is): the
  // same element while it is in the page (its row's key agreeing), else the trusted list in its
  // order (attributes, then what it shows), taken when it was picked; keys that disagree or none
  // left, nothing is returned and the step fails rather than act on the wrong element. After a step
  // on it, "pinRetake" takes its keys again where it is now (chained on where it was dropped, it
  // looks there too). Held in this frame's isolated world, never written into the page.
  const PINS = new Map();
  const KEY_ATTRS = ${JSON.stringify(KEY_ATTRS)};
  const MEMBER_SEL = ${JSON.stringify(MEMBER_SEL)};
  const sameOf = ${fn(sameOf)};
  const keyEntry = ${fn(keyEntry)};
  const BOOK = ${JSON.stringify({
    member: MEMBER_SEL,
    container: CONTAINER_SEL,
    order: IDENTITY_KEYS,
    groupMax: KEY_GROUP_MAX,
    spotMax: KEY_SPOTS_MAX,
  })};
  // A document's own tree is as it was while the feed's count stands; a shadow root's insides are
  // read again in each task (a document's observer does not see into them).
  const book = (${fn(keyBook)})(BOOK, (root) => {
    const m = marksOf(root.nodeType === 9 ? root : root.ownerDocument || document);
    return root.nodeType === 9 ? m.any : 't' + m.turn;
  });
  let bookNow = JSON.stringify(BOOK);
  // The trusted list and limits a pin was taken under (the profile's, the settings').
  function useCfg(c) {
    const next = { ...BOOK, ...(c || {}) };
    const k = JSON.stringify(next);
    if (k !== bookNow) {
      bookNow = k;
      book.use(next);
    }
    return next;
  }
  function factsOf(el) {
    const item = el.closest(MEMBER_SEL);
    let key;
    if (item) {
      for (const a of KEY_ATTRS) { const v = item.getAttribute(a); if (v) { key = a + '=' + v; break; } }
      if (!key && item !== el && item.id) key = 'id=' + item.id;
    }
    const f = { tag: el.tagName };
    if (key) f.key = key;
    return f;
  }
  function take(p, el) {
    useCfg(p.cfg);
    let e = el;
    for (; e.parentNode && e.parentNode.nodeType === 1; e = e.parentNode);
    const t = book.take(el);
    Object.assign(p, { el, tag: el.tagName, top: e, home: el.getRootNode(), kind: t.kind, group: t.group, groupEl: t.groupEl, want: { ...factsOf(el), at: t.at, keys: t.keys } });
  }
  function pinSet(el, id, cfg) {
    // Chained on every match, the first in reading order is held.
    if (PINS.has(id)) return;
    const p = { cfg, order: useCfg(cfg).order };
    take(p, el);
    PINS.set(id, p);
    if (PINS.size > 5000) PINS.delete(PINS.keys().next().value);
  }
  function within(root, el) {
    for (let e = el; e; e = e.parentNode || e.host) if (e === root) return true;
    return false;
  }
  /** The held element now, by the one check (only the members inside \`inside\`, where it was dropped). */
  function resolvePin(p, inside) {
    const el = p.el;
    // Still in the page, its row's key agreeing: the same element.
    if (!inside && el.isConnected && 'at' in sameOf({ ...p.want, live: '0' }, [{ ...factsOf(el), live: '0' }], p.order))
      return el;
    useCfg(p.cfg);
    const top = inside || (p.top && p.top.isConnected ? p.top : document.documentElement);
    const cands = [...top.getElementsByTagName(p.tag)].slice(0, 20000);
    const facts = cands.map(factsOf);
    if (p.want.keys.length) {
      // Which member holds each key now; each candidate says its member and its place in it.
      const home = p.home && (p.home === document || p.home.isConnected !== false) ? p.home : document;
      const group = p.groupEl && p.groupEl.isConnected ? p.groupEl : book.groupBy(home, p.group);
      const held = book.holders(home, p.want.keys, p.kind, group, inside);
      const members = new Map();
      cands.forEach((c, i) => {
        const pl = book.placeOf(c);
        if (!members.has(pl.member)) members.set(pl.member, members.size);
        facts[i].member = members.get(pl.member);
        facts[i].at = pl.at;
        facts[i].holds = p.want.keys.filter((k) => held.get(k) === pl.member);
      });
    }
    const r = sameOf(p.want, facts, p.order);
    return 'at' in r ? cands[r.at] : null;
  }
  function pinGet(root, id) {
    const p = PINS.get(id);
    if (!p) return [];
    const el = resolvePin(p);
    if (!el) return [];
    p.el = el;
    return within(root, el) ? [el] : [];
  }
  function pinRetake(root, id) {
    const p = PINS.get(id);
    if (!p) return [];
    // Where it is now: by its identity anywhere, else, chained on where it was dropped, there.
    const el = resolvePin(p) || (root.nodeType === 1 && root !== document.documentElement ? resolvePin(p, root) : null);
    if (!el) return [];
    take(p, el);
    return [el];
  }
  function scopeOf(root, t) {
    if (!t.self) return all(root);
    if (root.nodeType !== 1) return [];
    // PlayBlocks' overlay, its shadow root included (Playwright's CSS crosses shadow roots).
    for (let e = root; e; e = e.parentNode || e.host) if (e.nodeType === 1 && e.hasAttribute('data-pb-overlay')) return [];
    return [root];
  }
  function queryAll(root, body) {
    const t = JSON.parse(body);
    if (t.pin) return pinGet(root, t.pin);
    if (t.pinRetake) return pinRetake(root, t.pinRetake);
    if (t.pinSet) { if (root.nodeType === 1) pinSet(root, t.pinSet, t.cfg); return root.nodeType === 1 ? [root] : []; }
    return run(t, scopeOf(root, t));
  }
  return {
    queryAll,
    query(root, body) { return queryAll(root, body)[0] || null; },
  };
})()`;
}

let registered: Promise<void> | undefined;

/** Register the pb= engine once per process (it applies to browser contexts created afterwards). */
export function registerEngine(): Promise<void> {
  registered ??= selectors.register('pb', engineSource(), { contentScript: true }).catch((e: Error) => {
    if (!/already registered/i.test(e.message)) throw e;
  });
  return registered;
}

// ---------- compiling ----------

/** Build a native locator for a description without ordinals or relations (sync). */
type DescribeFn = (root: Root, d: Description) => Locator;

/**
 * Compile a query to a locator under root. Native parts become locators; NOT and colour run
 * in the pb= engine. Descriptions use the same matching as pb() sentences.
 */
export function compileQuery(root: Root, q: string | Node, describeEl: DescribeFn): Locator {
  const tree = expand(typeof q === 'string' ? parseQuery(q) : q);
  const engine = (n: Node, r: Root) => r.locator(`pb=${JSON.stringify(toPageTree(n))}`);
  const descLoc = (d: Description, r: Root): Locator => {
    let base: Root = r;
    for (const c of d.context) {
      if (c.rel !== 'in')
        throw new PbError(
          'E_INPUT',
          `"${c.rel}" is not supported inside a query; use it in a step sentence`,
          {
            possibleCause:
              'this may be because relations are read in sentences, not in queries (>> is a query\'s "inside")',
          },
        );
      base = descLoc(c.target, base).first();
    }
    const loc = describeEl(base, { ...d, context: [] });
    if (d.ordinal === undefined) return loc;
    return d.ordinal === -1 ? loc.last() : loc.nth(d.ordinal - 1);
  };
  const go = (n: Node, r: Root): Locator => {
    if (n.op === 'not' || (n.op === 'operand' && needsEngine(n))) return engine(n, r);
    switch (n.op) {
      case 'operand': {
        const s = n.src.trim();
        if (s.startsWith('css=') || s.startsWith('css:')) return r.locator(`css=${s.slice(4)}`);
        if (s.startsWith('xpath=') || s.startsWith('xpath1=') || s.startsWith('/'))
          return r.locator(`xpath=${s.replace(/^xpath1?=/, '')}`);
        if (s.startsWith('text=')) {
          const o = pageOperand(s) as { v: string; exact: boolean };
          return r.getByText(o.v, { exact: o.exact });
        }
        const rm = ROLE_RE.exec(s);
        if (rm)
          return r.getByRole(rm[1] as Parameters<Page['getByRole']>[0], {
            ...(rm[3] !== undefined ? { name: rm[3], exact: !rm[2] } : {}),
          });
        return descLoc(parseDescription(s), r);
      }
      case 'and': {
        // Native parts first, then engine parts narrow them.
        const parts = [...n.args].sort((a, b) => Number(needsEngine(a)) - Number(needsEngine(b)));
        return parts.map((a) => go(a, r)).reduce((a, b) => a.and(b));
      }
      case 'or':
        return n.args.map((a) => go(a, r)).reduce((a, b) => a.or(b));
      case 'within':
        return go(n.inner, go(n.scope, r));
    }
  };
  return go(tree, root);
}

// ---------- picture operands on a live page ----------

/** True when a query (or a named selector it uses) has a picture operand. */
export function hasPicture(q: string): boolean {
  const walk = (n: Node, seen: string[] = []): boolean => {
    if (n.op === 'operand') {
      const m = /^@([\w.-]+)$/.exec(n.src);
      if (m && !seen.includes(m[1])) {
        const body = namedSelectors()[m[1]];
        return !!body && walk(parseQuery(body), [...seen, m[1]]);
      }
      // Picture operands and XPath 3 run on a snapshot taken of the page, not in the page.
      return operandKind(n.src).cost === 'pixels' || xpathEngine(n.src.trim())?.engine === 'xpath3';
    }
    if (n.op === 'not') return walk(n.arg, seen);
    if (n.op === 'within') return walk(n.scope, seen) || walk(n.inner, seen);
    return n.args.some((a) => walk(a, seen));
  };
  try {
    return walk(parseQuery(q));
  } catch {
    return false;
  }
}

/**
 * Run a query with picture operands on a live page: capture a snapshot and a screenshot, run
 * the query there, then turn each match back into an ordinary Playwright locator (a test id or
 * stable attribute, then role and name, then a structural path), with no code left in the page.
 */
export async function locatePicture(
  page: Page,
  q: string,
  mode: 'human' | 'full' = 'human',
): Promise<Locator> {
  const { pageCapture } = await import('./capture.ts');
  const { Snapshot, snapshotBackend, identityOf, pictureTransform } = await import('../snapshot/index.ts');
  const { select, decodePng } = await import('../select/index.ts');
  // The page's composite capture for this moment, shared with the other steps that read it.
  const { file: kept, driver } = await pageCapture(page);
  const file = { ...kept, ...(kept.frame ? { frame: { ...kept.frame } } : {}) };
  // One frame of reference for tree and picture: CSS-scale pixels, the scroll at the shot.
  const pic = await driver.picture({ fullPage: true });
  const treeScroll = file.frame?.scroll ?? pic.scroll;
  if (file.frame) Object.assign(file.frame, { imageAt: pic.at, imageScale: 1 });
  const snap = new Snapshot(file);
  const shot = decodePng(pic.png);
  const shotTransform = pictureTransform(treeScroll, { fullPage: true, imageScale: 1 });
  const r = select(snapshotBackend(snap, { mode, screenshot: shot, cwd: process.cwd(), shotTransform }), q);
  if (!r.nodes.length)
    throw new PbError('E_NOT_FOUND', `nothing matches ${q}`, {
      possibleCause: `nothing may come close enough to the query; the nearest: ${r.stages
        .flatMap((s) => s.scores ?? [])
        .slice(0, 3)
        .map((s) => `${s.node} scored ${s.score}`)
        .join('; ')}`,
    });
  const locs: Locator[] = [];
  for (const n of r.nodes) {
    let loc: Locator | undefined;
    for (const st of identityOf(snap, n.ref).strategies) {
      const cand =
        st.kind === 'attr'
          ? page.locator(st.css)
          : st.kind === 'role'
            ? page.getByRole(st.role as Parameters<Page['getByRole']>[0], { name: st.name, exact: true })
            : st.kind === 'structure'
              ? page.locator(`css=${st.path}`)
              : undefined;
      if (cand && (await cand.count()) === 1) {
        loc = cand;
        break;
      }
    }
    if (!loc)
      throw new PbError('E_NOT_FOUND', `the picture match ${n.ref} has no stable way to find it again`);
    locs.push(loc);
  }
  return locs.reduce((a, b) => a.or(b));
}
