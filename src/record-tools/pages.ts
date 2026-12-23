// The pages a run kept, by step. A run keeps the page before each step that acts on an element, when
// something appears, and at a failure, each as a frame of its launch folder (the `frame` entries of
// its log). So the page after a step is the first one kept once the step was over, as long as nothing
// else had acted on the page by then, or the last one kept as something appeared, as long as nothing
// has acted on it since; a step whose page nobody kept has none. A test may be in several tabs, one
// after the other or at once: each page kept says which it is of, and so does each phrase, so only what
// happened in the tab a step was in counts for it.
//
// This file also gives the snapshot pointers into a run their files: `snap:<run>.failure`, the page
// at the failure, and `snap:<run>.st4`, the page after step 4.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  type Entry,
  failedStep,
  readLog,
  type RunRecord,
  resultsDir,
  runOf,
  ptrOf,
} from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import {
  changesBetween,
  frameFile,
  loadSnapshot,
  sameDocument,
  severityOf,
  type SNode,
  useRunSnapshots,
} from '../snapshot/index.ts';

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
  /** Why each step that was on no page as it failed was on none. */
  nowhere: Map<number, string>;
  /** The page kept of the failure of a step that was on none: no step's page. */
  aside?: KeptPage;
}

/** Whether a page kept of a failure is not the failing step's, which was on none. */
const isAside = (p: KeptPage): boolean => !!(p.entry.d as { aside?: string } | undefined)?.aside;

