// The change feed: the one place that knows whether, where and how a page changed. Everything that
// asks ("is the page as it was?", "what showed since the last step?", "what did the person do?")
// asks the feed; nothing else puts an observer or a listener for changes into a page.
//
// From outside, with no script in the tab: Chrome's layout and style counters, the scroll, the
// window size and the address. They move for a text change, a new row, typing, a tick, a toast, a
// menu opened by hover and a value set by a script. An animation drawn by the compositor alone
// moves none of them, so whoever reuses a read also caps its age, and the stamp says beside them what
// turns by itself (`turning.ts`).
//
// One observer, as an isolated script, where something needs what cannot be read from outside: what
// was on show between two moments, the person's trusted input, and every change of the document
// and its shadow roots counted exactly (an attribute nothing draws moves no counter of
// Chrome's): a stamp with it is exact. A closed shadow root no script finds by itself: a read of the
// page lists it, and hands it over (`newRoots`). A page carries it only
// once a part of it is kept. Which form of it a browser gets is the source registry's answer
// (src/snapshot/sources.ts): an isolated script in Chrome, the same script in the page elsewhere.
//
// A desktop feeds the same interface from its accessibility service's change events.
import { randomBytes } from 'node:crypto';
import type { CDPSession, Frame, Page } from '@playwright/test';
import {
  ADDRESS_ATTRIBUTE,
  attributeKept,
  BUTTON_INPUT,
  clipsAll,
  contentWords,
  holdsFixed,
  inksOf,
  isSecretField,
  type SecretFieldDef,
  secretFields,
  strengthOf,
  WHOLE_ATTRIBUTE,
} from '../driver/index.ts';
import { keptSessions, own } from '../own/index.ts';
import { betweenWords, cutBy, KEPT_LETTERS, LONGEST_KEPT } from '../registry/index.ts';
import {
  ATTR,
  DROPPED_ATTRIBUTE,
  FRAMED,
  ID_SCOPED,
  LEFT_LETTERS,
  pickSources,
  SCOPE_ATTR,
  wroteIn,
  THRESHOLDS,
} from '../snapshot/index.ts';
import { countSent, followAsks } from './asks.ts';
import { masked, masker, type Typing } from './masker.ts';
import {
  type ChangeEntry,
  type FeedParts,
  feedObserver,
  type HolderName,
  type KeptEntry,
  type KeptLog,
  type LeftLog,
  type ObserverApi,
  type ObserverConfig,
  type PlacedEntry,
  type Trail,
  type TurnRow,
} from './observer.ts';
import { ALWAYS, seenIn, type Spans, spansOf, type Turn } from './onshow.ts';
import { type PastDocument, PastPage } from './past.ts';
import { type Stood, stoodKeeper, type StoodPage } from './stood.ts';
import type { Turning, Turns } from './turning.ts';
import { IsolatedWorld, type WorldAt } from './world.ts';

/** What "is it as it was?" compares: two equal stamps of one page, nothing changed between them. */
export interface FeedStamp {
  /** Anything a person could see differently: the address, scroll, window size and every change. */
  any: string;
  /** The page's content only: a focus or a pointer that moved leaves it as it was. */
  content: string;
  /**
   * The observer counted every document's changes, so an attribute nothing draws moves the stamp
   * too; from outside alone only what Chrome's counters see does.
   */
  exact: boolean;
  /** Every change of the documents alone, wherever the window has scrolled to; told by an exact stamp only. */
  tree?: string;
  /** What a style moves by itself, which moves no count: told where the observer runs, by an exact stamp only. */
  turns?: Turns;
}

/** A row the observer sends up at once: the person's input, or a summary of page changes. */
interface FeedRow {
  kind: 'input' | 'dom';
  sub?: string;
  [field: string]: unknown;
}

/** One slow frame, layout shift or slow interaction. */
interface FeedPerfEntry {
  kind: 'frame' | 'shift' | 'interaction';
  at: number;
  [field: string]: unknown;
}

/** A node by DevTools' number for it, in the page's process or in that of a frame which has one. */
interface NodeAt {
  backend: number;
  frame?: Frame;
}

/** What a text is once it is in a field: so many letters typed or pasted, or the value of a field drawn in parts. */
export type WentIn = { letters: number } | { value: string };

