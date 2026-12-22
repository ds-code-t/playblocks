// Read side of run records: scanning the results folder, the run a reference leads to (`runOf`) and
// the name that leads to a run (`ptrOf`). Everything here can be rebuilt from the record files.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PbError } from '../registry/index.ts';
import { type LaunchRecord, RESULTS_DIR, type RunRecord } from './model.ts';
import { runPointer } from './paths.ts';

export function resultsDir(cwd: string, env = process.env): string {
  return resolve(cwd, env.PLAYBLOCKS_RESULTS_DIR ?? RESULTS_DIR);
}

function readJson<T>(file: string): T | undefined {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

export function listLaunches(dir: string): LaunchRecord[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((d) => readJson<LaunchRecord>(join(dir, d, 'launch.json')))
    .filter((l): l is LaunchRecord => !!l)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/** Records read together, and what each is called: worked out when the first of them is named. */
interface ReadWith {
  dir: string;
  /** Every record of the folder, when all were read. */
  all?: RunRecord[];
  names?: Map<string, string>;
}
const readWith = new WeakMap<RunRecord, ReadWith>();

export function listRecords(dir: string, launch?: string): RunRecord[] {
  const out: RunRecord[] = [];
  for (const l of listLaunches(dir)) {
    if (launch && !l.id.startsWith(launch)) continue;
    const ld = join(dir, l.id);
    for (const d of readdirSync(ld)) {
      const p = join(ld, d);
      if (!statSync(p).isDirectory()) continue;
      const r = readJson<RunRecord>(join(p, 'record.json'));
      if (r) out.push(r);
    }
  }
  out.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const together: ReadWith = { dir, ...(launch ? {} : { all: out }) };
  for (const r of out) readWith.set(r, together);
  return out;
}

const pointerOf = (r: RunRecord): string => runPointer(r.test.id, r.retry);

/** What names a run: its record's id, its test's id and which retry it is. */
interface Named {
  id: string;
  test: string;
  retry: number;
}

/**
 * The name of each run a pointer leads to, by its record's id: the newest under a pointer that no
 * other test shares. Any other run is named by its id. The runs come newest first.
 */
export function pointersOf(runs: Named[]): Map<string, string> {
  const under = new Map<string, Named[]>();
  for (const r of runs) {
    const ptr = runPointer(r.test, r.retry);
    const list = under.get(ptr);
    if (list) list.push(r);
    else under.set(ptr, [r]);
  }
  return new Map(
    [...under].flatMap(([ptr, list]) =>
      list.every((r) => r.test === list[0]!.test) ? [[list[0]!.id, ptr] as const] : [],
    ),
  );
}

/**
 * The shortest name that leads to this very run: its pointer (`r1a2b`, `r1a2b.1` for a retry) while it
 * is the newest under it and no other test shares it, else its record id.
 */
export function ptrOf(r: RunRecord): string {
  const read = readWith.get(r);
  if (!read) return pointerOf(r);
  if (!read.names) {
    const all = read.all ?? listRecords(read.dir);
    read.names = pointersOf(all.map((x) => ({ id: x.id, test: x.test.id, retry: x.retry })));
    read.all = undefined;
  }
  return read.names.get(r.id) ?? r.id;
}

/**
 * Calls written as a run ended name it by its pointer, which led to it then; told later, they name it
 * by what leads to it now.
 */
export function callsNow(r: RunRecord, calls: readonly string[]): string[] {
  const [was, now] = [pointerOf(r), ptrOf(r)];
  return calls.map((c) =>
    c
      .split(' ')
      .map((word) => (word === was || word.startsWith(`${was}/`) ? now + word.slice(was.length) : word))
      .join(' '),
  );
}

/**
 * A pointer into a run taken apart: what leads to the run, and what in it (`e212`, `d3`, `st9`,
 * `e10..e40`, `t1000..5000`). A run named by its record's id has a slash in its name.
 */
export function inRun(ptr: string): { run: string; at?: string } {
  const m = /^(.+)\/((?:e|d|st|t)\d+(?:\.\.e?\d+)?)$/.exec(ptr);
  return m ? { run: m[1], at: m[2] } : { run: ptr };
}

/** What a run's reference may be, for the operations that take one. */
export const RUN_REF = 'a run pointer (r1a2b), a record id or a unique part of one';

/**
 * A run from its pointer (the newest of that test; a pointer two tests share is refused, never
 * guessed at), its record id, or a unique fragment of it.
 */
export function runOf(dir: string, ref: string): RunRecord {
  const all = listRecords(dir);
  const named = all.filter((r) => pointerOf(r) === ref);
  const newest = named.filter((r, i) => named.findIndex((x) => x.test.id === r.test.id) === i);
  if (newest.length > 1)
    throw new PbError('E_AMBIGUOUS', `"${ref}" is the pointer of ${newest.length} tests`, {
      possibleCause: 'the pointers of two tests may start with the same characters: name the run by its id',
      candidates: newest.slice(0, 8).map((r) => r.id),
    });
  if (newest[0]) return newest[0];
  const exact = all.find((r) => r.id === ref);
  if (exact) return exact;
  const hits = all.filter((r) => r.id.includes(ref));
  if (!hits.length) {
    throw new PbError('E_NOT_FOUND', `no record matches "${ref}"`, {
      possibleCause: 'the record may have another id (playblocks records list shows them)',
      candidates: all.slice(0, 5).map((r) => r.id),
    });
  }
  if (hits.length > 1) {
    throw new PbError('E_AMBIGUOUS', `${hits.length} records match "${ref}"`, {
      candidates: hits.slice(0, 8).map((r) => r.id),
    });
  }
  return hits[0];
}

export function findLaunch(dir: string, ref: string): LaunchRecord {
  const hits = listLaunches(dir).filter((l) => l.id === ref || l.id.startsWith(ref));
  if (hits.length !== 1) {
    throw new PbError(hits.length ? 'E_AMBIGUOUS' : 'E_NOT_FOUND', `launch "${ref}"`, {
      candidates: (hits.length ? hits : listLaunches(dir)).slice(0, 5).map((l) => l.id),
    });
  }
  return hits[0];
}

export function recordDir(dir: string, rec: RunRecord): string {
  return join(dir, rec.id);
}

/** Compact one-line view for lists. */
export function brief(r: RunRecord): Record<string, unknown> {
  return {
    id: r.id,
    title: r.test.title,
    file: `${r.test.file}:${r.test.line}`,
    status: r.status,
    ok: r.ok,
    ms: r.ms,
    retry: r.retry,
    at: r.startedAt,
    entities: r.entities.length,
    errors: r.errors.length,
  };
}
