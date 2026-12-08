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
import { applyToData, LEDGER_LOCAL, readRequests, readRetention } from './admin.ts';
import { buildSite, type SiteOptions } from './site.ts';

export interface PublishTarget {
  kind: 'folder' | 'pages';
  /** The folder, or owner/repo. */
  where: string;
}

export function parseTarget(to: string): PublishTarget {
  const m = /^(folder|pages):(.+)$/.exec(to.trim());
  if (!m || (m[1] === 'pages' && !/^[\w.-]+\/[\w.-]+$/.test(m[2])))
    throw new PbError('E_INPUT', `"${to}" is not a publish target`, {
      possibleCause:
        'the target may be written in another form (pages:owner/repo for GitHub Pages, or folder:path/to/folder)',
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
  /** Said when the target is a public repository: anyone can read what is published there. */
  warning?: string;
}

/** Whether a GitHub repository is public (a published dashboard there is readable by anyone). */
export async function repoIsPublic(
  repo: string,
  token: string | undefined,
  get: typeof fetch = fetch,
): Promise<boolean | undefined> {
  try {
    const res = await get(`https://api.github.com/repos/${repo}`, {
      headers: {
        accept: 'application/vnd.github+json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 404) return undefined;
    const body = (await res.json()) as { private?: boolean };
    return body.private === false;
  } catch {
    return undefined;
  }
}

export const PUBLIC_WARNING =
  'the repository is public: anyone can read the published dashboard (run records, screenshots, the ledger)';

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
  /** How to ask whether a repository is public (tests give their own). */
  isPublic?: (repo: string, token?: string) => Promise<boolean | undefined>;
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
  site: SiteOptions,
): Promise<{ deleted?: { launches: number; entries: number } }> {
  const records = join(root, 'records');
  mkdirSync(records, { recursive: true });
  for (const id of ids)
    cpSync(join(resultsDir, id), join(records, id), {
      recursive: true,
      filter: (f) => !/\.(zip|webm)$/i.test(f) && !/[\\/](\.pruned|pinned)$/.test(f),
    });
  // The ledger's run files go the same way (one new file per run; nothing replaced).
  const project = o.cwd ?? resolve(resultsDir, '..');
  const localLedger = join(project, LEDGER_LOCAL, 'runs');
  const ledger = join(root, 'ledger');
  mkdirSync(ledger, { recursive: true });
  if (existsSync(localLedger))
    for (const f of readdirSync(localLedger).filter((x) => x.endsWith('.jsonl')))
      cpSync(join(localLedger, f), join(ledger, f));
  // Retention from the file on main, then any deletion requests merged there.
  const retention = readRetention(project);
  const r = retention.dashboard;
  pruneRecords(records, {
    days: o.keepDays ?? r.days,
    size: o.keepSize ?? r.size,
    age: 'started',
  });
  const deleted = applyToData(root, readRequests(project), retention);
  await buildSite(records, root, { ...site, ledgerDirs: [ledger] });
  // GitHub Pages runs Jekyll unless told not to; the dashboard has no Jekyll in it.
  writeFileSync(join(root, '.nojekyll'), '');
  // Every machine reads every machine's ledger entries: bring the shared files back.
  const shared = join(project, LEDGER_LOCAL, 'shared');
  mkdirSync(shared, { recursive: true });
  for (const f of readdirSync(ledger).filter((x) => x.endsWith('.jsonl')))
    cpSync(join(ledger, f), join(shared, f));
  return { deleted };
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
      possibleCause: 'no tests may have run here yet (the PlayBlocks reporter writes the records)',
    });
  if (t.kind === 'folder') {
    const dest = resolve(o.cwd ?? process.cwd(), t.where);
    if (o.dryRun) return { target: `folder:${dest}`, files: 0, added: ids, dryRun: true };
    await addAndBuild(dest, resultsDir, ids, o, { mode: 'published' });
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
      possibleCause:
        'no token may be set, or GITHUB_TOKEN may not reach the job (in GitHub Actions it is there already, with pages: write or contents: write on the job; elsewhere a fine-grained token for that repository goes in an environment variable, never in a file of the project)',
    });
  const [owner, repo] = t.where.split('/');
  const url = `https://${owner}.github.io/${repo}/`;
  // Opt-in, and said plainly when what is published can be read by anyone.
  const isPublic = await (o.isPublic ?? repoIsPublic)(t.where, token);
  const warning = isPublic ? PUBLIC_WARNING : undefined;
  if (warning)
    process.emitWarning(`PlayBlocks publishing to ${t.where}: ${warning}`, { code: 'PLAYBLOCKS_PUBLIC' });
  if (o.dryRun)
    return {
      target: `pages:${t.where}`,
      files: 0,
      url,
      added: ids,
      dryRun: true,
      ...(warning ? { warning } : {}),
    };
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
      await addAndBuild(work, resultsDir, ids, o, { mode: 'published', repo: t.where });
      git(work, ['add', '-A']);
      const who = ['-c', 'user.name=PlayBlocks', '-c', 'user.email=playblocks@users.noreply.github.com'];
      const changed = spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: work }).status !== 0;
      const launches = localLaunches(join(work, 'records')).length;
      if (!changed)
        return {
          target: `pages:${t.where}`,
          files: count(work),
          url,
          added: ids,
          launches,
          ...(warning ? { warning } : {}),
        };
      git(work, [...who, 'commit', '-q', '-m', `PlayBlocks: ${ids.join(', ')}`]);
      try {
        git(work, ['push', '-q', remote, 'HEAD:gh-pages'], token);
      } catch (e) {
        if (attempt < 4 && /rejected|fetch first|non-fast-forward/i.test((e as Error).message)) continue;
        throw e;
      }
      return {
        target: `pages:${t.where}`,
        files: count(work),
        url,
        added: ids,
        launches,
        ...(warning ? { warning } : {}),
      };
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
}

