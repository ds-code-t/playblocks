// Watching the browser (Phase 51): one event stream per page, shaped for agents to read cheaply.
// Every row is one flat JSON object: seq (the cursor), at, kind, sub, the kind's own fields, and
// the step that was running. Kinds: console, error, net, ws, dialog, download, nav, popup, input
// (the person's own trusted clicks, keys, typing, changes and submits, pushed at once through a
// page binding), dom (summarised mutations), log (Chromium's violations and interventions),
// cdp (a subscribed DevTools event), step.
// Rows live in a ring and can spill to an NDJSON file; secrets are redacted before anything is kept.
import { createHash } from 'node:crypto';
import { isSecretField } from '../driver/index.ts';
import { appendFileSync, existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Page, Request } from '@playwright/test';
import { mappedFrame } from './sourcemap.ts';
import { netTimings } from './timing.ts';

export type WatchKind =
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

export interface WatchOptions {
  /** Rows kept in memory (default 5000). */
  ring?: number;
  /** Spill every row to this NDJSON file (rotated once at maxKb). */
  file?: string;
  maxKb?: number;
  /** Kinds to keep (default all). */
  kinds?: WatchKind[];
  /** Watch the person's input and DOM changes inside the page (default true). */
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
  /** Bytes kept from one response body (default 256 KB). Dense mode raises it. */
  bodyCap?: number;
}

/** Bytes of a response body kept unless the session asks for the dense cap. */
export const BODY_CAP = 256 * 1024;
/** Bytes of a response body kept when the session is started dense. */
export const BODY_CAP_DENSE = 4 * 1024 * 1024;

/** A response body kept on the computer. The text is redacted and capped. The reply never includes it. */
export interface NetBody {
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

/** How much of a WebSocket or EventSource frame is kept. The shipped default is 200 characters. */
export function frameBytes(override?: number): number {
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
    } else out[k] = v.length > 300 ? `${v.slice(0, 300)}…` : v;
  }
  return out;
}

const cap = (t: string) => (t.length > TEXT_CAP ? `${t.slice(0, TEXT_CAP)}…` : t);

