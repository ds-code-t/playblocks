import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { findRecord, listLaunches, listRecords } from './index.ts';

/** A path the way older Windows records stored it. */
const win = (s: string) => s.replaceAll('/', String.fromCharCode(92));

/** A results folder with one launch and one record written by an older version on Windows. */
function writeWindowsRecord(results: string): string {
  const launch = '20261201-090000-0aaa';
  const id = `${launch}/checkout-abcdef12-r0`;
  mkdirSync(join(results, id), { recursive: true });
  writeFileSync(
    join(results, launch, 'launch.json'),
    JSON.stringify({
      v: 1,
      id: launch,
      startedAt: '2026-12-01T09:00:00.000Z',
      rootDir: win('C:/work/shop'),
      cwd: win('C:/work/shop'),
      argv: [],
      git: { commit: 'abc1234def', branch: 'main', dirty: false, root: 'C:/work/shop' },
      versions: { node: '22.18.0' },
      config: { projects: [{ name: 'chromium', testDir: win('tests/e2e'), use: {} }] },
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
        titlePath: ['chromium', win('tests/e2e/shop.spec.ts'), 'checkout'],
        file: win('tests/e2e/shop.spec.ts'),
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
      errors: [{ msg: 'boom', scope: 'universal', loc: win('tests/e2e/shop.spec.ts:7') }],
      entities: [],
      logs: [],
      events: [],
      attachments: [{ name: 'shot', file: win('attachments/0-shot.png'), type: 'image/png' }],
      trace: win('../../../test-results/shop-checkout/trace.zip'),
      tags: [],
    }),
  );
  return id;
}

test('records written on Windows by older versions read back with / separators', async (t) => {
  const cwd = tempDir(t, 'pb-store-');
  const results = join(cwd, 'playblocks-results');
  const id = writeWindowsRecord(results);

  const [r] = listRecords(results);
  assert.equal(r.test.file, 'tests/e2e/shop.spec.ts');
  assert.deepEqual(r.test.titlePath, ['chromium', 'tests/e2e/shop.spec.ts', 'checkout']);
  assert.equal(r.errors[0].loc, 'tests/e2e/shop.spec.ts:7');
  assert.equal(r.trace, '../../../test-results/shop-checkout/trace.zip');
  assert.equal(r.attachments[0].file, 'attachments/0-shot.png');
  assert.equal(findRecord(results, 'checkout').test.file, 'tests/e2e/shop.spec.ts');
  const [l] = listLaunches(results);
  assert.equal((l.config.projects as { testDir: string }[])[0].testDir, 'tests/e2e');
  assert.equal(l.rootDir, win('C:/work/shop'), 'absolute paths stay as stored');

  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const list = await cli('records', 'list');
  assert.equal((list.items![0] as { file: string }).file, 'tests/e2e/shop.spec.ts:3');
  const opened = await cli('records', 'open', id);
  assert.equal(
    (opened.items![0] as { trace: string }).trace,
    '../../../test-results/shop-checkout/trace.zip',
  );
  const errs = await cli('records', 'errors');
  assert.equal((errs.items![0] as { loc: string }).loc, 'tests/e2e/shop.spec.ts:7');
});

test("records pin keeps a launch from pruning; records clean uses the root profile's cleanUp setting (3 days and 2GB by default)", async (t) => {
  const cwd = tempDir(t, 'pb-pin-');
  const results = join(cwd, 'playblocks-results');
  const id = writeWindowsRecord(results).split('/')[0];
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const pinned = await cli('records', 'pin', id.slice(0, 6));
  assert.deepEqual(pinned.items?.[0], { launch: id, pinned: true });
  const { existsSync } = await import('node:fs');
  assert.ok(existsSync(join(results, id, 'pinned')));
  await cli('records', 'pin', id, '--off');
  assert.ok(!existsSync(join(results, id, 'pinned')));
  // The defaults: 3 days and 2GB; records clean runs them now.
  const { readCleanUp } = await import('../records/index.ts');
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
