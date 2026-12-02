import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineOp, type OpDef, PbError, type Registry } from '../registry/index.ts';
import { type HubAddress, readHost, serveHost, stopHost } from './host.ts';
import type { Hub } from './hub.ts';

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
    return stopHost(h, { cwd: ctx.cwd });
  },
});

const pageTags = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp'],
  effect: 'write',
} as const;

export const pagePublish = defineOp({
  name: 'page.publish',
  summary:
    'Serve a one-off page for the person (a form, a comparison, a report) from the hub; it can only call registry ops. Returns its link',
  tags: pageTags,
  host: 'session',
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'short name, used in the link' },
    file: { type: 'string', desc: 'HTML file' },
    html: { type: 'string', desc: 'HTML text (instead of --file)' },
  },
  run(i: { name: string; file?: string; html?: string }, ctx) {
    const hub = ctx.services.hub as Hub | undefined;
    const h = ctx.services.hostInfo as HubAddress | undefined;
    if (!hub || !h?.port) throw new PbError('E_STATE', 'pages are served by the local hub');
    if (!/^[\w-]{1,60}$/.test(i.name)) throw new PbError('E_INPUT', 'name: letters, digits, - and _ only');
    const html = i.file ? readFileSync(resolve(ctx.cwd, i.file), 'utf8') : i.html;
    if (!html) throw new PbError('E_INPUT', 'give --file or --html');
    const token = hub.pages.get(i.name)?.token ?? randomBytes(16).toString('hex');
    hub.pages.set(i.name, { html, token });
    return { name: i.name, url: `http://127.0.0.1:${h.port}/pages/${i.name}?pt=${token}` };
  },
});

export const pageRemove = defineOp({
  name: 'page.remove',
  summary: 'Stop serving a generated page (all pages go when the hub stops)',
  tags: pageTags,
  host: 'session',
  params: { name: { type: 'string', required: true, pos: 0 } },
  run(i: { name: string }, ctx) {
    const hub = ctx.services.hub as Hub | undefined;
    return { removed: !!hub?.pages.delete(i.name) };
  },
});

export const hostOps: OpDef[] = [hostServe, hostStop, pagePublish, pageRemove];
