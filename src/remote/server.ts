// The machine server. One PlayBlocks
// server per machine, on its own configurable port (never 4444, where a Selenium Grid may still
// run during the move). It serves the machine's lowest layer only: the raw desktop driver (the
// platform's accessibility backend) and the capture sources under it (the window's tree, its
// picture, OCR, an embedded app's DevTools port), and browsers through Playwright's own server
// behind it. Element types, profiles, sentences and custom blocks stay with the script on the
// initiator. It takes driver commands only, never code: there is no eval, no shell, and launch
// options that run programs (Playwright's --unsafe) are never allowed.
//
// Access: TLS (the organisation's certificate, or a self-signed one made on first start whose
// fingerprint initiators pin), an IP or subnet allowlist checked before TLS, a GitHub token checked
// once per connection against the allowed organisation or team (cached), a PlayBlocks version check
// that refuses a mismatch with a clear message, and a log of who sent what. It runs as the test
// user (the installer starts it in the user's session), so it has that user's rights and no more.
// Where no port may be opened, the machine dials out to a relay instead (relay.ts).
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer as createHttp, type IncomingMessage, type ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { connect as netConnect, createServer as createNet, type Server, type Socket } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createSecureContext, TLSSocket } from 'node:tls';
import type { UiaBackend, WindowTarget } from '../driver-windows/index.ts';
import { later, PbError } from '../registry/index.ts';
import { checkAllowEntry, ipAllowed, isLoopback } from './allow.ts';
import { fingerprintOf, selfSignedCert } from './cert.ts';
import { checkGithubToken, type GithubRule } from './github.ts';
import { hostFacts } from './facts.ts';
import { DEFAULT_LEASE_MS, gridBusy, MachineQueue, type TicketKind } from './queue.ts';
import { dialRelay } from './relay.ts';
import { playblocksVersion, playwrightVersion, versionMismatch } from './version.ts';
import { wholeRunner } from './wholerun.ts';
import { toPosix } from '../paths/index.ts';

/** The port a machine server listens on unless told otherwise (not 4444: Selenium Grid's). */
export const DEFAULT_MACHINE_PORT = 4460;

/** The backend methods a client may call: the lowest layer, nothing else. */
const DESKTOP_CALLS = [
  'tree',
  'click',
  'move',
  'drag',
  'wheel',
  'type',
  'value',
  'keys',
  'setValue',
  'focus',
  'resize',
  'screenshot',
  'ocr',
  'paste',
  'front',
  'hasFocus',
  'mainWindow',
  'windowInfo',
  'windowShot',
] as const;
type DesktopCall = (typeof DESKTOP_CALLS)[number];

/** Every command the server takes (driver commands, the queue, status and control). */
const MACHINE_COMMANDS = [
  'facts',
  'browsers',
  'desktop.attach',
  'desktop.call',
  'desktop.close',
  'blob.get',
  'queue.enter',
  'queue.wait',
  'queue.refresh',
  'queue.leave',
  'status',
  'pause',
  'resume',
  'bench',
  'unbench',
  'map.serve',
  'map.answer',
  'run.start',
  'run.status',
  'screen.frame',
  'screen.stop',
  'bye',
] as const;

/** Variables an initiator may set for a program the machine launches (the proxy map's, nothing that runs code). */
const ENV_ALLOWED =
  /^(HTTPS?_PROXY|https?_proxy|NO_PROXY|no_proxy|NODE_EXTRA_CA_CERTS|PLAYWRIGHT_DOWNLOAD_HOST)$/;

/** Text that must not reach the log as it is (typed text, pasted text, values set). */
const MASKED_CALLS = new Set(['type', 'paste', 'setValue']);

interface MachineServerOptions {
  /** The machine's name (default: PLAYBLOCKS_MACHINE_NAME, else the host name). */
  name?: string;
  /** The port (default 4460; 0 picks a free one). */
  port?: number;
  /** The address to listen on (default 0.0.0.0). */
  host?: string;
  /** Do not listen at all: reached only through a relay. */
  relayOnly?: boolean;
  /** Where the server keeps its certificate, queue, lease, log and caches (default ~/.playblocks/machine). */
  stateDir?: string;
  /** The organisation's certificate and key (PEM text or file paths); default: a self-signed one. */
  tls?: { cert: string; key: string };
  /** Addresses and subnets allowed to connect (CIDR). Required; loopback only when nothing else is given. */
  allow: string[];
  /** The GitHub organisation or team whose members may connect; false only when every allowed address is loopback. */
  github: GithubRule | false;
  /** How many tests at once (default 1). */
  slots?: number;
  /** Labels for requirements ("edge", "windows11", "finance"). */
  tags?: string[];
  /** A Selenium Grid on this machine (http://localhost:4444): a session there counts as the desktop taken. */
  grid?: string;
  /** Programs a test may open on this machine (names or paths, * as a wildcard; default every program). */
  apps?: string[];
  /** Dial out to a relay (host:port) instead of, or besides, listening. */
  relay?: { address: string; key: string; pool?: number };
  /** Make a desktop backend (default: this platform's accessibility backend). */
  backend?: () => UiaBackend | Promise<UiaBackend>;
  /** Use an already running Playwright server on this machine instead of starting one (its port). */
  playwrightPort?: number;
  /** A desktop lease lasts this long without a refresh unless the client says (default 1 hour). */
  leaseMs?: number;
  /**
   * Screen sharing for troubleshooting: off unless this
   * machine's own configuration turns it on; never by a caller. View only. `logins` (when given)
   * is who may watch, besides passing every other guard; a share ends after `maxMs` (default 10 min).
   */
  screenShare?: { logins?: string[]; maxMs?: number };
  /** Shown on the machine while its screen is shared (default: a line on the server's console). */
  onShare?: (who: string, on: boolean) => void;
  /**
   * Whole-run mode: initiators may have this machine check out a branch or commit of one of the
   * organisation's repositories and run its tests here. Off unless this machine's own
   * configuration turns it on; never by a caller. `gitBase` is where repositories are cloned from
   * (default: the GitHub of the token check); a checkout unused `keepDays` days is deleted.
   */
  wholeRun?: { gitBase?: string; keepDays?: number };
}

