// Live reporting's receiving end: an always-on dashboard server keeps events and hands them to the Live page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { keepLive, readLive } from './live.ts';
import { serveDashboard } from './site.ts';

test('kept live events are numbered and read from a number on', (t) => {
  const dir = tempDir(t, 'pb-live-');
  assert.equal(keepLive(dir, [{ test: 'a' }, { test: 'b' }, 'not an entry'], 1000), 2);
  keepLive(dir, [{ test: 'c' }], 2000);
  const all = readLive(dir);
  assert.equal(all.next, 3);
  assert.deepEqual(
    all.entries.map((e) => (e as { test: string }).test),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(readLive(dir, 2).entries, [{ n: 3, received: 2000, test: 'c' }]);
  assert.deepEqual(readLive(dir, 3), { next: 3, entries: [] });
});

test('dashboard.serve --live takes events with its token and shows them; beyond this computer a token is required', async (t) => {
  const results = tempDir(t, 'pb-live-results-');
  const out = tempDir(t, 'pb-live-site-');
  const d = await serveDashboard({ resultsDir: results, outDir: out, live: true, token: 'tok' });
  t.after(() => d.stop());
  const send = (token?: string) =>
    fetch(`${d.url}live`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { 'x-pb-live-token': token } : {}) },
      body: JSON.stringify({ entries: [{ test: 'pays', event: { type: 'log', msg: 'hi' } }] }),
    });
  assert.equal((await send()).status, 403);
  assert.equal((await send('tok')).status, 200);
  const got = (await (await fetch(`${d.url}live.json?since=0`)).json()) as {
    next: number;
    entries: unknown[];
  };
  assert.equal(got.next, 1);
  assert.equal((got.entries[0] as { test: string }).test, 'pays');
  assert.equal((await fetch(`${d.url}live.html`)).status, 200);
  await assert.rejects(
    serveDashboard({ resultsDir: results, outDir: out, live: true, host: '0.0.0.0' }),
    /needs a token/,
  );
});
