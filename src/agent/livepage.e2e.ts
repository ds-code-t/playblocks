// Agent operations on Chrome: a mocked route, a step's own route, a pure eval, a logpoint, and a heap
// summary.
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { clearRoutes, installRoute } from './livepage.ts';
import { SessionManager } from './sessions.ts';

const APP = `function boom() {
  const secret = 42;
  console.info('ran');
  return secret;
}
function fail() {
  const secret = 42;
  throw new Error('boom');
}
`;

const PAGE = `<!doctype html><html><head><title>P70</title></head><body>
<button id="go" onclick="this.textContent='Clicked'">Go</button>
<button id="ok" onclick="this.textContent='Ok'">Ok</button>
<button id="bad" onclick="fail()">Bad</button>
<script src="/app.js"></script>
</body></html>`;

function serve(req: IncomingMessage, res: ServerResponse): void {
  const path = req.url?.split('?')[0];
  if (path === '/app.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' }).end(APP);
    return;
  }
  if (path === '/api') {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    return;
  }
  if (path === '/slow') {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('slow');
    return;
  }
  if (path === '/owned') {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('real');
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
}

test('net.mock, a step route, eval --pure, a logpoint and a heap summary', {
  timeout: 180_000,
}, async (t) => {
  const server = createServer(serve);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const url = `http://127.0.0.1:${port}/`;
  const cwd = tempDir(t, 'pb-livepage-e2e-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
    server.close();
  });
  assert.ok((await cli('session', 'start', url)).ok);
  const mocked = await cli('net', 'mock', '**/api', '--status', '500', '--body', 'nope');
  assert.ok(mocked.ok, JSON.stringify(mocked.err));
  const api = await cli('eval', "fetch('/api').then(r => r.status)");
  assert.equal((api.items?.[0] as { value?: number })?.value, 500, JSON.stringify(api));
  const throttled = await cli('net', 'throttle', '**/slow', '--ms', '800');
  assert.ok(throttled.ok, JSON.stringify(throttled.err));
  const timed = await cli(
    'eval',
    '(() => { const t = performance.now(); return fetch("/slow").then(() => Math.round(performance.now() - t)); })()',
  );
  const waited = (timed.items?.[0] as { value?: number })?.value ?? 0;
  assert.ok(timed.ok && waited >= 500, JSON.stringify(timed));
  const step = await cli('step', 'click the "Go" Button', '--timeout', '8000');
  assert.ok(step.ok, JSON.stringify(step.err));
  const receipt = (step.items ?? []).find((x) => typeof x === 'string' && String(x).startsWith('receipt '));
  assert.match(String(receipt), /routes=mock:\*\*\/api,throttle:\*\*\/slow/);
  const cleared = await cli('net', 'clear');
  assert.ok(cleared.ok, JSON.stringify(cleared.err));
  const restored = await cli('eval', "fetch('/api').then(r => r.status)");
  assert.equal((restored.items?.[0] as { value?: number })?.value, 200, JSON.stringify(restored));
  const title = await cli('eval', 'document.title', '--pure');
  assert.equal((title.items?.[0] as { value?: string })?.value, 'P70', JSON.stringify(title));
  const refused = await cli('eval', 'document.title = "x"', '--pure');
  assert.equal(refused.ok, false);
  assert.equal(refused.err?.code, 'E_STATE');
  const kept = await cli('eval', 'document.title', '--pure');
  assert.equal((kept.items?.[0] as { value?: string })?.value, 'P70', JSON.stringify(kept));
  const script = `${url}app.js`;
  const set = await cli('logpoint', 'set', script, '4', 'secret');
  assert.ok(set.ok, JSON.stringify(set.err));
  assert.ok((await cli('open', url)).ok);
  const ran = await cli('eval', 'boom()');
  assert.equal((ran.items?.[0] as { value?: number })?.value, 42, JSON.stringify(ran));
  const logs = await cli('logs');
  assert.ok(
    (logs.items ?? []).some((row) => String((row as { text?: string }).text ?? '').includes('42')),
    JSON.stringify(logs.items),
  );
  const dropped = await cli('logpoint', 'drop', 'lp1');
  assert.ok(dropped.ok, JSON.stringify(dropped.err));
  const counters = await cli('mem', 'counters');
  assert.ok(counters.ok, JSON.stringify(counters.err));
  const nodes = (counters.items?.[0] as { Nodes?: number })?.Nodes;
  assert.equal(typeof nodes, 'number');
  assert.ok((nodes ?? 0) > 0, JSON.stringify(counters.items?.[0]));
  const shot = await cli('mem', 'snapshot');
  assert.ok(shot.ok, JSON.stringify(shot.err));
  const heap = shot.items?.[0] as { classes?: { name: string }[]; file?: string; note?: string };
  assert.ok(heap.file, JSON.stringify(heap));
  assert.ok(!heap.note, JSON.stringify(heap));
  assert.ok((heap.classes?.length ?? 0) > 0, JSON.stringify(heap));
  const same = await cli('mem', 'diff', JSON.stringify(heap.classes), JSON.stringify(heap.classes));
  assert.ok(same.ok, JSON.stringify(same.err));
  assert.equal(same.items?.length ?? 0, 0);
});

