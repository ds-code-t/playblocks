import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface GitInfo {
  root: string;
  commit: string;
  branch: string;
  dirty: boolean;
  /** Uncommitted changes, including untracked files, as one Git diff against the commit. */
  diff: string;
}

export function git(cwd: string, args: string[], input?: string): { ok: boolean; out: string; err: string } {
  // windowsHide: no console window flashes when the reporter or a background host calls Git on Windows.
  const r = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    input,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  return { ok: r.status === 0, out: r.stdout ?? '', err: r.stderr ?? '' };
}

const MAX_UNTRACKED = 512 * 1024;

export function gitInfo(cwd: string): GitInfo | undefined {
  const top = git(cwd, ['rev-parse', '--show-toplevel']);
  if (!top.ok) return undefined;
  const root = top.out.trim();
  const commit = git(root, ['rev-parse', 'HEAD']);
  if (!commit.ok) return undefined;
  const branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']).out.trim();
  let diff = git(root, ['diff', '--binary', 'HEAD']).out;
  const untracked = git(root, ['ls-files', '--others', '--exclude-standard', '-z'])
    .out.split('\0')
    .filter(Boolean);
  for (const f of untracked) {
    const full = join(root, f);
    if (!existsSync(full) || readFileSync(full).length > MAX_UNTRACKED) continue;
    // --no-index exits 1 when files differ; the output is still the diff we want.
    const d = git(root, ['diff', '--binary', '--no-index', '--', '/dev/null', f]);
    diff += d.out;
  }
  return { root, commit: commit.out.trim(), branch, dirty: diff.length > 0, diff };
}
