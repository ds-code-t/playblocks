// The initiator's side of a machine (Dan, 2026-12-06, design part 7): connect once per machine and
// run (TLS pinned to the machine's fingerprint, the GitHub token sent once, the PlayBlocks version
// compared by the server), then drive the machine's lowest layer: desktop backend calls, the
// queue and lease, and tunnels for Playwright's server and an app's DevTools port. Remote mode's
// script runs here; only raw driver calls cross the wire.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { createServer, type Server, type Socket } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { connect as tlsConnect, type TLSSocket } from 'node:tls';
import type { MouseButton, UiaBackend, WindowInfo, WindowTarget } from '../driver-windows/index.ts';
import { PbError } from '../registry/index.ts';
import { sameFingerprint } from './cert.ts';
import type { HostFacts } from './facts.ts';
import type { QueueAnswer, TicketKind } from './queue.ts';
import { relayedSocket, splitAddress } from './relay.ts';
import { DEFAULT_MACHINE_PORT } from './server.ts';
import { playblocksVersion, playwrightVersion } from './version.ts';

/** One entry of the machines list (a template per machine: name, address, port, tags, proxy entry). */
export interface MachineEntry {
  /** The machine's name: the one thing that survives a rebuild. */
  name: string;
  /** Host name or address (host:port works too). */
  address?: string;
  port?: number;
  /** The machine's certificate fingerprint (SHA-256); unset: trusted on first use and remembered. */
  fingerprint?: string;
  /** "system": the machine has a certificate the organisation's CA signed; checked the usual way. */
  tls?: 'pinned' | 'system';
  /** Reach it through a relay (host:port) instead of directly. */
  relay?: string;
  /** Labels used by requirements ("edge", "finance"). */
  tags?: string[];
  /** At least this many tests go to it when it matches (load balancing; default 1). */
  min?: number;
  /** The proxy map's entry its browsers use. */
  proxy?: string;
  notes?: string;
  /** Off: kept in the list, never used. */
  off?: boolean;
}

type HttpAnswer = {
  status: number;
  json: { ok: boolean; result?: unknown; err?: { code: string; msg: string; cause?: string } } & Record<
    string,
    unknown
  >;
};

export type MachineProblem = 'connect' | 'browser' | 'hung' | 'timeout';

export interface ClientOptions {
  /** The GitHub token (default GITHUB_TOKEN or PLAYBLOCKS_GITHUB_TOKEN). */
  token?: string;
  /** The run's id (every connection of one run shares it: the lease does not wait on itself). */
  run: string;
  user?: string;
  /** The initiator's name. */
  initiator?: string;
  /** The relay's key (default PLAYBLOCKS_RELAY_KEY). */
  relayKey?: string;
  /** Where trusted-on-first-use fingerprints are kept (default ~/.playblocks/known-machines.json). */
  knownFile?: string;
  /** A test on the machine itself reaching its own server: the local key, over loopback. */
  localKey?: string;
  /** A desktop call taking longer than this is a hung step (default 120 s). */
  hungMs?: number;
  /** Told about machine problems (benching counts them). */
  onProblem?: (kind: MachineProblem, detail: string) => void;
  /** Told about a warning (a fingerprint trusted on first use). */
  onWarn?: (msg: string) => void;
}

export interface Connected {
  session: string;
  machine: HostFacts & { tags: string[]; slots: number };
  playblocks: string;
  playwright?: string;
  paused?: unknown;
  benched?: unknown;
}

function knownPath(o: ClientOptions): string {
  return (
    o.knownFile ??
    process.env.PLAYBLOCKS_KNOWN_MACHINES ??
    join(homedir(), '.playblocks', 'known-machines.json')
  );
}

function readKnown(file: string): Record<string, string> {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
  } catch {
    return {};
  }
}

export class MachineClient {
  readonly entry: MachineEntry;
  readonly o: ClientOptions;
  session?: string;
  facts?: Connected['machine'];
  #tunnels: Server[] = [];
  #fingerprint?: string;

