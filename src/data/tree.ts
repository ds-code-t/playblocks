// The data tree (Dan, 2026-12-02, new calls 3 and 4). The data root (a `data/` folder at the top
// of the project by default, or PLAYBLOCKS_DATA_ROOT, or setDataRoot) is one nested value: folder
// and file names, without their extensions, are the names of its parts, so data/users/alice.yaml
// is users.alice. Kind folders (users, apps, pages, calls, flows, selectors, categories) that live
// elsewhere in the project are mounted under their usual name. Within one folder, two entries
// whose names differ only by letter case or extension are an error naming both (case is ignored
// for file and folder names only; keys inside files keep their exact case).
//
// Data is data everywhere: a file holds plain data, and what an entry means comes from the step
// that uses it. YAML, JSON and TypeScript data files are read (a TypeScript file's default export,
// or its named exports); the Workbench never runs them, the run loads them.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join, relative, resolve } from 'node:path';
import { PbError } from '../registry/index.ts';
import { IGNORED } from './catalog.ts';
import { yaml } from './yaml.ts';

/** The folders a kind word reads by default: User Alice -> users.alice. */
export const KIND_FOLDERS: Record<string, string> = {
  user: 'users',
  app: 'apps',
  page: 'pages',
  service: 'calls',
  call: 'calls',
  flow: 'flows',
  selector: 'selectors',
  category: 'categories',
};

export const DATA_ROOT_ENV = 'PLAYBLOCKS_DATA_ROOT';

let rootOverride: string | undefined;

/** Set the data root (from the config); a relative path is from the project folder. */
export function setDataRoot(dir: string | undefined): void {
  rootOverride = dir;
  trees.clear();
}

/** Where the data tree starts: the configured root, else data/ when it exists, else the project. */
export function dataRoot(cwd: string = process.cwd()): string {
  const set = rootOverride ?? process.env[DATA_ROOT_ENV];
  if (set) return resolve(cwd, set);
  const data = join(cwd, 'data');
  return existsSync(data) && statSync(data).isDirectory() ? data : cwd;
}

/** True when the project has its own data root (so names outside it need file: or key:). */
export function strictRoot(cwd: string = process.cwd()): boolean {
  return dataRoot(cwd) !== resolve(cwd);
}

const DATA_EXT = /\.(ya?ml|json|[cm]?ts|[cm]?js)$/i;
const posix = (p: string) => p.replaceAll('\\', '/');

interface Folder {
  dir: string;
  /** Lower-cased name -> the entry (a folder or a file). */
  entries: Map<string, { name: string; path: string; dir: boolean; clash?: string }>;
}

const folders = new Map<string, { at: number; f: Folder }>();
const parsed = new Map<string, { mtime: number; value: unknown }>();
const trees = new Map<string, { at: number; mounts: Map<string, string> }>();
const TTL = process.env.TEST_WORKER_INDEX !== undefined ? Number.POSITIVE_INFINITY : 3000;

function stemOf(name: string): string {
  return name.replace(/\.(ya?ml|json|[cm]?ts|[cm]?js)$/i, '').replace(/\.(call|flow|selectors)$/i, '');
}

function readFolder(dir: string): Folder {
  const have = folders.get(dir);
  if (have && Date.now() - have.at < TTL) return have.f;
  const f: Folder = { dir, entries: new Map() };
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch {
    names = [];
  }
  for (const name of names.sort()) {
    if (IGNORED.has(name) || name.startsWith('.')) continue;
    const path = join(dir, name);
    let isDir = false;
    try {
      isDir = statSync(path).isDirectory();
    } catch {
      continue;
    }
    if (
      !isDir &&
      (!DATA_EXT.test(name) || /\.(d\.ts|test\.[cm]?[jt]s|spec\.[cm]?[jt]s|e2e\.[cm]?[jt]s)$/i.test(name))
    )
      continue;
    const stem = isDir ? name : stemOf(name);
    const k = stem.toLowerCase();
    const prev = f.entries.get(k);
    if (prev) {
      prev.clash = path;
      continue;
    }
    f.entries.set(k, { name: stem, path, dir: isDir });
  }
  folders.set(dir, { at: Date.now(), f });
  return f;
}

function clashError(a: string, b: string, cwd: string): PbError {
  return new PbError(
    'E_INPUT',
    `two entries share one name: ${posix(relative(cwd, a))} and ${posix(relative(cwd, b))}`,
    { fix: 'rename one of them (names ignore letter case and the file extension)' },
  );
}

/** Parse one data file (cached until it changes). */
const shapes: { test: (v: unknown) => boolean; convert: (v: unknown) => unknown }[] = [];

/**
 * Teach the data tree a file shape it should present differently: a saved snapshot is read as
 * its elements, so the same queries work on it (registered by the steps module).
 */
export function registerFileShape(test: (v: unknown) => boolean, convert: (v: unknown) => unknown): void {
  shapes.push({ test, convert });
  parsed.clear();
}