/** The in-page half: trusted input and mutation summaries, pushed to the binding at once. */
const PAGE_SCRIPT = `(() => {
  // Marked on the document's root: a rewritten document (document.open) gets the listeners again.
  const root = document.documentElement;
  if (!root || root.__pbWatch) return;
  root.__pbWatch = true;
  const send = (row) => { try { window.__pbWatchPush(JSON.stringify(row)); } catch {} };
  const ours = (el) => el && el.closest && el.closest('[data-pb-overlay]');
  const name = (el) => {
    if (!el || el.nodeType !== 1) return '';
    const label = el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].textContent) || el.getAttribute('placeholder') || el.getAttribute('name') || (el.textContent || '').trim();
    const role = el.getAttribute('role') || el.tagName.toLowerCase();
    return role + (label ? ' "' + String(label).trim().slice(0, 60) + '"' : '') + (el.id ? ' #' + el.id : '');
  };
  // The one rule for secret fields (src/driver/secret.ts, round 8, R8-4).
  const secret = ${isSecretField.toString()};
  for (const t of ['click', 'dblclick', 'contextmenu', 'change', 'submit', 'focusin']) {
    addEventListener(t, (e) => {
      if (!e.isTrusted || ours(e.target)) return;
      const el = e.target;
      const row = { kind: 'input', sub: t === 'focusin' ? 'focus' : t, target: name(el) };
      if ('clientX' in e && t !== 'change' && t !== 'submit') { row.x = Math.round(e.clientX); row.y = Math.round(e.clientY); }
      if (t === 'change' && 'value' in el) row.value = secret(el) ? '[redacted]' : String(el.value).slice(0, 200);
      send(row);
    }, true);
  }
  let typed = null;
  addEventListener('keydown', (e) => {
    if (!e.isTrusted || ours(e.target)) return;
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Typing is summarised: one row when the person stops (or moves on).
      if (!typed) typed = { target: e.target, n: 0 };
      typed.n++;
      clearTimeout(typed.timer);
      typed.timer = setTimeout(() => { send({ kind: 'input', sub: 'type', target: name(typed.target), chars: typed.n }); typed = null; }, 400);
      return;
    }
    const mods = ['Control', 'Shift', 'Alt', 'Meta'].filter((m) => e.getModifierState(m));
    send({ kind: 'input', sub: 'key', key: [...mods, e.key].join('+'), target: name(e.target) });
  }, true);
  // The input track: the pointer's path with its times, as
  // trusted input of any kind (PlayBlocks', plain Playwright's, a person's): moves sampled at most
  // 20 a second and sent in batches, presses, releases and the wheel at once.
  let path = [], pathTimer = null, lastMove = 0;
  const flushPath = () => { pathTimer = null; const now = Date.now(); if (path.length) send({ kind: 'input', sub: 'path', pts: path.map(([pt, x, y]) => [now - pt, x, y]) }); path = []; };
  addEventListener('pointermove', (e) => {
    if (!e.isTrusted) return;
    const t = Date.now();
    if (t - lastMove < 50) return;
    lastMove = t;
    path.push([t, Math.round(e.clientX), Math.round(e.clientY)]);
    if (!pathTimer) pathTimer = setTimeout(flushPath, 250);
  }, true);
  for (const t of ['pointerdown', 'pointerup']) addEventListener(t, (e) => {
    if (!e.isTrusted || ours(e.target)) return;
    flushPath();
    send({ kind: 'input', sub: t === 'pointerdown' ? 'down' : 'up', x: Math.round(e.clientX), y: Math.round(e.clientY), button: e.button });
  }, true);
  addEventListener('wheel', (e) => {
    if (!e.isTrusted) return;
    send({ kind: 'input', sub: 'wheel', x: Math.round(e.clientX), y: Math.round(e.clientY), dx: Math.round(e.deltaX), dy: Math.round(e.deltaY) });
  }, { capture: true, passive: true });
  // Something notable appeared: a dialog, an alert, a toast, a menu, a tooltip,
  // anything floating on top. The Node side takes its picture and composite at once.
  const NOTABLE = new Set(['dialog', 'alertdialog', 'alert', 'status', 'tooltip', 'menu', 'listbox']);
  const notable = (el) => {
    if (!el || el.nodeType !== 1 || ours(el)) return false;
    const role = el.getAttribute('role') || (el.tagName === 'DIALOG' ? 'dialog' : '');
    if (NOTABLE.has(role) || el.getAttribute('aria-modal') === 'true' || el.hasAttribute('popover')) return true;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'absolute') return false;
    const z = Number(cs.zIndex);
    const r = el.getBoundingClientRect();
    return z >= 100 && r.width >= 40 && r.height >= 16 && cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  let lastNotable = 0;
  const appeared = (el) => {
    const t = Date.now();
    if (t - lastNotable < 300) return;
    lastNotable = t;
    send({ kind: 'dom', sub: 'appeared', role: el.getAttribute('role') || el.tagName.toLowerCase(), target: name(el) });
  };
  let added = 0, removed = 0, attrs = 0, where = new Set(), timer = null;
  const flush = () => { timer = null; if (added || removed || attrs) send({ kind: 'dom', sub: 'mutation', added, removed, attrs, where: [...where].slice(0, 5) }); added = removed = attrs = 0; where = new Set(); };
  const mo = new MutationObserver((list) => {
    let checked = 0;
    for (const m of list) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (ours(el)) continue;
      added += m.addedNodes.length; removed += m.removedNodes.length; if (m.type === 'attributes') attrs++;
      // At most 20 added elements looked at per batch: a page that redraws a huge grid stays cheap.
      for (const n of m.addedNodes) { if (n.nodeType !== 1 || checked++ > 20) continue; if (notable(n)) { appeared(n); break; } }
      if (m.type === 'attributes' && (m.attributeName === 'open' || m.attributeName === 'hidden' || m.attributeName === 'class') && checked++ <= 20 && notable(el)) appeared(el);
      if (el && where.size < 5) where.add(name(el).slice(0, 80));
    }
    if (!timer) timer = setTimeout(flush, 250);
  });
  mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'aria-expanded', 'aria-busy', 'disabled', 'open'] });
})();`;

/** Listeners waiting for rows (long polls). */
type Waiter = (row: WatchRow) => void;

