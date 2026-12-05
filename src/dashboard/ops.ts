import { entitiesOp } from './entities.ts';
import { servicesOps } from './services.ts';
import { triageOp } from './triage.ts';
import { join, relative, resolve } from 'node:path';
import { resultsDir } from '../record-tools/index.ts';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { overlapOp, queryOp, stepsOp, xrefOp } from './query.ts';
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
