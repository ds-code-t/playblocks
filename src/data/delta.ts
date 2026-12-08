// Deltas on references (Dan, voice, 2026-12-04 16:43 to 16:46, locked). Any referenced data (by
// key, path or file; a call's example payload is one case) can be changed just here: the
// reference stays a reference and the changes (set, delete, blank, required, linked fields) are
// kept apart and laid on top whenever it is used, so the original is never rewritten and a change
// to it shows through. A set of changes several tests need can be saved as a named piece
// (`data/deltas/<name>.yaml`) and used by name.
//
// Each delta records what it was built on: the original file's Git commit at that moment and its
// content hash (so an uncommitted original is pinned too). Nothing is synced with it; it lets
// people and agents see which version a delta was made against, and adapt it.
//
// In data a delta is written as `{ $delta: "<reference>", changes: [...], use: [...], base: {...} }`;
// it is worked out wherever data is resolved, so it can stand anywhere a value can.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve as resolvePath } from 'node:path';
import { PbError } from '../registry/index.ts';
import { isMissing, type PathPart, parsePath, walk } from './path.ts';
import { dataRoot, readDataFile, treeEntry } from './tree.ts';

export interface DeltaChange {
  op: 'set' | 'delete' | 'blank' | 'required' | 'link';
  path: string;
  /** For set: the new value. */
  value?: unknown;
  /** For link: the reference the field follows (a `{{ }}` reference without the braces). */
  to?: string;
}

export interface DeltaBase {
  /** The original's file, from the project folder. */
  file?: string;
  /** Its last Git commit when the delta was made (none when it was never committed). */
  commit?: string;
  /** True when the file had changes not yet committed. */
  uncommitted?: boolean;
  /** sha256 of the file's text. */
  hash?: string;
  at?: string;
}

export interface Delta {
  $delta: string;
  changes?: DeltaChange[];
  /** Named pieces from data/deltas/, laid on first, in order. */
  use?: string[];
  base?: DeltaBase;
}

export const isDelta = (v: unknown): v is Delta =>
  !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as Delta).$delta === 'string';

const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

function setAt(root: unknown, parts: PathPart[], value: unknown): unknown {
  if (!parts.length) return value;
  const base = (root && typeof root === 'object' ? root : typeof parts[0] === 'number' ? [] : {}) as Record<
    string,
    unknown
  >;
  const [p, ...rest] = parts;
  const key = typeof p === 'number' && Array.isArray(base) && p < 0 ? base.length + p : p!;
  (base as Record<string | number, unknown>)[key] = setAt(
    (base as Record<string | number, unknown>)[key],
    rest,
    value,
  );
  return base;
}

function deleteAt(root: unknown, parts: PathPart[]): void {
  const parent = walk(root, parts.slice(0, -1)) as Record<string | number, unknown> | unknown[];
  const k = parts.at(-1)!;
  if (Array.isArray(parent)) parent.splice(typeof k === 'number' && k < 0 ? parent.length + k : Number(k), 1);
  else delete (parent as Record<string, unknown>)[String(k)];
}

/**
 * Lay changes on a value. Changes that no longer fit the original (deleting or blanking what is
 * gone) are dropped and returned as stale, so nothing old comes back; required fields that end
 * up missing or blank are returned too.
 */
export function applyChanges(
  original: unknown,
  changes: DeltaChange[],
): { value: unknown; stale: DeltaChange[]; missing: string[] } {
  let value = clone(original);
  const stale: DeltaChange[] = [];
  const required: DeltaChange[] = [];
  for (const c of changes) {
    const parts = parsePath(c.path);
    const there = !isMissing(walk(value, parts));
    switch (c.op) {
      case 'set':
        value = setAt(value, parts, clone(c.value));
        break;
      case 'link':
        if (!c.to) throw new PbError('E_INPUT', `the link at ${c.path} needs "to"`);
        value = setAt(value, parts, `{{${c.to}}}`);
        break;
      case 'blank':
        if (there) value = setAt(value, parts, '');
        else stale.push(c);
        break;
      case 'delete':
        if (there) deleteAt(value, parts);
        else stale.push(c);
        break;
      case 'required':
        required.push(c);
        break;
      default:
        throw new PbError(
          'E_INPUT',
          `"${(c as DeltaChange).op}" is not set, delete, blank, required or link`,
        );
    }
  }
  const missing = required
    .filter((c) => {
      const v = walk(value, parsePath(c.path));
      return isMissing(v) || v === '' || v === null || v === undefined;
    })
    .map((c) => c.path);
  return { value, stale, missing };
}

