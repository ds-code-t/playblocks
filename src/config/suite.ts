// Suites (Dan, 2026-12-02 night, locked): a list of tests picked by name, tag or folder. Running a
// suite starts each test as its own clean Playwright test, recorded exactly as if it were run
// alone, grouped under the suite's launch (unlike calling a flow, which runs as steps in one test).
//
// A suite lives in the data tree under suites/ (data/suites/smoke.yaml):
//   tests: [checkout as Ada, refund]    titles (a test matches when its title contains one)
//   tags: ['@smoke']                     Playwright tags
//   folders: [tests/checkout]            every test in these folders (paths from the project)
// A test joins the suite when it matches any of them.
import { PbError } from '../registry/index.ts';
import { resolve } from '../template/index.ts';
import { runTests, type TestOptions, type TestSummary } from './runner.ts';

export interface SuiteDefinition {
  tests?: string[];
  tags?: string[];
  folders?: string[];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The names of the suites in the data tree. */
export function suiteNames(cwd: string): string[] {
  const all = resolve('{{data:suites}}', { cwd });
  return all && typeof all === 'object' && !Array.isArray(all) ? Object.keys(all).sort() : [];
}

/** The suite's definition from the data tree. */
export function suiteDefinition(cwd: string, name: string): SuiteDefinition {
  const v = resolve(`{{data:suites.\`${name.replace(/`/g, '')}\`}}`, { cwd }) as SuiteDefinition | null;
  if (!v || typeof v !== 'object')
    throw new PbError('E_NOT_FOUND', `no suite named "${name}"`, {
      fix: `add data/suites/${name}.yaml with tests, tags or folders`,
    });
  for (const k of Object.keys(v))
    if (!['tests', 'tags', 'folders', '$key'].includes(k))
      throw new PbError('E_INPUT', `suite "${name}": unknown field "${k}"`, {
        fix: 'tests, tags or folders',
      });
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
    throw new PbError('E_INPUT', `suite "${name}" picks no tests`, { fix: 'add tests, tags or folders' });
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
  return runTests(cwd, { ...o, grep: suiteGrep(d) }, { ...env, PLAYBLOCKS_SUITE: name });
}
