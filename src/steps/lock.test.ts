// Locks: one pool per key; slots, weight, a gap between entries, and a longer gap
// under heavy use. Holders that stop beating their heart free their slots.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { acquire, lock, lockDir, poolDir } from './lock.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('one key, one pool: exclusive by default, more slots, weight, independent keys', async (t) => {
  process.env.PLAYBLOCKS_LOCK_DIR = tempDir(t, 'pb-locks-');
  t.after(() => delete process.env.PLAYBLOCKS_LOCK_DIR);
  const order: string[] = [];
  const hold = (name: string, key: string, ms: number, o = {}) =>
    lock({ key, ...o }, async () => {
      order.push(`${name}+`);
      await sleep(ms);
      order.push(`${name}-`);
    });
  await Promise.all([hold('a', 'desk', 120), sleep(10).then(() => hold('b', 'desk', 10))]);
  assert.deepEqual(order, ['a+', 'a-', 'b+', 'b-'], 'exclusive: b waits for a');
  order.length = 0;
  await Promise.all([
    hold('a', 'portal', 100, { slots: 2 }),
    hold('b', 'portal', 100, { slots: 2 }),
    sleep(20).then(() => hold('c', 'portal', 10, { slots: 2 })),
  ]);
  assert.deepEqual(order.slice(0, 2).sort(), ['a+', 'b+'], 'two slots: two at once');
  assert.ok(order.indexOf('c+') > order.indexOf('a-') || order.indexOf('c+') > order.indexOf('b-'));
  // A heavy holder takes two of three slots.
  const heavy = await acquire({ key: 'vdi', slots: 3, weight: 2 });
  const light = await acquire({ key: 'vdi', slots: 3 });
  let third = false;
  const p = acquire({ key: 'vdi', slots: 3 }).then((h) => {
    third = true;
    return h;
  });
  await sleep(150);
  assert.equal(third, false, 'full: 2 + 1 of 3');
  heavy.release();
  (await p).release();
  light.release();
  // Another key is another pool.
  const other = await acquire({ key: 'elsewhere' });
  other.release();
  await assert.rejects(acquire({ key: 'x', slots: 1, weight: 2 }), /cannot take a weight of 2/);
});

test('a gap between entries, longer under heavy use; a stale holder frees its slot', async (t) => {
  process.env.PLAYBLOCKS_LOCK_DIR = tempDir(t, 'pb-locks-');
  t.after(() => delete process.env.PLAYBLOCKS_LOCK_DIR);
  const t0 = Date.now();
  (await acquire({ key: 'gap', slots: 5, gap: 150 })).release();
  (await acquire({ key: 'gap', slots: 5, gap: 150 })).release();
  assert.ok(Date.now() - t0 >= 140, `entries ${Date.now() - t0} ms apart`);
  const a = await acquire({ key: 'busy', slots: 5, slowDown: { inUse: 1, gap: 200 } });
  const b = await acquire({ key: 'busy', slots: 5, slowDown: { inUse: 1, gap: 200 } });
  const t1 = Date.now();
  const c = await acquire({ key: 'busy', slots: 5, slowDown: { inUse: 1, gap: 200 } });
  assert.ok(Date.now() - t1 >= 150, 'more than one in use: the longer gap');
  for (const h of [a, b, c]) h.release();
  // A crashed worker's holder (no heartbeat for 30 s) no longer counts.
  const pool = poolDir('ghostly');
  mkdirSync(pool, { recursive: true });
  const ghost = join(pool, 'ghost.hold');
  writeFileSync(ghost, JSON.stringify({ weight: 1, key: 'ghostly', host: 'x', pid: 1, at: 0 }));
  utimesSync(ghost, new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
  (await acquire({ key: 'ghostly', slots: 1, maxWait: 2000 })).release();
  assert.ok(pool.startsWith(lockDir()));
});

test('R12: the gap between entries, told to the block; an unreadable last entry waits; the last one out removes the pool', async (t) => {
  process.env.PLAYBLOCKS_LOCK_DIR = tempDir(t, 'pb-locks-');
  t.after(() => delete process.env.PLAYBLOCKS_LOCK_DIR);
  const at: number[] = [];
  await Promise.all(
    [1, 2, 3].map(() => lock({ key: 'gap', slots: 3, gap: 100 }, ({ enteredAt }) => void at.push(enteredAt))),
  );
  at.sort((a, b) => a - b);
  assert.ok(at[1]! - at[0]! >= 100 && at[2]! - at[1]! >= 100, JSON.stringify(at));
  assert.ok(at[2]! - at[0]! < 400, `woken at the gap's end, not much later: ${at[2]! - at[0]!}`);
  // A last-entry file that cannot be read is not "no gap": the entry waits, then says which file.
  const dir = poolDir('unreadable');
  mkdirSync(join(dir, 'last'), { recursive: true });
  await assert.rejects(acquire({ key: 'unreadable', gap: 50, maxWait: 300 }), (e: Error) =>
    e.message.includes(join(dir, 'last')),
  );
  // Content that is not a time is no entry: replaced on the next entry, never a block.
  for (const bad of ['', 'abc', '0']) {
    const k = `bad-${bad || 'empty'}`;
    mkdirSync(poolDir(k), { recursive: true });
    writeFileSync(join(poolDir(k), 'last'), bad);
    const h = await acquire({ key: k, gap: 100, maxWait: 2000 });
    h.release();
  }
  // Without a gap, the pool goes when its last holder leaves.
  await lock({ key: 'tidy' }, () => {});
  assert.equal(existsSync(poolDir('tidy')), false);
});

test('a key written as a template is worked out first: the same value, the same pool', async (t) => {
  process.env.PLAYBLOCKS_LOCK_DIR = tempDir(t, 'pb-locks-');
  t.after(() => delete process.env.PLAYBLOCKS_LOCK_DIR);
  const order: string[] = [];
  const hold = (name: string, key: string, ms: number) =>
    lock({ key }, async () => {
      order.push(`${name}+`);
      // Inside, the pool of the worked-out key is there.
      assert.ok(existsSync(poolDir('qa-host')));
      await sleep(ms);
      order.push(`${name}-`);
    });
  await Promise.all([hold('a', '{{"qa-" & "host"}}', 80), sleep(10).then(() => hold('b', 'qa-host', 5))]);
  assert.deepEqual(order, ['a+', 'a-', 'b+', 'b-']);
});