test('a Playwright page.route beside net.mock still answers, and net.clear leaves it', async (t) => {
  const server = createServer(serve);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const m = new SessionManager(tempDir(t, 'pb-livepage-route-'));
  t.after(async () => {
    await m.stopAll().catch(() => {});
    server.close();
  });
  const s = await m.startBrowser({ url });
  assert.ok(s.page);
  await installRoute(s.page, { kind: 'mock', url: '**/api', status: 500, body: 'no' });
  await s.page.route('**/owned', (r) => r.fulfill({ status: 201, body: 'step', contentType: 'text/plain' }));
  assert.equal(await s.page.evaluate(() => fetch('/api').then((r) => r.status)), 500);
  assert.equal(await s.page.evaluate(() => fetch('/owned').then((r) => r.status)), 201);
  assert.equal(await clearRoutes(s.page), 1);
  assert.equal(await s.page.evaluate(() => fetch('/api').then((r) => r.status)), 200);
  assert.equal(await s.page.evaluate(() => fetch('/owned').then((r) => r.status)), 201);
});

test('a dense session (its timeline) records locals at a throw and the next click still runs', {
  timeout: 180_000,
}, async (t) => {
  const server = createServer(serve);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const cwd = tempDir(t, 'pb-livepage-dense-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
    server.close();
  });
  assert.ok((await cli('session', 'start', url, '--profile', '{"timeline":"dense"}')).ok);
  const thrown = await cli('step', 'click the "Bad" Button', '--timeout', '8000');
  assert.ok(thrown.ok, JSON.stringify(thrown.err));
  await cli('eval', 'new Promise(r => setTimeout(r, 400))');
  const logs = await cli('logs');
  const text = (logs.items ?? []).map((row) => String((row as { text?: string }).text ?? '')).join('\n');
  assert.match(text, /boom/);
  assert.match(text, /secret=42/, text);
  const next = await cli('step', 'click the "Ok" Button', '--timeout', '8000');
  assert.ok(next.ok, JSON.stringify(next.err));
  const value = await cli('eval', "document.querySelector('#ok').textContent");
  assert.equal((value.items?.[0] as { value?: string })?.value, 'Ok', JSON.stringify(value));
});

