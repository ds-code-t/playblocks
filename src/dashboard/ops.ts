import { type Ask, entityLinks, entityList, entityOf } from './entities.ts';
import { servicesOps } from './services.ts';
import { triageOp } from './triage.ts';
import { join, relative, resolve } from 'node:path';
import { resultsDir } from '../record-tools/index.ts';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { openIndex, overlapOp, queryOp, stepsOp, xrefOp } from './query.ts';
import { deletionPrUrl, readRetention, RETENTION_FILE, writeRequest } from './admin.ts';
import { applyPublished, publishRecords } from './publish.ts';
import { buildSite, serveDashboard } from './site.ts';
import { similarOp } from './similar.ts';

/** Where the static dashboard is built and served from, inside the project. */
export const DASHBOARD_DIR = '.playblocks/dashboard';

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' } as const;

export const buildOp = defineOp({
  name: 'dashboard.build',
  group: 'dashboard',
  summary: 'Build the static dashboard (app plus index.db) from run records',
  tags,
  // One fixed folder inside .playblocks, its path always given. With no runs yet it is still built, and
  // says so.
  params: { out: { type: 'string', default: DASHBOARD_DIR, desc: 'output folder' } },
  async run(i: { out: string }, ctx) {
    const r = await buildSite(resultsDir(ctx.cwd), resolve(ctx.cwd, i.out));
    const page = join(r.out, 'index.html');
    process.stderr.write(`PlayBlocks dashboard: ${page}${r.runs ? '' : ' (no runs yet)'}\n`);
    return { ...r, out: relative(ctx.cwd, r.out) || '.', file: relative(ctx.cwd, r.file), page };
  },
});

const entitiesOp = defineOp({
  name: 'entities',
  group: 'records',
  summary:
    'Business entities the tests worked with (account=ACC-1), the most often failing first: runs, failed runs, tests, last seen; --of kind=id shows everything linked to one',
  tags: { ...tags, effect: 'read' },
  params: {
    of: { type: 'string', pos: 0, desc: 'one entity: kind=id (or just the id)' },
    kind: { type: 'string', desc: 'only this kind' },
    max: { type: 'number', default: 100 },
  },
  async run(i: { of?: string; kind?: string; max: number }, ctx) {
    const db = await openIndex(ctx);
    const ask: Ask = (sql, args = []) => db.prepare(sql).all(...args);
    try {
      if (!i.of) return entityList(ask, { kind: i.kind, max: i.max });
      const one = entityLinks(ask, entityOf(i.of));
      if (!one) throw new PbError('E_NOT_FOUND', `no run used ${i.of}`);
      return one;
    } finally {
      db.close();
    }
  },
});

const publishOp = defineOp({
  name: 'dashboard.publish',
  group: 'dashboard',
  summary:
    'Add run records to a shared dashboard and rebuild it there: --to pages:owner/repo (GitHub Pages) or folder:path',
  tags,
  // Off until switched on: nothing is published without a target,
  // and there is never a default one. Each publish adds to what the target holds.
  // The token is read by name from the environment, never from the project.
  params: {
    to: {
      type: 'string',
      desc: 'pages:owner/repo or folder:path; or PLAYBLOCKS_PUBLISH_TO',
    },
    token: {
      type: 'string',
      desc: 'the name of the environment variable that holds the token (default GITHUB_TOKEN)',
    },
    launch: { type: 'string', desc: 'only this launch (comma-separated ids); default every local one' },
    keepDays: { type: 'number', desc: 'retention of the published set, in days (default 3)' },
    keepSize: { type: 'string', desc: 'retention of the published set by size (default 2GB)' },
    dryRun: { type: 'boolean', desc: 'say what would be published, publish nothing' },
  },
  async run(
    i: {
      to?: string;
      token?: string;
      launch?: string;
      keepDays?: number;
      keepSize?: string;
      dryRun?: boolean;
    },
    ctx,
  ) {
    const to = i.to ?? process.env.PLAYBLOCKS_PUBLISH_TO;
    if (!to)
      throw new PbError('E_INPUT', 'publishing is off: no target', {
        possibleCause:
          'no target may be set (dashboard publish --to pages:owner/repo or folder:path, or PLAYBLOCKS_PUBLISH_TO)',
      });
    return publishRecords(resultsDir(ctx.cwd), to, {
      cwd: ctx.cwd,
      tokenVar: i.token,
      dryRun: i.dryRun,
      launches: i.launch ? i.launch.split(',').map((x) => x.trim()) : undefined,
      keepDays: i.keepDays,
      keepSize: i.keepSize,
    });
  },
});

const openOp = defineOp({
  name: 'dashboard',
  group: 'dashboard',
  summary:
    'The live dashboard, served by the local hub (the session host or the Workbench); returns its link',
  tags: { ...tags, effect: 'read' },
  host: 'session',
  run(_i, ctx) {
    const h = ctx.services.hostInfo as { port: number; token: string } | undefined;
    if (!h?.port)
      throw new PbError('E_STATE', 'the dashboard is served by the session host', {
        possibleCause: 'no session host may be running here (playblocks dashboard starts one)',
      });
    return { url: `http://127.0.0.1:${h.port}/dashboard/?t=${h.token}` };
  },
});