/** One page's (or one session's) event stream. */
/**
 * A fetch or XHR request's body, for agents and for "Make a service call":
 * at most 4 KB, and in JSON any field whose name looks secret is masked.
 */
let masker: (text: string) => string = (s) => s;
/** Mask known secrets (values saved under secret keys, secret sources) in what the watch keeps. */
export function setWatchMasker(fn: (text: string) => string): void {
  masker = fn;
}

function bodyOf(body: string | null, hit: Set<string>): { body?: string } {
  if (!body) return {};
  let out = masker(body);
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
  return { body: out.length > 4096 ? `${out.slice(0, 4096)}…` : out };
}

/** A page dialog (alert, confirm, prompt, beforeunload) that is open and not yet answered. */
export interface OpenDialog {
  type: string;
  message: string;
  seq: number;
  answer: { accept(text?: string): Promise<void>; dismiss(): Promise<void> };
}

export class Watch {
  readonly rows: WatchRow[] = [];
  /** The page's open dialog, while it waits for an answer. */
  openDialog?: OpenDialog;
  /** Agent input running now, and when the last one ended: its rows are not the person's (I-1). */
  #agentInputs = 0;
  #agentInputEnded = 0;

  /** The agent starts an input (a click, typing): input rows from now on are its own. */
  agentInputStart(): void {
    this.#agentInputs++;
  }

  /** The agent's input ended. Rows that arrive within 300 ms after it are still its own. */
  agentInputEnd(): void {
    this.#agentInputs = Math.max(0, this.#agentInputs - 1);
    this.#agentInputEnded = Date.now();
  }

  #byAgent(now: number): boolean {
    return this.#agentInputs > 0 || now - this.#agentInputEnded < 300;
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
  #step?: string;
  #pages = new WeakSet<Page>();
  #bodies = new Map<string, NetBody & { pending?: Promise<void> }>();
  #bodyDir?: string;
  #bodyCap: number;

  constructor(o: WatchOptions = {}) {
    this.#ring = o.ring ?? 5000;
    this.#file = o.file;
    this.#maxKb = o.maxKb ?? 8192;
    this.#kinds = o.kinds ? new Set(o.kinds) : undefined;
    this.#frameBytes = frameBytes(o.frameBytes);
    this.#backForwardCache = o.backForwardCache === true;
    this.#bodyDir = o.bodyDir;
    this.#bodyCap = o.bodyCap && o.bodyCap > 0 ? o.bodyCap : BODY_CAP;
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
      const text = redactText(buf.toString('utf8'), hit);
      slot.stored = buf.length;
      slot.text = text.slice(0, this.#bodyCap);
      if (this.#bodyDir && slot.hash) writeFileSync(join(this.#bodyDir, slot.hash), slot.text);
    })().catch(() => undefined);
  }

  /** The step now running: every row carries it until the next one. */
  step(title: string | undefined): void {
    this.#step = title;
    if (title) this.push({ kind: 'step', sub: 'start', title });
  }

