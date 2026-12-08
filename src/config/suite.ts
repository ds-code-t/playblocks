// Suites (Dan, 2026-12-02 night, locked): a list of tests picked by name, tag or folder. Running a
// suite starts each test as its own clean Playwright test, recorded exactly as if it were run
// alone, grouped under the suite's launch (unlike calling a flow, which runs as steps in one test).
//
// A suite lives in the data tree under suites/ (data/suites/smoke.yaml):
//   tests: [checkout as Ada, refund]    titles (a test matches when its title contains one)
//   tags: ['@smoke']                     Playwright tags
//   folders: [tests/checkout]            every test in these folders (paths from the project)
// A test joins the suite when it matches any of them.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type * as YAMLTypes from 'yaml';
import { join } from 'node:path';
import { PbError, lazyModule } from '../registry/index.ts';

// Loaded on first use: importing PlayBlocks stays light (round 10, R10-4).
const YAML = lazyModule<typeof YAMLTypes>('yaml');
import { resolve, truthy } from '../template/index.ts';
// The run-data environment variable (data's RUN_DATA_ENV; config does not depend on data).
const RUN_DATA_ENV = 'PLAYBLOCKS_RUN_DATA';
import { runTests, type TestOptions, type TestSummary } from './runner.ts';

/**
 * One run step of an ordered suite (Dan, 2026-12-03, locked): a complete, independent test, picked
 * by its title, with its own "if it fails", an optional condition read against the suite map, and
 * starting values.
 */
export interface SuiteRunStep {
  test: string;
  ifItFails?: 'stop' | 'soft' | 'ignore';
  /** Run only when this holds (a value or reference, read by the false-values rule). */
  if?: string;
  /** Starting values for the test (readable as {{name}}). */
  with?: Record<string, unknown>;
}

export interface SuiteDefinition {
  tests?: string[];
  tags?: string[];
  folders?: string[];
  /** An ordered list of run steps: the suite decides the order. */
  run?: SuiteRunStep[];
  /** Stop the suite after this many failures (counted failures only). */
  stopAfter?: number;
  /** How many failures still leave the suite green (default 0). */
  acceptableFailures?: number;
}

/** The suite map (Dan, 2026-12-03, locked): each test's status and saved values, and live tallies. */
export interface SuiteMap {
  suite: string;
  tests: Record<string, { status: string; saved?: Record<string, unknown> }>;
  ran: number;
  passed: number;
  failed: number;
  skipped: number;
}

export const SUITE_MAP_ENV = 'PLAYBLOCKS_SUITE_MAP';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The names of the suites in the data tree. */
export function suiteNames(cwd: string): string[] {
  const all = resolve('{{data:suites}}', { cwd });
  return all && typeof all === 'object' && !Array.isArray(all) ? Object.keys(all).sort() : [];
}

/** The suite's definition from the data tree. */
export function suiteDefinition(cwd: string, name: string): SuiteDefinition {
  // Read the file as written: a run step's "if" is resolved when the suite reaches it, against the
  // suite map, not when the file is read.
  const raw = ['.yaml', '.yml', '.json']
    .map((ext) => join(cwd, 'data', 'suites', `${name}${ext}`))
    .find((f) => existsSync(f));
  const v = (
    raw
      ? YAML.parse(readFileSync(raw, 'utf8'))
      : resolve(`{{data:suites.\`${name.replace(/`/g, '')}\`}}`, { cwd })
  ) as SuiteDefinition | null;
  if (!v || typeof v !== 'object')
    throw new PbError('E_NOT_FOUND', `no suite named "${name}"`, {
      possibleCause: `the suite may not be defined yet (data/suites/${name}.yaml with tests, tags or folders)`,
    });
  for (const k of Object.keys(v))
    if (!['tests', 'tags', 'folders', 'run', 'stopAfter', 'acceptableFailures', '$key'].includes(k))
      throw new PbError('E_INPUT', `suite "${name}": unknown field "${k}"`, {
        possibleCause:
          'the field may be misspelt (a suite knows tests, tags, folders, and run with stopAfter and acceptableFailures)',
      });
  if (v.run !== undefined) {
    if (!Array.isArray(v.run) || !v.run.length)
      throw new PbError('E_INPUT', `suite "${name}": run is a list of tests`);
    const run = (v.run as unknown[]).map((x, i) => {
      const st = (typeof x === 'string' ? { test: x } : x) as SuiteRunStep;
      if (!st || typeof st.test !== 'string')
        throw new PbError('E_INPUT', `suite "${name}": run step ${i + 1} needs a test title`);
      if (st.ifItFails && !['stop', 'soft', 'ignore'].includes(st.ifItFails))
        throw new PbError('E_INPUT', `suite "${name}": ifItFails is stop, soft or ignore`);
      return st;
    });
    return {
      run,
      ...(typeof v.stopAfter === 'number' ? { stopAfter: v.stopAfter } : {}),
      ...(typeof v.acceptableFailures === 'number' ? { acceptableFailures: v.acceptableFailures } : {}),
    };
  }
  const list = (x: unknown, k: string) => {
    if (x === undefined) return undefined;
    if (!Array.isArray(x) || x.some((i) => typeof i !== 'string'))
      throw new PbError('E_INPUT', `suite "${name}": ${k} is a list of text`);
    return x as string[];
  };
  const d = {
    tests: list(v.tests, 'tests'),
    tags: list(v.tags, 'tags'),
    folders: list(v.folders, 'folders'),
  };
  if (!d.tests?.length && !d.tags?.length && !d.folders?.length)
    throw new PbError('E_INPUT', `suite "${name}" picks no tests`, {
      possibleCause: 'the suite may have no tests, tags or folders yet',
    });
  return d;
}

