// Queries on the canonical tree: CSS, XPath, role, text, refs, and element descriptions.
import {
  ACTION_ROLES,
  ACTIONABLE,
  categoryWord,
  type Description,
  getCategory,
  hasProjectCategory,
  type MatchMode,
  parseDescription,
  textMatches,
} from '../describe/index.ts';
import { PbError } from '../registry/index.ts';
import type { Box, Level, RevealAction, SNode } from './model.ts';
import type { Snapshot } from './snapshot.ts';
import { xpath } from './xpath.ts';
import { roleOf } from './roles.ts';
import { NAME_NOISE, NAME_PREFIXES, type WordsEnv, wordsFirst, wordsQueryFor } from './wordsfirst.ts';
import { snapshotBackend, XPATH3_RE, xpathEngine } from './select.ts';
import { select, tokenize as tokenizeQuery } from '../select/index.ts';

export type QueryMode = 'human' | 'full';

export interface QueryOptions {
  mode?: QueryMode;
  /** Only nodes at this level. */
  level?: Level;
}

export interface Match {
  ref: string;
  role: string;
  name: string;
  level: Level;
  reveal?: RevealAction[];
  box?: Box;
}

export function toMatch(n: SNode): Match {
  const m: Match = { ref: n.ref, role: n.role, name: n.name, level: n.level };
  if (n.reveal) m.reveal = n.reveal;
  if (n.box) m.box = n.box;
  return m;
}

const lc = (s: string) => s.toLowerCase();
const normText = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

function center(b: Box): [number, number] {
  return [b.x + b.w / 2, b.y + b.h / 2];
}

function distance(a: SNode, b: SNode): number {
  if (a.box && b.box) {
    const [ax, ay] = center(a.box);
    const [bx, by] = center(b.box);
    return Math.hypot(ax - bx, ay - by);
  }
  return Math.abs(a.order - b.order) * 40;
}

/** A node's name, label, text or value against the text, in the quotes' match mode (describe/match.ts). */
function nodeTextMatches(n: SNode, text: string, exact: boolean, mode: MatchMode = 'normal'): boolean {
  const fields = [n.name, n.label?.text ?? '', n.text, n.value ?? ''];
  return fields.some((f) => textMatches(f, text, mode, exact ? 'is' : 'contains'));
}

/** Whether a node shows a state (the opposites and element-type selectors included). */
export function stateOk(n: SNode, s: string, own?: string): boolean {
  // An element type's own way of showing the state (Category.states), on the canonical markup.
  if (own) {
    try {
      return n.el.matches(own);
    } catch {
      return false;
    }
  }
  switch (s) {
    case 'interactive': {
      // Something a person acts on (or inside one), and can act on now.
      let actionable = ACTION_ROLES.test(n.role);
      try {
        actionable ||= !!n.el.closest(ACTIONABLE);
      } catch {}
      return actionable && !n.states.includes('inert') && !n.states.includes('disabled');
    }
    case 'valid':
      return !n.states.includes('invalid');
    case 'unselected':
      return !n.states.includes('selected') && (n.tag === 'option' || n.el.hasAttribute('aria-selected'));
    case 'optional':
      return (
        !n.states.includes('required') &&
        /^(textbox|searchbox|combobox|spinbutton|listbox|checkbox|radio)$/.test(n.role)
      );
    case 'open':
      return n.states.includes('open') || n.states.includes('expanded');
    case 'closed':
      return n.states.includes('closed') || n.states.includes('collapsed');
    case 'filled':
      return !!n.value;
    case 'enabled':
      return !n.states.includes('disabled');
    case 'editable':
      return !n.states.includes('disabled') && !n.states.includes('readonly');
    case 'empty':
      return !n.value;
    case 'focused':
      return n.el.hasAttribute('data-pb-focused');
    // Item 19: shown or not, from the node's level.
    case 'visible':
    case 'displayed':
      return n.level === 'visible';
    case 'invisible':
      return n.level === 'hidden';
    default:
      return n.states.includes(s);
  }
}

/** Keep only the innermost of nested matches (text found in a cell and its row). */
function innermost(_snap: Snapshot, list: SNode[]): SNode[] {
  const set = new Set(list);
  return list.filter((n) => !list.some((o) => o !== n && n.el.contains(o.el) && set.has(o)));
}

