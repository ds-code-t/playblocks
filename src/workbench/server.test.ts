import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { hostFile, readHost, type Session, stopHost } from '../agent/index.ts';
import type { Driver } from '../driver/index.ts';
import { defineOp, Registry } from '../registry/index.ts';
import { startWorkbench, type Workbench } from './server.ts';

// An op that never answers, like an agent's `chat wait` with nobody replying.
const hang = defineOp({
  name: 'test.hang',
  group: 'running',
  summary: 'never returns',
  tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'read' },
  params: {},
  run: () => new Promise<never>(() => {}),
});

/** A Workbench that is the session host of a temp folder, holding one fake session whose browser close is recorded. */
async function workbench(
  t: TestContext,
): Promise<{ wb: Workbench; cwd: string; port: number; closed: () => number }> {
  const cwd = tempDir(t, 'pb-wb-');
  const wb = await startWorkbench({ cwd, registry: new Registry().add(hang), host: true });
  t.after(() => wb.stop());
  let closes = 0;
  const browser = {
    close: async () => {
      closes++;
    },
  };
  wb.sessions.adopt({ kind: 'browser' } as unknown as Driver, { browser } as unknown as Partial<Session>);
  const port = (wb.server.address() as { port: number }).port;
  return { wb, cwd, port, closed: () => closes };
}

function post(port: number, token?: string): Promise<Response> {
  return fetch(`http://127.0.0.1:${port}/stop`, {
    method: 'POST',
    headers: token === undefined ? {} : { 'x-pb-token': token },
  });
}

test('POST /stop without the token, or with a wrong one, is 403 and the Workbench stays up', async (t) => {
  const { wb, cwd, port, closed } = await workbench(t);
  for (const token of [undefined, 'nope', `${wb.token}x`]) {
    const r = await post(port, token);
    assert.equal(r.status, 403, String(token));
    await r.body?.cancel();
  }
  // A GET is not a stop either.
  const get = await fetch(`http://127.0.0.1:${port}/stop`, { headers: { 'x-pb-token': wb.token } });
  assert.notEqual(get.status, 200);
  await get.body?.cancel();
  assert.equal(closed(), 0);
  assert.equal(wb.sessions.sessions.size, 1);
  assert.equal(readHost(cwd)?.token, wb.token);
  const health = await fetch(`http://127.0.0.1:${port}/health`, { headers: { 'x-pb-token': wb.token } });
  assert.deepEqual(await health.json(), { host: 'playblocks', pid: process.pid });
});

test('POST /stop with the token stops sessions, ends clients, closes the server, and removes host.json', async (t) => {
  const { wb, cwd, port, closed } = await workbench(t);
  let settled = false;
  void wb.stopped.then(() => {
    settled = true;
  });
  // A collaboration (SSE) client and a long request that would otherwise keep the server open.
  const events = await fetch(`http://127.0.0.1:${port}/events?t=${wb.token}`);
  assert.equal(events.status, 200);
  const drained = events.text();
  const waiting = fetch(`http://127.0.0.1:${port}/invoke`, {
    method: 'POST',
    headers: { 'x-pb-token': wb.token, 'content-type': 'application/json' },
    body: JSON.stringify({ op: 'test.hang', input: {}, opts: {} }),
  }).then(
    () => 'answered',
    () => 'closed',
  );
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(settled, false);

  const r = await post(port, wb.token);
  assert.equal(r.status, 200);
  assert.equal(await r.text(), 'stopping');
  await wb.stopped;
  assert.equal(closed(), 1, 'the session browser was closed');
  assert.equal(wb.sessions.sessions.size, 0);
  assert.ok(!existsSync(hostFile(cwd)), 'host.json removed');
  assert.match(await drained, /"type":"state"/, 'the event stream ended');
  assert.equal(await waiting, 'closed', 'the hanging request was cut off');
  assert.equal(wb.server.listening, false);
  await assert.rejects(fetch(`http://127.0.0.1:${port}/health`));
  // stop() after /stop is the same, finished shutdown.
  await wb.stop();
  assert.equal(closed(), 1);
});

test('host stop against a Workbench that is the session host is graceful and never signals', async (t) => {
  const { wb, cwd, closed } = await workbench(t);
  const h = readHost(cwd);
  assert.ok(h);
  // The Workbench runs in this test process, so its "exit" is the end of stop(): until then the pid is alive.
  let exited = false;
  void wb.stopped.then(() => {
    exited = true;
  });
  const calls: (NodeJS.Signals | 0 | undefined)[] = [];
  const kill = (_pid: number, sig?: NodeJS.Signals | 0) => {
    calls.push(sig);
    if (sig !== 0) throw new Error(`unexpected signal ${sig}`);
    if (exited) throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' });
    return true;
  };
  const r = await stopHost(h, { cwd, kill, waitMs: 5000 });
  assert.deepEqual(r, { stopped: process.pid, graceful: true });
  assert.ok(
    calls.every((s) => s === 0),
    'only signal 0 (is it still there?) was used',
  );
  assert.equal(closed(), 1, 'the session browser was closed');
  assert.ok(!existsSync(hostFile(cwd)));
});

test('a chat attachment over 5 MB is refused', async (t) => {
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tempDir } = await import('../../scripts/testkit.ts');
  const { SessionManager } = await import('../agent/index.ts');
  const { Hub } = await import('../agent/index.ts');
  const { ATTACHMENT_LIMIT, Collab } = await import('./collab.ts');
  const cwd = tempDir(t, 'pb-attach-');
  const c = new Collab(new SessionManager(cwd), cwd, new Hub());
  const big = join(cwd, 'big.bin');
  writeFileSync(big, Buffer.alloc(ATTACHMENT_LIMIT + 1));
  await assert.rejects(
    c.say('person', 'here', big),
    (e: Error & { code?: string }) => e.code === 'E_INPUT' && /at most 5 MB/.test(e.message),
  );
  assert.equal(c.messages.length, 0, 'nothing was sent');
  const ok = join(cwd, 'small.txt');
  writeFileSync(ok, 'hi');
  const m = await c.say('person', 'small', ok);
  assert.equal(m.file?.name, 'small.txt');
});

test('popping the chat out opens the chat window; docking brings every panel back', async (t) => {
  const { tempDir } = await import('../../scripts/testkit.ts');
  const { SessionManager, Hub } = await import('../agent/index.ts');
  const { Collab } = await import('./collab.ts');
  const cwd = tempDir(t, 'pb-pop-');
  const c = new Collab(new SessionManager(cwd), cwd, new Hub());
  const events: string[] = [];
  c.on('event', (e: { type: string }) => events.push(e.type));
  let opened = 0;
  c.onPopout = async () => {
    opened++;
  };
  // biome-ignore lint/suspicious/noExplicitAny: a session stand-in with no page
  await c.fromPage({} as any, { type: 'popout' });
  assert.equal(opened, 1);
  await c.dock();
  assert.deepEqual(events, ['popped', 'docked']);
});
