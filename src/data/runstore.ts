// The run's map: one map for the whole run, shared by all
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
import { runFolder } from './large.ts';
import { ValueMap, type WrittenMap } from './map.ts';
import { type SaveOptions, saveValue } from './save.ts';
import { Scope } from './scope.ts';
import { openPost, syncPost } from './syncpost.ts';
import { writeKept } from './written.ts';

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

type RemoteMap = NonNullable<ReturnType<typeof remoteMap>>;

const mapPost = (r: RemoteMap, body: Record<string, unknown>) =>
  [
    r.url,
    { ...body, run: r.run },
    { headers: { 'x-pb-local-key': r.key }, ...(r.fp ? { fingerprint: r.fp } : {}) },
  ] as const;

function resultOf(a: { status: number; json: any }): any {
  if (!a.json?.ok) throw new PbError('E_STATE', `the run map: ${a.json?.err?.msg ?? `HTTP ${a.status}`}`);
  return a.json.result;
}

const mapCall = (r: RemoteMap, body: Record<string, unknown>): any => resultOf(syncPost(...mapPost(r, body)));

let remoteCache: { at: number; map: ValueMap } | undefined;

/** What of saved values is secret, for a worker that reads them to know it for what it is. */
interface StoredSecrets {
  secrets?: string[];
  /** The masked texts in them, by the key that stands for each. */
  masked?: Record<string, string>;
}

/** The run's map as it is written, with the secrets in it. */
interface RunFile extends WrittenMap, StoredSecrets {}

// Which secrets a value holds, and being told of them: the template module hands both in, which data
// cannot import.
let secretsIn: (value: unknown) => Required<StoredSecrets> = () => ({ secrets: [], masked: {} });
let tellSecrets: (s: StoredSecrets) => void = () => {};
export function useStoredSecrets(inside: typeof secretsIn, tell: typeof tellSecrets): void {
  secretsIn = inside;
  tellSecrets = tell;
}

/** What was just read of the run's map: its secrets are secrets here too. */
function known(d: RunFile): ValueMap {
  tellSecrets(d);
  return ValueMap.from('run', d);
}

/** The secrets beside a map as it was, and those in what was put into it since. */
const secretsBeside = (d: RunFile, put: unknown[]): StoredSecrets => {
  const more = put.map((v) => secretsIn(writeKept(v)));
  const secrets = [...new Set([...(d.secrets ?? []), ...more.flatMap((x) => x.secrets)])];
  const masked = Object.assign({}, d.masked, ...more.map((x) => x.masked)) as Record<string, string>;
  return {
    ...(secrets.length ? { secrets } : {}),
    ...(Object.keys(masked).length ? { masked } : {}),
  };
};

/** Where the run's map is kept: the run's folder in the results (PLAYBLOCKS_RESULTS_DIR), or the live sessions' own. */
export const runStoreFile = (): string => join(runFolder(), 'store.json');

let cache: { file: string; stamp: string; map: ValueMap } | undefined;

/**
 * Another text each time a file is written anew, and none while it is not there. Two writes in one
 * moment have one time, and each is a file of its own.
 */
function stampOf(file: string): string {
  const s = statSync(file, { throwIfNoEntry: false });
  return s ? `${s.mtimeMs} ${s.ino} ${s.size}` : '';
}

const readFile = (file: string): RunFile =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as RunFile) : {};

/**
 * What the whole run holds: values saved to it by any test in any worker, re-read when another worker
 * changed it. In this computer's file large values are references to theirs, so the file every worker
 * re-reads stays small. A run map held by another machine keeps its values as they are.
 */
export function runMap(): ValueMap {
  const r = remoteMap();
  if (r) {
    // Reads are kept a quarter second (a step reads many names at once), and for as long as a request
    // left open there says that nothing changed; own writes drop the copy.
    if (remoteCache && (followed?.stands || Date.now() - remoteCache.at < 250)) return remoteCache.map;
    const map = known((mapCall(r, { op: 'read' }) ?? {}) as RunFile);
    remoteCache = { at: Date.now(), map };
    return map;
  }
  const file = runStoreFile();
  const stamp = stampOf(file);
  if (cache?.file !== file || cache.stamp !== stamp) cache = { file, stamp, map: known(readFile(file)) };
  return cache.map;
}

