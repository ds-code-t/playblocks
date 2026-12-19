import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { availableParallelism, freemem, loadavg, platform, totalmem } from 'node:os';
import { defineOp, type OpDef, PbError, raceSignal } from '../registry/index.ts';
import {
  PW_GROUPS,
  PW_OVERLAPS,
  pwOptionsCatalog,
  readPwConfig,
  removePwConfig,
  writePwConfig,
} from './pwconfig.ts';
import { defaultConfig } from './defaults.ts';
import { findProjectConfig, loadProject, showConfig } from './project.ts';
import { workbenchLaunch } from './launch.ts';
import { runTests } from './runner.ts';
import { runSuite, suiteDefinition, suiteGrep, suiteNames } from './suite.ts';

const configShow = defineOp({
  name: 'config.show',
  group: 'setup',
  summary: 'Show the merged configuration and where each value came from',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { key: { type: 'string', pos: 0, desc: 'only keys starting with this' } },
  async run(i: { key?: string }, ctx) {
    const all = await showConfig(ctx.cwd);
    return i.key ? all.filter((v) => v.key.startsWith(i.key!)) : all;
  },
});

const testRun = defineOp({
  name: 'test',
  group: 'running',
  summary: 'Run Playwright tests with the PlayBlocks defaults merged with the project config',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    files: { type: 'strings', pos: 0, desc: 'spec files or filters' },
    grep: { type: 'string' },
    project: { type: 'string' },
    headed: { type: 'boolean' },
    workers: { type: 'number' },
    stream: { type: 'boolean', desc: "show Playwright's own output live (default in a terminal)" },
    rows: {
      type: 'string',
      desc: 'only these rows of table-driven tests, counted from 1: "1 2 5 7-11" (sets PLAYBLOCKS_ROWS)',
    },
    baseUrl: { type: 'string', desc: "a base URL of one's own for this run (sets PLAYBLOCKS_BASE_URL)" },
    breakpoints: {
      type: 'string',
      desc: 'Workbench runs: steps to stop before, as JSON [{"sentence": "...", "test": "..."}] (sets PLAYBLOCKS_BREAKPOINTS)',
    },
    workbench: {
      type: 'boolean',
      desc: 'a Workbench run: Workbench-only hooks and audits take part (sets PLAYBLOCKS_RUN_KIND=workbench; always on when the Workbench starts the run)',
    },
    from: {
      type: 'string',
      desc: 'Workbench runs: play from this step (its sentence, the playhead) on; the steps before it run first, quickly (no pause, no pace), so it starts on the page they made',
    },
    only: {
      type: 'strings',
      items: 'sentences',
      desc: 'Workbench runs: play only these steps (their sentences, in order); after the last, the other steps of the test do nothing and the run reports passed (a selection). One sentence as is (a trailing comma is dropped); several as a JSON list or by repeating --only (a sentence is never split at spaces or commas)',
    },
  },
  run(
    i: {
      files?: string[];
      grep?: string;
      project?: string;
      headed?: boolean;
      workers?: number;
      stream?: boolean;
      rows?: string;
      breakpoints?: string;
      baseUrl?: string;
      workbench?: boolean;
      from?: string;
      only?: string[];
    },
    ctx,
  ) {
    const { rows, breakpoints, baseUrl, workbench, from, only, ...rest } = i;
    // Every run the Workbench starts is a Workbench run; a plain CLI or CI run is not.
    const wb = workbench ?? (ctx.surface === 'gui' || ctx.surface === 'gui-human');
    // A Workbench run's launch block ends with the person's own choices; what
    // the call gives itself still wins.
    const own = wb ? workbenchLaunch(ctx.cwd) : {};
    const base = baseUrl ?? own.baseUrl;
    ctx.progress?.({ progress: 1, message: 'test' });
    // A run limited to some steps says so when none of them ran (a sentence split into words
    // matches nothing, and the run would still read "1 passed").
    const scoped = !!(from || only?.length);
    const ranLog = join(ctx.cwd, '.playblocks', 'scope-ran.log');
    if (scoped) rmSync(ranLog, { force: true });
    // Each Workbench run starts a fresh trail (never one left by the run before).
    if (wb) rmSync(join(ctx.cwd, '.playblocks', 'trail.json'), { force: true });
    const checkScope = <T>(r: T): T => {
      if (!scoped) return r;
      const ran = existsSync(ranLog) ? readFileSync(ranLog, 'utf8').split('\n').filter(Boolean).length : 0;
      if (ran === 0)
        throw new PbError('E_NOT_FOUND', 'no step ran: none matched --from or --only', {
          possibleCause: `this may be because each --only item must be a whole step sentence as written in the test (asked: ${JSON.stringify(only ?? [])}${from ? `, from ${JSON.stringify(from)}` : ''}); on the command line give several as a JSON list, --only '["save \\"1\\" as \\"a\\"", "..."]', or repeat --only`,
        });
      return r;
    };
    return raceSignal(
      runTests(
        ctx.cwd,
        {
          ...rest,
          ...(rest.project === undefined && own.projects?.length ? { project: own.projects.join(',') } : {}),
          ...(rest.headed === undefined && own.headed ? { headed: true } : {}),
          ...(rest.workers === undefined && own.workers ? { workers: own.workers } : {}),
          stream: i.stream ?? (ctx.surface === 'agent' && !!process.stdout.isTTY),
        },
        {
          ...process.env,
          ...(rows ? { PLAYBLOCKS_ROWS: rows } : {}),
          ...(breakpoints ? { PLAYBLOCKS_BREAKPOINTS: breakpoints } : {}),
          ...(from || only?.length
            ? {
                PLAYBLOCKS_SCOPE: JSON.stringify({
                  ...(from ? { from } : {}),
                  ...(only?.length ? { only } : {}),
                }),
              }
            : {}),
          ...(base ? { PLAYBLOCKS_BASE_URL: base } : {}),
          ...(own.settings ? { PLAYBLOCKS_LAUNCH: JSON.stringify(own.settings) } : {}),
          ...(wb ? { PLAYBLOCKS_RUN_KIND: 'workbench' } : {}),
        },
      ).then(checkScope),
      ctx.signal,
    );
  },
});

