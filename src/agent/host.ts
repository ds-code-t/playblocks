// Session host: a local process that holds live sessions so separate CLI calls can
// share them. Bound to 127.0.0.1 with a random token stored in .playblocks/host.json.
import { type SpawnOptions, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, request, type Server } from 'node:http';
import { join } from 'node:path';
import {
  type Envelope,
  type InvokeOptions,
  invoke,
  PbError,
  type Registry,
  SURFACES,
  type Surface,
} from '../registry/index.ts';
import { dashboardMount } from '../dashboard/index.ts';
import { resultsDir } from '../record-tools/index.ts';
import { Hub } from './hub.ts';
import { SessionManager } from './sessions.ts';

export interface HostInfo {
  port: number;
  token: string;
  pid: number;
  cwd: string;
}

export function hostFile(cwd: string): string {
  return join(cwd, '.playblocks', 'host.json');
}

export function readHost(cwd: string): HostInfo | undefined {
  try {
    return JSON.parse(readFileSync(hostFile(cwd), 'utf8')) as HostInfo;
  } catch {
    return undefined;
  }
}

export interface InvokeRequest {
  op: string;
  input: Record<string, unknown>;
  opts: Omit<InvokeOptions, 'surface' | 'services' | 'cwd'> & { surface?: string };
}

async function body(req: IncomingMessage): Promise<string> {
  let s = '';
  for await (const c of req) s += c;
  return s;
}

function surfaceByName(name?: string): Surface {
  return (Object.values(SURFACES) as Surface[]).find((s) => s.name === name) ?? SURFACES.agent;
}

type Res = import('node:http').ServerResponse;

/** A route group served by the hub under a path prefix, such as the dashboard under /dashboard/. */
export interface Mount {
  prefix: string;
  handle(req: IncomingMessage, res: Res, url: URL): boolean | Promise<boolean>;
  close?(): void;
}

/** The token from the x-pb-token header, a ?t= parameter, or the pb_t cookie that ?t= sets. */
export function tokenOf(req: IncomingMessage, url: URL): string | undefined {
  const h = req.headers['x-pb-token'];
  if (typeof h === 'string') return h;
  const q = url.searchParams.get('t');
  if (q) return q;
  return /(?:^|;\s*)pb_t=([0-9a-f]+)/.exec(req.headers.cookie ?? '')?.[1];
}

/** Where the hub listens; filled in once it does. Ops read it from services.hostInfo. */
export interface HubAddress {
  port: number;
  token: string;
}

/**
 * The hub: serves registry ops for this process's sessions (POST /invoke), one event stream
 * (GET /events, Server-Sent Events), and mounted pages such as the dashboard. Every route needs
 * the token. Extra routes can be added by hosts like the Workbench.
 */
