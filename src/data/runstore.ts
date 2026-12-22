// The run store: one global store for the whole run, shared by all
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
import { isLargeRef, keepLarge, openLarge, runFolder } from './large.ts';
import { Scope, useRunStore, type ValueMeta } from './scope.ts';
import { syncPost } from './syncpost.ts';
import { readKept, writeKept } from './written.ts';

/**
 * Where the run map is held when it is not this computer's file: in
 * whole-run mode the tests run on a machine and the map is held by the initiator, reached through
 * the machine's own server (which keeps it for the run when no initiator serves it). Set by the
 * run's start: PLAYBLOCKS_RUN_MAP (the server's https address), PLAYBLOCKS_RUN_MAP_KEY (the
 * machine's local key), PLAYBLOCKS_RUN_MAP_FP (its certificate), PLAYBLOCKS_RUN_MAP_RUN (the run).
 */
function remoteMap(): { url: string; key: string; fp?: string; run: string } | undefined {
  const url = process.env.PLAYBLOCKS_RUN_MAP;
  if (!url) return undefined;
  return {
    url: `${url.replace(/\/$/, '')}/pb/map`,
    key: process.env.PLAYBLOCKS_RUN_MAP_KEY ?? '',
    ...(process.env.PLAYBLOCKS_RUN_MAP_FP ? { fp: process.env.PLAYBLOCKS_RUN_MAP_FP } : {}),
    run: process.env.PLAYBLOCKS_RUN_MAP_RUN ?? process.env.PLAYBLOCKS_LAUNCH_ID ?? 'run',
  };
}

function mapCall(r: NonNullable<ReturnType<typeof remoteMap>>, body: Record<string, unknown>): any {
  const a = syncPost(
    r.url,
    { ...body, run: r.run },
    { headers: { 'x-pb-local-key': r.key }, ...(r.fp ? { fingerprint: r.fp } : {}) },
  );
  if (!a.json?.ok) throw new PbError('E_STATE', `the run map: ${a.json?.err?.msg ?? `HTTP ${a.status}`}`);
  return a.json.result;
}

let remoteCache: { at: number; data: RunStoreData } | undefined;

interface RunStoreData {
  values: Record<string, unknown>;
  history: Record<string, unknown[]>;
  marks?: Record<string, Mark>;
  /** The run map's entries: fixed id, when, from where, which test saved it last. */
  meta?: Record<string, ValueMeta>;
  /** Ordered linked maps' entry keys, aligned with their history. */
  linked?: Record<string, string[]>;
  /** The secrets in what is saved: a worker that reads the store knows them for what they are. */
  secrets?: string[];
}

// Which secrets a value holds, and being told of one: the template module hands both in, which data
// cannot import.
let secretsIn: (value: unknown) => string[] = () => [];
let tellSecret: (value: string) => void = () => {};
export function useStoredSecrets(inside: typeof secretsIn, tell: typeof tellSecret): void {
  secretsIn = inside;
  tellSecret = tell;
}

/** Note the secrets in what goes into the run store beside it. */
export function noteStoredSecrets(d: RunStoreData, value: unknown): void {
  const found = secretsIn(writeKept(value));
  if (found.length) d.secrets = [...new Set([...(d.secrets ?? []), ...found])];
}

/** What a worker just read of the run store: its secrets are secrets here too. */
function known(d: RunStoreData): RunStoreData {
  for (const s of d.secrets ?? []) tellSecret(s);
  return d;
}

/** Where the run store lives: the run's folder in the results (PLAYBLOCKS_RESULTS_DIR), or the live sessions' own. */
export const runStoreFile = (): string => join(runFolder(), 'store.json');

let cache: { file: string; mtime: number; data: RunStoreData } | undefined;

/** Every value of the store, the latest and the history's, made another way. */
const everyValue = (d: RunStoreData, make: (v: unknown) => unknown): RunStoreData => ({
  ...d,
  values: Object.fromEntries(Object.entries(d.values ?? {}).map(([k, v]) => [k, make(v)])),
  history: Object.fromEntries(Object.entries(d.history ?? {}).map(([k, h]) => [k, h.map(make)])),
});

/**
 * Values are written with what they were read as, and large ones in this computer's file as references
 * to theirs (when a value is saved to the run, the run store holds the same reference), so the file
 * every worker re-reads stays small. Reading opens the latest values; the history's stay references
 * until asked. A run map held by another machine keeps its values as they are.
 */
const pack = (d: RunStoreData): RunStoreData => everyValue(d, (v) => keepLarge(writeKept(v)));
function unpack(given: RunStoreData): RunStoreData {
  const d = everyValue(given, readKept);
  for (const [k, v] of Object.entries(d.values)) if (isLargeRef(v)) d.values[k] = openLarge(v);
  return d;
}

/** The run store as it is now (re-read when another worker changed it). */
export function readRunStore(): RunStoreData {
  const r = remoteMap();
  if (r) {
    // Reads are kept a quarter second (a step reads many names at once); own writes drop the copy.
    if (remoteCache && Date.now() - remoteCache.at < 250) return remoteCache.data;
    const data = known(unpack((mapCall(r, { op: 'read' }) ?? {}) as RunStoreData));
    remoteCache = { at: Date.now(), data };
    return data;
  }
  const file = runStoreFile();
  if (!existsSync(file)) return { values: {}, history: {} };
  const mtime = statSync(file).mtimeMs;
  if (cache && cache.file === file && cache.mtime === mtime) return cache.data;
  const data = known(unpack(JSON.parse(readFileSync(file, 'utf8')) as RunStoreData));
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
  const r = remoteMap();
  if (r) {
    const start = Date.now();
    let token: string | undefined;
    while (!token) {
      const l = mapCall(r, { op: 'lock' }) as { locked: boolean; token?: string };
      if (l.locked) token = l.token;
      else if (Date.now() - start > 30_000) throw new PbError('E_TIMEOUT', 'waited too long for the run map');
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
    try {
      const d = unpack((mapCall(r, { op: 'read' }) ?? {}) as RunStoreData);
      fn(d);
      mapCall(r, { op: 'write', token, data: everyValue(d, writeKept) });
    } finally {
      remoteCache = undefined;
      mapCall(r, { op: 'unlock', token });
    }
    return;
  }
  const file = runStoreFile();
  lock(file, () => {
    const d: RunStoreData = existsSync(file)
      ? unpack(JSON.parse(readFileSync(file, 'utf8')) as RunStoreData)
      : { values: {}, history: {} };
    fn(d);
    const part = `${file}.${process.pid}.tmp`;
    writeFileSync(part, JSON.stringify(pack(d)));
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
    for (const [k, l] of Object.entries(d.linked ?? {})) s.linked.set(k, l);
    kept = saveValue(s, path, value, opts);
    d.values = Object.fromEntries(s.values);
    d.history = Object.fromEntries(s.history);
    d.meta = Object.fromEntries(s.meta);
    if (s.linked.size) d.linked = Object.fromEntries(s.linked);
    noteStoredSecrets(d, kept);
    if (opts.mark) d.marks = { ...(d.marks ?? {}), [path]: { ...(d.marks?.[path] ?? {}), ...opts.mark } };
  });
  return kept;
}

useRunStore((k) => {
  const d = readRunStore();
  return Object.hasOwn(d.values, k) ? d.values[k] : undefined;
});
