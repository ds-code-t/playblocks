// The words a person reads on a page as it was kept: those of what is drawn (`drawn`, the rule a check
// asks), never its markup's: a closed dialog, a closed list's options and what only a screen reader
// says are in the page and nobody saw them. What a field holds, its placeholder and a button's label
// are read too, and so is what a style draws beside them (`stylewords.ts`). The run record keeps them with
// each page it keeps (`src/records/screen.ts`). And the words a person reads in one element, each way a
// step may write them, which a Text is called by.
import { drawn } from '../element-types/index.ts';
import { calledBy } from './besides.ts';
import { IdBook } from './ids.ts';
import { ATTR, type SNode } from './model.ts';
import { contentText, INTERACTIVE, nameShort, NO_PROMPT, norm, shut, SPACED } from './roles.ts';
import type { Snapshot } from './snapshot.ts';
import { drawnInto, styleWords, wordsUnseen } from './stylewords.ts';

/** What a person reads on a page. */
export interface PageWords {
  /** In the window. */
  text: string;
  /** Out of the window, with only scrolling between; none when all of it is in the window. */
  beyond?: string;
}

/** Fields whose value is no words: ticked, dragged or picked. */
const NO_WORDS = /^(checkbox|radio|range|color|file|image|hidden)$/;

/** Whether an element is a password box of an app, which says to nobody what stands in it. */
export const isUntold = (n: SNode): boolean => !!n.secret && n.el.hasAttribute(ATTR.path);

/**
 * Whether what stands in a field is drawn as dots, which tell nobody what it is: a password box, an app's too, and
 * one whose style draws it so.
 */
export const showsDots = (n: SNode): boolean =>
  isUntold(n) ||
  n.el.hasAttribute(ATTR.dots) ||
  (n.tag === 'input' && (n.el.getAttribute('type') ?? '').toLowerCase() === 'password');

/** What a field or a button that is an input shows, `value` standing in it; undefined for what is no such control. */
export function fieldWords(n: SNode, value = n.value): string | undefined {
  if (n.tag !== 'input' && n.tag !== 'textarea' && n.tag !== 'select') return undefined;
  const type = n.tag === 'input' ? (n.el.getAttribute('type') ?? 'text').toLowerCase() : '';
  if (NO_WORDS.test(type)) return '';
  if (/^(submit|button|reset)$/.test(type)) return n.name;
  if (value) return showsDots(n) ? '' : value;
  if (NO_PROMPT.test(type)) return '';
  return n.el.getAttribute(ATTR.words) ?? n.el.getAttribute('placeholder') ?? '';
}

/**
 * Whether two elements that follow each other with no text between read as two words: a control beside
 * anything does, and so do two that are drawn with a gap or on two lines.
 */
function readApart(a: SNode | undefined, b: SNode | undefined): boolean {
  if (!a || !b) return false;
  if (INTERACTIVE.has(a.role) || INTERACTIVE.has(b.role)) return true;
  if (!a.box || !b.box) return false;
  return b.box.x - (a.box.x + a.box.w) > 1 || b.box.y >= a.box.y + a.box.h / 2;
}

