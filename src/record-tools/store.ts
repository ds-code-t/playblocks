// Read side of run records: scanning the results folder. Everything here can be
// rebuilt from the record files.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  type LaunchRecord,
  posixLaunch,
  posixRecord,
  RESULTS_DIR,
  type RunRecord,
} from '../records/index.ts';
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

// Readers convert relative paths to `/` form (see records' path convention), so records written on
// Windows by older versions read the same as new ones.
export function listLaunches(dir: string): LaunchRecord[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((d) => readJson<LaunchRecord>(join(dir, d, 'launch.json')))
    .filter((l): l is LaunchRecord => !!l)
    .map(posixLaunch)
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
      if (r) out.push(posixRecord(r));
    }
  }
  return out.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/** Find one record by id or a unique fragment of it. */
export function findRecord(dir: string, ref: string): RunRecord {
  const all = listRecords(dir);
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