/** Roles named by a heading or label near them, not by ink of their own (human-mode names). */
const CONTAINERS = new Set([
  'table',
  'grid',
  'treegrid',
  'list',
  'listbox',
  'region',
  'main',
  'navigation',
  'banner',
  'contentinfo',
  'complementary',
  'form',
  'search',
  'dialog',
  'alertdialog',
  'group',
  'tablist',
  'menu',
  'menubar',
  'tree',
  'toolbar',
  'article',
  'document',
  'radiogroup',
  'tabpanel',
  'figure',
  'section',
]);

/**
 * Human mode names only what a person sees: a control captured with
 * the words it shows (data-pb-shown) matches only those; a name the project wrote (an override) and
 * element types that allow hidden names keep the rest. Captures without the fact (desktop trees)
 * are unchanged.
 */
function shownOk(n: SNode, d: Description, hiddenNames: boolean): boolean {
  if (hiddenNames || d.text === undefined || CONTAINERS.has(n.role) || n.from?.name === 'override')
    return true;
  const shown = n.el.getAttribute('data-pb-shown');
  if (shown === null) return true;
  return shown
    .split(' | ')
    .concat(shown)
    .some((p) => textMatches(p, d.text!, d.mode ?? 'normal', d.exact ? 'is' : 'contains'));
}

