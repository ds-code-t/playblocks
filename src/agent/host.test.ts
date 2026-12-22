import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type RequestListener, type Server } from 'node:http';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { defineOp, type PbError, Registry } from '../registry/index.ts';
import { hostOps } from './client.ts';
import {
  connectionRefused,
  createHost,
  ensureHost,
  forward,
  type HostInfo,
  hostFile,
  hostSpawnOptions,
  probeHost,
  stopHost,
  writeHost,
} from './host.ts';

test('the session host starts detached and silent, without a console window on Windows', () => {
  const o = hostSpawnOptions('/project', { PATH: 'p' });
  assert.equal(o.cwd, '/project');
  assert.equal(o.detached, true);
  assert.equal(o.stdio, 'ignore');
  assert.equal(o.windowsHide, true);
  assert.deepEqual(o.env, { PATH: 'p', PLAYBLOCKS_IN_HOST: '1' });
});

// --- host stop: never signal a pid unless the token-checked /health proves it is still our host ---

async function listen(t: TestContext, server: Server): Promise<number> {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(
    () =>
      new Promise<void>((r) => {
        server.closeAllConnections();
        server.close(() => r());
      }),
  );
  return (server.address() as { port: number }).port;
}

function serve(t: TestContext, handler: RequestListener): Promise<number> {
  return listen(t, createServer(handler));
}

/** A port on 127.0.0.1 where nothing listens. */
async function freePort(): Promise<number> {
  const s = createServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const port = (s.address() as { port: number }).port;
  await new Promise<void>((r) => s.close(() => r()));
  return port;
}

/** A project folder whose host.json records the host. */
function project(t: TestContext, h: Omit<HostInfo, 'cwd'>): HostInfo {
  const cwd = tempDir(t, 'pb-host-');
  mkdirSync(join(cwd, '.playblocks'));
  const info = { ...h, cwd };
  writeFileSync(hostFile(cwd), JSON.stringify(info));
  return info;
}

/** A stand-in for process.kill that records every call; the pid lives until SIGTERM (or `exit()`). */
function fakeKill() {
  const calls: (NodeJS.Signals | 0 | undefined)[] = [];
  let alive = true;
  const kill = (_pid: number, sig?: NodeJS.Signals | 0) => {
    calls.push(sig);
    if (!alive) throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' });
    if (sig === 'SIGTERM') alive = false; // delivered; the process is gone afterwards
    return true;
  };
  return {
    kill,
    calls,
    signals: () => calls.filter((s) => s !== 0),
    exit: () => {
      alive = false;
    },
  };
}

const TOKEN = 'a'.repeat(32);
// Any pid works: the fake kill never signals a real process.
const PID = 424242;

test('host stop with nothing listening: no signal at all, stale host.json removed, reported stopped', async (t) => {
  const h = project(t, { port: await freePort(), token: TOKEN, pid: PID });
  const k = fakeKill();
  const r = await stopHost(h, { kill: k.kill, waitMs: 500 });
  assert.deepEqual(r, { stopped: PID, graceful: false, already: true, reason: 'not-listening' });
  assert.deepEqual(k.calls, [], 'process.kill was never called, not even to probe the (maybe reused) pid');
  assert.ok(!existsSync(hostFile(h.cwd)));
});

test('a stale host.json is removed only while it still describes the host being stopped', async (t) => {
  const h = project(t, { port: await freePort(), token: TOKEN, pid: PID });
  const newer = { ...h, pid: PID + 1 };
  writeFileSync(hostFile(h.cwd), JSON.stringify(newer)); // another host took over in the meantime
  const k = fakeKill();
  const r = await stopHost(h, { kill: k.kill });
  assert.equal(r.already, true);
  assert.equal(r.reason, 'not-listening');
  assert.deepEqual(JSON.parse(readFileSync(hostFile(h.cwd), 'utf8')), newer);
  assert.deepEqual(k.calls, []);
});