  constructor(entry: MachineEntry, o: ClientOptions) {
    this.entry = entry;
    this.o = o;
  }

  get #where(): { host: string; port: number } {
    const a = splitAddress(this.entry.address ?? this.entry.name, this.entry.port ?? DEFAULT_MACHINE_PORT);
    return { host: a.host, port: this.entry.port ?? a.port };
  }

  /** A TLS connection to the machine whose certificate has been checked; nothing is sent before. */
  async #socket(): Promise<TLSSocket> {
    const { host, port } = this.#where;
    const raw: Socket | undefined = this.entry.relay
      ? await relayedSocket(
          this.entry.relay,
          this.o.relayKey ?? process.env.PLAYBLOCKS_RELAY_KEY ?? '',
          this.entry.name,
        )
      : undefined;
    const system = this.entry.tls === 'system';
    const sock = tlsConnect({
      ...(raw ? { socket: raw } : { host, port }),
      servername: /^[\d.:]+$/.test(host) ? undefined : host,
      rejectUnauthorized: system,
    });
    await new Promise<void>((done, fail) => {
      sock.once('secureConnect', () => done());
      sock.once('error', (e) =>
        fail(
          new PbError('E_IO', `${this.entry.name} (${host}:${port}) is not reachable: ${e.message}`, {
            possibleCause:
              'the machine server may not be running (playblocks machine status on the machine), or the port or the allowlist may differ',
          }),
        ),
      );
    });
    if (!system) {
      const fp = sock.getPeerCertificate().fingerprint256;
      const file = knownPath(this.o);
      const known = readKnown(file);
      const want = this.entry.fingerprint ?? this.#fingerprint ?? known[this.entry.name];
      if (want && !sameFingerprint(want, fp)) {
        sock.destroy();
        throw new PbError(
          'E_DENIED',
          `${this.entry.name} showed a different certificate than the one trusted before (${fp.slice(0, 23)}..., expected ${want.slice(0, 23)}...)`,
          {
            possibleCause: `the machine may have been rebuilt, or something else may answer at its address (its new fingerprint goes in the machines list, or its line is removed from ${file}, only once the machine is known)`,
          },
        );
      }
      if (!want) {
        known[this.entry.name] = fp;
        try {
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(`${file}.tmp`, JSON.stringify(known, null, 1));
          renameSync(`${file}.tmp`, file);
        } catch {}
        this.o.onWarn?.(
          `${this.entry.name}'s certificate was trusted on first use (${fp}); put it in the machines list as its fingerprint to pin it`,
        );
      }
      this.#fingerprint = fp;
    }
    return sock;
  }

  /** One HTTP request over a checked connection. */
  async #http(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
    timeoutMs = 60_000,
  ): Promise<HttpAnswer> {
    const sock = await this.#socket();
    const text = body === undefined ? undefined : JSON.stringify(body);
    return new Promise((done, fail) => {
      const req = httpRequest(
        {
          method,
          path,
          host: this.#where.host,
          createConnection: () => sock,
          headers: {
            ...(text
              ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) }
              : {}),
            ...(this.session ? { 'x-pb-session': this.session } : {}),
            connection: 'close',
            ...headers,
          },
          timeout: timeoutMs,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            try {
              done({ status: res.statusCode ?? 0, json: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
            } catch {
              fail(new PbError('E_IO', `${this.entry.name} answered something that is not JSON`));
            }
          });
        },
      );
      req.on('timeout', () => {
        req.destroy(
          new PbError('E_TIMEOUT', `${this.entry.name} did not answer in ${Math.round(timeoutMs / 1000)} s`),
        );
      });
      req.on('error', fail);
      req.end(text);
    });
  }

  /** Connect: the version check, the GitHub check and a session. */
  async connect(): Promise<Connected> {
    let r: HttpAnswer;
    try {
      const token = this.o.token ?? process.env.PLAYBLOCKS_GITHUB_TOKEN ?? process.env.GITHUB_TOKEN;
      r = await this.#http(
        'POST',
        '/pb/connect',
        {
          playblocks: playblocksVersion(),
          playwright: playwrightVersion(),
          run: this.o.run,
          user: this.o.user ?? '',
          initiator: this.o.initiator ?? '',
        },
        {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(this.o.localKey ? { 'x-pb-local-key': this.o.localKey } : {}),
        },
        30_000,
      );
    } catch (e) {
      this.o.onProblem?.('connect', (e as Error).message);
      throw e;
    }
    if (!r.json.ok) {
      const err = r.json.err!;
      // Refusals (version, access) are the caller's to fix, not the machine's problem.
      if (r.status >= 500) this.o.onProblem?.('connect', err.msg);
      throw new PbError(
        (err.code as 'E_DENIED') ?? 'E_DENIED',
        err.msg,
        err.cause ? { possibleCause: err.cause } : {},
      );
    }
    const c = r.json as unknown as Connected;
    this.session = c.session;
    this.facts = c.machine;
    return c;
  }

  /** Run one machine command. */
  async call<T = unknown>(op: string, args: Record<string, unknown> = {}, timeoutMs = 60_000): Promise<T> {
    if (!this.session) await this.connect();
    let r = await this.#http('POST', '/pb/cmd', { op, args }, {}, timeoutMs);
    if (r.status === 401) {
      // The server restarted or the session went idle: connect again once.
      this.session = undefined;
      await this.connect();
      r = await this.#http('POST', '/pb/cmd', { op, args }, {}, timeoutMs);
    }
    if (!r.json.ok) {
      const err = r.json.err!;
      throw new PbError(
        (err.code as 'E_INTERNAL') ?? 'E_INTERNAL',
        `${this.entry.name}: ${err.msg}`,
        err.cause ? { possibleCause: err.cause } : {},
      );
    }
    return r.json.result as T;
  }

  /** The machine's status (queue, lease, pause, sessions). */
  status(): Promise<Record<string, unknown>> {
    return this.call('status');
  }

  /** Is it there, and which PlayBlocks does it run (no session needed). */
  async hello(): Promise<{ name: string; playblocks: string; playwright?: string; fingerprint: string }> {
    const r = await this.#http('GET', '/pb/hello', undefined, {}, 10_000);
    return r.json as never;
  }

  /** Ask for a slot, exclusive use or the desktop lease; wait until granted. */
  async take(
    kind: TicketKind,
    o: {
      test?: string;
      priority?: number;
      expiresMs?: number;
      force?: boolean;
      /** Give up after this long, naming the holder (default 10 minutes). */
      maxWaitMs?: number;
      /** Said once when it has to wait. */
      onWait?: (a: QueueAnswer) => void;
    } = {},
  ): Promise<string> {
    const first = await this.call<QueueAnswer>('queue.enter', {
      kind,
      ...(o.test ? { test: o.test } : {}),
      priority: o.priority ?? 0,
      ...(o.expiresMs ? { expiresMs: o.expiresMs } : {}),
      ...(o.force ? { force: true } : {}),
    });
    return waitGranted(
      first,
      o,
      (ticket, ms) => this.call<QueueAnswer>('queue.wait', { ticket, ms }, ms + 15_000),
      this.entry.name,
      kind,
    );
  }

  refresh(ticket: string): Promise<QueueAnswer> {
    return this.call('queue.refresh', { ticket });
  }

  async leave(ticket: string): Promise<void> {
    await this.call('queue.leave', { ticket }).catch(() => undefined);
  }

  /**
   * A local port that leads to the machine's Playwright server (target "playwright") or to an
   * app's DevTools port there ("devtools/<port>"). Each local connection gets its own TLS stream.
   */
  async tunnel(target: string): Promise<number> {
    if (!this.session) await this.connect();
    const server = createServer(async (local) => {
      local.pause();
      local.on('error', () => {});
      try {
        const sock = await this.#socket();
        sock.write(
          `GET /pb/tunnel/${target} HTTP/1.1\r\nhost: ${this.#where.host}\r\nx-pb-session: ${this.session}\r\nconnection: upgrade\r\nupgrade: pb-tunnel\r\n\r\n`,
        );
        const head = await readHead(sock);
        if (!/^HTTP\/1\.1 101/.test(head)) {
          if (target === 'playwright') this.o.onProblem?.('browser', head.split('\r\n')[0]);
          sock.destroy();
          local.destroy();
          return;
        }
        sock.pipe(local);
        local.pipe(sock);
        local.resume();
        const close = () => {
          sock.destroy();
          local.destroy();
        };
        sock.on('close', close);
        local.on('close', close);
        sock.on('error', close);
      } catch (e) {
        if (target === 'playwright') this.o.onProblem?.('connect', (e as Error).message);
        local.destroy();
      }
    });
    await new Promise<void>((d) => server.listen(0, '127.0.0.1', () => d()));
    server.unref();
    this.#tunnels.push(server);
    return (server.address() as { port: number }).port;
  }

  /** The machine's desktop backend, as a backend here: the desktop driver runs here on top of it. */
  backend(o: { env?: Record<string, string>; graft?: boolean } = {}): RemoteUiaBackend {
    return new RemoteUiaBackend(this, o);
  }

  /** Say goodbye and close the tunnels. */
  async close(): Promise<void> {
    for (const t of this.#tunnels) t.close();
    this.#tunnels = [];
    if (this.session) await this.call('bye', {}, 5000).catch(() => undefined);
    this.session = undefined;
  }
}

