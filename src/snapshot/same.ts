// Identity: is this the same element as before? One check, used wherever an element must be the
// same one over time (`it` after a step, a loop over rows that change, a retry, the flip book's
// frames, a snapshot delta), in Node over a snapshot and in the page over live elements (its source
// is put into the page as it is, so it imports nothing). Dan, 2026-12-17 night review:
//
//   1. the same live element, still there (DevTools' backend node id, or the element itself in the
//      page); where its member (its row, list item or card) has a key, the key must agree, since a
//      virtual list reuses an element for another row;
//   2. a real id: its own, unique on the page, follows it anywhere; an id on its member or on
//      something inside the member, unique within the group, follows it inside the group, and
//      unique on the page, anywhere (a drag to another list);
//   3. its text keys, taken when it was picked: every spot inside its member (the same place in its
//      nesting, the third cell) whose text no other member shares. Keys that are gone or shared now
//      drop out; all keys left must point to the same member, and `it` is the element at its old
//      place in that member. Keys that disagree, or none left: the step fails.
//
// An element in no row, list item or card is its own member, and its group is the page's elements
// of its kind. Nothing is guessed: no similarity score finds an element (a score only names the
// closest one in a failure message). The query as written runs again only where the step named
// one thing and found exactly one (the caller's last link, never a pick by position).

/** The attributes that key a row, list item or card (its item's key). */
export const KEY_ATTRS = [
  'data-key',
  'data-row-key',
  'data-rowid',
  'row-id',
  'aria-rowindex',
  'data-rowindex',
  'data-id',
];
/** The attributes that name one element by default (a profile may trust others); a name is not unique. */
export const ID_ATTRS = ['data-testid', 'data-test', 'data-qa', 'id', 'automationid', 'name'];

/** A group member: a row, list item, card, option or tree item. */
export const MEMBER_SEL =
  'tr, li, article, [role="row"], [role="listitem"], [role="option"], [role="treeitem"], [role="article"]';

/** Text keys are taken in a group of at most this many members (ids in any group). */
export const KEY_GROUP_MAX = 3000;
/** How many spots of a member are read (the member, then its insides, breadth first). */
export const KEY_SPOTS_MAX = 60;

/** What says which element it is, read from a snapshot node or a live element. */
export interface SameFacts {
  /** The live element: DevTools' backend node id (a snapshot) or an index into the candidates (the page). */
  live?: string;
  /** Its own ids, by attribute (each meant to be unique): data-testid, id, automationid, a desktop path. */
  ids: Record<string, string>;
  /** Its member's own key (`data-id=7` on its row), which a live element must still agree with. */
  key?: string;
  /** The key of the nearest container holding it (`data-key=c1`). */
  anchor?: string;
  tag: string;
  role: string;
  name: string;
  text: string;
  /** Not drawn: a hidden copy is never the element that was on screen. */
  hidden?: boolean;
  /** Its place inside its member: '' for the member itself, else the way down (`td:2/span:0`). */
  at?: string;
  /** What is looked for: its member's keys, as `keyBook` takes them. */
  keys?: string[];
  /** A candidate: which member it sits in (the same number for every candidate in one member). */
  member?: number;
  /** A candidate: those of the wanted keys whose one holder now is its member. */
  holds?: string[];
}

/** Which candidate is the element, and by which link of the chain; or several; or none. */
export type SameAnswer =
  | { at: number; by: 'live' | 'id' | 'key' | 'anchor' | 'text' | 'query' }
  | { several: number[] }
  | { none: true };

