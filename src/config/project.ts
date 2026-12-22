// Project configuration: finding it, loading it, and defineConfig.
import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPORTER_PATH } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { freezeSystem } from '../template/index.ts';
import { defaultConfig, envConfig, RUN_SETUP, RUN_TEARDOWN } from './defaults.ts';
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
  Object.defineProperty(merged, RAW, { value: rawProject(project), enumerable: false });
  return merged as T;
}

/**
 * PlayBlocks' run start and end run beside a project's own global setup and teardown (Playwright
 * takes a list): ours first at the start, last at the end.
 */
function withRunHooks(merged: Plain, project: Plain): void {
  const list = (v: unknown) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
  const ownSetup = list(project.globalSetup).filter((x) => x !== RUN_SETUP);
  const ownTeardown = list(project.globalTeardown).filter((x) => x !== RUN_TEARDOWN);
  merged.globalSetup = ownSetup.length ? [RUN_SETUP, ...ownSetup] : RUN_SETUP;
  merged.globalTeardown = ownTeardown.length ? [...ownTeardown, RUN_TEARDOWN] : RUN_TEARDOWN;
}

interface BuildOptions {
  /** Folder that relative paths in the project config are relative to. */
  rootDir: string;
  /** Extra JSON report written for the CLI summary. */
  summaryFile?: string;
}

/** Final config used by `playblocks test`: merged, with absolute paths. */
export function buildConfig(project: unknown, opts: BuildOptions): Plain {
  const { merged } = mergeLayers(layers(rawProject(project)));
  withRunHooks(merged, rawProject(project));
  const abs = (p: unknown) => (typeof p === 'string' && !isAbsolute(p) ? resolve(opts.rootDir, p) : p);
  const absAll = (p: unknown) => (Array.isArray(p) ? p.map(abs) : abs(p));
  for (const key of ['testDir', 'outputDir', 'snapshotDir', 'globalSetup', 'globalTeardown']) {
    if (merged[key] !== undefined) merged[key] = absAll(merged[key]);
  }
  if (Array.isArray(merged.projects)) {
    merged.projects = merged.projects.map((p: Plain) => ({
      ...p,
      ...(p.testDir ? { testDir: abs(p.testDir) } : {}),
      ...(p.outputDir ? { outputDir: abs(p.outputDir) } : {}),
    }));
  }
  const own = (entry: unknown[]) => entry[0] === REPORTER_PATH || entry[0] === 'playblocks/reporter';
  const reporters = (Array.isArray(merged.reporter) ? merged.reporter : [[merged.reporter]])
    .map((r: unknown) => {
      const entry = Array.isArray(r) ? r : [r];
      return own(entry) ? [REPORTER_PATH, { rootDir: opts.rootDir, ...(entry[1] ?? {}) }] : entry;
    })
    // PlayBlocks' own first: it masks what each step says before any other reporter is told of it.
    .sort((a: unknown[], b: unknown[]) => Number(own(b)) - Number(own(a)));
  if (opts.summaryFile) reporters.push(['json', { outputFile: opts.summaryFile }]);
  // A run started from inside another run keeps its own output folder and reuses the outer run's
  // web servers, which are already up.
  const nested = process.env.PLAYBLOCKS_NESTED_RUN;
  if (nested) {
    merged.outputDir = nested;
    if (merged.webServer)
      merged.webServer = (Array.isArray(merged.webServer) ? merged.webServer : [merged.webServer]).map(
        (w: Plain) => ({ ...w, reuseExistingServer: true }),
      );
  }
  merged.reporter = reporters;
  return merged;
}

export async function loadProject(file: string | undefined): Promise<Plain> {
  if (!file) return {};
  try {
    const m = await import(pathToFileURL(file).href);
    let cfg = m.default ?? m;
    if (cfg?.__esModule && 'default' in cfg) cfg = cfg.default;
    return cfg as Plain;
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