export function createHost(
  registry: Registry,
  opts: {
    cwd: string;
    sessions?: SessionManager;
    token?: string;
    hub?: Hub;
    services?: Record<string, unknown>;
    mounts?: Mount[];
    extra?: (req: IncomingMessage, res: Res) => boolean | Promise<boolean>;
  },
): { server: Server; sessions: SessionManager; token: string; hub: Hub; address: HubAddress } {
  const sessions = opts.sessions ?? new SessionManager(opts.cwd);
  const token = opts.token ?? randomBytes(16).toString('hex');
  const hub = opts.hub ?? new Hub();
  const address: HubAddress = { port: 0, token };
  const mounts = opts.mounts ?? [];
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      // A generated page runs in a sandbox (an opaque origin) and holds only its page token,
      // which reaches /invoke (human-mode ops) and /events, nothing else.
      const given = tokenOf(req, url);
      const pageToken = !!given && given !== token && [...hub.pages.values()].some((p) => p.token === given);
      if (pageToken) res.setHeader('access-control-allow-origin', '*');
      if (req.method === 'OPTIONS' && (url.pathname === '/invoke' || url.pathname === '/events')) {
        res
          .writeHead(204, {
            'access-control-allow-origin': '*',
            'access-control-allow-methods': 'POST, GET',
            'access-control-allow-headers': 'content-type, x-pb-token',
          })
          .end();
        return;
      }
      if (req.method === 'GET' && url.pathname === '/events') {
        if (given !== token && !pageToken) {
          res.writeHead(403).end();
          return;
        }
        hub.stream(req, res, url);
        return;
      }
      if (req.method === 'GET' && url.pathname.startsWith('/pages/')) {
        const p = hub.pages.get(decodeURIComponent(url.pathname.slice('/pages/'.length)));
        if (!p || url.searchParams.get('pt') !== p.token) {
          res.writeHead(403, { 'content-type': 'text/plain' }).end('This page is not available.');
          return;
        }
        const base = `http://127.0.0.1:${address.port}`;
        const boot = `<script>window.PB=${JSON.stringify({ token: p.token, base, surface: 'gui-human' })};
window.pb={call:async(op,input={})=>{const r=await fetch(PB.base+'/invoke',{method:'POST',headers:{'content-type':'application/json','x-pb-token':PB.token},body:JSON.stringify({op,input,opts:{surface:PB.surface}})});return r.json();},
events:(on,topics='person')=>{const e=new EventSource(PB.base+'/events?t='+PB.token+'&topics='+topics);e.onmessage=(m)=>on(JSON.parse(m.data));return e;}};</script>`;
        const html = /<head[^>]*>/i.test(p.html)
          ? p.html.replace(/<head[^>]*>/i, (h) => h + boot)
          : boot + p.html;
        res
          .writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
            'content-security-policy': `sandbox allow-scripts allow-forms allow-modals allow-downloads; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src ${base}/invoke ${base}/events`,
          })
          .end(html);
        return;
      }
      for (const m of mounts) {
        if (url.pathname !== m.prefix.replace(/\/$/, '') && !url.pathname.startsWith(m.prefix)) continue;
        if (tokenOf(req, url) !== token) {
          res.writeHead(403, { 'content-type': 'text/plain' }).end('Open the link printed by playblocks.');
          return;
        }
        // A page opened with ?t= keeps working for its own requests (assets, the event stream).
        if (url.searchParams.get('t') === token)
          res.setHeader('set-cookie', `pb_t=${token}; HttpOnly; SameSite=Strict; Path=/`);
        if (await m.handle(req, res, url)) return;
      }
      if (opts.extra && (await opts.extra(req, res))) return;
      if (req.method === 'POST' && url.pathname === '/invoke') {
        if (req.headers['x-pb-token'] !== token && !pageToken) {
          res.writeHead(403).end();
          return;
        }
        const r = JSON.parse(await body(req)) as InvokeRequest;
        // Generated pages act as the person in human mode, whatever they ask for.
        if (pageToken) r.opts = { ...r.opts, surface: 'gui-human' };
        const env = await invoke(registry, r.op, r.input, {
          ...r.opts,
          surface: surfaceByName(r.opts.surface),
          cwd: opts.cwd,
          services: {
            ...opts.services,
            registry,
            sessions,
            hub,
            hostInfo: address,
            surface: surfaceByName(r.opts.surface),
          },
        });
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(env));
        return;
      }
      if (req.url === '/health') {
        // Without a token: a cheap liveness ping. With one: proof of identity (403 for a wrong token),
        // so a process that reuses the recorded port or pid is never mistaken for this host.
        const given = req.headers['x-pb-token'];
        if (given === undefined) res.writeHead(200).end('ok');
        else if (given !== token) res.writeHead(403).end();
        else
          res
            .writeHead(200, { 'content-type': 'application/json' })
            .end(JSON.stringify({ host: 'playblocks', pid: process.pid }));
        return;
      }
      res.writeHead(404).end();
    } catch (e) {
      res.writeHead(500).end(String((e as Error).message));
    }
  });
  server.on('listening', () => {
    address.port = (server.address() as { port: number }).port;
  });
  server.on('close', () => {
    hub.close();
    for (const m of mounts) m.close?.();
  });
  return { server, sessions, token, hub, address };
}

/** The pages every hub serves: the live dashboard under /dashboard/. */
export function hubMounts(cwd: string, hub: Hub): Mount[] {
  return [
    dashboardMount({
      resultsDir: resultsDir(cwd),
      outDir: join(cwd, '.playblocks', 'dashboard'),
      publish: (type, data) => hub.publish('records', type, data),
    }),
  ];
}

/** Run the host until it is told to stop or sits idle with no sessions. */
export async function serveHost(
  registry: Registry,
  cwd: string,
  port = 0,
  idleMs = 30 * 60_000,
): Promise<HostInfo> {
  let stopping: Promise<void> | undefined;
  const hub = new Hub();
  const { server, sessions, token } = createHost(registry, {
    cwd,
    hub,
    mounts: hubMounts(cwd, hub),
    // POST /stop (with the token) stops sessions and exits. `host stop` uses it because signals cannot
    // do that on Windows, where process.kill terminates at once and leaves the session browsers running.
    extra: (req, res) => {
      if (req.method !== 'POST' || req.url !== '/stop') return false;
      if (req.headers['x-pb-token'] !== token) {
        res.writeHead(403).end();
        return true;
      }
      res.writeHead(200).end('stopping');
      void stop().then(() => process.exit(0));
      return true;
    },
  });
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
  const info: HostInfo = { port: (server.address() as { port: number }).port, token, pid: process.pid, cwd };
  mkdirSync(join(cwd, '.playblocks'), { recursive: true });
  writeFileSync(hostFile(cwd), JSON.stringify(info));
  let last = Date.now();
  server.on('request', () => {
    last = Date.now();
  });
  const stop = (): Promise<void> =>
    (stopping ??= (async () => {
      clearInterval(timer);
      await sessions.stopAll();
      server.close();
      if (readHost(cwd)?.pid === process.pid) rmSync(hostFile(cwd), { force: true });
    })());
  const timer = setInterval(() => {
    if (!sessions.sessions.size && Date.now() - last > idleMs) void stop();
  }, 10_000);
  process.once('SIGTERM', () => void stop().then(() => process.exit(0)));
  process.once('SIGINT', () => void stop().then(() => process.exit(0)));
  await new Promise<void>((r) => server.on('close', r));
  return info;
}

