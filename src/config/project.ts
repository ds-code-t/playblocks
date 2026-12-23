// Project configuration: finding it, loading it, and defineConfig.
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { REPORTER_PATH } from '../records/index.ts';
import { defaultOf, importFile, PbError } from '../registry/index.ts';
import { freezeSystem } from '../template/index.ts';
import { defaultConfig, envConfig, RP_REPORTER, RUN_SETUP, RUN_TEARDOWN } from './defaults.ts';
import { type Layer, mergeLayers, type Plain, type SourcedValue } from './merge.ts';

const CONFIG_NAMES = [
  'playwright.config.ts',
  'playwright.config.mts',
  'playwright.config.js',
  'playwright.config.mjs',
  'playwright.config.cjs',
];

const RAW = Symbol.for('playblocks.projectConfig');

export function findProjectConfig(cwd: string): string | undefined {
  return CONFIG_NAMES.map((n) => join(cwd, n)).find((p) => existsSync(p));
}

/** The project's own settings, even when it already wrapped them in defineConfig. */
function rawProject(cfg: unknown): Plain {
  if (!cfg || typeof cfg !== 'object') return {};
  return ((cfg as Record<symbol, Plain>)[RAW] ?? cfg) as Plain;
}

function layers(project: Plain, projectSource = 'project'): Layer[] {
  return [
    { source: 'default', values: defaultConfig() },
    { source: 'env', values: envConfig() },
    { source: projectSource, values: rawProject(project) },
  ];
}

/**
 * Merge PlayBlocks defaults with project settings. Use it in playwright.config.ts:
 *   export default defineConfig({ timeout: 60_000 });
 */
export function defineConfig<T extends object>(project: T = {} as T): T {
  // $INITIATOR is worked out once, here in the main process, so every worker sees the same values.
  freezeSystem();
  const { merged } = mergeLayers(layers(project as Plain));
  withRunHooks(merged, rawProject(project));
  merged.reporter = reportersOf(merged);
  Object.defineProperty(merged, RAW, { value: rawProject(project), enumerable: false });
  return merged as T;
}

/**
 * PlayBlocks' run start and end run beside a project's own global setup and teardown (Playwright
 * takes a list): ours first at the start, last at the end.
 */
function withRunHooks(merged: Plain, project: Plain): void {
  const list = (v: unknown) => (v === undefined ? [] : listOf(v));
  const ownSetup = list(project.globalSetup).filter((x) => x !== RUN_SETUP);
  const ownTeardown = list(project.globalTeardown).filter((x) => x !== RUN_TEARDOWN);
  merged.globalSetup = ownSetup.length ? [RUN_SETUP, ...ownSetup] : RUN_SETUP;
  merged.globalTeardown = ownTeardown.length ? [...ownTeardown, RUN_TEARDOWN] : RUN_TEARDOWN;
}

/** Where a reporter of Playwright's writes, by the name of its option. */
const WRITES_TO = ['outputFile', 'outputFolder', 'outputDir'];

/**
 * The reporters of a run: those a project names run beside PlayBlocks' own, which writes the records and
 * takes the run's secrets out of its files. Ours comes first: it masks what each step says before any other
 * is told of it. With the project's folder, what a reporter's entry says of files is of that folder.
 */
function reportersOf(merged: Plain, rootDir?: string): unknown[][] {
  const all = (Array.isArray(merged.reporter) ? merged.reporter : [merged.reporter]).map(
    (r: unknown): unknown[] => (Array.isArray(r) ? r : [r]),
  );
  const isOurs = ([id]: unknown[]) => id === REPORTER_PATH || id === 'playblocks/reporter';
  const [id, options] = all.find(isOurs) ?? [REPORTER_PATH];
  const ours =
    rootDir === undefined ? [id, options] : [REPORTER_PATH, { rootDir, ...((options as Plain) ?? {}) }];
  const others = all.filter((r) => !isOurs(r) && r[0] !== RP_REPORTER);
  const inRoot = (p: unknown) => (typeof p === 'string' && rootDir !== undefined ? resolve(rootDir, p) : p);
  const placed = others.map(([name, opts]) => [
    typeof name === 'string' && /^\.\.?[\\/]/.test(name) ? inRoot(name) : name,
    ...(opts
      ? [
          Object.fromEntries(
            Object.entries(opts as Plain).map(([k, v]) => [k, WRITES_TO.includes(k) ? inRoot(v) : v]),
          ),
        ]
      : []),
  ]);
  return [ours.filter((x) => x !== undefined), ...placed, [RP_REPORTER]];
}

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : [v]);

