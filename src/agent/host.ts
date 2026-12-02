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

/** Serve registry ops for this process's sessions. Extra routes can be added by hosts like the Workbench. */
export function createHost(
  registry: Registry,
  opts: {
    cwd: string;
    sessions?: SessionManager;
    token?: string;
    services?: Record<string, unknown>;
    extra?: (req: IncomingMessage, res: import('node:http').ServerResponse) => boolean | Promise<boolean>;
  },
): { server: Server; sessions: SessionManager; token: string } {
  const sessions = opts.sessions ?? new SessionManager(opts.cwd);
  const token = opts.token ?? randomBytes(16).toString('hex');
  const server = createServer(async (req, res) => {
    try {
      if (opts.extra && (await opts.extra(req, res))) return;
      if (req.method === 'POST' && req.url === '/invoke') {
        if (req.headers['x-pb-token'] !== token) {
          res.writeHead(403).end();
          return;
        }
        const r = JSON.parse(await body(req)) as InvokeRequest;
        const env = await invoke(registry, r.op, r.input, {
          ...r.opts,
          surface: surfaceByName(r.opts.surface),
          cwd: opts.cwd,
          services: { ...opts.services, registry, sessions, surface: surfaceByName(r.opts.surface) },
        });
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(env));
        return;
      }
      if (req.url === '/health') {
        res.writeHead(200).end('ok');
        return;
      }
      res.writeHead(404).end();
    } catch (e) {
      res.writeHead(500).end(String((e as Error).message));
    }
  });
  return { server, sessions, token };
}

/** Run the host until it is told to stop or sits idle with no sessions. */
export async function serveHost(
  registry: Registry,
  cwd: string,
  port = 0,
  idleMs = 30 * 60_000,
): Promise<HostInfo> {
  const { server, sessions, token } = createHost(registry, { cwd });
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
  const info: HostInfo = { port: (server.address() as { port: number }).port, token, pid: process.pid, cwd };
  mkdirSync(join(cwd, '.playblocks'), { recursive: true });
  writeFileSync(hostFile(cwd), JSON.stringify(info));
  let last = Date.now();
  server.on('request', () => {
    last = Date.now();
  });
  const stop = async () => {
    clearInterval(timer);
    await sessions.stopAll();
    server.close();
    if (readHost(cwd)?.pid === process.pid) rmSync(hostFile(cwd), { force: true });
  };
  const timer = setInterval(() => {
    if (!sessions.sessions.size && Date.now() - last > idleMs) void stop();
  }, 10_000);
  process.once('SIGTERM', () => void stop().then(() => process.exit(0)));
  process.once('SIGINT', () => void stop().then(() => process.exit(0)));
  await new Promise<void>((r) => server.on('close', r));
  return info;
}

async function alive(h: HostInfo): Promise<boolean> {
  try {
    const r = await fetch(`http://127.0.0.1:${h.port}/health`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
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