test('a live host with /stop stops gracefully and is never signalled', async (t) => {
  const k = fakeKill();
  const seen: string[] = [];
  const port = await serve(t, (req, res) => {
    seen.push(`${req.method} ${req.url} ${req.headers['x-pb-token']}`);
    if (req.method === 'POST' && req.url === '/stop' && req.headers['x-pb-token'] === TOKEN) {
      res.writeHead(200).end('stopping');
      setTimeout(k.exit, 150); // exits a moment later, as the real host does
    } else res.writeHead(404).end();
  });
  const h = project(t, { port, token: TOKEN, pid: PID });
  const r = await stopHost(h, { kill: k.kill, waitMs: 5000 });
  assert.deepEqual(r, { stopped: PID, graceful: true });
  assert.deepEqual(seen, [`POST /stop ${TOKEN}`]);
  assert.deepEqual(k.signals(), [], 'only signal 0 (is it still there?) was used');
  assert.ok(!existsSync(hostFile(h.cwd)));
});

test('a host without /stop is signalled only after the token-checked /health confirms its pid', async (t) => {
  // A bare host from createHost has /health but no /stop (as an older host had); it runs in this process.
  const { server, token } = createHost(new Registry(), { cwd: tempDir(t, 'pb-host-wd-') });
  const log: string[] = [];
  server.prependListener('request', (req) => log.push(`${req.method} ${req.url}`));
  const port = await listen(t, server);
  const h = project(t, { port, token, pid: process.pid });
  const k = fakeKill();
  const kill = (pid: number, sig?: NodeJS.Signals | 0) => {
    if (sig === 'SIGTERM') log.push('SIGTERM');
    return k.kill(pid, sig);
  };
  const r = await stopHost(h, { kill, waitMs: 2000 });
  assert.deepEqual(r, { stopped: process.pid, graceful: false });
  assert.deepEqual(log, ['POST /stop', 'GET /health', 'SIGTERM']);
  assert.ok(!existsSync(hostFile(h.cwd)), 'host.json of the signalled host is removed');

  // The same when /stop exists but fails.
  const k2 = fakeKill();
  const port2 = await serve(t, (req, res) => {
    if (req.url === '/stop') res.writeHead(500).end('boom');
    else if (req.url === '/health' && req.headers['x-pb-token'] === TOKEN)
      res.writeHead(200).end(JSON.stringify({ host: 'playblocks', pid: PID }));
    else res.writeHead(403).end();
  });
  const h2 = project(t, { port: port2, token: TOKEN, pid: PID });
  assert.deepEqual(await stopHost(h2, { kill: k2.kill, waitMs: 2000 }), { stopped: PID, graceful: false });
  assert.deepEqual(k2.signals(), ['SIGTERM']);
});

test('a process on the recorded port that is not our host is never signalled', async (t) => {
  // Another PlayBlocks host (another token) took the port: /stop and /health answer 403.
  const other = createHost(new Registry(), { cwd: tempDir(t, 'pb-host-wd-') });
  const h1 = project(t, { port: await listen(t, other.server), token: TOKEN, pid: PID });
  const k1 = fakeKill();
  assert.deepEqual(await stopHost(h1, { kill: k1.kill }), {
    stopped: PID,
    graceful: false,
    already: true,
    reason: 'other-process',
  });
  assert.deepEqual(k1.calls, []);
  assert.ok(!existsSync(hostFile(h1.cwd)), 'our host cannot be on that port, so its host.json is stale');

  // A host that accepts the token but reports another pid is not the recorded process either.
  const p2 = await serve(t, (req, res) => {
    if (req.url === '/health') res.writeHead(200).end(JSON.stringify({ host: 'playblocks', pid: PID + 1 }));
    else res.writeHead(404).end();
  });
  const k2 = fakeKill();
  const r2 = await stopHost(project(t, { port: p2, token: TOKEN, pid: PID }), { kill: k2.kill });
  assert.equal(r2.already, true);
  assert.equal(r2.reason, 'other-process');
  assert.deepEqual(k2.calls, []);

  // A server that answers everything with 200 "ok" (or an older host): identity unknown, so the stop
  // is refused, nothing is signalled, and host.json stays.
  const k3 = fakeKill();
  const p3 = await serve(t, (req, res) => {
    if (req.method === 'POST') res.writeHead(404).end();
    else res.writeHead(200).end('ok');
  });
  const h3 = project(t, { port: p3, token: TOKEN, pid: PID });
  await assert.rejects(stopHost(h3, { kill: k3.kill }), (e: PbError) => {
    assert.equal(e.code, 'E_STATE');
    assert.match(e.message, /nothing was signalled/);
    return true;
  });
  assert.deepEqual(k3.calls, []);
  assert.ok(existsSync(hostFile(h3.cwd)));

  // /health fails with a server error: no signal.
  const k4 = fakeKill();
  const p4 = await serve(t, (_req, res) => res.writeHead(500).end());
  await assert.rejects(stopHost(project(t, { port: p4, token: TOKEN, pid: PID }), { kill: k4.kill }));
  assert.deepEqual(k4.calls, []);

  // Something accepts the connection but never answers (a timeout, not a refusal): no signal.
  const k5 = fakeKill();
  const p5 = await serve(t, () => {});
  const h5 = project(t, { port: p5, token: TOKEN, pid: PID });
  await assert.rejects(stopHost(h5, { kill: k5.kill, requestMs: 300 }));
  assert.deepEqual(k5.calls, []);
  assert.ok(existsSync(hostFile(h5.cwd)));
});

