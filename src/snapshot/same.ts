// Identity: is this the same element as before? One check, used wherever an element must be the
// same one over time (`it` after a step, a loop over rows that change, a retry, the flip book's
// frames, a snapshot delta), in Node over a snapshot and in the page over live elements (its source
// is put into the page as it is, so it imports nothing). It asks, in this order:
//
//   1. the same live element, still there (DevTools' backend node id, the UI Automation runtime id,
//      or the element itself in the page); where its member (its row, list item or card) has a key,
//      the key must agree, since a virtual list reuses an element for another row;
//   2. the trusted list, in its order (the profile's, `IDENTITY_KEYS` by default): the first entry
//      that still points to one member decides, an attribute on the member or inside it, unique in
//      its group to follow it there, on the page to follow it anywhere; `text` stands for the texts at
//      the member's spots that no other member shares (the whole member's text first), which must
//      agree; a lower entry pointing elsewhere is a note, not a failure.
//
// Of what tells a member, only an attribute of its own says which it is whatever it is called. The rest
// (its texts, the only one of its kind, an id on a button in it) is as true of the next one that takes its
// place, so it counts only while the member is still called what it was: a box by its heading, a dialog by
// its heading and its first words (its own id too says only which dialog of the app it is, not what it asks),
// a row by its first words that no other row of the table has. What a button is called names no box. One with
// no name, and with no other of its kind to be told from, is told by the words a line named it by, or, where
// the line named it by its place alone, by all its words. An element is of the dialog it stands in, and of
// each box a line looked for it in: where that is another one, so is the element.
//
// Inside its member an element is told by what stands beside it: at each step of the way down, the one of its
// tag at its place, as long as as many stand there and none of them is a neighbour that moved up; else the one
// that is called what it was, or that stands between the neighbours it stood between. A button may change its
// words where it stands; one that says what the button beside it said is that one. Where fewer are left of
// several alike, the label that stands in front of each, or behind each, says which; else nobody can tell.
//
// A page may write the next one into the elements of the one before (a component that shows another order, rows
// with no key). So a row or a box that is still there is another once its heading and more of it say something else,
// or all that told it from its like does (`Told`), and is looked for by its keys then. Else it goes on: a state, a
// count and a name change in place. A button that is still there is another once what stands beside it says so
// (`Amid`): the one behind it moved up into its element.
//
// Where nothing on the page is the one looked for, one that still says its name, or any word that told it from its
// like, may be it all the same (`mayStand`): nobody can tell, and a check that it is gone has no answer.
//
// An element in no row, list item or card is its own member, its group the nearest container
// around it (a section, a form, a dialog, a list, or anything with a trusted attribute). A group is
// found again by its own keys (a trusted attribute, its heading). Position never counts, and
// nothing is guessed: no similarity score finds an element (a score only names the closest one in a
// failure message). The query as written runs again only where the step named one thing and found
// exactly one (the caller's last link, never a pick by position).

/** The attributes that key a row, list item or card: its member's key, which the live element must still agree with. */
export const KEY_ATTRS = ['data-key', 'data-row-key', 'data-rowid', 'row-id', 'data-id', 'id'];
/**
 * Those that say no more than what kind of thing one is, though it may be the only one there: what the app's code calls
 * each one it makes (a test id on every card), and what a person reads.
 */
export const KIND_ATTRS = [
  'data-testid',
  'data-test',
  'data-qa',
  'automationid',
  'name',
  'title',
  'aria-label',
];
/** The attributes that name one element by default, for a snapshot's find strategies (a name is not unique). */
export const ID_ATTRS = ['data-testid', 'data-test', 'data-qa', 'id', 'automationid', 'name'];

/**
 * The trusted list by default, in priority order: test ids, ids, row keys, the desktop's
 * AutomationId, a field's name, its title, what it shows (`text`), and its aria-label last (some
 * apps put a position in it, "Card 3 of 20"), then `only`: the only one of its kind in its
 * container, the container found again by its own keys (a Save that becomes Speichern, a Play that
 * becomes Pause; a second one appearing, the key drops out). A profile's `attributes.trust` goes
 * first and its `attributes.distrust` is left out. A row index (aria-rowindex) is a position, never
 * a key.
 */
export const IDENTITY_KEYS = [
  'data-testid',
  'data-test',
  'data-qa',
  'id',
  'data-id',
  'data-key',
  'data-row-key',
  'data-rowid',
  'row-id',
  'automationid',
  'name',
  'title',
  'text',
  'aria-label',
  'only',
];

/** A group member: a row, list item, card, option or tree item. */
export const MEMBER_SEL =
  'tr, li, article, [role="row"], [role="listitem"], [role="option"], [role="treeitem"], [role="article"]';

/**
 * A container: the group of an element in no member, and the box a group is found again by. The
 * desktop's panes, windows, bars, menus, trees and tab lists are containers too.
 */
export const CONTAINER_SEL =
  'section, form, dialog, fieldset, table, ul, ol, nav, aside, main, header, footer, [role="region"], [role="dialog"], [role="group"], [role="form"], [role="tabpanel"], [role="list"], [role="grid"], [role="table"], [role="navigation"], [role="menu"], [role="toolbar"], pb-window, pb-pane, pb-toolbar, pb-menubar, pb-menu, pb-tree, pb-tablist, pb-statusbar, pb-titlebar';

/** Text keys are taken in a group of at most this many members (ids in any group): the setting `identity.rows`. */
export const KEY_GROUP_MAX = 3000;
/** How many spots of a member are read (the member, then its insides, breadth first): the setting `identity.spots`. */
export const KEY_SPOTS_MAX = 60;

/** What says which element it is, read from a snapshot node or a live element. */
export interface SameFacts {
  /** The live element: DevTools' backend node id (a snapshot) or an index into the candidates (the page). */
  live?: string;
  /** Its member's own key (`data-id=7` on its row), which a live element must still agree with. */
  key?: string;
  tag: string;
  /** Not drawn: a hidden copy is never the element that was on screen. */
  hidden?: boolean;
  /** What is looked for: its member's keys, as `keyBook` takes them. */
  keys?: string[];
  /** Those of them that say which it is whatever it is called. */
  own?: string[];
  /** A candidate: which member it sits in (the same number for every candidate in one member). */
  member?: number;
  /** A candidate: it stands in its member where the one looked for stood (`it`), or may be that one or not (`may`). */
  here?: 'it' | 'may';
  /** A candidate: those of the wanted keys whose one holder now is its member. */
  holds?: string[];
  /** A candidate: what is looked for, or what it stood in, was called something else than this one's is. */
  other?: boolean;
  /** A candidate: the live element itself, into which the page has written another thing. */
  over?: boolean;
}

/** Which candidate is the element, and by which link of the chain; or those it may be, one of them even; or none. */
type SameAnswer =
  | { at: number; by: 'live' | 'key' | 'text' | 'query'; via?: string; note?: string }
  | { several: number[] }
  | { none: true };

/** The entry of the trusted list a key belongs to: an attribute's name, or `text`. */
export function keyEntry(key: string): string {
  const body = key.slice(2);
  if (body.startsWith('t:') || body.startsWith('n:')) return 'text';
  if (body.startsWith('o:')) return 'only';
  return body.slice(2, body.indexOf('='));
}

/**
 * Is one of the candidates the element? `order` is the trusted list in force: the first entry that
 * still points to one member decides.
 */
export function sameOf(want: SameFacts, cands: SameFacts[], order: string[]): SameAnswer {
  const only = (pred: (c: SameFacts) => boolean): number[] => {
    const out: number[] = [];
    for (let i = 0; i < cands.length; i++) if (pred(cands[i])) out.push(i);
    return out;
  };
  const shown = (c: SameFacts) => !(c.hidden && !want.hidden);
  // 1. The same live element, its member's key agreeing, and no other thing written into it.
  if (want.live !== undefined) {
    const at = cands.findIndex((c) => c.live === want.live && !c.over);
    if (at >= 0 && shown(cands[at]) && !(want.key && cands[at].key && cands[at].key !== want.key))
      return { at, by: 'live' };
  }
  // The members the wanted keys of one entry point to now (each key held by one member at most). One with a
  // key of its own that is not the one looked for is another, whatever it says.
  const pointed = (keys: string[]) => {
    const members = new Set<number>();
    for (const k of keys)
      for (const c of cands)
        if (c.member !== undefined && c.holds?.includes(k) && !(want.key && c.key && c.key !== want.key))
          members.add(c.member);
    return members;
  };
  const wanted = want.keys ?? [];
  const ofEntry = (entry: string) => {
    const keys = wanted.filter((k) => keyEntry(k) === entry);
    if (entry !== 'text') return pointed(keys);
    // The whole member's text first: still one member, it decides. Then its words, and only where none of them
    // is there its figures, which may number the rows as they stand.
    const whole = pointed(keys.filter((k) => k.slice(2).startsWith('t:=')));
    if (whole.size === 1) return whole;
    const words = pointed(keys.filter((k) => k.slice(2).startsWith('t:')));
    return words.size ? words : pointed(keys);
  };
  const inside = (m: number) => only((c) => c.member === m && !!c.here && c.tag === want.tag && shown(c));
  // 2. The trusted list, in its order.
  for (const [k, entry] of order.entries()) {
    const members = ofEntry(entry);
    if (!members.size) continue;
    if (members.size > 1) return { several: [...members].flatMap(inside) };
    const m = [...members][0];
    // Another one has it now: the next of its kind, come in its place.
    if (
      cands.some(
        (c) =>
          c.member === m && c.other && !c.holds?.some((x) => keyEntry(x) === entry && want.own?.includes(x)),
      )
    )
      continue;
    const hits = inside(m);
    if (!hits.length) return { none: true };
    if (hits.length > 1 || cands[hits[0]]!.here === 'may') return { several: hits };
    // A lower entry pointing to another member is noted.
    const other = order.slice(k + 1).find((e) => {
      const ms = ofEntry(e);
      return ms.size === 1 && !ms.has(m);
    });
    return {
      at: hits[0],
      by: entry === 'text' ? 'text' : 'key',
      via: entry,
      ...(other ? { note: `its ${other} points to another element than its ${entry}` } : {}),
    };
  }
  return { none: true };
}

