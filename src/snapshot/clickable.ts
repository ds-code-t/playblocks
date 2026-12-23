// Controls nothing names. A page may make a control of any element: a click handler on a plain box
// with an icon in it, no role, no name. Chrome says where click handlers sit (`isClickable`, kept in
// the frame), so such an element has a line of its own, `clickable`, and it and any button or link
// without a name are named by a guess that says what it is guessed from: its own text, else a
// heading or text beside it, then its icon's name, then where it is. The next clue is added only
// where two would read alike, and two that still do say so.
import { meaningsOfName, withoutLibrary } from '../element-types/index.ts';
import { toldShort } from '../registry/index.ts';
import { ATTR, type Box, type SNode } from './model.ts';
import { CONTROLS, contentText, INTERACTIVE, LANDMARKS } from './roles.ts';
import { CONTAINER_SEL, MEMBER_SEL } from './same.ts';
import type { Snapshot } from './snapshot.ts';
import { cleanAttributeName, NAME_NOISE, NAME_PREFIXES } from './wordsfirst.ts';

/** A name worked out for a control that has none. */
interface Guess {
  name: string;
  /** What it is guessed from: `its text`, `the text beside it`, `its icon`, `where it is`. */
  from: string[];
  /** How many controls read alike with it, when more than one does. */
  alike?: number;
}

interface Found {
  clickables: Set<SNode>;
  guesses: Map<SNode, Guess>;
}
const found = new WeakMap<Snapshot, Found>();
const of = (snap: Snapshot): Found => {
  let f = found.get(snap);
  if (!f) {
    const clickables = findClickables(snap);
    found.set(snap, (f = { clickables, guesses: guessNames(snap, clickables) }));
  }
  return f;
};

/** Whether an element is a control only because of the click handler on it. */
export const isClickable = (snap: Snapshot, n: SNode): boolean => of(snap).clickables.has(n);

/** The name guessed for a control that has none. */
export const guessOf = (snap: Snapshot, n: SNode): Guess | undefined => of(snap).guesses.get(n);

/** The roles of parts that hold others: a handler on one listens for what is inside it. */
const HOLDERS = new Set([
  ...LANDMARKS,
  'table',
  'grid',
  'treegrid',
  'rowgroup',
  'row',
  'list',
  'listbox',
  'menu',
  'menubar',
  'tree',
  'tablist',
  'tabpanel',
  'toolbar',
  'group',
  'radiogroup',
  'document',
]);
/** A control's name is at most this long: its line shows no more. */
export const NAME_LENGTH = 80;
/** A value beside it, and a name in a list, at most this long. */
export const VALUE_LENGTH = 60;
/** Words as a line shows them: one too long is cut and ends with `…`, so it is not taken for the whole. */
export const shortened = (words: string, most = NAME_LENGTH): string =>
  words.length > most ? `${words.slice(0, most).replace(/[\uD800-\uDBFF]$/, '')}…` : words;
/** How far above or below a control (px) a text still counts as beside it. */
const NEAR = 24;
/** A handler on something larger than this share of the window listens for the page. */
const PAGE_SHARE = 0.5;

function findClickables(snap: Snapshot): Set<SNode> {
  const out = new Set<SNode>();
  const window = Math.max(1, snap.viewport.w * snap.viewport.h);
  for (const n of snap.nodes) {
    if (!n.el.hasAttribute(ATTR.click) || INTERACTIVE.has(n.role) || HOLDERS.has(n.role)) continue;
    // Every element of an editable region counts as clicked: it is typed into, not pressed.
    if (n.el.closest('[contenteditable]:not([contenteditable="false"])')) continue;
    if (n.box && n.box.w * n.box.h > window * PAGE_SHARE) continue;
    if (snap.ancestors(n).some((a) => INTERACTIVE.has(a.role))) continue;
    out.add(n);
  }
  // The innermost one is the control; one that holds a control listens for it.
  const holds = new Set<SNode>();
  for (const n of snap.nodes)
    if (out.has(n) || INTERACTIVE.has(n.role)) for (const a of snap.ancestors(n)) holds.add(a);
  for (const n of holds) out.delete(n);
  return out;
}

const squash = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const LISTS = { prefixes: NAME_PREFIXES, noise: NAME_NOISE };

/** The name of the icon an element shows: its title or label, its symbol, its file or its class. */
function iconName(el: Element): string | undefined {
  const parts = [el, ...[...el.querySelectorAll('*')].slice(0, 12)];
  for (const e of parts) {
    const tag = e.tagName.toLowerCase();
    if (tag === 'title') return squash(e.textContent) || undefined;
    for (const a of ['aria-label', 'title', 'alt'])
      if (squash(e.getAttribute(a))) return squash(e.getAttribute(a));
  }
  const names: [string, string][] = [];
  for (const e of parts) {
    const tag = e.tagName.toLowerCase();
    for (const a of ['data-icon', 'icon', 'svgicon', 'fonticon'])
      if (e.getAttribute(a)) names.push([e.getAttribute(a)!, a]);
    const use = tag === 'use' && (e.getAttribute('href') ?? e.getAttribute('xlink:href'));
    if (use) names.push([use, 'use']);
    if (tag === 'img' && e.getAttribute('src')) names.push([e.getAttribute('src')!, 'src']);
    for (const c of (e.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)) names.push([c, 'class']);
  }
  const cleaned = names.map(([v, kind]) => [cleanAttributeName(v, kind, LISTS), kind] as const);
  // A name with a known meaning first, whatever says it; a class says an icon's name only then.
  for (const [name] of cleaned) {
    const meaning = meaningsOfName(name)[0];
    if (meaning) return meaning;
  }
  const other = cleaned.find(([name, kind]) => kind !== 'class' && withoutLibrary(name));
  return other && withoutLibrary(other[0]);
}