test('/health is a plain ping without a token and proves identity only with the right one', async (t) => {
  const { server, token } = createHost(new Registry(), { cwd: tempDir(t, 'pb-host-wd-') });
  const port = await listen(t, server);
  const url = `http://127.0.0.1:${port}/health`;
  const ping = await fetch(url);
  assert.equal(ping.status, 200);
  assert.equal(await ping.text(), 'ok');
  const wrong = await fetch(url, { headers: { 'x-pb-token': 'nope' } });
  assert.equal(wrong.status, 403);
  await wrong.body?.cancel();
  const right = await fetch(url, { headers: { 'x-pb-token': token } });
  assert.deepEqual(await right.json(), { host: 'playblocks', pid: process.pid });
  const h = { port, token, pid: process.pid, cwd: '' };
  assert.equal(await probeHost(h), 'ours');
  assert.equal(await probeHost({ ...h, token: 'nope' }), 'other');
  assert.equal(await probeHost({ ...h, pid: process.pid + 1 }), 'other');
  assert.equal(await probeHost({ ...h, port: await freePort() }), 'gone');
});

test('only a refused connection counts as "nothing is listening"', async () => {
  const refused = await fetch(`http://127.0.0.1:${await freePort()}/`).catch((e: unknown) => e);
  assert.ok(connectionRefused(refused), String(refused));
  assert.equal(connectionRefused(new DOMException('timed out', 'TimeoutError')), false);
  assert.equal(connectionRefused(Object.assign(new Error('reset'), { code: 'ECONNRESET' })), false);
  assert.equal(connectionRefused(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } })), true);
  const many = new TypeError('fetch failed', { cause: new AggregateError([{ code: 'ECONNREFUSED' }]) });
  assert.equal(connectionRefused(many), true);
});

test('a host that exits between /health and the signal is reported as already stopped (exited)', async (t) => {
  const port = await serve(t, (req, res) => {
    if (req.url === '/health' && req.headers['x-pb-token'] === TOKEN)
      res.writeHead(200).end(JSON.stringify({ host: 'playblocks', pid: PID }));
    else res.writeHead(404).end();
  });
  const h = project(t, { port, token: TOKEN, pid: PID });
  const calls: (NodeJS.Signals | 0 | undefined)[] = [];
  const kill = (_pid: number, sig?: NodeJS.Signals | 0) => {
    calls.push(sig);
    throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' });
  };
  const r = await stopHost(h, { kill });
  assert.deepEqual(r, { stopped: PID, graceful: false, already: true, reason: 'exited' });
  assert.deepEqual(calls, ['SIGTERM']);
  assert.ok(!existsSync(hostFile(h.cwd)));
});

