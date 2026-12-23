// A CSS selector, read and asked of the elements of a kept page. It says what a browser's own does of the
// page as it was written (`written.ts`): a place counts the elements the page wrote, `:has` looks from the
// element it is asked of, and what stands in it is read as it stands anywhere else. A frame's page has a root
// and a body of its own, so `body > ul` finds what stands so in the tab's page and in each frame's. What it
// does not know is refused, so that nothing is told as "none there" that was never looked for.
import { PbError } from '../registry/index.ts';
import { isRoot, tagOf, type Written } from './written.ts';

/** What a word of a moment (`:checked`) comes to, and what cannot be asked: `framecss.ts` says both. */
export interface CssWords {
  /** The selector a word stands for on a kept page, or what tells it. */
  told: Record<string, string | ((el: Element, page: Written) => boolean)>;
  /** Refuses a word, or an attribute, that a kept page does not hold. */
  refuse(word: { state: string } | { attribute: string }): void;
}

/** Whether an element is what a part of a selector asks, on a page as it was written. */
type Test = (el: Element, page: Written, from: Element | undefined) => boolean;
type Joined = ' ' | '>' | '+' | '~';
/** One element of a selector: what is asked of it, and what stands before it, joined so. */
interface Part {
  tests: Test[];
  before?: { by: Joined; part: Part };
}
/** A selector as it was read: any of these fits. */
export type Css = Part[];

/** The values of these are the same in small letters and in capitals, as HTML has it. */
const EITHER_CASE = new Set(
  (
    'accept accept-charset align alink axis bgcolor charset checked clear codetype color compact declare defer ' +
    'dir direction disabled enctype face frame hreflang http-equiv lang language link media method multiple ' +
    'nohref noresize noshade nowrap readonly rel rev rules scope scrolling selected shape target text type ' +
    'valign valuetype vlink'
  ).split(' '),
);

const NAME = /(?:\\[0-9a-f]{1,6}\s?|\\[^\n0-9a-f]|[-\w]|[^\0-\x7f])+/iy;
const SPACE = /[ \t\r\n\f]*/y;
const TEXT = /"((?:\\[\s\S]|[^"\\\n])*)"|'((?:\\[\s\S]|[^'\\\n])*)'/y;
const NTH = /^(?:(even|odd)|([+-]?\d*)n(?:\s*([+-])\s*(\d+))?|([+-]?\d+))$/i;

/** A name or a text with its escaped letters as they are. */
const plain = (s: string): string =>
  s.replace(/\\(?:([0-9a-f]{1,6})\s?|(\n)|([\s\S]))/gi, (_, code?: string, line?: string, letter?: string) =>
    code ? String.fromCodePoint(Number.parseInt(code, 16) || 0xfffd) : line ? '' : (letter ?? ''),
  );

/** What the beginning of a value tells of all of it; undefined where the rest decides. */
function toldBy(begins: string, how: string, v: string): boolean | undefined {
  if (!v || (how === '~=' && /\s/.test(v))) return false;
  if (how === '*=') return begins.includes(v) || undefined;
  // Its last word may go on.
  if (how === '~=') return begins.split(/\s+/).slice(0, -1).includes(v) || undefined;
  if (how === '$=') return undefined;
  const start = how === '|=' ? `${v}-` : v;
  if (how !== '=' && begins.startsWith(start)) return true;
  return start.startsWith(begins) ? undefined : false;
}

/** Whether what stands before an element is there, by what joins the two. */
function stands(
  { by, part }: NonNullable<Part['before']>,
  el: Element,
  page: Written,
  from: Element | undefined,
): boolean {
  const is = (e: Element | undefined): boolean => !!e && fits(part, e, page, from);
  if (by === '+') return is(page.beside(el)[page.placeOf(el) - 1]);
  if (by === '~') return page.beside(el).slice(0, page.placeOf(el)).some(is);
  return by === '>' ? page.around(el).some(is) : page.someRound(el, is);
}

/** Whether an element is what a selector's last part asks, with all that stands before it. */
function fits(part: Part, el: Element, page: Written, from?: Element): boolean {
  for (const t of part.tests) if (!t(el, page, from)) return false;
  return !part.before || stands(part.before, el, page, from);
}

/** Whether an element is what a selector finds. */
export function cssFits(css: Css, el: Element, page: Written): boolean {
  for (const p of css) if (fits(p, el, page)) return true;
  return false;
}

/** How many come before an element among those beside it, of those that count. */
const counted = (el: Element, page: Written, last: boolean, counts: (e: Element) => boolean): number => {
  const all = page.beside(el);
  const at = page.placeOf(el);
  return (last ? all.slice(at + 1) : all.slice(0, at)).filter(counts).length;
};

class Reader {
  at = 0;
  readonly css: string;
  readonly words: CssWords;
  constructor(css: string, words: CssWords) {
    this.css = css;
    this.words = words;
  }