export function matchDescription(
  snap: Snapshot,
  d: Description,
  pool: SNode[],
  ctxPool: SNode[] = pool,
  human = false,
): SNode[] {
  if (d.group !== undefined)
    throw new PbError('E_INPUT', 'a group is never found by itself: say what is in it', {
      possibleCause:
        'this may be because a group is only a context for what is in it (every Row in the 2nd group)',
    });
  if (d.parentLevel) {
    // The parent (or grandparent) Section: the nearest container taking in another label.
    const picked = matchDescription(snap, { ...d, parentLevel: undefined }, pool, ctxPool, human);
    const heads = (root: Element) =>
      Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"], legend')).filter((h) =>
        (h.textContent ?? '').trim(),
      ).length;
    return picked.flatMap((n) => {
      let have = heads(n.el);
      let found = 0;
      for (let a = n.el.parentElement; a && a.tagName !== 'HTML'; a = a.parentElement) {
        const now = heads(a);
        if (now > have) {
          found++;
          have = now;
          if (found === d.parentLevel) {
            for (let e: Element | null = a; e; e = e.parentElement) {
              const hit = snap.byEl.get(e);
              if (hit) return [hit];
            }
          }
        }
      }
      return [];
    });
  }
  if (d.item) {
    // The item of a match: its highest wrapper holding no other match.
    const all = matchDescription(snap, { ...d, item: undefined, ordinal: undefined }, pool, ctxPool, human);
    const picked = matchDescription(snap, { ...d, item: undefined }, pool, ctxPool, human);
    return picked.map((n) => {
      let top = n.el;
      for (
        let a = n.el.parentElement;
        a && a.tagName !== 'BODY' && a.tagName !== 'HTML';
        a = a.parentElement
      ) {
        if (all.some((x) => x !== n && a.contains(x.el))) break;
        top = a;
      }
      for (let e: Element | null = top; e; e = e.parentElement) {
        const hit = snap.byEl.get(e);
        if (hit) return hit;
      }
      return n;
    });
  }
  const cat = d.category ? getCategory(d.category) : undefined;
  if (d.category && !cat) throw new PbError('E_INPUT', `unknown category "${d.category}"`);
  const fromQuery = cat?.query
    ? new Set(select(snapshotBackend(snap, { mode: 'full' }), cat.query).nodes)
    : undefined;
  let list = pool.filter((n) => {
    if (fromQuery && !fromQuery.has(n)) return false;
    if (n.tag === 'html' || n.tag === 'body' || n.tag === 'head') return false;
    if (cat?.css && !n.el.matches(cat.css)) return false;
    if (cat?.roles.length && !cat.roles.includes(n.role)) return false;
    if (d.text !== undefined && !nodeTextMatches(n, d.text, d.exact, d.mode)) return false;
    if (human && !shownOk(n, d, !!cat?.hiddenNames)) return false;
    return d.states.every((s) => stateOk(n, s, cat?.states?.[s]));
  });
  if (!cat?.roles.length) list = innermost(snap, list);
  // Words first: the type's routes from the quoted words join the set, page order.
  if (cat) {
    const wq = wordsQueryFor(d, cat, {
      human,
      clean: { prefixes: NAME_PREFIXES, noise: NAME_NOISE },
      pictures: false,
    });
    if (wq) {
      const inPool = new Set(pool);
      const got = wordsFirst(wq, snapshotWordsEnv(snap, fromQuery))
        .found.map((e) => snap.byEl.get(e))
        .filter(
          (n): n is SNode => !!n && inPool.has(n) && d.states.every((s) => stateOk(n, s, cat.states?.[s])),
        );
      const all =
        (cat.look && d.text === undefined) || cat.columnOnly ? got : [...new Set([...list, ...got])];
      list = all.sort((a, b) => a.order - b.order);
    }
  }
  if (cat?.wordless) list = list.filter((n) => !n.text.trim());
  // A Section is found by its label too, unless the project defines it.
  if (
    d.text !== undefined &&
    categoryWord(d.category ?? '')?.own === 'section' &&
    !hasProjectCategory('section')
  )
    for (const n of sectionsByLabel(snap, d, pool)) if (!list.includes(n)) list.push(n);
  let sortByDistance: SNode[] | undefined;
  for (const c of d.context) {
    if (c.rel === 'in' && c.target.group !== undefined) {
      list = inGroup(list, c.target);
      continue;
    }
    if (c.rel === 'contains') {
      // The elements that hold a match; a position in the inner description counts inside each.
      list = list.filter((n) => {
        const inside = ctxPool.filter((o) => o !== n && n.el.contains(o.el));
        if (c.target.spelling?.textWord === 'with the text' && c.target.ordinal !== undefined) {
          const counted = matchDescription(
            snap,
            { ...c.target, text: undefined, spelling: undefined },
            inside,
          );
          return counted.some((o) => nodeTextMatches(o, c.target.text!, true, c.target.mode));
        }
        return matchDescription(snap, c.target, inside).length > 0;
      });
      continue;
    }
    const targets = matchDescription(snap, c.target, ctxPool);
    if (!targets.length) return [];
    switch (c.rel) {
      case 'in':
        list = list.filter(
          (n) =>
            targets.some((t) => t.el !== n.el && t.el.contains(n.el)) ||
            targets.some((t) => n.section && lc(n.section) === lc(t.name)),
        );
        break;
      case 'after':
        list = list.filter((n) => n.order > targets[0].order && !n.el.contains(targets[0].el));
        break;
      case 'before':
        list = list.filter((n) => n.order < targets[0].order && !n.el.contains(targets[0].el));
        break;
      case 'near': {
        const near = list
          .filter((n) => !targets.includes(n) && !n.el.contains(targets[0].el))
          .map((n) => ({ n, d: Math.min(...targets.map((t) => distance(n, t))) }))
          .filter((x) => x.d <= 300);
        sortByDistance = near.sort((a, b) => a.d - b.d).map((x) => x.n);
        // Without an ordinal, "near" means the nearest one.
        list = d.ordinal === undefined ? sortByDistance.slice(0, 1) : sortByDistance;
        break;
      }
      default: {
        list = list.filter((n) =>
          targets.some((t) => {
            if (!n.box || !t.box) return false;
            const [nx, ny] = center(n.box);
            const [tx, ty] = center(t.box);
            if (c.rel === 'above') return ny < t.box.y && Math.abs(nx - tx) < Math.max(n.box.w, t.box.w);
            if (c.rel === 'below')
              return ny > t.box.y + t.box.h && Math.abs(nx - tx) < Math.max(n.box.w, t.box.w);
            if (c.rel === 'left of') return nx < t.box.x && Math.abs(ny - ty) < Math.max(n.box.h, t.box.h);
            return nx > t.box.x + t.box.w && Math.abs(ny - ty) < Math.max(n.box.h, t.box.h);
          }),
        );
      }
    }
  }
  // Full mode ranks what a person sees first: visible, then
  // reachable, then hidden, page order within each group, for single picks and numbering alike.
  // Human mode never holds hidden nodes, so its order stays the page's.
  if (!sortByDistance && list.some((n) => n.level === 'hidden')) {
    const rank = { visible: 0, reachable: 1, hidden: 2 } as const;
    list = list
      .map((n, i) => ({ n, i }))
      .sort((a, b) => rank[a.n.level] - rank[b.n.level] || a.i - b.i)
      .map((x) => x.n);
  }
  if (d.ordinal !== undefined) {
    const i = d.ordinal === -1 ? list.length - 1 : d.ordinal - 1;
    return list[i] ? [list[i]] : [];
  }
  return list;
}