test('two CLI calls at once start one hub, host.json is private and whole, and a slow host is kept', async (t) => {
  const cwd = tempDir(t, 'pb-ensure-');
  let starts = 0;
  const start = () => {
    starts++;
    setTimeout(() => writeHost(cwd, { port: 1, token: 'tok', pid: 4242, cwd }), 150);
  };
  const probe = async (h: HostInfo) => (h.pid === 4242 ? ('ours' as const) : ('gone' as const));
  const [a, b] = await Promise.all([
    ensureHost(cwd, 'bin', { start, probe }),
    ensureHost(cwd, 'bin', { start, probe }),
  ]);
  assert.equal(starts, 1);
  assert.equal(a.pid, b.pid);
  assert.ok(!existsSync(join(cwd, '.playblocks', 'host.lock')), 'the start lock is released');
  if (process.platform !== 'win32') {
    const { statSync } = await import('node:fs');
    assert.equal(statSync(hostFile(cwd)).mode & 0o777, 0o600);
  }
  // A probe that cannot tell (a busy host) never deletes host.json.
  await assert.rejects(
    ensureHost(cwd, 'bin', { start, probe: async () => 'unknown' }),
    (e: PbError) => e.code === 'E_TIMEOUT',
  );
  assert.ok(existsSync(hostFile(cwd)));
});

test('a client that goes away cancels its call: the op sees its signal aborted', async (t) => {
  let aborted = false;
  let started: () => void = () => {};
  const began = new Promise<void>((r) => {
    started = r;
  });
  const op = defineOp({
    name: 'test.slow',
    group: 'running',
    summary: 'waits until cancelled',
    tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'read' },
    async run(_i, ctx) {
      started();
      await new Promise<void>((r) => {
        if (ctx.signal?.aborted) r();
        ctx.signal?.addEventListener('abort', () => r());
        setTimeout(r, 5000).unref();
      });
      aborted = !!ctx.signal?.aborted;
      return {};
    },
  });
  const { server, token } = createHost(new Registry().add(op), { cwd: tempDir(t, 'pb-host-wd-') });
  const port = await listen(t, server);
  const ctrl = new AbortController();
  const req = fetch(`http://127.0.0.1:${port}/invoke`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-pb-token': token },
    body: JSON.stringify({ op: 'test.slow', input: {}, opts: { surface: 'cli' } }),
    signal: ctrl.signal,
  }).catch(() => undefined);
  await began;
  ctrl.abort();
  await req;
  for (let k = 0; k < 50 && !aborted; k++) await new Promise((r) => setTimeout(r, 20));
  assert.ok(aborted, 'the op was cancelled when its client went away');
});

test("a generated page's refused op has the same envelope as every other refusal", async () => {
  const { pageRefusal } = await import('./host.ts');
  const { invoke, Registry, SURFACES } = await import('../registry/index.ts');
  const env = pageRefusal('eval');
  // The shape every envelope has: an unknown op through the registry, for comparison.
  const other = await invoke(new Registry(), 'nope', {}, { surface: SURFACES.agent });
  assert.deepEqual(Object.keys(env).sort(), ['err', 'ms', 'ok', 'op']);
  assert.deepEqual(
    Object.keys(env.err!).sort(),
    Object.keys({ ...other.err!, cause: '' })
      .filter((k) => k !== 'candidates')
      .sort(),
  );
  assert.equal(env.err!.retry, false);
  assert.match(env.err!.msg, /may not call "eval"/);
});

test('GET /ops lists operations, and a progress call streams notes then the envelope', async (t) => {
  const op = defineOp({
    name: 'test.note',
    group: 'running',
    summary: 'reports progress',
    tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'read' },
    host: 'session',
    run(_i, ctx) {
      ctx.progress?.({ progress: 1, message: 'work' });
      return { done: true };
    },
  });
  const { server, token } = createHost(new Registry().add(op), { cwd: tempDir(t, 'pb-host-ops-') });
  const port = await listen(t, server);
  const ops = await fetch(`http://127.0.0.1:${port}/ops`, { headers: { 'x-pb-token': token } });
  assert.equal(ops.status, 200);
  const list = (await ops.json()) as { name: string; host?: string }[];
  assert.equal(list.find((o) => o.name === 'test.note')?.host, 'session');
  const denied = await fetch(`http://127.0.0.1:${port}/ops`);
  assert.equal(denied.status, 403);
  const res = await fetch(`http://127.0.0.1:${port}/invoke`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-pb-token': token },
    body: JSON.stringify({ op: 'test.note', input: {}, opts: { surface: 'cli', streamProgress: true } }),
  });
  assert.match(res.headers.get('content-type') ?? '', /ndjson/);
  const lines = (await res.text())
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.equal(lines[0].progress.message, 'work');
  assert.equal(lines[1].envelope.ok, true);
  assert.equal(lines[1].envelope.items[0].done, true);
});

