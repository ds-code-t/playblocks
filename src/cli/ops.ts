import { existsSync, accessSync, constants } from 'node:fs';
import { matchOp, parseArgs, toInput } from './args.ts';
import { guideOps } from './agentguide.ts';
import { coverageOp } from './coverage.ts';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import {
  defineOp,
  invoke,
  OP_GROUPS,
  type OpDef,
  type OpTags,
  PbError,
  type Registry,
  SURFACES,
  type Surface,
  tagString,
} from '../registry/index.ts';

const CLI_TAGS = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const tags = (t: Partial<OpTags> = {}): OpTags => ({ ...CLI_TAGS, ...t });

const opsList = defineOp({
  name: 'ops',
  group: 'tools',
  guide: {
    layer: 'index',
    rank: 1,
    next: "`ops <group>` for one group, or `ops <name>` for one operation's parameters; then that call, or `batch` when you already know several",
  },
  listed: { on: 'core' },
  summary: 'The operations: a short index of groups; a group, an operation (with its parameters), or --all',
  tags: tags({ input: ['human', 'control'], view: ['human', 'full'] }),
  params: {
    prefix: {
      type: 'string',
      pos: 0,
      desc: 'a group (page, sessions, …), an operation for its parameters, or the start of operation names',
    },
    all: { type: 'boolean', desc: 'every operation, one line each, not the index' },
    for: {
      type: 'string',
      desc: 'list for another surface: agent, agent-human, mcp, mcp-human, gui, gui-human, library',
    },
  },
  run(i: { prefix?: string; all?: boolean; for?: string }, ctx) {
    const reg = ctx.services.registry as Registry;
    const caller = ctx.services.surface as Surface | undefined;
    const target = i.for
      ? (Object.values(SURFACES) as Surface[]).find((s) => s.name === i.for)
      : (caller ?? SURFACES.agent);
    if (!target) throw new PbError('E_INPUT', `unknown surface "${i.for}"`);
    const listed = reg.list(target);
    const item = (op: OpDef, params = false) => {
      const it: Record<string, unknown> = { op: op.name, tags: tagString(op), summary: op.summary };
      if ((params || ctx.verbose) && op.params) it.params = op.params;
      return it;
    };
    if (!i.prefix && !i.all)
      return (Object.entries(OP_GROUPS) as [string, string][])
        .map(([group, summary]) => {
          const ops = listed.filter((op) => op.group === group);
          return { group, summary, count: ops.length };
        })
        .filter((g) => g.count > 0)
        .concat([
          {
            group: '(how to read on)',
            summary:
              'ops <group> lists a group; ops <operation> shows its parameters; ops --all lists everything',
            count: listed.length,
          },
        ]);
    const prefix = i.prefix?.replace(/ /g, '.');
    if (prefix && prefix in OP_GROUPS)
      return listed.filter((op) => op.group === prefix).map((op) => item(op));
    return listed
      .filter((op) => !prefix || op.name.startsWith(prefix))
      .map((op) => item(op, op.name === prefix));
  },
});

const runOp = defineOp({
  name: 'run',
  group: 'tools',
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
      mode: ctx.asked,
      verbose: ctx.verbose,
      cwd: ctx.cwd,
      services: ctx.services,
    });
    if (!env.ok)
      throw new PbError(env.err!.code, env.err!.msg, {
        possibleCause: env.err!.cause,
        candidates: env.err!.candidates,
      });
    return env.items;
  },
});

/** How many entries one batch call accepts (the cap; a longer list is refused). */
const BATCH_MAX = 32;

