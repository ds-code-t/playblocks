import { existsSync, accessSync, constants } from 'node:fs';
import { matchOp, parseArgs, toInput } from './args.ts';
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

/**
 * The broad groups of operations (field trial 2026-12-04: the full list was about 29 KB; Dan,
 * voice, 17:38, locked): `ops` shows this short index, `ops <group>` the operations in a group,
 * `ops <operation>` one operation with its parameters, and `ops --all` everything. Every
 * operation belongs to a group (a test checks it), matched by the start of its name.
 */
export const OP_GROUPS: { group: string; summary: string; ops: string[] }[] = [
  {
    group: 'page',
    summary: 'Look at and act on the open page or app: snap, find, act, wait, reveal, a dialog, views',
    ops: [
      'act',
      'find',
      'snap',
      'reveal',
      'wait',
      'dialog',
      'view',
      'open',
      'point',
      'eval',
      'overlay',
      'overlap',
    ],
  },
  {
    group: 'snapshots',
    summary: 'Stored composite snapshots: query, select, evidence, describe, frozen copies',
    ops: ['snapshot', 'select', 'evidence', 'describe', 'frozen'],
  },
  {
    group: 'pictures',
    summary: 'Screenshots and screen pictures, clips, window size and device views',
    ops: ['screenshot', 'screen', 'capture', 'clip', 'resize', 'device', 'variants'],
  },
  {
    group: 'events',
    summary: 'What happened on the page: watch, network, vitals, events, attention rules',
    ops: ['watch', 'network', 'vitals', 'events', 'attention'],
  },
  {
    group: 'sessions',
    summary: 'Browser and desktop sessions, the local host, shared control and recording',
    ops: ['session', 'host', 'control', 'record'],
  },
  {
    // Split from sessions (agent metrics F3: the group was 12 KB, larger than the whole index).
    group: 'window',
    summary: 'The Workbench window: wb.state, wb.snap, open, select, mark, layout, palette',
    ops: ['wb', 'workbench', 'palette'],
  },
  {
    group: 'collab',
    summary:
      'With the person: chat, questions, guides, tutorials, the examples gallery, scratch area, pause and the run trail',
    ops: ['chat', 'ask', 'guide', 'query', 'tutorial', 'gallery', 'scratch', 'pause', 'trail'],
  },
  {
    group: 'sentences',
    summary:
      'The step language: parse and check sentences, a line cut into its blocks, run one step, specs, blocks, categories, templates',
    ops: [
      'parse',
      'sentence',
      'phrases',
      'hints',
      'step',
      'spec',
      'check',
      'template',
      'resolve',
      'categories',
      'types',
      'code',
      'blocks',
    ],
  },
  {
    group: 'running',
    summary: 'Run tests and suites, sandboxes, demos, coverage, reports and the launch settings',
    ops: ['test', 'suite', 'sandbox', 'demo', 'coverage', 'report', 'launch'],
  },
  {
    // Split from running (agent metrics F3: the group was 13.8 KB).
    group: 'setup',
    summary:
      'Set-up and health: init, config, settings, Playwright config, upgrade, doctor, MCP, agents guide',
    ops: ['init', 'config', 'settings', 'pwconfig', 'upgrade', 'doctor', 'projects', 'mcp', 'agents'],
  },
  {
    group: 'profiles',
    summary: 'Profiles: includes, locale, clashes',
    ops: ['profile'],
  },
  {
    group: 'definitions',
    summary: "A profile's definitions, by kind",
    ops: ['defs'],
  },
  {
    group: 'records',
    summary:
      'What runs left behind: records, logs, failures and their diagnosis, triage, the project library',
    ops: [
      'records',
      'runs',
      'triage',
      'diagnose',
      'logs',
      'library',
      'entities',
      'bookmark',
      'xref',
      'export',
    ],
  },
  {
    group: 'look',
    summary:
      'Look for anything: search (find anywhere, narrow, exact), the log ladder (summary, tree, find, get, deep, patterns), pictures, signals, analysis',
    ops: ['search', 'log', 'shots', 'signals', 'failures', 'index', 'analyze', 'visual'],
  },
  {
    group: 'dashboard',
    summary: 'The dashboard: search runs, build or serve it, publish pages',
    ops: ['dashboard', 'page', 'admin'],
  },
  {
    group: 'data',
    summary:
      'Data files and keys, flows, values made from requests, reserved values, the project tree, value types',
    ops: [
      'data',
      'keys',
      'make',
      'fields',
      'flows',
      'reserved',
      'targets',
      'delta',
      'payload',
      'project',
      'valuetypes',
    ],
  },
  {
    group: 'calls',
    summary: 'Service calls and the services list',
    ops: ['call', 'calls', 'services'],
  },
  {
    group: 'machines',
    summary:
      'Remote machines: the list, pausing, benching, picking one for a need, the installer, the desktop scan',
    ops: ['machines', 'machine', 'desktop'],
  },
  { group: 'audit', summary: 'Lighthouse audits of pages and blocks', ops: ['audit'] },
  {
    group: 'devtools',
    summary:
      'Chrome DevTools on the live page: commands, subscriptions, network rules, logpoints and a heap summary',
    ops: ['cdp', 'state', 'net', 'perf', 'emulate', 'styles', 'listeners', 'ax', 'logpoint', 'mem'],
  },
  { group: 'trials', summary: 'Agent field trials: start, stop, report, compare', ops: ['trial'] },
  {
    group: 'grammar',
    summary: 'The grammar: prove it, look a word up, read a line, list the templates and words',
    ops: ['grammar'],
  },
  {
    group: 'tools',
    summary: 'This index, running any operation by name, and running several in one call',
    ops: ['ops', 'run', 'batch'],
  },
];

