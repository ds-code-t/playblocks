// Finding an element again (composite rebuild C9; Dan, 2026-12-05, locked): an exact, unique,
// stable hit first (a unique id, test id or AutomationId, or the native desktop path); otherwise
// every node is scored on weighted features (role, tag, name, text, ids, native path, position,
// size, section, structure, whether it is on screen), as the Similo study does, and the best wins
// only by a clear margin over the next. The ordered strategies stay in the identity as features.
import { PbError } from '../registry/index.ts';
import { ATTR, type Box, type SNode } from './model.ts';
import type { Snapshot } from './snapshot.ts';

export type Strategy =
  | { kind: 'attr'; css: string }
  | { kind: 'role'; role: string; name: string; section?: string }
  | { kind: 'native'; path: string }
  | { kind: 'visual'; tag: string; text: string; box?: Box; hash?: string }
  | { kind: 'structure'; path: string };

export interface Fingerprint {
  tag: string;
  role: string;
  name: string;
  text: string;
  box?: Box;
  section?: string;
  ids: Record<string, string>;
  native?: string;
  structure: string;
  visible: boolean;
  /**
   * For an element that looks like others on the page (a "Delete" button in every row): the text of
   * the row, list item or card around it, less its own text. Says which of the lookalikes it is.
   */
  context?: string;
}

export interface Identity {
  ref: string;
  strategies: Strategy[];
  /** What the element looked like, for scoring (absent in identities saved before C9). */
  fingerprint?: Fingerprint;
  /** When no trusted attribute identifies it: what matching falls back to (for the log). */
  fallback?: string;
}

/** How a replay found the element: tracking (found), with the score and the margin over the next. */
export interface ReplayResult {
  ref: string;
  strategy: Strategy['kind'] | 'scored' | 'exact';
  state: 'tracking';
  score?: number;
  margin?: number;
}