/** Poll a queue answer until granted; past the limit, fail naming the holder. */
export async function waitGranted(
  first: QueueAnswer,
  o: { maxWaitMs?: number; onWait?: (a: QueueAnswer) => void },
  wait: (ticket: string, ms: number) => Promise<QueueAnswer>,
  machine: string,
  kind: TicketKind,
): Promise<string> {
  const what =
    kind === 'desktop'
      ? `the desktop of ${machine}`
      : kind === 'exclusive'
        ? `exclusive use of ${machine}`
        : `a slot on ${machine}`;
  if (first.state === 'refused') throw new PbError('E_STATE', first.why ?? `${machine} refused`);
  const start = Date.now();
  const limit = o.maxWaitMs ?? 600_000;
  let a = first;
  let warned = false;
  while (a.state === 'waiting') {
    if (!warned) {
      warned = true;
      o.onWait?.(a);
    }
    const left = limit - (Date.now() - start);
    if (left <= 0) {
      const h = a.holder;
      throw new PbError(
        'E_TIMEOUT',
        `waited ${Math.round(limit / 1000)} s for ${what}; ${h ? `held by ${holderWords(h)}` : 'still busy'}`,
        {
          possibleCause:
            kind === 'desktop'
              ? 'another run may still hold the desktop (it ends when that run finishes; desktopLease.maxWait waits longer, desktopLease.mode force or ignore on this flow takes it over)'
              : "the machine's slots may all be busy (raising them, or another machine, makes room)",
        },
      );
    }
    a = await wait(a.ticket!, Math.min(left, 20_000));
  }
  if (a.state !== 'granted') throw new PbError('E_STATE', a.why ?? `${what}: ${a.state}`);
  return a.ticket!;
}

