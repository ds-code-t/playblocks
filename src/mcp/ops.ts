import type { InvokeRequest } from '../agent/index.ts';
import { defineOp, type OpDef, type Registry } from '../registry/index.ts';
import { serveMcp } from './server.ts';

const mcpServe = defineOp({
  name: 'mcp',
  group: 'setup',
  summary:
    "Run the MCP server on stdio (--human limits it to human-mode tools; --person also makes its input the person's own, for an agent playing the person in a trial). It joins the running hub (Workbench or session host) or becomes the hub itself",
  tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'write' },
  params: {
    human: { type: 'boolean' },
    person: { type: 'boolean', desc: 'act as the person (human-mode tools; input not marked as the agent)' },
    tools: {
      type: 'string',
      enum: ['core', 'all'],
      desc: 'core (default): the most used tools plus op, which runs any other; all: every operation as its own tool',
    },
  },
  async run(i: { human?: boolean; person?: boolean; tools?: 'core' | 'all' }, ctx) {
    const load = ctx.services.loadRegistry as () => Promise<Registry>;
    const registry = await load();
    const agent = await import('../agent/index.ts');
    const existing = agent.readHost(ctx.cwd);
    if (existing && (await agent.probeHost(existing)) === 'ours') {
      // One hub: session ops go to the Workbench or session host that already runs here,
      // so the person, the CLI, and this MCP client share the same sessions and events.
      await serveMcp({
        registry,
        human: i.human,
        person: i.person,
        ...(i.tools ? { tools: i.tools } : {}),
        cwd: ctx.cwd,
        services: { loadRegistry: load, hostInfo: existing },
        forward: (op, input, opts, extra) =>
          agent.forward(existing, { op, input, opts: opts as InvokeRequest['opts'] }, extra),
      });
      return { stopped: true, joined: existing.port };
    }
    // No hub yet: this process is the hub for as long as the MCP client is connected.
    const hub = new agent.Hub();
    const sessions = new agent.SessionManager(ctx.cwd);
    const host = agent.createHost(registry, {
      cwd: ctx.cwd,
      sessions,
      hub,
      mounts: agent.hubMounts(ctx.cwd, hub),
      services: { loadRegistry: load },
    });
    await new Promise<void>((r) => host.server.listen(0, '127.0.0.1', r));
    const info = { port: host.address.port, token: host.token, pid: process.pid, cwd: ctx.cwd, mcp: true };
    agent.writeHost(ctx.cwd, info);
    try {
      await serveMcp({
        registry,
        human: i.human,
        person: i.person,
        ...(i.tools ? { tools: i.tools } : {}),
        cwd: ctx.cwd,
        services: { sessions, hub, hostInfo: host.address, loadRegistry: load },
      });
    } finally {
      await sessions.stopAll();
      host.server.close();
      host.server.closeAllConnections();
      agent.forgetHost(ctx.cwd, info);
    }
    return { stopped: true };
  },
});

export const ops: OpDef[] = [mcpServe];