/** The group an operation belongs to, by the first word of its name. */
export function groupOf(op: string): string | undefined {
  const first = op.split('.')[0];
  return OP_GROUPS.find((g) => g.ops.includes(first))?.group;
}

export const opsList = defineOp({
  name: 'ops',
  summary: 'The operations: a short index of groups; a group, an operation (with its parameters), or --all',
  tags: tags({ input: ['human', 'control'], view: ['human', 'full'] }),
  params: {
    prefix: {
      type: 'string',
      pos: 0,
      desc: 'a group (page, sessions, …), an operation for its parameters, or the start of operation names',
    },
    all: { type: 'boolean', desc: 'every operation, not the index' },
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
      return OP_GROUPS.map((g) => {
        const ops = listed.filter((op) => groupOf(op.name) === g.group);
        return { group: g.group, summary: g.summary, count: ops.length };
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
    if (prefix && OP_GROUPS.some((g) => g.group === prefix))
      return listed.filter((op) => groupOf(op.name) === prefix).map((op) => item(op));
    return listed
      .filter((op) => !prefix || op.name.startsWith(prefix))
      .map((op) => item(op, op.name === prefix));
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
      throw new PbError(env.err!.code, env.err!.msg, {
        possibleCause: env.err!.cause,
        candidates: env.err!.candidates,
      });
    return env.items;
  },
});

/** How many entries one batch call accepts (the cap; a longer list is refused). */
export const BATCH_MAX = 32;

export const batch = defineOp({
  name: 'batch',
  summary:
    'Run an ordered list of operations on the same session and return one result per entry. Stops on the first error unless --onError continue. A nested batch is refused',
  tags: tags({ input: ['human', 'control'], view: ['human', 'full'], effect: 'write' }),
  host: 'session',
  params: {
    entries: {
      type: 'json',
      required: true,
      pos: 0,
      desc: 'ordered list of {op, input}, or of CLI word lists such as ["step", "click the \\"Save\\" Button", "--diff"]',
    },
    onError: {
      type: 'string',
      enum: ['stop', 'continue'],
      default: 'stop',
      desc: 'stop on the first error (default) or continue',
    },
    max: { type: 'number', default: BATCH_MAX, desc: 'cap on the number of entries' },
    budget: { type: 'number', desc: 'stop once the combined reply reaches this many bytes' },
  },
  async run(
    i: {
      entries: ({ op?: string; input?: Record<string, unknown> } | string[])[];
      onError: 'stop' | 'continue';
      max: number;
      budget?: number;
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
      const env = await invoke(reg, e.op!, e.input ?? {}, {
        surface,
        mode: ctx.mode,
        verbose: ctx.verbose,
        cwd: ctx.cwd,
        services: ctx.services,
        signal: ctx.signal,
        actor: ctx.actor,
        progress: ctx.progress,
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

export const ops: OpDef[] = [opsList, runOp, batch, doctor, coverageOp, ...guideOps];