  push(r: WatchInput): WatchRow | undefined {
    if (this.#kinds && !this.#kinds.has(r.kind)) return undefined;
    const row: WatchRow = {
      seq: ++this.#seq,
      at: new Date().toISOString(),
      ...r,
      ...(this.#step && r.kind !== 'step' ? { step: this.#step } : {}),
    } as WatchRow;
    for (const [k, v] of Object.entries(row)) if (v === undefined || v === '') delete row[k];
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

  /** Watch a page: Playwright events, the in-page script, and Chromium's own log. */
  async attach(page: Page, o: { page?: boolean } = {}): Promise<void> {
    if (this.#pages.has(page)) return;
    this.#pages.add(page);
    const req = new WeakMap<Request, { id: number; t0: number }>();
    let ids = 0;
    page.on('console', (m) => {
      const hit = new Set<string>();
      const loc = m.location();
      const row = this.push({
        kind: 'console',
        sub: m.type(),
        level: levelOf(m.type()),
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
              .map((v) => JSON.stringify(v).slice(0, 80));
            if (args.length) row.args = args;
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
      const text = cap(redactText(e.message.split('\n')[0], hit));
      const first = frames[0];
      // Map before the row is published, so a reader never sees the generated frame first.
      void (async () => {
        const mapped = first ? await mappedFrame(first).catch(() => undefined) : undefined;
        const stack = mapped ? [mapped, ...frames.slice(1)] : frames;
        this.push({
          kind: 'error',
          sub: 'exception',
          level: 'error',
          text,
          ...(stack.length ? { stack } : {}),
        });
      })();
    });
    page.on('request', (r) => {
      const hit = new Set<string>();
      const id = ++ids;
      req.set(r, { id, t0: Date.now() });
      this.push({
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
      this.push({
        kind: 'net',
        sub: 'response',
        id: m?.id,
        status: res.status(),
        ...(res.status() >= 400 ? { level: res.status() >= 500 ? 'error' : 'warn' } : {}),
        ms: m ? Date.now() - m.t0 : undefined,
        mime: res.headers()['content-type']?.split(';')[0],
        url: m ? undefined : redactUrl(r.url(), new Set()),
      });
    });
    const netMeta = new Map<
      string,
      { protocol?: string; via?: string; renderBlocking?: string; initiator?: string }
    >();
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
      this.push({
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
      this.push({
        kind: 'net',
        sub: 'failed',
        level: 'error',
        id: m?.id,
        method: r.method(),
        url: redactUrl(r.url(), new Set()),
        text: r.failure()?.errorText,
        ...(codeOf(r.failure()?.errorText) ? { code: codeOf(r.failure()?.errorText) } : {}),
      });
    });
    page.on('websocket', (ws) => {
      const url = redactUrl(ws.url(), new Set());
      this.push({ kind: 'ws', sub: 'opened', url });
      const frame = (sub: string) => (f: { payload: string | Buffer }) =>
        this.push({
          kind: 'ws',
          sub,
          url,
          text: String(f.payload).slice(0, this.#frameBytes),
          bytes: f.payload.length,
        });
      ws.on('framesent', frame('sent'));
      ws.on('framereceived', frame('received'));
      ws.on('close', () => this.push({ kind: 'ws', sub: 'closed', url }));
    });
    // A crash (B-2): Playwright's own event, since Inspector events need a domain the watch does not enable.
    page.on('crash', () =>
      this.#once('crash', () =>
        this.push({ kind: 'log', sub: 'crash', level: 'error', text: 'the page crashed' }),
      ),
    );
    page.on('dialog', (d) => {
      // With a listener, Playwright leaves the dialog open: the page waits for an answer, and the
      // session reports it as a blocking state until `dialog accept|dismiss` answers it.
      const row = this.push({ kind: 'dialog', sub: d.type(), text: cap(d.message()) });
      this.openDialog = { type: d.type(), message: cap(d.message()), seq: row?.seq ?? 0, answer: d };
    });
    page.on('download', (d) =>
      this.push({ kind: 'download', sub: 'started', file: d.suggestedFilename(), url: d.url() }),
    );
    page.on('popup', (p) => {
      this.push({ kind: 'popup', sub: 'opened', url: p.url() });
      void this.attach(p, o);
    });
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame())
        this.push({ kind: 'nav', sub: 'committed', url: redactUrl(f.url(), new Set()) });
    });
    page.on('close', () => this.push({ kind: 'nav', sub: 'closed' }));
    if (o.page !== false) {
      // The person's own input and DOM changes, pushed the moment they happen.
      await page
        .exposeBinding('__pbWatchPush', (_src, json: string) => {
          try {
            const r = JSON.parse(json) as WatchInput & { pts?: [number, number, number][] };
            // The page sends no times (R14-1: nothing time-stamped ever passes through the page);
            // the time is taken here, and a pointer path's points come as "ms before it was sent".
            const now = Date.now();
            if (Array.isArray(r.pts)) r.pts = r.pts.map(([ago, x, y]) => [now - ago, x, y]);
            // The agent's own input is marked as the agent's, and its pointer path is not kept (I-1):
            // only the person's input is `person: true`, with its path.
            const agent = r.kind === 'input' && this.#byAgent(now);
            if (agent && r.sub === 'path') return;
            if (r.kind === 'input' || r.kind === 'dom')
              this.push({
                ...r,
                ...(/^(down|up|wheel|appeared)$/.test(String(r.sub)) ? { t: now } : {}),
                ...(r.kind === 'input' ? (agent ? { by: 'agent' } : { person: true }) : {}),
              });
          } catch {}
        })
        .catch(() => {});
      await page
        .addInitScript(`addEventListener('DOMContentLoaded', () => { ${PAGE_SCRIPT} }); ${PAGE_SCRIPT}`)
        .catch(() => {});
      await page.evaluate(PAGE_SCRIPT).catch(() => {});
      // A document written in place (setContent, document.open) gets the listeners again.
      page.on('load', () => void page.evaluate(PAGE_SCRIPT).catch(() => {}));
      page.on('domcontentloaded', () => void page.evaluate(PAGE_SCRIPT).catch(() => {}));
    }
    // Chromium's own log: violations, interventions, deprecations.
    try {
      const cdp = await page.context().newCDPSession(page);
      const onLog = (e: { entry: { source: string; level: string; text: string; url?: string } }) => {
        if (
          e.entry.source === 'javascript' ||
          e.entry.source === 'console-api' ||
          e.entry.source === 'network'
        )
          return;
        this.push({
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
          this.push({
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
      cdp.on('Network.requestWillBeSent', (e) => {
        const ev = e as {
          request: { url: string };
          initiator?: { type?: string; stack?: { callFrames?: { url: string; lineNumber: number }[] } };
        };
        const frame = ev.initiator?.stack?.callFrames?.[0];
        const prev = netMeta.get(ev.request.url) ?? {};
        netMeta.set(ev.request.url, {
          ...prev,
          initiator: frame ? `${frame.url}:${frame.lineNumber + 1}` : ev.initiator?.type,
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
          this.push({ kind: 'log', sub: 'crash', level: 'error', text: 'the page crashed' }),
        ),
      );
      // A history navigation that missed the back-forward cache: a Page event, sent only to a
      // session that enabled the Page domain, and only where the browser has the cache on.
      if (this.#backForwardCache) {
        await cdp.send('Page.enable').catch(() => {});
        cdp.on('Page.backForwardCacheNotUsed', (e) => {
          const ev = e as { notRestoredExplanations?: { reason?: string }[] };
          const reason = ev.notRestoredExplanations?.[0]?.reason ?? 'not restored';
          this.push({ kind: 'log', sub: 'bfcache', level: 'warn', text: cap(reason) });
        });
      }
      cdp.on('Network.eventSourceMessageReceived', (e) => {
        this.push({
          kind: 'net',
          sub: 'eventsource',
          id: e.requestId,
          ...(e.eventName ? { name: e.eventName } : {}),
          text: cap(String(e.data ?? '')).slice(0, this.#frameBytes),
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

export interface WatchQuery {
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
    if (failure.message) lines.push(`message: ${failure.message.split('\n')[0].slice(0, 300)}`);
  }
  const reqs = new Map<number, WatchRow>();
  for (const r of rows) if (r.kind === 'net' && r.sub === 'request') reqs.set(r.id as number, r);
  const errors = rows.filter((r) => r.kind === 'error');
  // A missing favicon is the browser asking on its own, never the page's fault (field trial
  // 2026-12-04: it showed in every diagnosis).
  const favicon = (r: WatchRow) =>
    /\/favicon\.ico(\?|$)/.test(String(reqs.get(r.id as number)?.url ?? r.url ?? ''));
  const badNet = rows.filter(
    (r) =>
      r.kind === 'net' &&
      (r.sub === 'failed' || (r.sub === 'response' && Number(r.status) >= 400)) &&
      !favicon(r),
  );
  const faviconGone = rows.some(
    (r) => r.kind === 'net' && r.sub === 'response' && Number(r.status) === 404 && favicon(r),
  );
  const consoleBad = rows.filter(
    (r) =>
      (r.kind === 'console' || r.kind === 'log') &&
      (r.level === 'error' || r.level === 'warn') &&
      !(
        faviconGone &&
        /Failed to load resource: .*404/.test(String(r.text)) &&
        badNet.every((n) => Number(n.status) !== 404)
      ),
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
      lines.push(`  #${c.seq} ${c.level} ${String(c.text).slice(0, 200)}${c.where ? ` @ ${c.where}` : ''}`);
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
