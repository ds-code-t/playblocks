import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { Driver } from '../driver/index.ts';
import { MAX_SNAPS, SessionManager } from './sessions.ts';

function fakeDriver(log: string[]): Driver {
  return {
    kind: 'desktop',
    snapshot: async () => ({ v: 1, kind: 'desktop', viewport: { w: 10, h: 10 }, html: '<body></body>' }),
    act: async (_ref: string, a: { name: string; text?: string }) => {
      log.push(`${a.name}:${a.text}:start`);
      await new Promise((r) => setTimeout(r, 20));
      log.push(`${a.name}:${a.text}:end`);
    },
    reveal: async () => {},
    wait: async () => {},
    screenshot: async () => Buffer.alloc(0),
    close: async () => {},
    find: async () => 0,
  } as unknown as Driver;
}

test('input on one session runs one call at a time, and a call whose client left is dropped', async (t) => {
  const m = new SessionManager(tempDir(t, 'pb-sess-'));
  const log: string[] = [];
  const s = m.adopt(fakeDriver(log));
  const gone = new AbortController();
  gone.abort();
  const results = await Promise.allSettled([
    m.input(s, () => s.driver.act('n1', { name: 'type', text: 'a' })),
    m.input(s, () => s.driver.act('n1', { name: 'type', text: 'b' })),
    m.input(s, () => s.driver.act('n1', { name: 'type', text: 'c' }), gone.signal),
  ]);
  assert.deepEqual(log, ['type:a:start', 'type:a:end', 'type:b:start', 'type:b:end']);
  assert.equal(results[2].status, 'rejected');
});

test('a session keeps its last snapshot files only, and removes them when it stops', async (t) => {
  const cwd = tempDir(t, 'pb-snaps-');
  const m = new SessionManager(cwd);
  const s = m.adopt(fakeDriver([]));
  for (let i = 0; i < MAX_SNAPS + 10; i++) await m.snap(s);
  const dir = join(cwd, '.playblocks', 'snapshots');
  assert.equal(readdirSync(dir).length, MAX_SNAPS);
  assert.ok(existsSync(s.lastFile!));
  await m.stop(s.id);
  assert.equal(readdirSync(dir).length, 0);
});

test('a session keeps its newest 500 console lines and network entries (C12)', async () => {
  const { MAX_LOG, pushCapped } = await import('./sessions.ts');
  assert.equal(MAX_LOG, 500);
  const logs: number[] = [];
  for (let i = 0; i < 600; i++) pushCapped(logs, i);
  assert.equal(logs.length, 500);
  assert.equal(logs[0], 100, 'the oldest 100 were dropped');
  assert.equal(logs.at(-1), 599);
});

test('screenshot is tagged as writing (it saves a file) (C11)', async () => {
  const { loadRegistry } = await import('../cli/index.ts');
  const reg = await loadRegistry();
  assert.equal(reg.get('screenshot').tags.effect, 'write');
});
