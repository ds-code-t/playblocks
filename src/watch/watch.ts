// Watching the browser: one event stream per page, shaped for agents to read cheaply. Every row is
// one flat JSON object: seq (the cursor), at, kind, sub, the kind's own fields, and the step that
// was running. Kinds: console, error, net, ws, dialog, download, nav, popup, input (the person's
// own trusted clicks, keys, typing, changes and submits, at once from the change feed), dom
// (summarised mutations, from the change feed too), log (Chromium's violations and interventions),
// cdp (a subscribed DevTools event), step.
// Rows live in a ring and can spill to an NDJSON file; secrets are redacted before anything is kept.
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import type { BrowserContext, Dialog, Page, Request } from '@playwright/test';
import { openSession } from '../own/index.ts';
import { betweenWords, cutBy, toldShort } from '../registry/index.ts';
import { type CallStack, PageAsks } from './again.ts';
import { hearDialogs } from './dialogs.ts';
import { feedOf } from './feed.ts';
import { masked, masker, words } from './masker.ts';
import { secretsWritten } from './pagesource.ts';
import { mappedFrame } from './sourcemap.ts';
import { netTimings } from './timing.ts';

type WatchKind =
  | 'console'
  | 'error'
  | 'net'
  | 'ws'
  | 'dialog'
  | 'download'
  | 'nav'
  | 'popup'
  | 'input'
  | 'dom'
  | 'log'
  | 'cdp'
  | 'step';

/** The network error of a failed request without its `net::` prefix (`ERR_CERT_DATE_INVALID`). */
export function codeOf(errorText: string | undefined): string | undefined {
  const m = /\b(ERR_[A-Z0-9_]+)/.exec(errorText ?? '');
  return m?.[1];
}

export interface WatchRow {
  seq: number;
  at: string;
  kind: WatchKind;
  sub?: string;
  [field: string]: unknown;
}

/** A row before it is numbered and timed. */
export interface WatchInput {
  kind: WatchKind;
  sub?: string;
  [field: string]: unknown;
}

/** A step of a test, as its rows tell it. */
export interface WatchStep {
  title: string;
  /** What a record finds it by. */
  ref: number;
  /** When it began (ms). */
  at: number;
}

interface WatchOptions {
  /** The step a page's rows are of now: the one that runs there, `opener` being the page that opened it. None (the default) where none does. */
  stepOf?: (page: Page, opener?: Page) => WatchStep | undefined;
  /** Rows kept in memory (default 5000). */
  ring?: number;
  /** Spill every row to this NDJSON file (rotated once at maxKb). */
  file?: string;
  maxKb?: number;
  /** Kinds to keep (default all). */
  kinds?: WatchKind[];
  /** Watch the person's input and the page's changes, through the change feed (default true). */
  page?: boolean;
  /** Characters kept from each WebSocket or EventSource frame. */
  frameBytes?: number;
  /**
   * The browser runs with its back-forward cache on, so a history navigation that missed it is
   * a row with Chrome's reason (default false: Playwright's launch turns the cache off, and every
   * such navigation would only say so).
   */
  backForwardCache?: boolean;
  /** Where a response body is written, named by its content hash. The row never carries the body. */
  bodyDir?: string;
  /** Bytes kept from one response body (default 256 KB). The density dense raises it (`keep`). */
  bodyCap?: number;
  /** Whose input PlayBlocks' own is: an agent's (a live session) or a test's steps. */
  own?: 'agent' | 'step';
}

/** Bytes of a response body kept unless the session asks for the dense cap. */
const BODY_CAP = 256 * 1024;
/** Bytes of a response body kept at the density dense. */
const BODY_CAP_DENSE = 4 * 1024 * 1024;

/** A response body kept on the computer. The text is redacted and capped. The reply never includes it. */
interface NetBody {
  id: string;
  hash?: string;
  /** The response body size in bytes, before the cap. */
  size: number;
  url: string;
  status?: number;
  mime?: string;
  headers: Record<string, string>;
  /** Set when the body was kept. Absent when it was over the cap or not text. */
  stored?: number;
  /** Redacted text. Operations return a pointer, not this. */
  text?: string;
  protocol?: string;
  via?: string;
  initiator?: string;
  redirects?: string[];
  timing?: { dns?: number; conn?: number; tls?: number; ttfb?: number; dl?: number };
}

/** An answer's address, its headers and who asked for it hold a page's words as a row does, and are masked as one is. */
function maskAnswer(b: NetBody): void {
  b.url = String(words(b.url));
  b.headers = words(b.headers) as NetBody['headers'];
  if (b.initiator) b.initiator = String(words(b.initiator));
  if (b.redirects) b.redirects = words(b.redirects) as string[];
}

/** How much of a WebSocket or EventSource frame is kept. The shipped default is 200 characters. */
function frameBytes(override?: number): number {
  return override && override > 0 ? Math.floor(override) : 200;
}

/** The same thresholds DevTools uses, so a long click or layout is a log row. */
const VIOLATIONS = {
  config: [
    { name: 'longTask', threshold: 200 },
    { name: 'longLayout', threshold: 30 },
    { name: 'blockedEvent', threshold: 100 },
    { name: 'blockedParser', threshold: -1 },
    { name: 'handler', threshold: 150 },
    { name: 'recurringHandler', threshold: 50 },
  ],
};

interface CrSession {
  send(method: string, params?: object): Promise<unknown>;
  on(event: string, handler: (payload: unknown) => void): void;
}

/**
 * Out-of-process frames keep their own DevTools session. Playwright already owns it;
 * a second session never sees that frame's violations. `toImpl` is the in-process
 * bridge to the session Playwright created. A remote connection has no bridge, and
 * the page session still covers the issues Chrome mirrors.
 */
