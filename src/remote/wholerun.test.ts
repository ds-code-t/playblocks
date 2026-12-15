import assert from 'node:assert/strict';
import { existsSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { PbError } from '../registry/index.ts';
import { tempDir } from '../../scripts/testkit.ts';
import { type Exec, wholeRunner } from './wholerun.ts';

const until = async (f: () => boolean) => {
  for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 5));
};

test('whole runs: cloned once with the token in the environment only, updated after, installed when the lockfile changes', async (t) => {
  const dir = tempDir(t, 'pb-whole-');
  const calls: { cmd: string; args: string[]; env: NodeJS.ProcessEnv }[] = [];
  const exec: Exec = async (cmd, args, o) => {
    calls.push({ cmd, args, env: o.env });
    // Stand in for git and npm: a checkout with a lockfile and PlayBlocks installed.
    if (args[0] === 'checkout') writeFileSync(join(o.cwd, 'package-lock.json'), '{"v":1}');
    if (args.includes('ci')) {
      mkdirSync(join(o.cwd, 'node_modules', 'playblocks', 'dist', 'cli'), { recursive: true });
      writeFileSync(join(o.cwd, 'node_modules', 'playblocks', 'dist', 'cli', 'bin.js'), '');
    }
    if (args[0] === 'init') mkdirSync(join(o.cwd, '.git'));
    return 0;
  };
  const w = wholeRunner(
    { stateDir: dir, port: 4460, gitBase: 'https://github.com/', owner: 'acme' },
    { exec, node: 'node', npmCli: 'npm-cli.js' },
  );
  const st = w.start('dan', 'tok-123', { repo: 'acme/tests', ref: 'feature/x', run: 'r1', grep: '@smoke' });
  assert.equal(st.state, 'preparing');
  await until(() => w.status('r1').state !== 'preparing' && w.status('r1').state !== 'running');
  assert.equal(w.status('r1').state, 'passed', JSON.stringify(w.status('r1')));
  const git = calls.filter((c) => c.cmd === 'git').map((c) => c.args.join(' '));
  assert.deepEqual(git, [
    'init -q',
    'remote add origin https://github.com/acme/tests.git',
    'fetch -q --depth 1 origin feature/x',
    'checkout -q --force FETCH_HEAD',
    'clean -q -fdx -e node_modules',
  ]);
  for (const c of calls)
    assert.ok(!c.args.join(' ').includes('tok-123'), 'the token is never on a command line');
  const n = Number(process.env.GIT_CONFIG_COUNT ?? 0) || 0;
  assert.match(String(calls[2].env[`GIT_CONFIG_VALUE_${n}`]), /^Authorization: Basic /);
  const test = calls.at(-1)!;
  assert.deepEqual(test.args.slice(1), ['test', '--grep', '@smoke']);
  assert.equal(test.env.PLAYBLOCKS_RUN_ID, 'r1');
  assert.equal(test.env.PLAYBLOCKS_MACHINE_LOCAL, '1');
  assert.ok(
    !JSON.stringify(test.env).includes(Buffer.from('x-access-token:tok-123').toString('base64')),
    'the tests never see the token',
  );
  // The second run only updates, and installs nothing while the lockfile is the same.
  calls.length = 0;
  w.start('dan', 'tok-123', { repo: 'acme/tests', ref: 'feature/x', run: 'r2' });
  await until(() => w.status('r2').state === 'passed');
  assert.ok(!calls.some((c) => c.args[0] === 'init' || c.args.includes('ci')));
});

test('whole runs: only the organisation, a clean ref, one run per checkout, and old checkouts age out', async (t) => {
  const dir = tempDir(t, 'pb-whole2-');
  let release: (() => void) | undefined;
  const exec: Exec = (_c, args) =>
    args[0] === 'fetch' ? new Promise<number>((r) => (release = () => r(1))) : Promise.resolve(0);
  const w = wholeRunner(
    { stateDir: dir, port: 1, gitBase: 'https://github.com/', owner: 'acme' },
    { exec, node: 'node', npmCli: 'n' },
  );
  assert.throws(
    () => w.start('eve', 't', { repo: 'other/x' }),
    (e: PbError) => e.code === 'E_DENIED',
  );
  assert.throws(
    () => w.start('eve', 't', { repo: 'acme/x', ref: '--upload-pack=evil' }),
    (e: PbError) => e.code === 'E_INPUT',
  );
  assert.throws(
    () => w.start('eve', 't', { repo: 'acme/x', ref: 'a/../b' }),
    (e: PbError) => e.code === 'E_INPUT',
  );
  w.start('dan', 't', { repo: 'acme/x', ref: 'main', run: 'a' });
  assert.throws(
    () => w.start('dan', 't', { repo: 'acme/x', ref: 'main' }),
    (e: PbError) => e.code === 'E_STATE',
  );
  await until(() => !!release);
  release?.();
  await until(() => w.status('a').state === 'error');
  assert.match(w.status('a').error ?? '', /clone failed/);
  // A checkout unused for longer than the keep time is deleted; a recent one stays.
  const old = join(dir, 'checkouts', 'acme_x', 'old');
  const recent = join(dir, 'checkouts', 'acme_x', 'recent');
  for (const d of [old, recent]) {
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, '.playblocks-used'), '');
  }
  const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000);
  utimesSync(join(old, '.playblocks-used'), tenDaysAgo, tenDaysAgo);
  assert.deepEqual(w.prune(), ['acme_x/old']);
  assert.ok(!existsSync(old) && existsSync(recent));
});