/** Who holds something, in words. */
export function holderWords(h: NonNullable<QueueAnswer['holder']>): string {
  if (!h.run) return h.initiator;
  const since = h.since ? `, since ${new Date(h.since).toISOString().slice(11, 19)}` : '';
  return `run ${h.run} of ${h.user || 'someone'} from ${h.initiator}${h.test ? ` (test "${h.test}")` : ''}${since}`;
}

function readHead(sock: TLSSocket): Promise<string> {
  return new Promise((done, fail) => {
    let buf = Buffer.alloc(0);
    const onData = (d: Buffer) => {
      buf = Buffer.concat([buf, d]);
      const i = buf.indexOf('\r\n\r\n');
      if (i >= 0) {
        sock.off('data', onData);
        sock.pause();
        const rest = buf.subarray(i + 4);
        if (rest.length) sock.unshift(rest);
        done(buf.subarray(0, i).toString('latin1'));
      } else if (buf.length > 16_384) fail(new PbError('E_IO', 'bad answer'));
    };
    sock.on('data', onData);
    sock.once('error', fail);
  });
}

const unwire = (v: unknown): unknown => {
  if (v && typeof v === 'object') {
    if ('$b64' in v) return Buffer.from(String((v as { $b64: string }).$b64), 'base64');
    if ('$none' in v) return undefined;
  }
  return v;
};

