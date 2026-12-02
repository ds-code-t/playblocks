import { defineOp, type OpDef, type Registry } from '../registry/index.ts';
import { serveMcp } from './server.ts';

export const mcpServe = defineOp({
  name: 'mcp',
  summary: 'Run the MCP server on stdio (--human limits it to human-mode tools)',
  tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'write' },
  params: { human: { type: 'boolean' } },
  async run(i: { human?: boolean }, ctx) {
    const load = ctx.services.loadRegistry as () => Promise<Registry>;
    const registry = await load();
    const { SessionManager } = await import('../agent/index.ts');
    const sessions = new SessionManager(ctx.cwd);
    try {
      await serveMcp({ registry, human: i.human, cwd: ctx.cwd, services: { sessions, loadRegistry: load } });
    } finally {
      await sessions.stopAll();
    }
    return { stopped: true };
  },
});

export const ops: OpDef[] = [mcpServe];