/** The matches in one group: those sharing their closest container (parent and grandparent: repeated). */
function inGroup(list: SNode[], g: Description): SNode[] {
  const holding = (from: Element, pool: Element[]): Element | null => {
    for (let a = from.parentElement; a; a = a.parentElement) {
      let n = 0;
      for (const x of pool) if (x !== a && a.contains(x) && ++n > 1) return a;
    }
    return null;
  };
  const els = list.map((n) => n.el);
  let conts = els.map((e) => holding(e, els));
  for (let l = 0; l < (g.group ?? 0); l++) {
    const uniq = [...new Set(conts.filter((x): x is Element => !!x))];
    const up = new Map(uniq.map((c) => [c, holding(c, uniq)]));
    conts = conts.map((c) => (c ? (up.get(c) ?? c) : c));
  }
  const order: (Element | number)[] = [];
  const idx = conts.map((c, k) => {
    const key = c ?? k;
    if (!order.includes(key)) order.push(key);
    return order.indexOf(key);
  });
  const want =
    g.ordinal === undefined
      ? order.length === 1
        ? 0
        : -2
      : g.ordinal === -1
        ? order.length - 1
        : g.ordinal - 1;
  if (want === -2)
    throw new PbError('E_AMBIGUOUS', `there are ${order.length} groups: say which`, {
      possibleCause: 'this may be because no position says which group (in the 1st group, in the last group)',
    });
  return list.filter((_, k) => idx[k] === want);
}

/** Sections found by their label: the biggest container the label still starts (see run.ts). */
function sectionsByLabel(snap: Snapshot, d: Description, pool: SNode[]): SNode[] {
  const words = (e: Element) => (snap.byEl.get(e)?.text || e.textContent || '').replace(/\s+/g, ' ').trim();
  const ACT = new Set([
    'button',
    'link',
    'textbox',
    'checkbox',
    'radio',
    'combobox',
    'tab',
    'menuitem',
    'switch',
    'searchbox',
  ]);
  const labels = innermost(
    snap,
    snap.nodes.filter(
      (n) => n.text && textMatches(n.text, d.text!, d.mode ?? 'normal', d.exact ? 'is' : 'contains'),
    ),
  );
  const out: SNode[] = [];
  for (const l of labels.slice(0, 20)) {
    const label = l.el;
    const want = words(label);
    const like = (e: Element) =>
      e !== label &&
      !label.contains(e) &&
      !e.contains(label) &&
      (e.tagName === label.tagName || (/^H[1-6]$/.test(label.tagName) && /^H[1-6]$/.test(e.tagName))) &&
      !!words(e);
    let best: Element | undefined;
    for (
      let a = label.parentElement;
      a && a.tagName !== 'BODY' && a.tagName !== 'HTML';
      a = a.parentElement
    ) {
      if (!words(a).startsWith(want)) break;
      const before = Array.from(a.querySelectorAll('*')).some((x) => {
        const n = snap.byEl.get(x);
        return !!n && ACT.has(n.role) && !label.contains(x) && n.order < l.order;
      });
      if (before) break;
      if (Array.from(a.querySelectorAll('*')).some(like)) break;
      if (words(a).length > want.length) best = a;
    }
    const hit = best && snap.byEl.get(best);
    if (hit && pool.includes(hit) && !out.includes(hit)) out.push(hit);
  }
  return out;
}

const ROLE_RE = /^role=([\w-]+)(?:\[name(\*?)=["']([^"']*)["']\])?$/;