  wrong(why: string): never {
    throw new PbError('E_INPUT', `bad CSS selector: ${why}`);
  }
  take(re: RegExp): RegExpExecArray | undefined {
    re.lastIndex = this.at;
    const m = re.exec(this.css);
    if (m) this.at = re.lastIndex;
    return m ?? undefined;
  }
  eat(s: string): boolean {
    if (!this.css.startsWith(s, this.at)) return false;
    this.at += s.length;
    return true;
  }
  space(): boolean {
    return !!this.take(SPACE)?.[0];
  }
  need(s: string): void {
    if (!this.eat(s)) this.wrong(`${s} is missing at "${this.css.slice(this.at) || 'its end'}"`);
  }
  name(of: string): string {
    const m = this.take(NAME);
    if (!m || /^-?\d/.test(m[0])) this.wrong(`no name after "${of}"`);
    return plain(m[0]);
  }

  /** Selectors with commas between them, up to the end or to the bracket that closes them; `led`: each may start with what joins it. */
  list(led?: Part): Css {
    const all: Css = [];
    for (;;) {
      all.push(this.complex(led));
      this.space();
      if (!this.eat(',')) return all;
    }
  }

  complex(led?: Part): Part {
    this.space();
    let by: Joined | undefined = led && (this.joined() ?? ' ');
    let part: Part | undefined = led;
    for (;;) {
      this.space();
      const next: Part = { tests: this.compound() };
      if (part && by) next.before = { by, part };
      part = next;
      const apart = this.space();
      by = this.joined();
      if (!by && (!apart || /^(?:[,)]|$)/.test(this.css.slice(this.at)))) return part;
      by ??= ' ';
    }
  }
  joined(): Joined | undefined {
    const c = this.css[this.at];
    if (c !== '>' && c !== '+' && c !== '~') return undefined;
    this.at++;
    return c;
  }

  /** All that is asked of one element, what is found in others last. */
  compound(): Test[] {
    const tests: Test[] = [];
    const later: Test[] = [];
    const from = this.at;
    this.eat('*|');
    if (!this.eat('*')) {
      const tag = this.take(NAME);
      if (tag) {
        if (/^-?\d/.test(tag[0])) this.wrong(`"${tag[0]}" is no element's name`);
        const name = plain(tag[0]).toLowerCase();
        tests.push((el) => tagOf(el) === name);
      }
    }
    for (;;) {
      if (this.eat('#')) {
        const id = this.name('#');
        tests.push((el, page) => page.attribute(el, 'id') === id);
      } else if (this.eat('.')) {
        const name = this.name('.');
        tests.push((el, page) => {
          const all = page.attribute(el, 'class');
          return !!all && all.includes(name) && (all === name || all.split(/\s+/).includes(name));
        });
      } else if (this.eat('[')) tests.push(this.attribute());
      else if (this.eat(':')) {
        const [test, looks] = this.state();
        (looks ? later : tests).push(test);
      } else break;
    }
    if (this.at === from)
      this.wrong(
        this.at < this.css.length ? `"${this.css.slice(this.at)}" says nothing` : 'it ends too early',
      );
    return [...tests, ...later];
  }

  attribute(): Test {
    this.space();
    this.eat('*|');
    const name = this.name('[').toLowerCase();
    this.words.refuse({ attribute: name });
    this.space();
    if (this.eat(']')) return (el) => el.hasAttribute(name);
    const how = this.take(/[~|^$*]?=/y)?.[0];
    if (!how) this.wrong(`"${this.css.slice(this.at)}" after [${name}`);
    this.space();
    const text = this.take(TEXT);
    const said = text ? plain(text[1] ?? text[2] ?? '') : this.name(`${name}${how}`);
    this.space();
    const flag = this.take(/[is](?=\s*\])/iy)?.[0].toLowerCase();
    this.space();
    this.need(']');
    const either = flag === 'i' || (!flag && EITHER_CASE.has(name));
    const letters = (s: string) => (either ? s.toLowerCase() : s);
    const v = letters(said);
    const word = !!v && !/\s/.test(v);
    const is: Record<string, (has: string) => boolean> = {
      '=': (has) => has === v,
      '~=': (has) => word && has.split(/\s+/).includes(v),
      '|=': (has) => has === v || has.startsWith(`${v}-`),
      '^=': (has) => !!v && has.startsWith(v),
      '$=': (has) => !!v && has.endsWith(v),
      '*=': (has) => !!v && has.includes(v),
    };
    return (el, page) => {
      const begins = page.beginning(el, name);
      // Where no more than its beginning is kept, that may tell it all the same; else the line stops.
      const told = begins === undefined ? undefined : toldBy(letters(begins), how, v);
      if (told !== undefined) return told;
      const has = page.attribute(el, name);
      return has !== null && is[how]!(letters(has));
    };
  }

  /** What follows a colon; `true` beside it: other elements are looked at for it. */
  state(): [Test, boolean] {
    if (this.eat(':')) this.wrong(`::${this.name('::')} is no element of the page`);
    const name = this.name(':').toLowerCase();
    this.words.refuse({ state: name });
    if (this.eat('(')) {
      const test = this.asked(name);
      this.space();
      this.need(')');
      return test;
    }
    const told = Object.hasOwn(this.words.told, name) ? this.words.told[name] : undefined;
    if (typeof told === 'function') return [told, true];
    if (told !== undefined) {
      const any = readCss(told, { told: {}, refuse: () => {} });
      return [(el, page) => cssFits(any, el, page), true];
    }
    const every = () => true;
    const like = (el: Element) => (e: Element) => tagOf(e) === tagOf(el);
    switch (name) {
      case 'root':
      case 'scope':
        return [isRoot, false];
      case 'first-child':
        return [(el, page) => page.placeOf(el) === 0, false];
      case 'last-child':
        return [(el, page) => page.placeOf(el) === page.beside(el).length - 1, false];
      case 'only-child':
        return [(el, page) => page.beside(el).length === 1, false];
      case 'first-of-type':
        return [(el, page) => !counted(el, page, false, like(el)), false];
      case 'last-of-type':
        return [(el, page) => !counted(el, page, true, like(el)), false];
      case 'only-of-type':
        return [(el, page) => page.beside(el).filter(like(el)).length === 1, false];
      case 'empty':
        return [(el, page) => page.isEmpty(el), false];
      case 'link':
      case 'any-link':
        return [(el) => /^(?:a|area)$/.test(tagOf(el)) && el.hasAttribute('href'), false];
      case 'defined':
        return [every, false];
    }
    return this.wrong(`:${name} is no word a page as it is kept is asked by`);
  }

  /** What a word with brackets asks. */
  asked(name: string): [Test, boolean] {
    switch (name) {
      case 'is':
      case 'where':
      case 'not': {
        const any = this.list();
        const is: Test = (el, page) => cssFits(any, el, page);
        return [name === 'not' ? (...a) => !is(...a) : is, true];
      }
      case 'has': {
        // What it finds hangs on the element it is asked of, by what joins the two.
        const itself: Part = { tests: [(el, _page, from) => el === from] };
        const any = this.list(itself);
        return [
          (el, page) => any.some((p) => looked(p, itself, el, page).some((e) => fits(p, e, page, el))),
          true,
        ];
      }
      case 'nth-child':
      case 'nth-last-child':
      case 'nth-of-type':
      case 'nth-last-of-type': {
        const said = this.take(/\s*([-+\w]+(?:\s*[-+]\s*\d+(?!\w))?)\s*/y)?.[1] ?? '';
        const fitsAt = placed(said) ?? this.wrong(`"${said}" is no place`);
        const last = name.includes('last');
        if (name.endsWith('type'))
          return [(el, page) => fitsAt(counted(el, page, last, (e) => tagOf(e) === tagOf(el)) + 1), true];
        const of = this.take(/of(?=\s)/iy) && this.list();
        if (!of)
          return [
            (el, page) => fitsAt(last ? page.beside(el).length - page.placeOf(el) : page.placeOf(el) + 1),
            false,
          ];
        const is = (e: Element, page: Written) => cssFits(of, e, page);
        return [(el, page) => is(el, page) && fitsAt(counted(el, page, last, (e) => is(e, page)) + 1), true];
      }
      case 'lang': {
        const asked = (this.take(/[^)]*/y)?.[0] ?? '')
          .split(',')
          .map((l) => l.replace(/["'\s]/g, '').toLowerCase());
        return [
          (el, page) => {
            let has: string | undefined;
            const says = (e: Element): boolean => {
              has = page.attribute(e, 'lang')?.toLowerCase();
              return has !== undefined;
            };
            if (!says(el)) page.someRound(el, says);
            return asked.some((l) => !!l && (has === l || !!has?.startsWith(`${l}-`)));
          },
          true,
        ];
      }
    }
    return this.wrong(`:${name}() is no word a page as it is kept is asked by`);
  }
}

/** The elements a `:has` may find by one of its selectors: those inside, or those that come after beside it and all in them. */
function looked(part: Part, itself: Part, el: Element, page: Written): Element[] {
  let first = part;
  while (first.before && first.before.part !== itself) first = first.before.part;
  const by = first.before?.by;
  if (by === '>' && first === part) return page.rightIn(el);
  if (by === ' ' || by === '>') return [...page.inside(el)];
  const after = page.beside(el).slice(page.placeOf(el) + 1);
  if (first === part) return by === '+' ? after.slice(0, 1) : after;
  return after.flatMap((e) => [e, ...page.inside(e)]);
}

/** Whether a place, the first being 1, is one that `2n+1`, `odd` or `3` says. */
function placed(said: string): ((at: number) => boolean) | undefined {
  const m = NTH.exec(said.trim());
  if (!m) return undefined;
  const [, word, n, sign, more, one] = m;
  if (one !== undefined) return (at) => at === Number(one);
  const each = word ? 2 : n === '' || n === '+' ? 1 : n === '-' ? -1 : Number(n);
  const start = word ? (word.toLowerCase() === 'odd' ? 1 : 0) : Number(`${sign ?? ''}${more ?? 0}`);
  return (at) => (each === 0 ? at === start : (at - start) / each >= 0 && (at - start) % each === 0);
}

/** A CSS selector, read. */
export function readCss(css: string, words: CssWords): Css {
  const r = new Reader(css, words);
  const all = r.list();
  if (r.at < css.length) r.wrong(`"${css.slice(r.at)}" says nothing`);
  return all;
}
