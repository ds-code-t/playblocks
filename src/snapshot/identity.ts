// Finding an element of an older snapshot in a newer one, by the one identity check (`same.ts`): the
// same live element, then a real id (its own, its member's or one inside its member), then its text
// keys; keys that disagree are refused, none left is gone. A weighted score (role, tag, name, text, ids, place, size,
// as the Similo study does) only names the closest element in a failure message.
import { PbError } from '../registry/index.ts';
import { ATTR, type Box, type SNode } from './model.ts';
import {
  type GroupKey,
  ID_ATTRS,
  KEY_ATTRS,
  KEY_GROUP_MAX,
  KEY_SPOTS_MAX,
  keyBook,
  MEMBER_SEL,
  type SameFacts,
  sameOf,
} from './same.ts';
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
   * the row, list item or card around it, less its own text (for failure messages).
   */
  context?: string;
  /** A stable key of its member (row id, data-key, the grid's row index). */
  key?: string;
  /** Its place inside its member (its row, list item or card): '' for the member itself. */
  at: string;
  /** Its member's kind, as the key book says it. */
  kind: string;
  /** Its member's keys: ids and texts no other member shares (`same.ts`). */
  keys: string[];
  /** Its group, where an id says which it is. */
  group?: GroupKey;
  /**
   * The trusted key of its nearest meaningful container: `attr=value` of the first
   * ancestor with a trusted key, plain wrappers skipped; absent when a group without one comes first.
   */
  anchor?: string;
  /** The live element it was: DevTools' backend node id, when the capture knows it. */
  live?: string;
}

export interface Identity {
  ref: string;
  strategies: Strategy[];
  /** What says which element it is. */
  fingerprint: Fingerprint;
  /** When no trusted attribute identifies it: what matching falls back to (for the log). */
  fallback?: string;
}

/** How a replay found the element: which link of the identity chain found it. */
export interface ReplayResult {
  ref: string;
  by: 'live' | 'id' | 'key' | 'anchor' | 'text' | 'query';
  state: 'tracking';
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

export function identityOf(
  snap: Snapshot,
  ref: string,
  opts: { trusted?: string[]; live?: string } = {},
): Identity {
  const n = snap.node(ref);
  const s: Strategy[] = [];
  const el = n.el;
  // The attributes this app's profile trusts (attribute reliability); the default ranking otherwise.
  const keys = opts.trusted ?? ID_ATTRS;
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
  // Its own ids: the attributes this app's profile trusts as unique (a name is not one).
  const ids: Record<string, string> = {};
  for (const a of keys) {
    const v = a === 'name' ? null : el.getAttribute(a);
    if (v) ids[a] = v;
  }
  // A signature never rests on one attribute alone; when no trusted key is there, say what it rests on.
  const fallback =
    s[0]?.kind === 'attr' ? undefined : "no trusted attribute: found again by its member's ids and text keys";
  const { groupEl: _live, ...taken } = bookOf(keys).take(el);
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
      ...(hasLookalikes(snap, n) ? { context: contextOf(snap, n) } : {}),
      ...memberKey(el),
      ...taken,
      ...anchorFact(snap, n, keys),
      ...(opts.live !== undefined ? { live: opts.live } : {}),
    },
  };
}

/**
 * Identity through the nearest meaningful ancestor's trusted key (replaces B5-1):
 * walking up, plain wrappers with no trusted key are skipped; the walk stops at the first container
 * with a trusted key (a row key, `data-key`, or an attribute the profile trusts as unique and
 * static, `id` among them unless distrusted) or at one that forms a group (a row, list item, card,
 * tree item, group) without one. Nothing above that container changes who the element is.
 */
export function anchorOf(snap: Snapshot, n: SNode, trusted: string[] = ID_ATTRS): string | undefined {
  // In a row, list item or card, the ids around it are its member's keys (scoped to its group).
  if (n.el.closest(MEMBER_SEL)) return undefined;
  const attrs = [...KEY_ATTRS, ...trusted.filter((a) => a !== 'name' && !KEY_ATTRS.includes(a))];
  for (const a of snap.ancestors(n)) {
    if (a.tag === 'body' || a.tag === 'html') return undefined;
    for (const k of attrs) {
      const v = a.el.getAttribute(k);
      if (v) return `${k}=${v}`;
    }
    if (CONTEXT_ROLES.has(a.role) || a.role === 'group' || a.role === 'region') return undefined;
  }
  return undefined;
}

function anchorFact(snap: Snapshot, n: SNode, trusted: string[]): Pick<Fingerprint, 'anchor'> {
  const a = anchorOf(snap, n, trusted);
  return a ? { anchor: a } : {};
}

/**
 * After a step moved the element itself (a drag), its identity records its new place: the new
 * ancestor and its member's keys where it is now, so finding it again there is the same element.
 */
export function reanchor(snap: Snapshot, id: Identity, ref: string, trusted?: string[]): Identity {
  if (!id.fingerprint) return id;
  const n = snap.node(ref);
  const a = anchorOf(snap, n, trusted ?? ID_ATTRS);
  const { anchor: _old, group: _group, ...rest } = id.fingerprint;
  const { groupEl: _live, ...taken } = bookOf(trusted).take(n.el);
  return { ...id, ref, fingerprint: { ...rest, ...taken, ...(a ? { anchor: a } : {}) } };
}

/** The key book over a snapshot's document, with the id attributes this app trusts. */
function bookOf(trusted: string[] = ID_ATTRS) {
  return keyBook({
    member: MEMBER_SEL,
    attrs: [...KEY_ATTRS, ...trusted.filter((a) => a !== 'name' && !KEY_ATTRS.includes(a))],
    groupMax: KEY_GROUP_MAX,
    spotMax: KEY_SPOTS_MAX,
  });
}