/**
 * What Playwright reads from the config's own folder, said from the project's: the config it is given is
 * not the project's own file, and lies in a folder of PlayBlocks'.
 */
function fromRoot(merged: Plain, root: string): void {
  const abs = (p: unknown) => (typeof p === 'string' ? resolve(root, p) : p);
  // The folders a template may begin with are whole paths already.
  const template = (p: unknown) =>
    typeof p === 'string' && /^\{(?:testDir|snapshotDir)\}/.test(p) ? p : abs(p);
  const over = (o: Plain, key: string, how: (p: unknown) => unknown): void => {
    if (o[key] !== undefined) o[key] = Array.isArray(o[key]) ? o[key].map(how) : how(o[key]);
  };
  const folders = (given: Plain): Plain => {
    const o = { ...given };
    for (const key of ['testDir', 'outputDir', 'snapshotDir']) over(o, key, abs);
    over(o, 'snapshotPathTemplate', template);
    const checks = { ...(o.expect as Record<string, Plain> | undefined) };
    for (const check of ['toHaveScreenshot', 'toMatchAriaSnapshot'].filter((c) => checks[c])) {
      checks[check] = { ...checks[check] };
      over(checks[check], 'stylePath', abs);
      over(checks[check], 'pathTemplate', template);
    }
    return { ...o, ...(o.expect ? { expect: checks } : {}) };
  };
  Object.assign(merged, folders(merged));
  for (const key of ['globalSetup', 'globalTeardown', 'tsconfig']) over(merged, key, abs);
  if (Array.isArray(merged.projects)) merged.projects = merged.projects.map(folders);
  // A web server is started in that folder where it names none.
  if (merged.webServer)
    merged.webServer = (listOf(merged.webServer) as (Plain & { cwd?: string })[]).map((w) => ({
      ...w,
      cwd: resolve(root, w.cwd ?? '.'),
    }));
}

interface BuildOptions {
  /** Folder that relative paths in the project config are relative to. */
  rootDir: string;
  /** Extra JSON report written for the CLI summary. */
  summaryFile?: string;
}

/**
 * Final config used by `playblocks test`: merged, with absolute paths. `loaded` is what loading the
 * project's config returned.
 */
export function buildConfig(loaded: unknown, opts: BuildOptions): Plain {
  const project = rawProject(defaultOf(loaded));
  const { merged } = mergeLayers(layers(project));
  withRunHooks(merged, project);
  fromRoot(merged, opts.rootDir);
  const reporters = reportersOf(merged, opts.rootDir);
  if (opts.summaryFile) reporters.push(['json', { outputFile: opts.summaryFile }]);
  // A run started from inside another run keeps its own output folder and reuses the outer run's
  // web servers, which are already up.
  const nested = process.env.PLAYBLOCKS_NESTED_RUN;
  if (nested) {
    merged.outputDir = nested;
    if (merged.webServer)
      merged.webServer = (merged.webServer as Plain[]).map((w) => ({ ...w, reuseExistingServer: true }));
  }
  merged.reporter = reporters;
  return merged;
}

export async function loadProject(file: string | undefined): Promise<Plain> {
  if (!file) return {};
  try {
    // A tool that runs on (the Workbench) reads it again once it was changed.
    return (await importFile(file, statSync(file).mtimeMs)) as Plain;
  } catch (e) {
    throw new PbError('E_CONFIG', `could not load ${file}: ${(e as Error).message.split('\n')[0]}`, {
      possibleCause: 'the file may have an error of its own (npx playwright test --list shows it)',
    });
  }
}

export async function showConfig(cwd: string): Promise<SourcedValue[]> {
  const file = findProjectConfig(cwd);
  const project = await loadProject(file);
  return mergeLayers(layers(project, file ? file.slice(dirname(file).length + 1) : 'project')).sources;
}