export function pagesOf(results: string, run: RunRecord): RunPages {
  const entries = readLog(join(results, run.id));
  const store = join(results, dirname(run.id));
  const pages = entries.flatMap((entry) => {
    const id = entry.k === 'frame' && entry.ref?.[0]?.startsWith('frame:') && entry.ref[0].slice(6);
    const file = id && frameFile(store, id);
    return file && existsSync(file) ? [{ file, entry }] : [];
  });
  const steps = new Map(entries.flatMap((e) => (e.k === 'step' && e.st ? [[e.st, e] as const] : [])));
  const nowhere = new Map(
    entries.flatMap((e) => (e.k === 'nowhere' && e.st ? [[e.st, e.msg] as const] : [])),
  );
  const aside = pages.find(isAside);
  return {
    run,
    entries,
    steps,
    pages: pages.filter((p) => !isAside(p)).sort((a, b) => a.entry.t - b.entry.t),
    nowhere,
    ...(aside ? { aside } : {}),
  };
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

/** The window a step was at as it failed in an app, kept as a page is. */
const windowAt = (r: RunPages, st: number): KeptPage | undefined =>
  r.pages.findLast((p) => p.entry.st === st && /: the window at the failure$/.test(p.entry.msg));

/** Why a step was on no page as it failed, nor in an app, so that no page and no words on one are its. */
export const onNone = (r: RunPages, st: number): string | undefined =>
  windowAt(r, st) ? undefined : r.nowhere.get(st);

/**
 * What a run kept of its failure, as `snap:<run>.failure` gives it: the window of the app the step that ended
 * the test was in, with the picture of it, else the page; `aside` where that is not the step's.
 */
export function failureOf(
  results: string,
  r: RunPages,
): { file: string; picture?: string; aside?: true } | undefined {
  const st = failedStep(r.entries)?.st;
  const window = st === undefined ? undefined : windowAt(r, st);
  if (window) {
    const name = `failed: ${window.entry.msg}`;
    const picture = r.entries.findLast((e) => e.k === 'shot' && e.st === st && e.msg === name)?.ref?.[0];
    return { file: window.file, ...(picture ? { picture } : {}) };
  }
  const file = join(results, r.run.id, 'diagnosis', 'snapshot.json');
  return existsSync(file) ? { file, ...(r.aside ? { aside: true } : {}) } : undefined;
}

const endOf = (s: Entry): number => s.t + (s.ms ?? 0);

/** The tab (or the app) an entry of the log says it is of. */
const tabSaid = (e: Entry): string | undefined => (e.d as { tab?: string } | undefined)?.tab;

/** The tab a step was in as it ended: its last phrase's, or that of the last phrase of the steps in it. */
function tabOf(r: RunPages, st: number): string | undefined {
  const step = r.steps.get(st);
  if (!step) return undefined;
  const inside = new Set([step.id]);
  for (const s of r.steps.values()) if (s.p !== undefined && inside.has(s.p)) inside.add(s.id);
  return r.entries
    .filter((e) => e.k === 'phrase' && e.p !== undefined && inside.has(e.p) && tabSaid(e))
    .map(tabSaid)
    .at(-1);
}

/**
 * What a run did and kept in the tab a step was in; all of it where the log does not say. An input or a
 * navigation is of the tab its step was in.
 */
export function inTabOf(r: RunPages, st: number): RunPages {
  const tab = tabOf(r, st);
  if (tab === undefined) return r;
  const tabs = new Map<number, string | undefined>();
  const of = (e: Entry): string | undefined => {
    if (tabSaid(e) || !acts(e) || e.st === undefined) return tabSaid(e);
    if (!tabs.has(e.st)) tabs.set(e.st, tabOf(r, e.st));
    return tabs.get(e.st);
  };
  const here = (e: Entry) => (of(e) ?? tab) === tab;
  return { ...r, entries: r.entries.filter(here), pages: r.pages.filter((p) => here(p.entry)) };
}

/** What a person or a navigation does to the page: typing and focus are rows that come late or by themselves. */
const acts = (e: Entry): boolean =>
  (e.k === 'input' && /^(click|down|key|wheel|drop)/.test(e.msg)) ||
  (e.k === 'pw' && /^(Navigate|Go back|Go forward|Reload)/.test(e.msg));

/** Kept before a phrase that acts (it names its sentence), and not when something appeared or at a failure. */
const beforeActingEntry = (e: Entry): boolean =>
  e.k === 'frame' && !!(e.d as { sentence?: string } | undefined)?.sentence;
const beforeActing = (p: KeptPage): boolean => beforeActingEntry(p.entry);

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
 * check at a test's end leaves the page as the step before it did); else the last such one of its own. A
 * step that was on no page left none.
 */
export function pageAfter(all: RunPages, st: number): KeptPage | undefined {
  const step = all.steps.get(st);
  if (!step || onNone(all, st)) return undefined;
  const r = inTabOf(all, st);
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
export function pageBefore(all: RunPages, st: number): (KeptPage & { st?: number }) | undefined {
  const step = all.steps.get(st);
  if (!step || onNone(all, st)) return undefined;
  const r = inTabOf(all, st);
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
export function appearedAfter(all: RunPages, st: number): string[] {
  const step = all.steps.get(st);
  if (!step || onNone(all, st)) return [];
  const r = inTabOf(all, st);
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

/** At most this many texts, each at most this long. */
const TOLD = 4;
const TEXT_LENGTH = 100;
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
const ownText = (n: SNode): string =>
  squash([...n.el.childNodes].map((c) => (c.nodeType === 3 ? c.textContent : ' ')).join(''));

/**
 * What a person would say of the page a run's step left: the words that are new on it since the last
 * page kept before (`new on the page since step 2: "Card declined"`), those that look like an error
 * first. Undefined where the run kept no page to go by.
 */
export function newOnPage(r: RunPages, st: number, cwd: string): string | undefined {
  const after = pageAfter(r, st);
  const before = pageBefore(r, st);
  const since = before?.st ?? st;
  const tell = (texts: string[]) => {
    const told = texts.slice(0, TOLD).map((t) => JSON.stringify(t.slice(0, TEXT_LENGTH)));
    const more = texts.length > TOLD ? ` and ${texts.length - TOLD} more` : '';
    return `new on the page since step ${since}: ${told.length ? `${told.join(', ')}${more}` : 'nothing'}`;
  };
  if (!after) {
    const heard = appearedAfter(r, st);
    return heard.length ? tell(heard) : undefined;
  }
  if (!before || before.file === after.file) return undefined;
  const [was, now] = [loadSnapshot(before.file, cwd), loadSnapshot(after.file, cwd)];
  if (!sameDocument(was, now))
    return `another page since step ${since}: ${JSON.stringify(squash(now.file.meta?.title || now.file.meta?.url || 'untitled'))}`;
  const texts = changesBetween(was, now, { fp: false }).flatMap((c) => {
    if (c.kind === 'gone' || c.kind === 'moved' || c.n.level === 'hidden') return [];
    const text = ownText(c.n);
    return text && (c.kind === 'added' || text !== ownText(c.was)) ? [{ text, n: c.n }] : [];
  });
  const wrong = (n: SNode) => n.role === 'alert' || severityOf(n.el) === 'error';
  const [bad, rest] = [texts.filter((t) => wrong(t.n)), texts.filter((t) => !wrong(t.n))];
  return tell([...new Set([...bad, ...rest].map((t) => t.text))]);
}

/** The calls that look at the page a failed run left, where it kept it. */
export function looksAtFailure(results: string, run: RunRecord): string[] {
  const name = ptrOf(run);
  return failureOf(results, pagesOf(results, run))
    ? [`glance --run ${name}`, `snapshot.outline snap:${name}.failure`]
    : [];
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
  const name = ptrOf(run);
  const r = pagesOf(results, run);
  const failure = failureOf(results, r)?.file;
  const none = (what: string, why: string): never => {
    throw new PbError('E_NOT_FOUND', what, {
      possibleCause: why,
      candidates: [
        ...(failure ? [`snap:${name}.failure`] : []),
        ...[...r.steps.keys()].filter((n) => pageAfter(r, n)).map((n) => `snap:${name}.st${n}`),
      ].slice(0, 12),
    });
  };
  if (!m[3]) {
    if (failure) return failure;
    return none(
      `${ref} kept no page of a failure`,
      run.status === 'passed'
        ? 'it passed'
        : 'the page may have been closed when it failed, or the setting timeline.failureDiagnosis was off',
    );
  }
  const st = Number(m[3]);
  const step = r.steps.get(st);
  if (!step)
    return none(
      `${ref} has no ${r.steps.size ? `step ${st}` : 'steps'}`,
      r.steps.size
        ? `it ran steps ${[...r.steps.keys()][0]} to ${[...r.steps.keys()].at(-1)}`
        : 'the test stopped before its first step, or has none',
    );
  const { msg } = step;
  const acted = r.entries.some((e) => (acts(e) || beforeActingEntry(e)) && e.st !== st && e.t > endOf(step));
  return (
    pageAfter(r, st)?.file ??
    none(
      `step ${st} of ${ref} (${msg}): the run kept no page after it`,
      acted
        ? 'something else acted on the page before one was kept again: a page is kept before a step acts on an element, when something appears, and at a failure'
        : `${r.steps.has(st + 1) ? 'the steps after it only looked' : 'it is the last step'}, and nothing appeared on the page since it was acted on: a passing run keeps no page at its end`,
    )
  );
}
useRunSnapshots(runSnapshot);
