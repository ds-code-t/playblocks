import { join, relative, resolve } from 'node:path';
import { resultsDir } from '../record-tools/index.ts';
import { defineOp, type OpDef } from '../registry/index.ts';
import { buildSite, serveDashboard } from './site.ts';

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' } as const;

export const buildOp = defineOp({
  name: 'dashboard.build',
  summary: 'Build the static dashboard (app plus index.db) from run records',
  tags,
  params: { out: { type: 'string', default: 'playblocks-dashboard', desc: 'output folder' } },
  async run(i: { out: string }, ctx) {
    const r = await buildSite(resultsDir(ctx.cwd), resolve(ctx.cwd, i.out));
    return { ...r, out: relative(ctx.cwd, r.out) || '.', file: relative(ctx.cwd, r.file) };
  },
});

export const serveOp = defineOp({
  name: 'dashboard',
  summary: 'Serve the dashboard locally with live updates as records arrive',
  tags: { ...tags, on: ['cli'] },
  params: {
    port: { type: 'number', default: 4173 },
    out: { type: 'string', default: '.playblocks/dashboard' },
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

export const ops: OpDef[] = [buildOp, serveOp];