/** Where a found element's group is now: its box's keys (a trusted attribute, its heading), and the way down. */
export interface GroupKey {
  /** The box's keys, in the trusted list's order: `i:attr=value`, then `t:<heading>`. */
  keys: string[];
  /** The box's tag (its heading is unique among boxes of that tag). */
  tag: string;
  /** The way down from the box to the group. */
  at: string;
}

/** What a member or a box was called when it was picked. */
export interface Called {
  /** `h=` and its heading, `way=` and the words at a spot of it, each word as a hash. */
  says: string[];
  /** It has no name, and nobody said what led to it, so any of its words that is there still is enough. */
  any?: true;
  /** It has no name, and these words, wherever they stand in it, are what a line named it by. */
  led?: string[];
  /** One that says any of these at its spot may be it, though it is called something else by now. */
  may?: string[];
  /** Its first words, where others of its kind say them too: one that says them may be it, as `Shared` tells. */
  shared?: Shared;
}

/** What tells one from the others that say its first words too, where its state is another by now. */
interface Shared {
  /** The first words, at their spot. */
  at: string;
  /** What no other says of it at all, a number too (`#12`): one that says any of these beside its first words. */
  with: string[];
  /**
   * Where nothing of the kind is left: what each of those said in all that say the first words, and how many said so,
   * and which of it was its own. It may be one that says what none of the others did, while as many say those words.
   */
  all?: ReadonlyMap<string, number>;
  whole?: string;
}

/** A box an element stands in that says which one it is: the dialog around it, and each a line looked for it in. */
export interface StandsIn {
  /** Its kind: its tag, `|` and its role. */
  kind: string;
  /** How many elements up from the member it is. */
  up: number;
  /** Which of what a line said it is (`LedBy`); the dialog around it may be none. */
  said?: number;
  called?: Called;
  /** What it says, where a line named it by more than its type. */
  told?: Told;
  /** Its own attributes that say which it is whatever it is called (`id=cart`). */
  own: string[];
  /** Its classes, by which one drawn anew is looked for among many. */
  cls: string;
  /** The live element it was, when the capture knows it. */
  live?: string;
}
/** Whether an element is the very one a box was, where that is known of a page. */
type IsStill = (e: Element, s: StandsIn) => boolean;

/**
 * What a line said to find an element: of the element itself and of each box it was looked for in, the words it
 * was named by.
 */
export type LedBy = {
  /** How many elements up from the element it is. */
  up: number;
  /** Its tag, `|` and its role. */
  kind: string;
  /**
   * Its words, a phrase at a time, each as `phraseIn` gives it: none where the line said only its type, its place
   * or its state, and not there where nobody can tell what in it the line meant.
   */
  words?: string[];
}[];

/** One step of the way down to an element in its member: all that stands side by side there, and which of it leads on. */
export interface Beside {
  /**
   * Each as `<tag>:<words>`, or `<tag>:~<its picture>` for a button with none: the words as one hash, and those of a
   * short text that stands by itself, `#:<words>`, as one each.
   */
  all: string[];
  /** Those the page calls by their words (a button, a link, what holds nothing but these); of the others the words are data. */
  called: number[];
  at: number;
}

/** What stands round a button, a link or a field, for one the page keeps while it draws the next one with it. */
export interface Amid {
  /** What stands beside it at each step of the way down from what holds it and them (its member, or the bar it is in). */
  steps: Beside[];
  /** Its own attributes that say which it is, whatever stands round it. */
  own: string[];
  /** The live element of the bar, when the capture knows it. */
  live?: string;
}

/**
 * What a member or a box says that no other of its kind says at that spot, for one the page keeps while it writes
 * another thing into it.
 */
export interface Told {
  /**
   * Its kind, its way, `=` and its words, each as a hash: `h` its heading, `l` what names a field in it, `f`
   * figures with no word, `t` any other text.
   */
  says: string[];
  /** What those next to it say where the first of these stands: the way, `=` and their words. */
  beside?: string[];
  /** The words a line named it by, of a box with none like it. */
  led?: string[];
}

/** What the page says of an element it kept: what tells which one it was. */
export type WasTold = Pick<KeysTaken, 'own' | 'told' | 'amid'> & {
  stands: Pick<StandsIn, 'kind' | 'up' | 'own' | 'told'>[];
};

/** The keys of an element's member, taken when it is picked. */
interface KeysTaken {
  /** Its place inside its member. */
  at: string;
  /** What stands beside it there, at each step of the way down; where nobody kept that, its place alone says it. */
  beside?: Beside[];
  /** Its member's kind: the member's tag, and for an element in no member, `|` and its role. */
  kind: string;
  /**
   * Its keys: `p|` (unique on the page) or `g|` (unique within its group), then `i:attr=value` (an
   * attribute of the trusted list, on the member or inside it), `t:way=hash` (the text at a spot,
   * spaces and punctuation stripped, hashed; `t:#way=hash` what a heading there calls it) or `n:way=hash`
   * (figures with no word).
   */
  keys: string[];
  /** Those of them that say which it is whatever it is called: the attributes of the member itself. */
  own: string[];
  called?: Called;
  told?: Told;
  amid?: Amid;
  /** The boxes it stands in that say which it is. */
  stands: StandsIn[];
  /** What a line said to find it. */
  led?: LedBy;
  /** Its group, where its box's keys say which it is. */
  group?: GroupKey;
  /** Its group is a box it stands in that a line named: which one. */
  boxed?: number;
  /** Its member, its group, and the boxes it stands in, live (the page keeps them for as long as they are there). */
  memberEl: Element;
  groupEl?: Element;
  standEls: Element[];
  /** The bar one in no member stands in with others like it. */
  barEl?: Element;
}

/** What the key book needs: the member and container selectors, the trusted list, and the limits. */
export interface BookConfig {
  member: string;
  container: string;
  order: string[];
  groupMax: number;
  spotMax: number;
  /** What is a badge: in a heading it says how the thing is, not what it is called. */
  badge: string;
  /** The attributes that name a kind of thing, or say what a person reads: `KIND_ATTRS`. */
  names: string[];
}

/**
 * The key book: takes an element's keys when it is picked, and finds which member holds each key
 * now. Plain DOM, used over a snapshot's document and put into the page as it is (it imports
 * nothing). `markOf` says when a root is as it was (the same mark, nothing in it changed): the
 * page's change feed gives it; the book itself watches nothing. `asked` says what is
 * a badge on a kept page, where a live one answers itself.
 */
