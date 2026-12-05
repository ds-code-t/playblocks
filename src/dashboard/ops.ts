import { entitiesOp } from './entities.ts';
import { servicesOps } from './services.ts';
import { triageOp } from './triage.ts';
import { join, relative, resolve } from 'node:path';
import { resultsDir } from '../record-tools/index.ts';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { overlapOp, queryOp, stepsOp, xrefOp } from './query.ts';
import { publishRecords } from './publish.ts';
import { buildSite, serveDashboard } from './site.ts';

/** Where the static dashboard is built and served from, inside the project. */
export const DASHBOARD_DIR = '.playblocks/dashboard';

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' } as const;

export const buildOp = defineOp({
  name: 'dashboard.build',
  summary: 'Build the static dashboard (app plus index.db) from run records',
  tags,
  // One fixed folder inside .playblocks, its path always given (field trial 2026-12-04; Dan, voice,
  // 17:41, locked). With no runs yet it is still built, and says so.
  params: { out: { type: 'string', default: DASHBOARD_DIR, desc: 'output folder' } },
  async run(i: { out: string }, ctx) {
    const r = await buildSite(resultsDir(ctx.cwd), resolve(ctx.cwd, i.out));
    const page = join(r.out, 'index.html');
    process.stderr.write(`PlayBlocks dashboard: ${page}${r.runs ? '' : ' (no runs yet)'}\n`);
    return { ...r, out: relative(ctx.cwd, r.out) || '.', file: relative(ctx.cwd, r.file), page };
  },
});

export const publishOp = defineOp({
  name: 'dashboard.publish',
  summary:
    'Add run records to a shared dashboard and rebuild it there: --to pages:owner/repo (GitHub Pages) or folder:path',
  tags,
  // Off until switched on (Dan, 2026-12-05 01:59, locked): nothing is published without a target,
  // and there is never a default one (10:18). Each publish adds to what the target holds (10:27).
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
        fix: 'dashboard publish --to pages:owner/repo (or folder:path), or set PLAYBLOCKS_PUBLISH_TO',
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

export const openOp = defineOp({
  name: 'dashboard',
  summary:
    'The live dashboard, served by the local hub (the session host or the Workbench); returns its link',
  tags: { ...tags, effect: 'read' },
  host: 'session',
  run(_i, ctx) {
    const h = ctx.services.hostInfo as { port: number; token: string } | undefined;
    if (!h?.port)
      throw new PbError('E_STATE', 'the dashboard is served by the session host', {
        fix: 'run: playblocks dashboard',
      });
    return { url: `http://127.0.0.1:${h.port}/dashboard/?t=${h.token}` };
  },
});

export const serveOp = defineOp({
  name: 'dashboard.serve',
  summary:
    'Serve the dashboard on its own (a static preview, as on GitHub Pages), with polling for new records',
  tags: { ...tags, on: ['cli'] },
  params: {
    port: { type: 'number', default: 4173 },
    out: { type: 'string', default: DASHBOARD_DIR },
  },
  async run(i: { port: number; out: string }, ctx) {
    const d = await serveDashboard({
      resultsDir: resultsDir(ctx.cwd),
      outDir: join(ctx.cwd, i.out),
      port: i.port,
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
  ...servicesOps,
];
