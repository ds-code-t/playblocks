import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { join } from 'node:path';
import { type Envelope, invoke, type Registry, SURFACES, type Surface } from '../registry/index.ts';
import { dashboardMount } from '../dashboard/index.ts';
import { resultsDir } from '../record-tools/index.ts';
import {
  connectionRefused,
  ensureHost,
  forgetHost,
  forward,
  type HostInfo,
  type HostProbe,
  hostFile,
  hostRunning,
  hostSpawnOptions,
  type InvokeRequest,
  probeHost,
  readHost,
  type StopOptions,
  type StopReason,
  type StopResult,
  stopHost,
  writeHost,
} from './client.ts';
import { Hub, PAGE_FORBIDDEN_TOPICS } from './hub.ts';
import { attachAttention } from './attention.ts';
import { SessionManager } from './sessions.ts';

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
/**
 * A generated page asking for an op it did not declare: the same envelope as every other refusal
 * (msg, fix, retry; round 8, R8-15).
 */
export function pageRefusal(op: string): Envelope {
  return {
    ok: false,
    op,
    ms: 0,
    err: {
      code: 'E_TIER',
      msg: `this page may not call "${op}"`,
      cause: 'publish the page with --ops naming the ops it needs',
      retry: false,
    },
  };
}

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
      const page =
        given && given !== token ? [...hub.pages.values()].find((p) => p.token === given) : undefined;
      const pageToken = !!page;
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
        // A page reads only the topics it declared (never the Workbench's state).
        if (page) {
          const asked = url.searchParams.get('topics')?.split(',').filter(Boolean) ?? page.topics;
          const allowed = asked.filter((t) => page.topics.includes(t) && !PAGE_FORBIDDEN_TOPICS.includes(t));
          url.searchParams.set('topics', allowed.length ? allowed.join(',') : '-');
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
            'content-security-policy': `sandbox allow-scripts allow-forms allow-modals allow-downloads; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; form-action 'none'; connect-src ${base}/invoke ${base}/events`,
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
      if (req.method === 'GET' && url.pathname === '/ops') {
        // Names and parameters, so a CLI call can parse and forward without loading every module.
        if (req.headers['x-pb-token'] !== token) {
          res.writeHead(403).end();
          return;
        }
        const ops = registry.list().map((o) => ({ name: o.name, host: o.host, params: o.params ?? {} }));
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(ops));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/invoke') {
        if (req.headers['x-pb-token'] !== token && !pageToken) {
          res.writeHead(403).end();
          return;
        }
        const r = JSON.parse(await body(req)) as InvokeRequest;
        // Generated pages act as the person in human mode, whatever they ask for, and only call
        // the ops they declared when they were published (C4).
        if (page) {
          r.opts = { ...r.opts, surface: 'gui-human' };
          if (!page.ops.includes(r.op)) {
            const env = pageRefusal(r.op);
            res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(env));
            return;
          }
        }
        // A client that goes away (Ctrl+C on a long `act type`) cancels its call: the op stops at
        // its next chance instead of typing on for minutes.
        const gone = new AbortController();
        res.on('close', () => {
          if (!res.writableFinished) gone.abort();
        });
        const { streamProgress, ...rest } = r.opts;
        // One JSON envelope, unless the caller asked for progress lines before it.
        if (streamProgress) res.writeHead(200, { 'content-type': 'application/x-ndjson' });
        let sent = 0;
        const env = await invoke(registry, r.op, r.input, {
          ...rest,
          signal: gone.signal,
          ...(streamProgress
            ? {
                progress: (p) => {
                  const progress = p.progress > sent ? p.progress : sent + 1;
                  sent = progress;
                  res.write(`${JSON.stringify({ progress: { ...p, progress } })}\n`);
                },
              }
            : {}),
          surface: surfaceByName(r.opts.surface),
          cwd: opts.cwd,
          services: {
            ...opts.services,
            registry,
            sessions,
            hub,
            hostInfo: address,
            surface: surfaceByName(r.opts.surface),
            ...(page ? { page: true } : {}),
          },
        });
        attachAttention(env, { ...opts.services, sessions }, { ...rest, cwd: opts.cwd }, r.input);
        if (streamProgress) res.end(`${JSON.stringify({ envelope: env })}\n`);
        else res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(env));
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
      // A cancelled call has already closed the socket; a second status line would throw.
      if (res.headersSent || res.writableEnded) res.destroy();
      else res.writeHead(500).end(String((e as Error).message));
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

/**
 * Keep a hub alive through an error nothing caught (a library's assert in a socket handler, as
 * Playwright's CDP session did in the Windows HCR run): log it to .playblocks/host-errors.log and
 * carry on, instead of dying and leaving host.json behind with sessions nobody can reach.
 */
export function keepHubAlive(cwd: string): void {
  const log = (kind: string, e: unknown) => {
    try {
      mkdirSync(join(cwd, '.playblocks'), { recursive: true });
      appendFileSync(
        join(cwd, '.playblocks', 'host-errors.log'),
        `${new Date().toISOString()} ${kind}: ${(e as Error)?.stack ?? String(e)}\n`,
      );
    } catch {}
    process.stderr.write(`PlayBlocks hub: ${kind} (kept running): ${(e as Error)?.message ?? e}\n`);
  };
  process.on('uncaughtException', (e) => log('uncaught error', e));
  process.on('unhandledRejection', (e) => log('unhandled rejection', e));
}

/** Run the host until it is told to stop or sits idle with no sessions. */
export async function serveHost(
  registry: Registry,
  cwd: string,
  port = 0,
  idleMs = 30 * 60_000,
): Promise<HostInfo> {
  let stopping: Promise<void> | undefined;
  keepHubAlive(cwd);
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
export {
  connectionRefused,
  ensureHost,
  forgetHost,
  forward,
  type HostInfo,
  type HostProbe,
  hostFile,
  hostRunning,
  hostSpawnOptions,
  type InvokeRequest,
  probeHost,
  readHost,
  type StopOptions,
  type StopReason,
  type StopResult,
  stopHost,
  writeHost,
};
