import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope, PbError } from '../registry/index.ts';
import { listRecords, ptrOf, runOf } from './store.ts';

/** A results folder with one launch and one record. */
function writeRecord(results: string): string {
  const launch = '20261201-090000-0aaa';
  const id = `${launch}/checkout-abcdef12-r0`;
  mkdirSync(join(results, id), { recursive: true });
  writeFileSync(
    join(results, launch, 'launch.json'),
    JSON.stringify({
      v: 1,
      id: launch,
      startedAt: '2026-12-01T09:00:00.000Z',
      rootDir: 'C:/work/shop',
      cwd: 'C:/work/shop',
      argv: [],
      git: { commit: 'abc1234def', branch: 'main', dirty: false, root: 'C:/work/shop' },
      versions: { node: '22.18.0' },
      config: { projects: [{ name: 'chromium', testDir: 'tests/e2e', use: {} }] },
    }),
  );
  writeFileSync(
    join(results, id, 'record.json'),
    JSON.stringify({
      v: 1,
      id,
      launch,
      test: {
        id: 'abcdef1234',
        title: 'checkout',
        titlePath: ['chromium', 'tests/e2e/shop.spec.ts', 'checkout'],
        file: 'tests/e2e/shop.spec.ts',
        line: 3,
        project: 'chromium',
      },
      retry: 0,
      status: 'failed',
      expected: 'passed',
      ok: false,
      startedAt: '2026-12-01T09:00:01.000Z',
      ms: 10,
      steps: [],
      errors: [{ msg: 'boom', scope: 'universal', loc: 'tests/e2e/shop.spec.ts:7' }],
      entities: [],
      logs: [],
      events: [],
      attachments: [{ name: 'shot', file: 'attachments/0-shot.png', type: 'image/png' }],
      trace: '../../../test-results/shop-checkout/trace.zip',
      tags: [],
    }),
  );
  return id;
}

test('every record operation reads a run by its pointer, its id or a part of it', async (t) => {
  const cwd = tempDir(t, 'pb-ptr-');
  const id = writeRecord(join(cwd, 'playblocks-results'));
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  for (const ref of ['rabcd', id, 'checkout-abcdef12']) {
    const r = await cli('records', 'open', ref);
    assert.equal((r.items?.[0] as { id: string } | undefined)?.id, id, JSON.stringify(r));
    assert.ok((await cli('records', 'export', ref)).ok, ref);
    assert.match(String((await cli('runs', 'summary', '--run', ref)).items?.[0]), /checkout rabcd/);
  }
  // A pointer to a retry that was never made is no record.
  assert.equal((await cli('records', 'open', 'rabcd.1')).err?.code, 'E_NOT_FOUND');
});

test('a pointer is of one test, the newest run of it; one that two tests share is refused', (t) => {
  const at = (n: number) => `2026-12-01T09:00:0${n}.000Z`;
  const cwd = tempDir(t, 'pb-share-');
  // Two tests of one file: their ids start alike and end apart. A third happens to share the first's pointer.
  const runs = [
    ['L1/a-0', 'feed00-aaaa11', at(1)],
    ['L1/a-1', 'feed00-aaaa11', at(3)],
    ['L1/b-0', 'feed00-bbbb22', at(4)],
    ['L1/c-0', 'beef00-cccc33', at(2)],
    ['L1/d-0', 'feed00-cccc44', at(5)],
  ].map(([id, test, startedAt]) => ({
    id,
    launch: 'L1',
    test: { id: test, title: id },
    retry: 0,
    startedAt,
  }));
  for (const r of runs) {
    mkdirSync(join(cwd, r.id), { recursive: true });
    writeFileSync(join(cwd, r.id, 'record.json'), JSON.stringify(r));
  }
  writeFileSync(join(cwd, 'L1', 'launch.json'), JSON.stringify({ id: 'L1', startedAt: at(0) }));
  assert.equal(runOf(cwd, 'raaaa').id, 'L1/a-1');
  assert.equal(runOf(cwd, 'rbbbb').id, 'L1/b-0');
  assert.throws(
    () => runOf(cwd, 'rcccc'),
    (e: PbError) => e.code === 'E_AMBIGUOUS' && e.candidates!.join() === 'L1/d-0,L1/c-0',
  );
  // The shortest name that leads to a run: its pointer, or its id where the pointer leads elsewhere.
  const name = (id: string) => ptrOf(runOf(cwd, id));
  assert.deepEqual(['L1/a-1', 'L1/a-0', 'L1/c-0'].map(name), ['raaaa', 'L1/a-0', 'L1/c-0']);
  // Read by itself, an older launch names its runs by what leads to them once a newer one ran the test.
  const newer = { ...runs[2]!, id: 'L2/b-1', launch: 'L2', startedAt: at(9) };
  mkdirSync(join(cwd, newer.id), { recursive: true });
  writeFileSync(join(cwd, newer.id, 'record.json'), JSON.stringify(newer));
  writeFileSync(join(cwd, 'L2', 'launch.json'), JSON.stringify({ id: 'L2', startedAt: at(8) }));
  const names = (launch: string) => listRecords(cwd, launch).map(ptrOf);
  assert.deepEqual(
    [...names('L2'), ...names('L1')],
    ['rbbbb', 'L1/d-0', 'L1/b-0', 'raaaa', 'L1/c-0', 'L1/a-0'],
  );
  for (const r of listRecords(cwd)) assert.equal(runOf(cwd, ptrOf(r)).id, r.id);
});

test("records pin keeps a launch from pruning; records clean uses the root profile's cleanUp setting (3 days and 2GB by default)", async (t) => {
  const cwd = tempDir(t, 'pb-pin-');
  const results = join(cwd, 'playblocks-results');
  const id = writeRecord(results).split('/')[0];
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const pinned = await cli('records', 'pin', id.slice(0, 6));
  assert.deepEqual(pinned.items?.[0], { launch: id, pinned: true });
  const { existsSync } = await import('node:fs');
  assert.ok(existsSync(join(results, id, 'pinned')));
  await cli('records', 'pin', id, '--off');
  assert.ok(!existsSync(join(results, id, 'pinned')));
  // The defaults: 3 days and 2GB; records clean runs them now.
  const { readCleanUp } = await import('./index.ts');
  assert.deepEqual(readCleanUp(cwd).cleanUp, {
    days: 3,
    size: '2GB',
    on: ['run', 'workbench', 'dashboard', 'ledger'],
  });
  // A pinned launch survives even a zero-day limit set on the root profile.
  mkdirSync(join(cwd, 'profiles', 'default'), { recursive: true });
  writeFileSync(
    join(cwd, 'profiles', 'default', 'profile.ts'),
    "export default profile({ cleanUp: { days: 0, size: '1KB' } });\n",
  );
  assert.equal(readCleanUp(cwd).from, 'root profile');
  await cli('records', 'pin', id);
  mkdirSync(join(results, 'zz-newer'), { recursive: true });
  writeFileSync(join(results, 'zz-newer', 'launch.json'), '{}');
  const cleaned = await cli('records', 'clean');
  assert.deepEqual((cleaned.items![0] as { removed: string[] }).removed, []);
  assert.ok(existsSync(join(results, id)));
});