test('dense items: net.resend, audit.forms and emulate --sensor on a live page', {
  timeout: 120_000,
}, async (t) => {
  const server = createServer((req, res) => {
    if (req.url === '/api') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
      return;
    }
    res
      .writeHead(200, { 'content-type': 'text/html' })
      .end(
        `<!doctype html><title>F</title><form><input id="a"><input id="a"></form><script>fetch('/api')</script>`,
      );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const cwd = tempDir(t, 'pb-livepage-items-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
    server.close();
  });
  assert.ok((await cli('session', 'start', url, '--profile', '{"timeline":"dense"}')).ok);
  const net = await cli('watch', '--kinds', 'net', '--wait', '3000');
  const rows = (net.items?.[0] as { rows?: Record<string, unknown>[] } | undefined)?.rows ?? [];
  const api = rows.find((r) => String(r.url).endsWith('/api') && r.id !== undefined);
  assert.ok(api, JSON.stringify(rows.slice(0, 4)));
  const again = await cli('net.resend', String(api.id));
  assert.ok(again.ok, JSON.stringify(again.err));
  assert.equal((again.items?.[0] as { status?: number } | undefined)?.status, 200);
  const forms = await cli('audit.forms');
  assert.ok(forms.ok, JSON.stringify(forms.err));
  assert.match(JSON.stringify(forms.items), /Form|no form issues/);
  const sensed = await cli('emulate', '--sensor', 'accelerometer:0,9.8,0');
  assert.ok(sensed.ok, JSON.stringify(sensed.err));
  assert.equal((await cli('emulate', '--sensor', 'compass:1')).err?.code, 'E_INPUT');
  assert.ok((await cli('emulate', '--reset')).ok);
});

test("a session's timeline: its own (session.profile) and one call's (--profile on step, act, batch)", {
  timeout: 180_000,
}, async (t) => {
  const page = `<!doctype html><title>T</title>
<button onclick="setTimeout(function () { fetch('/api?from=save'); }, 100)">Save</button>`;
  const server = createServer((req, res) =>
    req.url === '/'
      ? res.writeHead(200, { 'content-type': 'text/html' }).end(page)
      : res.writeHead(200, { 'content-type': 'text/plain' }).end('ok'),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const cwd = tempDir(t, 'pb-livepage-timeline-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
    server.close();
  });
  assert.ok((await cli('session', 'start', url)).ok);
  // The first item of a reply, read as an object.
  const first = (e: Envelope): Record<string, unknown> => (e.items ?? [])[0] as Record<string, unknown>;
  const shown = first(await cli('session.profile'));
  assert.deepEqual(shown, { session: shown.session, profile: {}, timeline: 'onFailure' });
  // The last request's finished row: who started it, at dense only.
  const lastSave = async (): Promise<Record<string, unknown>> => {
    await cli('eval', 'new Promise(r => setTimeout(r, 400))');
    const rows = (first(await cli('watch', '--kinds', 'net')).rows ?? []) as Record<string, unknown>[];
    return rows.filter((r) => r.sub === 'finished').at(-1) ?? {};
  };
  assert.ok((await cli('step', 'click the "Save" Button')).ok);
  assert.equal((await lastSave()).cause, undefined);
  // One call's own profile: dense for that step alone.
  assert.ok((await cli('step', 'click the "Save" Button', '--profile', '{"timeline":"dense"}')).ok);
  const dense = await lastSave();
  assert.equal(dense.cause, 'step', JSON.stringify(dense));
  assert.ok(
    ((dense.stack ?? []) as string[]).some((l) => /^setTimeout /.test(l)),
    JSON.stringify(dense),
  );
  assert.equal(first(await cli('session.profile')).timeline, 'onFailure');
  // A batch gives its profile to each entry that takes one.
  const b = await cli(
    'batch',
    JSON.stringify([['step', 'click the "Save" Button']]),
    '--profile',
    '{"timeline":"dense"}',
  );
  assert.ok(b.ok, JSON.stringify(b.err));
  assert.equal((await lastSave()).cause, 'step');
  // The session's own: dense from now on, until it is cleared.
  assert.equal(first(await cli('session.profile', '--profile', '{"timeline":"dense"}')).timeline, 'dense');
  assert.ok((await cli('act', 'click', 'the "Save" Button')).ok);
  assert.equal((await lastSave()).cause, 'step');
  assert.equal(first(await cli('session.profile', '--profile', '{}')).timeline, 'onFailure');
});