const serveOp = defineOp({
  name: 'dashboard.serve',
  group: 'dashboard',
  summary:
    'Serve the dashboard on its own (a static preview, as on GitHub Pages), with polling for new records; with --live, an always-on server that takes live events from tests',
  tags: { ...tags, on: ['cli'] },
  params: {
    port: { type: 'number', default: 4173 },
    out: { type: 'string', default: DASHBOARD_DIR },
    live: {
      type: 'boolean',
      desc: "take live events from tests (their blocks' liveReport setting) and show them on the Live page",
    },
    host: {
      type: 'string',
      desc: 'the address to listen on (127.0.0.1 unless given); beyond this computer it needs PLAYBLOCKS_LIVE_TOKEN',
    },
  },
  async run(i: { port: number; out: string; live?: boolean; host?: string }, ctx) {
    // Opening the dashboard is one of the clean-up triggers.
    const { cleanUp } = await import('../records/index.ts');
    try {
      cleanUp(ctx.cwd, resultsDir(ctx.cwd), 'dashboard');
    } catch (e) {
      process.stderr.write(`old run records were not cleaned up: ${(e as Error).message}\n`);
    }
    const d = await serveDashboard({
      resultsDir: resultsDir(ctx.cwd),
      outDir: join(ctx.cwd, i.out),
      port: i.port,
      ...(i.live ? { live: true } : {}),
      ...(i.host ? { host: i.host } : {}),
      ...(process.env.PLAYBLOCKS_LIVE_TOKEN ? { token: process.env.PLAYBLOCKS_LIVE_TOKEN } : {}),
    });
    process.stderr.write(`PlayBlocks dashboard: ${d.url}\n`);
    await new Promise<void>((r) => {
      process.once('SIGINT', () => r());
      process.once('SIGTERM', () => r());
    });
    d.stop();
    return { url: d.url, stopped: true };
  },
});

export const ops: OpDef[] = [
  buildOp,
  publishOp,
  openOp,
  serveOp,
  queryOp,
  stepsOp,
  xrefOp,
  overlapOp,
  triageOp,
  entitiesOp,
  similarOp,
  ...servicesOps,
];

const list = (s?: string) =>
  s
    ? s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
    : undefined;

export const adminRequestOp = defineOp({
  name: 'admin.request',
  group: 'dashboard',
  summary:
    'Write a deletion request into pb_settings/deletions/ (commit it through a pull request; a workflow applies it once merged)',
  tags,
  params: {
    launches: { type: 'string', desc: 'launch ids to delete, comma-separated' },
    entries: { type: 'string', desc: 'ledger entry ids to delete, comma-separated' },
    clear: { type: 'string', desc: 'dashboard, ledger, or both: clear a whole store' },
    reason: { type: 'string', desc: 'why (shown in the pull request)' },
    repo: {
      type: 'string',
      desc: 'owner/repo: also give the GitHub page that proposes it as a pull request',
    },
  },
  async run(i: { launches?: string; entries?: string; clear?: string; reason?: string; repo?: string }, ctx) {
    const req = {
      ...(i.reason ? { reason: i.reason } : {}),
      ...(list(i.launches) ? { launches: list(i.launches) } : {}),
      ...(list(i.entries) ? { entries: list(i.entries) } : {}),
      ...(list(i.clear) ? { clear: list(i.clear) as ('dashboard' | 'ledger')[] } : {}),
    };
    if (!req.launches && !req.entries && !req.clear)
      throw new PbError('E_INPUT', 'nothing to delete', {
        possibleCause: 'what to delete may be missing (--launches, --entries or --clear)',
      });
    const file = writeRequest(ctx.cwd, req);
    return { file: relative(ctx.cwd, file), ...(i.repo ? { pullRequest: deletionPrUrl(i.repo, req) } : {}) };
  },
});

export const adminApplyOp = defineOp({
  name: 'admin.apply',
  group: 'dashboard',
  summary:
    'Apply the deletion requests and the retention on main to a published dashboard (the workflow runs this after a merge)',
  tags,
  params: {
    to: { type: 'string', required: true, desc: 'pages:owner/repo or folder:path' },
    token: { type: 'string', desc: 'the environment variable with the token (default GITHUB_TOKEN)' },
    dryRun: { type: 'boolean', desc: 'say what would go, change nothing' },
  },
  async run(i: { to: string; token?: string; dryRun?: boolean }, ctx) {
    return applyPublished(ctx.cwd, i.to, { tokenVar: i.token, dryRun: i.dryRun });
  },
});

export const adminRetentionOp = defineOp({
  name: 'admin.retention',
  group: 'dashboard',
  summary: 'Show the retention of each store, from pb_settings/retention.json on main (or the defaults)',
  tags: { ...tags, effect: 'read' },
  params: {},
  async run(_i: Record<string, never>, ctx) {
    return { file: RETENTION_FILE, ...readRetention(ctx.cwd) };
  },
});

ops.push(adminRequestOp, adminApplyOp, adminRetentionOp);