/**
 * Apply the deletion requests and retention on main to what a target holds, and rebuild it there
 * (the admin workflow runs this once a request is merged). No force push; a refused push starts again.
 */
export async function applyPublished(
  cwd: string,
  to: string,
  o: { tokenVar?: string; env?: NodeJS.ProcessEnv; dryRun?: boolean } = {},
): Promise<{ target: string; launches: number; entries: number; dryRun?: boolean }> {
  const t = parseTarget(to);
  const req = readRequests(cwd);
  const retention = readRetention(cwd);
  const run = async (data: string) => {
    const r = applyToData(data, req, retention);
    const records = join(data, 'records');
    if (existsSync(records))
      pruneRecords(records, {
        days: retention.dashboard.days,
        size: retention.dashboard.size,
        age: 'started',
      });
    await buildSite(records, data, {
      mode: 'published',
      ...(t.kind === 'pages' ? { repo: t.where } : {}),
      ledgerDirs: [join(data, 'ledger')],
    });
    return r;
  };
  if (t.kind === 'folder') {
    const dest = resolve(cwd, t.where);
    if (o.dryRun)
      return {
        target: `folder:${dest}`,
        launches: req.launches?.length ?? 0,
        entries: req.entries?.length ?? 0,
        dryRun: true,
      };
    return { target: `folder:${dest}`, ...(await run(dest)) };
  }
  const env = o.env ?? process.env;
  const name = o.tokenVar ?? (env.GITHUB_TOKEN ? 'GITHUB_TOKEN' : 'PLAYBLOCKS_PUBLISH_TOKEN');
  const token = env[name];
  if (!token) throw new PbError('E_CONFIG', `applying to GitHub Pages needs a token in ${name}`);
  if (o.dryRun)
    return {
      target: `pages:${t.where}`,
      launches: req.launches?.length ?? 0,
      entries: req.entries?.length ?? 0,
      dryRun: true,
    };
  const remote = `https://x-access-token:${token}@github.com/${t.where}.git`;
  for (let attempt = 1; ; attempt++) {
    const work = mkdtempSync(join(tmpdir(), 'pb-admin-'));
    try {
      git(work, ['init', '-q']);
      git(work, ['fetch', '-q', '--depth', '1', remote, 'gh-pages'], token);
      git(work, ['checkout', '-q', '-B', 'gh-pages', 'FETCH_HEAD']);
      const r = await run(work);
      git(work, ['add', '-A']);
      if (spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: work }).status === 0)
        return { target: `pages:${t.where}`, ...r };
      const who = ['-c', 'user.name=PlayBlocks', '-c', 'user.email=playblocks@users.noreply.github.com'];
      git(work, [...who, 'commit', '-q', '-m', 'PlayBlocks admin: deletions and retention']);
      try {
        git(work, ['push', '-q', remote, 'HEAD:gh-pages'], token);
      } catch (e) {
        if (attempt < 4 && /rejected|fetch first|non-fast-forward/i.test((e as Error).message)) continue;
        throw e;
      }
      return { target: `pages:${t.where}`, ...r };
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
}