/**
 * How many workers this machine can take (a suggestion the agent weighs, never applied by itself).
 * Roughly the cores less one, held back by free memory at about 1 GB per Chrome worker, and by the
 * load already on the machine.
 */
export function suggestWorkers(m: { cores: number; freeGb: number; load: number }): number {
  const byCores = Math.max(1, m.cores - 1 - Math.floor(Math.max(0, m.load - 1)));
  const byMemory = Math.max(1, Math.floor(m.freeGb / 1));
  return Math.max(1, Math.min(byCores, byMemory));
}

const machineOp = defineOp({
  name: 'machine',
  group: 'machines',
  summary:
    'This machine: CPU cores, free memory and load, and a suggested number of workers for a wide parallel run (a suggestion; test --workers stays as given)',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run() {
    const cores = availableParallelism();
    const freeGb = Math.round((freemem() / 2 ** 30) * 10) / 10;
    const totalGb = Math.round((totalmem() / 2 ** 30) * 10) / 10;
    const load = Math.round((platform() === 'win32' ? 0 : loadavg()[0]) * 100) / 100;
    const workers = suggestWorkers({ cores, freeGb, load });
    return {
      cores,
      freeGb,
      totalGb,
      load,
      workers,
      why: `${cores} cores less one${load > 1 ? `, less the load already running (${load})` : ''}, and about 1 GB of free memory per Chrome worker (${freeGb} GB free)`,
    };
  },
});

const suiteRun = defineOp({
  name: 'suite.run',
  group: 'running',
  summary: 'Run a suite (data/suites/<name>.yaml): each test on its own, grouped under one launch',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', pos: 0, required: true, desc: 'the suite' },
    project: { type: 'string' },
    headed: { type: 'boolean' },
    workers: { type: 'number' },
  },
  run(i: { name: string; project?: string; headed?: boolean; workers?: number }, ctx) {
    const { name, ...rest } = i;
    return runSuite(ctx.cwd, name, rest);
  },
});

