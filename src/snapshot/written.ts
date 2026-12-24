// A kept page as its page wrote it. The markup holds what is drawn, where it is drawn: a `<style>` between
// two rows is left out, and what a page gives to a component stands where the component's slot shows it. A
// selector counts otherwise, over every element the page wrote, where the page wrote it. So an element whose
// own children are others than those that stand in it says so in a mark (`ATTR.wrote`), and this puts them
// back for whoever asks a selector. A page with no such mark is asked as it stands, at no cost.
import { KEPT_LETTERS, PbError } from '../registry/index.ts';
import type { HeldRead } from './held.ts';
import { ATTR } from './model.ts';

/** An element the markup leaves out: its tag and its attributes, each with its value; `true` is one of more than `LEFT_LETTERS`, and none one that is not kept. */
type LeftOut = [tag: string, attributes?: Record<string, string | true | null>];
/** So many letters of a value are kept at most of an element that is left out. */
export const LEFT_LETTERS = 100;

/** What `wroteIn` asks of a page, whatever it is read from: DevTools' reply, or the page itself. */
export interface Writes<E> {
  /** What stands in an element by its own tree: its shadow root's where it has one, a slot's own where it is given nothing. */
  inner(el: E): Iterable<E>;
  /** What the page wrote in a component, whether a slot shows it or not; undefined for what has no shadow root. */
  given(el: E): Iterable<E> | undefined;
  /** Whether words were written in it, a blank too, whether they show or not: right in a component, or as a slot's own. */
  words(el: E): boolean;
  /** How an element stands in the markup: `kept`, `out` of it, a `slot` (which is what it shows), or `none` of the page's. */
  kind(el: E): 'kept' | 'out' | 'slot' | 'none';
  /** The ref of one that is kept. */
  ref(el: E): string;
  said(el: E): [tag: string, attributes: Iterable<[name: string, value: string]>];
}

/**
 * The marks of an element for what the page wrote in it, none where that is what stands in it here. `wrote` has
 * the elements in their order: a number for so many of those that stand here, the ref of one that stands where a
 * slot shows it, `-` for one that is left out, with what stands in that one in brackets behind it, to the last:
 * what no slot takes is left out with all that is in it. `~` in front says that words were written there too, which
 * the markup does not tell. `root` has the same of a component's shadow root, and `wrote` is then what is written in
 * the component itself; `left` is JSON, those left out, in the order of both.
 * Every writer of a page's markup writes them by this, the one in a page too, which gets it by its text: nothing
 * outside its body is used. `holds` is given each value of those left out that no mark has, by its place in `left`.
 */
export function wroteIn<E>(
  el: E,
  page: Writes<E>,
  marks: Record<'wrote' | 'root' | 'left', string>,
  dropped: RegExp,
  most: number,
  holds?: (at: number, name: string, value: string) => void,
): [mark: string, value: string][] {
  const left: LeftOut[] = [];
  const leaves = (e: E): string => {
    const [tag, attributes] = page.said(e);
    const kept: Record<string, string | true | null> = {};
    for (const [name, value] of attributes) {
      if (dropped.test(name) || name === 'shadowrootmode') continue;
      kept[name] = /^(?:style|content|value)$/i.test(name) ? null : value.length > most || value;
      if (kept[name] !== value) holds?.(left.length, name, value);
    }
    left.push(Object.keys(kept).length ? [tag.toLowerCase(), kept] : [tag.toLowerCase()]);
    return '-';
  };
  const inside = (inner: string[]): string[] => (inner.length ? ['(', ...inner, ')'] : []);
  const words = (e: E): string[] => (page.words(e) ? ['~'] : []);
  /** What the page wrote in one that is left out, which is left out with it. */
  const unseen = (e: E): string[] => [
    ...words(e),
    ...[...(page.given(e) ?? page.inner(e))]
      .filter((k) => page.kind(k) !== 'none')
      .flatMap((k) => [leaves(k), ...inside(unseen(k))]),
  ];
  const listed = (all: Iterable<E>, elsewhere: boolean): string[] => {
    const out: string[] = [];
    let here = 0;
    const told = () => {
      if (here) out.push(String(here));
      here = 0;
    };
    for (const e of all) {
      const kind = page.kind(e);
      if (kind === 'none') continue;
      if (kind === 'kept' && !elsewhere) {
        here++;
        continue;
      }
      told();
      out.push(kind === 'kept' ? page.ref(e) : leaves(e));
      if (kind !== 'kept')
        out.push(...inside(kind === 'slot' ? [...words(e), ...listed(page.inner(e), elsewhere)] : unseen(e)));
    }
    told();
    return out;
  };
  const given = page.given(el);
  const wrote = given && [...words(el), ...listed(given, true)].join(' ');
  const inner = listed(page.inner(el), false).join(' ');
  if (wrote === undefined && !left.length) return [];
  const all: [string, string][] = [[marks.wrote, wrote ?? inner]];
  if (wrote !== undefined) all.push([marks.root, inner]);
  if (left.length) all.push([marks.left, JSON.stringify(left)]);
  return all;
}