/** Run any query. Kind is chosen by prefix: css=, xpath= (or /...), role=, text=, ref, else a description. */
export function query(snap: Snapshot, q: string, opts: QueryOptions = {}): Match[] {
  const mode = opts.mode ?? 'human';
  const allowed = new Set(snap.inView(mode));
  const keep = (nodes: SNode[]) =>
    nodes.filter((n) => allowed.has(n) && (!opts.level || n.level === opts.level)).map(toMatch);
  const s = q.trim();
  if (tokenizeQuery(s).some((t) => t.t === 'and' || t.t === 'or' || t.t === 'not' || t.t === 'within'))
    return keep(select(snapshotBackend(snap, { mode, level: opts.level }), s).nodes);
  const els = (list: Element[]) => list.map((e) => snap.byEl.get(e)).filter((n): n is SNode => !!n);
  if (snap.byRef.has(s)) return keep([snap.node(s)]);
  if (s.startsWith('ref=')) return keep([snap.node(s.slice(4))]);
  if (s.startsWith('css=') || s.startsWith('css:')) {
    try {
      return keep(els([...snap.doc.querySelectorAll(s.slice(4))]));
    } catch (e) {
      throw new PbError('E_INPUT', `bad CSS selector: ${(e as Error).message}`);
    }
  }
  if (
    /^xpath[13]=/.test(s) ||
    ((s.startsWith('xpath=') || s.startsWith('/')) && xpathEngine(s)?.engine === 'xpath3')
  )
    return keep(select(snapshotBackend(snap, { mode, level: opts.level }), s).nodes);
  if (s.startsWith('(') && XPATH3_RE.test(s))
    return keep(select(snapshotBackend(snap, { mode, level: opts.level }), `xpath3=${s}`).nodes);
  if (s.startsWith('xpath=')) return keep(els(xpath(snap.doc, s.slice(6))));
  if (s.startsWith('/') || s.startsWith('(')) return keep(els(xpath(snap.doc, s)));
  const rm = ROLE_RE.exec(s);
  if (rm) {
    const [, role, star, name] = rm;
    return keep(
      (snap.index.role.get(role) ?? []).filter((n) =>
        name === undefined
          ? true
          : star
            ? normText(n.name).includes(normText(name))
            : normText(n.name) === normText(name),
      ),
    );
  }
  if (s.startsWith('text=')) {
    const raw = s.slice(5);
    const exact = /^["'].*["']$/.test(raw);
    const text = exact ? raw.slice(1, -1) : raw;
    const hits = snap.nodes.filter(
      (n) =>
        n.text && (exact ? normText(n.text) === normText(text) : normText(n.text).includes(normText(text))),
    );
    return keep(innermost(snap, hits));
  }
  return keep(matchDescription(snap, parseDescription(s), [...allowed], undefined, mode === 'human'));
}

/** Exactly one match, or E_NOT_FOUND / E_AMBIGUOUS with candidates. */
export function queryOne(snap: Snapshot, q: string, opts: QueryOptions = {}): Match {
  const m = query(snap, q, opts);
  if (m.length === 1) return m[0];
  // Full mode: one match a person can see among hidden ones is the one meant.
  if (m.length > 1 && opts.mode === 'full') {
    const shown = m.filter((x) => x.level === 'visible');
    const reach = m.filter((x) => x.level === 'reachable');
    if (shown.length === 1) return shown[0];
    if (!shown.length && reach.length === 1) return reach[0];
  }
  if (!m.length) {
    const hidden = (opts.mode ?? 'human') === 'human' ? query(snap, q, { mode: 'full' }) : [];
    const close = hidden.length ? [] : closeNames(snap, q);
    throw new PbError('E_NOT_FOUND', `nothing matches ${q}${snap.reduced ? ` (${snap.reduced})` : ''}`, {
      possibleCause: hidden.length
        ? `this may be because ${hidden.length} match(es) exist but are not visible or reachable (full view only)${hiddenWhy(snap, hidden)}`
        : close.length
          ? caseOnly(q, close)
            ? `the step's words may differ only in letter case: the page says "${close[0]}" (double quotes keep case; single quotes, '${caseOnly(q, close)}', ignore it)`
            : `the name may be misspelt: the page has ${close.map((c) => `"${c}"`).join(' and ')}, close to it but not the same`
          : absentWhy(snap, q, opts),
      ...(close.length ? { candidates: close } : {}),
    });
  }
  throw new PbError('E_AMBIGUOUS', `${m.length} elements match ${q}`, {
    possibleCause:
      'this may be because nothing in the description tells them apart (an ordinal, the 2nd ..., or a context, in the "..." Table, would)',
    candidates: m.slice(0, 8).map((x) => `${x.ref} ${x.role} "${x.name}"`),
  });
}

/**
 * The cause when nothing matches, nothing is hidden and no name is close: what the page has
 * of that type, or that it has none, and an open dialog that may stand in front of it.
 */
function absentWhy(snap: Snapshot, q: string, opts: QueryOptions): string {
  const dialog = snap.nodes.find(
    (n) => (n.role === 'dialog' || n.role === 'alertdialog') && n.level === 'visible',
  );
  const front = dialog
    ? `; a dialog${dialog.name ? ` "${dialog.name}"` : ''} is open and may be in front of it`
    : '';
  const typeOnly = q
    .replace(/"[^"]*"/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let same: string[] = [];
  if (typeOnly && typeOnly !== q.trim()) {
    try {
      same = [
        ...new Set(
          query(snap, typeOnly, opts)
            .map((m) => m.name.trim())
            .filter(Boolean),
        ),
      ];
    } catch {
      same = [];
    }
  }
  if (same.length)
    return `no element of that type has that name: the page has ${same.length} (${same
      .slice(0, 5)
      .map((n) => `"${n}"`)
      .join(', ')}${same.length > 5 ? ', ...' : ''})${front}`;
  return `the element may not be there yet, or may be on another page or window: nothing of that type is on it now${front}`;
}

/** Why the first hidden matches are hidden ("display none", "transparent"), for the message. */
function hiddenWhy(snap: Snapshot, hidden: Match[]): string {
  const why = [...new Set(hidden.map((m) => snap.byRef.get(m.ref)?.why).filter(Boolean))].slice(0, 3);
  return why.length ? `: ${why.join('; ')}` : '';
}

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return d[b.length];
}