/** The words of a page (or an app's window) that a person sees, in the order they stand in it. */
export function pageWords(snap: Snapshot): PageWords {
  const said = { text: '', beyond: '' };
  const add = (n: SNode, words: string) => {
    said[n.level === 'visible' ? 'text' : 'beyond'] += words;
  };
  const apart = () => {
    said.text += ' ';
    said.beyond += ' ';
  };
  const walk = (el: Element) => {
    const n = snap.byEl.get(el);
    if (!n) return;
    const shows = drawn(n);
    const spaced = SPACED.test(n.tag);
    if (spaced) apart();
    // What a drop-down the page draws shows is read where it is drawn, not once more in its text box. Any other
    // field says all that stands in it, and a secret its mask alone.
    const field = !shows
      ? undefined
      : n.list && n.tag === 'input'
        ? ''
        : fieldWords(n, n.secret ? n.value : snap.heldValue(n));
    const style = shows ? styleWords(el) : undefined;
    if (style) add(n, style.before);
    if (field !== undefined) add(n, ` ${field} `);
    // An app's control says its name where it holds no text; a page's label for a screen reader is not seen.
    else if (shows && snap.file.kind === 'desktop' && !norm(el.textContent)) add(n, ` ${n.name} `);
    if (n.tag !== 'textarea')
      for (let c = el.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 1) {
          const before = c.previousSibling?.nodeType === 1 ? (c.previousSibling as Element) : undefined;
          if (before && readApart(snap.byEl.get(before), snap.byEl.get(c as Element))) apart();
          walk(c as Element);
        } else if (c.nodeType === 3 && shows && n.tag !== 'select' && !wordsUnseen(el) && !shut(el))
          add(n, (c as Text).data);
      }
    if (style) add(n, style.after);
    if (spaced) apart();
  };
  walk(snap.root);
  const [text, beyond] = [norm(said.text), norm(said.beyond)];
  return { text, ...(beyond ? { beyond } : {}) };
}

/** Whether a person must open, hover or select something to see an element (scrolling to it, a cover and the window's size aside). */
export const behind = (n: SNode): boolean =>
  n.level === 'reachable' &&
  !!n.reveal?.some(
    (r) => r.action === 'hover' || r.action === 'expand' || r.action === 'open' || r.action === 'select',
  );

/** Whether an element shows now, at most further down or under something: nothing need be opened to see it. */
export const showsNow = (n: SNode): boolean => n.level !== 'hidden' && !behind(n);

/** A piece of the words in an element, with whether it stands apart from the one before it, and whether a style draws it. */
interface Piece {
  words: string;
  apart: boolean;
  drawn: boolean;
}

/**
 * The words a person reads in an element, piece by piece, less what stands in parts no one can see (hidden, or,
 * where the element itself shows, in what is still to be opened: the items of a menu), or in one of `without`.
 */
function piecesOf(snap: Snapshot, el: Element, without?: string): Piece[] {
  const pieces: Piece[] = [];
  let apart = false;
  const add = (words: string, drawn: boolean) => {
    if (!words) return;
    pieces.push({ words, apart, drawn });
    apart = false;
  };
  const itself = snap.byEl.get(el);
  const closed = !!itself && behind(itself);
  const walk = (e: Element, around: boolean) => {
    const own = snap.byEl.get(e);
    const hidden = own ? !(closed ? own.level !== 'hidden' : showsNow(own)) : around;
    const style = hidden ? undefined : styleWords(e);
    const words = !hidden && !wordsUnseen(e) && (closed || !shut(e));
    add(style?.before ?? '', true);
    for (let c = e.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 && words) add((c as Text).data, false);
      if (c.nodeType !== 1) continue;
      const before = c.previousSibling?.nodeType === 1 ? (c.previousSibling as Element) : undefined;
      const spaced = SPACED.test((c as Element).localName);
      apart ||= spaced || (!!before && readApart(snap.byEl.get(before), snap.byEl.get(c as Element)));
      if (without && (c as Element).matches(without)) apart = true;
      else walk(c as Element, hidden);
      apart ||= spaced;
    }
    add(style?.after ?? '', true);
  };
  walk(el, false);
  return pieces;
}

const joined = (pieces: Piece[]): string =>
  pieces.map((p, i) => (i && p.apart ? ' ' : '') + p.words).join('');

/** The words of its own that a person reads in an element, less those in one of `without` (a field in its label). */
export const wordsRead = (snap: Snapshot, el: Element, without?: string): string =>
  norm(joined(piecesOf(snap, el, without).filter((p) => !p.drawn)));

/** What stands in a label and is none of its words: the control it is wrapped round, or beside. */
export const IN_LABEL = 'input, select, textarea, button, [role=combobox], [role=listbox]';

/**
 * What an element is called, less what stands in its name where nobody sees it: a name made of the words in
 * it (`Delete`, and `order 5` for a screen reader) is those a person reads there. One nobody reads is its name.
 */