export function keyBook(
  start: BookConfig,
  markOf?: (root: Node) => unknown,
  asked?: (e: Element) => boolean,
) {
  let cfg = start;
  const isBadge = asked ?? ((e: Element) => e.matches(cfg.badge));
  // The entries that are attributes (`text` and `only` are not).
  const attrsOf = (order: string[]) => order.filter((e) => e !== 'text' && e !== 'only');
  let attrs = attrsOf(cfg.order);
  const isId = (a: string) => !cfg.names.includes(a);
  const clip = (t: string | null) => (t || '').replace(/\s+/g, ' ').trim();
  const up = (e: Element) => e.tagName.toUpperCase();
  const isMember = (e: Element) => !!e.matches && e.matches(cfg.member);
  const DIALOG = 'dialog, [role="dialog"], [role="alertdialog"]';
  const BUTTON = 'button, [role="button"]';
  const HEADING = 'h1, h2, h3, h4, h5, h6, legend, caption, [role="heading"]';
  const CONTROL = `${BUTTON}, a[href], input, select, textarea, summary, [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="textbox"], [role="combobox"], [role="tab"], [role="menuitem"]`;
  // Those of them whose words are what they hold by now, not what they are called.
  const VALUED =
    '[role="combobox"], [role="textbox"], [role="switch"], [aria-haspopup="listbox"], [contenteditable]';
  const HOLDS = `${CONTROL}, ${HEADING}`;
  const BOX = `${DIALOG}, section, form, fieldset, aside, table, ul, ol, [role="region"], [role="group"], [role="form"], [role="tabpanel"], [role="list"], [role="grid"], [role="table"], [role="alert"], [role="status"]`;
  // What holds others and is told from its like by what it is called: never a control, whose words are what it
  // says now, nor a part a page has one of (its main area, its header), nor an app's window.
  const isBox = (e: Element) =>
    e.matches(DIALOG) ||
    (!/^(A|BUTTON|LABEL|SELECT|SUMMARY|MAIN|NAV|HEADER|FOOTER|PB-.*)$/.test(up(e)) &&
      (e.matches(BOX) || (!e.getAttribute('role') && (!!e.querySelector(HOLDS) || laysOut(e)))));
  /** What a page lays out several texts by (a card with no button in it). */
  const laysOut = (e: Element) =>
    /^DIV$|-/.test(up(e)) && [...e.querySelectorAll('*')].filter((x) => !!ownText(x)).length > 1;
  // A spot's text, spaces and punctuation stripped, as a short hash.
  const hash = (t: string) => {
    const n = t.replace(/[\s\p{P}]+/gu, '');
    if (!n) return '';
    let h = 0x811c9dc5;
    for (const c of n) {
      h ^= c.codePointAt(0) as number;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
  };
  // A text word by word, each as a hash.
  const words = (t: string) =>
    t
      .split(' ')
      .map(hash)
      .filter((w) => !!w)
      .join('.');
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
  /** The text an element is labelled by. */
  const labelledBy = (e: Element): string => {
    const root = rootOf(e) as Document;
    return (e.getAttribute('aria-labelledby') || '')
      .split(/\s+/)
      .map((id) => (id && root.getElementById ? root.getElementById(id) : null))
      .filter((x) => !!x)
      .map((x) => clip(x!.textContent))
      .join(' ');
  };
  /**
   * What a spot reads as: what a person sees (its text, its label, the text it is labelled by, its
   * placeholder), and only where nothing shows (an icon button) a hidden name: alt, aria-label, title. A
   * drop-down and a text area are told by their label first: what they hold is what may be chosen or is typed.
   */
  const readsAs = (e: Element): string => {
    const t = clip(e.textContent);
    const field = /^(select|textarea)$/i.test(e.tagName);
    if (t && !field) return t;
    /** The words of a label but for those of the field in it. */
    const besides = (n: Node): string =>
      n === e ? ' ' : n.nodeType === 3 ? n.nodeValue! : [...n.childNodes].map(besides).join('');
    const root = rootOf(e) as Document;
    const id = e.getAttribute('id');
    const label =
      (e.closest && e.closest('label')) ||
      (id ? root.querySelector(`label[for="${id.replace(/["\\]/g, '\\$&')}"]`) : null);
    return clip(
      labelledBy(e) ||
        (label ? clip(besides(label)) : '') ||
        t ||
        e.getAttribute('placeholder') ||
        e.getAttribute('alt') ||
        e.getAttribute('aria-label') ||
        e.getAttribute('title'),
    );
  };
  /**
   * What a heading calls a thing: its words with no badge in it, which says how the thing is (`Plums` in `Plums New`),
   * and no count in brackets, which is how much it holds (`Cart (2)`).
   */
  const nameIn = (h: Element): string => {
    const off = (e: Element): string =>
      [...e.childNodes]
        .map((n) =>
          n.nodeType === 3
            ? n.nodeValue
            : n.nodeType === 1 && !isBadge(n as Element)
              ? off(n as Element)
              : ' ',
        )
        .join('');
    const plain = (t: string | null) => clip((t || '').replace(/[([]\s*[\d.,+]+\s*[)\]]/g, ''));
    return plain(off(h)) || plain(h.textContent) || clip(h.textContent);
  };
  /** What stands at a spot of a member, as its keys say it: the text there, or after `#` what a heading there calls it. */
  const spotReads = (m: Element, way: string): string => {
    const named = way.startsWith('#');
    const e = walk(m, named ? way.slice(1) : way);
    return e ? hash(named ? nameIn(e) : readsAs(e)) : '';
  };
  // What was read is kept while its root stays as it is (a loop takes every row's keys in one go):
  // while the root's mark is the same. Without a mark, it is kept for the one task.
  let turn = 0;
  let turning = false;
  const thisTask = () => {
    if (!turning) {
      turning = true;
      Promise.resolve().then(() => {
        turning = false;
        turn++;
      });
    }
    return turn;
  };
  let memos = new WeakMap<object, { mark: unknown; read: Map<unknown, Map<string, unknown>> }>();
  /** Read once per root and mark; with no root, what is read of a list lives as long as the list (itself read under a root). */
  const remember = <T>(o: object, k: string, root: Node | null, make: () => T): T => {
    const mark = root ? (markOf?.(root) ?? thisTask()) : undefined;
    let memo = memos.get(root ?? o);
    if (!memo || memo.mark !== mark) memos.set(root ?? o, (memo = { mark, read: new Map() }));
    let m = memo.read.get(o);
    if (!m) memo.read.set(o, (m = new Map()));
    if (!m.has(k)) m.set(k, make());
    return m.get(k) as T;
  };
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
  const lone = (kind: string) => kind.includes('|');
  const ofKind = (root: Document | DocumentFragment | Element, kind: string): Element[] =>
    remember(root, `kind ${kind}`, root.nodeType === 1 ? rootOf(root as Element) : (root as Node), () => {
      const bar = kind.indexOf('|');
      const tag = (bar < 0 ? kind : kind.slice(0, bar)).toLowerCase();
      return [...root.querySelectorAll(tag)].filter((e) => fits(e, kind));
    });
  /** A group's members of a kind: a row's siblings, or an element's kind inside its container. */
  const inGroup = (g: Element, kind: string) =>
    lone(kind)
      ? ofKind(g, kind)
      : remember(g, `kind ${kind}`, rootOf(g), () => [...g.children].filter((e) => fits(e, kind)));
  /** The member of a kind an element is, or sits in. */
  const memberOf = (e: Element | null, kind: string): Element | null => {
    for (; e; e = e.parentElement) if (fits(e, kind)) return e;
    return null;
  };
  const sel = (a: string, v: string) => `[${a}="${v.replace(/["\\]/g, '\\$&')}"]`;
  const keyed = (e: Element) =>
    attrs.some((a) => {
      const v = e.getAttribute(a);
      return !!v && !v.startsWith('pb-');
    });
  /** The group of a member: a row's parent; for an element in no member, the nearest container around it. */
  const groupOf = (m: Element, isLone: boolean): Element | null => {
    if (!isLone) return m.parentElement;
    for (let e = m.parentElement; e && !/^(BODY|HTML)$/.test(up(e)); e = e.parentElement)
      if ((e.matches && e.matches(cfg.container)) || keyed(e)) return e;
    return null;
  };
  /** The members holding a key: for an attribute, the members it is on or in; for a text, the members with it at that spot. */
  const holding = (key: string, among: Element[] | null, root: Document | DocumentFragment, kind: string) => {
    // The only one of its kind in its group: held while the group still has exactly one.
    if (key.startsWith('o:')) return among ? (among.length === 1 ? [among[0]] : []) : null;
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
        const t = spotReads(x, way);
        if (!t) continue;
        const at = m.get(t);
        if (at) at.push(x);
        else m.set(t, [x]);
      }
      return m;
    });
    return byText.get(key.slice(eq + 1)) ?? [];
  };
  /**
   * A box's heading: the text it is labelled by, its first heading, legend or caption, or its
   * aria-label; a box that is no container but has a key of its own (a line of a list with no row
   * markup, its id made new at each redraw) is known by its words when nothing else names it. `named` is
   * what a heading calls it, less its count and its badge.
   */
  const headingOf = (box: Element, named: boolean) => {
    const h = box.querySelector(HEADING);
    return hash(
      labelledBy(box) ||
        (h ? (named ? nameIn(h) : clip(h.textContent)) : '') ||
        clip(box.getAttribute('aria-label')) ||
        (keyed(box) && !(box.matches && box.matches(cfg.container)) ? clip(box.textContent) : ''),
    );
  };
  /** Whether an element stands in a member or a box inside this one, whose own it is then. */
  const nested = (e: Element, top: Element) => {
    for (let x = e.parentElement; x && x !== top; x = x.parentElement)
      if (isMember(x) || x.matches(BOX)) return true;
    return false;
  };
  /** The heading of a member or a box itself, never of something in it. */
  const headingIn = (m: Element) =>
    [...m.querySelectorAll(HEADING)].find((e) => !nested(e, m) && words(nameIn(e)));
  /** What a member or a box is headed by; a member's label may be its place (`Card 3 of 20`). */
  const headOf = (m: Element): string => {
    const of = (t: string | null) => words(clip(t).replace(/[([]\s*[\d.,+]+\s*[)\]]/g, ''));
    const h = headingIn(m);
    const head = h ? words(nameIn(h)) : '';
    return isMember(m) ? head : of(labelledBy(m)) || head || of(m.getAttribute('aria-label'));
  };
  const ownText = (e: Element) =>
    clip([...e.childNodes].map((n) => (n.nodeType === 3 ? n.nodeValue : '')).join(' '));
  const ownWords = (e: Element) => words(ownText(e));
  /** The words at a spot of one, by the way down to it. */
  const tellsAt = (m: Element, way: string): string => {
    const e = walk(m, way);
    return e ? ownWords(e) : '';
  };
  /** The words of a member in reading order, each with its way and its kind: 0 words, 1 figures alone, 2 a button's. */
  const wordsOf = (m: Element) =>
    remember(m, 'words', rootOf(m), () => {
      const out: { at: string; kind: number }[] = [];
      let n = 0;
      const go = (e: Element, way: string, button: boolean) => {
        if (n++ >= cfg.spotMax || /^(SCRIPT|STYLE|TEMPLATE)$/.test(up(e))) return;
        const t = ownText(e);
        let says = words(t);
        for (const c of e.childNodes)
          if (c.nodeType === 3 && says && hash(c.nodeValue!)) {
            out.push({ at: `${way}=${says}`, kind: button ? 2 : /\p{L}/u.test(t) ? 0 : 1 });
            says = '';
          } else if (c.nodeType === 1 && !isMember(c as Element)) {
            const child = c as Element;
            go(child, `${way ? `${way}/` : ''}${stepOf(child)}`, button || child.matches(BUTTON));
          }
      };
      go(m, '', false);
      return out;
    });
  /** All the words in an element, in the order they are written: each as a hash, what is written next to it after a dot. */
  const saysAll = (m: Element): string =>
    remember(m, 'says', rootOf(m), () => {
      const out: string[] = [];
      const go = (e: Node) => {
        for (const n of e.childNodes)
          if (n.nodeType === 3) out.push(words(clip(n.nodeValue)));
          else if (n.nodeType === 1 && !/^(SCRIPT|STYLE|TEMPLATE)$/.test(up(n as Element))) go(n);
      };
      go(m);
      return `.${out.filter((w) => !!w).join('.')}.`;
    });
  const hasPhrase = (m: Element, phrase: string) => saysAll(m).includes(`.${phrase}.`);
  /**
   * What one is called that has no name, and no other of its kind to be told from: the words the line named it by,
   * all its words where the line said none, and where nobody says how it was found, `free`. The first of all its
   * words is its name: one that says it still may be it, whatever became of the others.
   */
  const unnamed = (spots: { at: string; kind: number }[], led: string[] | undefined, free: Called) => {
    if (led?.length) return { says: [], led };
    const all = [0, 1].flatMap((k) => spots.filter((w) => w.kind === k)).map((w) => w.at);
    return led && all.length ? { says: all, may: all.slice(0, 1) } : free.says.length ? free : undefined;
  };
  /** Of a text at a spot of one of some of a kind, each word that no other of them says there. */
  const itsAlone = (mates: Element[], at: string): string[] => {
    const way = at.slice(0, at.indexOf('='));
    const many = remember(mates, `each ${way}`, null, () => {
      const seen = new Map<string, number>();
      for (const [t, n] of columnOf(mates, way).seen)
        for (const w of new Set(t.split('.'))) seen.set(w, (seen.get(w) ?? 0) + n);
      return seen;
    });
    return at
      .slice(at.indexOf('=') + 1)
      .split('.')
      .filter((w) => many.get(w) === 1)
      .map((w) => `${way}=${w}`);
  };
  /** How many of some of a kind say each text at a spot of them. */
  const columnOf = (mates: Element[], way: string) =>
    remember(mates, `words ${way}`, null, () => {
      const seen = new Map<string, number>();
      for (const x of mates) {
        const t = tellsAt(x, way);
        if (t) seen.set(t, (seen.get(t) ?? 0) + 1);
      }
      return { seen, apart: [...seen.values()].every((c) => c === 1) };
    });
  /** Whether one of some of a kind says a text at its spot alone. */
  const isAlone = (mates: Element[], at: string): boolean => {
    const eq = at.indexOf('=');
    return columnOf(mates, at.slice(0, eq)).seen.get(at.slice(eq + 1)) === 1;
  };
  /** How many of some of a kind are headed by each heading. */
  const headsOf = (mates: Element[]) =>
    remember(mates, 'heads', null, () => {
      const seen = new Map<string, number>();
      for (const x of mates) {
        const head = headOf(x);
        if (head) seen.set(head, (seen.get(head) ?? 0) + 1);
      }
      return seen;
    });
  /**
   * What a row, list item or card is called: its heading, else its first words, each where no other one has it; with
   * `all`, all that no other one has.
   */
  const memberCalled = (m: Element, mates: Element[], led?: string[], all?: boolean): Called | undefined => {
    const spots = wordsOf(m);
    const first = (kinds: number[], tells: (at: string) => boolean) =>
      kinds.flatMap((k) => spots.filter((w) => w.kind === k)).find((w) => tells(w.at))?.at;
    if (mates.length > cfg.groupMax) return undefined;
    const head = headOf(m);
    if (head && headsOf(mates).get(head) === 1) return { says: [`h=${head}`] };
    const column = (at: string) => columnOf(mates, at.slice(0, at.indexOf('=')));
    // The first words of a column that tells every one from every other, else the first no other one has; a button's
    // only where nothing else of it tells it.
    const tells = (kinds: number[]) =>
      first(kinds, (w) => column(w).apart) ?? first(kinds, (w) => isAlone(mates, w));
    const at = tells([0, 1]) ?? tells([2]);
    const says = at === undefined ? [] : [at];
    if (mates.length < 2) return unnamed(spots, led, { says });
    const alone = all ? spots.filter((w) => w.kind < 2 && isAlone(mates, w.at)).map((w) => w.at) : [];
    if (alone.length) return { says: alone };
    // Where the words the line named it by tell every one apart too, nothing says which of the two is its name, and
    // where it said a place alone, nor does it of any such words.
    const named = (at: string) => led?.some((p) => `.${at.slice(at.indexOf('=') + 1)}.`.includes(`.${p}.`));
    const said = spots.filter((w) => (led?.length ? w.kind < 2 && named(w.at) : led && !w.kind));
    const more = (led?.length ? said.slice(0, 1) : said).filter((w) => w.at !== at && column(w.at).apart);
    if (at !== undefined) says.push(...more.map((w) => w.at));
    // Its name by each word that no other has, for a count may stand in it; the rest whole.
    const may = says.flatMap((w, i) => {
      const its = itsAlone(mates, w);
      return i && its.length ? [w] : its;
    });
    if (!says.length) return undefined;
    const name = first([0, 1], () => true);
    if (name === undefined || isAlone(mates, name)) return { says, may };
    const its = spots.filter((w) => w.kind < 2 && itsAlone(mates, w.at).length).map((w) => w.at);
    const left = its.some((w) => !says.includes(w));
    const shared = left
      ? { at: name, with: its }
      : { at: name, with: [], all: sayingAll(mates, name), whole: wholeOf(m) };
    return { says, may, shared };
  };
  /** All that one says, as one hash: two alike say the same. */
  const wholeOf = (m: Element): string => hash(readsAs(m));
  /** What each of some of a kind says in all that says a text at its spot, and how many say so. */
  const sayingAll = (mates: Element[], at: string): ReadonlyMap<string, number> =>
    remember(mates, `all ${at}`, null, () => {
      const [way, text] = [at.slice(0, at.indexOf('=')), at.slice(at.indexOf('=') + 1)];
      const seen = new Map<string, number>();
      for (const x of mates)
        if (tellsAt(x, way) === text) seen.set(wholeOf(x), (seen.get(wholeOf(x)) ?? 0) + 1);
      return seen;
    });
  /** Whether one that is called something else by now may be what was called so: `mates` are those like it now. */
  const mayBeCalled = (e: Element, { may, shared }: Called, mates: Element[]): boolean => {
    const says = (at: string) => isSaid(e, { says: [at] });
    if (may?.some(says)) return true;
    if (!shared || !says(shared.at)) return false;
    const { all: then, whole } = shared;
    if (!then) return shared.with.some(says);
    const now = sayingAll(mates, shared.at);
    const count = (l: ReadonlyMap<string, number>) => [...l.values()].reduce((n, x) => n + x, 0);
    const is = wholeOf(e);
    return count(now) >= count(then) && (now.get(is) ?? 0) > (then.get(is) ?? 0) - (is === whole ? 1 : 0);
  };
  /** The boxes with no name that are like this one: of its kind and its class, none of them in another. */
  const likeBox = (box: Element): Element[] =>
    remember(box, 'like', rootOf(box), () => {
      const all = ofKind(rootOf(box), kindOf(box, true));
      if (all.length > cfg.groupMax) return [box];
      const cls = box.getAttribute('class');
      return all.filter(
        (e) => e === box || (e.getAttribute('class') === cls && !e.contains(box) && !box.contains(e)),
      );
    });
  const boxCalled = (box: Element, led?: string[]): Called | undefined => {
    const head = headOf(box);
    const heads = head ? [`h=${head}`] : [];
    if (!box.matches(DIALOG) && head) return { says: heads };
    const all = wordsOf(box);
    const spots = all
      .filter((w) => w.kind < 2)
      .sort((a, b) => a.kind - b.kind)
      .map((w) => w.at);
    if (!box.matches(DIALOG)) {
      const like = likeBox(box);
      const called = like.length > 1 ? memberCalled(box, like, led) : undefined;
      return called ?? unnamed(all, led, { says: spots, any: true });
    }
    // What it asks stands under its heading, which many share ("Confirm").
    const asks = spots.find((w) => {
      const e = walk(box, w.slice(0, w.indexOf('=')))!;
      return !e.closest(HEADING);
    });
    const says = asks ? [...heads, asks] : heads;
    return says.length ? { says } : undefined;
  };
  /** What a member is called; an element in no member that is no box is called nothing. */
  const calledOf = (m: Element, isLone: boolean, mates: Element[] | null, led?: string[], all?: boolean) =>
    isLone ? (isBox(m) ? boxCalled(m, led) : undefined) : memberCalled(m, mates ?? [m], led, all);
  /**
   * The attributes of an element's own that no other on the page has. What an app's code calls each one it makes of a
   * kind (a test id, a dialog's id) is one name for many, and what a person reads is no id.
   */
  const ownOf = (e: Element): string[] =>
    e.matches(DIALOG)
      ? []
      : attrs.filter(isId).flatMap((a) => {
          const v = e.getAttribute(a);
          return v && !v.startsWith('pb-') && rootOf(e).querySelectorAll(sel(a, v)).length === 1
            ? [`${a}=${v}`]
            : [];
        });
  /** How many elements up one stands round another. */
  const far = (e: Element, box: Element): number => {
    let n = 0;
    for (let x: Element | null = e; x && x !== box; x = x.parentElement) n++;
    return n;
  };
  /** The kind a page lays itself out by, which says nothing of a box. */
  const LAYOUT = 'DIV|';
  const above = (e: Element, n: number): Element | null => {
    let x: Element | null = e;
    for (; x && n > 0; n--) x = x.parentElement;
    return x;
  };
  /** The box a line named, by how far up it is; where the page has another tree there, the nearest of its kind that says its words. */
  const boxAt = (el: Element, { up: n, kind, words: said }: LedBy[number]): Element | null => {
    const there = above(el, n);
    if (there && fits(there, kind)) return there;
    if (kind === LAYOUT && !said?.length) return null;
    for (let e = el.parentElement; e; e = e.parentElement)
      if (fits(e, kind) && (said ?? []).every((p) => hasPhrase(e, p))) return e;
    return null;
  };
  /** Whether an element has one of the attributes that say which it is (`id=cart`). */
  const hasOwn = (e: Element, own: string[]): boolean =>
    own.some((k) => e.getAttribute(k.slice(0, k.indexOf('='))) === k.slice(k.indexOf('=') + 1));
  /** Whether what one is called is still said there. */
  const isSaid = (m: Element, called: Called): boolean => {
    // Its words are all there still; others may have joined them (`Ada` that becomes `Ada, approved`).
    const reads = (at: string) => {
      const eq = at.indexOf('=');
      const e = at.startsWith('h=') ? null : walk(m, at.slice(0, eq));
      const now = (at.startsWith('h=') ? headOf(m) : e ? ownWords(e) : '').split('.');
      return at
        .slice(eq + 1)
        .split('.')
        .every((w) => now.includes(w));
    };
    if (called.led) return called.led.every((p) => hasPhrase(m, p));
    return called.any ? called.says.some(reads) : called.says.every(reads);
  };
  /** What names a field in one, or a part of it, and never says which one it is. */
  const isLabel = (e: Element) => /^(LABEL|DT|TH)$/.test(up(e)) || /[:\uff1a]$/.test(ownText(e));
  const FIELD = 'input, select, textarea, [contenteditable]';
  /** What one says that no other like it says there; nothing of a message, whose words are how things stand. */
  const toldOf = (m: Element, mates: Element[], led?: string[]): Told | undefined => {
    if (m.matches('[role="alert"], [role="status"], [role="log"], output') || mates.length > cfg.groupMax)
      return undefined;
    const says: string[] = [];
    const head = headOf(m);
    const h = head ? headingIn(m) : undefined;
    const by = h && words(nameIn(h)) === head ? h : undefined;
    if (head && headsOf(mates).get(head) === 1) says.push(`h${by ? wayDown(m, by) : ''}=${head}`);
    for (const { at, kind } of wordsOf(m)) {
      const way = at.slice(0, at.indexOf('='));
      const e = walk(m, way)!;
      if (kind === 2 || by?.contains(e) || (e !== m && e.closest('select, datalist, textarea'))) continue;
      if (mates.length > 1 && !isAlone(mates, at)) continue;
      says.push(`${isLabel(e) ? 'l' : kind ? 'f' : 't'}${at}`);
    }
    if (mates.length < 2) return { says, ...(led?.length ? { led } : {}) };
    const first = says[0] && wayOf(says[0]);
    const k = mates.indexOf(m);
    const beside = [mates[k - 1], mates[k + 1]].flatMap((x) => {
      const t = x && first !== undefined && saysAt(x, says[0]!);
      return t ? [`${first}=${t}`] : [];
    });
    return { says, ...(beside.length ? { beside } : {}) };
  };
  const wayOf = (s: string) => s.slice(1, s.indexOf('='));
  const saysAt = (m: Element, s: string) => (s[0] === 'h' ? headOf(m) : tellsAt(m, wayOf(s)));
  /** Whether a text that is gone from one gave way to a field: it is being edited there. */
  const isEdited = (m: Element, way: string): boolean => {
    let e = m;
    for (const s of way ? way.split('/') : []) {
      const c = walk(e, s);
      if (!c) break;
      e = c;
    }
    return e.matches(FIELD) || !!e.querySelector(FIELD);
  };
  /** What one says now, with what it said before where nothing stands in place of that yet (it is loading). */
  const toldStill = (m: Element, now: Told | undefined, was: Told | undefined): Told | undefined => {
    if (!now || !was) return now;
    const gone = was.says.filter((s) => !saysAt(m, s) && !isEdited(m, wayOf(s)));
    const led = now.led ?? was.led;
    return { ...now, says: [...now.says, ...gone], ...(led ? { led } : {}) };
  };
  /** Those one of a kind stands among: a row's or a card's likes, none of a dialog. */
  const likes = (m: Element): Element[] =>
    isMember(m)
      ? m.parentElement
        ? inGroup(m.parentElement, up(m))
        : [m]
      : m.matches(DIALOG)
        ? [m]
        : likeBox(m);
  /**
   * Whether the page wrote another thing into one it kept: it has another id, its heading says something else and so
   * does more of it, or all that told it does. A heading alone may follow a field, whose label stays, and a number
   * and its price may change; but what the one beside it said is that one's. While the words a line named a box by
   * stand in it, it is what the line named.
   */
  const isWrittenOver = (m: Element, was: Told | undefined, own: string[]): boolean => {
    if (!was) return false;
    if (own.length) return !hasOwn(m, own);
    const gone = was.led?.filter((p) => !hasPhrase(m, p));
    if (!was.says.length || gone?.length === 0) return false;
    const all = was.says.map((s) => ({
      kind: s[0]!,
      way: wayOf(s),
      said: s.slice(s.indexOf('=') + 1),
      now: saysAt(m, s),
    }));
    type Text = (typeof all)[number];
    const here = ({ said, now }: Text) => said.split('.').every((w) => now.split('.').includes(w));
    const stays = all.filter((t) => here(t) || (t.kind !== 'f' && hasPhrase(m, t.said)));
    const others = all.filter((t) => t.now && !stays.includes(t));
    const heading = others.some((t) => t.kind === 'h');
    if (heading && others.length > 1) return true;
    // What is left of the words the line named it by (`Order` of `Order 12`) says no more than a field's name does.
    const tells = (l: Text[]) =>
      l.some((t) => t.kind !== 'l' && !gone?.some((p) => `.${p}.`.includes(`.${t.said}.`)));
    if (!others.length || tells(stays.filter(here))) return false;
    // It stands beside others like it: they have moved up, or down, by one, or it is in another of them now. A word of
    // it that stands elsewhere in it (`Closed` of another column) says nothing against that.
    if (others.some((t) => was.beside?.includes(`${t.way}=${t.now}`))) return true;
    const [first] = all;
    const its = likes(m);
    if (first === others[0] && its.length > 1) {
      const said = first!.kind === 'h' ? headsOf(its) : columnOf(its, first!.way).seen;
      if (said.has(first!.said)) return true;
    }
    if (tells(stays)) return false;
    return others.some((t) => t.kind !== 'f') && (others.length > 1 || (heading && !stays.length));
  };
  /** Whether an element is the very one a box was, with no other thing written into it. */
  const isKept = (e: Element, s: StandsIn, still?: IsStill): boolean =>
    !!still?.(e, s) && !isWrittenOver(e, s.told, s.own);
  const isBoxOf = (e: Element, s: StandsIn, still?: IsStill): boolean =>
    isKept(e, s, still) || (fits(e, s.kind) && (!s.called || hasOwn(e, s.own) || isSaid(e, s.called)));
  /** Whether an element stands in a box: as far up as it was, or anywhere round it where its kind is no mere layout. */
  const standsIn = (m: Element, s: StandsIn, still?: IsStill): boolean => {
    const there = above(m, s.up);
    if (there && isBoxOf(there, s, still)) return true;
    for (let e = m.parentElement; e; e = e.parentElement)
      if (s.kind === LAYOUT ? isKept(e, s, still) : isBoxOf(e, s, still)) return true;
    return false;
  };
  /** What a button with no words shows, by what its picture is written with: `~` and its hash, or nothing. */
  const pictured = (e: Element): string => {
    const drawn = [...e.querySelectorAll('*')].slice(0, cfg.spotMax);
    const by = ['class', 'src', 'href', 'xlink:href', 'd', 'alt', 'title', 'aria-label', 'data-icon'];
    const mark = hash(drawn.flatMap((x) => by.map((a) => x.getAttribute(a) ?? '')).join(' '));
    return mark && `~${mark}`;
  };
  /** What stands side by side in an element, each with its tag and what it says. */
  const sideBySide = (p: Element) =>
    remember(p, 'beside', rootOf(p), () => {
      const all: { node: Node; is: string; called: boolean; words: boolean }[] = [];
      for (const node of p.childNodes) {
        const e = node.nodeType === 1 ? (node as Element) : undefined;
        if (e ? /^(SCRIPT|STYLE|TEMPLATE)$/.test(up(e)) : node.nodeType !== 3 || !hash(clip(node.nodeValue)))
          continue;
        const control = !!e && e.matches(CONTROL);
        // What holds a good part of the page is no neighbour that says anything.
        const much = !!e && !control && e.querySelectorAll('*').length > cfg.spotMax * 5;
        // What holds nothing but buttons and links is called what they are; a cell, whose links are data, its buttons.
        const inner =
          e && !control && !much
            ? [...e.querySelectorAll(CONTROL)].filter((c) => !c.parentElement!.closest(CONTROL))
            : [];
        const long = (t: string | null) => clip(t).replace(/\s/g, '').length;
        const only =
          !!e && !!inner.length && long(e.textContent) === inner.reduce((n, c) => n + long(c.textContent), 0);
        const says = much ? '' : !e ? clip(node.nodeValue) : only ? inner.map(readsAs).join(' ') : readsAs(e);
        // A text that is no longer than a label is may run together with the next one, so its words are kept apart.
        const each = e ? '' : words(says);
        const names = (c: Element) =>
          !c.matches(VALUED) && (c === e || !/^T[DH]$/.test(up(e!)) || c.matches(BUTTON));
        const called = !!e && (control ? names(e) : (only && inner.every(names)) || e.matches('label'));
        const said = e || each.length > 80 ? hash(says) : each;
        all.push({
          node,
          is: `${e ? e.tagName.toLowerCase() : '#'}:${said || (called ? pictured(e!) : '')}`,
          called,
          words: /\p{L}/u.test(says),
        });
      }
      return all;
    });
  /** What stands beside an element at each step of the way down to it. */
  const besideOf = (m: Element, el: Element): Beside[] => {
    const out: Beside[] = [];
    for (let e = el; e !== m; e = e.parentElement!) {
      const all = sideBySide(e.parentElement!);
      out.unshift({
        all: all.map((x) => x.is),
        called: all.flatMap((x, i) => (x.called ? [i] : [])),
        at: all.findIndex((x) => x.node === e),
      });
    }
    return out;
  };
  /**
   * Which of what stands side by side in an element now is the one that stood so: it, or those it may be. `label`: its
   * own label says so.
   */
  const stillBeside = (
    p: Element,
    { all: was, called, at }: Beside,
  ): { it: boolean; of: Element[]; label?: true } => {
    const now = sideBySide(p);
    type Side = (typeof now)[number];
    const it = (x: Side) => ({ it: true, of: [x.node as Element] });
    const may = (l: Side[]) => ({ it: false, of: l.map((x) => x.node as Element) });
    const me = was[at]!;
    const tag = me.slice(0, me.indexOf(':') + 1);
    const nowIs = now.map((x) => x.is);
    const count = (l: string[], is: string) => l.filter((x) => x === is).length;
    const like = (i: number) => was[i]!.startsWith(tag);
    const mine = now.filter((x) => x.is.startsWith(tag));
    const wasMine = was.flatMap((_, i) => (like(i) ? [i] : []));
    // A cell is its column's, whatever it says; one that holds only a button is told as a button is.
    if (/^t[dh]:/.test(tag) && !called.includes(at) && mine.length === wasMine.length)
      return it(mine[wasMine.indexOf(at)]!);
    const [had, has] = [count(was, me), count(nowIs, me)];
    const said = !/:(~|$)/.test(me);
    // Called by its words, which nothing else there says, then or now.
    if (said && called.includes(at) && had === 1 && has === 1) return it(now[nowIs.indexOf(me)]!);
    // The neighbours known again, each by what as many there say now as did, in their order: it stands between the
    // same two.
    const known = was.flatMap((is, i) => {
      const k = nowIs.flatMap((x, n) => (x === is ? [n] : []))[count(was.slice(0, i), is)];
      return is !== me && k !== undefined && now[k]!.words && count(was, is) === count(nowIs, is)
        ? [{ i, k, called: now[k]!.called }]
        : [];
    });
    type Known = (typeof known)[number];
    /** The nearest on each side; `crossed` where they changed places. */
    const round = (all: Known[]) => {
      const [before, after] = [all.findLast((n) => n.i < at), all.find((n) => n.i > at)];
      return { before, after, crossed: !!before && !!after && before.k > after.k };
    };
    /** What stands on one side of each of several alike: a label of each, where all of them are of one tag. */
    const labels = (l: string[], side: number) =>
      l.flatMap((is, i) => (is === me ? [l[i + side] ?? me] : []));
    const labelled = (side: -1 | 1) => {
      const all = labels(was, side);
      return !all.includes(me) && new Set(all.map((l) => l.slice(0, l.indexOf(':')))).size === 1;
    };
    // Where their labels stand on one side, what stands on the other is the label of the next one.
    const [front, behind] = said && had > 1 ? [labelled(-1), labelled(1)] : [];
    const sided = front !== behind;
    if (sided) {
      const side = front ? -1 : 1;
      const label = was[at + side]!;
      const [then, by] = [labels(was, side), labels(nowIs, side)];
      /** Whether a label is one that was: that one, or that one right beside it where two texts have run together. */
      const ends = (l: string, of: string) =>
        l === of || (front ? l.endsWith(`.${of.slice(2)}`) : l.startsWith(`${of}.`));
      const changed =
        then.some((l) => !by.some((x) => ends(x, l))) && by.some((x) => !then.some((l) => ends(x, l)));
      const its = now.filter((x, k) => x.is === me && now[k + side]?.words && ends(nowIs[k + side]!, label));
      if (its.length === 1 && count(then, label) === 1 && !changed) return { ...it(its[0]!), label: true };
      // It went with its label.
      if (has < had && !nowIs.some((x) => `.${x.slice(2)}.`.includes(`.${label.slice(2)}.`))) return may([]);
    }
    /** Of several alike, the one right beside a neighbour, where the next on its other side was no other of them. */
    const beside = ({ before, after }: { before?: Known; after?: Known }): Side | undefined => {
      // Where fewer are left and nothing says on which side they stand, it may have gone with its label.
      if (has < had && !sided) return undefined;
      const x =
        before?.i === at - 1 && was[at + 1] !== me && !(sided && behind)
          ? now[before.k + 1]
          : after?.i === at + 1 && was[at - 1] !== me && !(sided && front)
            ? now[after.k - 1]
            : undefined;
      return said && x?.is === me ? x : undefined;
    };
    let ends = round(known);
    if (ends.crossed) {
      const x = has <= had && beside(ends);
      if (x) return it(x);
      // Where data changed places, only what is called something counts.
      ends = round(known.filter((n) => n.called));
    }
    const { before, after } = ends.crossed ? {} : ends;
    const slot = mine.filter((x) => {
      const k = now.indexOf(x);
      return k > (before?.k ?? -1) && k < (after?.k ?? now.length);
    });
    const wasSlot = wasMine.filter((i) => i > (before?.i ?? -1) && i < (after?.i ?? was.length));
    /** Called what one beside it was, all of which are there still. */
    const isNeighbour = (x: Side) =>
      x.called && x.is !== me && was.includes(x.is) && count(nowIs, x.is) <= count(was, x.is);
    const there = slot.length === wasSlot.length ? slot[wasSlot.indexOf(at)] : undefined;
    if (there && !isNeighbour(there)) return it(there);
    const alike = slot.filter((x) => x.is === me);
    const wasAlike = wasSlot.filter((i) => was[i] === me).length;
    if (said && alike.length === 1 && wasAlike === 1) return it(alike[0]!);
    const next = alike.length <= wasAlike && beside({ before, after });
    if (next) return it(next);
    const left = said && alike.length ? alike : slot.filter((x) => !isNeighbour(x));
    // It may have gone past its neighbours, where as many say what it said.
    return may(left.length || has < had ? left : now.filter((x) => x.is === me));
  };
  /**
   * What stands round a button, a link or a field that is called by its words: in its member, or in no more of the page
   * than has another like it beside it (a bar, a list of tags).
   */
  const amidOf = (m: Element, el: Element, beside: Beside[], keys: string[]): Amid | undefined => {
    if (!el.matches(CONTROL) || el.matches(VALUED)) return undefined;
    let steps = beside;
    if (m === el) {
      let e = el;
      while (
        e.parentElement &&
        !/^(BODY|HTML)$/.test(up(e.parentElement)) &&
        !e.parentElement.matches(cfg.container) &&
        alike(e.parentElement, e.localName).length < 2
      )
        e = e.parentElement;
      const bar = e.parentElement;
      steps = bar && bar.childNodes.length <= cfg.spotMax * 5 ? besideOf(bar, el) : [];
    }
    if (steps.every((b) => b.all.length < 2) || steps.some((b) => b.all.length > cfg.spotMax))
      return undefined;
    const own = attrs.filter(isId).flatMap((a) => {
      const v = el.getAttribute(a);
      return v && keys.includes(`p|i:${a}=${v}`) ? [`${a}=${v}`] : [];
    });
    return { steps, own };
  };
  /** How two lists of words stand to each other: the same, two that changed places alone, or another list. */
  const swapped = (was: string[], now: string[]): 0 | 1 | 2 => {
    const [a, b, ...more] = was.flatMap((is, i) => (is === now[i] ? [] : [i]));
    if (was.length !== now.length || more.length) return 2;
    if (a === undefined) return 0;
    return b !== undefined && was[a] === now[b] && was[b] === now[a] ? 1 : 2;
  };
  /**
   * Of several of which one is the chosen one (`Chosen`, `Choose`, `Choose`), or each says how it stands (`Open`,
   * `Closed`), whether two of them only changed their words with each other, and all else there says what it said.
   */
  const onlySwapped = (now: ReturnType<typeof sideBySide>, { all: was, called }: Beside): boolean => {
    const names = now.filter((x) => x.called).map((x) => x.is);
    const labels = now.filter((x) => !x.called && x.words && was.includes(x.is)).map((x) => x.is);
    const wasNames = called.map((i) => was[i]!);
    const wasLabels = was.filter((is, i) => !called.includes(i) && labels.includes(is));
    return swapped(wasNames, names) + swapped(wasLabels, labels) === 1;
  };
  /** Whether the page drew the next one of those beside it with an element it kept: it stands there no more, or elsewhere. */
  const isNextOne = (el: Element, { steps, own }: Amid): boolean => {
    if (own.length) return !hasOwn(el, own);
    let p = above(el, steps.length);
    for (const b of p ? steps : []) {
      const now = sideBySide(p!);
      const n = now.findIndex((x) => x.node.contains(el));
      if (n < 0) return false;
      const e = now[n]!.node as Element;
      if (!stillBeside(p!, b).of.includes(e) && !onlySwapped(now, b)) return true;
      p = e;
    }
    return false;
  };
  /**
   * Whether an element says, at a step of the way down to it, what another beside it said: asked of a page by what a
   * frame of it says, where slots and shadow roots stand in another order.
   */
  const saysOthers = (el: Element, { steps }: Amid): boolean =>
    steps.some(({ all, at }, k) => {
      const e = above(el, steps.length - 1 - k);
      const is = e?.parentElement && sideBySide(e.parentElement).find((x) => x.node === e)?.is;
      return !!is && !is.endsWith(':') && is !== all[at] && all.includes(is);
    });
  /** The element of a member that stood so in it, or those that may be it. */
  const standing = (m: Element, { at, beside }: Pick<KeysTaken, 'at' | 'beside'>) => {
    if (!beside) {
      const e = walk(m, at);
      return { it: true, of: e ? [e] : [] };
    }
    let now = { it: true, of: [m] };
    for (const b of beside) {
      const each = now.of.map((e) => stillBeside(e, b));
      now = { it: now.it && each.every((x) => x.it), of: each.flatMap((x) => x.of) };
    }
    return now;
  };
  /** The group's keys: those of its box (itself or the nearest container or keyed element above it). */
  const groupKeyOf = (g: Element): GroupKey | undefined => {
    const root = rootOf(g);
    for (let box: Element | null = g; box && !/^(BODY|HTML)$/.test(up(box)); box = box.parentElement) {
      if (!((box.matches && box.matches(cfg.container)) || keyed(box) || box === g)) continue;
      const keys: string[] = [];
      for (const a of attrs) {
        const v = box.getAttribute(a);
        if (v && !v.startsWith('pb-') && root.querySelectorAll(sel(a, v)).length === 1)
          keys.push(`i:${a}=${v}`);
      }
      const head = headingOf(box, false);
      const tag = box.tagName.toLowerCase();
      const one = (named: boolean, is: string) =>
        [...root.querySelectorAll(tag)].filter((b) => headingOf(b, named) === is).length === 1;
      if (head && one(false, head)) keys.push(`t:${head}`);
      const name = headingOf(box, true);
      if (name && name !== head && one(true, name)) keys.push(`t:#${name}`);
      if (keys.length) return { keys, tag, at: wayDown(box, g) };
    }
    return undefined;
  };
  return {
    placeOf,
    kindOf,
    hash,
    readsAs,
    /** Use another trusted list or limits (a profile's): what was read is read again. */
    use(next: BookConfig) {
      cfg = next;
      attrs = attrsOf(cfg.order);
      memos = new WeakMap();
    },
    /** Words as they are looked for in an element, where all of them stand there one after the other. */
    phraseIn(el: Element, text: string): string | undefined {
      const phrase = words(clip(text));
      return phrase && hasPhrase(el, phrase) ? phrase : undefined;
    },
    /** `was`: what it said when it was last looked at; `all`: it is called by all that tells it from its like. */
    take(el: Element, led?: LedBy, was?: WasTold, all?: boolean): KeysTaken {
      const { member, at, lone: isLone } = placeOf(el);
      const kind = kindOf(member, isLone);
      const root = rootOf(member);
      // The words a line named its member by, or a box in it, are the member's; each box around it is one it stands in.
      let its: string[] | undefined;
      const around: { box: Element; said?: number; words?: string[] }[] = [];
      for (const [i, l] of (led ?? []).entries()) {
        const e = boxAt(el, l);
        if (!e || (e === el && el !== member)) continue;
        const said = l.words?.every((p) => hasPhrase(e, p)) ? l.words : undefined;
        if (member.contains(e)) its = said ?? its;
        else around.push({ box: e, said: i, words: said });
      }
      around.sort((a, b) => far(member, a.box) - far(member, b.box));
      // What stands in a box a line named is told from what stands in the others by it.
      const container = groupOf(member, isLone);
      const box = isLone ? around[0]?.box : undefined;
      const group = box && !(container && box.contains(container)) ? box : container;
      const page = ofKind(root, kind);
      const mates = group ? inGroup(group, kind) : null;
      const spots: string[] = [];
      const ids = new Set<string>();
      const queue: [Element, string][] = [[member, '']];
      for (let n = 0; queue.length && n < cfg.spotMax; n++) {
        const [e, way] = queue.shift()!;
        if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(up(e))) continue;
        if (cfg.order.includes('text')) {
          const said = readsAs(e);
          const t = hash(said);
          if (t) spots.push(`${way && !/\p{L}/u.test(said) ? 'n' : 't'}:${way}=${t}`);
          const name = e.matches(HEADING) ? hash(nameIn(e)) : t;
          if (name !== t) spots.push(`t:#${way}=${name}`);
        }
        for (const a of attrs) {
          const v = e.getAttribute(a);
          // PlayBlocks' own marks (`pb-c-n6` on a desktop pane) are not the app's.
          if (v && !v.startsWith('pb-')) spots.push(`i:${a}=${v}`);
          if (v && e === member && isId(a)) ids.add(`i:${a}=${v}`);
        }
        for (const c of e.children) queue.push([c, `${way ? `${way}/` : ''}${stepOf(c)}`]);
      }
      // The only one of its kind in its group: a key of the group alone (never of the page).
      if (cfg.order.includes('only') && mates && mates.length === 1 && mates[0] === member) spots.push('o:');
      const keys: string[] = [];
      for (const s of [...new Set(spots)]) {
        if (s === 'o:') {
          keys.push('g|o:');
          continue;
        }
        // A key is held by its member alone (an attribute inside a member nested in it is that one's).
        const onPage = holding(s, page, root, kind);
        if (onPage && onPage.length === 1 && onPage[0] === member) keys.push(`p|${s}`);
        else if (mates) {
          const inside = holding(s, mates, root, kind);
          if (inside && inside.length === 1 && inside[0] === member) keys.push(`g|${s}`);
        }
      }
      // One group's keys are the same for each of its members.
      const gk = group ? remember(group, 'keys', rootOf(group), () => groupKeyOf(group)) : undefined;
      const called = remember(member, `called ${its} ${all}`, root, () =>
        calledOf(member, isLone, mates, its, all),
      );
      const dialog = isLone && !called ? member.closest?.(DIALOG) : null;
      if (dialog && !around.some((x) => x.box === dialog)) around.push({ box: dialog });
      const standEls: Element[] = [];
      const stands = around.flatMap(({ box: e, said, words: w }): StandsIn[] => {
        const c = isMember(e)
          ? memberCalled(e, e.parentElement ? inGroup(e.parentElement, up(e)) : [e], w)
          : isBox(e)
            ? boxCalled(e, w)
            : undefined;
        if (!c) return [];
        const is = {
          kind: kindOf(e, true),
          up: far(member, e),
          own: ownOf(e),
          cls: e.getAttribute('class') ?? '',
        };
        standEls.push(e);
        const before = was?.stands.find((s) => s.kind === is.kind && s.up === is.up)?.told;
        const told = (before || led?.[said ?? -1]?.words) && toldStill(e, toldOf(e, likes(e), w), before);
        return [{ ...is, called: c, ...(said === undefined ? {} : { said }), ...(told ? { told } : {}) }];
      });
      // A box that a line named by its type alone is whichever stands there.
      const tells = !isLone || was?.told || (isBox(member) && led?.some((l) => l.up === 0 && l.words));
      const told = tells ? toldStill(member, toldOf(member, likes(member), its), was?.told) : undefined;
      const boxed = group ? standEls.indexOf(group) : -1;
      // What an app calls a dialog in its code, or a button in one, is one name for many of them.
      const named = !member.matches(DIALOG) && (called || !stands.length);
      const own = named ? keys.filter((k) => ids.has(k.slice(2))) : [];
      const beside = besideOf(member, el);
      const amid = amidOf(member, el, beside, keys);
      return {
        at,
        beside,
        kind,
        keys,
        own,
        stands,
        ...(led?.length ? { led } : {}),
        ...(called ? { called } : {}),
        ...(told ? { told } : {}),
        ...(amid ? { amid } : {}),
        ...(gk ? { group: gk } : {}),
        ...(boxed < 0 ? {} : { boxed }),
        memberEl: member,
        ...(group ? { groupEl: group } : {}),
        standEls,
        ...(isLone && amid ? { barEl: above(el, amid.steps.length)! } : {}),
      };
    },
    /**
     * Whether the page wrote another thing into what an element it kept stands in, or is: its row, or a box a line
     * named (`k`, its place among those it stood in); or drew what stood beside it with it. `still` says whether each
     * is the very one it was: an element moved into another row is that element. Without it, `was` is what a frame of
     * the page says.
     */
    isWrittenOver(el: Element, was: WasTold, still?: (e: Element, k?: number) => boolean): boolean {
      const { member } = placeOf(el);
      const own = was.own.map((k) => k.slice(k.indexOf('i:') + 2));
      if (!still || still(member)) {
        if (isWrittenOver(member, was.told, own)) return true;
        if (was.amid && (still || saysOthers(el, was.amid)) && isNextOne(el, was.amid)) return true;
      }
      return this.inOther(member, 0, was, still);
    },
    /** The same of the boxes alone, asked of what stands so many steps above the element. */
    inOther(e: Element, from: number, was: WasTold, still?: (e: Element, k?: number) => boolean): boolean {
      return was.stands.some((s, k) => {
        const box = s.told && s.up >= from && above(e, s.up - from);
        return !!box && (still ? still(box, k) : fits(box, s.kind)) && isWrittenOver(box, s.told, s.own);
      });
    },
    /**
     * Where the page drew the next one with an element it kept, which of those that stand there now is the one it
     * was, or may be it. Without that element (`bar`: what it stood in, there still), the one there that says all it
     * said, alone or beside its label: never one by its place.
     */
    nowBeside(
      el: Element | undefined,
      was: WasTold,
      still: (e: Element, k?: number) => boolean,
      bar?: Element,
    ): { it: boolean; of: Element[] } | undefined {
      const steps = was.amid?.steps ?? [];
      const top = el ? above(el, steps.length) : bar;
      const other =
        !top ||
        (el
          ? this.isWrittenOver(el, { ...was, amid: undefined }, still)
          : this.inOther(top, steps.length, was, still));
      // What has an id is told by that alone once its element has gone.
      if (other || !steps.length || (!el && was.amid!.own.length)) return undefined;
      const { it, of } = standing(top, { at: '', beside: steps });
      if (el) return { it, of: of.filter((e) => e !== el) };
      const [{ all, at }] = steps as [Beside];
      const alone = (l: string[]) => l.filter((is) => is === all[at]).length === 1;
      const told =
        stillBeside(top, steps[0]!).label || (alone(all) && alone(sideBySide(top).map((x) => x.is)));
      return it && told ? { it, of } : undefined;
    },
    /**
     * Whether a member says any of the words these keys stand for, each at its spot; true where they stand for
     * no more than the one text it is, which may say anything else at another time.
     */
    saysOf(member: Element, keys: string[]): boolean {
      const texts = keys.filter((k) => keyEntry(k) === 'text').map((k) => k.slice(4));
      const all = texts.find((t) => t.startsWith('='));
      const parts = texts.filter((t) => !t.startsWith('=') && t.slice(t.indexOf('=')) !== all);
      return (
        !parts.length ||
        parts.some((t) => spotReads(member, t.slice(0, t.indexOf('='))) === t.slice(t.indexOf('=') + 1))
      );
    },
    /**
     * Whether a member is another than the one looked for: it is called something else, or it stands in another box
     * than that one did. One with a name of its own may have moved out of its box, which is on the page still.
     */
    isOther(member: Element, was: Pick<KeysTaken, 'called' | 'stands'>, still?: IsStill): boolean {
      if (was.called && !isSaid(member, was.called)) return true;
      return was.stands.some(
        (s) =>
          !standsIn(member, s, still) &&
          (!was.called || !ofKind(rootOf(member), s.kind).some((e) => isBoxOf(e, s, still))),
      );
    },
    /**
     * Those of a member that is called something else by now that may be the one looked for all the same: it still
     * says its name, or any word that told it from its like, and so does each box it stood in, but for one whose id
     * tells it. `mates` are those of its kind there.
     */
    mayStand(
      member: Element,
      mates: Element[],
      was: Pick<KeysTaken, 'at' | 'beside' | 'called' | 'stands'>,
      still?: IsStill,
    ): Element[] {
      const { called } = was;
      if (!this.isOther(member, was, still)) return [];
      if (called && !isSaid(member, called) && !mayBeCalled(member, called, mates)) return [];
      const inIts = was.stands.every((s) => {
        if (!this.isOther(member, { called, stands: [s] }, still) || standsIn(member, s, still)) return true;
        const box = above(member, s.up);
        return !s.own.length && !!box && fits(box, s.kind) && mayBeCalled(box, s.called!, likeBox(box));
      });
      return inIts ? standing(member, was).of : [];
    },
    /** The members of a kind a group holds, or the page where there is none. */
    membersOf: (root: Document | DocumentFragment, kind: string, group: Element | null): Element[] =>
      group ? inGroup(group, kind) : ofKind(root, kind),
    /**
     * What a line said to find an element, said of it where it is now: each box it stands in by how far up it is
     * there, with those of its words that are still true of it.
     */
    ledNow(el: Element, was: Pick<KeysTaken, 'led' | 'stands'>, still?: IsStill): LedBy | undefined {
      return was.led?.flatMap((l, i) => {
        const s = was.stands.find((x) => x.said === i);
        let e = boxAt(el, l);
        if (s && !(e && isBoxOf(e, s, still))) {
          let x = el.parentElement;
          while (x && !isBoxOf(x, s, still)) x = x.parentElement;
          e = x ?? e;
        }
        if (!e) return [];
        const box = e;
        const said = l.words?.every((p) => hasPhrase(box, p));
        return [{ up: far(el, box), kind: l.kind, ...(said ? { words: l.words } : {}) }];
      });
    },
    wholeOf,
    /** Its group now: by its box's keys, in order, and the way down. */
    groupBy(root: Document | DocumentFragment, g: GroupKey | undefined): Element | null {
      if (!g) return null;
      for (const k of g.keys) {
        let box: Element | undefined;
        if (k.startsWith('i:')) {
          const eq = k.indexOf('=');
          const hits = root.querySelectorAll(sel(k.slice(2, eq), k.slice(eq + 1)));
          if (hits.length === 1) box = hits[0];
        } else {
          const named = k.startsWith('t:#');
          const hits = [...root.querySelectorAll(g.tag)].filter(
            (b) => headingOf(b, named) === k.slice(named ? 3 : 2),
          );
          if (hits.length === 1) box = hits[0];
        }
        if (box) return walk(box, g.at);
      }
      return null;
    },
    /** Its group now: each that may be the box a line named, one with its id first, or the one its box's keys give. */
    groupsBy(
      root: Document | DocumentFragment,
      was: Pick<KeysTaken, 'group' | 'stands' | 'boxed'>,
      still?: IsStill,
    ): Element[] {
      const s = was.boxed === undefined ? undefined : was.stands[was.boxed];
      const boxes = s
        ? ofKind(root, s.kind).filter(
            (e) => (e.getAttribute('class') ?? '') === s.cls && isBoxOf(e, s, still),
          )
        : [];
      const own = boxes.filter((e) => hasOwn(e, s!.own));
      if (boxes.length) return own.length ? own : boxes;
      const one = this.groupBy(root, was.group);
      return one ? [one] : [];
    },
    /**
     * For each key, the one member holding it now (keys that are gone or shared hold nothing). With
     * `within`, only its members count (where a dragged element was dropped).
     */
    holders(
      root: Document | DocumentFragment,
      keys: string[],
      kind: string,
      groups: readonly Element[],
      within?: Element,
    ): Map<string, Element> {
      const out = new Map<string, Element>();
      let page: Element[] | undefined;
      for (const k of keys) {
        const among = within
          ? [ofKind(within, kind)]
          : k[0] === 'g'
            ? groups.map((g) => inGroup(g, kind))
            : [(page ??= ofKind(root, kind))];
        const hits = new Set(
          among.flatMap((all) => {
            const its = holding(k.slice(2), all, root, kind);
            return its?.length === 1 ? its : [];
          }),
        );
        if (hits.size === 1) out.set(k, [...hits][0]!);
      }
      return out;
    },
    /**
     * What the one check reads of each candidate: its member, the wanted keys that one holds now, whether it is
     * another by now, and whether the candidate stands in it where the one looked for stood. `within` as in
     * `holders`: where it was dropped, it stands in another box than it did.
     */
    standIn(
      cands: Element[],
      root: Document | DocumentFragment,
      was: Pick<KeysTaken, 'keys' | 'kind' | 'at' | 'beside' | 'called' | 'stands'>,
      groups: readonly Element[],
      still?: IsStill,
      within?: Element,
    ): Pick<SameFacts, 'member' | 'here' | 'holds' | 'other'>[] {
      const held = this.holders(root, was.keys, was.kind, groups, within);
      const theirs = { called: was.called, stands: within ? [] : was.stands };
      const of = new Map(
        [...new Set(held.values())].map((m) => {
          const { it, of: all } = standing(m, was);
          return [m, { it, all, other: this.isOther(m, theirs, still) }];
        }),
      );
      const members = new Map<Element, number>();
      return cands.map((c) => {
        const { member } = placeOf(c);
        if (!members.has(member)) members.set(member, members.size);
        const m = of.get(member);
        return {
          member: members.get(member)!,
          holds: was.keys.filter((k) => held.get(k) === member),
          ...(m?.all.includes(c) ? { here: m.it ? ('it' as const) : ('may' as const) } : {}),
          ...(m?.other ? { other: true } : {}),
        };
      });
    },
  };
}