const suiteShow = defineOp({
  name: 'suite.show',
  group: 'running',
  summary: 'Show what a suite picks and the filter it runs with',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { name: { type: 'string', pos: 0, required: true, desc: 'the suite' } },
  run(i: { name: string }, ctx) {
    const d = suiteDefinition(ctx.cwd, i.name);
    return { ...d, grep: suiteGrep(d) };
  },
});

const suiteList = defineOp({
  name: 'suite.list',
  group: 'running',
  summary: 'The suites in the data tree (data/suites/)',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {},
  run(_i: Record<string, never>, ctx) {
    return suiteNames(ctx.cwd);
  },
});

/** What a Playwright project sets, for the Workbench's panel. */
const projectsList = defineOp({
  name: 'projects.list',
  group: 'setup',
  summary:
    "The project's Playwright projects (profiles) and what each sets: browser, base URL, screen, device traits, workers, PlayBlocks settings. Run them with test --project a,b",
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {},
  async run(_i: Record<string, never>, ctx) {
    const file = findProjectConfig(ctx.cwd);
    const cfg = (await loadProject(file)) as {
      projects?: {
        name?: string;
        use?: Record<string, unknown>;
        workers?: number;
        testDir?: string;
        retries?: number;
      }[];
      use?: Record<string, unknown>;
      workers?: number | string;
    };
    const top = cfg.use ?? {};
    const show = (use: Record<string, unknown>) => {
      const vp = use.viewport as { width: number; height: number } | null | undefined;
      const pb = (use.playblocks ?? use.settings) as Record<string, unknown> | undefined;
      return {
        browser: String(use.channel ?? use.browserName ?? use.defaultBrowserType ?? 'chromium'),
        ...(use.baseURL ? { baseURL: String(use.baseURL) } : {}),
        ...(vp ? { screen: `${vp.width}x${vp.height}` } : {}),
        ...(use.isMobile ? { mobile: true } : {}),
        ...(use.hasTouch ? { touch: true } : {}),
        ...(use.locale ? { language: String(use.locale) } : {}),
        ...(use.timezoneId ? { timeZone: String(use.timezoneId) } : {}),
        ...(use.headless === false ? { headed: true } : {}),
        ...(pb ? { settings: pb } : {}),
      };
    };
    const projects = (cfg.projects ?? []).map((p) => ({
      name: p.name ?? '(unnamed)',
      ...show({ ...top, ...(p.use ?? {}) }),
      ...(p.workers !== undefined ? { workers: p.workers } : {}),
      ...(p.retries !== undefined ? { retries: p.retries } : {}),
      ...(p.testDir ? { testDir: p.testDir } : {}),
    }));
    return {
      config: file ? file.slice(ctx.cwd.length + 1) : undefined,
      ...(cfg.workers !== undefined ? { workers: cfg.workers } : {}),
      projects,
      ...(projects.length ? {} : { defaults: show(top) }),
    };
  },
});

const PW_TAGS = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'] } as const;

export const pwconfigShow = defineOp({
  name: 'pwconfig.show',
  group: 'setup',
  summary:
    "Playwright's config as the master block's top slot shows it: each top-level setting and use.<name>, a plain value or the code that works it out; and the plain values PlayBlocks sets by default (its defaults block shows them, view only)",
  tags: { ...PW_TAGS, effect: 'read' },
  run: (_i, ctx) => {
    // PlayBlocks' own defaults for Playwright, as plain values: top-level ones and use.<name>.
    const d = defaultConfig();
    const defaults: Record<string, unknown> = {};
    const plain = (v: unknown) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
    for (const [k, v] of Object.entries(d))
      if (k === 'use' && v && typeof v === 'object')
        for (const [u, x] of Object.entries(v)) {
          if (plain(x)) defaults[`use.${u}`] = x;
        }
      // The run's start and end are PlayBlocks' plumbing, never a value to change.
      else if (plain(v) && k !== 'globalSetup' && k !== 'globalTeardown') defaults[k] = v;
    return { ...readPwConfig(ctx.cwd), defaults };
  },
});

