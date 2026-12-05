// Apps as folders (Dan, voice, 2026-12-04 14:00 to 14:18, locked). An app is a folder, apps/<Name>/:
// its flows (log in, navigate, read the version, log out …) and its data. Data is typed in as values
// (any .yaml or .json file in the folder) or worked out when it runs by a flow named "values" (the
// address and user for the current environment, say), with side effects allowed. Both are reached
// by the app's name from anywhere ({{Portal.url}}); `log in to the "Portal" App` runs its "log in"
// flow. Folders are plain organisation: nothing is required, and a one-file app in data/apps/ still
// works. Plain Playwright runs all of it; the Workbench only shows and edits it.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Flow, flowNamed, flowNames } from '../data/index.ts';
import { PbError, lazyModule } from '../registry/index.ts';
import { registerName } from '../template/index.ts';
import type * as YAMLTypes from 'yaml';

const YAML = lazyModule<typeof YAMLTypes>('yaml');

export const APPS_DIR = 'apps';

export interface AppFolder {
  name: string;
  dir: string;
  dataFiles: string[];
  flowFiles: string[];
}

/** The app folders under apps/, read as they are (no running needed). */
export function appFolders(cwd = process.cwd()): AppFolder[] {
  const root = join(cwd, APPS_DIR);
  if (!existsSync(root)) return [];
  const out: AppFolder[] = [];
  for (const name of readdirSync(root).sort()) {
    const dir = join(root, name);
    if (name.startsWith('.') || !statSync(dir).isDirectory()) continue;
    const files = readdirSync(dir).sort();
    out.push({
      name,
      dir,
      dataFiles: files.filter((f) => /\.(ya?ml|json)$/.test(f)).map((f) => join(dir, f)),
      flowFiles: files
        .filter((f) => /\.[cm]?[jt]s$/.test(f) && !/\.(d|test|spec)\./.test(f))
        .map((f) => join(dir, f)),
    });
  }
  return out;
}

interface LoadedApp {
  folder: AppFolder;
  data: Record<string, unknown>;
  flows: Record<string, Flow<unknown>>;
  /** What the "values" flow worked out, per test (worked out once per test). */
  worked?: { test: object | undefined; values: Record<string, unknown> };
}

const apps = new Map<string, LoadedApp>();

const key = (s: string) => s.trim().toLowerCase();

function readData(files: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    const v = f.endsWith('.json') ? JSON.parse(text) : YAML.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(out, v);
  }
  return out;
}

/** Load an app folder: its typed values and its flows (each flow file imported once). */
export async function loadApp(name: string, cwd = process.cwd()): Promise<LoadedApp | undefined> {
  const had = apps.get(key(name));
  if (had) return had;
  const folder = appFolders(cwd).find((a) => key(a.name) === key(name));
  if (!folder) return undefined;
  const flows: Record<string, Flow<unknown>> = {};
  for (const f of folder.flowFiles) {
    const before = new Set(flowNames());
    await import(pathToFileURL(f).href);
    for (const n of flowNames()) if (!before.has(n)) flows[key(n)] = flowNamed(n)!;
  }
  const app: LoadedApp = { folder, data: readData(folder.dataFiles), flows };
  apps.set(key(name), app);
  // Reached by the app's name from anywhere: {{Portal.url}}.
  registerName(folder.name, () => appValues(folder.name));
  return app;
}

/** The app's values: typed in, then what its "values" flow worked out (this test's). */
export function appValues(name: string): Record<string, unknown> {
  const a = apps.get(key(name));
  if (!a) return {};
  return { ...a.data, ...(a.worked?.values ?? {}) };
}

/** Before a step that names the app: load it, and run its "values" flow once per test. */
export async function prepareApp(
  name: string,
  test: object | undefined,
  cwd = process.cwd(),
): Promise<boolean> {
  const a = await loadApp(name, cwd);
  if (!a) return false;
  const values = a.flows.values;
  if (values && (!a.worked || a.worked.test !== test)) {
    const r = await values({ ...a.data });
    if (r !== undefined && (r === null || typeof r !== 'object' || Array.isArray(r)))
      throw new PbError('E_INPUT', `the "${a.folder.name}" App's values flow gives back a map of values`);
    a.worked = { test, values: (r as Record<string, unknown>) ?? {} };
  }
  return true;
}

/** The app names a sentence reaches by key ({{Portal.url}}) or as an app ("Portal" App). */
export function appsNamedIn(sentence: string, cwd = process.cwd()): string[] {
  const names = appFolders(cwd).map((a) => a.name);
  return names.filter(
    (n) =>
      new RegExp(`\\{\\{\\s*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[.\\s}\\[]`, 'i').test(sentence) ||
      new RegExp(`["']${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']\\s+App\\b`, 'i').test(sentence),
  );
}

/** An app folder's flow by name ("log in"), after prepareApp. */
export function appFlow(name: string, flow: string): Flow<unknown> | undefined {
  return apps.get(key(name))?.flows[key(flow)];
}

/** Forget loaded apps (tests). */
export function resetApps(): void {
  apps.clear();
}

/** Names of the flows a file defines, read from its text (no running). */
export function flowNamesIn(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/\bflow\(\s*(['"`])((?:\\.|(?!\1).)+)\1/g)].map((m) => m[2]);
}

/** Titles of the tests a spec defines, read from its text (no running). */
export function testTitlesIn(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/\btest\(\s*(['"`])((?:\\.|(?!\1).)+)\1/g)].map((m) => m[2]);
}