const cssEsc = (s: string) => s.replace(/(["\\])/g, '\\$1');

function structuralPath(n: SNode): string {
  const parts: string[] = [];
  for (let el: Element | null = n.el; el && el.tagName.toLowerCase() !== 'html'; el = el.parentElement) {
    const tag = el.tagName.toLowerCase();
    const sibs = el.parentElement
      ? [...el.parentElement.children].filter((c) => c.tagName === el!.tagName)
      : [el];
    parts.unshift(sibs.length > 1 ? `${tag}:nth-of-type(${sibs.indexOf(el) + 1})` : tag);
  }
  return `html > ${parts.join(' > ')}`;
}

export function identityOf(snap: Snapshot, ref: string, opts: { trusted?: string[] } = {}): Identity {
  const n = snap.node(ref);
  const s: Strategy[] = [];
  const el = n.el;
  // The attributes this app's profile trusts (attribute reliability); the default ranking otherwise.
  const keys = opts.trusted ?? ['data-testid', 'data-test', 'data-qa', 'id', 'automationid', 'name'];
  for (const a of keys) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const css = a === 'id' ? `[id="${cssEsc(v)}"]` : `${a === 'name' ? n.tag : ''}[${a}="${cssEsc(v)}"]`;
    if (snap.doc.querySelectorAll(css).length === 1) {
      s.push({ kind: 'attr', css });
      break;
    }
  }
  if (n.name && n.role !== 'generic')
    s.push({ kind: 'role', role: n.role, name: n.name, section: n.section });
  const path = el.getAttribute(ATTR.path);
  if (path) s.push({ kind: 'native', path });
  s.push({
    kind: 'visual',
    tag: n.tag,
    text: n.text.slice(0, 80),
    box: n.box,
    hash: el.getAttribute(ATTR.hash) ?? undefined,
  });
  const structure = structuralPath(n);
  s.push({ kind: 'structure', path: structure });
  const ids: Record<string, string> = {};
  for (const a of ID_ATTRS) {
    const v = el.getAttribute(a);
    if (v) ids[a] = v;
  }
  // A signature never rests on one attribute alone; when no trusted key is there, say what it rests on.
  const fallback =
    s[0]?.kind === 'attr' ? undefined : 'no trusted attribute: found again by text, labels and position';
  return {
    ref,
    strategies: s,
    ...(fallback ? { fallback } : {}),
    fingerprint: {
      tag: n.tag,
      role: n.role,
      name: n.name,
      text: n.text.slice(0, 80),
      box: n.box,
      section: n.section,
      ids,
      native: path ?? undefined,
      structure,
      visible: n.level === 'visible',
      context: hasLookalikes(snap, n) ? contextOf(snap, n) : undefined,
    },
  };
}

/** Containers that tell repeated lookalikes apart (rows, list items, cards). */
const CONTEXT_ROLES = new Set(['row', 'listitem', 'article', 'treeitem', 'option']);

/** The text of the row, list item or card around a node, less the node's own text. */
function contextOf(snap: Snapshot, n: SNode): string | undefined {
  const box = snap.ancestors(n).find((a) => CONTEXT_ROLES.has(a.role));
  if (!box) return undefined;
  const own = n.text || n.name;
  const t = own ? box.text.replace(own, ' ') : box.text;
  return t.replace(/\s+/g, ' ').trim().slice(0, 120) || undefined;
}

/** Whether other nodes on the page share this one's role and name (or text). */
function hasLookalikes(snap: Snapshot, n: SNode): boolean {
  const key = n.name || n.text;
  return snap.nodes.some((m) => m !== n && m.role === n.role && (m.name || m.text) === key);
}

const ID_ATTRS = ['data-testid', 'data-test', 'data-qa', 'id', 'automationid', 'name'];

/** Word overlap of two texts, 0 to 1: the share of the shorter one's words found in the other. */
function similar(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const wa = new Set(a.toLowerCase().split(/\W+/).filter(Boolean));
  const wb = new Set(b.toLowerCase().split(/\W+/).filter(Boolean));
  if (!wa.size || !wb.size) return 0;
  let both = 0;
  for (const w of wa) if (wb.has(w)) both++;
  return both / Math.min(wa.size, wb.size);
}

/** A node's score as the element a fingerprint describes (higher is likelier). */
export function scoreNode(snap: Snapshot, f: Fingerprint, n: SNode): number {
  let s = 0;
  if (n.role === f.role) s += 1.5;
  if (n.tag === f.tag) s += 0.5;
  if (f.name) s += n.name === f.name ? 2 : 1.5 * similar(f.name, n.name);
  if (f.text) s += similar(f.text, n.text.slice(0, 80));
  for (const [a, v] of Object.entries(f.ids)) {
    const w = n.el.getAttribute(a);
    if (w === v) s += a === 'name' ? 1 : 2;
    else if (w) s -= 1;
  }
  if (f.native && n.el.getAttribute(ATTR.path) === f.native) s += 1.5;
  if (f.box && n.box) {
    const d = Math.hypot(n.box.x - f.box.x, n.box.y - f.box.y);
    s += 1.5 * Math.max(0, 1 - d / 200) + (d <= 4 ? 1 : 0);
    const area = (b: Box) => Math.max(1, b.w * b.h);
    s += (0.5 * Math.min(area(n.box), area(f.box))) / Math.max(area(n.box), area(f.box));
  }
  if (f.section && n.section === f.section) s += 0.5;
  if (structuralPath(n) === f.structure) s += 0.5;
  if (f.visible && n.level === 'hidden') s -= 2;
  if (f.context) s += 2 * similar(f.context, contextOf(snap, n) ?? '');
  return s;
}

/**
 * Whether a node shares something that identifies the element, beyond looking like it: a similar
 * name or text, an equal id or native path, or the same role at the same place and tree position. Without one, a lookalike nearby is not the element (a "Buy" button that
 * is gone is not the "Drop" button beside it).
 */
export function identifies(f: Fingerprint, n: SNode, snap?: Snapshot): boolean {
  // A hidden copy is not the element that was on screen (gedit keeps a hidden duplicate toolbar).
  if (f.visible && n.level === 'hidden') return false;
  // One of several lookalikes is told apart by its row or card: another row's "Delete" is not it.
  if (f.context && snap && similar(f.context, contextOf(snap, n) ?? '') < 0.5) return false;
  if (f.name && similar(f.name, n.name) > 0.5) return true;
  if (f.text && similar(f.text, n.text.slice(0, 80)) > 0.5) return true;
  for (const [a, v] of Object.entries(f.ids)) if (a !== 'name' && n.el.getAttribute(a) === v) return true;
  if (f.native && n.el.getAttribute(ATTR.path) === f.native) return true;
  // The same role, at the same place, in the same spot of the tree: renamed, not replaced. (A
  // different element that moved into the place, like "Redraw" after "Buy" was removed, sits
  // elsewhere in the tree.)
  if (f.box && n.box && n.role === f.role && structuralPath(n) === f.structure)
    return Math.hypot(n.box.x - f.box.x, n.box.y - f.box.y) <= 4;
  return false;
}

/** Lowest score that counts as found, and the margin the best needs over the next. */
export const SCORE_MIN = 3;
export const SCORE_MARGIN = 0.75;

function find(snap: Snapshot, st: Strategy): SNode[] {
  switch (st.kind) {
    case 'attr':
      return [...snap.doc.querySelectorAll(st.css)].map((e) => snap.byEl.get(e)!).filter(Boolean);
    case 'role':
      return (snap.index.role.get(st.role) ?? []).filter(
        (n) => n.name === st.name && (st.section === undefined || n.section === st.section),
      );
    case 'native':
      return snap.nodes.filter((n) => n.el.getAttribute(ATTR.path) === st.path);
    case 'visual': {
      if (st.hash) {
        const byHash = snap.nodes.filter((n) => n.el.getAttribute(ATTR.hash) === st.hash);
        if (byHash.length) return byHash;
      }
      if (!st.text) return [];
      const same = snap.nodes.filter((n) => n.tag === st.tag && n.text.slice(0, 80) === st.text);
      if (!st.box || same.length <= 1) return same;
      const b = st.box;
      const near = same
        .filter((n) => n.box)
        .map((n) => ({ n, d: Math.hypot(n.box!.x - b.x, n.box!.y - b.y) }))
        .filter((x) => x.d < 40)
        .sort((x, y) => x.d - y.d);
      // The closest one wins when it is clearly closer than the next.
      return near.length && (near.length === 1 || near[0].d < near[1].d) ? [near[0].n] : [];
    }
    case 'structure':
      try {
        return [...snap.doc.querySelectorAll(st.path)].map((e) => snap.byEl.get(e)!).filter(Boolean);
      } catch {
        return [];
      }
  }
}

/** Find an element of an older snapshot in a newer one. Reports how it was found. */
export function replay(snap: Snapshot, id: Identity): ReplayResult {
  // Exact, unique, stable hits first.
  for (const st of id.strategies) {
    if (st.kind !== 'attr' && st.kind !== 'native') continue;
    const hits = find(snap, st);
    if (hits.length === 1) return { ref: hits[0].ref, strategy: st.kind, state: 'tracking' };
  }
  const f = id.fingerprint;
  if (!f) {
    // An identity saved before scoring: the ordered strategies, first unique hit.
    for (const st of id.strategies) {
      const hits = find(snap, st);
      if (hits.length === 1) return { ref: hits[0].ref, strategy: st.kind, state: 'tracking' };
    }
  } else {
    // A single exact match wins outright (Dan, 2026-12-06 12:24, locked): the same role, tag, name,
    // text, ids, place in the tree and row, and only one such node.
    const exact = snap.nodes.filter(
      (n) =>
        n.role === f.role &&
        n.tag === f.tag &&
        n.name === f.name &&
        n.text.slice(0, 80) === f.text &&
        Object.entries(f.ids).every(([a, v]) => n.el.getAttribute(a) === v) &&
        structuralPath(n) === f.structure &&
        (!f.context || contextOf(snap, n) === f.context) &&
        !(f.visible && n.level === 'hidden'),
    );
    if (exact.length === 1) return { ref: exact[0].ref, strategy: 'exact', state: 'tracking' };
    const ranked = snap.nodes
      .filter((n) => n.tag !== 'html' && n.tag !== 'body' && n.tag !== 'head' && identifies(f, n, snap))
      .map((n) => ({ n, s: scoreNode(snap, f, n) }))
      .sort((a, b) => b.s - a.s);
    const [best, next] = ranked;
    const margin = best ? best.s - (next?.s ?? 0) : 0;
    if (best && best.s >= SCORE_MIN && margin >= SCORE_MARGIN)
      return {
        ref: best.n.ref,
        strategy: 'scored',
        state: 'tracking',
        score: Math.round(best.s * 100) / 100,
        margin: Math.round(margin * 100) / 100,
      };
    if (best && best.s >= SCORE_MIN)
      throw new PbError('E_STALE_REF', `element ${id.ref} could be either of two elements now`, {
        fix: `take a new snapshot and describe the element again (${best.n.ref} and ${next.n.ref} score alike)`,
      });
  }
  throw new PbError('E_STALE_REF', `element ${id.ref} is no longer on the page`, {
    fix: 'take a new snapshot and describe the element again',
  });
}