/**
 * One grep for Playwright that matches a test when any part of the suite picks it. Playwright
 * matches grep against the project, the file path and the titles, so a folder is a path pattern.
 */
export function suiteGrep(d: SuiteDefinition): string {
  const parts = [
    ...(d.tests ?? []).map(escapeRe),
    ...(d.tags ?? []).map((t) => `${escapeRe(t.startsWith('@') ? t : `@${t}`)}\\b`),
    ...(d.folders ?? []).map(
      (f) =>
        `(?:^|[\\s/\\\\])${escapeRe(f.replace(/\\/g, '/').replace(/^\.\/|\/$/g, '')).replace(/\//g, '[/\\\\]')}[/\\\\]`,
    ),
  ];
  return parts.join('|');
}

/** Run a suite: each test on its own, recorded under one launch that names the suite. */
export function runSuite(
  cwd: string,
  name: string,
  o: Omit<TestOptions, 'grep' | 'files'> = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<TestSummary> {
  const d = suiteDefinition(cwd, name);
  if (d.run) return runOrdered(cwd, name, d, o, env);
  return runTests(cwd, { ...o, grep: suiteGrep(d) }, { ...env, PLAYBLOCKS_SUITE: name });
}

/** The suite map file for this run. */
export function readSuiteMap(file: string): SuiteMap {
  return JSON.parse(readFileSync(file, 'utf8')) as SuiteMap;
}

/**
 * An ordered suite: each run step runs as its own Playwright run, in order, so a later test can read
 * what earlier ones did through the suite map ({{suite: tests.Login.status}}, {{suite: passed}}).
 * The suite itself is never a test result: its tests are recorded as usual, each tagged with it.
 */
async function runOrdered(
  cwd: string,
  name: string,
  d: SuiteDefinition,
  o: Omit<TestOptions, 'grep' | 'files'>,
  env: NodeJS.ProcessEnv,
): Promise<TestSummary & { map: SuiteMap; ok: boolean }> {
  const dir = join(cwd, '.playblocks', 'suites');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${name.replace(/[^\w-]+/g, '_')}-${Date.now()}.json`);
  const map: SuiteMap = { suite: name, tests: {}, ran: 0, passed: 0, failed: 0, skipped: 0 };
  const save = () => writeFileSync(file, JSON.stringify(map, null, 1));
  save();
  const total: TestSummary = { passed: 0, failed: 0, flaky: 0, skipped: 0, ms: 0, failures: [] };
  let counted = 0;
  for (const st of d.run!) {
    const skip = (why: string) => {
      map.tests[st.test] = { status: 'skipped' };
      map.skipped++;
      total.skipped++;
      save();
      void why;
    };
    if (d.stopAfter !== undefined && counted >= d.stopAfter) {
      skip('stopped');
      continue;
    }
    if (st.if !== undefined) {
      const prev = process.env[SUITE_MAP_ENV];
      process.env[SUITE_MAP_ENV] = file;
      let go: boolean;
      try {
        go = truthy(resolve(st.if, { cwd }));
      } finally {
        if (prev === undefined) delete process.env[SUITE_MAP_ENV];
        else process.env[SUITE_MAP_ENV] = prev;
      }
      if (!go) {
        skip('if');
        continue;
      }
    }
    const runData = { ...JSON.parse(env[RUN_DATA_ENV] || '{}'), ...(st.with ?? {}) };
    const r = await runTests(
      cwd,
      { ...o, grep: `${st.test.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, workers: 1 },
      {
        ...env,
        PLAYBLOCKS_SUITE: name,
        PLAYBLOCKS_SUITE_STEP: st.test,
        [SUITE_MAP_ENV]: file,
        [RUN_DATA_ENV]: JSON.stringify(runData),
      },
    ).catch((e) => {
      const m = /^(\d+) failed, (\d+) passed/.exec((e as Error).message);
      return {
        passed: m ? Number(m[2]) : 0,
        failed: m ? Number(m[1]) : 1,
        flaky: 0,
        skipped: 0,
        ms: 0,
        failures: [(e as Error).message],
      } as TestSummary;
    });
    const fresh = readSuiteMap(file);
    const failed = r.failed > 0;
    map.tests[st.test] = {
      ...fresh.tests[st.test],
      status: failed ? 'failed' : r.passed ? 'passed' : 'skipped',
    };
    map.ran++;
    if (failed) map.failed++;
    else if (r.passed) map.passed++;
    else map.skipped++;
    save();
    total.passed += r.passed;
    total.failed += r.failed;
    total.ms += r.ms;
    total.failures.push(...r.failures);
    if (failed && st.ifItFails !== 'ignore') counted++;
  }
  return { ...total, map, ok: counted <= (d.acceptableFailures ?? 0), report: file };
}