/** How long a request that waits for a change stays open before it is answered with none. */
const OPEN_MS = 20_000;

/**
 * This computer's file of the run's map, once it is another than at `since`; as it is after a while, or
 * once nobody asks any more.
 */
export async function runMapChanged(since: unknown, asked: () => boolean): Promise<{ at: string }> {
  for (const end = Date.now() + OPEN_MS; ; await new Promise((r) => setTimeout(r, 100))) {
    const at = stampOf(runStoreFile());
    if (at !== since || Date.now() > end || !asked()) return { at };
  }
}

/** The run's map held by another machine, followed: by how many, and whether what was read of it stands. */
let followed: { by: number; stands: boolean; stop?: () => void } | undefined;

/**
 * Follow the run's map until told to stop. One this computer holds is a file that each read looks at, so
 * there is nothing to do; where another machine holds it, one request stays open there until the map
 * changes, and what was read of it stands meanwhile, so looking again and again asks nothing.
 */
export function followRunMap(): () => void {
  const r = remoteMap();
  if (!r) return () => {};
  if (!followed) void follow(r, (followed = { by: 0, stands: false }));
  const mine = followed;
  mine.by++;
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    if (--mine.by) return;
    if (followed === mine) followed = undefined;
    mine.stop?.();
  };
}

async function follow(r: RemoteMap, f: NonNullable<typeof followed>): Promise<void> {
  let at: string | undefined;
  // It starts once the one who asked is counted.
  await Promise.resolve();
  while (f.by) {
    const open = openPost(...mapPost(r, { op: 'wait', since: at }));
    f.stop = open.stop;
    try {
      const now = (resultOf(await open.answer) as { at: string }).at;
      // What was read before the first answer, or before a change, stands no longer.
      if (now !== at) remoteCache = undefined;
      at = now;
      f.stands = true;
    } catch {
      // Nothing is told of it now: reads ask for themselves until it can be followed again.
      at = undefined;
      f.stands = false;
      if (f.by) await new Promise((r) => setTimeout(r, 1000).unref());
    }
  }
}

/** The run's map for another machine, which holds none of this one's files: every value as it is. */
export function runMapToSend(): RunFile {
  const d = readFile(runStoreFile());
  return { ...known(d).written(true), ...secretsBeside(d, []) };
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
      if (Date.now() - start > 30_000) throw new PbError('E_TIMEOUT', 'waited too long for the run map');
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

/** Change the run's map under its lock (another worker's change is never lost); `fn` gives what it put into it. */
export function updateRunMap(fn: (map: ValueMap) => unknown[]): void {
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
      const d = (mapCall(r, { op: 'read' }) ?? {}) as RunFile;
      const map = known(d);
      const put = fn(map);
      mapCall(r, { op: 'write', token, data: { ...map.written(true), ...secretsBeside(d, put) } });
    } finally {
      remoteCache = undefined;
      mapCall(r, { op: 'unlock', token });
    }
    return;
  }
  const file = runStoreFile();
  lock(file, () => {
    const d = readFile(file);
    const map = known(d);
    const put = fn(map);
    const part = `${file}.${process.pid}.tmp`;
    writeFileSync(part, JSON.stringify({ ...map.written(), ...secretsBeside(d, put) }));
    renameSync(part, file);
    cache = undefined;
  });
}

/** Save to the run, with the same saving rules and marks as any other save. */
export function saveToRun(path: string, value: unknown, opts: SaveOptions = {}): unknown[] {
  let kept: unknown[] = [];
  updateRunMap((map) => {
    kept = saveValue(new Scope('run', 'the run', undefined, map), path, value, opts);
    return kept;
  });
  return kept;
}