export const pwconfigSet = defineOp({
  name: 'pwconfig.set',
  group: 'setup',
  summary:
    "Change one plain value in playwright.config.ts in place (workers, retries, use.headless ...), keeping the file's layout and comments",
  tags: { ...PW_TAGS, effect: 'write' },
  params: {
    path: { type: 'string', required: true, pos: 0, desc: 'workers, retries, use.headless, use.baseURL ...' },
    value: { type: 'json', required: true, pos: 1, desc: 'a number, text, true, false or null' },
  },
  run(i: { path: string; value: string | number | boolean | null }, ctx) {
    if (i.value !== null && typeof i.value === 'object')
      throw new PbError('E_INPUT', 'only plain values are fields; edit the rest as text');
    const file = writePwConfig(ctx.cwd, i.path, i.value);
    return { file, path: i.path, value: i.value };
  },
});

/**
 * Where an option's value comes from, with the short tag shown beside it and how it is marked: its
 * own (set here), inherited (a default), or locked (PlayBlocks needs it to run).
 */
const PW_FROM: Record<string, { tag: string; mark: 'own' | 'inherited' | 'locked' }> = {
  'your file': { tag: 'set here', mark: 'own' },
  default: { tag: 'default', mark: 'inherited' },
  'needed to run': { tag: 'needed to run', mark: 'locked' },
  "Playwright's default": { tag: "Playwright's default", mark: 'inherited' },
};

/** What PlayBlocks needs to run at all (its reporter, its run start and end, what it never reads as tests). */
const PW_NEEDED = new Set(['reporter', 'globalSetup', 'globalTeardown', 'testIgnore']);

const pwconfigOptions = defineOp({
  name: 'pwconfig.options',
  group: 'setup',
  summary:
    "Every option the installed Playwright supports: plain name, value, where it comes from (your file, default, needed to run, Playwright's default), its description, whether it is General",
  tags: { ...PW_TAGS, effect: 'read' },
  params: { group: { type: 'string', desc: 'Run, Browser and page, or Recording' } },
  run(i: { group?: string }, ctx) {
    const cat = pwOptionsCatalog(ctx.cwd);
    const file = readPwConfig(ctx.cwd);
    const mine = new Map(file.values.map((v) => [v.path, v]));
    const plumbing = defaultConfig() as Record<string, unknown>;
    const pb = (p: string): unknown =>
      p.startsWith('use.')
        ? (plumbing.use as Record<string, unknown> | undefined)?.[p.slice(4)]
        : plumbing[p];
    const rows = cat.options
      .filter((o) => !i.group || o.group.toLowerCase() === i.group.toLowerCase())
      .map((o) => {
        const m = mine.get(o.path);
        const d = pb(o.path);
        return {
          ...o,
          ...(m
            ? { from: 'your file', ...(m.simple ? { value: m.value } : { code: m.code }) }
            : d !== undefined
              ? {
                  // PlayBlocks' own plumbing cannot be changed; its other values are its defaults.
                  from: PW_NEEDED.has(o.path) ? 'needed to run' : 'default',
                  value: typeof d === 'object' ? JSON.stringify(d) : d,
                }
              : { from: "Playwright's default", unset: true }),
          ...(PW_OVERLAPS[o.path] && m && m.value !== 'off' ? { note: PW_OVERLAPS[o.path] } : {}),
        };
      });
    return {
      file: file.file,
      version: cat.version,
      count: rows.length,
      groups: PW_GROUPS,
      options: rows.map((r) => ({ ...r, ...PW_FROM[r.from] })),
    };
  },
});

const pwconfigReset = defineOp({
  name: 'pwconfig.reset',
  group: 'setup',
  summary:
    "Take one setting out of playwright.config.ts (its own line), so Playwright's default applies again",
  tags: { ...PW_TAGS, effect: 'write' },
  params: { path: { type: 'string', required: true, pos: 0 } },
  run(i: { path: string }, ctx) {
    return { file: removePwConfig(ctx.cwd, i.path), path: i.path, reset: true };
  },
});

export const ops: OpDef[] = [
  configShow,
  testRun,
  suiteRun,
  suiteShow,
  suiteList,
  projectsList,
  machineOp,
  pwconfigShow,
  pwconfigOptions,
  pwconfigReset,
  pwconfigSet,
];
