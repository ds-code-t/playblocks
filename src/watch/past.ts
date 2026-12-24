// The page as it stood at a moment, put together from what its documents kept (`stood.ts`): the markup a
// read of the page gives, with every frame's document in the element that held it, and styles in place of
// boxes. A question about the past is asked of it as a question about now is asked of a read.
//
// Between two moments most of a page stands as it did. `like` says what a question about certain words
// depends on, so a page that changed somewhere else is not asked again.
import { ATTR, SPACED, wroteAs } from '../snapshot/index.ts';
import type { HolderName } from './observer.ts';
import type { Stood, StoodPage } from './stood.ts';

/** A document of the page: one there now, or one that has gone. */
export interface PastDocument extends StoodPage {
  /** Until when it was there (ms); not said of one that still is. */
  until?: number;
  /** The element that held it: a frame's, where it could be told. */
  holder?: HolderName;
}

/** What a question hangs on: words, wherever they stand, or an element by its ref, whatever it says. */
export type Sought = string | { ref: string };

/** An element and all in it, as put together for a moment. */
interface Built {
  html: string;
  /** Its own words and those in it, letters and digits alone: all of them, and those that show. */
  all: string;
  shown: string;
  /** The words a person reads on it, as markup. */
  read: string;
  /** Where each thing sought stands: the smallest elements that say its words, or the element, with what is round them. */
  hits: Hit[][];
  /** The controls in it, as each stands: a label names one that stands elsewhere. */
  controls: string;
  /** Since when all of it has stood so. */
  newest: number;
}

/** A place where something sought stands. */
interface Hit {
  /** What stands there, and in what. */
  as: string;
  /** What stands beside it: a value beside its name belongs to it. Not told yet of the element at hand. */
  beside?: string;
  /** Since when it has stood so, its own styles unwritten. */
  since: number;
}

/** A text's letters and digits, however it is written: what two ways to write a name have in common. */
export const lettersOf = (s: string): string =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
const unescaped = (s: string): string =>
  s.replace(/&(quot|lt|gt|amp);/g, (_, n: string) => ({ quot: '"', lt: '<', gt: '>' })[n] ?? '&');

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
/** An element that shows nothing of what is in it. */
const UNSEEN = new RegExp(
  ` (?:${ATTR.display}="none"|${ATTR.hidden}="1"|${ATTR.opacity}="0"|${ATTR.clipped}="1")`,
);
/** An element of whose own words nobody sees any (in no colour, too small, out of its box); what stands in it may be seen. */
const WORDS_UNSEEN = new RegExp(` (?:${ATTR.inkless}|${ATTR.moved})="`);
/** The words its style draws before and after what stands in it, as markup. */
const [BEFORE, AFTER] = [ATTR.before, ATTR.after].map((mark) => new RegExp(` ${mark}="([^"]*)"`));
/** The marks of what the page wrote in it, where that stands elsewhere or nowhere in the markup. */
const WROTE = new RegExp(` (${ATTR.wrote}|${ATTR.root}|${ATTR.left})="([^"]*)"`, 'g');
const CONTROL =
  /^<(?:input|select|textarea|button|summary|a|option)\b| (?:role|contenteditable|aria-[a-z]+)="/;
/** Named by the words on it, which a person must be able to read. */
const PRESSED = /^<(?:button|a|summary)\b| role="(?:button|link|tab|menuitem|option|switch)"/;

export class PastPage {
  readonly #docs: { doc: PastDocument; at: number; states: Map<number, Stood[]> }[];
  /** The documents each frame's element held, by that element; under no name, those nobody can place. */
  readonly #held = new Map<string, number[]>();
  /** What is sought, and what was put together for it already, by the state it was put together from. */
  #sought: Sought[] = [];
  #built = new WeakMap<Stood, { from: Built[]; built: Built }>();

