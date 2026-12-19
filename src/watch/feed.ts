// The change feed: the one place that knows whether, where and how a page changed. Everything that
// asks ("is the page as it was?", "what showed since the last step?", "what did the person do?")
// asks the feed; nothing else puts an observer or a listener for changes into a page.
//
// From outside, with no script in the tab: Chrome's layout and style counters, the scroll, the
// window size and the address. They move for a text change, a new row, typing, a tick, a toast, a
// menu opened by hover and a value set by a script. An animation drawn by the compositor alone
// moves none of them, so whoever reuses a read also caps its age.
//
// One observer, as an isolated script, where something needs what cannot be read from outside: what
// was on show between two moments, the person's trusted input, and every change of the document
// counted exactly (an attribute nothing draws moves no counter of Chrome's). A page carries it only
// once a part of it is kept. Which form of it a browser gets is the source registry's answer
// (src/snapshot/sources.ts): an isolated script in Chrome, the same script in the page elsewhere.
//
// A desktop feeds the same interface from its accessibility service's change events.
import { randomBytes } from 'node:crypto';
import type { CDPSession, Page } from '@playwright/test';
import { isSecretField } from '../driver/index.ts';
import { pickSources } from '../snapshot/index.ts';
import { masked } from './masker.ts';
import {
  type ChangeEntry,
  type FeedParts,
  feedObserver,
  type ObserverApi,
  type ObserverConfig,
} from './observer.ts';
import { IsolatedWorld } from './world.ts';

/** What "is it as it was?" compares: two equal stamps of one page, nothing changed between them. */
export interface FeedStamp {
  /** Anything a person could see differently: the address, scroll, window size and every change. */
  any: string;
  /** The page's content only: a focus or a pointer that moved leaves it as it was. */
  content: string;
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

/** The change feed of one page or one app: all a consumer can do is ask it. */
interface ChangeFeed {
  /** The page's stamp now; nothing when it cannot be told (the page is gone, the browser has no way). */
  stamp(): Promise<FeedStamp | undefined>;
  /** Keep a part of the observer on this page from now on: the log, the input rows, the slow frames. */
  keep(part: keyof FeedParts): Promise<void>;
  /** What appeared, changed or went away since a moment (needs the log kept). */
  changes(since: number): Promise<ChangeEntry[]>;
  /** Each row the observer sends up from now on (needs the input kept); returns the way to stop. */
  onRow(fn: (row: FeedRow) => void): () => void;
  /** Slow frames, layout shifts and slow interactions so far (needs them kept). */
  perf(): Promise<FeedPerfEntry[]>;
}

const WORLD = 'playblocks-feed';
const NAME = '__pbFeed';
const SEND = '__pbFeedSend';
// The events another world asks the counts with: names of this process's, nothing a page can know.
const ASK = `pb-${randomBytes(8).toString('hex')}`;
const ANSWER = `pb-${randomBytes(8).toString('hex')}`;

const sourceOf = (parts: FeedParts): string => {
  const cfg: ObserverConfig = { name: NAME, send: SEND, ask: ASK, answer: ANSWER, parts };
  return `(${feedObserver.toString()})(${JSON.stringify(cfg)}, ${isSecretField.toString()})`;
};
const ask = (call: keyof ObserverApi, arg = ''): string => `globalThis.${NAME}?.${call}(${arg})`;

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
  /** Chrome's own session for the counters; null where the browser has no DevTools. */
  #outside?: Promise<CDPSession | null>;
  /** The observer's world (Chrome), or 'page' where it runs in the page. */
  #world?: IsolatedWorld | 'page';
  #queue: Promise<void> = Promise.resolve();
  #navs = 0;
  /** The log has been looked through for known secrets up to this moment of the page's clock. */
  #scanned = 0;

