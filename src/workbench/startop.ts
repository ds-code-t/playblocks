import { keepHubAlive } from '../agent/index.ts';
import { defineOp, type OpDef, type Registry } from '../registry/index.ts';
import { startWorkbench } from './server.ts';
import { openWindow } from './window.ts';

export const workbenchOp = defineOp({
  name: 'workbench',
  summary: 'Start the Workbench GUI in a browser tab (also the session host for CLI calls)',
  tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'write' },
  params: {
    port: { type: 'number', default: 0 },
    human: { type: 'boolean', desc: 'limit the GUI to human mode' },
    open: { type: 'boolean', default: true, desc: 'open the Workbench window' },
    window: {
      type: 'string',
      enum: ['app', 'tab'],
      default: 'app',
      desc: 'app: a Chrome or Edge app window (no tabs or address bar); tab: a normal browser tab',
    },
  },
  async run(i: { port: number; human?: boolean; open: boolean; window: 'app' | 'tab' }, ctx) {
    const load = ctx.services.loadRegistry as () => Promise<Registry>;
    keepHubAlive(ctx.cwd);
    const wb = await startWorkbench({ cwd: ctx.cwd, registry: await load(), port: i.port, human: i.human });
    process.stderr.write(`PlayBlocks Workbench: ${wb.url}\n`);
    if (i.open) await openWindow(wb.url, ctx.cwd, i.window);
    // Runs until Ctrl+C, a signal, or `playblocks host stop` (POST /stop with the token, which also
    // works on Windows, where a signal ends the process before the session browsers are closed).
    let onSignal = (): void => {};
    const signalled = new Promise<void>((r) => {
      onSignal = () => r();
    });
    process.once('SIGINT', onSignal);
    process.once('SIGTERM', onSignal);
    await Promise.race([signalled, wb.stopped]);
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
    await wb.stop();
    return { url: wb.url, stopped: true };
  },
});

export const startOps: OpDef[] = [workbenchOp];