  constructor(docs: PastDocument[]) {
    const add = <K, V>(to: Map<K, V[]>, key: K, x: V) => {
      const list = to.get(key);
      if (list) list.push(x);
      else to.set(key, [x]);
    };
    this.#docs = docs.map((doc) => {
      const states = new Map<number, Stood[]>();
      let at = Infinity;
      for (const s of doc.states) {
        add(states, s.el, s);
        at = Math.min(at, s.t);
      }
      return { doc, at, states };
    });
    for (const [i, { doc }] of this.#docs.entries())
      if (!doc.top) add(this.#held, doc.holder ? `${doc.holder.doc} ${doc.holder.el}` : '', i);
  }

  /** From when on every state is known: older ones may have made room. */
  get from(): number {
    return Math.max(0, ...this.#docs.map(({ doc, at }) => (doc.from > at ? doc.from : 0)));
  }

  /** Each moment since then from which the page stood another way, the first of them the start. */
  moments(since: number): number[] {
    const out = new Set<number>([since]);
    for (const { doc } of this.#docs) {
      for (const { t, gone } of doc.states) {
        if (t > since) out.add(t);
        if (gone !== undefined && gone > since) out.add(gone);
      }
      if (doc.until !== undefined && doc.until > since) out.add(doc.until);
    }
    return [...out].filter((t) => this.#top(t) !== undefined).sort((a, b) => a - b);
  }

  /** The page's own document at a moment; none before the first one that was kept. */
  #top(t: number): number | undefined {
    const i = this.#docs.findLastIndex(({ doc, at }) => doc.top && at <= t && t < (doc.until ?? Infinity));
    return i < 0 ? undefined : i;
  }

  #state(i: number, el: number, t: number): Stood | undefined {
    return this.#docs[i]!.states.get(el)?.findLast((s) => s.t <= t && t < (s.gone ?? Infinity));
  }

  /** An element's ref in the page as it stood at any moment, by the document it stands in and its number there. */
  refOf({ doc, el }: HolderName): string | undefined {
    const i = this.#docs.findIndex((d) => d.doc.doc === doc);
    return i < 0 ? undefined : refOf(i, el);
  }

  /**
   * The last moment an element stood there: `Infinity` of one that does still, undefined where nothing that is
   * kept says that it ever did.
   */
  lastOf({ doc, el }: HolderName): number | undefined {
    const at = this.#docs.find((d) => d.doc.doc === doc);
    const last = at?.states.get(el)?.findLast((s) => s.t < (s.gone ?? Infinity));
    return last && Math.max(last.t, Math.min(last.gone ?? Infinity, at!.doc.until ?? Infinity) - 1);
  }

  /** The markup of the page as it stood at a moment. */
  at(t: number): string {
    return this.#page(t).html;
  }

  /**
   * What questions about these words and elements depend on at a moment: where all of it is the same, so is
   * their answer. `found`: whether each stands there at all; `as`: what says the words, or the element, and in
   * what; `beside`: what stands beside that; `controls`: the controls, which a label may name from elsewhere;
   * `since`: from when on it has stood so.
   */
  like(
    t: number,
    asked: Sought[],
  ): { found: boolean[]; as: string; beside: string; controls: string; since: number } {
    const sought = asked.map((x) => (typeof x === 'string' ? lettersOf(x) : x));
    if (JSON.stringify(sought) !== JSON.stringify(this.#sought)) {
      this.#sought = sought;
      this.#built = new WeakMap();
    }
    const { hits, controls } = this.#page(t);
    return {
      found: hits.map((h) => h.length > 0),
      as: JSON.stringify(hits.map((h) => h.map((x) => x.as))),
      beside: JSON.stringify(hits.map((h) => h.map((x) => x.beside))),
      controls,
      since: Math.max(...hits.flat().map((h) => h.since), -Infinity),
    };
  }

  #page(t: number): Built {
    const top = this.#top(t)!;
    // A frame of which nobody can tell where it stands counts as one of the page.
    const stray = (this.#held.get('') ?? []).flatMap((i) => this.#frame(i, t) ?? []);
    const root = this.#root(top, t);
    return stray.length && root ? this.#joined([root, ...stray]) : (root ?? this.#joined([]));
  }

  #root(i: number, t: number): Built | undefined {
    const root = this.#state(i, 0, t)?.has[0];
    return typeof root === 'number' ? this.#build(i, root, t) : undefined;
  }

  /** A frame's document at a moment, where it was there. */
  #frame(i: number, t: number): Built[] | undefined {
    const { doc, at } = this.#docs[i]!;
    if (t < at || t >= (doc.until ?? Infinity)) return undefined;
    const built = this.#root(i, t);
    return built && [built];
  }

  #joined(parts: Built[]): Built {
    return {
      html: parts.map((p) => p.html).join(''),
      all: parts.map((p) => p.all).join(''),
      shown: parts.map((p) => p.shown).join(''),
      read: parts.map((p) => p.read).join(''),
      hits: this.#sought.map((_, w) => parts.flatMap((p) => p.hits[w] ?? [])),
      controls: parts.map((p) => p.controls).join(''),
      newest: Math.max(...parts.map((p) => p.newest), -Infinity),
    };
  }

  #build(i: number, el: number, t: number): Built | undefined {
    const s = this.#state(i, el, t);
    if (!s) return undefined;
    const parts: (string | Built)[] = [];
    for (const x of s.has) {
      const part = typeof x === 'string' ? x : this.#build(i, x, t);
      if (part) parts.push(part);
    }
    for (const f of this.#held.get(`${this.#docs[i]!.doc.doc} ${el}`) ?? [])
      parts.push(...(this.#frame(f, t) ?? []));
    const inside = parts.filter((p): p is Built => typeof p !== 'string');
    const had = this.#built.get(s);
    if (had && had.from.length === inside.length && inside.every((p, k) => p === had.from[k]))
      return had.built;
    const built = this.#written(i, s, parts, inside);
    this.#built.set(s, { from: inside, built });
    return built;
  }

  #written(i: number, s: Stood, parts: (string | Built)[], inside: Built[]): Built {
    const content = parts.map((p) => (typeof p === 'string' ? p : p.html)).join('');
    const [before, after] = [BEFORE!, AFTER!].map((drawn) => drawn.exec(s.is)?.[1] ?? '');
    const words = (which: 'all' | 'shown', of = parts) =>
      [before!, ...of, after!]
        .map((p) => (typeof p === 'string' ? lettersOf(unescaped(p)) : p[which]))
        .join('');
    const seen = !UNSEEN.test(s.is);
    const legible = WORDS_UNSEEN.test(s.is) ? inside : parts;
    const all = words('all');
    const shown = seen ? words('shown', legible) : '';
    const read = seen
      ? [before && `${before} `, ...legible, after && ` ${after}`]
          .map((p) => (typeof p === 'string' ? p : p!.read))
          .join('')
      : ' ';
    // A slot shows what is in it, and is nothing of its own.
    if (!s.is) return { ...this.#joined(inside), html: content, all, shown, read };
    const tag = /^<([^\s]+)/.exec(s.is)![1]!;
    const reads =
      (PRESSED.test(s.is) && !/ aria-labelledby="/.test(s.is)) || (tag === 'input' && legible !== parts)
        ? ` data-pb-shown="${read.replace(/\s+/g, ' ').trim().replace(/"/g, '&quot;')}"`
        : '';
    const ref = refOf(i, s.el);
    // What the page wrote in it that stands elsewhere here is told by its ref, and says no words.
    let wrote = '';
    const is = !s.is.includes(ATTR.wrote)
      ? s.is
      : s.is.replace(WROTE, (_, mark: string, value: string) => {
          const inThisPage = (n: string) => refOf(i, Number(n.slice(1)));
          wrote += ` ${mark}="${mark === ATTR.wrote ? wroteAs(value, inThisPage) : value}"`;
          return '';
        });
    const html = `${is} ${ATTR.id}="${ref}"${reads}${wrote}>${content}${VOID.test(tag) ? '' : `</${tag}>`}`;
    const said = lettersOf(unescaped(is));
    /** Since when all in it has stood as it does. */
    const newest = Math.max(...inside.map((p) => p.newest), -Infinity);
    const hits = this.#sought.map((w, k) => {
      if (!w) return [];
      const under = inside.flatMap((p, j) => (p.hits[k] ?? []).map((h) => ({ h, j })));
      const here =
        typeof w === 'string'
          ? said.includes(w) || (!under.length && (all.includes(w) || shown.includes(w)))
          : w.ref === ref;
      return [
        ...(here ? [{ as: html, since: Math.max(newest, s.t, s.own ?? 0) }] : []),
        ...under.map(({ h, j }) => ({
          as: `${s.is}\n${h.as}`,
          beside: h.beside ?? [inside[j - 1], inside[j + 1]].map((p) => p?.html).join('\n'),
          since: Math.max(h.since, s.own ?? s.t),
        })),
      ];
    });
    return {
      html,
      all,
      shown,
      read: SPACED.test(tag) ? ` ${read} ` : read,
      hits,
      controls: (CONTROL.test(s.is) ? s.is : '') + inside.map((p) => p.controls).join(''),
      newest: Math.max(newest, s.t, s.own ?? 0),
    };
  }
}

/**
 * An element's ref in the page as it stood: none that a read of the page gives, since what holds an
 * element would take the one of the same number for it.
 */
const refOf = (doc: number, el: number): string => `n${(doc + 1) * 1e10 + el}`;
