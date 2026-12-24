// Finding an element of an older snapshot in a newer one, by the one identity check (`same.ts`): the
// same live element, then the trusted list in its order (attributes, then what it shows); keys that
// disagree are refused, none left is gone. A weighted score (role, tag, name, text, ids, place, size,
// as the Similo study does) only names the closest element in a failure message.
import { cssIs } from './framecss.ts';
import { getCategory } from '../element-types/index.ts';
import { keptShort, PbError, toldShort } from '../registry/index.ts';
import { ATTR, type Box, type SNode } from './model.ts';
import {
  type Amid,
  type Beside,
  type BookConfig,
  type Called,
  CONTAINER_SEL,
  type GroupKey,
  ID_ATTRS,
  IDENTITY_KEYS,
  KEY_ATTRS,
  KEY_GROUP_MAX,
  KEY_SPOTS_MAX,
  KIND_ATTRS,
  keyBook,
  keyEntry,
  type LedBy,
  MEMBER_SEL,
  type SameFacts,
  type StandsIn,
  sameOf,
  type Told,
  type WasTold,
} from './same.ts';
import type { Snapshot } from './snapshot.ts';

type Strategy =
  | { kind: 'attr'; css: string }
  | { kind: 'role'; role: string; name: string; section?: string }
  | { kind: 'native'; path: string }
  | { kind: 'visual'; tag: string; text: string; box?: Box; hash?: string }
  | { kind: 'structure'; path: string };

interface Fingerprint {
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
  /** Its place inside its member (its row, list item or card): '' for the member itself; and what stands beside it. */
  at: string;
  beside?: Beside[];
  /** Its member's kind, as the key book says it. */
  kind: string;
  /** Its member's keys: ids and texts no other member shares (`same.ts`). */
  keys: string[];
  /** Those that say which it is whatever it is called now, and what it was called. */
  own: string[];
  called?: Called;
  /** What it said and what stood round it, for the page may write another thing into it, and its member's live element. */
  told?: Told;
  amid?: Amid;
  member?: string;
  /** The boxes it stood in that say which it is, and what a line said to find it. */
  stands: StandsIn[];
  led?: LedBy;
  boxed?: number;
  /** Its group, where its box's keys say which it is. */
  group?: GroupKey;
  /** Where others stood there just like it and no key tells them apart: what each of them says. */
  alike?: Alike;
  /** The trusted list it was picked under, in its order. */
  order: string[];
  /** The live element it was: DevTools' backend node id, when the capture knows it. */
  live?: string;
  /** The document it was in, when the capture says: another one may start the numbers of its elements again. */
  document?: string;
}

