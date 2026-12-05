import assert from 'node:assert/strict';
import * as childProcess from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { parseTarget, publishDashboard } from './publish.ts';

function built(dir: string): string {
  const out = join(dir, 'site');
  mkdirSync(join(out, 'assets'), { recursive: true });
  writeFileSync(join(out, 'index.html'), '<!doctype html><title>runs</title>');
  writeFileSync(join(out, 'assets', 'app.js'), '1');
  return out;
}

test('publish targets: a folder, or GitHub Pages with a token read by name', (t) => {
  const dir = tempDir(t, 'pb-pub-');
  const site = built(dir);
  assert.deepEqual(parseTarget('pages:ds-code-t/playblocks'), {
    kind: 'pages',
    where: 'ds-code-t/playblocks',
  });
  assert.throws(() => parseTarget('pages:nope'), /not a publish target/);
  assert.throws(() => parseTarget('s3:bucket'), /not a publish target/);
  const f = publishDashboard(site, 'folder:out/www', { cwd: dir });
  assert.equal(f.files, 2);
  assert.ok(existsSync(join(dir, 'out', 'www', 'assets', 'app.js')));
  assert.throws(
    () => publishDashboard(site, 'pages:a/b', { env: {} }),
    /needs a token in PLAYBLOCKS_PUBLISH_TOKEN/,
  );
  const dry = publishDashboard(site, 'pages:a/b', {
    env: { MY_TOKEN: 'x' },
    tokenVar: 'MY_TOKEN',
    dryRun: true,
  });
  assert.deepEqual(dry, { target: 'pages:a/b', files: 2, url: 'https://a.github.io/b/', dryRun: true });
  assert.throws(() => publishDashboard(join(dir, 'none'), 'folder:x', { cwd: dir }), /no built dashboard/);
});

test('publishing is off until a target is given', async (t) => {
  const cwd = tempDir(t, 'pb-pub-');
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
});

test('publishing to Pages pushes the gh-pages branch, on top of what is there (no force push)', (t) => {
  const { spawnSync } = childProcess;
  const dir = tempDir(t, 'pb-pub-');
  const site = built(dir);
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
  publishDashboard(site, 'pages:a/b', { env });
  writeFileSync(join(site, 'index.html'), '<!doctype html><title>runs 2</title>');
  publishDashboard(site, 'pages:a/b', { env });
  const log = spawnSync('git', ['--git-dir', bare, 'log', '--oneline', 'gh-pages'], {
    encoding: 'utf8',
  }).stdout;
  assert.equal(log.trim().split('\n').length, 2, 'two publishes, two commits');
  const files = spawnSync('git', ['--git-dir', bare, 'ls-tree', '-r', '--name-only', 'gh-pages'], {
    encoding: 'utf8',
  }).stdout;
  assert.deepEqual(files.trim().split('\n').sort(), ['.nojekyll', 'assets/app.js', 'index.html']);
});
