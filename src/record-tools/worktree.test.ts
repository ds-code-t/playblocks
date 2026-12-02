import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { removeTemp, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { findLinks, isLink, linkDir, newRerunPath, removeRerunWorktree } from './worktree.ts';

function sh(cwd: string, ...args: string[]): string {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@x', ...args], {
    cwd,
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

/** A Git repository, a folder standing in for the project's node_modules, and a rerun-style worktree. */
function rerunFixture(t: TestContext): { repo: string; target: string; wt: string; link: string } {
  const base = tempDir(t, 'pb-wt-');
  const repo = join(base, 'repo');
  mkdirSync(repo);
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  sh(repo, 'init', '-q');
  sh(repo, 'add', '-A');
  sh(repo, 'commit', '-qm', 'base');
  const target = join(base, 'node_modules');
  mkdirSync(join(target, 'pkg'), { recursive: true });
  writeFileSync(join(target, 'pkg', 'index.js'), 'keep\n');
  const wt = newRerunPath();
  sh(repo, 'worktree', 'add', '--detach', wt, 'HEAD');
  const link = join(wt, 'node_modules');
  linkDir(target, link);
  t.after(() => removeTemp(dirname(wt))); // links first, like every temp removal
  return { repo, target, wt, link };
}

test('removing a rerun worktree unlinks node_modules first and keeps the link target', (t) => {
  const { repo, target, wt, link } = rerunFixture(t);
  assert.ok(isLink(link));
  assert.deepEqual(findLinks(wt), [link]);
  const r = removeRerunWorktree(repo, wt);
  assert.equal(r.error, undefined);
  assert.ok(r.removed);
  assert.deepEqual(r.unlinked, [link]);
  assert.ok(r.parentRemoved);
  assert.ok(!existsSync(wt));
  assert.ok(!existsSync(dirname(wt)), 'the empty pb-rerun-* folder is removed');
  assert.equal(readFileSync(join(target, 'pkg', 'index.js'), 'utf8'), 'keep\n');
  assert.ok(!sh(repo, 'worktree', 'list', '--porcelain').includes(basename(dirname(wt))));
});

test('when the link cannot be removed, the worktree is left in place and the target is untouched', (t) => {
  const { repo, target, wt, link } = rerunFixture(t);
  const r = removeRerunWorktree(repo, wt, () => {
    throw new Error('EBUSY: simulated');
  });
  assert.equal(r.removed, false);
  assert.match(r.error ?? '', /EBUSY: simulated/);
  assert.match(r.error ?? '', /left in place/);
  assert.deepEqual(r.unlinked, []);
  assert.ok(existsSync(join(wt, 'a.txt')), 'git worktree remove did not run');
  assert.ok(isLink(link));
  assert.equal(readFileSync(join(target, 'pkg', 'index.js'), 'utf8'), 'keep\n');
  assert.ok(sh(repo, 'worktree', 'list', '--porcelain').includes(basename(dirname(wt))));

  // An unlink that reports success but leaves the link is caught too.
  const quiet = removeRerunWorktree(repo, wt, () => {});
  assert.equal(quiet.removed, false);
  assert.match(quiet.error ?? '', /still present/);

  // A later removal with a working unlink finishes the job.
  const again = removeRerunWorktree(repo, wt);
  assert.ok(again.removed, again.error);
  assert.equal(readFileSync(join(target, 'pkg', 'index.js'), 'utf8'), 'keep\n');
});

async function cli(...argv: string[]): Promise<Envelope> {
  return main(argv, { out: () => {}, cwd: process.cwd(), env: {} });
}

test('records rerun-cleanup removes a kept worktree safely, and a second one is a no-op', async (t) => {
  const { repo, target, wt, link } = rerunFixture(t);
  const r = await cli('records', 'rerun-cleanup', wt);
  assert.ok(r.ok, JSON.stringify(r.err));
  const res = r.items?.[0] as { removed: boolean; unlinked: string[]; parentRemoved: boolean };
  assert.ok(res.removed);
  assert.deepEqual(res.unlinked, [link]);
  assert.ok(res.parentRemoved);
  assert.ok(!existsSync(dirname(wt)));
  assert.equal(readFileSync(join(target, 'pkg', 'index.js'), 'utf8'), 'keep\n');
  assert.ok(!sh(repo, 'worktree', 'list', '--porcelain').includes(basename(dirname(wt))));

  const again = await cli('records', 'rerun-cleanup', wt);
  assert.ok(again.ok, JSON.stringify(again.err));
  assert.deepEqual(again.items?.[0], { worktree: wt, removed: false, already: true, parentRemoved: true });
});

test('records rerun-cleanup accepts the pb-rerun-* folder too', async (t) => {
  const { target, wt } = rerunFixture(t);
  const r = await cli('records', 'rerun-cleanup', dirname(wt));
  assert.ok(r.ok, JSON.stringify(r.err));
  assert.ok(!existsSync(dirname(wt)));
  assert.ok(existsSync(join(target, 'pkg', 'index.js')));
});

test('records rerun-cleanup refuses anything that is not a registered rerun worktree', async (t) => {
  const { repo, target } = rerunFixture(t);
  for (const p of [repo, target, tmpdir(), join(repo, '..'), join(tmpdir(), 'repo')]) {
    const r = await cli('records', 'rerun-cleanup', p);
    assert.equal(r.ok, false, p);
    assert.equal(r.err?.code, 'E_INPUT', p);
    assert.match(r.err?.msg ?? '', /not a worktree made by records rerun/);
  }
  assert.ok(existsSync(join(repo, 'a.txt')));

  // Shaped like a rerun worktree but not a Git worktree: refused, and nothing is touched.
  const fake = join(tempDir(t, 'pb-rerun-'), 'repo');
  mkdirSync(fake);
  writeFileSync(join(fake, 'own.txt'), 'x');
  linkDir(target, join(fake, 'node_modules'));
  const r = await cli('records', 'rerun-cleanup', fake);
  assert.equal(r.err?.code, 'E_STATE');
  assert.match(r.err?.msg ?? '', /not a registered Git worktree/);
  assert.ok(existsSync(join(fake, 'own.txt')));
  assert.ok(isLink(join(fake, 'node_modules')));
  assert.equal(readFileSync(join(target, 'pkg', 'index.js'), 'utf8'), 'keep\n');

  // The main checkout of a repository placed at a rerun-shaped path is refused too.
  const main2 = join(tempDir(t, 'pb-rerun-'), 'repo');
  mkdirSync(main2);
  writeFileSync(join(main2, 'b.txt'), 'b\n');
  sh(main2, 'init', '-q');
  sh(main2, 'add', '-A');
  sh(main2, 'commit', '-qm', 'base');
  const m = await cli('records', 'rerun-cleanup', main2);
  assert.equal(m.err?.code, 'E_STATE');
  assert.match(m.err?.msg ?? '', /main worktree/);
  assert.ok(existsSync(join(main2, 'b.txt')));
});

test('kept worktrees are removed with records rerun-cleanup; records cleanup is not an operation', async () => {
  const ops = await cli('ops', 'records');
  const names = (ops.items as { op: string }[]).map((o) => o.op);
  assert.ok(names.includes('records.rerun-cleanup'), names.join(' '));
  assert.ok(!names.includes('records.cleanup'), 'no silent alias under the old name');
  const old = await cli('records', 'cleanup', join(tmpdir(), 'pb-rerun-x', 'repo'));
  assert.equal(old.ok, false);
  assert.equal(old.err?.code, 'E_UNKNOWN_OP');
});

test('a plain rerun removal also unlinks links that the test run made, not only node_modules', (t) => {
  // A rerun runs the project's own code inside the worktree, which may create more links. All of them
  // must go before git worktree remove, which deletes through junctions on Windows.
  const { repo, target, wt, link } = rerunFixture(t);
  const extra = join(wt, 'test-results', 'shared');
  mkdirSync(dirname(extra), { recursive: true });
  linkDir(target, extra);
  const r = removeRerunWorktree(repo, wt);
  assert.ok(r.removed, r.error);
  assert.deepEqual(r.unlinked.sort(), [link, extra].sort());
  assert.equal(readFileSync(join(target, 'pkg', 'index.js'), 'utf8'), 'keep\n');
});