/** Its member's own key: the member's row key, or its id when the member is not the element. */
function memberKey(el: Element): Pick<Fingerprint, 'key'> {
  const m = el.closest(MEMBER_SEL);
  if (!m) return {};
  for (const a of KEY_ATTRS) {
    const v = m.getAttribute(a);
    if (v) return { key: `${a}=${v}` };
  }
  return m !== el && m.id ? { key: `id=${m.id}` } : {};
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

/** How close a node comes to the element a fingerprint describes (higher is closer): for failure messages only. */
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
  if (f.key) {
    const k = memberKey(n.el).key;
    if (k === f.key) s += 4;
    else if (k) s -= 2;
  }
  return s;
}

/** A node's identity facts, as the one check (`sameOf`) reads them. */
function factsOf(snap: Snapshot, n: SNode, liveOf?: (ref: string) => string | undefined): SameFacts {
  const ids: Record<string, string> = {};
  for (const a of ID_ATTRS) {
    const v = a === 'name' ? null : n.el.getAttribute(a);
    if (v) ids[a] = v;
  }
  const path = n.el.getAttribute(ATTR.path);
  if (path) ids.native = path;
  const live = liveOf?.(n.ref);
  const anchor = anchorOf(snap, n);
  return {
    ...(live !== undefined ? { live } : {}),
    ids,
    ...memberKey(n.el),
    ...(anchor ? { anchor } : {}),
    tag: n.tag,
    role: n.role,
    name: n.name,
    text: n.text.slice(0, 80),
    ...(n.level === 'hidden' ? { hidden: true } : {}),
  };
}

/** What an identity says, as the one check reads it. */
function wantOf(id: Identity): SameFacts {
  const f = id.fingerprint;
  return {
    ...(f.live !== undefined ? { live: f.live } : {}),
    ids: { ...f.ids, ...(f.native ? { native: f.native } : {}) },
    ...(f.key ? { key: f.key } : {}),
    ...(f.anchor ? { anchor: f.anchor } : {}),
    tag: f.tag,
    role: f.role,
    name: f.name,
    text: f.text,
    at: f.at,
    keys: f.keys,
    ...(f.visible ? {} : { hidden: true }),
  };
}

/** How a node is named in a message: its ref, role and name, and the item it is in. */
function said(snap: Snapshot, n: SNode): string {
  const where = contextOf(snap, n);
  return `${n.ref} (${n.role}${n.name ? ` "${n.name}"` : ''}${where ? ` in "${where.slice(0, 40)}"` : ''})`;
}

/**
 * Find an element of an older snapshot in a newer one, by the one identity check. `liveOf` gives a
 * node's live element (DevTools' backend node id) where the capture knows it; `query` is what the
 * step's query as written finds in the newer snapshot, the chain's last link: the caller gives it
 * only where the step named one thing and found exactly one (never a pick by position).
 */
export function replay(
  snap: Snapshot,
  id: Identity,
  opts: { liveOf?: (ref: string) => string | undefined; query?: SNode[] } = {},
): ReplayResult {
  const f = id.fingerprint;
  const want = wantOf(id);
  const idValues = new Set(Object.values(want.ids));
  // The candidates: the element's own kind, and any node holding one of its ids or its live element.
  const nodes = snap.nodes.filter(
    (n) =>
      (n.tag === f.tag && n.role === f.role) ||
      (want.live !== undefined && opts.liveOf?.(n.ref) === want.live) ||
      [...n.el.getAttributeNames()].some((a) => idValues.has(n.el.getAttribute(a) ?? '')),
  );
  const facts = nodes.map((n) => factsOf(snap, n, opts.liveOf));
  if (f.keys.length) {
    // Which member holds each key now; each candidate says its member and its place in it.
    const book = bookOf();
    const held = book.holders(snap.doc, f.keys, f.kind, book.groupBy(snap.doc, f.group));
    const members = new Map<Element, number>();
    nodes.forEach((n, i) => {
      const { member, at } = book.placeOf(n.el);
      if (!members.has(member)) members.set(member, members.size);
      facts[i] = {
        ...facts[i],
        member: members.get(member),
        at,
        holds: f.keys.filter((k) => held.get(k) === member),
      };
    });
  }
  let answer = sameOf(want, facts);
  // The last link is the step's query as written, when the step gives it.
  if (opts.query && !('at' in answer)) {
    const q = opts.query.map((m) => {
      const at = nodes.indexOf(m);
      return at >= 0 ? at : nodes.push(m) - 1;
    });
    answer = q.length === 1 ? { at: q[0], by: 'query' } : q.length ? { several: q } : { none: true };
  }
  if ('at' in answer) return { ref: nodes[answer.at].ref, by: answer.by, state: 'tracking' };
  if ('several' in answer)
    throw new PbError(
      'E_STALE_REF',
      `element ${id.ref} could be any of ${answer.several.length} elements now`,
      {
        possibleCause: `this may be because nothing tells them apart (no id, no row key): ${answer.several
          .slice(0, 3)
          .map((i) => said(snap, nodes[i]))
          .join(', ')}; a step that names one of them again (by its text, its row or its place) finds it`,
      },
    );
  const closest = snap.nodes
    .filter((n) => n.role === f.role && n.tag === f.tag)
    .map((n) => ({ n, s: scoreNode(snap, f, n) }))
    .sort((a, b) => b.s - a.s)[0];
  throw new PbError('E_STALE_REF', `element ${id.ref} is not on the page now`, {
    possibleCause: `the page may have changed since the snapshot, and nothing on it now is that element${
      closest ? ` (the closest now is ${said(snap, closest.n)})` : ''
    }`,
  });
}