/** The change feed of one page or one app: all a consumer can do is ask it. */
interface ChangeFeed {
  /** The page's stamp now; nothing when it cannot be told (the page is gone, the browser has no way). */
  stamp(): Promise<FeedStamp | undefined>;
  /**
   * After a read of a page that has shadow roots: those that elements were given where they stood, and the
   * closed ones it names by a node in each, are counted from now on and kept in the log. Whether there was one:
   * its changes so far went by unseen, or go on doing so where it cannot be taken up.
   */
  newRoots(read: { open: boolean; closed: readonly NodeAt[] }): Promise<boolean>;
  /** Keep a part of the observer on this page from now on: the log, the input rows, the slow frames, the count. */
  keep(part: keyof FeedParts): Promise<void>;
  /** What appeared, changed or went away since a moment, with the words round each (needs the log kept). */
  changes(since: number): Promise<PlacedEntry[]>;
  /**
   * What an element said or showed since a moment and no more (needs the log kept), each with how that element
   * stands now: none where it was taken out or hidden. With `standing`, what stood there already at that moment too.
   */
  passed(since: number, standing?: boolean): Promise<{ was: ChangeEntry; now?: ChangeEntry }[]>;
  /** How the page stood at each moment since then (needs the log kept); undefined where nobody kept it. */
  past(since: number): Promise<PastPage | undefined>;
  /**
   * An element there now, by DevTools' number for it, as the past page knows it (`PastPage.refOf`), once it is
   * gone too; undefined where nobody keeps the log.
   */
  nameOf(backend: number): Promise<HolderName | undefined>;
  /**
   * Where each of these nodes stood in every frame since a moment, for as long as it was looked at: it is from
   * now on, till nobody has asked for a second. Undefined of one that was not, or has gone.
   */
  trails(nodes: NodeAt[], since: number): Promise<(Trail | undefined)[]>;
  /**
   * Whether anything was written or scrolled on the page after a moment, or a style's move ended; true where
   * nobody counts that.
   */
  changedSince(at: number): Promise<boolean>;
  /** What scripts moved by animations of their own since a moment, over by now too: nothing says that one ended. */
  ranSince(at: number): Promise<Turning[]>;
  /** Each row the observer sends up from now on (needs the input kept); returns the way to stop. */
  onRow(fn: (row: FeedRow) => void): () => void;
  /** Slow frames, layout shifts and slow interactions so far (needs them kept). */
  perf(): Promise<FeedPerfEntry[]>;
  /**
   * Type a text into the page. Where it holds a known secret, nothing the page shows of how it
   * begins is kept: the log notes what changed once the text is whole, and no text that tells while
   * the page still answers what it asked meanwhile. `type` is told whether the text holds one.
   */
  whileTyping<T>(text: string, type: (secret: boolean) => Promise<T>): Promise<T>;
  /**
   * A text goes into a field from now on; what comes back says of the first field that had any of it whether it had
   * it whole, and whether the page has drawn it away since. Undefined where none had any.
   */
  goesIn(): Promise<(it: WentIn) => Promise<{ whole: boolean; gone: boolean } | undefined>>;
  /** Whether a text tells how a known secret typed into the page begins, however long ago. */
  tells(text: string): boolean;
  /**
   * Whether the field that has the focus holds a secret (a password's, a card number's); undefined
   * where nothing here can tell.
   */
  secretFocus(): Promise<boolean | undefined>;
}

const WORLD = 'playblocks-feed';
const NAME = '__pbFeed';
const SEND = '__pbFeedSend';
// The events another world asks the counts with: names of this process's, nothing a page can know.
const ASK = `pb-${randomBytes(8).toString('hex')}`;
const ANSWER = `pb-${randomBytes(8).toString('hex')}`;

const sourceOf = (parts: FeedParts, fields: readonly SecretFieldDef[]): string => {
  const cfg: ObserverConfig = {
    name: NAME,
    send: SEND,
    ask: ASK,
    answer: ANSWER,
    secretFields: fields,
    stood: {
      dropped: DROPPED_ATTRIBUTE.source,
      buttons: BUTTON_INPUT.source,
      scoped: ID_SCOPED.source,
      scope: SCOPE_ATTR,
      marks: ATTR,
      framed: FRAMED,
      least: THRESHOLDS.text,
      left: LEFT_LETTERS,
    },
    parts,
  };
  return `(${feedObserver.toString()})(${JSON.stringify(cfg)}, ${isSecretField.toString()}, ${masker.begins.toString()}, ${masker.repeated.toString()}, (${cutBy.toString()})(${betweenWords.toString()}), (...from) => (${stoodKeeper.toString()})(...from, ${contentWords.toString()}, ${clipsAll.toString()}, (styles) => (${inksOf.toString()})(styles, ${THRESHOLDS.opacity}, ${strengthOf.toString()}).length > 0, ${wroteIn.toString()}, ${holdsFixed.toString()}, (${attributeKept.toString()})(${WHOLE_ATTRIBUTE}, ${ADDRESS_ATTRIBUTE}, ${KEPT_LETTERS}, (v) => (${cutBy.toString()})(${betweenWords.toString()})(v, ${KEPT_LETTERS}, ${LONGEST_KEPT}))))`;
};
const ask = (call: keyof ObserverApi, arg = ''): string => `globalThis.${NAME}?.${call}(${arg})`;
/**
 * Asked of an element (one that holds a frame, one that is held) by the observer of the document it stands in: that
 * of another of the same origin can be asked of it too, and does not know it.
 */
