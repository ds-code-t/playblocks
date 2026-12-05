// Publishing the dashboard (Dan, 2026-12-05 01:59, locked): the built dashboard is plain files, so
// it can go to any static host. Two targets:
//   folder:<path>              copy it into a folder (a static host's upload folder, a share)
//   pages:<owner>/<repo>       push it to that repository's gh-pages branch (GitHub Pages)
// Each publish adds (Dan, voice, 2026-12-05 10:27, locked): the target keeps the run records it was
// sent under records/, a publish copies this machine's launches in beside the others (a launch
// already there is updated), trims the whole set by the retention limits, and rebuilds the
// dashboard from all of it. Nothing another machine or run sent is replaced.
// Off until switched on: nothing is published unless a target is given; there is never a default. The token is read by name
// from the environment (GITHUB_TOKEN in GitHub Actions, or a variable named in the settings), never
// written into the project or into logs. Published pages are public unless the host says otherwise.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pruneRecords } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { buildSite } from './site.ts';

export interface PublishTarget {
  kind: 'folder' | 'pages';
  /** The folder, or owner/repo. */
  where: string;
}

export function parseTarget(to: string): PublishTarget {
  const m = /^(folder|pages):(.+)$/.exec(to.trim());
  if (!m || (m[1] === 'pages' && !/^[\w.-]+\/[\w.-]+$/.test(m[2])))
    throw new PbError('E_INPUT', `"${to}" is not a publish target`, {
      fix: 'pages:owner/repo (GitHub Pages) or folder:path/to/folder',
    });
  return { kind: m[1] as PublishTarget['kind'], where: m[2] };
}

export interface PublishResult {
  target: string;
  files: number;
  /** Launches this publish added or updated, and how many the target holds now. */
  added?: string[];
  launches?: number;
  url?: string;
  dryRun?: boolean;
}

function git(cwd: string, args: string[], token?: string): string {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 120_000 });
  if (r.status !== 0) {
    const msg = `${r.stderr || r.stdout}`.trim();
    // The token never shows in an error.
    throw new PbError('E_STATE', `git ${args[0]} failed: ${token ? msg.split(token).join('******') : msg}`);
  }
  return r.stdout;
}

function count(dir: string): number {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true }))
    if (e.name !== '.git') n += e.isDirectory() ? count(join(dir, e.name)) : 1;
  return n;
}

export interface PublishOptions {
  cwd?: string;
  /** The environment variable with the GitHub token (default GITHUB_TOKEN, then PLAYBLOCKS_PUBLISH_TOKEN). */
  tokenVar?: string;
  env?: NodeJS.ProcessEnv;
  dryRun?: boolean;
  /** Only these launches (default: every local launch). */
  launches?: string[];
  /** Retention of the published set (default 3 days or 2 GB, as locally). */
  keepDays?: number;
  keepSize?: number | string;
}

/** Local launches: folders with a launch.json. */
function localLaunches(resultsDir: string, only?: string[]): string[] {
  if (!existsSync(resultsDir)) return [];
  return readdirSync(resultsDir, { withFileTypes: true })
    .filter(
      (e) =>
        e.isDirectory() && !e.name.startsWith('.') && existsSync(join(resultsDir, e.name, 'launch.json')),
    )
    .map((e) => e.name)
    .filter((id) => !only?.length || only.includes(id));
}

/**
 * Add this machine's run records to the target's set, trim the set by the retention limits, and
 * rebuild the dashboard there from all of it. Traces and videos stay local (their size).
 */
async function addAndBuild(
  root: string,
  resultsDir: string,
  ids: string[],
  o: PublishOptions,
): Promise<void> {
  const records = join(root, 'records');
  mkdirSync(records, { recursive: true });
  for (const id of ids)
    cpSync(join(resultsDir, id), join(records, id), {
      recursive: true,
      filter: (f) => !/\.(zip|webm)$/i.test(f) && !/[\\/](\.pruned|pinned)$/.test(f),
    });
  pruneRecords(records, { days: o.keepDays, size: o.keepSize, age: 'started' });
  await buildSite(records, root);
  // GitHub Pages runs Jekyll unless told not to; the dashboard has no Jekyll in it.
  writeFileSync(join(root, '.nojekyll'), '');
}

/** Publish run records to a target: added to what it holds, never replacing it. */
export async function publishRecords(
  resultsDir: string,
  to: string,
  o: PublishOptions = {},
): Promise<PublishResult> {
  const t = parseTarget(to);
  const ids = localLaunches(resultsDir, o.launches);
  if (!ids.length)
    throw new PbError('E_STATE', `no run records to publish in ${resultsDir}`, {
      fix: 'run tests first (the PlayBlocks reporter writes the records)',
    });
  if (t.kind === 'folder') {
    const dest = resolve(o.cwd ?? process.cwd(), t.where);
    if (o.dryRun) return { target: `folder:${dest}`, files: 0, added: ids, dryRun: true };
    await addAndBuild(dest, resultsDir, ids, o);
    return {
      target: `folder:${dest}`,
      files: count(dest),
      added: ids,
      launches: localLaunches(join(dest, 'records')).length,
    };
  }
  const env = o.env ?? process.env;
  const name = o.tokenVar ?? (env.GITHUB_TOKEN ? 'GITHUB_TOKEN' : 'PLAYBLOCKS_PUBLISH_TOKEN');
  const token = env[name];
  if (!token)
    throw new PbError('E_CONFIG', `publishing to GitHub Pages needs a token in ${name}`, {
      fix: 'in GitHub Actions GITHUB_TOKEN is there already (give the job pages: write or contents: write); elsewhere make a fine-grained token for that repository and set it in an environment variable, never in a file of the project',
    });
  const [owner, repo] = t.where.split('/');
  const url = `https://${owner}.github.io/${repo}/`;
  if (o.dryRun) return { target: `pages:${t.where}`, files: 0, url, added: ids, dryRun: true };
  const remote = `https://x-access-token:${token}@github.com/${t.where}.git`;
  // Two machines publishing at once: the later push is refused, so it starts again from the
  // branch as the other left it (no force push, nothing of theirs lost).
  for (let attempt = 1; ; attempt++) {
    const work = mkdtempSync(join(tmpdir(), 'pb-publish-'));
    try {
      git(work, ['init', '-q']);
      const fetched = spawnSync('git', ['fetch', '-q', '--depth', '1', remote, 'gh-pages'], {
        cwd: work,
        timeout: 120_000,
      });
      if (fetched.status === 0) git(work, ['checkout', '-q', '-B', 'gh-pages', 'FETCH_HEAD']);
      else git(work, ['checkout', '-q', '--orphan', 'gh-pages']);
      await addAndBuild(work, resultsDir, ids, o);
      git(work, ['add', '-A']);
      const who = ['-c', 'user.name=PlayBlocks', '-c', 'user.email=playblocks@users.noreply.github.com'];
      const changed = spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: work }).status !== 0;
      const launches = localLaunches(join(work, 'records')).length;
      if (!changed) return { target: `pages:${t.where}`, files: count(work), url, added: ids, launches };
      git(work, [...who, 'commit', '-q', '-m', `PlayBlocks: ${ids.join(', ')}`]);
      try {
        git(work, ['push', '-q', remote, 'HEAD:gh-pages'], token);
      } catch (e) {
        if (attempt < 4 && /rejected|fetch first|non-fast-forward/i.test((e as Error).message)) continue;
        throw e;
      }
      return { target: `pages:${t.where}`, files: count(work), url, added: ids, launches };
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
}
