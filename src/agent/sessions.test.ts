import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { Driver } from '../driver/index.ts';
import { readFrame } from '../snapshot/index.ts';
import { SessionManager } from './sessions.ts';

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

test('a session keeps its snapshots as frames, each as its changes against the one before, until it stops', async (t) => {
  const cwd = tempDir(t, 'pb-snaps-');
  const m = new SessionManager(cwd);
  let ticked = -1;
  const rows = () =>
    Array.from(
      { length: 40 },
      (_, i) =>
        `<pb-row data-pb-id="n${10 + i}" data-pb-box="0,${i * 20},400,20">Row ${i} <pb-check data-pb-id="n${100 + i}" data-pb-checked="${i === ticked}"></pb-check></pb-row>`,
    ).join('');
  const driver = {
    ...fakeDriver([]),
    snapshot: async () => ({
      v: 1,
      kind: 'desktop',
      viewport: { width: 400, height: 800 },
      html: `<pb-window data-pb-id="n1">${rows()}</pb-window>`,
    }),
  } as unknown as Driver;
  const s = m.adopt(driver);
  for (let i = 0; i < 60; i++) {
    ticked = i % 40;
    await m.snap(s);
  }
  const store = join(cwd, '.playblocks', 'snapshots', s.id);
  assert.equal(JSON.parse(readFileSync(join(store, 'snapshots.json'), 'utf8')).length, 60);
  assert.equal(s.lastId, `${s.id}-60`);
  // Every snapshot reads back from the store; most are kept as their changes.
  assert.match(readFrame(s.lastFile!).html, /Row 19 <pb-check data-pb-id="n119" data-pb-checked="true">/);
  const sizes = readdirSync(join(store, 'frames')).map((f) => statSync(join(store, 'frames', f)).size);
  assert.ok(
    sizes.filter((n) => n < 400).length > 30,
    `most frames are a few hundred bytes: ${sizes.join(' ')}`,
  );
  await m.stop(s.id);
  assert.equal(existsSync(store), false);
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