/** Large results this computer already has, by SHA-256: the newest few, in memory. */
const BLOBS = new Map<string, Buffer>();
const BLOBS_HELD = 32;

/**
 * A large result sent by its fingerprint: the copy this computer has, else the bytes fetched once
 * from the machine and checked against the fingerprint.
 */
export async function blobOf(
  ref: { $blob: string; size: number },
  fetch: () => Promise<unknown>,
): Promise<Buffer> {
  const have = BLOBS.get(ref.$blob);
  if (have) {
    BLOBS.delete(ref.$blob);
    BLOBS.set(ref.$blob, have);
    return have;
  }
  const got = unwire(await fetch());
  if (!Buffer.isBuffer(got) || createHash('sha256').update(got).digest('hex') !== ref.$blob)
    throw new PbError('E_IO', 'a large result from the machine arrived damaged (its fingerprint differs)');
  BLOBS.set(ref.$blob, got);
  while (BLOBS.size > BLOBS_HELD) BLOBS.delete(BLOBS.keys().next().value!);
  return got;
}

const isBlobRef = (v: unknown): v is { $blob: string; size: number } =>
  !!v && typeof v === 'object' && '$blob' in v;

const OPTIONAL_CALLS = [
  'value',
  'drag',
  'ocr',
  'paste',
  'front',
  'hasFocus',
  'mainWindow',
  'windowInfo',
  'windowShot',
];

/**
 * The machine's accessibility backend seen from the initiator. The desktop driver (conversion to
 * the canonical tree, human view, finding and scoring) runs here on top of it, exactly as on a
 * local backend; only the raw calls cross.
 */
export class RemoteUiaBackend implements UiaBackend {
  name = 'remote';
  readonly client: MachineClient;
  readonly o: { env?: Record<string, string>; graft?: boolean };
  handle?: string;
  /** The app's DevTools port on the machine (the graft), when it has one. */
  graftPort?: number;

  constructor(client: MachineClient, o: { env?: Record<string, string>; graft?: boolean } = {}) {
    this.client = client;
    this.o = o;
  }

