import assert from 'node:assert/strict';
import * as childProcess from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { parseTarget, publishRecords } from './publish.ts';

/** A results folder with launches (run records), started the given number of days ago. */
function results(dir: string, launches: Record<string, number>): string {
  for (const [id, daysAgo] of Object.entries(launches)) {
    mkdirSync(join(dir, id), { recursive: true });
    const startedAt = new Date(Date.now() - daysAgo * 86_400_000).toISOString();
    writeFileSync(
      join(dir, id, 'launch.json'),
      JSON.stringify({ id, startedAt, endedAt: startedAt, status: 'passed' }),
    );
    writeFileSync(join(dir, id, 'trace.zip'), 'big');
  }
  return dir;
}

test('publish targets: a folder, or GitHub Pages with a token read by name; never a default', async (t) => {
  const dir = tempDir(t, 'pb-pub-');
  const res = results(join(dir, 'results'), { L1: 0 });
  assert.deepEqual(parseTarget('pages:ds-code-t/playblocks'), {
    kind: 'pages',
    where: 'ds-code-t/playblocks',
  });
  assert.throws(() => parseTarget('pages:nope'), /not a publish target/);
  assert.throws(() => parseTarget('s3:bucket'), /not a publish target/);
  await assert.rejects(
    publishRecords(res, 'pages:a/b', { env: {} }),
    /needs a token in PLAYBLOCKS_PUBLISH_TOKEN/,
  );
  const dry = await publishRecords(res, 'pages:a/b', {
    env: { MY_TOKEN: 'x' },
    tokenVar: 'MY_TOKEN',
    dryRun: true,
  });
  assert.deepEqual(dry, {
    target: 'pages:a/b',
    files: 0,
    url: 'https://a.github.io/b/',
    added: ['L1'],
    dryRun: true,
  });
  await assert.rejects(
    publishRecords(join(dir, 'none'), 'folder:x', { cwd: dir }),
    /no run records to publish/,
  );
});

test('each publish adds: two machines into one folder, the old trimmed, traces kept local (Dan, 10:27)', async (t) => {
  const dir = tempDir(t, 'pb-pub-');
  const a = results(join(dir, 'a'), { A1: 0, A0: 10 });
  const b = results(join(dir, 'b'), { B1: 0 });
  await publishRecords(a, 'folder:shared', { cwd: dir });
  const r = await publishRecords(b, 'folder:shared', { cwd: dir });
  const held = readdirSync(join(dir, 'shared', 'records')).sort();
  // B's publish kept A's launch; A's 10-day-old launch was trimmed by the retention (3 days).
  assert.deepEqual(held, ['A1', 'B1']);
  assert.equal(r.launches, 2);
  assert.ok(existsSync(join(dir, 'shared', 'index.html')));
  assert.ok(existsSync(join(dir, 'shared', 'index.db')));
  assert.ok(!existsSync(join(dir, 'shared', 'records', 'A1', 'trace.zip')), 'traces stay local');
});

test('publishing is off until a target is given', async (t) => {
  const cwd = tempDir(t, 'pb-pub-');
  results(join(cwd, 'playblocks-results'), { L1: 0 });
  const r = (await main(['dashboard', 'publish'], { out: () => {}, cwd, env: {} })) as Envelope;
  assert.equal(r.ok, false);
  assert.match(JSON.stringify(r.err), /publishing is off/);
  const f = (await main(['dashboard', 'publish', '--to', 'folder:pub'], {
    out: () => {},
    cwd,
    env: {},
  })) as Envelope;
  assert.equal(f.ok, true, JSON.stringify(f.err));
  assert.ok(existsSync(join(cwd, 'pub', 'index.html')));
  assert.ok(existsSync(join(cwd, 'pub', 'records', 'L1', 'launch.json')));
});

test('publishing to Pages adds to the gh-pages branch, on top of what is there (no force push)', async (t) => {
  const { spawnSync } = childProcess;
  const dir = tempDir(t, 'pb-pub-');
  const bare = join(dir, 'remote.git');
  spawnSync('git', ['init', '-q', '--bare', bare]);
  // The GitHub address is sent to the local repository instead (git's insteadOf, for this test).
  const saved = { ...process.env };
  t.after(() => {
    for (const k of ['GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0']) delete process.env[k];
    Object.assign(process.env, saved);
  });
  Object.assign(process.env, {
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: `url.${bare}.insteadOf`,
    GIT_CONFIG_VALUE_0: 'https://x-access-token:tok123@github.com/a/b.git',
  });
  const env = { PLAYBLOCKS_PUBLISH_TOKEN: 'tok123' };
  await publishRecords(results(join(dir, 'm1'), { M1: 0 }), 'pages:a/b', { env });
  const r = await publishRecords(results(join(dir, 'm2'), { M2: 0 }), 'pages:a/b', { env });
  assert.equal(r.launches, 2);
  const git = (...a: string[]) => spawnSync('git', ['--git-dir', bare, ...a], { encoding: 'utf8' }).stdout;
  assert.equal(
    git('log', '--oneline', 'gh-pages').trim().split('\n').length,
    2,
    'two publishes, two commits',
  );
  const files = git('ls-tree', '-r', '--name-only', 'gh-pages').trim().split('\n');
  for (const f of ['.nojekyll', 'index.html', 'records/M1/launch.json', 'records/M2/launch.json'])
    assert.ok(files.includes(f), f);
});