interface Session {
  id: string;
  login: string;
  /** The caller's GitHub token, kept in memory for its session only (whole-run clones). */
  token?: string;
  run: string;
  user: string;
  initiator: string;
  ip: string;
  at: number;
  seen: number;
  handles: Map<string, { backend: UiaBackend; root: string; launched: boolean; graftPort?: number }>;
  tickets: Set<string>;
  /** Large results sent by fingerprint, kept until the client fetches them (the newest few). */
  blobs?: Map<string, Buffer>;
}

/** A result this size or larger crosses by its fingerprint first (a screenshot, an OCR picture). */
export const BLOB_FROM = 64 * 1024;
/** How many large results a session keeps for the client to fetch. */
const BLOBS_KEPT = 16;

/**
 * A driver call's result on the wire: small bytes as base64; large bytes as their SHA-256 and size
 * only, the bytes kept for `blob.get`, so a starting machine that already has them (the same window
 * picture again) never receives them twice.
 */
export function wireResult(out: unknown, s: { blobs?: Map<string, Buffer> }): unknown {
  if (!Buffer.isBuffer(out)) return out ?? null;
  if (out.length < BLOB_FROM) return { $b64: out.toString('base64') };
  const hash = createHash('sha256').update(out).digest('hex');
  s.blobs ??= new Map();
  s.blobs.delete(hash);
  s.blobs.set(hash, out);
  while (s.blobs.size > BLOBS_KEPT) s.blobs.delete(s.blobs.keys().next().value!);
  return { $blob: hash, size: out.length };
}

interface MapWaiter {
  id: string;
  run: string;
  body: Record<string, unknown>;
  done: (r: { ok: boolean; result?: unknown; error?: string }) => void;
}

interface Control {
  paused?: { by: string; at: number; reason: string; where: 'central' | 'local' };
  benched?: { by: string; at: number; reason: string };
}

interface RunningMachineServer {
  name: string;
  port: number;
  fingerprint: string;
  stateDir: string;
  /** The key a test on this machine uses to reach its own server over loopback (whole-run mode). */
  localKey: string;
  queue: MachineQueue;
  stop(): Promise<void>;
  /** Take a raw connection (from a relay), with the address of the client behind it. */
  take(socket: Socket, clientIp: string): void;
}

/** The default state folder. */
export function machineStateDir(): string {
  return process.env.PLAYBLOCKS_MACHINE_DIR ?? join(homedir(), '.playblocks', 'machine');
}

/**
 * End Playwright's own server. With a browser open it takes the first signal as closing that browser and
 * lives on, so it is told again until it has ended, and stopped outright past 5 s.
 */
async function ended(child: ChildProcess): Promise<void> {
  const left = () => child.exitCode === null && child.signalCode === null;
  for (const end = Date.now() + 5000; left(); await new Promise((r) => setTimeout(r, 100)))
    child.kill(Date.now() < end ? 'SIGTERM' : 'SIGKILL');
}

const readPem = (v: string) => (v.includes('-----BEGIN') ? v : readFileSync(v, 'utf8'));

/** Read or make the server's certificate. */
function certificate(o: MachineServerOptions, dir: string, name: string): { cert: string; key: string } {
  if (o.tls) return { cert: readPem(o.tls.cert), key: readPem(o.tls.key) };
  const cf = join(dir, 'cert.pem');
  const kf = join(dir, 'key.pem');
  if (existsSync(cf) && existsSync(kf))
    return { cert: readFileSync(cf, 'utf8'), key: readFileSync(kf, 'utf8') };
  const c = selfSignedCert([name, 'localhost', '127.0.0.1', '::1']);
  writeFileSync(cf, c.cert);
  writeFileSync(kf, c.key, { mode: 0o600 });
  return c;
}

function readControl(dir: string): Control {
  try {
    return JSON.parse(readFileSync(join(dir, 'control.json'), 'utf8')) as Control;
  } catch {
    return {};
  }
}

/** Pause or resume a machine on the machine itself (it stays reachable and takes no new tests). */
export function setLocalPause(
  paused: boolean,
  reason = 'paused on the machine',
  dir = machineStateDir(),
): Control {
  mkdirSync(dir, { recursive: true });
  const c = readControl(dir);
  if (paused) c.paused = { by: 'local', at: Date.now(), reason, where: 'local' };
  else delete c.paused;
  writeFileSync(join(dir, 'control.json'), JSON.stringify(c, null, 1));
  return c;
}