export function readDataFile(file: string): unknown {
  const mtime = statSync(file).mtimeMs;
  const have = parsed.get(file);
  if (have && have.mtime === mtime) return have.value;
  let value: unknown;
  if (/\.[cm]?[jt]s$/i.test(file)) {
    // A TypeScript or JavaScript data file is loaded by the run (Node strips the types); its
    // default export is the value, else its named exports.
    try {
      const mod = createRequire(import.meta.filename)(file) as Record<string, unknown>;
      value = mod && typeof mod === 'object' && 'default' in mod ? mod.default : { ...mod };
    } catch (e) {
      throw new PbError('E_INPUT', `cannot load ${file}: ${(e as Error).message.split('\n')[0]}`);
    }
  } else {
    const text = readFileSync(file, 'utf8');
    try {
      value = /\.json$/i.test(file) ? JSON.parse(text) : yaml(text);
    } catch (e) {
      throw new PbError('E_INPUT', `cannot read ${file}: ${(e as Error).message}`);
    }
  }
  for (const sh of shapes) if (sh.test(value)) value = sh.convert(value);
  parsed.set(file, { mtime, value });
  return value;
}

/** Kind folders outside the data root, found anywhere in the project, mounted by their name. */
const hasEntry = (dir: string, name: string) => {
  try {
    return readdirSync(dir).some(
      (n) => n.toLowerCase() === name || n.toLowerCase().replace(/\.(ya?ml|json|ts)$/, '') === name,
    );
  } catch {
    return false;
  }
};

function mountsOf(cwd: string): Map<string, string> {
  const have = trees.get(cwd);
  if (have && Date.now() - have.at < TTL) return have.mounts;
  const root = dataRoot(cwd);
  const mounts = new Map<string, string>();
  const kinds = new Set(Object.values(KIND_FOLDERS));
  const walk = (dir: string, depth: number) => {
    if (depth > 6) return;
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (IGNORED.has(name) || name.startsWith('.')) continue;
      const path = join(dir, name);
      if (path === root) continue;
      let isDir = false;
      try {
        isDir = statSync(path).isDirectory();
      } catch {
        continue;
      }
      if (!isDir) continue;
      const k = name.toLowerCase();
      // The project's apps/ folder holds app folders (apps/<Name>/, 2026-12-04), read by the app
      // loader; beside a data/apps of one-file apps it is not mounted, so the two do not clash.
      if (k === 'apps' && resolve(dir) === resolve(cwd) && hasEntry(root, 'apps')) continue;
      if (kinds.has(k) && dir !== root) {
        const prev = mounts.get(k);
        if (prev && prev !== path) throw clashError(prev, path, cwd);
        mounts.set(k, path);
        continue;
      }
      walk(path, depth + 1);
    }
  };
  if (strictRoot(cwd)) walk(cwd, 0);
  trees.set(cwd, { at: Date.now(), mounts });
  return mounts;
}

/** The value of a folder: every entry, read as data (an object keyed by entry name). */
function folderValue(dir: string, cwd: string): Record<string, unknown> {
  const f = readFolder(dir);
  const out: Record<string, unknown> = {};
  for (const e of f.entries.values()) {
    if (e.clash) throw clashError(e.path, e.clash, cwd);
    out[e.name] = e.dir ? folderValue(e.path, cwd) : readDataFile(e.path);
  }
  return out;
}

/** Where a top-level name lives in the tree (a file or a folder), or undefined. */
export function treeEntry(
  head: string,
  cwd: string = process.cwd(),
): { path: string; dir: boolean } | undefined {
  const root = dataRoot(cwd);
  const f = readFolder(root);
  const e = f.entries.get(head.toLowerCase());
  const mount = mountsOf(cwd).get(head.toLowerCase());
  if (e && mount) throw clashError(e.path, mount, cwd);
  if (e) {
    if (e.clash) throw clashError(e.path, e.clash, cwd);
    // File and folder names ignore letter case when matched (Users finds users/); names further
    // down are matched as written by JSONata.
    return { path: e.path, dir: e.dir };
  }
  if (mount) return { path: mount, dir: true };
  return undefined;
}

/** The value of a top-level name in the data tree (users -> every file under users/), or undefined. */
export function treeValue(head: string, cwd: string = process.cwd()): unknown {
  const e = treeEntry(head, cwd);
  if (!e) return undefined;
  return e.dir ? folderValue(e.path, cwd) : readDataFile(e.path);
}

/** The top-level names of the tree (for pills, lists and suggestions). */
export function treeNames(cwd: string = process.cwd()): string[] {
  const names = [...readFolder(dataRoot(cwd)).entries.values()].map((e) => e.name);
  for (const m of mountsOf(cwd).values()) names.push(basename(m));
  return [...new Set(names)].sort();
}

/** Read a file by its path from the data root, strictly (file:apps/crm.yaml#prod). */
export function dataFile(path: string, cwd: string = process.cwd()): unknown {
  const full = resolve(dataRoot(cwd), path);
  if (!existsSync(full))
    throw new PbError('E_NOT_FOUND', `no file ${posix(path)} under the data root`, {
      fix: `paths start at ${posix(relative(cwd, dataRoot(cwd)) || '.')}`,
    });
  if (DATA_EXT.test(full)) return readDataFile(full);
  return readFileSync(full, 'utf8');
}

/** Forget cached folders and files (after files change). */
export function resetTree(): void {
  folders.clear();
  parsed.clear();
  trees.clear();
}