  constructor(page: Page) {
    this.#page = page;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) this.#navs++;
    });
  }

  #engine(): string | undefined {
    return this.#page.context().browser()?.browserType().name();
  }

  #counters(): Promise<CDPSession | null> {
    this.#outside ??= (async () => {
      if (
        !pickSources(['changed'], { surface: 'browser', engine: this.#engine(), level: 'outside' }).use.length
      )
        return null;
      try {
        const cdp = await this.#page.context().newCDPSession(this.#page);
        await cdp.send('Performance.enable');
        return cdp;
      } catch {
        return null;
      }
    })();
    return this.#outside;
  }

  async stamp(): Promise<FeedStamp | undefined> {
    if (this.#page.isClosed()) return undefined;
    const cdp = await this.#counters();
    if (!cdp) return undefined;
    const world = this.#world instanceof IsolatedWorld ? this.#world : undefined;
    const top = world?.top();
    try {
      const [metrics, seen, layout] = await Promise.all([
        cdp.send('Performance.getMetrics'),
        top ? world!.evaluate(top, ask('at')) : undefined,
        top ? undefined : cdp.send('Page.getLayoutMetrics'),
      ]);
      const count = (name: string) => metrics.metrics.find((m) => m.name === name)?.value ?? 0;
      const where = `${this.#page.url()}|${this.#navs}`;
      const drawn = `${count('LayoutCount')}.${count('RecalcStyleCount')}`;
      // The observer counts every change of the document exactly, and reads the scroll and the
      // window size unseen.
      if (typeof seen === 'string') return { any: `${where}|${drawn}|${seen}`, content: `${where}|${seen}` };
      // From outside alone: Chrome's node count stands in for the changes nothing draws.
      const l = layout ?? (await cdp.send('Page.getLayoutMetrics'));
      const view = `${l.cssVisualViewport.pageX},${l.cssVisualViewport.pageY}|${l.cssLayoutViewport.clientWidth}x${l.cssLayoutViewport.clientHeight}`;
      const any = `${where}|${drawn}.${count('Nodes')}|${view}`;
      return { any, content: any };
    } catch {
      return undefined;
    }
  }

  keep(part: keyof FeedParts): Promise<void> {
    // One at a time: two parts kept at once install one observer.
    const run = this.#queue.then(() => this.#keep(part));
    this.#queue = run.catch(() => undefined);
    return run;
  }

  async #keep(part: keyof FeedParts): Promise<void> {
    if (this.#parts[part] || this.#page.isClosed()) return;
    this.#parts[part] = true;
    const source = sourceOf(this.#parts);
    if (this.#world instanceof IsolatedWorld) return this.#world.replace(source);
    const page = this.#page;
    const onCall = (payload: string) => this.#row(payload);
    if (!this.#world) {
      // Where the observer may run here: an isolated script, or (a browser without DevTools) the page.
      const { use } = pickSources(['past'], { surface: 'browser', engine: this.#engine() });
      if (use[0]?.level === 'isolated') {
        const world = new IsolatedWorld(page, { name: WORLD, binding: SEND, onCall });
        try {
          await world.start(source);
          this.#world = world;
          return;
        } catch {
          // No DevTools after all: the page's own world is the only place left.
        }
      }
      this.#world = 'page';
      await page.exposeBinding(SEND, (_source, payload: string) => onCall(payload)).catch(() => undefined);
    }
    await page.addInitScript({ content: source }).catch(() => undefined);
    await Promise.all(page.frames().map((f) => f.evaluate(source).catch(() => undefined)));
  }

  /** Ask the observer of the top frame. */
  async #ask(call: keyof ObserverApi, arg = ''): Promise<unknown> {
    if (this.#page.isClosed()) return undefined;
    await this.#queue;
    if (this.#world instanceof IsolatedWorld) {
      const top = this.#world.top();
      return top ? this.#world.evaluate(top, ask(call, arg)) : undefined;
    }
    if (this.#world === 'page') return this.#page.evaluate(ask(call, arg)).catch(() => undefined);
    return undefined;
  }

  #row(payload: string): void {
    let row: FeedRow;
    try {
      row = JSON.parse(payload) as FeedRow;
    } catch {
      return;
    }
    if (row.kind !== 'input' && row.kind !== 'dom') return;
    for (const fn of this.#rows) fn(row);
  }

  onRow(fn: (row: FeedRow) => void): () => void {
    this.#rows.add(fn);
    return () => this.#rows.delete(fn);
  }

  async changes(since: number): Promise<ChangeEntry[]> {
    // Every entry is looked at once for a known secret, whatever moment this read asks from.
    const from = Math.min(Number(since), this.#scanned);
    let kept: (ChangeEntry & { el: number })[] = [];
    try {
      kept = JSON.parse(String((await this.#ask('log', String(from))) ?? '[]'));
    } catch {}
    // A field that held a known secret is a secret field from now on: what the log kept of it is
    // redacted there too, whatever was typed on the way to the secret.
    const secret = new Set(
      kept.filter((e) => e.value !== undefined && masked(e.value) !== e.value).map((e) => e.el),
    );
    if (secret.size) await this.#ask('secret', JSON.stringify([...secret]));
    if (kept.length) this.#scanned = Math.max(this.#scanned, kept[kept.length - 1].t);
    // A known secret is masked wherever else it shows (an element's text, say).
    return kept
      .filter((e) => e.t >= since)
      .map(({ el, ...e }) => ({
        ...e,
        text: masked(e.text),
        name: masked(e.name),
        ...(e.value !== undefined ? { value: secret.has(el) ? '[redacted]' : masked(e.value) } : {}),
      }));
  }

  async perf(): Promise<FeedPerfEntry[]> {
    try {
      return JSON.parse(String((await this.#ask('perf')) ?? '[]')) as FeedPerfEntry[];
    } catch {
      return [];
    }
  }
}

const feeds = new WeakMap<Page, ChangeFeed>();

/** The page's change feed (one per page). */
export function feedOf(page: Page): ChangeFeed {
  let feed = feeds.get(page);
  if (!feed) feeds.set(page, (feed = new PageFeed(page)));
  return feed;
}
