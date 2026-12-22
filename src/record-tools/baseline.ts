// What a step's page is compared with: the page the same step left in the golden run, where one is
// marked, else in the last passes. The step is found there by its sentence, the two runs lined up as
// `runs.cause` lines them up; the pages are those those runs kept.
import { existsSync, statSync } from 'node:fs';
import { type RunRecord, spans } from '../records/index.ts';
import { appearedAfter, pageAfter, pageBefore, pagesOf } from './pages.ts';
import { sentenceHashes } from './sentence.ts';
import { listRecords } from './store.ts';
import { chooseBaseline } from './trend.ts';

/** How many of the last passes are asked: what only some of them showed is no news when it is missing. */
const PASSES = 3;

/** One baseline run's page at the step. */
interface BaselinePage {
  /** The page the step left, as a frame's file; none where the run kept none. */
  page?: string;
  /** The page the step met. */
  before?: string;
  /** Where the page was not kept: the texts that appeared from the step on, before the next act. */
  texts: string[];
}

export interface StepBaseline {
  /** How a line names it: `the golden run`, `the last pass`, `the last 3 passes`. */
  said: string;
  /** The newest first. */
  pages: BaselinePage[];
}

/** A step's sentence however it was written: the grammar's own wording of it. */
const wordings = new Map<string, string>();
function wordingOf(sentence: string): string {
  let w = wordings.get(sentence);
  if (w === undefined) {
    try {
      w = sentenceHashes(sentence)[0]!;
    } catch {
      w = sentence.trim();
    }
    wordings.set(sentence, w);
  }
  return w;
}

type Line = { key: string; tpls: string[] };
const lines = (sentences: string[]): Line[] => sentences.map((s) => ({ key: wordingOf(s), tpls: [] }));
/** The step of `theirs` that is step `st` of `ours`, both from 1. */
const counterpart = (ours: string[], theirs: string[], st: number): number | undefined =>
  spans(lines(ours), lines(theirs)).pairs.find(([a]) => a === st)?.[1];

/** The runs a run is compared with: the golden one, or the last passes. */
function baselineRuns(all: RunRecord[], r: Pick<RunRecord, 'id' | 'test' | 'startedAt'>): RunRecord[] {
  const golden = chooseBaseline(all, r, 'golden');
  if (golden) return [golden];
  return Array.from({ length: PASSES }, (_, i) => chooseBaseline(all, r, `rolling:${i + 1}`)).filter(
    (x): x is RunRecord => !!x,
  );
}

function baselineAt(
  results: string,
  runs: RunRecord[],
  ours: string[],
  st: number,
): StepBaseline | undefined {
  const pages: BaselinePage[] = [];
  for (const run of runs) {
    const r = pagesOf(results, run);
    const theirs = [...r.steps.values()];
    const at = counterpart(
      ours,
      theirs.map((s) => s.msg),
      st,
    );
    const step = at && theirs[at - 1]?.st;
    if (!step) continue;
    const page = pageAfter(r, step)?.file;
    const before = pageBefore(r, step)?.file;
    pages.push({
      ...(page ? { page } : {}),
      ...(before ? { before } : {}),
      texts: page ? [] : appearedAfter(r, step),
    });
  }
  if (!pages.length) return undefined;
  const golden = (runs[0]!.tags ?? []).includes('golden');
  return {
    said: golden
      ? 'the golden run'
      : pages.length === 1
        ? 'the last pass'
        : `the last ${pages.length} passes`,
    pages,
  };
}

/** What step `st` of a run is compared with; none: the step has no counterpart in an earlier run. */
export function baselineOfStep(results: string, run: RunRecord, st: number): StepBaseline | undefined {
  const steps = pagesOf(results, run).steps;
  const at = [...steps.keys()].indexOf(st) + 1;
  if (!at) return undefined;
  return baselineAt(
    results,
    baselineRuns(listRecords(results), run),
    [...steps.values()].map((s) => s.msg),
    at,
  );
}

/** The records of a results folder, read again once a run is added to it or after a while. */
let read: { results: string; at: number; until: number; all: RunRecord[] } | undefined;
function recordsOf(results: string): RunRecord[] {
  const at = statSync(results).mtimeMs;
  if (!read || read.results !== results || read.at !== at || Date.now() > read.until)
    read = { results, at, until: Date.now() + 30_000, all: listRecords(results) };
  return read.all;
}

/**
 * What the last of a live session's sentences is compared with: the test that holds it and lines up
 * with the most of them, the newest first. None: no test that passed holds that sentence.
 */
export function baselineOfSentences(results: string, sentences: string[]): StepBaseline | undefined {
  if (!sentences.length || !existsSync(results)) return undefined;
  const all = recordsOf(results);
  const last = wordingOf(sentences.at(-1)!);
  const seen = new Set<string>();
  let best: { run: RunRecord; score: number } | undefined;
  for (const run of all) {
    if (seen.has(run.test.id) || !(run.status === 'passed' || run.tags?.includes('golden'))) continue;
    seen.add(run.test.id);
    const theirs = run.steps.map((s) => s.title);
    if (!theirs.some((t) => wordingOf(t) === last)) continue;
    const { pairs } = spans(lines(sentences), lines(theirs));
    if (pairs.at(-1)?.[0] !== sentences.length) continue;
    if (!best || pairs.length > best.score) best = { run, score: pairs.length };
  }
  if (!best) return undefined;
  // The session comes after every run there is.
  const now = { id: '', test: best.run.test, startedAt: new Date().toISOString() };
  return baselineAt(results, baselineRuns(all, now), sentences, sentences.length);
}