/** What answers on a host's recorded port. */
export type HostProbe =
  /** Our host: it accepted the token and reports the recorded pid. */
  | 'ours'
  /** Nothing listens there (connection refused): the host is gone. */
  | 'gone'
  /** Something else answers (a wrong-token 403, or another pid): the recorded host is not there. */
  | 'other'
  /** No usable answer (timeout, server error, or a reply without identity). */
  | 'unknown';

/** True when a fetch failed because nothing listens on the port (not a timeout or a reset). */
export function connectionRefused(e: unknown): boolean {
  const seen = new Set<unknown>();
  const visit = (x: unknown): boolean => {
    if (!x || typeof x !== 'object' || seen.has(x)) return false;
    seen.add(x);
    const o = x as { code?: unknown; cause?: unknown; errors?: unknown };
    if (o.code === 'ECONNREFUSED') return true;
    return visit(o.cause) || (Array.isArray(o.errors) && o.errors.some(visit));
  };
  return visit(e);
}

/** Ask the recorded port who is there, with the token (IPv4 127.0.0.1 only). */
export async function probeHost(h: HostInfo, f: typeof fetch = fetch, timeoutMs = 1500): Promise<HostProbe> {
  let r: Response;
  try {
    r = await f(`http://127.0.0.1:${h.port}/health`, {
      headers: { 'x-pb-token': h.token },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    return connectionRefused(e) ? 'gone' : 'unknown';
  }
  let text = '';
  try {
    text = await r.text();
  } catch {
    return 'unknown';
  }
  if (r.status === 403 || r.status === 404) return 'other';
  if (r.status !== 200) return 'unknown';
  let id: { host?: unknown; pid?: unknown };
  try {
    id = JSON.parse(text) as typeof id;
  } catch {
    return 'unknown'; // a plain "ok": an older host, or any server; identity cannot be confirmed
  }
  if (id?.host !== 'playblocks') return 'unknown';
  return id.pid === h.pid ? 'ours' : 'other';
}

async function alive(h: HostInfo): Promise<boolean> {
  return (await probeHost(h)) === 'ours';
}

/** How the session host is started: detached and silent, with no console window on Windows. */
export function hostSpawnOptions(cwd: string, env: NodeJS.ProcessEnv = process.env): SpawnOptions {
  return {
    cwd,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: { ...env, PLAYBLOCKS_IN_HOST: '1' },
  };
}

/** The running host for this folder, starting one if needed. */
export async function ensureHost(cwd: string, bin: string): Promise<HostInfo> {
  const existing = readHost(cwd);
  if (existing && (await alive(existing))) return existing;
  rmSync(hostFile(cwd), { force: true });
  const child = spawn(process.execPath, [bin, 'host', 'serve'], hostSpawnOptions(cwd));
  child.unref();
  for (let i = 0; i < 100; i++) {
    await new Promise((r) => setTimeout(r, 100));
    const h = readHost(cwd);
    if (h && (await alive(h))) return h;
  }
  throw new PbError('E_TIMEOUT', 'the session host did not start', { fix: 'run: playblocks host serve' });
}

/** Record a hub in .playblocks/host.json, so CLI calls in this folder use it. */
export function writeHost(cwd: string, info: HostInfo & Record<string, unknown>): void {
  mkdirSync(join(cwd, '.playblocks'), { recursive: true });
  writeFileSync(hostFile(cwd), JSON.stringify(info));
}

/** Remove host.json only while it still describes this host (same pid and port). */
export function forgetHost(cwd: string, h: HostInfo): void {
  const cur = readHost(cwd);
  if (cur && cur.pid === h.pid && cur.port === h.port) rmSync(hostFile(cwd), { force: true });
}

export interface StopOptions {
  /** Folder whose host.json describes the host (default: the host's own cwd). */
  cwd?: string;
  /** How long to wait for the process to exit. */
  waitMs?: number;
  /** Timeout of each request to the host. */
  requestMs?: number;
  /** Replaceable for tests. */
  fetch?: typeof fetch;
  /** Replaceable for tests; same contract as process.kill (signal 0 checks that the pid exists). */
  kill?: (pid: number, signal?: NodeJS.Signals | 0) => unknown;
}

export interface StopResult {
  stopped: number;
  /** The host stopped its sessions and exited on request. */
  graceful: boolean;
  /** The host was already gone; only its stale host.json was removed. Nothing was signalled. */
  already?: boolean;
  /** Why the host counts as already gone (set with `already`). */
  reason?: StopReason;
}

/**
 * Why `host stop` found the host already gone: nothing listens on its port (`not-listening`), the port
 * answers but not as this host, such as a wrong-token 403 or another pid (`other-process`), or the
 * process exited between proving its identity and the signal (`exited`).
 */
export type StopReason = 'not-listening' | 'other-process' | 'exited';

/**
 * Stop a session host and wait until its process has exited. Asks the host to stop its sessions and
 * exit (POST /stop with the token). When nothing listens on its port, the host is already gone: the
 * stale host.json is removed and no signal is sent, because its pid may belong to another process by
 * now. A signal is sent only when something answers but /stop fails (such as an older host without
 * that route) and the token-checked /health confirms that it is this host with this pid.
 */
export async function stopHost(h: HostInfo, o: StopOptions = {}): Promise<StopResult> {
  const cwd = o.cwd ?? h.cwd;
  const f = o.fetch ?? fetch;
  const kill = o.kill ?? ((pid: number, sig?: NodeJS.Signals | 0) => process.kill(pid, sig));
  const requestMs = o.requestMs ?? 5000;
  const waitMs = o.waitMs ?? 15_000;
  const gone = (reason: StopReason): StopResult => {
    forgetHost(cwd, h);
    return { stopped: h.pid, graceful: false, already: true, reason };
  };
  let graceful = false;
  try {
    const r = await f(`http://127.0.0.1:${h.port}/stop`, {
      method: 'POST',
      headers: { 'x-pb-token': h.token },
      signal: AbortSignal.timeout(requestMs),
    });
    await r.body?.cancel();
    graceful = r.ok;
  } catch (e) {
    if (connectionRefused(e)) return gone('not-listening');
  }
  if (!graceful) {
    const who = await probeHost(h, f, requestMs);
    if (who === 'gone') return gone('not-listening');
    if (who === 'other') return gone('other-process');
    if (who === 'unknown')
      throw new PbError(
        'E_STATE',
        `port ${h.port} answers, but not as the session host with pid ${h.pid}; nothing was signalled`,
        {
          fix: `if process ${h.pid} is a PlayBlocks session host (for example one started by an older version), end it, then delete ${hostFile(cwd)}`,
        },
      );
    try {
      kill(h.pid, 'SIGTERM');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ESRCH') return gone('exited'); // exited after answering
      throw new PbError('E_STATE', `could not signal host process ${h.pid}: ${(e as Error).message}`);
    }
  }
  const pidAlive = (): boolean => {
    try {
      kill(h.pid, 0);
      return true;
    } catch (e) {
      return (e as NodeJS.ErrnoException).code === 'EPERM';
    }
  };
  for (let t = 0; t < waitMs && pidAlive(); t += 100) await new Promise((r) => setTimeout(r, 100));
  if (pidAlive())
    throw new PbError('E_TIMEOUT', `host process ${h.pid} did not exit`, { fix: `end process ${h.pid}` });
  // A host killed by a signal (always on Windows) cannot remove its own file.
  forgetHost(cwd, h);
  return { stopped: h.pid, graceful };
}

/** Forward an op to the host. Uses node:http so long waits (chat.wait, ask) never time out. */
export function forward(h: HostInfo, req: InvokeRequest): Promise<Envelope> {
  const body = JSON.stringify(req);
  return new Promise((res, rej) => {
    const r = request(
      {
        host: '127.0.0.1',
        port: h.port,
        path: '/invoke',
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-pb-token': h.token,
          'content-length': Buffer.byteLength(body),
        },
      },
      async (resp) => {
        let text = '';
        for await (const c of resp) text += c;
        if (resp.statusCode !== 200) rej(new PbError('E_IO', `session host replied ${resp.statusCode}`));
        else res(JSON.parse(text) as Envelope);
      },
    );
    r.on('error', (e) => rej(new PbError('E_IO', `session host: ${e.message}`)));
    r.end(body);
  });
}

export function hostRunning(cwd: string): boolean {
  return existsSync(hostFile(cwd));
}
