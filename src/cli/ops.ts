import { existsSync, accessSync, constants } from 'node:fs';
import { guideOps } from './agentguide.ts';
import { coverageOp } from './coverage.ts';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import {
  defineOp,
  invoke,
  type OpDef,
  PbError,
  type Registry,
  SURFACES,
  type Surface,
  tagString,
} from '../registry/index.ts';

const CLI_TAGS = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const tags = (t: Partial<OpDef['tags']> = {}): OpDef['tags'] => ({ ...CLI_TAGS, ...t });

export const opsList = defineOp({
  name: 'ops',
  summary: 'List operations with their tags',
  tags: tags({ input: ['human', 'control'], view: ['human', 'full'] }),
  params: {
    prefix: { type: 'string', pos: 0, desc: 'only ops starting with this' },
    for: {
      type: 'string',
      desc: 'list for another surface: agent, agent-human, mcp, mcp-human, gui, gui-human, library',
    },
  },
  run(i: { prefix?: string; for?: string }, ctx) {
    const reg = ctx.services.registry as Registry;
    const caller = ctx.services.surface as Surface | undefined;
    const target = i.for
      ? (Object.values(SURFACES) as Surface[]).find((s) => s.name === i.for)
      : (caller ?? SURFACES.agent);
    if (!target) throw new PbError('E_INPUT', `unknown surface "${i.for}"`);
    const prefix = i.prefix?.replace(/ /g, '.');
    return reg
      .list(target)
      .filter((op) => !prefix || op.name.startsWith(prefix))
      .map((op) => {
        const item: Record<string, unknown> = { op: op.name, tags: tagString(op), summary: op.summary };
        if (ctx.verbose && op.params) item.params = op.params;
        return item;
      });
  },
});

export const runOp = defineOp({
  name: 'run',
  summary: 'Run an operation by name with JSON input',
  tags: tags({ input: ['human', 'control'], view: ['human', 'full'], effect: 'write' }),
  params: {
    op: { type: 'string', required: true, pos: 0 },
    input: { type: 'json', desc: 'JSON object of parameters', default: {} },
  },
  async run(i: { op: string; input: Record<string, unknown> }, ctx) {
    const reg = ctx.services.registry as Registry;
    const env = await invoke(reg, i.op, i.input ?? {}, {
      surface: (ctx.services.surface as Surface) ?? SURFACES.agent,
      mode: ctx.mode,
      verbose: ctx.verbose,
      cwd: ctx.cwd,
      services: ctx.services,
    });
    if (!env.ok)
      throw new PbError(env.err!.code, env.err!.msg, { fix: env.err!.fix, candidates: env.err!.candidates });
    return env.items;
  },
});

export const SUPPORTED_PLAYWRIGHT = { min: [1, 50], below: [2, 0] } as const;

export function playwrightInRange(version: string): boolean {
  const [maj, min] = version.split('.').map(Number);
  const { min: lo, below: hi } = SUPPORTED_PLAYWRIGHT;
  return (maj > lo[0] || (maj === lo[0] && min >= lo[1])) && maj < hi[0];
}

function findPlaywright(cwd: string): { version: string; dir: string } | null {
  for (const base of [join(cwd, 'package.json'), import.meta.filename]) {
    try {
      const req = createRequire(base);
      const pkg = req.resolve('@playwright/test/package.json');
      return { version: req(pkg).version as string, dir: pkg };
    } catch {}
  }
  return null;
}

export const doctor = defineOp({
  name: 'doctor',
  summary: 'Check Node, Playwright, browsers and the working directory',
  tags: tags(),
  async run(_i, ctx) {
    const checks: { check: string; ok: boolean; detail: string; fix?: string }[] = [];
    const [maj, min] = process.versions.node.split('.').map(Number);
    checks.push({
      check: 'node',
      ok: maj > 22 || (maj === 22 && min >= 18),
      detail: process.versions.node,
      fix: 'install Node 22.18 or later',
    });
    const pw = findPlaywright(ctx.cwd);
    checks.push({
      check: 'playwright',
      ok: !!pw && playwrightInRange(pw.version),
      detail: pw ? pw.version : 'not installed',
      fix: 'npm install -D @playwright/test',
    });
    const { detectBrowsers } = await import('../config/index.ts');
    const browsers = detectBrowsers();
    checks.push({
      check: 'browser',
      ok: browsers.length > 0,
      detail: browsers.map((b) => b.channel).join(',') || 'none found',
      fix: 'install Chrome or Edge, or run: npx playwright install chromium',
    });
    let writable = true;
    try {
      accessSync(ctx.cwd, constants.W_OK);
    } catch {
      writable = false;
    }
    checks.push({
      check: 'cwd',
      ok: writable && existsSync(ctx.cwd),
      detail: ctx.cwd,
      fix: 'run from a writable folder',
    });
    return checks.map((c) => (c.ok ? { check: c.check, ok: true, detail: c.detail } : c));
  },
});

export const ops: OpDef[] = [opsList, runOp, doctor, coverageOp, ...guideOps];