export function sameOf(want: SameFacts, cands: SameFacts[]): SameAnswer {
  const only = (pred: (c: SameFacts) => boolean): number[] => {
    const out: number[] = [];
    for (let i = 0; i < cands.length; i++) if (pred(cands[i])) out.push(i);
    return out;
  };
  const shown = (c: SameFacts) => !(c.hidden && !want.hidden);
  // 1. The same live element, its member's key agreeing.
  if (want.live !== undefined) {
    const at = cands.findIndex((c) => c.live === want.live);
    if (at >= 0 && shown(cands[at]) && !(want.key && cands[at].key && cands[at].key !== want.key))
      return { at, by: 'live' };
  }
  // 2. Its own id, unique on the page.
  for (const [a, v] of Object.entries(want.ids)) {
    const hits = only((c) => c.ids[a] === v && shown(c));
    if (hits.length === 1) return { at: hits[0], by: 'id' };
  }
  // The member its keys of one kind point to (ids: `i:`, texts: `t:`): every key left points to one
  // member, or they disagree, or none is left.
  const keyed = (kind: string, by: 'key' | 'text'): SameAnswer | undefined => {
    const keys = (want.keys ?? []).filter((k) => k.slice(2, 4) === kind);
    const members = new Set<number>();
    for (const k of keys)
      for (const c of cands) if (c.member !== undefined && c.holds?.includes(k)) members.add(c.member);
    if (!members.size) return undefined;
    const inside = (m: number) =>
      only((c) => c.member === m && c.at === want.at && c.tag === want.tag && shown(c));
    if (members.size > 1) return { several: [...members].flatMap(inside) };
    const hits = inside([...members][0]);
    return hits.length === 1 ? { at: hits[0], by } : { none: true };
  };
  // 2. An id on its member or inside it.
  const byId = keyed('i:', 'key');
  if (byId) return byId;
  const same = (c: SameFacts) => c.tag === want.tag && c.role === want.role && shown(c);
  if (want.anchor) {
    // A container's plain id that changed only in its numbers (`sec_3` to `sec_7`, a platform's
    // counter on each render) is the same container; explicit keys (data-key and the rest) must match.
    const digitless = (k: string) => (k.startsWith('id=') ? k.replace(/\d+/g, '#') : k);
    const at = digitless(want.anchor);
    const hits = only(
      (c) =>
        same(c) && !!c.anchor && digitless(c.anchor) === at && c.name === want.name && c.text === want.text,
    );
    if (hits.length === 1) return { at: hits[0], by: 'anchor' };
  }
  // 3. Its text keys.
  return keyed('t:', 'text') ?? { none: true };
}

/** Where a found element's group is now: an id it or a container above it has, and the way down. */
export interface GroupKey {
  attr: string;
  value: string;
  at: string;
}

/** The keys of an element's member, taken when it is picked. */
export interface KeysTaken {
  /** Its place inside its member. */
  at: string;
  /** Its member's kind: the member's tag, and for an element in no member, `|` and its role. */
  kind: string;
  /**
   * Its keys: `p|` (unique on the page) or `g|` (unique within its group), then `i:attr=value` (an
   * id on the member or inside it) or `t:way=text` (the text at a spot).
   */
  keys: string[];
  /** Its group, where an id says which it is. */
  group?: GroupKey;
  /** Its group, live (the page keeps it for as long as it is there). */
  groupEl?: Element;
}

/**
 * The key book: takes an element's keys when it is picked, and finds which member holds each key
 * now. Plain DOM, used over a snapshot's document and put into the page as it is (it imports
 * nothing). `attrs` are the id attributes (a name is not one).
 */