/** The quoted text when the closest name differs from it only in letter case. */
function caseOnly(q: string, close: string[]): string | undefined {
  const m = /"([^"]+)"/.exec(q);
  return m && close[0] && close[0].toLowerCase() === m[1].trim().toLowerCase() ? m[1] : undefined;
}

/**
 * Names in the snapshot close to the quoted text of a query that matched nothing ("Archived" ->
 * "Archive"), for the error's fix.
 */
export function closeNames(snap: Snapshot, q: string): string[] {
  const m = /"([^"]+)"/.exec(q);
  if (!m) return [];
  const want = m[1].toLowerCase();
  const names = [...new Set(snap.nodes.map((n) => (n.name || '').trim()).filter((n) => n && n.length <= 80))];
  return names
    .map((n) => ({ n, d: editDistance(want, n.toLowerCase()) }))
    .filter(
      ({ n, d }) =>
        // A name that differs only in letter case is offered too (first: its distance is 0).
        n.trim() !== m[1].trim() &&
        (d <= Math.max(2, Math.floor(want.length / 3)) || n.toLowerCase().includes(want)),
    )
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map(({ n }) => n);
}

/** The words-first locator's view of a snapshot: its boxes, levels and roles. */
export function snapshotWordsEnv(snap: Snapshot, typeSet?: Set<SNode>): WordsEnv {
  const box = (el: Element) => {
    const b = snap.byEl.get(el)?.box;
    return b
      ? { left: b.x, top: b.y, right: b.x + b.w, bottom: b.y + b.h, width: b.w, height: b.h }
      : undefined;
  };
  const shown = (el: Element) => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const n = snap.byEl.get(e);
      if (n) return n.level !== 'hidden';
    }
    return true;
  };
  // The words a control shows, where the capture recorded them (data-pb-shown).
  const inked = (t: Text) => {
    for (let e: Element | null = t.parentElement; e; e = e.parentElement) {
      const w = e.getAttribute('data-pb-shown');
      if (w !== null) return w.replace(/\s+/g, ' ').includes(t.data.replace(/\s+/g, ' ').trim());
    }
    return true;
  };
  return {
    roots: [snap.doc],
    box,
    shown,
    inked,
    roleOf: (el) => snap.byEl.get(el)?.role ?? roleOf(el),
    ...(typeSet
      ? {
          isType: (el: Element) => {
            const n = snap.byEl.get(el);
            return !!n && typeSet.has(n);
          },
        }
      : {}),
  };
}