/** A mark with other refs in it (a page laid into another). */
export const wroteAs = (mark: string, ref: (was: string) => string): string => mark.replace(/[a-z]\w*/g, ref);

/** What the parts of a frame's page are written as, since its markup stands in that of the frame's element. */
export const FRAMED = { html: 'pb-frame', head: 'pb-head', body: 'pb-body' } as const;
const AS_WRITTEN = new Map<string, string>(Object.entries(FRAMED).map(([tag, here]) => [here, tag]));

/** The tag an element was written with, in small letters: the `body` of a frame's page is one too. */
export function tagOf(el: Element): string {
  const tag = el.localName.toLowerCase();
  return tag.startsWith('pb-') ? (AS_WRITTEN.get(tag) ?? tag) : tag;
}

/** Whether an element is the root of a page: of the tab's, or of a frame's in it. */
export const isRoot = (el: Element): boolean =>
  el.localName === FRAMED.html || el === el.ownerDocument.documentElement;

/** Whether an element holds a page of its own: a frame, or an object that shows one. */
export const isFrame = (el: Element): boolean =>
  el.localName === 'iframe' || el.localName === 'frame' || el.firstElementChild?.localName === FRAMED.html;

/**
 * Whether an element holds all that the tab's page shows: its body, in a page of frames the set round them all, or
 * the root itself, where a drawing or data stands right in it.
 */
export const isBody = (el: Element): boolean => {
  const root = el.ownerDocument.documentElement;
  if (el === root) return !!el.firstElementChild && !kidsOf(el).some((k) => PART.test(k.localName));
  return (el.localName === 'body' || el.localName === 'frameset') && el.parentElement === root;
};
const PART = /^(?:head|body|frameset)$/;

/** That element of a page. */
export const bodyOf = ({ documentElement: root }: Document): Element | undefined =>
  isBody(root) ? root : kidsOf(root).find(isBody);

const NONE: readonly Element[] = [];

/** How a value that is not all here begins, without the `…` that says it goes on. */
export const beginningOf = (kept: string): string => kept.replace(/…$/, '');

/** What is asked of an attribute's value, by its signs in CSS. */
export type AskedOf = '=' | '~=' | '|=' | '^=' | '$=' | '*=';

/** More letters than this has a value whose beginning alone is kept, and one of what is left out. */
const MORE_THAN = { cut: KEPT_LETTERS, long: LEFT_LETTERS, picture: 0, there: 0 };

/**
 * An attribute a kept page has no more of than its beginning (`cut`), that it is a `long` one, what kind of file it
 * is (`picture`, one written as text: nobody asks how it goes on, but who says how one begins), or that it is
 * `there`.
 */
export class Begun {
  /** What the page keeps of it, `…` at its end. */
  readonly kept: string;
  readonly #of: keyof typeof MORE_THAN;
  readonly #why: string;
  constructor(kept: string, of: keyof typeof MORE_THAN, why: string) {
    this.kept = `${beginningOf(kept)}…`;
    this.#of = of;
    this.#why = why;
  }