  async #call(fn: string, args: unknown[]): Promise<unknown> {
    if (!this.handle) throw new PbError('E_STATE', 'the remote window is not attached');
    const hung = this.client.o.hungMs ?? 120_000;
    try {
      const out = await this.client.call('desktop.call', { handle: this.handle, fn, args }, hung);
      if (isBlobRef(out))
        return await blobOf(out, () => this.client.call('blob.get', { hash: out.$blob }, hung));
      return unwire(out);
    } catch (e) {
      if ((e as PbError).code === 'E_TIMEOUT') {
        this.client.o.onProblem?.(
          'hung',
          `${fn} on ${this.client.entry.name} took over ${Math.round(hung / 1000)} s`,
        );
        throw new PbError(
          'E_TIMEOUT',
          `the desktop step hung on ${this.client.entry.name}: ${fn} did not answer in ${Math.round(hung / 1000)} s`,
        );
      }
      throw e;
    }
  }

  async attach(target: WindowTarget): Promise<{ pid: number; root: string }> {
    const r = await this.client.call<{
      handle: string;
      pid: number;
      root: string;
      backend: string;
      has?: string[];
      graftPort?: number;
    }>(
      'desktop.attach',
      {
        target: {
          ...(target.app ? { app: target.app } : {}),
          ...(target.window ? { window: target.window } : {}),
          ...(target.pid ? { pid: target.pid } : {}),
          ...(target.desktop ? { desktop: true } : {}),
        },
        env: { ...(this.o.env ?? {}), ...(target.env ?? {}) },
        graft: !!this.o.graft,
      },
      this.client.o.hungMs ?? 120_000,
    );
    this.handle = r.handle;
    this.name = r.backend;
    // The optional calls the machine's backend lacks are missing here too, as they would be locally.
    if (r.has)
      for (const f of OPTIONAL_CALLS)
        if (!r.has.includes(f)) (this as unknown as Record<string, unknown>)[f] = undefined;
    if (r.graftPort) this.graftPort = r.graftPort;
    return { pid: r.pid, root: r.root };
  }

  tree(root: string) {
    return this.#call('tree', [root]) as never;
  }
  click(x: number, y: number, opts?: { button?: MouseButton; count?: number }) {
    return this.#call('click', [x, y, opts]) as Promise<void>;
  }
  move(x: number, y: number) {
    return this.#call('move', [x, y]) as Promise<void>;
  }
  drag(x1: number, y1: number, x2: number, y2: number, corner?: { x: number; y: number }) {
    return this.#call('drag', corner ? [x1, y1, x2, y2, corner] : [x1, y1, x2, y2]) as Promise<void>;
  }
  wheel(x: number, y: number, dx: number, dy: number) {
    return this.#call('wheel', [x, y, dx, dy]) as Promise<void>;
  }
  type(text: string, opts?: { slow?: number }) {
    return this.#call('type', [text, opts]) as Promise<void>;
  }
  value(runtimeId: string) {
    return this.#call('value', [runtimeId]) as Promise<string | null>;
  }
  keys(chord: string) {
    return this.#call('keys', [chord]) as Promise<void>;
  }
  setValue(runtimeId: string, value: string) {
    return this.#call('setValue', [runtimeId, value]) as Promise<void>;
  }
  focus(runtimeId: string) {
    return this.#call('focus', [runtimeId]) as Promise<void>;
  }
  resize(root: string, width: number, height: number) {
    return this.#call('resize', [root, width, height]) as Promise<void>;
  }
  screenshot(rect: [number, number, number, number]) {
    return this.#call('screenshot', [rect]) as Promise<Buffer>;
  }
  async ocr(rect: [number, number, number, number]) {
    return ((await this.#call('ocr', [rect])) ?? []) as {
      text: string;
      line: string;
      rect: [number, number, number, number];
    }[];
  }
  async close(root: string, _opts?: { launched?: boolean }) {
    if (!this.handle) return;
    // The server knows whether it launched the window; it closes only what it launched.
    await this.client.call('desktop.close', { handle: this.handle, root }).catch(() => undefined);
    this.handle = undefined;
  }
  async paste(text: string, landed?: () => Promise<void>) {
    // The check that the text landed reads the tree, which is a call of its own: it runs here after.
    await this.#call('paste', [text]);
    await landed?.();
  }
  async front() {
    await this.#call('front', []);
  }
  async hasFocus(runtimeId: string) {
    return !!(await this.#call('hasFocus', [runtimeId]));
  }
  async mainWindow() {
    return (await this.#call('mainWindow', [])) as { root: string; changed: boolean };
  }
  async windowInfo() {
    return (await this.#call('windowInfo', [])) as WindowInfo;
  }
  async windowShot(w: number, h: number) {
    return (await this.#call('windowShot', [w, h])) as Buffer;
  }
}