/** A named piece of changes, from data/deltas/<name>.(yaml|yml|json). */
export function namedChanges(name: string, cwd = process.cwd()): DeltaChange[] {
  const dir = join(dataRoot(cwd), 'deltas');
  for (const ext of ['.yaml', '.yml', '.json']) {
    const f = join(dir, `${name}${ext}`);
    if (existsSync(f)) {
      const v = readDataFile(f) as { changes?: DeltaChange[] } | DeltaChange[];
      return Array.isArray(v) ? v : (v?.changes ?? []);
    }
  }
  throw new PbError('E_NOT_FOUND', `no named set of changes "${name}"`, {
    possibleCause: `this may be because there is no data/deltas/${name}.yaml`,
  });
}

/** Every change a delta lays on, named pieces first. */
export function changesOf(d: Delta, cwd = process.cwd()): DeltaChange[] {
  return [...(d.use ?? []).flatMap((n) => namedChanges(n, cwd)), ...(d.changes ?? [])];
}

/** The file a reference reads from, when it is one file (users.alice -> data/users/alice.yaml). */
export function fileOfRef(ref: string, cwd = process.cwd()): string | undefined {
  const r = ref.trim();
  if (r.startsWith('file:')) {
    const f = resolvePath(dataRoot(cwd), r.slice(5).split('#')[0]!);
    return existsSync(f) ? f : undefined;
  }
  let parts: PathPart[];
  try {
    parts = parsePath(r.replace(/^key:/, ''));
  } catch {
    return undefined;
  }
  const e = treeEntry(String(parts[0]), cwd);
  if (!e) return undefined;
  if (!e.dir) return e.path;
  let dir = e.path;
  for (const p of parts.slice(1)) {
    const name = String(p).toLowerCase();
    const hit = readdirSync(dir).find((n) => basename(n, extname(n)).toLowerCase() === name);
    if (!hit) return undefined;
    const full = join(dir, hit);
    if (!statSync(full).isDirectory()) return full;
    dir = full;
  }
  return undefined;
}

const git = (cwd: string, args: string[]) => {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};

/** What a delta is built on right now: the original's file, its last commit and its hash. */
export function baseOf(ref: string, cwd = process.cwd()): DeltaBase {
  const file = fileOfRef(ref, cwd);
  if (!file) return { at: new Date().toISOString() };
  const dir = dirname(file);
  const commit = git(dir, ['log', '-1', '--format=%H', '--', file]) || undefined;
  const uncommitted = git(dir, ['status', '--porcelain', '--', file]) !== '' || undefined;
  return {
    file: relative(cwd, file).split('\\').join('/'),
    ...(commit ? { commit } : {}),
    ...(uncommitted ? { uncommitted } : {}),
    hash: createHash('sha256').update(readFileSync(file)).digest('hex'),
    at: new Date().toISOString(),
  };
}

/** Make a delta on a reference, pinned to what the original is now. */
export function makeDelta(
  ref: string,
  changes: DeltaChange[] = [],
  use: string[] = [],
  cwd = process.cwd(),
): Delta {
  return { $delta: ref, ...(use.length ? { use } : {}), changes, base: baseOf(ref, cwd) };
}

/**
 * How a delta stands against its original now: whether the original changed since the delta was
 * made, which changes no longer fit, and which required fields are missing.
 */
export function deltaStatus(
  d: Delta,
  original: unknown,
  cwd = process.cwd(),
): { changed: boolean; madeAgainst?: DeltaBase; now: DeltaBase; stale: DeltaChange[]; missing: string[] } {
  const now = baseOf(d.$delta, cwd);
  const { stale, missing } = applyChanges(original, changesOf(d, cwd));
  return {
    changed: !!d.base?.hash && !!now.hash && d.base.hash !== now.hash,
    ...(d.base ? { madeAgainst: d.base } : {}),
    now,
    stale,
    missing,
  };
}

/** Adapt a delta to the original as it is now: drop the changes that no longer fit and re-pin it. */
export function adaptDelta(d: Delta, original: unknown, cwd = process.cwd()): Delta {
  const { stale } = applyChanges(original, d.changes ?? []);
  return { ...d, changes: (d.changes ?? []).filter((c) => !stale.includes(c)), base: baseOf(d.$delta, cwd) };
}

/** The original as it was when the delta was made, from Git (to go back to the old one). */
export function originalAt(d: Delta, cwd = process.cwd()): string | undefined {
  if (!d.base?.file || !d.base.commit) return undefined;
  // "<commit>:./<path>" is read from the folder git runs in (no top-level path to compare, which
  // differs in form on Windows).
  return git(cwd, ['show', `${d.base.commit}:./${d.base.file}`]) || undefined;
}
