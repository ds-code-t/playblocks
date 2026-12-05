// The run store (Dan, 2026-12-02, new call 5): one global store for the whole run, shared by all
// tests and all parallel workers. Workers are separate processes, so it is a small file with a
// lock, not memory. Any test can save to it, read it and change it; the next run starts without
// it (the reporter deletes it when a run starts). Using it is always opt-in (principle 15).
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { PbError } from '../registry/index.ts';
import { type Mark, markName, type SaveOptions, saveValue } from './save.ts';
import { Scope, useRunStore, type ValueMeta } from './scope.ts';

export interface RunStoreData {
  values: Record<string, unknown>;
  history: Record<string, unknown[]>;
  marks?: Record<string, Mark>;
  /** The run map's entries (2026-12-04): fixed id, when, from where, which test saved it last. */
  meta?: Record<string, ValueMeta>;
}

/** Where the run store lives: the results folder (PLAYBLOCKS_RESULTS_DIR), in .run-store. */
export function runStoreFile(): string {
  const dir = process.env.PLAYBLOCKS_RESULTS_DIR ?? join(process.cwd(), 'playblocks-results');
  return join(dir, '.run-store', 'store.json');
}

let cache: { file: string; mtime: number; data: RunStoreData } | undefined;

/** The run store as it is now (re-read when another worker changed it). */
export function readRunStore(): RunStoreData {
  const file = runStoreFile();
  if (!existsSync(file)) return { values: {}, history: {} };
  const mtime = statSync(file).mtimeMs;
  if (cache && cache.file === file && cache.mtime === mtime) return cache.data;
  const data = JSON.parse(readFileSync(file, 'utf8')) as RunStoreData;
  cache = { file, mtime, data };
  return data;
}

function lock<T>(file: string, fn: () => T): T {
  mkdirSync(join(file, '..'), { recursive: true });
  const l = `${file}.lock`;
  const start = Date.now();
  for (;;) {
    try {
      closeSync(openSync(l, 'wx'));
      break;
    } catch {
      try {
        if (Date.now() - statSync(l).mtimeMs > 10_000) rmSync(l, { force: true });
      } catch {
        // gone already
      }
      if (Date.now() - start > 30_000) throw new PbError('E_TIMEOUT', 'waited too long for the run store');
      // A short busy wait: saves are tiny and synchronous.
      const until = Date.now() + 5;
      while (Date.now() < until) {
        // wait
      }
    }
  }
  try {
    return fn();
  } finally {
    rmSync(l, { force: true });
  }
}

/** Change the run store under its lock (another worker's change is never lost). */
export function updateRunStore(fn: (d: RunStoreData) => void): void {
  const file = runStoreFile();
  lock(file, () => {
    const d: RunStoreData = existsSync(file)
      ? (JSON.parse(readFileSync(file, 'utf8')) as RunStoreData)
      : { values: {}, history: {} };
    fn(d);
    const part = `${file}.${process.pid}.tmp`;
    writeFileSync(part, JSON.stringify(d));
    renameSync(part, file);
    cache = undefined;
  });
}

/** Save to the run store, with the same saving rules and marks as any other save. */
export function saveToRun(path: string, value: unknown, opts: SaveOptions = {}): unknown[] {
  let kept: unknown[] = [];
  updateRunStore((d) => {
    const s = new Scope('run', 'the run store');
    for (const [k, v] of Object.entries(d.values)) s.values.set(k, v);
    for (const [k, h] of Object.entries(d.history)) s.history.set(k, h);
    for (const [p, m] of Object.entries(d.marks ?? {})) markName(s, p, m, 'the run store');
    for (const [k, m] of Object.entries(d.meta ?? {})) s.meta.set(k, m);
    kept = saveValue(s, path, value, opts);
    d.values = Object.fromEntries(s.values);
    d.history = Object.fromEntries(s.history);
    d.meta = Object.fromEntries(s.meta);
    if (opts.mark) d.marks = { ...(d.marks ?? {}), [path]: { ...(d.marks?.[path] ?? {}), ...opts.mark } };
  });
  return kept;
}

useRunStore((k) => {
  const d = readRunStore();
  return Object.hasOwn(d.values, k) ? d.values[k] : undefined;
});
