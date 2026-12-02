import { defineOp, type OpDef, PbError, type Registry } from '../registry/index.ts';
import { readHost, serveHost } from './host.ts';

const tags = { input: ['control'], view: ['full'], on: ['cli'], effect: 'write' } as const;

export const hostServe = defineOp({
  name: 'host.serve',
  summary: 'Run the local session host in this terminal (the CLI starts one on demand)',
  tags,
  params: { port: { type: 'number', default: 0 } },
  async run(i: { port: number }, ctx) {
    const load = ctx.services.loadRegistry as (() => Promise<Registry>) | undefined;
    const reg = load ? await load() : (ctx.services.registry as Registry);
    return serveHost(reg, ctx.cwd, i.port);
  },
});

export const hostStop = defineOp({
  name: 'host.stop',
  summary: 'Stop the local session host and its sessions',
  tags,
  run(_i, ctx) {
    const h = readHost(ctx.cwd);
    if (!h) throw new PbError('E_STATE', 'no session host is running here');
    try {
      process.kill(h.pid, 'SIGTERM');
    } catch {
      throw new PbError('E_STATE', `host process ${h.pid} is gone`);
    }
    return { stopped: h.pid };
  },
});

export const hostOps: OpDef[] = [hostServe, hostStop];