/** Elements that nothing tells apart: what the member of each says in all, and the live elements they were. */
interface Alike {
  whole: string;
  live: readonly (string | undefined)[];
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
interface ReplayResult {
  ref: string;
  by: 'live' | 'key' | 'text' | 'query';
  /** The entry of the trusted list that decided. */
  via?: string;
  /** A lower entry pointing elsewhere: for the run log. */
  note?: string;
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

/**
 * What a line said to find an element, on its page: of the element, and of each box it was looked for in, the
 * words it was named by (none where the line said only a type, a place or a state; not there where nobody can
 * tell what in it the line meant).
 */
export type SaidOf = { el: Element; words?: string[] }[];

/**
 * An element's identity. `led` is what a line said to find it, or the identity it was found again by, whose line
 * is still its own.
 */
export function identityOf(
  snap: Snapshot,
  ref: string,
  opts: {
    trusted?: string[];
    live?: string;
    rows?: number;
    spots?: number;
    led?: SaidOf | Identity;
    /** The live element behind a ref, for the boxes it stands in. */
    liveOf?: (ref: string) => string | undefined;
    /** It is called by all that tells it from its like, not by the first words that do. */
    all?: boolean;
  } = {},
): Identity {
  const n = snap.node(ref);
  const s: Strategy[] = [];
  const el = n.el;
  // The trusted list in force (the profile's order); its attributes rank the find strategies.
  const order = opts.trusted ?? IDENTITY_KEYS;
  const keys = order.filter((a) => a !== 'text' && ID_ATTRS.includes(a));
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
    text: keptShort(n.text, 80),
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
    s[0]?.kind === 'attr'
      ? undefined
      : "no trusted attribute: found again by its member's attributes and text";
  const book = bookOf(snap, order, opts);
  const led = Array.isArray(opts.led)
    ? ledBy(book, el, opts.led)
    : ledStill(snap, book, el, opts.led, opts.liveOf);
  const was = Array.isArray(opts.led) ? undefined : opts.led?.fingerprint;
  const taken = takenIn(snap, book, el, led, opts.liveOf, was, opts.all);
  const alike = alikeIn(snap, book, n, { ...taken, ...memberKey(el, order), tag: n.tag, order }, opts.liveOf);
  return {
    ref,
    strategies: s,
    ...(fallback ? { fallback } : {}),
    fingerprint: {
      tag: n.tag,
      role: n.role,
      name: n.name,
      text: keptShort(n.text, 80),
      box: n.box,
      section: n.section,
      ids,
      native: path ?? undefined,
      structure,
      visible: n.level === 'visible',
      ...(hasLookalikes(snap, n) ? { context: contextOf(snap, n) } : {}),
      ...memberKey(el, order),
      ...taken,
      ...(alike ? { alike } : {}),
      order,
      ...liveIn(snap, opts.live),
    },
  };
}

type Book = ReturnType<typeof keyBook>;

/** What a line said, as the key book reads it: each box by how far up it is. */
const ledBy = (book: Book, el: Element, said: SaidOf): LedBy =>
  said.flatMap(({ el: box, words }) => {
    let n = 0;
    let e: Element | null = el;
    for (; e && e !== box; e = e.parentElement) n++;
    return e ? [{ up: n, kind: book.kindOf(e, true), ...(words ? { words } : {}) }] : [];
  });
const ledStill = (
  snap: Snapshot,
  book: Book,
  el: Element,
  id: Identity | undefined,
  liveOf?: LiveOf,
): LedBy | undefined => id && book.ledNow(el, id.fingerprint, stillIn(snap, liveOf));

type LiveOf = (ref: string) => string | undefined;
/** Whether an element of a frame is the live one a box was. */
const stillIn =
  (snap: Snapshot, liveOf?: LiveOf) =>
  (e: Element, s: StandsIn): boolean => {
    const n = s.live === undefined || !liveOf ? undefined : snap.byEl.get(e);
    return !!n && liveOf!(n.ref) === s.live;
  };

/** An element's keys, the boxes it stands in by their live elements where the capture knows them. */
function takenIn(
  snap: Snapshot,
  book: Book,
  el: Element,
  led?: LedBy,
  liveOf?: LiveOf,
  was?: WasTold,
  all?: boolean,
) {
  const { memberEl, groupEl: _group, standEls, barEl, amid, ...taken } = book.take(el, led, was, all);
  const inLive = memberEl === el ? undefined : snap.byEl.get(memberEl);
  const member = inLive && liveOf?.(inLive.ref);
  const stands = taken.stands.map((s, i) => {
    const n = liveOf && snap.byEl.get(standEls[i]!);
    const live = n && liveOf(n.ref);
    return live === undefined ? s : { ...s, live };
  });
  const inBar = barEl && snap.byEl.get(barEl);
  const bar = inBar && liveOf?.(inBar.ref);
  return {
    ...taken,
    stands,
    ...(amid ? { amid: { ...amid, ...(bar === undefined ? {} : { live: bar }) } } : {}),
    ...(member === undefined ? {} : { member }),
  };
}

/** What a line said to find an element, said of it in a frame it was found again in. */
export function saidStill(snap: Snapshot, n: SNode, id: Identity): SaidOf {
  return (ledStill(snap, bookOf(snap, id.fingerprint.order), n.el, id) ?? []).flatMap(({ up, words }) => {
    let e: Element | null = n.el;
    for (let k = up; e && k > 0; k--) e = e.parentElement;
    return e ? [{ el: e, ...(words ? { words } : {}) }] : [];
  });
}

/** Words as an identity keeps them, where they stand in an element of this frame one after the other. */
export const phraseIn = (snap: Snapshot, n: SNode, text: string): string | undefined =>
  bookOf(snap).phraseIn(n.el, text);

/** The live element, and the document that number counts in. */
const liveIn = (snap: Snapshot, live?: string): Pick<Fingerprint, 'live' | 'document'> => {
  const { document } = snap.file.meta ?? {};
  return live === undefined ? {} : { live, ...(document ? { document } : {}) };
};

/** Whether a page kept its document since an element was taken from it: true, too, where a capture does not say. */
export const ofThisDocument = (snap: Snapshot, id: Identity): boolean => {
  const now = snap.file.meta?.document;
  const then = id.fingerprint.document;
  return !now || !then || now === then;
};

/**
 * After a step on it, its identity is taken again where it is now (a drag to another list): its
 * member's keys and its group there, and the live element it is.
 */
export function reanchor(snap: Snapshot, id: Identity, ref: string, liveOf?: LiveOf): Identity {
  const n = snap.node(ref);
  const f = id.fingerprint;
  const {
    group: _group,
    called: _called,
    told: _told,
    amid: _amid,
    member: _member,
    led: _led,
    boxed: _boxed,
    alike: _alike,
    ...rest
  } = f;
  const book = bookOf(snap, f.order);
  const taken = takenIn(snap, book, n.el, ledStill(snap, book, n.el, id, liveOf), liveOf, f);
  const alike = alikeIn(snap, book, n, { ...rest, ...taken }, liveOf);
  return {
    ...id,
    ref,
    fingerprint: { ...rest, ...taken, ...(alike ? { alike } : {}), ...liveIn(snap, liveOf?.(ref)) },
  };
}

/** What a key book is made with: the trusted list in force, and the limits. */
const bookUnder = (
  order: string[] = IDENTITY_KEYS,
  o: { rows?: number; spots?: number } = {},
): BookConfig => ({
  member: MEMBER_SEL,
  container: CONTAINER_SEL,
  order,
  groupMax: o.rows ?? KEY_GROUP_MAX,
  spotMax: o.spots ?? KEY_SPOTS_MAX,
  badge: badgeCss(),
  names: KIND_ATTRS,
});

/** What is a badge, as the type in force says it. */
export const badgeCss = (): string => getCategory('badge')?.css ?? ':not(*)';

/** Whether an element of a kept page is a badge; where that cannot be asked of one (`[onclick]`), none is. */
const isBadge = (el: Element): boolean => {
  try {
    return cssIs(el, badgeCss());
  } catch {
    return false;
  }
};

/** A key book over kept pages: a document of theirs does not change, so what it reads of one stands. */
const keptBook = (cfg: BookConfig): Book => keyBook(cfg, () => 'as it was', isBadge);

const books = new WeakMap<Document, { under: string; book: Book }>();

/** The key book over a snapshot's document: one for every element taken from it. */
function bookOf(snap: Snapshot, order?: string[], o?: { rows?: number; spots?: number }): Book {
  const cfg = bookUnder(order, o);
  const under = JSON.stringify(cfg);
  let had = books.get(snap.doc);
  if (had?.under !== under) books.set(snap.doc, (had = { under, book: keptBook(cfg) }));
  return had.book;
}

/** What a person reads, which another run may word otherwise (a date, a count): no key between runs. */
const READ_KEYS = new Set(['text', 'title', 'aria-label']);

/**
 * What says which element each of these is, on the page of any run: its keys on the trusted list,
 * highest first, less those a person reads. Two elements of two pages are the same one when they
 * share a key. One that nothing identifies has none.
 */
export function keysAcrossRuns(nodes: SNode[], order: string[] = IDENTITY_KEYS): Map<SNode, string[]> {
  const book = keptBook(bookUnder(order.filter((e) => !READ_KEYS.has(e))));
  return new Map(
    nodes.map((n) => {
      const { keys, kind, at, group } = book.take(n.el);
      const own = keys.flatMap((k) =>
        k.startsWith('p|') ? [k] : (group?.keys ?? []).map((g) => `${k} in ${group!.tag} ${g} ${group!.at}`),
      );
      const rank = (k: string) => order.indexOf(keyEntry(k));
      return [n, own.sort((a, b) => rank(a) - rank(b)).map((k) => `${kind} ${at} ${k}`)];
    }),
  );
}

/** Its member's own key: the member's row key, or its id, where the trusted list has it. */
function memberKey(el: Element, order: string[]): Pick<Fingerprint, 'key'> {
  const m = el.closest(MEMBER_SEL);
  for (const a of m ? KEY_ATTRS : []) {
    const v = order.includes(a) && m!.getAttribute(a);
    if (v) return { key: `${a}=${v}` };
  }
  return {};
}

/** Containers that tell repeated lookalikes apart (rows, list items, cards). */
const CONTEXT_ROLES = new Set(['row', 'listitem', 'article', 'treeitem', 'option']);

/** The text of the row, list item or card around a node, less the node's own text. */
function contextOf(snap: Snapshot, n: SNode): string | undefined {
  const box = snap.ancestors(n).find((a) => CONTEXT_ROLES.has(a.role));
  if (!box) return undefined;
  const own = n.text || n.name;
  const t = own ? box.text.replace(own, ' ') : box.text;
  return keptShort(t.replace(/\s+/g, ' ').trim(), 120) || undefined;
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
function scoreNode(snap: Snapshot, f: Fingerprint, n: SNode): number {
  let s = 0;
  if (n.role === f.role) s += 1.5;
  if (n.tag === f.tag) s += 0.5;
  if (f.name) s += n.name === f.name ? 2 : 1.5 * similar(f.name, n.name);
  if (f.text) s += similar(f.text, keptShort(n.text, 80));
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
    const k = memberKey(n.el, f.order).key;
    if (k === f.key) s += 4;
    else if (k) s -= 2;
  }
  return s;
}

/** A node's identity facts, as the one check (`sameOf`) reads them. */
function factsOf(n: SNode, order: string[], liveOf?: (ref: string) => string | undefined): SameFacts {
  const live = liveOf?.(n.ref);
  return {
    ...(live !== undefined ? { live } : {}),
    ...memberKey(n.el, order),
    tag: n.tag,
    ...(n.level === 'hidden' ? { hidden: true } : {}),
  };
}

/** What an identity says, as the one check reads it. */
function wantOf(id: Identity): SameFacts {
  const f = id.fingerprint;
  return {
    ...(f.live !== undefined ? { live: f.live } : {}),
    ...(f.key ? { key: f.key } : {}),
    tag: f.tag,
    keys: f.keys,
    own: f.own,
    ...(f.visible ? {} : { hidden: true }),
  };
}

/** How a node is named in a message: its ref, role and name, and the item it is in. */
function said(snap: Snapshot, n: SNode): string {
  const where = contextOf(snap, n);
  return `${n.ref} (${n.role}${n.name ? ` "${n.name}"` : ''}${where ? ` in "${toldShort(where, 40)}"` : ''})`;
}

/**
 * What an element is looked for with: `liveOf` gives a node's live element (DevTools' backend node id)
 * where the capture knows it; `query` is what the step's query as written finds in the newer snapshot, the
 * chain's last link: the caller gives it only where the step named one thing and found exactly one (never a
 * pick by position).
 */
interface Looking {
  liveOf?: (ref: string) => string | undefined;
  query?: SNode[];
  rows?: number;
  spots?: number;
}

/** What the one identity check answers over a snapshot, and the nodes its answer counts in. */
function asked(
  snap: Snapshot,
  id: Identity,
  opts: Looking,
): { nodes: SNode[]; answer: ReturnType<typeof sameOf> } {
  const f = id.fingerprint;
  const want = wantOf(id);
  const liveOf = ofThisDocument(snap, id) ? opts.liveOf : undefined;
  const book = bookOf(snap, f.order, opts);
  const isThat = (e: Element, k?: number): boolean => {
    const was = k === undefined ? f.member : f.stands[k]!.live;
    const n = snap.byEl.get(e);
    return was === undefined || (!!n && liveOf?.(n.ref) === was);
  };
  const nowOf = (n: SNode): SameFacts => {
    const facts = factsOf(n, f.order, liveOf);
    const over = want.live !== undefined && facts.live === want.live && book.isWrittenOver(n.el, f, isThat);
    return over ? { ...facts, over } : facts;
  };
  // The same live element still there, its member's key agreeing, answers before anything is looked for.
  const here = snap.byRef.get(id.ref);
  if (here && want.live !== undefined && liveOf?.(here.ref) === want.live) {
    const live = sameOf(want, [nowOf(here)], f.order);
    if ('at' in live) return { nodes: [here], answer: live };
  }
  // The candidates: the element's own tag, and its live element.
  const nodes = snap.nodes.filter(
    (n) => n.tag === f.tag || (want.live !== undefined && liveOf?.(n.ref) === want.live),
  );
  let facts = nodes.map(nowOf);
  // One the page drew the next one with is told first by what stands round it.
  const next = nodes[facts.findIndex((x) => x.over)];
  const amongThose = (beside: ReturnType<typeof book.nowBeside>) =>
    (beside?.of ?? [])
      .map((e) => nodes.findIndex((n) => n.el === e))
      .filter((i) => i >= 0 && !(facts[i]!.hidden && !want.hidden));
  const beside = next && book.nowBeside(next.el, f, isThat);
  const those = amongThose(beside);
  const itsWords = (at: number) => ({ at, by: 'text' as const, via: 'text' });
  if (beside?.it && those.length === 1) return { nodes, answer: itsWords(those[0]!) };
  if (f.keys.length) {
    const still = stillIn(snap, liveOf);
    const els = nodes.map((n) => n.el);
    const stand = book.standIn(els, snap.doc, f, book.groupsBy(snap.doc, f, still), still);
    facts = facts.map((x, i) => ({ ...x, ...stand[i] }));
  }
  let answer = sameOf(want, facts, f.order);
  if ('none' in answer && those.length) answer = { several: those };
  // One whose element went as the ones beside it moved up stands in the bar it stood in.
  if ('none' in answer && !next && f.amid?.live !== undefined && liveOf) {
    const bar = snap.nodes.find((n) => liveOf(n.ref) === f.amid!.live)?.el;
    const [at] = bar ? amongThose(book.nowBeside(undefined, f, isThat, bar)) : [];
    if (at !== undefined) answer = itsWords(at);
  }
  // The last link is the step's query as written, when the step gives it.
  if (opts.query && !('at' in answer)) {
    const q = opts.query.map((m) => {
      const at = nodes.indexOf(m);
      return at >= 0 ? at : nodes.push(m) - 1;
    });
    answer = q.length === 1 ? { at: q[0], by: 'query' } : q.length ? { several: q } : { none: true };
  }
  return { nodes, answer };
}

/**
 * What an identity points to in a snapshot: the element it is; or those it may be, one alone too where that
 * could as well be another; or nothing, where it is gone.
 */
export function pointedTo(snap: Snapshot, id: Identity, opts: Looking = {}): { is?: SNode; may: SNode[] } {
  const { nodes, answer } = asked(snap, id, opts);
  if ('at' in answer) return { is: nodes[answer.at]!, may: [] };
  return { may: 'several' in answer ? answer.several.map((i) => nodes[i]!) : [] };
}

/** What says of what kind an element is, and where one of them stands. */
type Kind = Pick<Fingerprint, 'tag' | 'at' | 'kind' | 'keys' | 'group' | 'order' | 'key'>;

/** The elements of a kind, by what the member of each says in all: read once for a page. */
const alikes = new WeakMap<Snapshot, Map<string, Map<string, SNode[]>>>();
function byWhole(snap: Snapshot, f: Kind): Map<string, SNode[]> {
  const kinds = alikes.get(snap) ?? new Map<string, Map<string, SNode[]>>();
  alikes.set(snap, kinds);
  const kind = JSON.stringify([f.tag, f.at, f.kind, f.group]);
  let all = kinds.get(kind);
  if (!all) {
    const book = bookOf(snap, f.order);
    all = new Map();
    for (const n of couldBeOf(snap, { ...f, keys: [] })) {
      const whole = book.wholeOf(book.placeOf(n.el).member);
      const like = all.get(whole);
      if (like) like.push(n);
      else all.set(whole, [n]);
    }
    kinds.set(kind, all);
  }
  return all;
}
/** Those just like one that no key tells from others. */
function alikeIn(snap: Snapshot, book: Book, n: SNode, f: Kind, liveOf?: LiveOf): Alike | undefined {
  // An attribute tells it, or no other says all that its member says.
  if (f.key || f.keys.some((k) => /^.\|(?:i:|t:=)/.test(k))) return undefined;
  const whole = book.wholeOf(book.placeOf(n.el).member);
  const all = byWhole(snap, f).get(whole) ?? [];
  return all.length > 1 ? { whole, live: all.map((x) => liveOf?.(x.ref)) } : undefined;
}

/**
 * Those on the page an element may be, where nobody can tell whether it is one of them: told by nothing any
 * more, drawn anew where others stood that are just like it or stand by now, or called something else in part.
 * None where it is told, and where it is gone.
 */
export function mayBe(snap: Snapshot, id: Identity, opts: Looking = {}): SNode[] {
  const { is, may } = pointedTo(snap, id, opts);
  if (is || may.length) return is ? [] : may;
  const f = id.fingerprint;
  const book = bookOf(snap, f.order, opts);
  const liveOf = ofThisDocument(snap, id) ? opts.liveOf : undefined;
  const still = stillIn(snap, liveOf);
  const could = (n: SNode, not: Alike['live']) => {
    const now = liveOf?.(n.ref);
    return !(f.visible && n.level === 'hidden') && (now === undefined || !not.includes(now));
  };
  // One that stood beside it as another is another still.
  if (f.alike) return (byWhole(snap, f).get(f.alike.whole) ?? []).filter((n) => could(n, f.alike!.live));
  // What has an id, or a key of its row, is told by that alone.
  if (f.key || f.own.length) return [];
  const group = book.groupBy(snap.doc, f.group);
  // It said all of this as the only one: two that say it now, and either may be it.
  const whole = f.keys.map((k) => /^.\|t:=(.*)/.exec(k)?.[1]).find((x) => x !== undefined);
  const twins = (
    whole !== undefined && (group || !f.group || f.keys.includes(`p|t:=${whole}`))
      ? (byWhole(snap, f).get(whole) ?? [])
      : []
  ).filter((n) => could(n, []) && !book.isOther(book.placeOf(n.el).member, f, still));
  if (twins.length > 1) return twins;
  const mates = book.membersOf(snap.doc, f.kind, group);
  return mates
    .flatMap((m) => book.mayStand(m, mates, f, still))
    .flatMap((e) => snap.byEl.get(e) ?? [])
    .filter((n) => n.tag === f.tag && could(n, []));
}

/** Whether an element is called something else than one was, by its words or by those a line named it by. */
export function isCalledElse(snap: Snapshot, n: SNode, id: Identity): boolean {
  const { order, called } = id.fingerprint;
  const book = bookOf(snap, order);
  return book.isOther(book.placeOf(n.el).member, { called, stands: [] });
}

/** An element the identity check did not give, where it is on the page all the same: hidden or covered since, or just back. */
export function outOfSight(snap: Snapshot, id: Identity, opts: Looking = {}): SNode | undefined {
  const unseen = { ...id, fingerprint: { ...id.fingerprint, visible: false } };
  return pointedTo(snap, unseen, opts).is;
}

/** Find an element of an older snapshot in a newer one, by the one identity check. */
export function replay(snap: Snapshot, id: Identity, opts: Looking = {}): ReplayResult {
  const f = id.fingerprint;
  const { nodes, answer } = asked(snap, id, opts);
  if ('at' in answer)
    return {
      ref: nodes[answer.at].ref,
      by: answer.by,
      ...('via' in answer && answer.via ? { via: answer.via } : {}),
      ...('note' in answer && answer.note ? { note: answer.note } : {}),
      state: 'tracking',
    };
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

/**
 * Those an element could be in a snapshot where the identity check does not say which it is: each of its kind,
 * at its place in its row, list item or card, and in its group where that is told, but for those of a member
 * with another key, or of several texts that shares none with its own.
 */
export const couldBe = (
  snap: Snapshot,
  id: Identity,
  opts: { rows?: number; spots?: number } = {},
): SNode[] => couldBeOf(snap, id.fingerprint, opts);
function couldBeOf(
  snap: Snapshot,
  { tag, at, kind, group, order, key, keys }: Kind,
  opts: { rows?: number; spots?: number } = {},
): SNode[] {
  const book = bookOf(snap, order, opts);
  const box = book.groupBy(snap.doc, group);
  return snap.nodes.filter((n) => {
    if (n.tag !== tag) return false;
    const other = memberKey(n.el, order).key;
    if (key && other && other !== key) return false;
    const its = book.placeOf(n.el);
    return (
      its.at === at &&
      book.kindOf(its.member, its.lone) === kind &&
      (!box || box.contains(its.member)) &&
      book.saysOf(its.member, keys)
    );
  });
}
