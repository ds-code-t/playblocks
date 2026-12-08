// The key catalog (data-model decision 1). Any YAML or JSON file in the project is data, keyed
// by its file name: users.yaml with "admin:" gives users.admin. Folders never form part of a
// key, so files can move freely. Suffixes mark what is not plain data: name.call.yaml,
// name.flow.ts, name.selectors.yaml. A file may declare its own key with a top-level "key:".
// Two files claiming one key is an error naming both.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { PbError } from '../registry/index.ts';
import { yaml } from './yaml.ts';

/** Paths are shown with / on every OS. */
const posix = (p: string) => p.replaceAll('\\', '/');

export type EntryKind = 'data' | 'call' | 'flow' | 'selectors';

export interface Entry {
  key: string;
  kind: EntryKind;
  file: string;
  /** Another file claiming the same key: using the key is an error naming both. */
  clash?: string;
  /** Loaded lazily. */
  value?: unknown;
  loaded?: boolean;
}

/** Folders and files that are never data. */
export const IGNORED = new Set([
  'node_modules',
  '.git',
  '.playblocks',
  'playblocks-results',
  'test-results',
  'playwright-report',
  'dist',
  'build',
  'coverage',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'jsconfig.json',
  'biome.json',
  'biome.jsonc',
  '.eslintrc.json',
  'renovate.json',
  'vercel.json',
  'composer.json',
]);

const extra: string[] = [];

/** Add names (files or folders) the catalog skips, for example from the config. */
export function ignoreInCatalog(...names: string[]): void {
  extra.push(...names);
  catalogs.clear();
}

const catalogs = new Map<string, Map<string, Entry>>();
const scannedAt = new Map<string, number>();
// Test workers scan once; long-running processes (the Workbench, the hub) rescan after a pause,
// so new or moved files are found without a restart.
const TTL = process.env.TEST_WORKER_INDEX !== undefined ? Number.POSITIVE_INFINITY : 3000;

function kindAndStem(name: string): { kind: EntryKind; stem: string } | undefined {
  let m = /^(.+)\.call\.(ya?ml|json|ts)$/i.exec(name);
  if (m) return { kind: 'call', stem: m[1] };
  m = /^(.+)\.flow\.ts$/i.exec(name);
  if (m) return { kind: 'flow', stem: m[1] };
  m = /^(.+)\.selectors\.(ya?ml|json)$/i.exec(name);
  if (m) return { kind: 'selectors', stem: m[1] };
  m = /^(.+)\.(ya?ml|json)$/i.exec(name);
  if (m) return { kind: 'data', stem: m[1] };
  return undefined;
}

function parseFile(file: string): unknown {
  const text = readFileSync(file, 'utf8');
  try {
    return /\.json$/i.test(file) ? JSON.parse(text) : yaml(text);
  } catch (e) {
    throw new PbError('E_INPUT', `cannot read ${file}: ${(e as Error).message}`);
  }
}

/** Find every catalog file under root (cached per root). */
export function catalog(root: string = process.cwd()): Map<string, Entry> {
  const have = catalogs.get(root);
  if (have && Date.now() - (scannedAt.get(root) ?? 0) < TTL) return have;
  scannedAt.set(root, Date.now());
  const out = new Map<string, Entry>();
  const skip = new Set([...IGNORED, ...extra]);
  // Element types in profile folders (profiles/<Name>/*.selectors.yaml, G116) belong to their
  // profile, put in force by the profile setting: the catalog leaves them out.
  const walk = (dir: string, depth: number, inProfile = false) => {
    if (depth > 8) return;
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (skip.has(name) || name.startsWith('.')) continue;
      const full = join(dir, name);
      let st: ReturnType<typeof statSync>;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        walk(full, depth + 1, inProfile || (depth === 0 && name === 'profiles'));
        continue;
      }
      const ks = kindAndStem(name);
      if (!ks) continue;
      if (inProfile && ks.kind === 'selectors') continue;
      if (inProfile && depth === 2 && name === 'profile.yaml') continue;
      let key = ks.stem;
      // A data file may name its own key.
      if (ks.kind !== 'flow' && /\.(ya?ml|json)$/i.test(name)) {
        const text = readFileSync(full, 'utf8');
        let own: string | undefined;
        if (/\.json$/i.test(name)) {
          // Only a top-level "key" field names the key (a nested one is ordinary data).
          if (/"\$?key"/.test(text)) {
            try {
              const v = JSON.parse(text) as { key?: unknown; $key?: unknown };
              const k = v && typeof v === 'object' && !Array.isArray(v) ? (v.$key ?? v.key) : undefined;
              if (typeof k === 'string') own = k;
            } catch {
              // a broken file is reported when its key is used
            }
          }
        } else own = /^\$?key:\s*["']?([\w.-]+)["']?\s*$/m.exec(text.slice(0, 400))?.[1];
        if (own) key = own;
      }
      const id = ks.kind === 'data' ? key : `${ks.kind}:${key}`;
      const prev = out.get(id);
      if (prev) {
        prev.clash = full;
        continue;
      }
      out.set(id, { key, kind: ks.kind, file: full });
    }
  };
  walk(root, 0);
  catalogs.set(root, out);
  return out;
}

/** Forget cached catalogs (after files change). */
export function resetCatalog(): void {
  catalogs.clear();
}

function checkClash(e: Entry, root: string): void {
  if (e.clash)
    throw new PbError(
      'E_INPUT',
      `two files claim the key "${e.key}": ${posix(relative(root, e.file))} and ${posix(relative(root, e.clash))}`,
      {
        possibleCause:
          'this may be because two files ended up with the same key (each key belongs to one file; a key: line gives a file another)',
      },
    );
}

/** The value of a data key's file (without the "key:" line), loaded on first use. */
export function entryValue(e: Entry, root: string = process.cwd()): unknown {
  checkClash(e, root);
  if (!e.loaded) {
    const v = parseFile(e.file);
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      (typeof (v as { key?: unknown }).key === 'string' || typeof (v as { $key?: unknown }).$key === 'string')
    ) {
      // The file's own key ($key, or the older key:) names it; it is not part of the value.
      const { key: _k, $key: _dk, ...rest } = v as Record<string, unknown>;
      e.value = rest;
    } else e.value = v;
    e.loaded = true;
  }
  return e.value;
}

/** A top-level data key from the files layer (users -> the content of users.yaml). */
export function fileValue(head: string, root: string = process.cwd()): unknown {
  const e = catalog(root).get(head);
  return e ? entryValue(e, root) : undefined;
}

/** Every key the catalog knows, with its kind and file (for keys list / where). */
export function catalogKeys(
  root: string = process.cwd(),
): { key: string; kind: EntryKind; file: string; clash?: string }[] {
  return [...catalog(root).values()]
    .map((e) => ({
      key: e.key,
      kind: e.kind,
      file: posix(relative(root, e.file) || basename(e.file)),
      ...(e.clash ? { clash: posix(relative(root, e.clash)) } : {}),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

/** The entry for a key of a kind (call, flow, selectors), or undefined. */
export function catalogEntry(
  key: string,
  kind: EntryKind = 'data',
  root: string = process.cwd(),
): Entry | undefined {
  const e = catalog(root).get(kind === 'data' ? key : `${kind}:${key}`);
  if (e) checkClash(e, root);
  return e;
}
