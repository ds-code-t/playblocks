// The data tree (Dan, 2026-12-02, new calls 3 and 4). The data root (a `data/` folder at the top
// of the project by default, or PLAYBLOCKS_DATA_ROOT, or setDataRoot) is one nested value: folder
// and file names, without their extensions, are the names of its parts, so data/users/alice.yaml
// is users.alice. Kind folders (users, apps, pages, calls, flows, selectors, categories) that live
// elsewhere in the project are mounted under their usual name. Within one folder, two entries
// whose names are the same after dropping the extension and ignoring letter case, spaces and
// punctuation (a file and a folder too) are a hard error naming both (Dan, 2026-12-06, design part
// 7: "Maps"); it is checked at load (`checkTreeNames`, the run's start) and before a push
// (`playblocks data.names`). Keys inside files keep their exact case. The tree is the global map:
// read-only for the run (a run never writes these files; saving a value under the same name keeps
// it in the run's own maps, which shadow it). Every path into it goes through one selector
// (`selectTreePath`, below, and `selectPath` in path.ts for paths below a file).
//
// Data is data everywhere: a file holds plain data, and what an entry means comes from the step
// that uses it. YAML, JSON and TypeScript data files are read (a TypeScript file's default export,
// or its named exports); the Workbench never runs them, the run loads them.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join, relative, resolve } from 'node:path';
import { PbError } from '../registry/index.ts';
import { IGNORED } from './catalog.ts';
import { parsePath, selectPath } from './path.ts';
import { yaml } from './yaml.ts';
import { toPosix } from '../paths/index.ts';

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

interface Folder {
  dir: string;
  /** Lower-cased name -> the entry (a folder or a file). */
  entries: Map<string, { name: string; path: string; dir: boolean; clash?: string }>;
}

const folders = new Map<string, { at: number; f: Folder }>();
const parsed = new Map<string, { mtime: number; value: unknown }>();
const trees = new Map<string, { at: number; mounts: Map<string, string> }>();
const TTL = process.env.TEST_WORKER_INDEX !== undefined ? Number.POSITIVE_INFINITY : 3000;

/**
 * A name as the tree compares it: no extension, letter case, spaces and punctuation ignored
 * (Dan, 2026-12-06: "Order Items.yaml", "order-items/" and "orderItems.json" are one name).
 */
export function treeNameKey(name: string): string {
  return stemOf(name)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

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
    const k = treeNameKey(stem) || stem.toLowerCase();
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
    `two entries share one name: ${toPosix(relative(cwd, a))} and ${toPosix(relative(cwd, b))}`,
    {
      possibleCause:
        'this may be because the two names are the same once the file extension, letter case, spaces and punctuation are ignored (a file and a folder count too)',
    },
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
  const e = f.entries.get(treeNameKey(head) || head.toLowerCase());
  const mount = [...mountsOf(cwd).entries()].find(([k]) => treeNameKey(k) === treeNameKey(head))?.[1];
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
    throw new PbError('E_NOT_FOUND', `no file ${toPosix(path)} under the data root`, {
      possibleCause: `this may be because the path is not read from ${toPosix(relative(cwd, dataRoot(cwd)) || '.')}, where data paths start`,
    });
  if (DATA_EXT.test(full)) return readDataFile(full);
  return readFileSync(full, 'utf8');
}

/** One name clash in the tree: two entries of one parent folder that read as the same name. */
export interface NameClash {
  folder: string;
  names: string[];
  /** The name both read as (no extension, case, spaces and punctuation ignored). */
  as: string;
}

/**
 * Every name clash in the data tree and the mounted kind folders (Dan, 2026-12-06: a hard error at
 * load and before a push). Reads folder names only; no file is parsed.
 */