export function keyBook(cfg: { member: string; attrs: string[]; groupMax: number; spotMax: number }) {
  const clip = (t: string | null) => (t || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const up = (e: Element) => e.tagName.toUpperCase();
  /**
   * What a spot reads as: its text, or for an element with none (a field, an icon button) the words
   * that name it: its aria-label, the text it is labelled by, its label, title, alt or placeholder.
   */
  const readsAs = (e: Element): string => {
    const t = clip(e.textContent);
    if (t) return t;
    const root = rootOf(e) as Document;
    const by = (e.getAttribute('aria-labelledby') || '')
      .split(/\s+/)
      .map((id) => (id && root.getElementById ? root.getElementById(id) : null))
      .filter((x) => !!x)
      .map((x) => clip(x!.textContent))
      .join(' ');
    const id = e.getAttribute('id');
    const label =
      (e.closest && e.closest('label')) ||
      (id ? root.querySelector(`label[for="${id.replace(/["\\]/g, '\\$&')}"]`) : null);
    return clip(
      e.getAttribute('aria-label') ||
        by ||
        (label ? label.textContent : '') ||
        e.getAttribute('title') ||
        e.getAttribute('alt') ||
        e.getAttribute('placeholder'),
    );
  };
  const isMember = (e: Element) => !!e.matches && e.matches(cfg.member);
  // A step down: the tag and its place among its siblings of that tag (the third cell, `td:2`).
  const alike = (p: Element, tag: string) => [...p.children].filter((c) => c.tagName.toLowerCase() === tag);
  const stepOf = (e: Element) => {
    const p = e.parentElement;
    const tag = e.tagName.toLowerCase();
    return `${tag}:${p ? alike(p, tag).indexOf(e) : 0}`;
  };
  const wayDown = (top: Element, el: Element) => {
    const parts: string[] = [];
    for (let e: Element | null = el; e && e !== top; e = e.parentElement) parts.unshift(stepOf(e));
    return parts.join('/');
  };
  const walk = (top: Element, way: string): Element | null => {
    let e: Element | null = top;
    if (!way) return e;
    for (const s of way.split('/')) {
      const i = s.lastIndexOf(':');
      const c: Element | undefined = alike(e!, s.slice(0, i))[Number(s.slice(i + 1))];
      if (!c) return null;
      e = c;
    }
    return e;
  };
  const rootOf = (e: Element): Document | DocumentFragment =>
    (e.getRootNode ? e.getRootNode() : e.ownerDocument) as Document | DocumentFragment;
  /** Its member (its row, list item or card; itself when in none) and its place inside it. */
  const placeOf = (el: Element) => {
    const m = el.closest ? el.closest(cfg.member) : null;
    return m ? { member: m, at: wayDown(m, el), lone: false } : { member: el, at: '', lone: true };
  };
  const kindOf = (m: Element, lone: boolean) => (lone ? `${up(m)}|${m.getAttribute('role') || ''}` : up(m));
  const fits = (e: Element, kind: string) => {
    const bar = kind.indexOf('|');
    if (bar < 0) return up(e) === kind && isMember(e);
    return up(e) === kind.slice(0, bar) && (e.getAttribute('role') || '') === kind.slice(bar + 1);
  };
  // What was read is kept while the page stays as it is (a loop takes every row's keys in one go):
  // in the page, until anything in it changes; over a snapshot, for the one call.
  let memo: Map<unknown, Map<string, unknown>> | null = null;
  const watched = new Set<Node>();
  const Watch = (globalThis as { MutationObserver?: typeof MutationObserver }).MutationObserver;
  const watcher = Watch
    ? new Watch(() => {
        memo = null;
      })
    : null;
  const remember = <T>(o: unknown, k: string, root: Node | null, make: () => T): T => {
    if (!memo) {
      memo = new Map();
      if (!watcher) Promise.resolve().then(() => (memo = null));
    }
    if (watcher && root && !watched.has(root)) {
      watched.add(root);
      watcher.observe(root, { subtree: true, childList: true, characterData: true, attributes: true });
    }
    let m = memo.get(o);
    if (!m) memo.set(o, (m = new Map()));
    if (!m.has(k)) m.set(k, make());
    return m.get(k) as T;
  };
  const ofKind = (root: Document | DocumentFragment, kind: string): Element[] =>
    remember(root, `kind ${kind}`, root, () => {
      const bar = kind.indexOf('|');
      const tag = (bar < 0 ? kind : kind.slice(0, bar)).toLowerCase();
      return [...root.querySelectorAll(tag)].filter((e) => fits(e, kind));
    });
  const inGroup = (g: Element, kind: string) =>
    remember(g, `kind ${kind}`, rootOf(g), () => [...g.children].filter((e) => fits(e, kind)));
  /** The member of a kind an element is, or sits in. */
  const memberOf = (e: Element | null, kind: string): Element | null => {
    for (; e; e = e.parentElement) if (fits(e, kind)) return e;
    return null;
  };
  const sel = (a: string, v: string) => `[${a}="${v.replace(/["\\]/g, '\\$&')}"]`;
  /** The members holding a key: for an id, the members it is on or in; for a text, the members with it at that spot. */
  const holding = (key: string, among: Element[] | null, root: Document | DocumentFragment, kind: string) => {
    if (key.startsWith('i:')) {
      const eq = key.indexOf('=');
      const attr = key.slice(2, eq);
      const byValue = remember(root, `attr ${attr}`, root, () => {
        const m = new Map<string, Element[]>();
        for (const e of root.querySelectorAll(`[${attr}]`)) {
          const v = e.getAttribute(attr) as string;
          const at = m.get(v);
          if (at) at.push(e);
          else m.set(v, [e]);
        }
        return m;
      });
      const out = new Set<Element>();
      for (const h of byValue.get(key.slice(eq + 1)) ?? []) {
        const m = memberOf(h, kind);
        if (m && (!among || among.includes(m))) out.add(m);
      }
      return [...out];
    }
    if (!among || among.length > cfg.groupMax) return null;
    const eq = key.indexOf('=');
    const way = key.slice(2, eq);
    const byText = remember(among, `way ${way}`, null, () => {
      const m = new Map<string, Element[]>();
      for (const x of among) {
        const e = walk(x, way);
        if (!e) continue;
        const t = readsAs(e);
        const at = m.get(t);
        if (at) at.push(x);
        else m.set(t, [x]);
      }
      return m;
    });
    return byText.get(key.slice(eq + 1)) ?? [];
  };
  /** The group's key: the nearest id, itself or above it, unique on the page, and the way down from it. */
  const groupKeyOf = (g: Element): GroupKey | undefined => {
    const root = rootOf(g);
    for (let e: Element | null = g; e; e = e.parentElement)
      for (const a of cfg.attrs) {
        const v = e.getAttribute(a);
        if (v && root.querySelectorAll(sel(a, v)).length === 1)
          return { attr: a, value: v, at: wayDown(e, g) };
      }
    return undefined;
  };
  return {
    placeOf,
    take(el: Element): KeysTaken {
      const { member, at, lone } = placeOf(el);
      const kind = kindOf(member, lone);
      const root = rootOf(member);
      const group = lone ? null : member.parentElement;
      const page = ofKind(root, kind);
      const mates = group ? inGroup(group, kind) : null;
      const spots: string[] = [];
      const queue: [Element, string][] = [[member, '']];
      for (let n = 0; queue.length && n < cfg.spotMax; n++) {
        const [e, way] = queue.shift()!;
        if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(up(e))) continue;
        const t = readsAs(e);
        if (t) spots.push(`t:${way}=${t}`);
        for (const a of cfg.attrs) {
          const v = e.getAttribute(a);
          // PlayBlocks' own marks (`pb-c-n6` on a desktop pane) are not the app's ids.
          if (v && !v.startsWith('pb-')) spots.push(`i:${a}=${v}`);
        }
        for (const c of e.children) queue.push([c, `${way ? `${way}/` : ''}${stepOf(c)}`]);
      }
      const keys: string[] = [];
      for (const s of [...new Set(spots)]) {
        // A key is held by its member alone (an id inside a member nested in it is that one's).
        const onPage = holding(s, page, root, kind);
        if (onPage && onPage.length === 1 && onPage[0] === member) keys.push(`p|${s}`);
        else if (mates) {
          const inside = holding(s, mates, root, kind);
          if (inside && inside.length === 1 && inside[0] === member) keys.push(`g|${s}`);
        }
      }
      const gk = group ? groupKeyOf(group) : undefined;
      return { at, kind, keys, ...(gk ? { group: gk } : {}), ...(group ? { groupEl: group } : {}) };
    },
    /** Its group now: by its id and the way down from it. */
    groupBy(root: Document | DocumentFragment, g: GroupKey | undefined): Element | null {
      if (!g) return null;
      const hits = root.querySelectorAll(sel(g.attr, g.value));
      return hits.length === 1 ? walk(hits[0], g.at) : null;
    },
    /** For each key, the one member holding it now (keys that are gone or shared hold nothing). */
    holders(
      root: Document | DocumentFragment,
      keys: string[],
      kind: string,
      group: Element | null,
    ): Map<string, Element> {
      const out = new Map<string, Element>();
      let page: Element[] | undefined;
      for (const k of keys) {
        const among =
          k[0] === 'g' ? (group ? inGroup(group, kind) : undefined) : (page ??= ofKind(root, kind));
        if (!among) continue;
        const hits = holding(k.slice(2), among, root, kind);
        if (hits && hits.length === 1) out.set(k, hits[0]);
      }
      return out;
    },
  };
}
