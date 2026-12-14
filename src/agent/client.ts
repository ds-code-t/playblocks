// The client side of the session host: find it, start it, forward calls to it, stop it.
// Kept free of the host's own dependencies (Playwright, drivers, the dashboard), so a CLI call
// that only forwards to a running host starts quickly.
import { type SpawnOptions, spawn } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { type Envelope, type InvokeOptions, PbError } from '../registry/index.ts';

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
  opts: Omit<InvokeOptions, 'surface' | 'services' | 'cwd' | 'progress'> & {
    surface?: string;
    /** Ask the host to write progress lines, then the envelope, as newline-delimited JSON. */
    streamProgress?: boolean;
  };
}

export interface ForwardOptions {
  signal?: AbortSignal;
  onProgress?: (note: { progress: number; total?: number; message?: string }) => void;
}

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

/**
 * Take the folder's host-start lock (.playblocks/host.lock), so two CLI calls at once start one
 * hub, not two (C5). A lock older than 30 s is left over from a crashed start and is taken over.
 */
async function withStartLock<T>(cwd: string, fn: () => Promise<T>): Promise<T> {
  mkdirSync(join(cwd, '.playblocks'), { recursive: true });
  const lock = join(cwd, '.playblocks', 'host.lock');
  for (let i = 0; ; i++) {
    try {
      closeSync(openSync(lock, 'wx'));
      break;
    } catch {
      let age = 0;
      try {
        age = Date.now() - statSync(lock).mtimeMs;
      } catch {
        continue;
      }
      if (age > 30_000) rmSync(lock, { force: true });
      else if (i > 150) throw new PbError('E_TIMEOUT', 'another call is starting the session host');
      else await new Promise((r) => setTimeout(r, 100));
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(lock, { force: true });
  }
}

/** The running host for this folder, starting one if needed. */
export async function ensureHost(
  cwd: string,
  bin: string,
  opts: { start?: () => void; probe?: (h: HostInfo) => Promise<HostProbe> } = {},
): Promise<HostInfo> {
  const probe = opts.probe ?? ((h: HostInfo) => probeHost(h));
  const existing = readHost(cwd);
  if (existing && (await probe(existing)) === 'ours') return existing;
  return withStartLock(cwd, async () => {
    // Another call may have started it while this one waited for the lock.
    const now = readHost(cwd);
    if (now) {
      const p = await probe(now);
      if (p === 'ours') return now;
      // A host that is merely slow to answer is not removed (its sessions would be lost).
      if (p === 'unknown')
        throw new PbError('E_TIMEOUT', 'the session host does not answer', {
          possibleCause: 'the session host may be busy, or stuck (playblocks host stop ends it)',
        });
      rmSync(hostFile(cwd), { force: true });
    }
    if (opts.start) opts.start();
    else spawn(process.execPath, [bin, 'host', 'serve'], hostSpawnOptions(cwd)).unref();
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const h = readHost(cwd);
      if (h && (await probe(h)) === 'ours') return h;
    }
    throw new PbError('E_TIMEOUT', 'the session host did not start', {
      possibleCause:
        'the session host may not have been able to start here (playblocks host serve shows why)',
    });
  });
}

/**
 * Record a hub in .playblocks/host.json, so CLI calls in this folder use it. Written whole (a
 * temporary file renamed into place, so a reader never sees half of it) and readable only by the
 * owner, since it holds the hub's token (C5, C16).
 */
export function writeHost(cwd: string, info: HostInfo & Record<string, unknown>): void {
  mkdirSync(join(cwd, '.playblocks'), { recursive: true });
  const file = hostFile(cwd);
  const part = `${file}.${process.pid}.tmp`;
  writeFileSync(part, JSON.stringify(info), { mode: 0o600 });
  renameSync(part, file);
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
          possibleCause: `process ${h.pid} may be a PlayBlocks session host of another version, or another program on that port (ending it and deleting ${hostFile(cwd)} clears it)`,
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
    throw new PbError('E_TIMEOUT', `host process ${h.pid} did not exit`, {
      possibleCause: `process ${h.pid} may be stuck, and only ending it by hand stops it`,
    });
  // A host killed by a signal (always on Windows) cannot remove its own file.
  forgetHost(cwd, h);
  return { stopped: h.pid, graceful };
}

