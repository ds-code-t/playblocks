// Publishing the dashboard (Dan, 2026-12-05 01:59, locked): the built dashboard is plain files, so
// it can go to any static host. Two targets:
//   folder:<path>              copy it into a folder (a static host's upload folder, a share)
//   pages:<owner>/<repo>       push it to that repository's gh-pages branch (GitHub Pages)
// Off until switched on: nothing is published unless a target is given. The token is read by name
// from the environment (GITHUB_TOKEN in GitHub Actions, or a variable named in the settings), never
// written into the project or into logs. Published pages are public unless the host says otherwise.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PbError } from '../registry/index.ts';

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
    n += e.isDirectory() ? count(join(dir, e.name)) : 1;
  return n;
}

/**
 * Publish a built dashboard folder. `tokenVar` names the environment variable that holds the token
 * for pages targets (default GITHUB_TOKEN, then PLAYBLOCKS_PUBLISH_TOKEN).
 */
export function publishDashboard(
  built: string,
  to: string,
  opts: { cwd?: string; tokenVar?: string; env?: NodeJS.ProcessEnv; dryRun?: boolean } = {},
): PublishResult {
  if (!existsSync(join(built, 'index.html')))
    throw new PbError('E_STATE', `no built dashboard in ${built}`, { fix: 'playblocks dashboard build' });
  const t = parseTarget(to);
  const files = count(built);
  if (t.kind === 'folder') {
    const dest = resolve(opts.cwd ?? process.cwd(), t.where);
    if (!opts.dryRun) cpSync(built, dest, { recursive: true });
    return { target: `folder:${dest}`, files, ...(opts.dryRun ? { dryRun: true } : {}) };
  }
  const env = opts.env ?? process.env;
  const name = opts.tokenVar ?? (env.GITHUB_TOKEN ? 'GITHUB_TOKEN' : 'PLAYBLOCKS_PUBLISH_TOKEN');
  const token = env[name];
  if (!token)
    throw new PbError('E_CONFIG', `publishing to GitHub Pages needs a token in ${name}`, {
      fix: 'in GitHub Actions GITHUB_TOKEN is there already (give the job pages: write or contents: write); elsewhere make a fine-grained token for that repository and set it in an environment variable, never in a file of the project',
    });
  const [owner, repo] = t.where.split('/');
  const url = `https://${owner}.github.io/${repo}/`;
  if (opts.dryRun) return { target: `pages:${t.where}`, files, url, dryRun: true };
  const work = mkdtempSync(join(tmpdir(), 'pb-publish-'));
  const remote = `https://x-access-token:${token}@github.com/${t.where}.git`;
  try {
    git(work, ['init', '-q']);
    // On top of the branch as it is (no force push): its history keeps each publish.
    const fetched = spawnSync('git', ['fetch', '-q', '--depth', '1', remote, 'gh-pages'], {
      cwd: work,
      timeout: 120_000,
    });
    if (fetched.status === 0) git(work, ['checkout', '-q', '-B', 'gh-pages', 'FETCH_HEAD']);
    else git(work, ['checkout', '-q', '--orphan', 'gh-pages']);
    for (const e of readdirSync(work))
      if (e !== '.git') rmSync(join(work, e), { recursive: true, force: true });
    cpSync(built, work, { recursive: true });
    // GitHub Pages runs Jekyll unless told not to; the dashboard has no Jekyll in it.
    writeFileSync(join(work, '.nojekyll'), '');
    git(work, ['add', '-A']);
    const who = ['-c', 'user.name=PlayBlocks', '-c', 'user.email=playblocks@users.noreply.github.com'];
    const changed = spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: work }).status !== 0;
    if (changed) {
      git(work, [...who, 'commit', '-q', '-m', 'PlayBlocks dashboard']);
      git(work, ['push', '-q', remote, 'HEAD:gh-pages'], token);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return { target: `pages:${t.where}`, files, url };
}
