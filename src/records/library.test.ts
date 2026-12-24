import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  addRuns,
  blob,
  branchFiles,
  branchFrom,
  commitOnBranch,
  filesAt,
  history,
  launchDiff,
  openLibrary,
  restore,
  snapshotLaunch,
} from './library.ts';

const sh = (cwd: string, ...a: string[]) => spawnSync('git', a, { cwd, encoding: 'utf8' });

function project(t: { after(fn: () => void): void }) {
  const dir = tempDir(t, 'pb-lib-');
  writeFileSync(join(dir, '.gitignore'), '.playblocks\nnode_modules\n');
  writeFileSync(join(dir, 'a.spec.ts'), "test('a', () => {});\n");
  sh(dir, 'init', '-q');
  sh(dir, '-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '-A');
  sh(dir, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'base');
  // Uncommitted and untracked changes.
  writeFileSync(join(dir, 'a.spec.ts'), "test('a', () => { /* changed */ });\n");
  writeFileSync(join(dir, 'b.spec.ts'), "test('b', () => {});\n");
  return dir;
}

let doltlite = true;
try {
  await import('@dolthub/doltlite' as string);
} catch {
  doltlite = false;
}

test('on DoltLite: a launch is a commit whose diff is the uncommitted changes; branches merge back', {
  skip: !doltlite && 'DoltLite is not installed',
}, async (t) => {
  const dir = project(t);
  const gitStatus = sh(dir, 'status', '--porcelain').stdout;
  const lib = await openLibrary(dir);
  t.after(() => lib.close());
  assert.equal(lib.versioned, true);
  const s = snapshotLaunch(lib, { id: 'L1', root: dir });
  assert.equal(s.files, 3);
  assert.match(s.commit!, /^[0-9a-f]{40}$/);
  const diff = launchDiff(lib, 'L1').sort((a, b) => a.path.localeCompare(b.path));
  assert.deepEqual(
    diff.map((d) => [d.path, d.change]),
    [
      ['a.spec.ts', 'modified'],
      ['b.spec.ts', 'added'],
    ],
  );
  assert.match(diff[0].before!, /test\('a', \(\) => \{\}\);/);
  assert.match(diff[0].after!, /changed/);
  // A run with a small screenshot inside and a large file beside.
  const small = join(dir, 'shot.png');
  const big = join(dir, 'trace.zip');
  writeFileSync(small, Buffer.alloc(2000, 1));
  writeFileSync(big, Buffer.alloc(300_000, 2));
  const r = addRuns(lib, 'L1', [
    {
      record: { id: 'L1/a-r0', launch: 'L1' },
      attachments: [
        { file: small, type: 'image/png' },
        { file: big, type: 'application/zip' },
      ],
    },
    { record: { id: 'L1/b-r0', launch: 'L1' } },
  ]);
  assert.deepEqual(r, { runs: 2, inline: 1, side: 1 });
  // What is committed stays, so a launch's runs come in by one commit, when it is over.
  assert.deepEqual(
    history(lib)
      .slice(0, 4)
      .map((c) => c.message.replace(/[0-9a-f]{10,}/, 'commit')),
    ['runs of L1', 'launch L1 recorded', 'launch L1 @ commit', 'git commit'],
  );
  const h = (lib.db.prepare('SELECT hash FROM blobs').get() as { hash: string }).hash;
  assert.equal(blob(lib, h)?.length, 2000);
  // Rerun: restore the files as the launch ran them.
  const out = join(dir, 'rerun');
  assert.equal(restore(lib, { launch: 'L1' }, out), 3);
  assert.match(readFileSync(join(out, 'a.spec.ts'), 'utf8'), /changed/);
  // Branch from the run, edit, and read the branch.
  branchFrom(lib, 'L1', 'edit-a');
  commitOnBranch(
    lib,
    'edit-a',
    [{ path: 'a.spec.ts', body: "test('a', () => { /* edited */ });\n" }],
    'edit a',
  );
  assert.match(
    branchFiles(lib, 'edit-a')
      .find((f) => f.path === 'a.spec.ts')!
      .body.toString(),
    /edited/,
  );
  // main is unchanged by the branch.
  assert.match(
    filesAt(lib, 'L1')
      .find((f) => f.path === 'a.spec.ts')!
      .body.toString(),
    /changed/,
  );
  assert.ok(history(lib).some((c) => c.message.startsWith('launch L1')));
  // The user's Git state is untouched.
  assert.equal(
    sh(dir, 'status', '--porcelain').stdout.replace(/\?\? (rerun|shot\.png|trace\.zip)\/?\n/g, ''),
    gitStatus,
  );
  assert.ok(!existsSync(join(dir, '.git', 'refs', 'playblocks')));
});

test('plain SQLite fallback: one snapshot per launch, no branches', async (t) => {
  const dir = project(t);
  const lib = await openLibrary(dir, 'plain');
  t.after(() => lib.close());
  assert.equal(lib.versioned, false);
  snapshotLaunch(lib, { id: 'L1', root: dir });
  writeFileSync(join(dir, 'b.spec.ts'), "test('b2', () => {});\n");
  snapshotLaunch(lib, { id: 'L2', root: dir });
  assert.match(
    filesAt(lib, 'L1')
      .find((f) => f.path === 'b.spec.ts')!
      .body.toString(),
    /'b'/,
  );
  assert.match(
    filesAt(lib, 'L2')
      .find((f) => f.path === 'b.spec.ts')!
      .body.toString(),
    /'b2'/,
  );
  assert.throws(() => branchFrom(lib, 'L1', 'x'), /branches need DoltLite/);
  mkdirSync(join(dir, 'out'));
  assert.equal(restore(lib, { launch: 'L2' }, join(dir, 'out')), 3);
});

test('recording the same files twice in a row is not an error (nothing to commit)', async (t) => {
  const { openLibrary, snapshotLaunch } = await import('./library.ts');
  const { tempDir } = await import('../../scripts/testkit.ts');
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const dir = tempDir(t, 'pb-lib-');
  writeFileSync(join(dir, 'a.txt'), 'same');
  const lib = await openLibrary(dir);
  try {
    const a = snapshotLaunch(lib, { id: 'L1', root: dir, files: ['a.txt'] });
    const b = snapshotLaunch(lib, { id: 'L2', root: dir, files: ['a.txt'] });
    if (lib.versioned) assert.ok(a.commit && b.commit);
  } finally {
    lib.close();
  }
});

test('the runs of a launch come in all together or not at all', async (t) => {
  const dir = project(t);
  for (const prefer of ['doltlite', 'plain'] as const) {
    const at = join(dir, prefer);
    mkdirSync(at);
    const lib = await openLibrary(at, prefer);
    t.after(() => lib.close());
    const runs = () =>
      (lib.db.prepare('SELECT id FROM runs ORDER BY id').all() as { id: string }[]).map((r) => r.id);
    const before = history(lib).length;
    function* broken() {
      yield { record: { id: 'L1/a-r0', launch: 'L1' } };
      throw new Error('no record');
    }
    assert.throws(() => addRuns(lib, 'L1', broken()), /no record/);
    assert.deepEqual(runs(), []);
    assert.deepEqual(addRuns(lib, 'L1', []), { runs: 0, inline: 0, side: 0 });
    assert.equal(history(lib).length, before);
    addRuns(lib, 'L1', [
      { record: { id: 'L1/a-r0', launch: 'L1' } },
      { record: { id: 'L1/a-r1', launch: 'L1' } },
    ]);
    assert.deepEqual(runs(), ['L1/a-r0', 'L1/a-r1']);
    assert.equal(history(lib).length, before + (lib.versioned ? 1 : 0));
  }
});

test('what runs write into the project is no part of it, whatever Git ignores', async (t) => {
  const dir = project(t);
  const put = (path: string) => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), 'what a run writes, a secret as it is among it');
  };
  for (const path of [
    'playblocks-results/L0/x.json',
    'kept/L0/x.json',
    'out/web/t/events.ndjson',
    'outside.md',
  ])
    put(path);
  const lib = await openLibrary(dir);
  t.after(() => lib.close());
  // A folder that holds the project, or is beside it, is none of its own.
  const written = [join(dir, 'kept'), 'out/web', dir, join(dir, '..'), join(dir, '..', 'out')];
  snapshotLaunch(lib, { id: 'L1', root: dir, written });
  assert.deepEqual(
    filesAt(lib, 'L1')
      .map((f) => f.path)
      .sort(),
    ['.gitignore', 'a.spec.ts', 'b.spec.ts', 'outside.md'],
  );
});

test('a library that another launch is writing is waited for, and is no DoltLite one for that', async (t) => {
  const dir = tempDir(t, 'pb-lib-');
  const lib = await openLibrary(dir, 'plain');
  t.after(() => lib.close());
  lib.db.exec('BEGIN EXCLUSIVE');
  const other = spawn(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { addRuns, openLibrary } from ${JSON.stringify(new URL('./library.ts', import.meta.url).href)};
console.log('begun');
const lib = await openLibrary(process.argv[1], 'plain');
console.log(addRuns(lib, 'L2', [{ record: { id: 'L2/a-r0', launch: 'L2' } }]).runs);
lib.close();`,
      dir,
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  );
  let said = '';
  other.stdout.on('data', (d) => {
    said += d;
  });
  await once(other.stdout, 'data');
  setTimeout(() => lib.db.exec('COMMIT'), 400);
  await once(other, 'close');
  assert.equal(said, 'begun\n1\n');
});
