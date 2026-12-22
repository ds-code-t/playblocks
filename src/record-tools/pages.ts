// The pages a run kept, by step. A run keeps the page before each step that acts on an element, when
// something appears, and at a failure, each as a frame of its launch folder (the `frame` entries of
// its log). So the page after a step is the first one kept once the step was over, as long as nothing
// else had acted on the page by then, or the last one kept as something appeared, as long as nothing
// has acted on it since; a step whose page nobody kept has none.
//
// This file also gives the snapshot pointers into a run their files: `snap:<run>.failure`, the page
// at the failure, and `snap:<run>.st4`, the page after step 4.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Entry, readLog, type RunRecord } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { frameFile, useRunSnapshots } from '../snapshot/index.ts';
import { nameOf, resultsDir, runOf } from './store.ts';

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

/** A step of a run, by its number; a run that has no such step is refused with the ones it has. */
export function stepOf(r: RunPages, st: number, ref: string): Entry {
  const step = r.steps.get(st);
  if (step) return step;
  throw new PbError('E_NOT_FOUND', `${ref} has no ${r.steps.size ? `step ${st}` : 'steps'}`, {
    possibleCause: 'its steps may be numbered another way (runs.summary counts them)',
    candidates: [...r.steps].slice(0, 12).map(([n, e]) => `${n} ${e.msg}`),
  });
}

const endOf = (s: Entry): number => s.t + (s.ms ?? 0);

/** What a person or a navigation does to the page: typing and focus are rows that come late or by themselves. */
const acts = (e: Entry): boolean =>
  (e.k === 'input' && /^(click|down|key|wheel|drop)/.test(e.msg)) ||
  (e.k === 'pw' && /^(Navigate|Go back|Go forward|Reload)/.test(e.msg));

/** Kept before a phrase that acts (it names its sentence), and not when something appeared or at a failure. */
const beforeActing = (p: KeptPage): boolean => !!(p.entry.d as { sentence?: string } | undefined)?.sentence;

/** When a page was last acted on up to a moment: an input, a navigation, or the page kept just before a phrase that acts. */
const lastAct = (r: RunPages, until: number): number | undefined => {
  const at = [
    ...r.entries.filter((e) => acts(e) && e.t <= until).map((e) => e.t),
    ...r.pages.filter((p) => beforeActing(p) && p.entry.t <= until).map((p) => p.entry.t),
  ];
  return at.length ? Math.max(...at) : undefined;
};

/**
 * The page a step left: the first one kept once it was over, before anything else acted; else the
 * last one kept by then because something appeared, where nothing has acted on the page since (a
 * check at a test's end leaves the page as the step before it did); else the last such one of its own.
 */
export function pageAfter(r: RunPages, st: number): KeptPage | undefined {
  const step = r.steps.get(st);
  if (!step) return undefined;
  const end = endOf(step);
  const next = r.pages.find((p) => p.entry.t >= end);
  const actedSince = (until: number, by?: number) =>
    r.entries.some((e) => acts(e) && e.t > end && e.t < until && e.st !== st && e.st !== by);
  if (next && !actedSince(next.entry.t, next.entry.st)) return next;
  const appeared = r.pages.filter((p) => !beforeActing(p) && p.entry.t <= end);
  const last = appeared.at(-1);
  if (last && last.entry.t >= (lastAct(r, end) ?? 0)) return last;
  return appeared.filter((p) => p.entry.st === st).at(-1);
}

/**
 * The page a step acted on; for a step that acts on nothing, the one the last step before it that did
 * acted on, else the last one kept by then other than the one it left (`st` says whose it is).
 */
export function pageBefore(r: RunPages, st: number): (KeptPage & { st?: number }) | undefined {
  const step = r.steps.get(st);
  if (!step) return undefined;
  const left = pageAfter(r, st)?.entry;
  const earlier = r.pages.filter((p) => p.entry.t <= step.t && p.entry !== left);
  const page =
    r.pages.find((p) => p.entry.st === st && beforeActing(p)) ??
    earlier.filter(beforeActing).at(-1) ??
    earlier.at(-1);
  return page && { ...page, ...(page.entry.st ? { st: page.entry.st } : {}) };
}

/**
 * The texts that appeared or changed from when the page was last acted on, by the step or (for one
 * that acts on nothing) before it, until something else acted on it, from the log's list of what
 * changed: what is left to go by where no page was kept after the step.
 */
export function appearedAfter(r: RunPages, st: number): string[] {
  const step = r.steps.get(st);
  if (!step) return [];
  const own =
    r.pages.some((p) => p.entry.st === st && beforeActing(p)) ||
    r.entries.some((e) => acts(e) && e.st === st);
  const from = own ? step.t : (lastAct(r, step.t) ?? step.t);
  const next = r.entries.find((e) => acts(e) && e.st !== st && e.t > endOf(step))?.t ?? Infinity;
  const changes = r.entries
    .filter((e) => e.k === 'delta')
    .flatMap((e) => (e.d as { changes?: { t: number; text?: string; kind: string }[] })?.changes ?? []);
  return [
    ...new Set(
      changes
        .filter((c) => c.kind !== 'hide' && c.text && c.t >= from && c.t < next)
        .map((c) => c.text!.trim()),
    ),
  ];
}

/**
 * The file behind a snapshot pointer's key into a run: `r1a2b.failure`, `r1a2b.st4`. A run that kept
 * no such page is refused with why, and with the pointers it does have.
 */
function runSnapshot(key: string, cwd: string): string | undefined {
  const m = /^(.+)\.(failure|st(\d+))$/.exec(key);
  if (!m) return undefined;
  const results = resultsDir(cwd);
  const ref = m[1]!;
  const run = runOf(results, ref);
  const name = nameOf(results, run);
  const r = pagesOf(results, run);
  const failure = join(results, run.id, 'diagnosis', 'snapshot.json');
  const none = (what: string, why: string): never => {
    throw new PbError('E_NOT_FOUND', what, {
      possibleCause: why,
      candidates: [
        ...(existsSync(failure) ? [`snap:${name}.failure`] : []),
        ...[...r.steps.keys()].filter((n) => pageAfter(r, n)).map((n) => `snap:${name}.st${n}`),
      ].slice(0, 12),
    });
  };
  if (!m[3]) {
    if (existsSync(failure)) return failure;
    return none(
      `${ref} kept no page of a failure`,
      run.status === 'passed'
        ? 'it passed'
        : 'the page may have been closed when it failed, or the setting timeline.failureDiagnosis was off',
    );
  }
  const st = Number(m[3]);
  const { msg } = stepOf(r, st, ref);
  return (
    pageAfter(r, st)?.file ??
    none(
      `step ${st} of ${ref} (${msg}): the run kept no page after it`,
      r.steps.has(st + 1)
        ? 'something else acted on the page before one was kept again: a page is kept before a step acts on an element, when something appears, and at a failure'
        : 'it is the last step, and nothing appeared on the page since it was acted on: a passing run keeps no page at its end',
    )
  );
}
useRunSnapshots(runSnapshot);