const HOLDER = `function (el) { const e = el ?? this; return e.ownerDocument === document ? ${ask('holder', 'e')} : undefined; }`;

/** Asked of a node, as `HOLDER` is of an element: whether the closed shadow root it stands in is new to the observer. */
const CLOSED = `function () { return this.ownerDocument === document ? ${ask('closed', 'this.getRootNode()')} : undefined; }`;

/** Asked of a node, as `HOLDER` is of an element: it is looked at in each frame from now on, under this key. */
const trailOf = (key: string): string =>
  `function () { if (this.ownerDocument !== document) return; ${ask('trail', `this, ${JSON.stringify(key)}`)}; return true; }`;

/** One document with an observer: the page's own first, then each frame's. */
type Doc = WorldAt | Frame;

/**
 * For a script in another isolated world of the same tab (the selector engine): the source of a
 * function that gives a document's marks. While a mark is the same, nothing it covers changed:
 * `any` covers every change of the document's own tree, `tree` only nodes that came or went, and
 * `turn` covers this very task (for what a document's tree does not show: a shadow root's
 * insides). On a page without the feed's observer every mark lasts one task.
 */
export function feedMarksSource(): string {
  return `(() => {
  let turn = 0, queued = false, got;
  const marks = new WeakMap();
  const on = (e) => { got = e; };
  return (doc) => {
    if (!queued) { queued = true; Promise.resolve().then(() => { queued = false; turn++; }); }
    let m = marks.get(doc);
    if (m && m.turn === turn) return m;
    got = undefined;
    doc.addEventListener(${JSON.stringify(ANSWER)}, on, true);
    doc.dispatchEvent(new Event(${JSON.stringify(ASK)}));
    m = got ? { turn, any: 'c' + got.loaded, tree: 'c' + got.total } : { turn, any: 't' + turn, tree: 't' + turn };
    marks.set(doc, m);
    return m;
  };
})()`;
}

class PageFeed implements ChangeFeed {
  readonly #page: Page;
  readonly #parts: FeedParts = {};
  readonly #rows = new Set<(row: FeedRow) => void>();
  /** Chrome's own session for the counters; nothing where the browser has no DevTools. */
  #outside?: Promise<CDPSession | undefined>;
  /**
   * The counters' sessions: the page's, and one of each frame from another site, which runs in a
   * process of its own with counters of its own; the page's cover a frame in the page's process.
   */
  readonly #counting = keptSessions((cdp) => cdp.send('Performance.enable'));
  /** The observer's world (Chrome), or 'page' where it runs in the page. */
  #world?: IsolatedWorld | 'page';
  #queue: Promise<void> = Promise.resolve();
  #navs = 0;
  /** Each text with a known secret typed into the page. */
  readonly #typings: Typing[] = [];
  /** What documents that have gone kept, by their names: what changed in them, and how they stood. */
  readonly #left = new Map<string, LeftLog>();
  readonly #stood = new Map<string, LeftPage>();
  /** The element that holds each frame's document, by the document's name, and when each such element was on show. */
  readonly #holders = new Map<string, Promise<HolderName | undefined>>();
  readonly #turns = new Map<string, Turn[]>();
  /** A number for each frame in a process of its own, whose nodes DevTools numbers anew. */
  readonly #processes = new WeakMap<Frame, number>();
  #lastProcess = 0;
  /** The nodes by which the last read named the closed shadow roots that the observers have. */
  #closed = new Set<string>();
  /** How many of them the page may still answer. */
  #unanswered = 0;
  /** What the observers go by to tell a field that holds a secret, and the definitions that brought it. */
  #fields: readonly SecretFieldDef[] = [];
  readonly #heard = new WeakSet<readonly SecretFieldDef[]>();
  #heeded: Promise<void> = Promise.resolve();