function appAllowed(app: string | undefined, list: string[] | undefined): boolean {
  if (!app || !list) return true;
  const norm = (s: string) => toPosix(s).toLowerCase();
  return list.some((p) => {
    const re = new RegExp(
      `^${norm(p)
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replaceAll('*', '.*')}$`,
    );
    const a = norm(app);
    return re.test(a) || re.test(a.split('/').pop() ?? a);
  });
}

async function platformBackend(): Promise<UiaBackend> {
  // A recorded tree (tests and demos on any machine), as the local desktop driver honours it.
  if (process.env.PLAYBLOCKS_UIA_FIXTURE)
    return (await later(() => import('../driver-windows/index.ts'))).defaultBackend();
  if (process.platform === 'darwin')
    return (await later(() => import('../driver-mac/index.ts'))).jxaBackend();
  if (process.platform === 'linux')
    return (await later(() => import('../driver-linux/index.ts'))).atspiBackend();
  return (await later(() => import('../driver-windows/index.ts'))).defaultBackend();
}

/** Start a machine server. */
export async function startMachineServer(o: MachineServerOptions): Promise<RunningMachineServer> {
  const facts = await hostFacts();
  const name = o.name ?? facts.name;
  const dir = o.stateDir ?? machineStateDir();
  mkdirSync(dir, { recursive: true });
  if (!o.allow?.length)
    throw new PbError('E_CONFIG', 'the machine server needs an allowlist of addresses or subnets', {
      possibleCause:
        'no --allow may have been given (playblocks machine serve --allow 10.20.0.0/16, or 127.0.0.1 for this machine only)',
    });
  for (const a of o.allow) checkAllowEntry(a);
  if (o.github === false && !o.allow.every((a) => isLoopback(a.split('/')[0])))
    throw new PbError(
      'E_CONFIG',
      'the GitHub check can be left out only when the server accepts this machine alone',
      {
        possibleCause:
          'no --org may have been given while other machines are allowed (--org and --team, or only 127.0.0.1)',
      },
    );
  const { cert, key } = certificate(o, dir, name);
  const fingerprint = fingerprintOf(cert);
  const secure = createSecureContext({ cert, key });
  const keyFile = join(dir, 'local.key');
  if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(24).toString('hex'), { mode: 0o600 });
  const localKey = readFileSync(keyFile, 'utf8').trim();
  const logFile = join(dir, 'log.jsonl');
  const log = (e: Record<string, unknown>) => {
    try {
      if (existsSync(logFile) && statSync(logFile).size > 20 * 2 ** 20)
        renameSync(logFile, join(dir, 'log.1.jsonl'));
      appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), ...e })}\n`);
    } catch {}
  };
  const queue = new MachineQueue({
    machine: name,
    slots: o.slots ?? 1,
    stateDir: dir,
    ...(o.grid ? { desktopBusy: gridBusy(o.grid) } : {}),
    log,
  });
  const control = () => readControl(dir);
  const applyControl = () => {
    const c = control();
    queue.closed = c.benched
      ? `benched (${c.benched.reason})`
      : c.paused
        ? `paused ${c.paused.where === 'local' ? 'on the machine' : 'centrally'} (${c.paused.reason})`
        : undefined;
  };
  applyControl();
  const writeControl = (c: Control) => {
    writeFileSync(join(dir, 'control.json'), JSON.stringify(c, null, 1));
    applyControl();
    void queue.grant();
  };
  const sessions = new Map<string, Session>();
  const here = { playblocks: playblocksVersion(), playwright: playwrightVersion(), name };
  const ipOf = new WeakMap<object, string>();

  // ---- Playwright's own server, started on first use, on loopback only ----
  let pw: { port: number; child?: ChildProcess } | undefined = o.playwrightPort
    ? { port: o.playwrightPort }
    : undefined;
  let pwStarting: Promise<number> | undefined;
  const playwrightPort = (): Promise<number> => {
    if (pw) return Promise.resolve(pw.port);
    pwStarting ??= (async () => {
      const { freePort } = await later(() => import('../driver-windows/index.ts'));
      const port = await freePort();
      const cli = join(
        dirname(createRequire(import.meta.url).resolve('playwright-core/package.json')),
        'cli.js',
      );
      // Never --unsafe: clients cannot set executablePath, args or other launch options that run programs.
      const child = spawn(
        process.execPath,
        [cli, 'run-server', '--port', String(port), '--host', '127.0.0.1'],
        {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        },
      );
      await new Promise<void>((done, fail) => {
        const t = setTimeout(
          () => fail(new PbError('E_TIMEOUT', "Playwright's server did not start in 30 s")),
          30_000,
        );
        child.stdout!.on('data', (d) => {
          if (/Listening on/.test(String(d))) {
            clearTimeout(t);
            done();
          }
        });
        child.once('exit', (c) => {
          clearTimeout(t);
          pw = undefined;
          pwStarting = undefined;
          fail(new PbError('E_STATE', `Playwright's server stopped (exit ${c})`));
        });
      });
      pw = { port, child };
      log({ type: 'playwright.started', port });
      return port;
    })();
    return pwStarting;
  };

  // ---- the map held for the initiator (whole-run mode) ----
  const mapServers = new Map<
    string,
    { seen: number; pending: MapWaiter[]; poll?: (w: MapWaiter[]) => void }
  >();
  const mapLocks = new Map<string, { token: string; at: number }>();
  const mapFile = (run: string) => join(dir, 'maps', `${run.replace(/[^\w.-]/g, '_')}.json`);
  /** A run's map kept here: which writing of it stands (every one goes through this server), and who waits for the next. */
  const mapWrites = new Map<string, { at: string; waiting: Set<() => void> }>();
  const writesOf = (run: string) => {
    const had = mapWrites.get(run);
    const w = had ?? { at: randomUUID(), waiting: new Set<() => void>() };
    if (!had) mapWrites.set(run, w);
    return w;
  };
  const mapLocal = (body: Record<string, unknown>): unknown => {
    const run = String(body.run ?? '');
    const op = String(body.op);
    const f = mapFile(run);
    if (op === 'read') {
      try {
        return JSON.parse(readFileSync(f, 'utf8'));
      } catch {
        return {};
      }
    }
    if (op === 'lock') {
      const now = Date.now();
      const l = mapLocks.get(run);
      if (l && now - l.at < 10_000) return { locked: false };
      const token = randomUUID();
      mapLocks.set(run, { token, at: now });
      return { locked: true, token };
    }
    if (op === 'write') {
      if (mapLocks.get(run)?.token !== body.token)
        throw new PbError('E_STATE', 'the map was written without its lock');
      mkdirSync(join(dir, 'maps'), { recursive: true });
      writeFileSync(`${f}.tmp`, JSON.stringify(body.data));
      renameSync(`${f}.tmp`, f);
      const w = writesOf(run);
      w.at = randomUUID();
      for (const tell of [...w.waiting]) tell();
      return { ok: true };
    }
    // Answered once the map is another than the one the caller has seen, or as it is after a while.
    if (op === 'wait') {
      const w = writesOf(run);
      if (w.at !== body.since) return { at: w.at };
      return new Promise((done) => {
        const tell = () => {
          clearTimeout(t);
          w.waiting.delete(tell);
          done({ at: w.at });
        };
        const t = setTimeout(tell, 20_000);
        t.unref();
        w.waiting.add(tell);
      });
    }
    if (op === 'unlock') {
      if (mapLocks.get(run)?.token === body.token) mapLocks.delete(run);
      return { ok: true };
    }
    // Records streamed back: with no initiator serving the run they stay in the run's checkout here.
    if (op === 'results') return { kept: 'machine' };
    throw new PbError('E_INPUT', `unknown map operation "${op}"`);
  };
  const mapRequest = (body: Record<string, unknown>): Promise<unknown> => {
    const run = String(body.run ?? '');
    const srv = mapServers.get(run);
    // Held by the initiator while it serves the run (it polls); else kept here for the run.
    if (!srv || Date.now() - srv.seen > 30_000) return Promise.resolve(mapLocal(body));
    return new Promise((done, fail) => {
      const w: MapWaiter = {
        id: randomUUID(),
        run,
        body,
        done: (r) =>
          r.ok ? done(r.result) : fail(new PbError('E_STATE', r.error ?? 'the initiator failed')),
      };
      srv.pending.push(w);
      const poll = srv.poll;
      if (poll) {
        srv.poll = undefined;
        poll(srv.pending.splice(0));
      }
      setTimeout(
        () => fail(new PbError('E_TIMEOUT', 'the initiator did not answer for the run map in 30 s')),
        30_000,
      ).unref();
    });
  };
  const answered = new Map<string, MapWaiter>();

  // ---- requests ----
  const send = (res: ServerResponse, status: number, body: unknown) => {
    const text = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
    res.end(text);
  };
  const readBody = (req: IncomingMessage): Promise<Record<string, unknown>> =>
    new Promise((done, fail) => {
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (c: Buffer) => {
        size += c.length;
        if (size > 8 * 2 ** 20) {
          fail(new PbError('E_INPUT', 'request too large'));
          req.destroy();
        } else chunks.push(c);
      });
      req.on('end', () => {
        try {
          done(
            chunks.length
              ? (JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>)
              : {},
          );
        } catch {
          fail(new PbError('E_INPUT', 'the request is not JSON'));
        }
      });
      req.on('error', fail);
    });
  const fail = (res: ServerResponse, status: number, code: string, msg: string, cause?: string) =>
    send(res, status, { ok: false, err: { code, msg, ...(cause ? { cause } : {}) } });

  const sessionOf = (req: IncomingMessage): Session | undefined => {
    const id = req.headers['x-pb-session'];
    const s = typeof id === 'string' ? sessions.get(id) : undefined;
    if (s) s.seen = Date.now();
    return s;
  };
  const localCaller = (req: IncomingMessage, ip: string) =>
    isLoopback(ip) && req.headers['x-pb-local-key'] === localKey;

  const endSession = async (s: Session, why: string) => {
    sessions.delete(s.id);
    for (const [, h] of s.handles) await h.backend.close(h.root, { launched: h.launched }).catch(() => {});
    for (const t of s.tickets) queue.leave(t);
    log({ type: 'session.end', session: s.id, login: s.login, run: s.run, why });
  };
  const sweep = setInterval(() => {
    for (const s of sessions.values())
      if (Date.now() - s.seen > 15 * 60_000) void endSession(s, 'idle 15 minutes');
  }, 60_000);
  sweep.unref();

  const shares = new Map<string, { from: number; frames: number }>();
  let whole: ReturnType<typeof wholeRunner> | undefined;
  const command = async (s: Session, op: string, a: Record<string, unknown>): Promise<unknown> => {
    switch (op) {
      case 'facts':
        return { ...(await hostFacts({ name })), tags: o.tags ?? [], slots: o.slots ?? 1 };
      case 'browsers': {
        const { detectBrowsers } = await later(() => import('../config/index.ts'));
        return { playwright: here.playwright, found: detectBrowsers() };
      }
      case 'desktop.attach': {
        const t = (a.target ?? {}) as WindowTarget;
        if (!appAllowed(t.app, o.apps))
          throw new PbError('E_DENIED', `${name} does not allow opening "${t.app}"`, {
            possibleCause: `the program may not be on the machine's allowed list: ${(o.apps ?? []).join(', ')}`,
          });
        const env: Record<string, string> = {};
        for (const [k, v] of Object.entries((a.env ?? {}) as Record<string, string>))
          if (ENV_ALLOWED.test(k) && typeof v === 'string') env[k] = v;
        const { graftPlan } = await later(() => import('../driver-windows/index.ts'));
        const plan =
          a.graft && t.app && process.platform !== 'darwin'
            ? await graftPlan(t.app).catch(() => undefined)
            : undefined;
        const backend = await (o.backend ?? platformBackend)();
        const target: WindowTarget = {
          ...(t.app ? { app: t.app } : {}),
          ...(t.window ? { window: t.window } : {}),
          ...(t.pid ? { pid: t.pid } : {}),
          ...(t.desktop ? { desktop: true } : {}),
          ...(plan ? { args: plan.args } : {}),
          ...(plan || Object.keys(env).length ? { env: { ...env, ...(plan?.env ?? {}) } } : {}),
        };
        const r = await backend.attach(target);
        const handle = randomUUID();
        s.handles.set(handle, {
          backend,
          root: r.root,
          launched: !!t.app,
          ...(plan ? { graftPort: plan.port } : {}),
        });
        // Which of the optional calls this backend has, so the initiator's driver knows as it would locally.
        const has = DESKTOP_CALLS.filter(
          (f) => typeof (backend as unknown as Record<string, unknown>)[f] === 'function',
        );
        return {
          handle,
          pid: r.pid,
          root: r.root,
          backend: backend.name,
          has,
          ...(plan ? { graftPort: plan.port } : {}),
        };
      }
      case 'desktop.call': {
        const h = s.handles.get(String(a.handle));
        if (!h) throw new PbError('E_NOT_FOUND', 'that window is not attached in this session');
        const fn = String(a.fn) as DesktopCall;
        if (!(DESKTOP_CALLS as readonly string[]).includes(fn))
          throw new PbError('E_DENIED', `"${fn}" is not a driver command`, {
            candidates: [...DESKTOP_CALLS],
          });
        const f = (h.backend as unknown as Record<string, ((...x: unknown[]) => unknown) | undefined>)[fn];
        if (typeof f !== 'function') return { $none: true };
        const out = await f.apply(h.backend, (a.args ?? []) as unknown[]);
        if (fn === 'mainWindow' && out && typeof out === 'object' && 'root' in out) h.root = String(out.root);
        return wireResult(out, s);
      }
      case 'blob.get': {
        const b = s.blobs?.get(String(a.hash));
        if (!b)
          throw new PbError('E_NOT_FOUND', 'that result is no longer kept on the machine', {
            possibleCause: 'this may be because more than 16 large results came after it; call again',
          });
        return { $b64: b.toString('base64') };
      }
      case 'desktop.close': {
        const h = s.handles.get(String(a.handle));
        if (!h) return null;
        s.handles.delete(String(a.handle));
        await h.backend.close(h.root, { launched: h.launched });
        return null;
      }
      case 'queue.enter': {
        const kind = String(a.kind) as TicketKind;
        if (!['slot', 'exclusive', 'desktop'].includes(kind))
          throw new PbError('E_INPUT', `no queue for "${kind}"`);
        const r = await queue.enter(kind, {
          run: s.run,
          user: s.user,
          initiator: s.initiator,
          ...(a.test ? { test: String(a.test) } : {}),
          priority: Number(a.priority ?? 0) || 0,
          expiresMs: Number(a.expiresMs ?? o.leaseMs ?? DEFAULT_LEASE_MS),
          force: !!a.force,
        });
        if (r.ticket && r.state !== 'refused') s.tickets.add(r.ticket);
        return r;
      }
      case 'queue.wait':
        return queue.waitFor(String(a.ticket), Math.min(Number(a.ms ?? 10_000), 25_000));
      case 'queue.refresh':
        return queue.refresh(String(a.ticket));
      case 'queue.leave':
        queue.leave(String(a.ticket));
        s.tickets.delete(String(a.ticket));
        return null;
      case 'status':
        return status();
      case 'pause':
      case 'resume':
      case 'bench':
      case 'unbench': {
        const c = control();
        const reason = String(a.reason ?? (op === 'bench' ? 'benched' : 'paused centrally'));
        if (op === 'pause') c.paused = { by: s.login, at: Date.now(), reason, where: 'central' };
        if (op === 'resume') delete c.paused;
        if (op === 'bench') c.benched = { by: s.login, at: Date.now(), reason };
        if (op === 'unbench') delete c.benched;
        writeControl(c);
        log({ type: `control.${op}`, login: s.login, reason });
        return status();
      }
      case 'map.serve': {
        const run = String(a.run ?? s.run);
        const srv = mapServers.get(run) ?? { seen: 0, pending: [] };
        mapServers.set(run, srv);
        srv.seen = Date.now();
        if (srv.pending.length)
          return {
            requests: srv.pending.splice(0).map((w) => (answered.set(w.id, w), { id: w.id, ...w.body })),
          };
        return new Promise((done) => {
          const t = setTimeout(
            () => {
              srv.poll = undefined;
              done({ requests: [] });
            },
            Math.min(Number(a.ms ?? 20_000), 25_000),
          );
          srv.poll = (ws) => {
            clearTimeout(t);
            srv.seen = Date.now();
            done({ requests: ws.map((w) => (answered.set(w.id, w), { id: w.id, ...w.body })) });
          };
        });
      }
      case 'run.start': {
        if (!o.wholeRun)
          throw new PbError('E_DENIED', `${name} does not take whole runs`, {
            possibleCause:
              "the machine may not have turned whole-run mode on (it is the machine's own choice: machine.serve --whole-run)",
          });
        whole ??= wholeRunner({
          stateDir: dir,
          port,
          gitBase:
            o.wholeRun.gitBase ??
            (o.github && o.github.api ? o.github.api.replace(/\/api\/v3\/?$/, '/') : 'https://github.com/'),
          ...(o.github ? { owner: o.github.org } : {}),
          ...(o.wholeRun.keepDays ? { keepDays: o.wholeRun.keepDays } : {}),
        });
        const st = whole.start(s.login, s.token, a);
        log({ type: 'run.start', login: s.login, run: st.run, repo: st.repo, ref: st.ref });
        return st;
      }
      case 'run.status': {
        if (!whole) throw new PbError('E_NOT_FOUND', `no whole run "${String(a.run)}" on this machine`);
        return whole.status(String(a.run));
      }
      case 'map.answer': {
        const w = answered.get(String(a.id));
        if (!w) return null;
        answered.delete(w.id);
        w.done({ ok: !a.error, result: a.result, ...(a.error ? { error: String(a.error) } : {}) });
        return null;
      }
      case 'screen.frame': {
        // View only, off by default, its own permission, logged, time-limited, announced.
        const share = o.screenShare;
        if (!share)
          throw new PbError('E_DENIED', 'screen sharing is off on this machine', {
            possibleCause:
              "the machine's owner may not have turned it on in the machine's own configuration (screenShare)",
          });
        if (share.logins && !share.logins.includes(s.login))
          throw new PbError('E_DENIED', `${s.login} may not watch this machine's screen`);
        const now = Date.now();
        const sh = shares.get(s.id) ?? { from: now, frames: 0 };
        if (!shares.has(s.id)) {
          shares.set(s.id, sh);
          log({ type: 'screen.share.start', session: s.id, login: s.login });
          (
            o.onShare ??
            ((who, on) =>
              console.log(
                `PlayBlocks machine: screen ${on ? 'being shared with' : 'no longer shared with'} ${who}`,
              ))
          )(s.login, true);
        }
        if (now - sh.from > (share.maxMs ?? 600_000)) {
          shares.delete(s.id);
          log({ type: 'screen.share.end', session: s.id, login: s.login, why: 'time limit' });
          (o.onShare ?? (() => undefined))(s.login, false);
          throw new PbError('E_STATE', 'the screen share reached its time limit', {
            possibleCause: 'the share may have run longer than its time limit (a new share starts again)',
          });
        }
        sh.frames++;
        const { hostFacts } = await later(() => import('./facts.ts'));
        const screens = (await hostFacts({ name })).screens;
        const x0 = Math.min(...screens.map((x) => x.x), 0);
        const y0 = Math.min(...screens.map((x) => x.y), 0);
        const x1 = Math.max(...screens.map((x) => x.x + x.width), 1);
        const y1 = Math.max(...screens.map((x) => x.y + x.height), 1);
        const backend = await (o.backend ?? platformBackend)();
        const png = await backend.screenshot([x0, y0, x1 - x0, y1 - y0]);
        return { png: png.toString('base64'), at: now, masked: false };
      }
      case 'screen.stop': {
        if (shares.delete(s.id)) {
          log({ type: 'screen.share.end', session: s.id, login: s.login, why: 'stopped' });
          (
            o.onShare ??
            ((who, on) =>
              console.log(
                `PlayBlocks machine: screen ${on ? 'being shared with' : 'no longer shared with'} ${who}`,
              ))
          )(s.login, false);
        }
        return null;
      }
      case 'bye':
        if (shares.delete(s.id)) log({ type: 'screen.share.end', session: s.id, login: s.login, why: 'bye' });
        await endSession(s, 'bye');
        return null;
      default:
        throw new PbError('E_DENIED', `"${op}" is not a machine command`, {
          candidates: [...MACHINE_COMMANDS],
        });
    }
  };

  const status = () => ({
    name,
    playblocks: here.playblocks,
    playwright: here.playwright,
    tags: o.tags ?? [],
    ...control(),
    queue: queue.status(),
    sessions: [...sessions.values()].map((s) => ({
      login: s.login,
      run: s.run,
      initiator: s.initiator,
      ip: s.ip,
      since: s.at,
    })),
    grid: o.grid ?? null,
  });

  const summary = (op: string, a: Record<string, unknown>) => {
    if (op !== 'desktop.call') return a;
    const fn = String(a.fn);
    const args = (a.args ?? []) as unknown[];
    return {
      fn,
      args: MASKED_CALLS.has(fn)
        ? args.map((x) => (typeof x === 'string' ? `<${x.length} characters>` : x))
        : args,
    };
  };

  const http = createHttp(async (req, res) => {
    const ip = ipOf.get(req.socket) ?? req.socket.remoteAddress ?? '';
    const url = new URL(req.url ?? '/', 'https://machine');
    try {
      if (req.method === 'GET' && url.pathname === '/pb/hello')
        return send(res, 200, {
          ok: true,
          name,
          playblocks: here.playblocks,
          playwright: here.playwright,
          fingerprint,
        });
      if (req.method === 'POST' && url.pathname === '/pb/connect') {
        const body = await readBody(req);
        const mismatch = versionMismatch(here, {
          playblocks: body.playblocks as string | undefined,
          playwright: body.playwright as string | undefined,
          name: String(body.initiator ?? 'the initiator'),
        });
        if (mismatch) {
          log({ type: 'refused', ip, why: 'version', mismatch });
          return fail(res, 409, 'E_VERSION', mismatch);
        }
        let login: string;
        let token: string | undefined;
        if (localCaller(req, ip)) login = `local:${String(body.user ?? '')}`;
        else if (o.github === false) login = `loopback:${String(body.user ?? '')}`;
        else {
          const auth = String(req.headers.authorization ?? '');
          const bearer = /^Bearer\s+(.+)$/i.exec(auth)?.[1];
          const a = await checkGithubToken(bearer, o.github, join(dir, 'github-cache.json'));
          if (!a.ok) {
            log({ type: 'refused', ip, why: 'github', login: a.login, says: a.why });
            return fail(res, 403, 'E_DENIED', `${name} refused the connection: ${a.why}`);
          }
          login = a.login!;
          token = bearer;
        }
        const s: Session = {
          id: randomUUID(),
          login,
          ...(token ? { token } : {}),
          run: String(body.run ?? randomUUID()),
          user: String(body.user ?? login),
          initiator: String(body.initiator ?? ip),
          ip,
          at: Date.now(),
          seen: Date.now(),
          handles: new Map(),
          tickets: new Set(),
        };
        sessions.set(s.id, s);
        log({
          type: 'session.start',
          session: s.id,
          login,
          ip,
          run: s.run,
          user: s.user,
          initiator: s.initiator,
        });
        return send(res, 200, {
          ok: true,
          session: s.id,
          machine: { ...(await hostFacts({ name })), tags: o.tags ?? [], slots: o.slots ?? 1 },
          playblocks: here.playblocks,
          playwright: here.playwright,
          ...control(),
        });
      }
      if (req.method === 'POST' && url.pathname === '/pb/cmd') {
        const s = sessionOf(req);
        if (!s)
          return fail(
            res,
            401,
            'E_DENIED',
            'no session: connect first',
            'the session ended or the server restarted; connect again',
          );
        const body = await readBody(req);
        const op = String(body.op);
        const args = (body.args ?? {}) as Record<string, unknown>;
        if (op !== 'queue.wait' && op !== 'map.serve' && op !== 'queue.refresh' && op !== 'run.status')
          log({ type: 'cmd', login: s.login, run: s.run, ip, op, args: summary(op, args) });
        try {
          const result = await command(s, op, args);
          return send(res, 200, { ok: true, result });
        } catch (e) {
          const err = e as PbError;
          log({ type: 'cmd.error', login: s.login, op, msg: err.message });
          return fail(
            res,
            err.code === 'E_DENIED' ? 403 : 500,
            err.code ?? 'E_INTERNAL',
            err.message,
            err.possibleCause,
          );
        }
      }
      if (req.method === 'GET' && url.pathname === '/pb/status') {
        if (!sessionOf(req) && !localCaller(req, ip)) return fail(res, 401, 'E_DENIED', 'connect first');
        return send(res, 200, { ok: true, result: status() });
      }
      if (req.method === 'POST' && url.pathname === '/pb/map') {
        const s = sessionOf(req);
        if (!s && !localCaller(req, ip))
          return fail(
            res,
            401,
            'E_DENIED',
            "the run map is for this machine's own tests and connected initiators",
          );
        const body = await readBody(req);
        try {
          return send(res, 200, { ok: true, result: await mapRequest({ ...body, run: body.run ?? s?.run }) });
        } catch (e) {
          return fail(res, 500, (e as PbError).code ?? 'E_INTERNAL', (e as Error).message);
        }
      }
      if (req.method === 'POST' && url.pathname === '/pb/local') {
        // A test on this machine (whole-run mode) uses the queue and the lease through its own server.
        if (!localCaller(req, ip))
          return fail(res, 401, 'E_DENIED', "only this machine's own tests, with its local key");
        const body = await readBody(req);
        let s = [...sessions.values()].find((x) => x.login === `local:${body.run}` && x.run === body.run);
        if (!s) {
          s = {
            id: randomUUID(),
            login: `local:${body.run}`,
            run: String(body.run),
            user: String(body.user ?? ''),
            initiator: String(body.initiator ?? name),
            ip,
            at: Date.now(),
            seen: Date.now(),
            handles: new Map(),
            tickets: new Set(),
          };
          sessions.set(s.id, s);
        }
        s.seen = Date.now();
        const op = String(body.op);
        if (!['queue.enter', 'queue.wait', 'queue.refresh', 'queue.leave', 'status'].includes(op))
          return fail(res, 403, 'E_DENIED', `"${op}" is not for local use`);
        try {
          return send(res, 200, {
            ok: true,
            result: await command(s, op, (body.args ?? {}) as Record<string, unknown>),
          });
        } catch (e) {
          return fail(res, 500, (e as PbError).code ?? 'E_INTERNAL', (e as Error).message);
        }
      }
      return fail(res, 404, 'E_NOT_FOUND', `no ${req.method} ${url.pathname} on a machine server`);
    } catch (e) {
      return fail(res, 500, 'E_INTERNAL', (e as Error).message);
    }
  });
  http.on('upgrade', async (req, sock: Socket) => {
    const ip = ipOf.get(sock) ?? sock.remoteAddress ?? '';
    const refuse = (code: number, msg: string) => {
      sock.end(`HTTP/1.1 ${code} ${msg}\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`);
    };
    const s = sessionOf(req);
    if (!s) return refuse(401, 'Connect First');
    const url = new URL(req.url ?? '/', 'https://machine');
    let port: number;
    if (url.pathname === '/pb/tunnel/playwright') {
      try {
        port = await playwrightPort();
      } catch (e) {
        log({ type: 'tunnel.error', target: 'playwright', msg: (e as Error).message });
        return refuse(503, 'Playwright Server Unavailable');
      }
    } else {
      const m = /^\/pb\/tunnel\/devtools\/(\d+)$/.exec(url.pathname);
      const want = m ? Number(m[1]) : 0;
      // Only a DevTools port of an app this session opened (the graft), nothing else on the machine.
      if (!want || ![...s.handles.values()].some((h) => h.graftPort === want))
        return refuse(403, 'Not A Port Of This Session');
      port = want;
    }
    log({ type: 'tunnel', login: s.login, run: s.run, ip, target: url.pathname.slice('/pb/tunnel/'.length) });
    const up = netConnect(port, '127.0.0.1');
    up.once('connect', () => {
      sock.write('HTTP/1.1 101 Switching Protocols\r\nupgrade: pb-tunnel\r\nconnection: upgrade\r\n\r\n');
      up.pipe(sock);
      sock.pipe(up);
    });
    const close = () => {
      up.destroy();
      sock.destroy();
    };
    up.on('error', close);
    sock.on('error', close);
    up.on('close', close);
    sock.on('close', close);
  });

  const take = (raw: Socket, clientIp: string) => {
    if (!ipAllowed(clientIp, o.allow)) {
      log({ type: 'refused', ip: clientIp, why: 'not on the allowlist' });
      raw.destroy();
      return;
    }
    const t = new TLSSocket(raw, { isServer: true, secureContext: secure });
    ipOf.set(t, clientIp);
    t.on('error', () => t.destroy());
    http.emit('connection', t);
  };

  let net: Server | undefined;
  let port = 0;
  const open = new Set<Socket>();
  if (!o.relayOnly) {
    net = createNet((raw) => {
      open.add(raw);
      raw.once('close', () => open.delete(raw));
      take(raw, raw.remoteAddress ?? '');
    });
    await new Promise<void>((done, fail2) => {
      net!.once('error', fail2);
      net!.listen(o.port ?? DEFAULT_MACHINE_PORT, o.host ?? '0.0.0.0', () => done());
    });
    port = (net.address() as { port: number }).port;
  }
  const relay = o.relay ? dialRelay({ ...o.relay, name, take, log }) : undefined;
  log({ type: 'server.start', name, port, relay: o.relay?.address ?? null, playblocks: here.playblocks });
  return {
    name,
    port,
    fingerprint,
    stateDir: dir,
    localKey,
    queue,
    take,
    async stop() {
      clearInterval(sweep);
      relay?.stop();
      for (const s of [...sessions.values()]) await endSession(s, 'server stopped');
      if (pw?.child) await ended(pw.child);
      for (const r of open) r.destroy();
      await new Promise<void>((done) => (net ? net.close(() => done()) : done()));
      http.close();
      log({ type: 'server.stop', name });
    },
  };
}
