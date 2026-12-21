// Read side of run records: scanning the results folder. Everything here can be
// rebuilt from the record files.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type LaunchRecord, RESULTS_DIR, type RunRecord, runPointer } from '../records/index.ts';
import { PbError } from '../registry/index.ts';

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
  return out.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/** A run's short pointer (r1a2b, r1a2b.1 for a retry). */
export const ptrOf = (r: RunRecord): string => runPointer(r.test.id, r.retry);

/** What a run's reference may be, for the operations that take one. */
export const RUN_REF = 'a run pointer (r1a2b), a record id or a unique part of one';

/**
 * A run from its pointer (the newest of that test; a pointer two tests share is refused, never
 * guessed at), its record id, or a unique fragment of it.
 */
export function runOf(dir: string, ref: string): RunRecord {
  const all = listRecords(dir);
  const named = all.filter((r) => ptrOf(r) === ref);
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

/** The shortest name that leads to this very run: its pointer while it is the newest under it, else its id. */
export function nameOf(dir: string, r: RunRecord): string {
  const same = listRecords(dir).filter((x) => ptrOf(x) === ptrOf(r));
  return same[0]?.id === r.id && same.every((x) => x.test.id === r.test.id) ? ptrOf(r) : r.id;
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