/** What a person reads in a control: its words, less an icon's (a drawing's title names the icon). */
function wordsIn(n: SNode): string {
  const icons = [...n.el.querySelectorAll('svg')];
  if (!icons.length) return contentText(n.el);
  const own = n.el.cloneNode(true) as Element;
  for (const svg of [...own.querySelectorAll('svg')]) svg.remove();
  return contentText(own);
}

/** A control's own text, as its name: all of it while it is short, else the heading or first text in it. */
function ownWords(snap: Snapshot, n: SNode): string | undefined {
  const all = wordsIn(n);
  if (all.length <= NAME_LENGTH) return all || undefined;
  return firstText(snap, n.el, () => true) ?? shortened(all);
}

/** How many elements of a part are looked at for a text: a larger part is no longer beside a control. */
const LOOKED_AT = 300;

/** The first heading a person sees in a part of the page, else its first short text. */
function firstText(snap: Snapshot, part: Element, takes: (n: SNode) => boolean): string | undefined {
  let first: string | undefined;
  const open = [...part.children].reverse();
  for (let i = 0; open.length && i < LOOKED_AT; i++) {
    const e = open.pop()!;
    const n = snap.byEl.get(e);
    if (!n || n.level === 'hidden' || e.tagName.toLowerCase() === 'svg') continue;
    open.push(...[...e.children].reverse());
    const own = squash([...e.childNodes].map((c) => (c.nodeType === 3 ? c.textContent : ' ')).join(''));
    if (!own || own.length > 60 || !takes(n)) continue;
    if (n.role === 'heading') return own;
    first ??= own;
  }
  return first;
}

/** Whether a text is beside a control: on its line, or close to it (a heading only above it). */
function beside(n: SNode, text: SNode): boolean {
  const [a, b] = [n.box, text.box];
  if (!a || !b) return true;
  const gap = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  return gap <= 0 || (gap <= NEAR && !(text.role === 'heading' && b.y > a.y));
}

/**
 * The heading or text beside a control: the first heading, else the first text, of the nearest part
 * around it that holds any, up to its row, list item, card or section.
 */
function textBeside(snap: Snapshot, n: SNode, clickables: Set<SNode>): string | undefined {
  // The words of another control name that one.
  const free = (t: SNode) =>
    ![t, ...snap.ancestors(t)].some((a) => a === n || INTERACTIVE.has(a.role) || clickables.has(a));
  for (let e = n.el.parentElement; e && !/^(body|html)$/i.test(e.tagName); e = e.parentElement) {
    const text = firstText(snap, e, (t) => free(t) && beside(n, t));
    if (text) return text;
    if (e.matches(MEMBER_SEL) || e.matches(CONTAINER_SEL)) return undefined;
  }
  return undefined;
}

/** Where a control is: a corner or side of the nearest named part around it, else of the page. */
function placeOf(snap: Snapshot, n: SNode): string | undefined {
  if (!n.box) return undefined;
  const around = snap
    .ancestors(n)
    .find((a) => a.box && a.name && (HOLDERS.has(a.role) || a.role === 'article'));
  const b: Box = around?.box ?? snap.viewport;
  const third = (at: number, start: number, size: number, words: [string, string, string]) =>
    words[Math.min(2, Math.max(0, Math.floor(((at - start) / Math.max(1, size)) * 3)))]!;
  const y = third(n.box.y + n.box.h / 2, b.y, b.h, ['top', 'middle', 'bottom']);
  const x = third(n.box.x + n.box.w / 2, b.x, b.w, ['left', 'centre', 'right']);
  return `${y} ${x} of ${around ? `the ${toldShort(around.name, 40)} ${around.role}` : 'the page'}`;
}

function guessNames(snap: Snapshot, clickables: Set<SNode>): Map<SNode, Guess> {
  const nameless = snap.nodes.filter(
    (n) =>
      n.level !== 'hidden' &&
      !n.name &&
      (clickables.has(n) || (INTERACTIVE.has(n.role) && !CONTROLS.has(n.role) && !n.value)),
  );
  const clues: [string, (n: SNode) => string | undefined][] = [
    ['its text', (n) => ownWords(snap, n)],
    ['the text beside it', (n) => textBeside(snap, n, clickables)],
    ['its icon', (n) => iconName(n.el)],
    ['where it is', (n) => placeOf(snap, n)],
  ];
  const guesses = new Map<SNode, Guess>();
  /** The controls a clue is asked of: at first all, then those that read alike. */
  let open = nameless;
  for (const [from, clue] of clues) {
    for (const n of open) {
      const words = clue(n);
      const had = guesses.get(n);
      if (words && !had?.name.split(', ').includes(words))
        guesses.set(n, { name: had ? `${had.name}, ${words}` : words, from: [...(had?.from ?? []), from] });
    }
    const said = new Map<string, number>();
    for (const g of guesses.values()) said.set(g.name, (said.get(g.name) ?? 0) + 1);
    // Its own text is its name: two with the same text are told apart as two buttons of one name are.
    open = nameless.filter((n) => {
      const g = guesses.get(n);
      return !g || (g.from[0] !== 'its text' && said.get(g.name)! > 1);
    });
  }
  const said = new Map<string, number>();
  for (const g of guesses.values()) said.set(g.name, (said.get(g.name) ?? 0) + 1);
  for (const g of guesses.values()) if (said.get(g.name)! > 1) g.alike = said.get(g.name);
  return guesses;
}
