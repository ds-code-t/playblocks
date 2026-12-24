import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { beginRunFolder, endRunFolder, folderOfProcess, ownRunFolder, runFolder } from './index.ts';

const NAMES = ['PLAYBLOCKS_RUN_FOLDER', 'PLAYBLOCKS_RESULTS_DIR', 'TEST_WORKER_INDEX'];

/** A results folder, with none of what tells a process its run. */
function results(t: TestContext): string {
  const was = NAMES.map((n) => [n, process.env[n]] as const);
  t.after(() => {
    ownRunFolder(undefined);
    for (const [n, v] of was) v === undefined ? delete process.env[n] : (process.env[n] = v);
  });
  for (const n of NAMES) delete process.env[n];
  return (process.env.PLAYBLOCKS_RESULTS_DIR = tempDir(t, 'pb-runfolder-'));
}
const fill = (folder: string) => {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'store.json'), '{}');
  return folder;
};

test('a run has its folder from its start to its end, and its workers know which', (t) => {
  const dir = results(t);
  const before = fill(runFolder());
  beginRunFolder(dir);
  assert.equal(existsSync(before), false, 'nothing is shared in it yet');
  fill(runFolder());
  assert.equal(process.env.PLAYBLOCKS_RUN_FOLDER, runFolder());
  // Whoever has the run's environment is in it, wherever it stands and whatever its number.
  process.env.PLAYBLOCKS_RESULTS_DIR = join(dir, 'elsewhere');
  process.env.TEST_WORKER_INDEX = '3';
  assert.equal(dirname(dirname(runFolder())), dir);
  // The live sessions of a process have their own.
  const own = fill(join(dir, 'sessions'));
  ownRunFolder(own);
  assert.equal(runFolder(), own);
  ownRunFolder(undefined);
  assert.equal(existsSync(own), false);
  endRunFolder();
  assert.deepEqual(readdirSync(join(dir, '.run-store')), []);
});

test('with no run of its own, a worker is of the process that started it', (t) => {
  results(t);
  const main = runFolder();
  assert.match(main, new RegExp(`${process.pid}(-\\d+)?$`));
  process.env.PLAYBLOCKS_RESULTS_DIR = tempDir(t, 'pb-runfolder-');
  process.env.TEST_WORKER_INDEX = '0';
  assert.match(runFolder(), new RegExp(`${process.ppid}(-\\d+)?$`));
});

test('what a process that is gone left goes, and what another one holds stays', async (t) => {
  const all = join(results(t), 'all');
  const other: ChildProcess = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)']);
  t.after(() => other.kill());
  const held = fill(folderOfProcess(all, other.pid));
  // One that is gone, another start of this one's number, as in a new container, and no process at all.
  const left = ['4194305', `${process.pid}-1`, 'store'].map((n) => fill(join(all, n)));
  const mine = fill(folderOfProcess(all));
  // Where the computer tells it, a process is told by when it started too.
  if (existsSync('/proc/self/stat')) assert.match(basename(mine), new RegExp(`^${process.pid}-\\d+$`));
  assert.deepEqual(
    left.filter((f) => existsSync(f)),
    [],
  );
  assert.ok(existsSync(held));
  const over = new Promise((ok) => other.on('close', ok));
  other.kill();
  await over;
  assert.equal(folderOfProcess(all), mine);
  assert.deepEqual([existsSync(held), existsSync(mine)], [false, true]);
});
