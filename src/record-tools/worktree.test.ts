import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { findLinks, isLink, linkDir, newRerunPath, removeLink, removeRerunWorktree } from './worktree.ts';

function sh(cwd: string, ...args: string[]): string {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@x', ...args], {
    cwd,
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

/** Remove a temp folder, deleting links first so nothing is deleted through them. */
function removeTemp(dir: string): void {
  for (const l of findLinks(dir)) removeLink(l);
  rmSync(dir, { recursive: true, force: true });
}

/** A Git repository, a folder standing in for the project's node_modules, and a rerun-style worktree. */
function rerunFixture(t: TestContext): { repo: string; target: string; wt: string; link: string } {
  const base = mkdtempSync(join(tmpdir(), 'pb-wt-'));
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
  t.after(() => {
    if (existsSync(dirname(wt))) {
      removeTemp(dirname(wt));
      spawnSync('git', ['worktree', 'prune'], { cwd: repo });
    }
    removeTemp(base);
  });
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