  /** Whether all of it is so, by its beginning; undefined where the rest decides. */
  tells(how: AskedOf, v: string, letters = (s: string) => s): boolean | undefined {
    if (this.#of === 'there') return undefined;
    if (!v || (how === '~=' && /\s/.test(v))) return false;
    const begins = letters(beginningOf(this.kept));
    const start = how === '|=' ? `${v}-` : v;
    if (how === '=' || how === '|=' || how === '^=') {
      if (how !== '=' && begins.startsWith(start)) return true;
      if (how === '=' && v.length <= MORE_THAN[this.#of]) return false;
      return start.startsWith(begins) ? undefined : false;
    }
    if (how === '*=' && begins.includes(v)) return true;
    // Its last word may go on.
    if (how === '~=' && begins.split(/\s+/).slice(0, -1).includes(v)) return true;
    return this.#of === 'picture' ? false : undefined;
  }

  /** The same, where nothing tells it an error. */
  is(how: AskedOf, v: string, letters?: (s: string) => string): boolean {
    return this.tells(how, v, letters) ?? this.untold();
  }

  /** All of it, which nobody has: of a picture, what is kept. */
  whole(): string {
    return this.#of === 'picture' ? this.kept : this.untold();
  }

  untold(): never {
    throw new PbError('E_INPUT', this.#why);
  }
}

/** What a read holds an attribute by of one that is left out, beside those of the element whose mark has it. */
export const leftName = (at: number, name: string): string => `${at} ${name}`;

/** What the markup of a page cuts of its attributes, in full, where the page was read just now. */
const wholes = new WeakMap<Document, NonNullable<HeldRead['attributes']>>();
/** Have a page answer in full for the attributes its markup cuts, which its read holds. */
export function holdWhole(doc: Document, attributes: HeldRead['attributes']): void {
  if (attributes?.size) wholes.set(doc, attributes);
}

export class Written {
  readonly #doc: Document;
  /** The elements that stand in each, once they were asked for. */
  readonly #kids = new Map<Element, readonly Element[]>();
  /** Of those the marks speak of: what is written in one and in its shadow root, and what is given to a slot there. */
  readonly #lists = new Map<Element, (readonly Element[])[]>();
  readonly #given = new Map<Element, Element[]>();
  /** The list each of them stands in, and what it is written in. */
  readonly #in = new Map<Element, readonly Element[]>();
  readonly #by = new Map<Element, Element>();
  readonly #places = new Map<readonly Element[], Map<Element, number>>();
  /** The attributes of those left out whose value is not kept, and what is known of each. */
  readonly #untold = new Map<Element, Map<string, 'long' | 'there'>>();
  /** The ref of the element whose mark has each of those, and its place there. */
  readonly #leftAt = new Map<Element, [ref: string, at: number]>();
  /** Those left out and those components that words were written in. */
  readonly #worded = new Set<Element>();
  /** Those given to a component, which its slots show. */
  #shown: ReadonlySet<Element> = new Set();
  #roots?: readonly Element[];
  #all?: readonly Element[];
  #focusRound?: ReadonlySet<Element>;

  constructor(doc: Document) {
    this.#doc = doc;
    const marked = [...doc.querySelectorAll(`[${ATTR.wrote}]`)];
    if (marked.length) this.#putBack(doc, marked);
  }

  #putBack(doc: Document, marked: Element[]): void {
    const refsIn = (mark: string) => mark.match(/[a-z]\w*/g) ?? [];
    const named = new Set(marked.flatMap((el) => refsIn(el.getAttribute(ATTR.wrote)!)));
    const byRef = new Map<string, Element>();
    if (named.size)
      for (const el of doc.querySelectorAll(`[${ATTR.id}]`)) {
        const ref = el.getAttribute(ATTR.id)!;
        if (named.has(ref)) byRef.set(ref, el);
      }
    const elsewhere = new Set(byRef.values());
    this.#shown = elsewhere;
    for (const el of marked) {
      const left = leftBy(el);
      const ref = el.getAttribute(ATTR.id) ?? '';
      let at = 0;
      const here = kidsOf(el).filter((k) => !elsewhere.has(k));
      const putIn = (list: Element[], up: Element, tokens: string[]): void => {
        const add = (e: Element) => {
          list.push(e);
          this.#in.set(e, list);
          this.#by.set(e, up);
        };
        for (let t = tokens.shift(); t !== undefined && t !== ')'; t = tokens.shift()) {
          if (t === '~') this.#worded.add(up);
          else if (/^\d/.test(t)) for (const e of here.splice(0, Number(t))) add(e);
          else if (t === '-') add(this.#standIn(doc, left[at], [ref, at++]));
          else if (t === '(') {
            const inner: Element[] = [];
            const of = list.at(-1)!;
            putIn(inner, of, tokens);
            this.#lists.set(of, [inner]);
          } else add(byRef.get(t) ?? this.#standIn(doc));
        }
      };
      const lists = [ATTR.wrote, ATTR.root].flatMap((a) => {
        const mark = el.getAttribute(a);
        if (mark === null) return [];
        const list: Element[] = [];
        putIn(list, el, mark.match(/\w+|[-~()]/g) ?? []);
        return [list];
      });
      const rest = kidsOf(el).filter((k) => !this.#in.has(k) && !elsewhere.has(k));
      this.#lists.set(el, rest.length ? [...lists, rest] : lists);
    }
    for (const el of elsewhere) {
      const at = el.parentElement;
      if (!at || at === this.#by.get(el)) continue;
      const all = this.#given.get(at);
      if (all) all.push(el);
      else this.#given.set(at, [el]);
    }
  }

  /** What stands for an element the markup leaves out. */
  #standIn(doc: Document, [tag, attributes]: LeftOut = ['pb-left'], place?: [string, number]): Element {
    const el = doc.createElement(tag);
    const untold = new Map<string, 'long' | 'there'>();
    for (const [name, value] of Object.entries(attributes ?? {})) {
      const told = typeof value === 'string';
      el.setAttribute(name, told ? value : '');
      if (!told) untold.set(name, value ? 'long' : 'there');
    }
    if (untold.size) this.#untold.set(el, untold);
    if (untold.size && place) this.#leftAt.set(el, place);
    return el;
  }

  /** The root of each page: the tab's own, then those of the frames in it. A path from the root starts at each. */
  get roots(): readonly Element[] {
    this.#roots ??= [...this.#doc.children, ...this.#doc.querySelectorAll(FRAMED.html)];
    return this.#roots;
  }

  /** Every element that stands here, in its order. */
  get all(): readonly Element[] {
    this.#all ??= [...this.#doc.querySelectorAll('*')];
    return this.#all;
  }

  /** Whether the page stands here as it was written. */
  get asItStands(): boolean {
    return !this.#by.size;
  }

  /** Whether its markup cuts an attribute. */
  get cuts(): boolean {
    return !!this.#doc.querySelector(`[${ATTR.short}]`);
  }

  /** The elements written in an element, in lists of which each counts its own places: its own, and its shadow root's. */
  lists(el: Element): readonly (readonly Element[])[] {
    return this.#lists.get(el) ?? [this.#kidsIn(el)];
  }
  /** Those a slot shows in an element, which were written in a component round it: they count their places there. */
  given(el: Element): readonly Element[] {
    return this.#given.get(el) ?? NONE;
  }
  /** All that stands right in an element. */
  rightIn(el: Element): Element[] {
    return [...this.lists(el).flat(), ...this.given(el)];
  }
  #kidsIn(el: Element): readonly Element[] {
    let all = this.#kids.get(el);
    if (!all) this.#kids.set(el, (all = kidsOf(el)));
    return all;
  }

  /** The elements of a component's shadow root. */
  rootOf(el: Element): readonly Element[] | undefined {
    return el.hasAttribute(ATTR.root) ? this.lists(el)[1] : undefined;
  }

  /** The elements an element was written among, itself with them. */
  beside(el: Element): readonly Element[] {
    return this.#in.get(el) ?? (el.parentElement ? this.#kidsIn(el.parentElement) : [el]);
  }

  /** Those written in an element that the markup leaves out, each with what stands behind it here, none where it is the last. */
  leftIn(el: Element): [left: Element, before: Element | undefined][] {
    const all = this.lists(el)[0]!;
    return all.flatMap((e, i) =>
      e.parentElement ? [] : [[e, all.slice(i + 1).find((b) => b.parentElement === el)]],
    );
  }

  /** The place of an element among those, from 0. */
  placeOf(el: Element): number {
    const all = this.beside(el);
    if (all.length < 8) return all.indexOf(el);
    let places = this.#places.get(all);
    if (!places) this.#places.set(all, (places = new Map(all.map((e, i) => [e, i]))));
    return places.get(el) ?? -1;
  }

  /** What an element was written in: its component where it is given to one. */
  writtenIn(el: Element): Element | undefined {
    return this.#by.get(el) ?? el.parentElement ?? undefined;
  }

  /** The same in its own page or shadow root alone: none for what stands right in one of them. */
  upIn(el: Element): Element | undefined {
    if (el.localName === FRAMED.html) return undefined;
    const up = this.writtenIn(el);
    const root = up && this.rootOf(up);
    return root && this.#in.get(el) === root ? undefined : up;
  }

  /** What an element stands right in: what it was written in, and for one given to a component what draws it too. */
  around(el: Element): readonly Element[] {
    const by = this.#by.get(el);
    const at = el.parentElement;
    return by && at && by !== at && this.#shown.has(el) ? [by, at] : by || at ? [(by ?? at)!] : NONE;
  }

  /** Whether any of those an element stands in is one, the nearest asked first. */
  someRound(el: Element, is: (round: Element) => boolean): boolean {
    if (this.asItStands) {
      for (let e = el.parentElement; e; e = e.parentElement) if (is(e)) return true;
      return false;
    }
    const all = new Set(this.around(el));
    for (const e of all) {
      if (is(e)) return true;
      for (const up of this.around(e)) all.add(up);
    }
    return false;
  }

  /** All that stands in an element, each once, in the order it was written in. */
  inside(el: Element): Set<Element> {
    const all = new Set<Element>();
    const add = (at: Element) => {
      for (const e of this.rightIn(at)) {
        if (all.has(e)) continue;
        all.add(e);
        add(e);
      }
    };
    add(el);
    return all;
  }

  /** An attribute of an element, by its name in small letters: one of a drawing keeps its capitals (`viewBox`). */
  named(el: Element, name: string): string {
    if (el.hasAttribute(name) || !el.namespaceURI?.endsWith('/svg')) return name;
    return el.getAttributeNames().find((n) => n.toLowerCase() === name) ?? name;
  }

  /** Every component round the element that has the focus and stands in its shadow root: a browser has it on each of them too. */
  get focusRound(): ReadonlySet<Element> {
    if (!this.#focusRound) {
      const round = new Set<Element>();
      for (const has of this.#doc.querySelectorAll(`[${ATTR.focused}]`))
        for (let e: Element | undefined = has; e; e = this.writtenIn(e)) {
          const host = this.upIn(e) ? undefined : this.writtenIn(e);
          if (host && this.rootOf(host)) round.add(host);
        }
      this.#focusRound = round;
    }
    return this.#focusRound;
  }

  /** The value of an element's attribute, or what this page has of it; null where it has none. */
  asked(el: Element, name: string): string | Begun | null {
    // The tree's own reader puts a class together anew from its parts each time.
    const value = name === 'class' ? (el.getAttributeNode('class')?.value ?? null) : el.getAttribute(name);
    if (value === null) return null;
    const held = (ref: string, by: string) => wholes.get(this.#doc)?.get(ref)?.get(by);
    const untold = this.#untold.size ? this.#untold.get(el)?.get(name) : undefined;
    const [ref, at] = (untold && this.#leftAt.get(el)) || [];
    if (untold)
      return (
        held(ref ?? '', leftName(at ?? 0, name)) ??
        new Begun(
          '…',
          untold,
          `[${name}] of a <${el.localName}> cannot be asked of a page as it is kept: of an element nobody sees it keeps no ${untold === 'long' ? 'long value' : name}`,
        )
      );
    if (!el.getAttribute(ATTR.short)?.split(' ').includes(name)) return value;
    return (
      held(el.getAttribute(ATTR.id) ?? '', name) ??
      new Begun(
        value,
        name === 'src' ? 'picture' : 'cut',
        `cannot tell the "${name}" attribute of this <${el.localName}>: the page as it is kept has no more than its beginning`,
      )
    );
  }

  /** The value of an element's attribute, null where it has none. One this page has the beginning of cannot be told. */
  attribute(el: Element, name: string): string | null {
    const has = this.asked(el, name);
    return has instanceof Begun ? has.whole() : has;
  }

  /** Whether an element was written with nothing in it, not even a blank; what stands in a component's shadow root is not. */
  isEmpty(el: Element): boolean {
    if (this.#worded.has(el)) return false;
    return this.rootOf(el)
      ? !this.lists(el)[0]!.length
      : !el.firstChild && !this.lists(el).some((l) => l.length);
  }

  /** Whether an element stands among those the markup leaves out. */
  isLeftOut(el: Element): boolean {
    return !el.parentNode;
  }
}

/** The elements left out by an element's mark; a damaged one tells none. */
function leftBy(el: Element): LeftOut[] {
  try {
    return JSON.parse(el.getAttribute(ATTR.left) ?? '[]');
  } catch {
    return [];
  }
}

const kidsOf = (el: Element): Element[] => [...el.children];

const pages = new WeakMap<Document, Written>();

/** A kept page as its page wrote it: put together once, since a kept page does not change. */
export function writtenOf(doc: Document): Written {
  let page = pages.get(doc);
  if (!page) pages.set(doc, (page = new Written(doc)));
  return page;
}