  constructor(page: Page) {
    this.#page = page;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) this.#navs++;
    });
    countSent(page);
  }

  #engine(): string | undefined {
    return this.#page.context().browser()?.browserType().name();
  }

  #counters(): Promise<CDPSession | undefined> {
    this.#outside ??= (async () => {
      const { use } = pickSources(['changed'], {
        surface: 'browser',
        engine: this.#engine(),
        level: 'outside',
      });
      return use.length ? this.#counting(this.#page) : undefined;
    })();
    return this.#outside;
  }

  /** Each frame from another site's counters, in the frames' order: what the page's counters miss. */
  async #framesDrawn(): Promise<string> {
    const main = this.#page.mainFrame();
    const frames = this.#page.frames().filter((f) => f !== main && !f.isDetached());
    if (!frames.length) return '';
    const sessions = await Promise.all(frames.map((f) => this.#counting(f)));
    const each = await Promise.all(
      sessions.map((cdp) =>
        cdp
          ?.send('Performance.getMetrics')
          .then((m) => drawnOf(m.metrics, true))
          .catch(() => 'gone'),
      ),
    );
    return each.filter((d) => d !== undefined).join(',');
  }

  stamp(): Promise<FeedStamp | undefined> {
    return own('watch', async () => {
      await this.#heed();
      return this.#stamp();
    });
  }

  /**
   * A field that the profile of who asks here calls secret is one in all the page tells, from now on:
   * blocks of two profiles may be on one page at once, and what either keeps secret is told by neither.
   */
  #heed(): Promise<void> {
    const defs = secretFields();
    if (this.#heard.has(defs)) return this.#heeded;
    this.#heard.add(defs);
    const had = new Set(this.#fields.map((d) => JSON.stringify(d)));
    const more = defs.filter((d) => !had.has(JSON.stringify(d)));
    this.#fields = [...this.#fields, ...more];
    if (more.length && this.#world) this.#heeded = this.#inTurn(() => this.#install()).catch(() => undefined);
    return this.#heeded;
  }

  async #stamp(): Promise<FeedStamp | undefined> {
    if (this.#page.isClosed()) return undefined;
    const cdp = await this.#counters();
    if (!cdp) return undefined;
    const world = this.#world instanceof IsolatedWorld ? this.#world : undefined;
    const top = world?.top();
    try {
      const [metrics, seen, frames, layout] = await Promise.all([
        cdp.send('Performance.getMetrics'),
        // The observer of every frame's document, the top one first.
        top ? Promise.all(world!.worlds().map((w) => world!.evaluate(w, ask('at')))) : undefined,
        this.#framesDrawn(),
        top ? undefined : cdp.send('Page.getLayoutMetrics'),
      ]);
      const where = `${this.#page.url()}|${this.#navs}`;
      const drawn = drawnOf(metrics.metrics, false);
      // The observer counts every change of each document exactly, and reads the scroll and the
      // window size unseen.
      if (seen && typeof seen[0] === 'string') {
        const told = seen.filter((x) => typeof x === 'string').map((x) => x.split('\n'));
        const docs = told.map(([at]) => at).join(',');
        const exact = told.length === seen.length;
        return {
          any: `${where}|${drawn}|${frames}|${docs}`,
          content: `${where}|${docs}`,
          exact,
          ...(exact
            ? {
                tree: `${where}|${frames}|${told.map(([at]) => treeOf(at!)).join(',')}`,
                turns: told.flatMap(([, turns]): Turning[] => (turns ? JSON.parse(turns) : [])),
              }
            : {}),
        };
      }
      // From outside alone: Chrome's node count stands in for the changes nothing draws.
      const l = layout ?? (await cdp.send('Page.getLayoutMetrics'));
      const view = `${l.cssVisualViewport.pageX},${l.cssVisualViewport.pageY}|${l.cssLayoutViewport.clientWidth}x${l.cssLayoutViewport.clientHeight}`;
      const any = `${where}|${drawn}.${count(metrics.metrics, 'Nodes')}|${frames}|${view}`;
      return { any, content: any, exact: false };
    } catch {
      return undefined;
    }
  }

  keep(part: keyof FeedParts): Promise<void> {
    return own('watch', async () => {
      await this.#heed();
      await this.#inTurn(async () => {
        if (this.#parts[part]) return;
        this.#parts[part] = true;
        await this.#install();
      });
    });
  }

  /** One at a time: two parts kept at once install one observer. */
  #inTurn(fn: () => Promise<void>): Promise<void> {
    const run = this.#queue.then(fn);
    this.#queue = run.catch(() => undefined);
    return run;
  }

  /** The observer in every document, now and to come, as what is kept and what is secret say it. */
  async #install(): Promise<void> {
    if (this.#page.isClosed()) return;
    const source = sourceOf(this.#parts, this.#fields);
    if (this.#world instanceof IsolatedWorld) return this.#world.replace(source);
    const page = this.#page;
    const onCall = (payload: string, from: Doc) => this.#row(payload, from);
    if (!this.#world) {
      // Where the observer may run here: an isolated script, or (a browser without DevTools) the page.
      const { use } = pickSources(['past'], { surface: 'browser', engine: this.#engine() });
      if (use[0]?.level === 'isolated') {
        const world = new IsolatedWorld(page, { name: WORLD, binding: SEND, onCall });
        this.#world = world;
        try {
          await world.start(source);
          return;
        } catch {
          // No DevTools after all: the page's own world is the only place left.
        }
      }
      this.#world = 'page';
      await page
        .exposeBinding(SEND, ({ frame }, payload: string) => onCall(payload, frame))
        .catch(() => undefined);
    }
    await page.addInitScript({ content: source }).catch(() => undefined);
    await Promise.all(page.frames().map((f) => f.evaluate(source).catch(() => undefined)));
  }

  /** Each document with an observer, the page's own first, once every frame that came has one. */
  async #docs(): Promise<Doc[]> {
    if (this.#page.isClosed()) return [];
    await this.#heed();
    await this.#queue;
    const world = this.#world;
    if (world === 'page') return this.#page.frames();
    await world?.settled();
    return world?.worlds() ?? [];
  }

  /** Ask the observer of one document. */
  async #ask(doc: Doc, call: keyof ObserverApi, arg = ''): Promise<unknown> {
    if ('cdp' in doc) return (this.#world as IsolatedWorld).evaluate(doc, ask(call, arg));
    return doc.evaluate(ask(call, arg)).catch(() => undefined);
  }

  /** The element that holds a frame, as the observer of the document around it names it; nothing where it cannot be told. */
  async #holderOf(doc: Doc): Promise<HolderName | undefined> {
    try {
      const said =
        'cdp' in doc
          ? await (this.#world as IsolatedWorld).askHolder(doc, HOLDER)
          : await (await doc.frameElement()).evaluate(`(${HOLDER})`);
      return JSON.parse(String(said)) as HolderName;
    } catch {
      return undefined;
    }
  }

  /** When a document was on show, by its name: a frame's in the page and every frame around it. */
  async #onShow(doc: string): Promise<Spans> {
    const holder = await this.#holders.get(doc);
    if (!holder) return ALWAYS;
    return spansOf(this.#turns.get(`${holder.doc} ${holder.el}`) ?? [], await this.#onShow(holder.doc));
  }

  /** Tell the observer of every document; what each answers. */
  async #tell(call: keyof ObserverApi, arg = ''): Promise<unknown[]> {
    return Promise.all((await this.#docs()).map((d) => this.#ask(d, call, arg)));
  }

  newRoots({ open, closed }: { open: boolean; closed: readonly NodeAt[] }): Promise<boolean> {
    return own('watch', async () => {
      const world = this.#world;
      const had = this.#closed;
      const now = new Set<string>();
      this.#closed = now;
      const took = async (root: NodeAt) => {
        const key = this.#keyOf(root);
        const isNew = had.has(key)
          ? false
          : await (world as IsolatedWorld).askElement(root.backend, CLOSED, root.frame);
        if (isNew !== undefined) now.add(key);
        return isNew;
      };
      const said = await Promise.all(world instanceof IsolatedWorld ? closed.map(took) : []);
      // One that nobody could take up changes unseen still.
      return said.some((isNew) => isNew !== false) || (open && (await this.#tell('roots')).includes(true));
    });
  }

  /** A node of the page by a name of its own, whichever process it is in. */
  #keyOf({ backend, frame }: NodeAt): string {
    if (frame && !this.#processes.has(frame)) this.#processes.set(frame, ++this.#lastProcess);
    return `${(frame && this.#processes.get(frame)) ?? 0}.${backend}`;
  }

  tells(text: string): boolean {
    return this.#typings.some((t) => t.tells(text));
  }

  async secretFocus(): Promise<boolean | undefined> {
    const said = await own('watch', () => this.#tell('secretFocus', JSON.stringify(secretFields())));
    return said.includes(true) || (said.includes(false) ? false : undefined);
  }

  async goesIn(): ReturnType<ChangeFeed['goesIn']> {
    await own('watch', () => this.#tell('begins'));
    return async (it) => {
      const asked = 'letters' in it ? `${it.letters}` : `null, ${JSON.stringify(it.value)}`;
      const said = await own('watch', () => this.#tell('wentIn', asked));
      const one = said.find((s) => typeof s === 'string');
      return one === undefined ? undefined : JSON.parse(String(one));
    };
  }

  whileTyping<T>(text: string, type: (secret: boolean) => Promise<T>): Promise<T> {
    return masker.typed(text, async (typing) => {
      if (!typing) return type(false);
      const asks = followAsks(this.#page, typing.tells, typing.asked);
      const number = this.#typings.push(typing) - 1;
      const own = await this.#tell('typing', `${number}, ${JSON.stringify(typing.secrets)}`);
      typing.own(ownLetters(own, typing.secrets.length));
      try {
        return await type(true);
      } finally {
        await this.#tell('typed');
        void this.#untilAnswered(typing, asks);
      }
    });
  }

  /** The text is whole, and the step goes on: the log holds back what tells until the page has answered. */
  async #untilAnswered(typing: Typing, asks: { answered(): Promise<void> }): Promise<void> {
    this.#unanswered++;
    await asks.answered();
    typing.answered();
    if (!--this.#unanswered) await this.#tell('answered');
  }

  /** A document goes, and sends what it kept; the oldest such documents make room. */
  #leaves(row: LeftLog): void {
    const had = this.#left.get(row.doc)?.entries.filter((e) => e.t < row.from) ?? [];
    this.#left.delete(row.doc);
    this.#left.set(row.doc, { ...row, entries: [...had, ...row.entries] });
    let kept = 0;
    for (const [doc, { entries }] of [...this.#left].reverse())
      if ((kept += entries.length) > LEFT_MAX) {
        this.#left.delete(doc);
        this.#holders.delete(doc);
      }
  }

  /** The same of how it stood: what it sent before stands, but for the states that are over since. */
  #leavesPage({ page, t }: LeftPage): void {
    const had = this.#stood.get(page.doc)?.page.states ?? [];
    const states = new Map([...had, ...page.states].map((s) => [`${s.el} ${s.t}`, s]));
    this.#stood.delete(page.doc);
    this.#stood.set(page.doc, { kind: 'stood', t, page: { ...page, states: [...states.values()] } });
    let kept = 0;
    for (const [i, [doc, { page: one }]] of [...this.#stood].reverse().entries())
      if ((kept += one.states.length) > STOOD_MAX && i) this.#stood.delete(doc);
  }

  #row(payload: string, from: Doc): void {
    let row:
      | FeedRow
      | LeftLog
      | LeftPage
      | TurnRow
      | { kind: 'frame'; doc: string }
      | { kind: 'repeats'; typing: number }
      | { kind: 'holds'; typing: number; text: string; all: boolean };
    try {
      row = JSON.parse(payload) as typeof row;
    } catch {
      return;
    }
    if (row.kind === 'repeats') this.#typings[row.typing]?.repeats();
    if (row.kind === 'left') this.#leaves(row);
    if (row.kind === 'stood') this.#leavesPage(row);
    // A frame's log begins: the element that holds it is found now, while both are there.
    if (row.kind === 'frame') this.#holders.set(row.doc, this.#holderOf(from));
    if (row.kind === 'turn') {
      const key = `${row.doc} ${row.el}`;
      this.#turns.set(key, [...(this.#turns.get(key) ?? []), { t: row.t, on: row.on }]);
    }
    if (row.kind === 'holds') this.#typings[row.typing]?.holds(row.text, row.all);
    if (row.kind !== 'input' && row.kind !== 'dom') return;
    for (const fn of this.#rows) fn(row);
  }

  onRow(fn: (row: FeedRow) => void): () => void {
    this.#rows.add(fn);
    return () => this.#rows.delete(fn);
  }

  changes(since: number): Promise<PlacedEntry[]> {
    return own('watch', async () =>
      (await this.#changes(since))
        .flat()
        .sort((a, b) => a.t - b.t)
        .map(({ el, gone, early, ...e }) => e),
    );
  }

  passed(since: number, standing = false): Promise<{ was: ChangeEntry; now?: ChangeEntry }[]> {
    return own('watch', async () =>
      (await this.#changes(standing ? 0 : since)).flatMap((entries) => {
        /** Each element's next entry, by the one before it. */
        const next = new Map<KeptEntry, KeptEntry>();
        const last = new Map<number, KeptEntry>();
        for (const e of entries) {
          const before = last.get(e.el);
          if (before) next.set(before, e);
          last.set(e.el, e);
        }
        return entries.flatMap((e) => {
          const until = next.get(e)?.t ?? e.gone;
          if (e.kind === 'hide' || until === undefined || until < since) return [];
          const now = last.get(e.el)!;
          const away = now.kind === 'hide' || now.gone !== undefined;
          return [{ was: asTold(e), ...(away ? {} : { now: asTold(now) }) }];
        });
      }),
    );
  }

  /** What each document kept since a moment, in the order of time. */
  async #changes(since: number): Promise<KeptEntry[][]> {
    const docs = await this.#docs();
    const logs = await Promise.all(docs.map((d) => this.#log(d, since)));
    const here = docs.map(async (d, i) => {
      const log = logs[i];
      if (!log) return [];
      const spans = await this.#onShow(log.doc);
      // A frame that came on show since brought what stood in it already.
      const brought = spans.some(([from]) => from >= since);
      return seenIn((brought ? await this.#log(d, 0) : log)?.entries ?? [], spans);
    });
    const left = [...this.#left.values()]
      .filter((l) => !logs.some((log) => log?.doc === l.doc))
      .map(async ({ doc, entries, t }) =>
        seenIn(
          this.#masked({ doc, entries: entries.map((e) => ({ ...e, gone: e.gone ?? t })) }).entries,
          await this.#onShow(doc),
        ),
      );
    return (await Promise.all([...left, ...here])).map((entries) => entries.filter((e) => e.t >= since));
  }

  past(since: number): Promise<PastPage | undefined> {
    return own('watch', () => this.#past(since));
  }

  async nameOf(backend: number): Promise<HolderName | undefined> {
    const world = this.#world;
    if (!this.#parts.log || !(world instanceof IsolatedWorld)) return undefined;
    const said = await own('watch', () => world.askElement(backend, HOLDER));
    return typeof said === 'string' ? (JSON.parse(said) as HolderName) : undefined;
  }

  trails(nodes: NodeAt[], since: number): Promise<(Trail | undefined)[]> {
    return own('watch', async () => {
      const world = this.#world;
      if (!nodes.length || !(world instanceof IsolatedWorld)) return [];
      const said = await this.#tell('trails', String(Date.now() - since));
      const trails = new Map(
        said
          .flatMap((s) => (typeof s === 'string' ? (JSON.parse(s) as Trail[]) : []))
          .map((trail) => [trail.key, trail]),
      );
      return Promise.all(
        nodes.map(async (node) => {
          const key = this.#keyOf(node);
          const trail = trails.get(key);
          if (!trail) await world.askElement(node.backend, trailOf(key), node.frame);
          return trail;
        }),
      );
    });
  }

  async changedSince(at: number): Promise<boolean> {
    const said = await own('watch', () => this.#tell('changedAgo'));
    const ago = said.filter((n) => typeof n === 'number');
    return !ago.length || Math.min(...ago) < Date.now() - at;
  }

  async ranSince(at: number): Promise<Turning[]> {
    const said = await own('watch', () => this.#tell('ran', String(Date.now() - at)));
    return said.flatMap((s) => (typeof s === 'string' ? (JSON.parse(s) as Turning[]) : []));
  }

  async #past(since: number): Promise<PastPage | undefined> {
    const docs = await this.#docs();
    const now = await Promise.all(
      docs.map(async (d): Promise<PastDocument | undefined> => {
        // The log is looked through for known secrets first: a field that held one is a secret field.
        await this.#log(d, since);
        try {
          return JSON.parse(String(await this.#ask(d, 'stood', String(Number(since))))) as StoodPage;
        } catch {
          return undefined;
        }
      }),
    );
    const here = now.filter((d) => d !== undefined);
    const left = [...this.#stood.values()]
      .filter(({ page, t }) => t > since && !here.some((d) => d.doc === page.doc))
      .map(({ page, t }): PastDocument => ({ ...page, until: t }));
    const all = await Promise.all(
      [...left, ...here].map(async (d) => {
        const holder = d.top ? undefined : await this.#holders.get(d.doc);
        return { ...d, states: withoutSecrets(d.states), ...(holder ? { holder } : {}) };
      }),
    );
    return all.some((d) => d.top) ? new PastPage(all) : undefined;
  }

  #masked(log: KeptLog): ReturnType<typeof maskedLog> {
    return maskedLog(log, (text) => this.tells(text));
  }

  /** What one document's observer kept since a moment, with what was not looked through yet, masked. */
  async #log(doc: Doc, since: number): Promise<KeptLog | undefined> {
    let kept: KeptLog;
    try {
      kept = JSON.parse(String(await this.#ask(doc, 'log', String(Number(since))))) as KeptLog;
    } catch {
      return undefined;
    }
    const { entries, secret } = this.#masked(kept);
    // A field that held a known secret is a secret field from now on: what the log kept of it is
    // redacted there too, whatever was typed on the way to the secret.
    if (secret.size) await this.#ask(doc, 'secret', JSON.stringify([...secret]));
    return { ...kept, entries };
  }

  async perf(): Promise<FeedPerfEntry[]> {
    try {
      const [top] = await this.#docs();
      return top ? (JSON.parse(String(await this.#ask(top, 'perf'))) as FeedPerfEntry[]) : [];
    } catch {
      return [];
    }
  }
}

/** At most this many entries are kept of documents that have gone, the newest documents' first. */
const LEFT_MAX = 5000;

/** At most this many states are kept of documents that have gone, the newest documents' first. */
const STOOD_MAX = 60_000;

/** How a document that goes stood, sent up as it goes: all of it first, then what is new since. */
interface LeftPage {
  kind: 'stood';
  /** When it was sent. */
  t: number;
  page: StoodPage;
}

/** What a field holds, in an element's own markup. */
const HOLDS = new RegExp(` (?:${ATTR.value}|value)="([^"]*)"`, 'g');

/** How a document stood, nothing told of what a field that held a known secret holds, then or before. */
function withoutSecrets(states: Stood[]): Stood[] {
  const secret = new Set(
    states.filter((s) => [...s.is.matchAll(HOLDS)].some(([, v]) => v && masked(v) !== v)).map((s) => s.el),
  );
  if (!secret.size) return states;
  return states.map((s) =>
    secret.has(s.el)
      ? { ...s, is: s.is.replace(HOLDS, (m, v: string) => m.replace(`"${v}"`, '"******"')) }
      : s,
  );
}

/**
 * What a document kept, with every known secret masked, and the elements that held one, by number. `tells`: whether
 * a text says how a secret begins that was typed into the page.
 */
function maskedLog(
  { doc, entries: kept }: KeptLog,
  tells: (text: string) => boolean,
): { entries: KeptEntry[]; secret: Set<number> } {
  for (const { el, written, text, value } of kept)
    for (const said of [written ?? text, value]) if (said) masker.follow(said, `${doc}.${el}`);
  const secret = new Set(
    kept.filter((e) => e.value !== undefined && masked(e.value) !== e.value).map((e) => e.el),
  );
  // A known secret is masked wherever else it shows (an element's text, say).
  const entries = kept.map((e) => {
    // Where a style draws other letters, the mask looks for what the page wrote.
    const wrote = e.written ?? e.text;
    const [before, after] = e.beside ?? [[], []];
    const texts = e.beside ? masker.pieces([...before, wrote, ...after]) : [wrote];
    const own = masked(texts[before.length]!);
    // An element beside it that still shows the first letter of a secret is noted once the page has answered, as any.
    const told = texts.map((text) => (e.early && tells(text) ? '…' : text));
    const beside: KeptEntry['beside'] = [told.slice(0, before.length), told.slice(before.length + 1)];
    return {
      ...e,
      ...(e.beside ? { beside } : {}),
      ...(e.written !== undefined ? { written: own } : {}),
      text: own !== wrote ? own : masked(e.text),
      name: masked(e.name),
      ...(e.value !== undefined ? { value: secret.has(e.el) ? '[redacted]' : masked(e.value) } : {}),
    };
  });
  return { entries, secret };
}

/** What an entry of the log says of its element alone. */
const asTold = ({ el, beside, written, gone, early, ...e }: KeptEntry): ChangeEntry => e;

/** What an observer says of its document's changes alone (`ObserverApi.at`): its count and its start. */
const treeOf = (at: string): string => {
  const [changes, , , start] = at.split('|');
  return `${changes}|${start}`;
};

/** The most letters of each secret's beginning that any frame's own words and markup hold (`ObserverApi.typing`). */
const ownLetters = (frames: unknown[], secrets: number): number[] => {
  const each = frames.flatMap((f): number[][] => (typeof f === 'string' ? [JSON.parse(f) as number[]] : []));
  return Array.from({ length: secrets }, (_, i) => Math.max(0, ...each.map((own) => own[i] ?? 0)));
};

type Metric = { name: string; value: number };
const count = (metrics: Metric[], name: string): number => metrics.find((m) => m.name === name)?.value ?? 0;
/** What a process drew: its layouts and style passes, and with `nodes` its node count. */
const drawnOf = (metrics: Metric[], nodes: boolean): string =>
  `${count(metrics, 'LayoutCount')}.${count(metrics, 'RecalcStyleCount')}${nodes ? `.${count(metrics, 'Nodes')}` : ''}`;

const feeds = new WeakMap<Page, ChangeFeed>();

/** The page's change feed (one per page). */
export function feedOf(page: Page): ChangeFeed {
  let feed = feeds.get(page);
  if (!feed) feeds.set(page, (feed = new PageFeed(page)));
  return feed;
}
