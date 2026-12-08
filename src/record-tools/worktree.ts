// Temporary Git worktrees made by `records rerun`, and their safe removal.
//
// A rerun worktree links the project's node_modules (a junction on Windows). Git for Windows'
// `git worktree remove --force` deletes THROUGH junctions, which would empty the project's own
// node_modules, so every link inside the worktree is removed first (the link only, never its target),
// and nothing is removed when a link cannot be.
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmdirSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { git } from '../records/index.ts';
import { PbError } from '../registry/index.ts';

/** Prefix of the temporary folder that holds one rerun worktree (`<tmp>/pb-rerun-XXXXXX/repo`). */
export const RERUN_PREFIX = 'pb-rerun-';
const WORKTREE_NAME = 'repo';

/** A new rerun worktree location. The `pb-rerun-*` folder is created; the worktree folder is not. */
export function newRerunPath(): string {
  return join(mkdtempSync(join(tmpdir(), RERUN_PREFIX)), WORKTREE_NAME);
}

/** Link a folder: a junction on Windows (no admin rights or Developer Mode needed), a symlink elsewhere. */
export function linkDir(target: string, link: string): void {
  symlinkSync(target, link, 'junction');
}

export function isLink(p: string): boolean {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

/** Remove a symlink or junction itself. Never touches what it points to. */
export function removeLink(p: string): void {
  if (!isLink(p)) throw new PbError('E_STATE', `${p} is not a link`);
  try {
    unlinkSync(p);
  } catch (e) {
    // A Windows directory symlink is removed with rmdir, which also removes only the link.
    const code = (e as NodeJS.ErrnoException).code;
    if (process.platform !== 'win32' || (code !== 'EPERM' && code !== 'EISDIR')) throw e;
    rmdirSync(p);
  }
}

/** Every symlink or junction under `dir`, found without following any link. */
export function findLinks(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    let names: string[];
    try {
      names = readdirSync(d);
    } catch {
      return;
    }
    for (const n of names) {
      const p = join(d, n);
      let st: ReturnType<typeof lstatSync>;
      try {
        st = lstatSync(p);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) out.push(p);
      else if (st.isDirectory()) walk(p);
    }
  };
  walk(dir);
  return out;
}

/**
 * The real path when it exists, else the resolved path. On Windows this expands 8.3 short names
 * (such as `RUNNER~1` in a CI runner's temp folder), which Git never reports, so paths from Git and
 * from Node compare correctly.
 */
export function realPath(p: string): string {
  try {
    return realpathSync.native(resolve(p));
  } catch {
    return resolve(p);
  }
}

/** Comparable form of a path: its real path, case-folded on Windows. */
function canon(p: string): string {
  const r = realPath(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

/** Remove the `pb-rerun-*` folder if it is empty. Never removes anything else. */
function removeEmptyParent(wt: string): boolean {
  const parent = dirname(wt);
  if (!basename(parent).startsWith(RERUN_PREFIX) || !existsSync(parent)) return false;
  try {
    rmdirSync(parent); // fails (and is ignored) when the folder is not empty
    return true;
  } catch {
    return false;
  }
}

export interface WorktreeRemoval {
  worktree: string;
  /** The worktree folder is gone and unregistered. */
  removed: boolean;
  /** Links removed before the worktree. */
  unlinked: string[];
  /** The empty `pb-rerun-*` folder was removed too. */
  parentRemoved: boolean;
  /** What went wrong; when set, `removed` is false. */
  error?: string;
}

/**
 * Remove a rerun worktree: unlink every link inside it (the links only), then
 * `git worktree remove --force` from the main repository `gitRoot`, then the empty `pb-rerun-*` folder.
 * When any link cannot be removed, the worktree is left in place, because Git for Windows would delete
 * through it into the link's target. Every link is found by a walk, not only the `node_modules` link
 * that `rerun` made, because the rerun runs the project's own code in the worktree, which can make more;
 * the walk never follows a link, so it never descends into `node_modules`. `unlink` is replaceable for tests.
 */
export function removeRerunWorktree(gitRoot: string, wt: string, unlink = removeLink): WorktreeRemoval {
  const res: WorktreeRemoval = { worktree: wt, removed: false, unlinked: [], parentRemoved: false };
  const failed: string[] = [];
  for (const l of findLinks(wt)) {
    let why = 'still present';
    try {
      unlink(l);
    } catch (e) {
      why = (e as Error).message;
    }
    if (isLink(l)) failed.push(`${l}: ${why}`);
    else res.unlinked.push(l);
  }
  if (failed.length) {
    res.error = `could not remove the link(s) ${failed.join('; ')}; the worktree was left in place so its link targets stay intact`;
    return res;
  }
  const rm = git(gitRoot, ['worktree', 'remove', '--force', wt]);
  if (!rm.ok || existsSync(wt)) {
    res.error = `git worktree remove failed: ${rm.err.trim() || 'the folder is still there'}`;
    return res;
  }
  res.removed = true;
  res.parentRemoved = removeEmptyParent(wt);
  return res;
}

/** Remove the `pb-rerun-*` folder when `git worktree add` failed before creating anything in it. */
export function discardRerunPath(wt: string): void {
  if (!existsSync(wt)) removeEmptyParent(wt);
}

/**
 * Validate a path given to `records rerun-cleanup`: it must be `<tmp>/pb-rerun-XXXXXX/repo` (or its
 * `pb-rerun-*` folder). Returns the worktree path. Anything else is refused.
 */
export function rerunWorktreePath(path: string): string {
  let p = resolve(path);
  if (basename(p).startsWith(RERUN_PREFIX)) p = join(p, WORKTREE_NAME);
  const parent = dirname(p);
  const shaped =
    basename(p) === WORKTREE_NAME &&
    basename(parent).startsWith(RERUN_PREFIX) &&
    canon(dirname(parent)) === canon(tmpdir());
  if (!shaped) {
    throw new PbError('E_INPUT', `${path} is not a worktree made by records rerun`, {
      possibleCause: `the path may not come from a records rerun --keep reply (its worktree is ${join(tmpdir(), `${RERUN_PREFIX}…`, WORKTREE_NAME)})`,
    });
  }
  return p;
}

/**
 * The main repository of a rerun worktree, after checking that `wt` is the top of a Git worktree
 * that its repository has registered (and is not the main worktree itself).
 */
export function registeredWorktreeRoot(wt: string): string {
  const refuse = (why: string) =>
    new PbError('E_STATE', `${wt} is not a registered Git worktree (${why}); nothing was removed`, {
      possibleCause:
        'the folder may be left from an earlier rerun that Git no longer knows (it can be removed by hand once any node_modules link inside it is deleted)',
    });
  const top = git(wt, ['rev-parse', '--show-toplevel']);
  if (!top.ok || canon(top.out.trim()) !== canon(wt)) throw refuse('it is not the top of a Git checkout');
  const list = git(wt, ['worktree', 'list', '--porcelain']);
  if (!list.ok) throw refuse(list.err.trim());
  const trees = list.out
    .split('\n')
    .filter((l) => l.startsWith('worktree '))
    .map((l) => l.slice('worktree '.length).trim());
  const main = trees[0];
  if (!main || canon(main) === canon(wt)) throw refuse('it is a main worktree');
  if (!trees.slice(1).some((t) => canon(t) === canon(wt))) throw refuse('its repository does not list it');
  return main;
}
