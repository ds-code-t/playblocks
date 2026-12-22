// The pages a run kept, by step. A run keeps the page before each step that acts on an element, when
// something appears, and at a failure, each as a frame of its launch folder (the `frame` entries of
// its log). So the page after a step is the first one kept once the step was over, as long as nothing
// else had acted on the page by then; a step whose page nobody kept has none.
//
// This file also gives the snapshot pointers into a run their files: `snap:<run>.failure`, the page
// at the failure, and `snap:<run>.st4`, the page after step 4.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Entry, readLog, type RunRecord } from '../records/index.ts';
import { frameFile, useRunSnapshots } from '../snapshot/index.ts';
import { resultsDir, runOf } from './store.ts';

/** A page a run kept: the file of its frame, and the entry that names it. */
export interface KeptPage {
  file: string;
  entry: Entry;
}

/** A run's log and the pages it kept, read once. */
export interface RunPages {
  run: RunRecord;
  entries: Entry[];
  /** Every step, by its index in the test (1 first). */
  steps: Map<number, Entry>;
  pages: KeptPage[];
}

export function pagesOf(results: string, run: RunRecord): RunPages {
  const entries = readLog(join(results, run.id));
  const store = join(results, dirname(run.id));
  const pages = entries.flatMap((entry) => {
    const id = entry.k === 'frame' && entry.ref?.[0]?.startsWith('frame:') && entry.ref[0].slice(6);
    const file = id && frameFile(store, id);
    return file && existsSync(file) ? [{ file, entry }] : [];
  });
  const steps = new Map(entries.flatMap((e) => (e.k === 'step' && e.st ? [[e.st, e] as const] : [])));
  return { run, entries, steps, pages: pages.sort((a, b) => a.entry.t - b.entry.t) };
}

const endOf = (s: Entry): number => s.t + (s.ms ?? 0);

/** What a person or a navigation does to the page: typing and focus are rows that come late or by themselves. */
const acts = (e: Entry): boolean =>
  (e.k === 'input' && /^(click|down|key|wheel|drop)/.test(e.msg)) ||
  (e.k === 'pw' && /^(Navigate|Go back|Go forward|Reload)/.test(e.msg));

/** Kept before a phrase that acts (it names its sentence), and not when something appeared or at a failure. */
const beforeActing = (p: KeptPage): boolean => !!(p.entry.d as { sentence?: string } | undefined)?.sentence;

/**
 * The page a step left: the first one kept once it was over, before anything else acted; else the
 * last one kept while it ran, when something appeared.
 */
export function pageAfter(r: RunPages, st: number): KeptPage | undefined {
  const step = r.steps.get(st);
  if (!step) return undefined;
  const end = endOf(step);
  const next = r.pages.find((p) => p.entry.t >= end);
  const actedSince = (until: number, by?: number) =>
    r.entries.some((e) => acts(e) && e.t > end && e.t < until && e.st !== st && e.st !== by);
  if (next && !actedSince(next.entry.t, next.entry.st)) return next;
  return r.pages.filter((p) => p.entry.st === st && !beforeActing(p)).at(-1);
}

/**
 * The last page kept before a step was over, other than the one it left: the page the step acted on,
 * or for a step that acts on nothing, the one an earlier step acted on (`st` says which).
 */
export function pageBefore(r: RunPages, st: number): (KeptPage & { st?: number }) | undefined {
  const step = r.steps.get(st);
  if (!step) return undefined;
  const own = r.pages.find((p) => p.entry.st === st && beforeActing(p));
  const page = own ?? r.pages.filter((p) => p.entry.t <= step.t).at(-1);
  return page && { ...page, ...(page.entry.st ? { st: page.entry.st } : {}) };
}

/**
 * The texts that appeared or changed from a step's start until something else acted on the page, from
 * the log's list of what changed: what is left to go by where no page was kept after the step.
 */
export function appearedAfter(r: RunPages, st: number): string[] {
  const step = r.steps.get(st);
  if (!step) return [];
  const next = r.entries.find((e) => acts(e) && e.st !== st && e.t > endOf(step))?.t ?? Infinity;
  const changes = r.entries
    .filter((e) => e.k === 'delta')
    .flatMap((e) => (e.d as { changes?: { t: number; text?: string; kind: string }[] })?.changes ?? []);
  return [
    ...new Set(
      changes
        .filter((c) => c.kind !== 'hide' && c.text && c.t >= step.t && c.t < next)
        .map((c) => c.text!.trim()),
    ),
  ];
}

/** The file behind a snapshot pointer's key into a run: `r1a2b.failure`, `r1a2b.st4`. */
function runSnapshot(key: string, cwd: string): string | undefined {
  const m = /^(.+)\.(failure|st(\d+))$/.exec(key);
  if (!m) return undefined;
  const results = resultsDir(cwd);
  const run = runOf(results, m[1]!);
  if (m[3]) return pageAfter(pagesOf(results, run), Number(m[3]))?.file;
  const kept = join(results, run.id, 'diagnosis', 'snapshot.json');
  return existsSync(kept) ? kept : undefined;
}
useRunSnapshots(runSnapshot);