function childFrameSessions(page: Page): CrSession[] {
  try {
    const conn = (page as unknown as { _connection?: { toImpl?: (o: object) => unknown } })._connection;
    if (typeof conn?.toImpl !== 'function') return [];
    const impl = conn.toImpl(page) as {
      delegate?: {
        _mainFrameSession?: { _client?: CrSession };
        _sessions?: Map<string, { _client?: CrSession }>;
      };
    };
    const sessions = impl?.delegate?._sessions;
    if (!sessions) return [];
    const main = impl.delegate?._mainFrameSession?._client;
    const out: CrSession[] = [];
    for (const fs of sessions.values()) {
      const client = fs?._client;
      if (client && client !== main) out.push(client);
    }
    return out;
  } catch {
    return [];
  }
}

const TEXT_CAP = 2000;
const SECRET_HEADER =
  /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token|x-csrf-token)$/i;
const SECRET_NAME = /(pass(word)?|pwd|token|secret|api[-_]?key|session|auth|credential)/i;

/** Text with credentials and secret-looking pairs replaced; names what was replaced. */
export function redactText(t: string, hit: Set<string>): string {
  return t
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/g, (_m, k) => {
      hit.add(k.toLowerCase());
      return `${k} [redacted]`;
    })
    .replace(
      /([?&;\s"']|^)([\w-]*(?:pass(?:word)?|pwd|token|secret|api[-_]?key|session)[\w-]*)(["']?\s*[=:]\s*["']?)([^&\s"',;]+)/gi,
      (_m, pre, k, eq) => {
        hit.add(k);
        return `${pre}${k}${eq}[redacted]`;
      },
    );
}

function redactUrl(u: string, hit: Set<string>): string {
  try {
    const url = new URL(u);
    for (const k of [...url.searchParams.keys()])
      if (SECRET_NAME.test(k)) {
        url.searchParams.set(k, '[redacted]');
        hit.add(k);
      }
    if (url.password) {
      url.password = '[redacted]';
      hit.add('password');
    }
    return url.toString();
  } catch {
    return redactText(u, hit);
  }
}

function headers(h: Record<string, string>, hit: Set<string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) {
    if (SECRET_HEADER.test(k) || SECRET_NAME.test(k)) {
      out[k] = '[redacted]';
      hit.add(k);
    } else out[k] = cap(v, 300);
  }
  return out;
}

/**
 * A page's text as a row holds it: masked while its secrets are whole, then cut. The page is heard first,
 * since it may write a secret its own way (in groups), which a mask of how one begins would cut in two.
 */
const cap = (t: string, most = TEXT_CAP) => toldShort(String(words(t)), most);

/** The same for what comes over a socket, a first word longer than that left out. */
const capFrame = (t: string, most: number) => cutBy(betweenWords)(String(words(t)), most);

/**
 * The fields of a row that PlayBlocks or Chrome fills by itself: a kind, a number, a name from a list. Any
 * other may hold a page's words and is masked, so a new one is until it is named here.
 */
const OWN_FIELDS = new Set([
  ...['seq', 'at', 'kind', 'sub', 'level', 'step', 'stepRef', 'title', 'id', 't', 'ms', 'by', 'key', 'role'],
  ...['method', 'type', 'mime', 'code', 'cause', 'protocol', 'via', 'renderBlocking'],
]);
/** The fields of a row, or of a part of one, that may hold a page's words. */
const wordsIn = (row: object): [string, unknown][] =>
  Object.entries(row).filter(
    ([k, v]) => !OWN_FIELDS.has(k) && (typeof v === 'string' || typeof v === 'object'),
  );
/**
 * What a row says, before it is masked, is followed as what one element does: a page may write a secret letter by
 * letter in its console, or in what it asks a server, alone.
 */
function followWords(row: { kind: WatchKind }): void {
  for (const [k, v] of wordsIn(row)) if (typeof v === 'string') masker.follow(v, `${row.kind} ${k}`);
}
/** A row, or a part of one, whose page's words are masked in place. */
function maskWords(row: Record<string, unknown>, less?: (text: string) => string): void {
  for (const [k, v] of wordsIn(row)) row[k] = words(v, less);
}

/** Those that hold the line a step says: masked as it came, and again with what was a secret in it all along. */
const SAID = ['title', 'step'];

/** Listeners waiting for rows (long polls). */
type Waiter = (row: WatchRow) => void;

/** One page's (or one session's) event stream. */
/**
 * A fetch or XHR request's body, for agents and for "Make a service call":
 * at most 4 KB, and in JSON any field whose name looks secret is masked.
 */
function bodyOf(body: string | null, hit: Set<string>): { body?: string } {
  if (!body) return {};
  let out = body;
  try {
    const j = JSON.parse(body) as unknown;
    const mask = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(mask)
        : v && typeof v === 'object'
          ? Object.fromEntries(
              Object.entries(v).map(([k, x]) => {
                if (/pass|secret|token|api.?key|auth|otp|pin\b/i.test(k)) {
                  hit.add(k);
                  return [k, '***'];
                }
                return [k, mask(x)];
              }),
            )
          : v;
    out = JSON.stringify(mask(j));
  } catch {}
  return { body: cap(out, 4096) };
}

/** The pages that any watch is on. */
const watched = new WeakSet<Page>();

/** A page dialog (alert, confirm, prompt, beforeunload) that is open and not yet answered. */
interface OpenDialog {
  type: string;
  message: string;
  seq: number;
  answer: Pick<Dialog, 'accept' | 'dismiss' | 'defaultValue'>;
}

/** The browser's own last dialog: what it said stands until something else is done, and then it is over. */
export class LastDialog {
  now?: { readonly said: string; over?: true };

  /** Something is done: a dialog that opened before is over once that is. */
  async moveOn<T>(does: () => Promise<T>): Promise<T> {
    const before = this.now;
    try {
      return await does();
    } finally {
      if (before) before.over = true;
    }
  }
}

export class Watch {
  readonly rows: WatchRow[] = [];
  /** The page's open dialog, while it waits for an answer. */
  openDialog?: OpenDialog;
  readonly lastDialog = new LastDialog();
  /** PlayBlocks' own input running now (an agent's, or a step's), and when the last one ended. */
  #ownInputs = 0;
  #ownInputEnded = 0;
  /** When any input was seen last, a person's too. */
  #quietSince = 0;
  /** When each browser was last given such input. */
  #inputAt = new WeakMap<BrowserContext, number>();
  #own: 'agent' | 'step';