export function treeNameClashes(cwd: string = process.cwd()): NameClash[] {
  const out: NameClash[] = [];
  const seenDirs = new Set<string>();
  const visit = (dir: string, depth: number) => {
    if (depth > 12 || seenDirs.has(dir)) return;
    seenDirs.add(dir);
    let names: string[] = [];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    const byKey = new Map<string, string[]>();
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
      const k = treeNameKey(isDir ? name : stemOf(name)) || name.toLowerCase();
      byKey.set(k, [...(byKey.get(k) ?? []), isDir ? `${name}/` : name]);
      if (isDir) visit(path, depth + 1);
    }
    for (const [k, list] of byKey)
      if (list.length > 1) out.push({ folder: toPosix(relative(cwd, dir)) || '.', names: list, as: k });
  };
  const root = dataRoot(cwd);
  // The project folder itself as the data root (no data/ folder): only data names count there.
  if (strictRoot(cwd)) visit(root, 0);
  else {
    const before = out.length;
    visit(root, 0);
    // Without a data folder the project's own folders (src, node_modules, tests) are not data.
    out.splice(before, out.length - before, ...out.slice(before).filter((c) => c.folder === '.'));
  }
  try {
    for (const m of mountsOf(cwd).values()) visit(m, 0);
  } catch (e) {
    if (e instanceof PbError) {
      const m = /: (.*) and (.*)$/.exec(e.message);
      if (m) out.push({ folder: '(kind folders)', names: [m[1], m[2]], as: '' });
    } else throw e;
  }
  return out;
}

/** The load check: a hard error naming every clash (the run's start calls it). */
export function checkTreeNames(cwd: string = process.cwd()): void {
  const c = treeNameClashes(cwd);
  if (!c.length) return;
  throw new PbError(
    'E_INPUT',
    `names clash in the data tree: ${c.map((x) => `${x.folder}: ${x.names.join(' and ')}`).join('; ')}`,
    {
      possibleCause:
        'this may be because each pair is the same name once the file extension, letter case, spaces and punctuation are ignored (a file and a folder count too)',
    },
  );
}

/**
 * The tree's one path selector for names (Dan, 2026-12-06: "one selector for every path into
 * it"): the leading names of a path, written as the tree writes them, as far as they go through
 * folders and files. `Users.Alice Smith.role` reads users/alice-smith.yaml's role, and the
 * answer is the names as written: ['users', 'alice-smith', 'role']. Names inside a file are left
 * as written (keys keep their exact case).
 */
export function canonicalTreeNames(names: string[], cwd: string = process.cwd()): string[] {
  if (!names.length) return names;
  const out = [...names];
  const head = treeEntry(names[0], cwd);
  if (!head) return out;
  const root = dataRoot(cwd);
  const rootEntry = readFolder(root).entries.get(treeNameKey(names[0]) || names[0].toLowerCase());
  out[0] = rootEntry ? rootEntry.name : basename(head.path);
  let dir = head.dir ? head.path : undefined;
  for (let i = 1; i < names.length && dir; i++) {
    const e = readFolder(dir).entries.get(treeNameKey(names[i]) || names[i].toLowerCase());
    if (!e) break;
    out[i] = e.name;
    dir = e.dir ? e.path : undefined;
  }
  return out;
}

/**
 * Read a path from the global map (the data tree) through the one selector: the leading names
 * matched as the tree matches names, the rest by `selectPath`. Undefined when it is not there.
 */
export function selectTreePath(path: string, cwd: string = process.cwd()): unknown {
  const parts = parsePath(path);
  const names: string[] = [];
  for (const p of parts) {
    if (typeof p !== 'string') break;
    names.push(p);
  }
  const canon = canonicalTreeNames(names, cwd);
  const all = [...canon, ...parts.slice(canon.length)];
  const head = treeValue(String(all[0]), cwd);
  if (head === undefined) return undefined;
  return all.length === 1 ? head : selectPath(head, all.slice(1));
}

/** Forget cached folders and files (after files change). */
export function resetTree(): void {
  folders.clear();
  parsed.clear();
  trees.clear();
}