export const calledWithout = (snap: Snapshot, n: SNode): string =>
  (n.name && nameShort(contentText(n.el)) === n.name && wordsRead(snap, n.el)) || n.name;

/** What `readings` gave, of an element and of what it is asked without. */
const READ = new WeakMap<Snapshot, Map<string | undefined, Map<Element, string[]>>>();

/**
 * What a person reads in an element, less what stands in parts no one can see (`piecesOf`), each way a step may
 * write it: its pieces apart, or those that touch as one word (`Sek<b>ret</b>`); with the words its styles draw
 * in it and without them (`City *` and `City`); and what its own style draws, alone (`3 new`).
 */
export function readings(snap: Snapshot, el: Element, without?: string): string[] {
  const all = READ.get(snap) ?? new Map<string | undefined, Map<Element, string[]>>();
  READ.set(snap, all);
  const known = all.get(without) ?? new Map<Element, string[]>();
  all.set(without, known);
  let read = known.get(el);
  if (read) return read;
  const pieces = piecesOf(snap, el, without);
  const own = pieces.filter((p) => !p.drawn);
  const ways = own.length < pieces.length ? [own, pieces] : [own];
  const { before, after } =
    snap.byEl.get(el)?.level === 'hidden' ? { before: '', after: '' } : styleWords(el);
  const said = [...ways.flatMap((all) => [all.map((p) => p.words).join(' '), joined(all)]), before, after];
  read = [...new Set(said.map(norm))].filter((f, i) => f || !i);
  known.set(el, read);
  return read;
}

/** Of a page, each element that styles draw words in, or in one it holds, and how those asked for are read. */
const DRAWN = new WeakMap<Snapshot, { into: Set<Element>; read: Map<Element, string> }>();

/**
 * What a person reads in an element with the words its styles draw beside its own, in it or in what it holds
 * (`42 kg`); undefined where they draw none.
 */
export function readWithDrawn(snap: Snapshot, el: Element): string | undefined {
  let page = DRAWN.get(snap);
  if (!page) {
    page = { into: new Set(), read: new Map() };
    for (const drawn of drawnInto(snap.doc))
      for (let e: Element | null = drawn; e && !page.into.has(e); e = e.parentElement) page.into.add(e);
    DRAWN.set(snap, page);
  }
  if (!page.into.has(el)) return undefined;
  let read = page.read.get(el);
  if (read === undefined) {
    read = norm(joined(piecesOf(snap, el)));
    page.read.set(el, read);
  }
  return read || undefined;
}

/** A label without the star of a field that is needed, on either side of its words, and without its colon. */
const starless = (words: string): string => calledBy(words).replace(/^[\s*]+/, '');

/** The ids of a page, each found in one walk of it. */
const IDS = new WeakMap<Snapshot, IdBook>();

/**
 * Each way a step may write what a person reads as a control's label (`Email *`, whoever draws the star: the page,
 * apart from the words or not, or a style): its label, or all the texts the page names it by, one after the other
 * (`Bread Qty`) and each alone. Of words that only stand near it, those that call it, with their star.
 */
export function labelReadings(snap: Snapshot, n: SNode): string[] {
  const label = n.label && n.label.ref !== n.ref ? snap.byRef.get(n.label.ref)?.el : undefined;
  const ids = (n.el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  if (!label && !ids.length) return [];
  const book = IDS.get(snap) ?? new IdBook(snap.doc);
  IDS.set(snap, book);
  const naming = ids.map((id) => book.byId(n.el, id)).filter((l): l is Element => !!l && !n.el.contains(l));
  const ways = (naming.length ? naming : label ? [label] : []).map((l) => readings(snap, l, IN_LABEL));
  if (n.label?.near) return ways.flat().filter((f) => starless(f) === starless(n.label!.text));
  return [
    ways
      .map(([words]) => words)
      .filter(Boolean)
      .join(' '),
    ...ways.flat(),
  ];
}
