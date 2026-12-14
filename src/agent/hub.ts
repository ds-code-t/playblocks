// The hub's event log: one append-only stream with one increasing cursor (`seq`) for
// everything live in the session host: what the person did (topic "person"), Workbench
// GUI state ("gui"), and new run records ("records"). Agents read it with events.wait;
// pages read it as Server-Sent Events from GET /events. Kept in memory; run records stay
// on disk and the dashboard index is rebuilt from them.
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface HubEvent {
  seq: number;
  topic: string;
  type: string;
  at: number;
  [k: string]: unknown;
}

export interface WaitOptions {
  timeout: number;
  /** Only these topics (default: all). */
  topics?: string[];
  /** Only these event types. */
  types?: string[];
  /** Keep waiting until an event of this type arrives (with `id`: with that id). */
  until?: string;
  id?: string;
}

/**
 * A generated page and what its token may do (C4): only the ops it declared when it was published
 * (by default answering the person's questions and chat messages) and only the event topics it
 * declared (by default the person's topic and its own), never the Workbench's state.
 */
export interface PageEntry {
  html: string;
  token: string;
  ops: string[];
  topics: string[];
}

/** What a page may call when it declares nothing. */
export const PAGE_DEFAULT_OPS = ['chat.person', 'chat.answer', 'chat.seen', 'chat.questions'];
/** Topics no page may read (they carry the Workbench's state, attachments included). */
export const PAGE_FORBIDDEN_TOPICS = ['gui'];

export class Hub {
  readonly events: HubEvent[] = [];
  readonly #waiters = new Set<() => void>();
  readonly #clients = new Set<{ res: ServerResponse; topics?: string[] }>();
  readonly #listeners = new Set<(e: HubEvent) => void>();
  #seq = 0;
  /**
   * Pages an agent generated for the person (a form, a comparison, a report), served under
   * /pages/<name> with their own token. They can only call registry ops and read the stream.
   */
  readonly pages = new Map<string, PageEntry>();
  /** What a new stream subscriber is sent first, per topic (such as the Workbench's current state). */
  readonly greet = new Map<string, () => Record<string, unknown>>();

  readonly limit: number;

  constructor(limit = 5000) {
    this.limit = limit;
  }

  get cursor(): number {
    return this.#seq;
  }

  publish(topic: string, type: string, data: Record<string, unknown> = {}): HubEvent {
    const e: HubEvent = { ...data, seq: ++this.#seq, topic, type, at: Date.now() };
    this.events.push(e);
    if (this.events.length > this.limit) this.events.splice(0, this.events.length - this.limit);
    for (const w of [...this.#waiters]) w();
    for (const c of this.#clients) if (!c.topics || c.topics.includes(topic)) send(c.res, e);
    for (const fn of this.#listeners) fn(e);
    return e;
  }

  /** Opt in to events as they are published. The caller gets only what arrives after this. */
  listen(fn: (e: HubEvent) => void): () => void {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  since(after: number, o: Pick<WaitOptions, 'topics' | 'types'> = {}): HubEvent[] {
    return this.events.filter(
      (e) =>
        e.seq > after &&
        (!o.topics?.length || o.topics.includes(e.topic)) &&
        (!o.types?.length || o.types.includes(e.type)),
    );
  }

  /**
   * Events after a cursor. Returns as soon as there is one (or, with `until`, once an event of
   * that type arrives, with everything before it); returns what it has at the timeout.
   */
  async wait(
    after: number,
    o: WaitOptions,
  ): Promise<{ cursor: number; events: HubEvent[]; timedOut?: boolean }> {
    const done = (list: HubEvent[]) =>
      o.until ? list.some((e) => e.type === o.until && (!o.id || e.id === o.id)) : list.length > 0;
    const end = Date.now() + o.timeout;
    let list = this.since(after, o);
    while (!done(list) && Date.now() < end) {
      await new Promise<void>((resolve) => {
        const wake = () => {
          clearTimeout(t);
          this.#waiters.delete(wake);
          resolve();
        };
        const t = setTimeout(wake, Math.max(0, end - Date.now()));
        this.#waiters.add(wake);
      });
      list = this.since(after, o);
    }
    const cursor = list.length ? list[list.length - 1].seq : Math.max(after, 0);
    return done(list) ? { cursor, events: list } : { cursor, events: list, timedOut: true };
  }

  /** Serve the stream as Server-Sent Events. Resumes after `Last-Event-ID` or `?after=`. */
  stream(req: IncomingMessage, res: ServerResponse, url: URL): void {
    const topics = url.searchParams.get('topics')?.split(',').filter(Boolean);
    const after = Number(req.headers['last-event-id'] ?? url.searchParams.get('after') ?? this.#seq);
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    });
    res.write('retry: 1000\n\n');
    for (const t of topics ?? [...this.greet.keys()]) {
      const g = this.greet.get(t)?.();
      if (g) res.write(`data: ${JSON.stringify({ topic: t, ...g })}\n\n`);
    }
    for (const e of this.since(after, { topics })) send(res, e);
    const c = { res, topics };
    this.#clients.add(c);
    req.on('close', () => this.#clients.delete(c));
  }

  /** End every stream (when the host stops). */
  close(): void {
    for (const c of this.#clients) c.res.end();
    this.#clients.clear();
  }
}

function send(res: ServerResponse, e: HubEvent): void {
  res.write(`id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`);
}
