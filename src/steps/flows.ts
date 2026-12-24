// Finding what a run step runs. A plain name is a flow's name, found in any file of the project that
// defines one (no folder is special for flows: a file is a flow file by what it holds). A full path
// reaches any flow or test anywhere in the project: "flows/checkout.ts > Checkout" runs that flow
// inside the calling test; "tests/pay.spec.ts > Pay by card" runs that test as its own separate run
// (Playwright cannot start a test inside another), waits for it, and gives back its result and
// what it saved. A flow with `test: true` also runs as a regular top-level test (flowTests()).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve as resolvePath } from 'node:path';
import { runTests } from '../config/index.ts';
import { allFlows, type Flow, flowsIn, fromJson, toJson } from '../data/index.ts';
import { importFile, later, PbError } from '../registry/index.ts';
import { recordEvent } from '../records/index.ts';
import { flowNamesIn, testTitlesIn } from './appfolders.ts';
import { test } from './fixture.ts';
import { testFiles } from './upgrade.ts';
import { relativePosix } from '../paths/index.ts';

const CODE = /\.[cm]?[jt]s$/;
const SPEC_NAME = /\.(spec|test)\.[cm]?[jt]s$/;
/** A flow is defined by a call `flow('Name', …)` of PlayBlocks. */
const FLOW_CALL = /\bflow\s*\(\s*['"`]/;
const USES_PLAYBLOCKS = /from\s+['"]playblocks['"]|require\(\s*['"]playblocks['"]\s*\)/;
/** Folders never searched for flows: tools' output and installed packages. */
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'test-results',
  'playwright-report',
  'blob-report',
  'playblocks-results',
]);

/** What a file defines, by its name and what it holds: tests (a spec or test file), flows, or both. */
export function fileDefines(name: string, text: string): ('test' | 'flow')[] {
  if (!CODE.test(name) || /\.d\.[cm]?ts$/.test(name)) return [];
  const out: ('test' | 'flow')[] = [];
  if (SPEC_NAME.test(name)) out.push('test');
  if (FLOW_CALL.test(text) && USES_PLAYBLOCKS.test(text)) out.push('flow');
  return out;
}

/** Every code file of the project that defines a flow, wherever it is (test files too, when asked). */
export function flowFiles(cwd = process.cwd(), withTests = false): string[] {
  const out: string[] = [];
  const walk = (d: string, depth: number) => {
    if (depth > 8) return;
    let names: string[];
    try {
      names = readdirSync(d).sort();
    } catch {
      return;
    }
    for (const name of names) {
      if (name.startsWith('.') || SKIP_DIRS.has(name)) continue;
      const p = join(d, name);
      let dir = false;
      try {
        dir = statSync(p).isDirectory();
      } catch {
        continue;
      }
      if (dir) walk(p, depth + 1);
      else if (CODE.test(name) && (withTests || !/\.(test|spec|e2e)\.[cm]?[jt]s$/.test(name))) {
        let text = '';
        try {
          text = readFileSync(p, 'utf8');
        } catch {
          continue;
        }
        if (fileDefines(name, text).includes('flow')) out.push(p);
      }
    }
  };
  walk(resolvePath(cwd), 0);
  return out;
}

/** A file that defines flows and does not load: where it is, the names its text gives them, and why. */
interface NotLoaded {
  file: string;
  names: string[];
  why: string;
}

async function loadAll(root: string): Promise<NotLoaded[]> {
  const out: NotLoaded[] = [];
  for (const f of flowFiles(root))
    try {
      await importFile(f);
    } catch (e) {
      const file = relativePosix(root, f);
      const why = (e instanceof Error ? e.message : String(e)).trim().split('\n')[0]!;
      out.push({ file, names: flowNamesIn(f), why });
      recordEvent({ type: 'log', level: 'warn', msg: `${file} does not load: ${why}` });
    }
  return out;
}

/** The loading of each project's flow files, for everyone who asks while it goes on and after. */
const loading = new Map<string, Promise<NotLoaded[]>>();

/**
 * Load every file of the project that defines a flow, once per process, so a flow runs by its name
 * wherever it is. Flows defined in a test file are there while that test file runs. A file that does not
 * load takes no other along: it is given back, for who finds no flow of a name (`unfound`).
 */
export function loadFlows(cwd = process.cwd()): Promise<NotLoaded[]> {
  const root = resolvePath(cwd);
  const all = loading.get(root) ?? loadAll(root);
  loading.set(root, all);
  return all;
}

/** Why nothing has a name, where that may be since a flow file does not load: the one that defines it, else `usual` and each that does not. */
export async function unfound(name: string, usual: string, cwd = process.cwd()): Promise<string> {
  const not = await loadFlows(cwd);
  const its = not.find((x) => x.names.includes(name));
  if (its) return `this may be because ${its.file}, which defines "${name}", does not load: ${its.why}`;
  return [usual, ...not.map((x) => `${x.file} does not load: ${x.why}`)].join('; ');
}

/** True when a run step names a file ("flows/checkout.ts > Checkout", "tests/a.spec.ts > Pay"). */
export function isPathRef(ref: string): boolean {
  return / > /.test(ref) || /\.[cm]?[jt]s$/.test(ref.trim()) || /\.(ya?ml|json)$/.test(ref.trim());
}

const isSpec = (file: string) => /\.(spec|test)\.[cm]?[jt]s$/.test(file);

/** What a path names: a flow (run in the calling test) or a test (run separately). */
type PathTarget =
  | { kind: 'flow'; flow: Flow<unknown> }
  | { kind: 'test'; file: string; title: string }
  /** A service call kept as data (calls are ordinary things the run block runs). */
  | { kind: 'call'; def: Record<string, unknown>; file: string };

/** Find what a path reference names. */
export async function pathTarget(ref: string, cwd = process.cwd()): Promise<PathTarget> {
  const at = ref.indexOf(' > ');
  const file = (at < 0 ? ref : ref.slice(0, at)).trim();
  const name = at < 0 ? undefined : ref.slice(at + 3).trim();
  const abs = isAbsolute(file) ? file : resolvePath(cwd, file);
  if (!existsSync(abs))
    throw new PbError('E_NOT_FOUND', `no file "${file}" (from ${cwd})`, {
      possibleCause:
        'this may be because the path is not read from the project folder (run "flows/checkout.ts > Checkout")',
    });
  // A call definition kept as data: the one run block runs it like a flow.
  if (/\.(ya?ml|json)$/.test(abs)) {
    const text = readFileSync(abs, 'utf8');
    const def = (
      abs.endsWith('.json') ? JSON.parse(text) : (await later(() => import('yaml'))).parse(text)
    ) as Record<string, unknown>;
    if (!def || typeof def !== 'object' || !('protocol' in def || 'endpoint' in def || 'url' in def))
      throw new PbError('E_INPUT', `${file} is data, not a call: nothing to run`, {
        possibleCause: 'this may be because the file has no protocol, endpoint or url, so it is data',
      });
    return { kind: 'call', def, file: relativePosix(cwd, abs) };
  }
  if (isSpec(abs)) {
    if (!name) throw new PbError('E_INPUT', `say which test in ${file}: run "${file} > the test's title"`);
    return { kind: 'test', file: relativePosix(cwd, abs), title: name };
  }
  await importFile(abs);
  const mine = flowsIn(abs);
  const names = mine.map((f) => f.flowName);
  if (name) {
    const f = mine.find((x) => x.flowName === name);
    if (!f)
      throw new PbError('E_NOT_FOUND', `no flow "${name}" in ${file}`, { candidates: names.slice(0, 20) });
    return { kind: 'flow', flow: f };
  }
  if (mine.length === 1) return { kind: 'flow', flow: mine[0] };
  throw new PbError(
    'E_INPUT',
    mine.length ? `say which flow in ${file}: run "${file} > Name"` : `${file} defines no flow`,
    { candidates: names.slice(0, 20) },
  );
}

/**
 * The one test of the project with this title (run test "checkout as a guest"). A written name is
 * the usual reference: it has to name one thing. No test, or more than one, is refused, and the
 * answer names the path form that says which.
 */
export function testNamed(title: string, cwd = process.cwd()): { kind: 'test'; file: string; title: string } {
  const want = title.trim().toLowerCase();
  const hits = testFiles(cwd).flatMap((f) =>
    testTitlesIn(f)
      .filter((t) => t.trim().toLowerCase() === want)
      .map((t) => ({ file: relativePosix(cwd, f), title: t })),
  );
  if (hits.length === 1) return { kind: 'test', ...hits[0]! };
  if (!hits.length)
    throw new PbError('E_NOT_FOUND', `no test called "${title}"`, {
      possibleCause:
        'this may be because no test in the project has this title; a path says where to look (run test "tests/pay.spec.ts > Pay by card")',
      candidates: testFiles(cwd)
        .flatMap((f) => testTitlesIn(f))
        .slice(0, 20),
    });
  throw new PbError('E_INPUT', `${hits.length} tests are called "${title}": say which with its file`, {
    possibleCause: 'this may be because a written name has to name one test; a path says which one',
    candidates: hits.map((h) => `${h.file} > ${h.title}`),
  });
}

let nestedN = 0;

/**
 * Run one test as its own separate run, with the given values as run
 * values, and wait for it. Gives back { status, saved }: its status and what it saved at test level.
 */
export async function runTestByPath(
  file: string,
  title: string,
  input: Record<string, unknown> = {},
  cwd = process.cwd(),
): Promise<{ status: string; saved: Record<string, unknown> }> {
  const tag = `n${process.pid}-${++nestedN}`;
  const map = join(cwd, '.playblocks', `nested-${tag}.json`);
  mkdirSync(join(cwd, '.playblocks'), { recursive: true });
  writeFileSync(map, JSON.stringify({ tests: {} }));
  const runData = { ...JSON.parse(process.env.PLAYBLOCKS_RUN_DATA || '{}'), ...input };
  const grep = `^.*${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;
  let failed = '';
  try {
    await runTests(
      cwd,
      { files: [file], grep, workers: 1, nested: tag },
      {
        // The outer run's worker variables would confuse the inner Playwright.
        ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(TEST_|PW_)/.test(k))),
        PLAYBLOCKS_SUITE_MAP: map,
        PLAYBLOCKS_SUITE_STEP: title,
        PLAYBLOCKS_RUN_DATA: toJson(runData),
      },
    );
  } catch (e) {
    failed = (e as Error).message;
  }
  let rec: { status?: string; saved?: Record<string, unknown> } = {};
  try {
    rec =
      (fromJson(readFileSync(map, 'utf8')) as { tests?: Record<string, typeof rec> }).tests?.[title] ?? {};
  } catch {}
  // The map and the config wrapper were only for this run; its results stay in .playblocks/nested/.
  for (const f of readdirSync(join(cwd, '.playblocks')))
    if (f === `nested-${tag}.json` || f.startsWith(`playwright.config.${tag}.`))
      rmSync(join(cwd, '.playblocks', f), { force: true });
  if (!rec.status && !failed)
    throw new PbError('E_NOT_FOUND', `no test "${title}" ran in ${file}`, {
      possibleCause:
        "this may be because the title differs from the test's full title, as the report shows it",
    });
  if (failed)
    throw new PbError('E_ASSERT', `the test "${title}" (${file}) failed: ${failed}`, {
      possibleCause: 'this may be because the test itself failed (its own run record says why)',
    });
  return { status: rec.status ?? 'passed', saved: rec.saved ?? {} };
}

/**
 * Register every flow that has `test: true` as a regular top-level test: once per named set of
 * values ("Checkout as admin"), or once with its defaults. Playwright collects tests
 * synchronously, so the spec file imports each flows file first, then calls flowTests().
 * (The Workbench writes that file, tests/flows.spec.ts, when a flow's "run as a test" is ticked.)
 */
export function flowTests(): void {
  for (const f of allFlows()) {
    if (!f.asTest) continue;
    const sets = Object.keys(f.sets);
    for (const set of sets.length ? sets : [undefined]) {
      test(set ? `${f.flowName} as ${set}` : f.flowName, async ({ page }) => {
        void page;
        await f({}, { set });
      });
    }
  }
}

/** The spec file that runs flows as tests: it imports every file that defines a flow, then calls flowTests(). */
export function flowTestsFile(cwd = process.cwd(), specDir = 'tests'): string {
  const files = flowFiles(cwd);
  const from = resolvePath(cwd, specDir);
  const rel = (f: string) => {
    const r = relativePosix(from, f);
    return r.startsWith('.') ? r : `./${r}`;
  };
  return [
    '// Flows marked `test: true` also run as regular top-level tests: once per',
    '// named set of values ("Checkout as admin"). Written by PlayBlocks; the imports load the flows.',
    ...files.map((f) => `import '${rel(f)}';`),
    "import { flowTests } from 'playblocks';",
    '',
    'flowTests();',
    '',
  ].join('\n');
}