test('cancelling a forwarded call settles once, and the next call still runs', async (t) => {
  const unhandled: unknown[] = [];
  const onUnhandled = (e: unknown) => unhandled.push(e);
  process.on('unhandledRejection', onUnhandled);
  t.after(() => process.off('unhandledRejection', onUnhandled));
  const slow = defineOp({
    name: 'test.slow',
    group: 'running',
    summary: 'waits until the caller goes away',
    tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'read' },
    host: 'session',
    async run(_i, ctx) {
      ctx.progress?.({ progress: 1, message: 'work' });
      await new Promise<void>((res, rej) => {
        const timer = setTimeout(res, 5000);
        const stop = () => {
          clearTimeout(timer);
          rej(new Error('cancelled'));
        };
        if (ctx.signal?.aborted) stop();
        else ctx.signal?.addEventListener('abort', stop, { once: true });
      });
      return { finished: true };
    },
  });
  const ping = defineOp({
    name: 'test.quick',
    group: 'running',
    summary: 'returns at once',
    tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'read' },
    host: 'session',
    run: () => ({ quick: true }),
  });
  const { server, token } = createHost(new Registry().add(slow).add(ping), {
    cwd: tempDir(t, 'pb-host-cancel-'),
  });
  const port = await listen(t, server);
  const host = { port, token, pid: process.pid, cwd: tempDir(t, 'pb-host-cancel-cwd-') };
  const ac = new AbortController();
  const notes: string[] = [];
  const pending = forward(
    host,
    { op: 'test.slow', input: {}, opts: { surface: 'cli' } },
    {
      signal: ac.signal,
      onProgress: (p) => notes.push(p.message ?? ''),
    },
  );
  for (let i = 0; i < 50 && notes.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(notes[0], 'work');
  ac.abort();
  const outcome = await Promise.race([
    pending.then(
      (env) => env,
      (e: unknown) => e,
    ),
    new Promise<string>((r) => setTimeout(() => r('hung'), 3000)),
  ]);
  assert.notEqual(outcome, 'hung');
  const next = await forward(host, { op: 'test.quick', input: {}, opts: { surface: 'cli' } });
  assert.equal(next.ok, true);
  const item = next.items?.[0] as { quick?: boolean } | undefined;
  assert.equal(item?.quick, true);
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(unhandled, []);
});

test("asking a recorded port for its operations always ends: no answer, half of one, one that never ends, another program's", async (t) => {
  const ask = async (handler: RequestListener) =>
    hostOps({ port: await serve(t, handler), pid: 1, token: 't', cwd: '.' } as HostInfo, 300);
  const list = [{ name: 'ops' }];
  assert.deepEqual(await ask((_q, r) => void r.end(JSON.stringify(list))), list);
  assert.equal(await ask(() => {}), null);
  assert.equal(
    await ask((_q, r) => {
      r.writeHead(200, { 'content-length': 100 });
      r.write('[{"name"', () => r.destroy());
    }),
    null,
  );
  // It goes on sending, so no single wait is long.
  assert.equal(
    await ask((q, r) => {
      const more = setInterval(() => r.write(' '), 50);
      q.on('close', () => clearInterval(more));
    }),
    null,
  );
  assert.equal(await ask((_q, r) => void r.end('hello')), null);
  assert.equal(await ask((_q, r) => void r.writeHead(403).end('[]')), null);
  assert.equal(await hostOps({ port: await freePort(), pid: 1, token: 't', cwd: '.' } as HostInfo), null);
});
