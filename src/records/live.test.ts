// Live reporting's sending end: batches, the token, and a server that cannot be reached.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSecret } from '../template/index.ts';
import { flushLive, sendLive } from './live.ts';

const entry = (n: number) => ({
  test: 'pays',
  retry: 0,
  worker: 0,
  event: { type: 'log', msg: `line ${n}`, at: n, step: '' },
});

test('live events go to the server in batches, with the token from the environment', async (t) => {
  const posts: { url: string; token?: string; entries: { test: string; from: string }[] }[] = [];
  const post = (async (url: string, init: RequestInit) => {
    posts.push({
      url,
      token: (init.headers as Record<string, string>)['x-pb-live-token'],
      entries: JSON.parse(String(init.body)).entries,
    });
    return new Response('{"kept":3}', { status: 200 });
  }) as unknown as typeof fetch;
  process.env.PB_TEST_LIVE = 'secret-token';
  t.after(() => delete process.env.PB_TEST_LIVE);
  for (const n of [1, 2, 3]) sendLive(entry(n), { url: 'http://dash.test/', tokenEnv: 'PB_TEST_LIVE' });
  assert.equal(await flushLive(post), 3);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].url, 'http://dash.test/live');
  assert.equal(posts[0].token, 'secret-token');
  assert.deepEqual(
    posts[0].entries.map((e) => e.test),
    ['pays', 'pays', 'pays'],
  );
  assert.ok(posts[0].entries[0].from);
  // Nothing queued: nothing sent.
  assert.equal(await flushLive(post), 0);
});

test('a live server that cannot be reached is said once, and nothing fails', async (t) => {
  const said: string[] = [];
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((s: string) => (said.push(String(s)), true)) as typeof process.stderr.write;
  t.after(() => {
    process.stderr.write = write;
  });
  const down = (async () => {
    throw new Error('connect ECONNREFUSED');
  }) as unknown as typeof fetch;
  for (let k = 0; k < 2; k++) {
    sendLive(entry(k), { url: 'http://down.test' });
    assert.equal(await flushLive(down), 0);
  }
  assert.equal(said.filter((s) => s.includes('down.test')).length, 1);
  // An address a secret gives the setting is said without it.
  addSecret('tok-hunter2secret');
  sendLive(entry(3), { url: 'http://down.test/tok-hunter2secret' });
  await flushLive(down);
  assert.match(said.join(''), /reporting to http:\/\/down\.test\/\*+ failed/);
  assert.doesNotMatch(said.join(''), /hunter2/);
});