/** The host's operation list (name, host, params), or null when no host answers. */
export function hostOps(
  h: HostInfo,
): Promise<{ name: string; host?: string; params?: Record<string, unknown> }[] | null> {
  return new Promise((res) => {
    const r = request(
      {
        host: '127.0.0.1',
        port: h.port,
        path: '/ops',
        method: 'GET',
        headers: { 'x-pb-token': h.token },
      },
      async (resp) => {
        let text = '';
        for await (const c of resp) text += c;
        if (resp.statusCode !== 200) res(null);
        else {
          try {
            res(JSON.parse(text));
          } catch {
            res(null);
          }
        }
      },
    );
    r.setTimeout(1500, () => {
      r.destroy();
      res(null);
    });
    r.on('error', () => res(null));
    r.end();
  });
}

/** Forward an op to the host. Uses node:http so long waits (chat.wait, ask) never time out. */
export function forward(h: HostInfo, req: InvokeRequest, extra?: ForwardOptions): Promise<Envelope> {
  if (extra?.signal?.aborted)
    return Promise.reject(new PbError('E_STATE', 'the call was cancelled (the client went away)'));
  const bodyReq = extra?.onProgress ? { ...req, opts: { ...req.opts, streamProgress: true } } : req;
  const body = JSON.stringify(bodyReq);
  return new Promise((res, rej) => {
    // One settlement. Cancelling destroys the socket, and both the error event and the body
    // reader see it; a second rejection would escape as an unhandled error and drop the session.
    let settled = false;
    const succeed = (env: Envelope) => {
      if (settled) return;
      settled = true;
      res(env);
    };
    const reject = (err: PbError) => {
      if (settled) return;
      settled = true;
      rej(err);
    };
    const fail = (e: Error) => {
      const code = (e as NodeJS.ErrnoException).code ?? '';
      reject(
        extra?.signal?.aborted || e.message === 'aborted'
          ? new PbError('E_STATE', 'the call was cancelled (the client went away)')
          : /socket hang up|ECONNRESET/.test(`${e.message} ${code}`)
            ? new PbError('E_STATE', 'the session host stopped while this call was waiting', {
                possibleCause:
                  'the host may have been stopped or restarted by another command (any command starts it again)',
              })
            : new PbError('E_IO', `session host: ${e.message}`),
      );
    };
    const r = request(
      {
        host: '127.0.0.1',
        port: h.port,
        path: '/invoke',
        method: 'POST',
        // A call of its own socket, so a long streamed call cannot hold up the next one.
        agent: false,
        headers: {
          'content-type': 'application/json',
          'x-pb-token': h.token,
          'content-length': Buffer.byteLength(body),
        },
      },
      (resp) => {
        void (async () => {
          try {
            const ndjson = String(resp.headers['content-type'] ?? '').includes('ndjson');
            if (!ndjson) {
              let text = '';
              for await (const c of resp) text += c;
              if (resp.statusCode !== 200)
                reject(new PbError('E_IO', `session host replied ${resp.statusCode}`));
              else succeed(JSON.parse(text) as Envelope);
              return;
            }
            let buf = '';
            let env: Envelope | undefined;
            const take = (line: string) => {
              if (!line.trim()) return;
              const msg = JSON.parse(line) as {
                envelope?: Envelope;
                progress?: { progress: number; total?: number; message?: string };
              };
              if (msg.envelope) env = msg.envelope;
              else if (msg.progress) extra?.onProgress?.(msg.progress);
            };
            for await (const c of resp) {
              buf += c;
              let i = buf.indexOf('\n');
              while (i >= 0) {
                take(buf.slice(0, i));
                buf = buf.slice(i + 1);
                i = buf.indexOf('\n');
              }
            }
            take(buf);
            if (resp.statusCode !== 200 || !env)
              reject(new PbError('E_IO', `session host replied ${resp.statusCode}`));
            else succeed(env);
          } catch (e) {
            fail(e instanceof Error ? e : new Error(String(e)));
          }
        })();
      },
    );
    if (extra?.signal) extra.signal.addEventListener('abort', () => r.destroy(), { once: true });
    r.on('error', fail);
    r.end(body);
  });
}

export function hostRunning(cwd: string): boolean {
  return existsSync(hostFile(cwd));
}