export const batch = defineOp({
  name: 'batch',
  group: 'tools',
  guide: {
    layer: 'control',
    rank: 3,
    next: 'the `attention` pointers on the reply, if any (a pointer is not an instruction)',
  },
  listed: { on: 'core', rank: 8, says: 'runs several calls in one' },
  summary:
    'Run an ordered list of operations on the same session and return one result per entry. Stops on the first error unless --onError continue. A nested batch is refused',
  tags: tags({ input: ['human', 'control'], view: ['human', 'full'], effect: 'write' }),
  host: 'session',
  params: {
    entries: {
      type: 'json',
      required: true,
      pos: 0,
      desc: 'ordered list of {op, input}, or of CLI word lists such as ["step", "click the \\"Save\\" Button", "--timeout", "8000"]',
    },
    onError: {
      type: 'string',
      enum: ['stop', 'continue'],
      default: 'stop',
      desc: 'stop on the first error (default) or continue',
    },
    max: { type: 'number', default: BATCH_MAX, desc: 'cap on the number of entries' },
    budget: { type: 'number', desc: 'stop once the combined reply reaches this many bytes' },
    profile: {
      type: 'json',
      desc: 'settings for each entry that takes a profile (step, act) and gives none of its own, e.g. {"timeline":"dense"}',
    },
  },
  async run(
    i: {
      entries: ({ op?: string; input?: Record<string, unknown> } | string[])[];
      onError: 'stop' | 'continue';
      max: number;
      budget?: number;
      profile?: Record<string, unknown>;
    },
    ctx,
  ) {
    const reg = ctx.services.registry as Registry | undefined;
    if (!reg) throw new PbError('E_STATE', 'batch has no registry');
    if (!Array.isArray(i.entries))
      throw new PbError('E_INPUT', 'entries must be a list of {op, input} or of CLI word lists');
    // A CLI word list is read by the CLI's own parser, so an entry is written as it would be typed.
    const list = i.entries.map((e): { op?: string; input?: Record<string, unknown> } => {
      if (!Array.isArray(e)) return e;
      const words = parseArgs(e.map(String)).words;
      const m = matchOp(words, (n) => reg.has(n));
      if (!m)
        throw new PbError('E_INPUT', `no operation in ${JSON.stringify(e)}`, {
          possibleCause: 'the first words may not name an operation (ops lists them)',
        });
      const params = reg.get(m.name).params ?? {};
      return { op: m.name, input: toInput(params, m.rest, parseArgs(e.map(String), params).flags) };
    });
    const cap = i.max ?? BATCH_MAX;
    if (list.length > cap)
      throw new PbError('E_INPUT', `batch accepts at most ${cap} entries`, {
        possibleCause:
          'the list may be longer than one batch can take; split it into more than one batch call',
      });
    if (list.some((e) => e?.op === 'batch'))
      throw new PbError('E_INPUT', 'nested batch is refused', {
        possibleCause: 'the inner operations may belong in this batch instead of a batch inside a batch',
      });
    for (const e of list)
      if (!e || typeof e.op !== 'string') throw new PbError('E_INPUT', 'each entry needs an op name');
    const surface = (ctx.services.surface as Surface) ?? SURFACES.agent;
    const out: { op: string; ok: boolean; ms: number; items?: unknown[]; err?: unknown }[] = [];
    for (const [n, e] of list.entries()) {
      ctx.progress?.({ progress: n + 1, total: list.length, message: e.op });
      if (ctx.signal?.aborted) throw new PbError('E_STATE', 'the call was cancelled (the client went away)');
      // The batch's own profile is each entry's that takes one and gives none of its own.
      const input =
        i.profile && reg.has(e.op!) && reg.get(e.op!).params?.profile && e.input?.profile === undefined
          ? { ...(e.input ?? {}), profile: i.profile }
          : (e.input ?? {});
      const env = await invoke(reg, e.op!, input, {
        surface,
        mode: ctx.asked,
        verbose: ctx.verbose,
        cwd: ctx.cwd,
        services: ctx.services,
        signal: ctx.signal,
        actor: ctx.actor,
        progress: ctx.progress,
        more: ctx.more || n < list.length - 1,
      });
      out.push({
        op: env.op,
        ok: env.ok,
        ms: env.ms,
        ...(env.items ? { items: env.items } : {}),
        ...(env.err ? { err: env.err } : {}),
      });
      if (!env.ok && i.onError !== 'continue') break;
      if (i.budget !== undefined && JSON.stringify(out).length > i.budget) {
        out.push({ op: 'batch', ok: true, ms: 0, items: [`stopped: budget ${i.budget}`] });
        break;
      }
    }
    return out;
  },
});

const SUPPORTED_PLAYWRIGHT = { min: [1, 50], below: [2, 0] } as const;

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

const doctor = defineOp({
  name: 'doctor',
  group: 'setup',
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

export const ops: OpDef[] = [opsList, runOp, batch, doctor, coverageOp, ...guideOps];