  /** PlayBlocks' own input starts on a page (a click, typing): input rows from now on are not the person's. */
  ownInputStart(page: Page | undefined): void {
    this.#ownInputs++;
    if (page) this.#inputAt.set(page.context(), Date.now());
  }

  /** PlayBlocks' own input ended. Rows that arrive within 300 ms after it are still its own. */
  ownInputEnd(): void {
    this.#ownInputs = Math.max(0, this.#ownInputs - 1);
    this.#ownInputEnded = this.#quietSince = Date.now();
  }

  #byOwn(now: number): boolean {
    return this.#ownInputs > 0 || now - this.#ownInputEnded < 300;
  }

  /**
   * Who started a request: the step's own input, or the background. The step's when its browser was given
   * PlayBlocks' own input at most 5 s ago, by the step that runs there or, where none does, by one that is
   * over, and its async stack may come of that (`PageAsks`); anything else is the background (a poll, the
   * page's own start, a timer from an earlier step than the one that runs).
   */
  #causeOf(page: Page, led: boolean): 'step' | 'background' {
    const given = this.#inputAt.get(page.context()) ?? 0;
    const fresh = Date.now() - given <= 5000 && given >= (this.#stepOf(page)?.at ?? 0);
    return fresh && led ? 'step' : 'background';
  }

  #cdps = new Set<CrSession>();
  #stacks = false;

  #stacksOff?: ReturnType<typeof setTimeout>;

  /**
   * The density dense: each request's async stack (who started it) is kept, and a response body
   * up to 4 MB; off, neither (async stacks slow a page's scripts a little). Never changes what a
   * step sees, waits on or decides. Stacks stay on for 5 s after dense ends, so a request a dense
   * step started a moment later (a timer, a promise) still says so.
   */
  async keep(dense: boolean): Promise<void> {
    this.#bodyCap = dense ? BODY_CAP_DENSE : this.#bodyCapLight;
    clearTimeout(this.#stacksOff);
    this.#stacksOff = undefined;
    if (dense === this.#stacks) return;
    if (!dense) {
      this.#stacksOff = setTimeout(() => void this.#setStacks(false).catch(() => undefined), 5000);
      this.#stacksOff.unref?.();
      return;
    }
    await this.#setStacks(true);
  }

  async #setStacks(on: boolean): Promise<void> {
    this.#stacks = on;
    for (const c of this.#cdps) await asyncStacks(c, on);
  }

  /** Whether requests' async stacks are kept now (the density dense). */
  get dense(): boolean {
    return this.#stacks;
  }
  #seq = 0;
  #ring: number;
  #file?: string;
  #maxKb: number;
  #kinds?: Set<WatchKind>;
  #frameBytes: number;
  #backForwardCache: boolean;
  #armed = new Set<CrSession>();
  #recent = new Map<string, number>();
  #waiters = new Set<Waiter>();
  #stepOf: (page: Page) => WatchStep | undefined;
  #pages = new WeakSet<Page>();
  /** The browsers whose Dialogs it hears. */
  #hears = new WeakSet<BrowserContext>();
  /** The page each row comes from. */
  #from = new WeakMap<WatchRow, Page>();
  /** The page that opened each of its popups. */
  #openers = new WeakMap<Page, Page>();
  /** How many requests all its pages have sent: a request's number is its own among them all. */
  #requests = 0;
  #bodies = new Map<string, NetBody & { pending?: Promise<void> }>();
  #bodyDir?: string;
  #bodyCap: number;
  #bodyCapLight: number;

  constructor(o: WatchOptions = {}) {
    this.#ring = o.ring ?? 5000;
    this.#file = o.file;
    this.#maxKb = o.maxKb ?? 8192;
    this.#kinds = o.kinds ? new Set(o.kinds) : undefined;
    this.#frameBytes = frameBytes(o.frameBytes);
    this.#backForwardCache = o.backForwardCache === true;
    this.#bodyDir = o.bodyDir;
    this.#bodyCap = o.bodyCap && o.bodyCap > 0 ? o.bodyCap : BODY_CAP;
    this.#bodyCapLight = this.#bodyCap;
    this.#own = o.own ?? 'agent';
    this.#stepOf = (page) => o.stepOf?.(page, this.#openers.get(page));
    if (this.#file) mkdirSync(dirname(this.#file), { recursive: true });
    if (this.#bodyDir) mkdirSync(this.#bodyDir, { recursive: true });
  }

  get seq(): number {
    return this.#seq;
  }

  /** One stored response, after its body has been read. */
  async body(id: string): Promise<NetBody | undefined> {
    const b = this.#bodies.get(String(id));
    if (!b) return undefined;
    await b.pending;
    return b;
  }

  /** Every stored response, after the reads have finished. */
  async allBodies(): Promise<NetBody[]> {
    const all = [...this.#bodies.values()];
    await Promise.all(all.map((b) => b.pending));
    return all;
  }

  /**
   * Keep a finished response on the computer: redacted headers, a content hash, and the text when
   * it is under the cap. The watch row is unchanged.
   */
  #keepBody(
    id: string,
    r: Request,
    extra: {
      bytes?: number;
      protocol?: string;
      via?: string;
      initiator?: string;
      redirects?: string[];
      timing?: NetBody['timing'];
    },
  ): void {
    const hit = new Set<string>();
    const slot: NetBody & { pending?: Promise<void> } = {
      id,
      size: extra.bytes ?? 0,
      url: redactUrl(r.url(), hit),
      headers: {},
      ...(extra.protocol ? { protocol: extra.protocol } : {}),
      ...(extra.via ? { via: extra.via } : {}),
      ...(extra.initiator ? { initiator: extra.initiator } : {}),
      ...(extra.redirects?.length ? { redirects: extra.redirects } : {}),
      ...(extra.timing ? { timing: extra.timing } : {}),
    };
    maskAnswer(slot);
    this.#bodies.set(id, slot);
    slot.pending = (async () => {
      const res = await r.response().catch(() => null);
      if (!res) return;
      slot.status = res.status();
      slot.mime = res.headers()['content-type']?.split(';')[0];
      const rawHeaders = await res.allHeaders().catch(() => res.headers());
      slot.headers = headers(rawHeaders, hit);
      const known = extra.bytes ?? 0;
      if (known > this.#bodyCap) {
        slot.size = known;
        return;
      }
      const buf = await res.body().catch(() => undefined);
      if (!buf) return;
      slot.size = buf.length;
      slot.hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
      const mime = slot.mime ?? '';
      const textual = /json|text|xml|javascript|svg|html/.test(mime) || mime === '';
      if (!textual || buf.length > this.#bodyCap) return;
      const came = redactText(buf.toString('utf8'), hit);
      const written = /html/.test(mime) ? secretsWritten(came) : [];
      const text = String(words(written.reduce((t, value) => masker.without(t, value), came)));
      slot.stored = buf.length;
      slot.text = text.slice(0, this.#bodyCap);
      if (this.#bodyDir && slot.hash) writeFileSync(join(this.#bodyDir, slot.hash), slot.text);
    })().catch(() => undefined);
  }

  /** A step begins. */
  begins(title: string): void {
    this.push({ kind: 'step', sub: 'start', title });
  }

  /** The page a row comes from; none for one that no page brought. */
  pageOf(row: WatchRow): Page | undefined {
    return this.#from.get(row);
  }

  /** Add a row, of the step given (of none without one), from a page that brought it. */
  push(r: WatchInput, step?: Pick<WatchStep, 'title' | 'ref'>, from?: Page): WatchRow | undefined {
    if (this.#kinds && !this.#kinds.has(r.kind)) return undefined;
    const row: WatchRow = {
      seq: ++this.#seq,
      at: new Date().toISOString(),
      ...r,
      ...(step ? { step: step.title, stepRef: step.ref } : {}),
    } as WatchRow;
    for (const [k, v] of Object.entries(row)) if (v === undefined || v === '') delete row[k];
    followWords(row);
    maskWords(row);
    if (from) this.#from.set(row, from);
    this.rows.push(row);
    if (this.rows.length > this.#ring) this.rows.splice(0, this.rows.length - this.#ring);
    if (this.#file) {
      try {
        if (existsSync(this.#file) && statSync(this.#file).size > this.#maxKb * 1024)
          renameSync(this.#file, `${this.#file}.1`);
        appendFileSync(this.#file, `${JSON.stringify(row)}\n`);
      } catch {
        // A full disk must not break the test being watched.
      }
    }
    for (const w of this.#waiters) w(row);
    return row;
  }

  /**
   * Hear its rows again with what is known to be a secret by now: a page may have said one in its own way here
   * alone, and other files of the run hold what it said.
   */
  hearAgain(): void {
    for (const row of this.rows) {
      followWords(row);
      for (const [, v] of wordsIn(row)) masker.withoutTyped(v);
    }
  }

  /**
   * Mask its rows and its answers again, those kept and those written: a page may say how a secret begins
   * once before it is seen to repeat it, and what is known by now is known of those too. `less` takes what
   * else is known of a page's words out of the rows: the parts it cut a secret into.
   */
  maskAgain(less?: (text: string) => string): void {
    const again = (row: WatchRow) => {
      maskWords(row, less);
      for (const k of SAID) if (typeof row[k] === 'string') row[k] = masked(row[k]);
      return row;
    };
    this.rows.forEach(again);
    for (const b of this.#bodies.values()) {
      maskAnswer(b);
      const text = b.text && String(words(b.text));
      if (text === b.text) continue;
      b.text = text;
      if (this.#bodyDir && b.hash) writeFileSync(join(this.#bodyDir, b.hash), text ?? '');
    }
    for (const file of this.#file ? [`${this.#file}.1`, this.#file] : [])
      if (existsSync(file))
        writeFileSync(
          file,
          readFileSync(file, 'utf8').replace(/^.+$/gm, (line) => JSON.stringify(again(JSON.parse(line)))),
        );
  }

  /** Call fn with every row from now on; returns the way to stop. */
  onRow(fn: (row: WatchRow) => void): () => void {
    this.#waiters.add(fn);
    return () => this.#waiters.delete(fn);
  }

  /** Rows after a cursor, filtered: kinds, a text or re: pattern, a lowest level; the newest `limit`. */
  read(q: WatchQuery = {}): { rows: WatchRow[]; next: number } {
    let out = this.rows.filter((r) => matches(r, q));
    if (q.limit && q.limit > 0) out = out.slice(-q.limit);
    else out = out.slice(0, 200);
    const next = out.length ? out[out.length - 1].seq : Math.max(q.since ?? 0, 0);
    return { rows: q.fields?.length ? out.map((r) => project(r, q.fields!)) : out, next };
  }

  /** Wait until a matching row arrives (or the time is up); gives back the matching rows. */
  async wait(q: WatchQuery, ms: number): Promise<{ rows: WatchRow[]; next: number }> {
    const now = this.read(q);
    if (now.rows.length) return now;
    return new Promise((res) => {
      const done = () => {
        clearTimeout(t);
        this.#waiters.delete(w);
        res(this.read(q));
      };
      const w: Waiter = (row) => {
        if (matches(row, q)) setTimeout(done, 0);
      };
      const t = setTimeout(done, ms);
      this.#waiters.add(w);
    });
  }

  /**
   * A Dialog opened in a browser of a page it watches. That page waits for an answer: a session says that it is
   * blocked until one is given. A tab so new that nobody was told of it yet is one that a watched page opened.
   */
  async #dialog(d: Dialog): Promise<void> {
    const page = d.page() ?? undefined;
    if (page && this.#own === 'agent' && !this.#pages.has(page)) {
      const opener = await page.opener().catch(() => null);
      if (!opener || !this.#pages.has(opener)) {
        // In a person's own browser the other tabs are none of the session's: Playwright leaves none of them asking.
        if (!watched.has(page) && !(opener && watched.has(opener))) await d.dismiss().catch(() => {});
        return;
      }
    }
    const row = this.push(
      { kind: 'dialog', sub: d.type(), text: cap(d.message()) },
      page && this.#stepOf(page),
      page,
    );
    this.openDialog = { type: d.type(), message: cap(d.message()), seq: row?.seq ?? 0, answer: d };
    this.lastDialog.now = { said: d.message() };
  }

  /**
   * Watch a page: Playwright events, the change feed, and Chromium's own log. A row is of the step that
   * runs on the page as it comes, and all that a request brings is of the step that sent it.
   */
  async attach(page: Page, o: { page?: boolean } = {}): Promise<void> {
    if (this.#pages.has(page)) return;
    this.#pages.add(page);
    watched.add(page);
    if (!this.#hears.has(page.context())) hearDialogs(page.context(), (d) => this.#dialog(d));
    this.#hears.add(page.context());
    const req = new WeakMap<Request, { id: number; t0: number; step?: WatchStep }>();
    const push = (r: WatchInput) => this.push(r, this.#stepOf(page), page);
    const pushNet = (r: Request, row: WatchInput) => {
      const sent = req.get(r);
      return this.push(row, sent ? sent.step : this.#stepOf(page), page);
    };
    page.on('console', (m) => {
      const hit = new Set<string>();
      const loc = m.location();
      const row = push({
        kind: 'console',
        sub: m.type(),
        level: siteIcon(loc?.url) ? 'info' : levelOf(m.type()),
        text: cap(redactText(m.text(), hit)),
        ...(loc?.url ? { where: `${loc.url}:${loc.lineNumber + 1}` } : {}),
        ...(hit.size ? { redacted: [...hit] } : {}),
      });
      const handles = m.args();
      if (row && handles.length)
        void Promise.all(handles.slice(0, 3).map((h) => h.jsonValue().catch(() => undefined))).then(
          (vals) => {
            const args = vals
              .filter((v) => v !== undefined && typeof v !== 'string')
              .map((v) => cap(JSON.stringify(v), 80));
            if (args.length) row.args = words(args);
          },
        );
    });
    page.on('pageerror', (e) => {
      const hit = new Set<string>();
      const frames = (e.stack ?? '')
        .split('\n')
        .slice(1)
        .map((l) => l.trim().replace(/^at\s+/, ''))
        .filter(Boolean)
        .slice(0, 20);
      // As they may be kept now, not once the frame is mapped: a secret may be typed at this moment.
      const text = cap(redactText(e.message.split('\n')[0], hit));
      const said = words(frames) as string[];
      const first = frames[0];
      const step = this.#stepOf(page);
      // Map before the row is published, so a reader never sees the generated frame first.
      void (async () => {
        const mapped = first ? await mappedFrame(first).catch(() => undefined) : undefined;
        const stack = mapped ? [mapped, ...said.slice(1)] : said;
        const row = { sub: 'exception', level: 'error', text, ...(stack.length ? { stack } : {}) };
        this.push({ kind: 'error', ...row }, step, page);
      })();
    });
    page.on('request', (r) => {
      const hit = new Set<string>();
      const id = ++this.#requests;
      const from = r.redirectedFrom();
      req.set(r, { id, t0: Date.now(), step: from ? req.get(from)?.step : this.#stepOf(page) });
      pushNet(r, {
        kind: 'net',
        sub: 'request',
        id,
        method: r.method(),
        url: redactUrl(r.url(), hit),
        type: r.resourceType(),
        ...(r.resourceType() === 'fetch' || r.resourceType() === 'xhr'
          ? { headers: headers(r.headers(), hit), ...bodyOf(r.postData(), hit) }
          : {}),
        ...(hit.size ? { redacted: [...hit] } : {}),
      });
    });
    page.on('response', (res) => {
      const r = res.request();
      const m = req.get(r);
      pushNet(r, {
        kind: 'net',
        sub: 'response',
        id: m?.id,
        status: res.status(),
        ...(res.status() >= 400 ? { level: res.status() >= 500 ? 'error' : 'warn' } : {}),
        ms: m ? Date.now() - m.t0 : undefined,
        mime: res.headers()['content-type']?.split(';')[0],
        ...causeOf(r),
        url: m ? undefined : redactUrl(r.url(), new Set()),
      });
    });
    const netMeta = new Map<
      string,
      {
        protocol?: string;
        via?: string;
        renderBlocking?: string;
        initiator?: string;
        stack?: string[];
        cause?: 'step' | 'background';
      }
    >();
    /** Who started it, where its async stack was kept: said with its answer and its failure too. */
    const causeOf = (r: Request) => {
      const cause = netMeta.get(r.url())?.cause;
      return cause ? { cause } : {};
    };
    const chainOf = (r: Request): string[] => {
      const chain: string[] = [];
      let cur = r.redirectedFrom();
      while (cur && chain.length < 6) {
        chain.unshift(redactUrl(cur.url(), new Set()));
        cur = cur.redirectedFrom();
      }
      return chain;
    };
    page.on('requestfinished', async (r) => {
      const m = req.get(r);
      const size = await r.sizes().catch(() => undefined);
      const timing = r.timing();
      const meta = netMeta.get(r.url());
      const redirects = chainOf(r);
      pushNet(r, {
        kind: 'net',
        sub: 'finished',
        id: m?.id,
        ms: m ? Date.now() - m.t0 : undefined,
        bytes: size?.responseBodySize,
        ...netTimings(timing),
        ...(meta?.protocol ? { protocol: meta.protocol } : {}),
        ...(meta?.via ? { via: meta.via } : {}),
        ...(meta?.renderBlocking ? { renderBlocking: meta.renderBlocking } : {}),
        ...(meta?.initiator ? { initiator: meta.initiator } : {}),
        ...(meta?.stack ? { stack: meta.stack, cause: meta.cause } : {}),
        ...(redirects.length ? { redirects } : {}),
      });
      if (m)
        this.#keepBody(String(m.id), r, {
          bytes: size?.responseBodySize,
          protocol: meta?.protocol,
          via: meta?.via,
          initiator: meta?.initiator,
          redirects,
          timing: netTimings(timing),
        });
    });
    page.on('requestfailed', (r) => {
      const m = req.get(r);
      pushNet(r, {
        kind: 'net',
        sub: 'failed',
        level: 'error',
        id: m?.id,
        method: r.method(),
        url: redactUrl(r.url(), new Set()),
        text: r.failure()?.errorText,
        ...causeOf(r),
        ...(codeOf(r.failure()?.errorText) ? { code: codeOf(r.failure()?.errorText) } : {}),
      });
    });
    page.on('websocket', (ws) => {
      const url = redactUrl(ws.url(), new Set());
      push({ kind: 'ws', sub: 'opened', url });
      const frame = (sub: string) => (f: { payload: string | Buffer }) =>
        push({
          kind: 'ws',
          sub,
          url,
          text: capFrame(String(f.payload), this.#frameBytes),
          bytes: f.payload.length,
        });
      ws.on('framesent', frame('sent'));
      ws.on('framereceived', frame('received'));
      ws.on('close', () => push({ kind: 'ws', sub: 'closed', url }));
    });
    // A crash: Playwright's own event, since Inspector events need a domain the watch does not enable.
    page.on('crash', () =>
      this.#once('crash', () =>
        push({ kind: 'log', sub: 'crash', level: 'error', text: 'the page crashed' }),
      ),
    );
    page.on('download', (d) =>
      push({ kind: 'download', sub: 'started', file: d.suggestedFilename(), url: d.url() }),
    );
    page.on('popup', (p) => {
      push({ kind: 'popup', sub: 'opened', url: p.url() });
      this.#openers.set(p, page);
      void this.attach(p, o);
    });
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) push({ kind: 'nav', sub: 'committed', url: redactUrl(f.url(), new Set()) });
    });
    page.on('close', () => push({ kind: 'nav', sub: 'closed' }));
    if (o.page !== false) {
      // The person's own input and the page's changes, from the change feed the moment they happen.
      const feed = feedOf(page);
      feed.onRow((r) => {
        // The tab sends no times (nothing time-stamped ever passes through it); the time is taken
        // here, and a pointer path's points come as "ms before it was sent".
        const now = Date.now();
        const pts = r.pts as [number, number, number][] | undefined;
        // The agent's own input is marked as the agent's, and its pointer path is not kept:
        // only the person's input is `person: true`, with its path.
        const own = r.kind === 'input' && this.#byOwn(now);
        if (r.kind === 'input') this.#quietSince = now;
        if (own && r.sub === 'path') return;
        push({
          ...r,
          ...(Array.isArray(pts) ? { pts: pts.map(([ago, x, y]) => [now - ago, x, y]) } : {}),
          ...(/^(down|up|wheel)$/.test(String(r.sub)) ? { t: now } : {}),
          ...(r.kind === 'input' ? (own ? { by: this.#own } : { person: true }) : {}),
        });
      });
      await feed.keep('input').catch(() => {});
    }
    // Chromium's own log: violations, interventions, deprecations.
    try {
      const cdp = await openSession(page);
      const onLog = (e: { entry: { source: string; level: string; text: string; url?: string } }) => {
        if (
          e.entry.source === 'javascript' ||
          e.entry.source === 'console-api' ||
          e.entry.source === 'network'
        )
          return;
        push({
          kind: 'log',
          sub: e.entry.source,
          level: levelOf(e.entry.level),
          text: cap(redactText(e.entry.text, new Set())),
          ...(e.entry.url ? { where: e.entry.url } : {}),
        });
      };
      const onIssue = (payload: unknown) => {
        const e = payload as { issue: { code: string; details?: Record<string, unknown> } };
        const d = e.issue.details ?? {};
        const inner = Object.values(d)[0] as Record<string, unknown> | undefined;
        const url =
          (inner?.request as { url?: string } | undefined)?.url ??
          (inner?.blockedURL as string | undefined) ??
          (inner?.insecureURL as string | undefined) ??
          (inner?.cookieUrl as string | undefined);
        const cors = (inner?.corsErrorStatus as { corsError?: string } | undefined)?.corsError;
        const why0 = Object.entries(inner ?? {})
          .filter(([k, v]) => typeof v === 'string' && /reason|status|type|violat/i.test(k))
          .map(([k, v]) => `${k}: ${v}`)
          .slice(0, 3)
          .join('; ');
        const why = [cors, why0].filter(Boolean).join('; ');
        const text = cap(`${e.issue.code.replace(/Issue$/, '')}${why ? ` (${why})` : ''}`);
        this.#once(`issue:${e.issue.code}:${url ?? ''}`, () =>
          push({
            kind: 'log',
            sub: 'issue',
            level: 'warn',
            code: e.issue.code.replace(/Issue$/, ''),
            text,
            ...(url ? { where: cap(redactText(url, new Set())) } : {}),
          }),
        );
      };
      await cdp.send('Log.enable');
      // Log.enable alone does not emit violations. The report does, on this session.
      await cdp.send('Log.startViolationsReport', VIOLATIONS as never).catch(() => {});
      cdp.on('Log.entryAdded', (e) => this.#once(`log:${e.entry.source}:${e.entry.text}`, () => onLog(e)));
      // DevTools' Issues panel (Audits): CORS, mixed content, cookies, forms without labels, ...
      // An agent asked "why don't these images load?" reads the answer here.
      await cdp.send('Audits.enable').catch(() => {});
      cdp.on('Audits.issueAdded', onIssue);
      // EventSource frames. The text is capped by the frame-size setting.
      await cdp.send('Network.enable').catch(() => {});
      this.#cdps.add(cdp);
      if (this.#stacks) await asyncStacks(cdp, true);
      const asks = new PageAsks();
      cdp.on('Network.requestWillBeSent', (e) => {
        const ev = e as { request: { url: string }; initiator?: { type?: string; stack?: CallStack } };
        const frame = ev.initiator?.stack?.callFrames?.[0];
        const prev = netMeta.get(ev.request.url) ?? {};
        // At the density dense the async stack says who started it: the step's input, or the background.
        const sent = this.#stacks ? ev.initiator?.stack : undefined;
        const led = sent && asks.led(sent, ev.request.url, this.#ownInputs ? Infinity : this.#quietSince);
        netMeta.set(ev.request.url, {
          ...prev,
          initiator: frame ? `${frame.url}:${frame.lineNumber + 1}` : ev.initiator?.type,
          ...(sent ? { stack: stackLines(sent), cause: this.#causeOf(page, !!led) } : {}),
        });
      });
      cdp.on('Network.responseReceived', (e) => {
        const ev = e as {
          response: {
            url: string;
            protocol?: string;
            fromDiskCache?: boolean;
            fromServiceWorker?: boolean;
            renderBlocking?: string;
          };
        };
        const prev = netMeta.get(ev.response.url) ?? {};
        const via = ev.response.fromServiceWorker
          ? 'service-worker'
          : ev.response.fromDiskCache
            ? 'cache'
            : undefined;
        netMeta.set(ev.response.url, {
          ...prev,
          ...(ev.response.protocol ? { protocol: ev.response.protocol } : {}),
          ...(via ? { via } : {}),
          ...(ev.response.renderBlocking ? { renderBlocking: ev.response.renderBlocking } : {}),
        });
      });
      cdp.on('Inspector.targetCrashed', () =>
        this.#once('crash', () =>
          push({ kind: 'log', sub: 'crash', level: 'error', text: 'the page crashed' }),
        ),
      );
      // A history navigation that missed the back-forward cache: a Page event, sent only to a
      // session that enabled the Page domain, and only where the browser has the cache on.
      if (this.#backForwardCache) {
        await cdp.send('Page.enable').catch(() => {});
        cdp.on('Page.backForwardCacheNotUsed', (e) => {
          const ev = e as { notRestoredExplanations?: { reason?: string }[] };
          const reason = ev.notRestoredExplanations?.[0]?.reason ?? 'not restored';
          push({ kind: 'log', sub: 'bfcache', level: 'warn', text: cap(reason) });
        });
      }
      cdp.on('Network.eventSourceMessageReceived', (e) => {
        push({
          kind: 'net',
          sub: 'eventsource',
          id: e.requestId,
          ...(e.eventName ? { name: e.eventName } : {}),
          text: capFrame(String(e.data ?? ''), this.#frameBytes),
        });
      });
      // A dedicated worker is a child of this page. Flattened events for a session Playwright
      // did not create are dropped, so the worker stays unflattened and its Log and Audits
      // events come back as messages here. Chrome refuses violation reports on a worker
      // ("Violations are not supported for this target"); issues and console still arrive.
      // The page is not paused.
      await cdp.send('Target.setAutoAttach', {
        autoAttach: true,
        waitForDebuggerOnStart: false,
        flatten: false,
      });
      cdp.on('Target.attachedToTarget', (ev) => {
        const type = ev.targetInfo?.type;
        if (type !== 'worker' && type !== 'iframe' && type !== 'service_worker') return;
        const message = (method: string) => JSON.stringify({ id: 1, method, params: {} });
        void cdp
          .send('Target.sendMessageToTarget', { sessionId: ev.sessionId, message: message('Log.enable') })
          .catch(() => {});
        void cdp
          .send('Target.sendMessageToTarget', { sessionId: ev.sessionId, message: message('Audits.enable') })
          .catch(() => {});
      });
      cdp.on('Target.receivedMessageFromTarget', (ev) => {
        let msg: { method?: string; params?: unknown };
        try {
          msg = JSON.parse(ev.message) as { method?: string; params?: unknown };
        } catch {
          return;
        }
        if (msg.method === 'Log.entryAdded') onLog(msg.params as Parameters<typeof onLog>[0]);
        if (msg.method === 'Audits.issueAdded') onIssue(msg.params);
      });
      // A cross-site iframe's long task is not mirrored onto this page session. The frame
      // session Playwright already attached can start the same violations report.
      const arm = () => this.#armFrames(page, onLog);
      arm();
      page.on('framenavigated', arm);
      page.on('frameattached', arm);
    } catch {
      // Not Chromium: Playwright's own events still cover the rest.
    }
  }

  /** One row per issue or violation, even when two sessions report it. */
  #once(key: string, push: () => void): void {
    const now = Date.now();
    const prev = this.#recent.get(key);
    if (prev !== undefined && now - prev < 1000) return;
    this.#recent.set(key, now);
    if (this.#recent.size > 200) {
      for (const [k, t] of this.#recent) if (now - t > 1000) this.#recent.delete(k);
    }
    push();
  }

  #armFrames(
    page: Page,
    onLog: (e: { entry: { source: string; level: string; text: string; url?: string } }) => void,
  ): void {
    for (const client of childFrameSessions(page)) {
      if (this.#armed.has(client)) continue;
      this.#armed.add(client);
      client.on('Log.entryAdded', (payload) => {
        const e = payload as { entry: { source: string; level: string; text: string; url?: string } };
        if (!e?.entry) return;
        this.#once(`log:${e.entry.source}:${e.entry.text}`, () => onLog(e));
      });
      void client.send('Log.enable', {}).catch(() => {});
      void client.send('Log.startViolationsReport', VIOLATIONS).catch(() => {});
    }
  }
}

interface WatchQuery {
  since?: number;
  kinds?: string[];
  /** Text anywhere in the row, or re:<regular expression>. */
  match?: string;
  /** The lowest level: debug, info, warn, error. */
  level?: string;
  limit?: number;
  fields?: string[];
  /** Only the person's own input (and chat answers recorded as input rows). */
  human?: boolean;
  /**
   * Keep the agent's own input rows (by: agent). Left out by default: the
   * agent knows what it did, and one press is four rows.
   */
  agent?: boolean;
}

const LEVELS = ['debug', 'info', 'warn', 'error'];
/**
 * The site's icon, which the browser asks for by itself: a site that has none is no error of the page.
 * Playwright tells no request for it, and the console's line of it says where it was asked.
 */
const siteIcon = (url: string | undefined): boolean => /\/favicon\.ico(\?|$)/.test(url ?? '');

function levelOf(t: string): string {
  if (/err|assert|severe/i.test(t)) return 'error';
  if (/warn/i.test(t)) return 'warn';
  if (/debug|verbose|trace/i.test(t)) return 'debug';
  return 'info';
}

function matches(r: WatchRow, q: WatchQuery): boolean {
  if (q.since !== undefined && r.seq <= q.since) return false;
  if (q.kinds?.length && !q.kinds.includes(r.kind)) return false;
  if (q.human && !(r.kind === 'input' && r.person)) return false;
  if (!q.agent && r.kind === 'input' && r.by === 'agent') return false;
  if (q.level) {
    const want = LEVELS.indexOf(q.level);
    const have = LEVELS.indexOf(String(r.level ?? 'info'));
    if (want > 0 && have < want) return false;
  }
  if (q.match) {
    const text = JSON.stringify(r);
    if (q.match.startsWith('re:')) {
      if (!new RegExp(q.match.slice(3), 'i').test(text)) return false;
    } else if (!text.toLowerCase().includes(q.match.toLowerCase())) return false;
  }
  return true;
}

function project(r: WatchRow, fields: string[]): WatchRow {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (f in r) out[f] = r[f];
  return out as WatchRow;
}

/**
 * A short diagnosis for an agent: what failed, then the evidence most likely to explain it
 * (errors with their first frame, failed and 4xx/5xx requests, console errors and warnings, the
 * person's last input, what was running), as plain lines.
 */
export function diagnose(
  rows: WatchRow[],
  failure?: { title?: string; message?: string; step?: string },
): string {
  const lines: string[] = [];
  if (failure) {
    lines.push(`failure: ${failure.title ?? ''}${failure.step ? ` at step "${failure.step}"` : ''}`.trim());
    if (failure.message) lines.push(`message: ${toldShort(failure.message.split('\n')[0], 300)}`);
  }
  const reqs = new Map<number, WatchRow>();
  for (const r of rows) if (r.kind === 'net' && r.sub === 'request') reqs.set(r.id as number, r);
  const errors = rows.filter((r) => r.kind === 'error');
  const badNet = rows.filter(
    (r) => r.kind === 'net' && (r.sub === 'failed' || (r.sub === 'response' && Number(r.status) >= 400)),
  );
  const consoleBad = rows.filter(
    (r) => (r.kind === 'console' || r.kind === 'log') && (r.level === 'error' || r.level === 'warn'),
  );
  const input = rows.filter((r) => r.kind === 'input' && r.person).slice(-3);
  const steps = rows.filter((r) => r.kind === 'step').slice(-3);
  if (errors.length) {
    lines.push(`page errors (${errors.length}):`);
    for (const e of errors.slice(-5))
      lines.push(
        `  #${e.seq} ${e.text}${(e.stack as string[] | undefined)?.[0] ? ` @ ${(e.stack as string[])[0]}` : ''}${e.step ? ` [${e.step}]` : ''}`,
      );
  }
  if (badNet.length) {
    lines.push(`requests that failed or returned an error (${badNet.length}):`);
    for (const n of badNet.slice(-8)) {
      const rq = reqs.get(n.id as number);
      lines.push(
        `  #${n.seq} ${rq?.method ?? n.method ?? ''} ${rq?.url ?? n.url ?? ''} -> ${n.status ?? n.text ?? 'failed'}${n.ms !== undefined ? ` (${n.ms} ms)` : ''}`,
      );
    }
  }
  if (consoleBad.length) {
    lines.push(`console errors and warnings (${consoleBad.length}):`);
    for (const c of consoleBad.slice(-6))
      lines.push(`  #${c.seq} ${c.level} ${toldShort(String(c.text), 200)}${c.where ? ` @ ${c.where}` : ''}`);
  }
  if (input.length) {
    // In a test run this is the test's own input; in the Workbench, the person's.
    lines.push('the last input on the page:');
    for (const i of input) lines.push(`  #${i.seq} ${i.sub} ${i.target ?? ''}${i.key ? ` ${i.key}` : ''}`);
  }
  if (steps.length) lines.push(`last steps: ${steps.map((s) => `"${s.title}"`).join(' -> ')}`);
  if (lines.length <= (failure ? 2 : 0))
    lines.push('nothing unusual in the page: no errors, failed requests or console errors');
  return `${lines.join('\n')}\n`;
}

/**
 * A stack as lines, the request's own first: each line is how that part was reached (none for the
 * first; setTimeout, Promise.then, ...) and its first function with where it is.
 */
function stackLines(s: CallStack): string[] {
  const out: string[] = [];
  for (let x: CallStack | undefined = s; x && out.length < 12; x = x.parent) {
    const f = x.callFrames?.[0];
    const at = f ? `${f.functionName || '(anonymous)'} ${f.url}:${f.lineNumber + 1}` : '';
    out.push([out.length ? (x.description ?? 'async') : '', at].filter(Boolean).join(' '));
  }
  return out;
}

/** Async stacks on (Chrome keeps them only while its debugger is on, on this session) or off. */
async function asyncStacks(c: CrSession, on: boolean): Promise<void> {
  if (on) {
    await c.send('Debugger.enable').catch(() => undefined);
    await c.send('Debugger.setAsyncCallStackDepth', { maxDepth: 32 }).catch(() => undefined);
  } else {
    await c.send('Debugger.setAsyncCallStackDepth', { maxDepth: 0 }).catch(() => undefined);
    await c.send('Debugger.disable').catch(() => undefined);
  }
}
