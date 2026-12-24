// Failures and run conditions.
//
// - A soft check records a failure and the test carries on (Playwright's soft assertions
//   underneath); softly(fn) makes every check inside it soft, and a sentence can start with
//   "softly". A test with only soft failures ends failed, and the report shows each one.
// - Run-condition groups: always(fn) runs whatever happened (cleanup such as logging out);
//   onFailure, onSoftFailure, onHardFailure and onPass run only on that outcome so far.
// - walk(fn): after a hard failure inside it, the following steps are skipped (but still walked
//   and listed as skipped), and only the matching groups run; the failure is reported at the end.
//   Outside walk(), a hard failure stops the test where it happens, as in plain Playwright.
// - Every step has an "if it fails" setting (stop, soft, ignore); log(message, fn, opts) is the
//   C-shaped log container, and works(fn) is "true when it works".
import { AsyncLocalStorage } from 'node:async_hooks';
import { expect } from '@playwright/test';
import {
  asHere,
  beginHere,
  currentScope,
  currentTestInfo,
  EndSignal,
  failedLate,
  type Failure,
  onStepRecord,
  forgiveSofts,
  hearSofts,
  softError,
  step,
  type Run,
  runAs,
  tellHard,
  tellSoft,
  testAround,
  useSoftEnd,
  useTable,
  maskError,
} from '../data/index.ts';
import { runProfileBodies, type SettingsPatch, startProfile } from '../settings/index.ts';
import { recordEvent } from '../records/index.ts';
import { later, PbError, toldShort } from '../registry/index.ts';
import { maskValue } from '../template/index.ts';
import { TriggerStop } from './triggerstop.ts';

interface Outcome {
  /** The soft failures so far, first to last. */
  softs: Failure[];
  hard?: Error;
  walking: boolean;
  /** The hard failure that the walk block at hand skips the rest of its steps for. */
  stopped?: Error;
  /** "end the test here": every later PlayBlocks step is skipped and the test passes. */
  ended?: string;
}

const outcomes = new WeakMap<object, Outcome>();
const NO_TEST = {};
const softZone = new AsyncLocalStorage<boolean | undefined>();
const groupZone = new AsyncLocalStorage<boolean>();

export function outcome(of = currentTestInfo()): Outcome {
  const k = of ?? NO_TEST;
  let o = outcomes.get(k);
  if (!o) {
    o = { softs: [], walking: false };
    outcomes.set(k, o);
  }
  return o;
}

// A named step's final record goes into the run record (small values only), so the Workbench can
// suggest its fields with a sample from a past run.
onStepRecord((name, record) => {
  const short = (r: unknown) => JSON.stringify(r, (_k, v) => (typeof v === 'string' ? toldShort(v, 300) : v));
  let small: string | undefined;
  try {
    small = short(record);
  } catch {
    // What JSON refuses (it holds itself) is told in words.
    small = short(maskValue(record));
  }
  if (small && small.length <= 20_000)
    recordEvent({ type: 'step-record', name, record: maskValue(JSON.parse(small)) });
});

// A block (data's step) that an end step ends as soft failed fails softly.
useSoftEnd((why) => softFail(new Error(why)));

/** True when checks here are soft (inside softly(), or a sentence that starts with "softly"). */
export function isSoft(): boolean {
  return softZone.getStore() === true;
}

/**
 * Run what a word nearer than the `verify` around it answers for (`try`, `or`, `if able to`): a
 * failed check in it is thrown, so that word hears of it, and nothing is recorded as a soft failure.
 */
export function throwing<T>(fn: () => Promise<T>): Promise<T> {
  return softZone.run(false, fn);
}

/** Run what no word around it answers for: a run in the background, which the test's end asks for its failure. */
export function unanswered<T>(fn: () => Promise<T>): Promise<T> {
  return softZone.run(undefined, fn);
}

/** Whether a word around what runs answers for a failure in it (`try`, `or`, `if able to`). */
export const answered = (): boolean => softZone.getStore() === false;

/** What a record says of an error. */
const failureOf = (err: Error): Failure => ({
  message: err.message,
  ...(err instanceof PbError ? { code: err.code } : {}),
});

/** Record a failed check without stopping the test. One that failed after its test was over is thrown, as such. */
export function softFail(err: Error): void {
  const late = failedLate(err);
  if (late) throw late;
  maskError(err);
  const failure = failureOf(err);
  outcome().softs.push(failure);
  tellSoft(failure);
  recordEvent({ type: 'soft-failure', message: err.message });
  // Playwright marks the test failed and lists the message, and the test carries on.
  expect.soft(false, err.message).toBeTruthy();
}

/** Run checks softly: a failed check is recorded and the steps after it still run. */
export function softly<T>(fn: () => Promise<T>): Promise<T> {
  return softZone.run(true, () => step('softly', fn));
}

/** Whether a step should be skipped now (a hard failure earlier inside walk(), outside a group). */
export function skipping(): boolean {
  const o = outcome();
  if (o.ended !== undefined) return true;
  return !!o.stopped && o.walking && !groupZone.getStore();
}

/**
 * Run what a test left for its end: its steps run whatever ended the test before them, a step that ends
 * the test among them. One that ends it in here ends this alone.
 */
export async function afterEnd<T>(fn: () => Promise<T>): Promise<T> {
  const o = outcome();
  const { ended } = o;
  o.ended = undefined;
  try {
    return await groupZone.run(true, fn);
  } finally {
    o.ended = ended;
  }
}

/** Called by pb() when a step fails hard: inside walk() it is kept, and the next steps skip. */
export function hardFail(err: Error): boolean {
  const o = outcome();
  if (!o.walking || groupZone.getStore()) return false;
  o.hard ??= err;
  o.stopped ??= err;
  tellHard(failureOf(err));
  return true;
}

/** Run steps so that a hard failure skips (and lists) the rest instead of ending the test at once. */
export function walk<T>(fn: () => Promise<T>): Promise<T | undefined> {
  return asHere('the walk block', async () => {
    const o = outcome();
    // One inside another is part of it; one of its own (a hook's, after a test's that failed) has failed nothing yet.
    if (o.walking) return fn();
    o.walking = true;
    o.stopped = undefined;
    let r: T | undefined;
    try {
      r = await fn();
    } finally {
      o.walking = false;
    }
    if (o.stopped) throw o.stopped;
    return r;
  });
}

function group<T>(title: string, when: () => boolean, fn: () => Promise<T>): Promise<T | undefined> {
  if (!when()) {
    recordEvent({ type: 'skipped', step: title });
    return Promise.resolve(undefined);
  }
  return groupZone.run(true, () => step(title, fn));
}

/** Runs whatever happened before it (cleanup such as logging out). */
export const always = <T>(fn: () => Promise<T>) => group('always', () => true, fn);
/** Runs when anything failed so far (soft or hard). */
export const onFailure = <T>(fn: () => Promise<T>) =>
  group('on failure', () => outcome().softs.length > 0 || !!outcome().hard, fn);
/** Runs when only soft failures happened so far. */
export const onSoftFailure = <T>(fn: () => Promise<T>) =>
  group('on soft failure', () => outcome().softs.length > 0 && !outcome().hard, fn);
/** Runs after a hard failure (inside walk()). */
export const onHardFailure = <T>(fn: () => Promise<T>) =>
  group('on hard failure', () => !!outcome().hard, fn);
/** Runs when nothing has failed so far. */
export const onPass = <T>(fn: () => Promise<T>) =>
  group('on pass', () => outcome().softs.length === 0 && !outcome().hard, fn);

/**
 * "If it fails", on every step, call, flow and log container:
 * stop (the default: a hard failure goes all the way up), soft (keep going but mark it failed:
 * the test ends failed, soft), or ignore (a try: the step gives back true or false and its error
 * stays on its record).
 */
import type { IfItFails } from './modes.ts';

export type { IfItFails };

interface Guarded<T> {
  ok: boolean;
  value?: T;
  error?: Failure & { soft?: boolean };
  /** passed, soft-failed or failed. */
  status: 'passed' | 'soft-failed' | 'failed';
}

/**
 * Run fn with an "if it fails" setting. Soft and ignore run it guarded: inside walk() a failure
 * there never skips the steps after it. Stop rethrows; soft records a soft failure; ignore keeps
 * the error only on the record, also where a `verify` stands around it.
 */
export async function guarded<T>(how: IfItFails, fn: () => Promise<T>): Promise<Guarded<T>> {
  const began = testAround();
  const softs: Failure[] = [];
  const hards: Failure[] = [];
  try {
    const value = await hearSofts(
      softs,
      () =>
        how === 'stop'
          ? fn()
          : groupZone.run(true, () => (how === 'soft' ? softZone.run(true, fn) : throwing(fn))),
      hards,
    );
    if (hards.length) return { ok: false, value, status: 'failed', error: hards[0] };
    if (softs.length) return { ok: false, value, status: 'soft-failed', error: softError(softs) };
    return { ok: true, value, status: 'passed' };
  } catch (e) {
    // An end step passes through: it is not a failure, and the block it names handles it. So does the stop of a
    // time limit, which what it watches answers for.
    if (e instanceof EndSignal || e instanceof TriggerStop) throw e;
    // What a test left running is told whatever word stands in front of it.
    const late = failedLate(e, began);
    if (late) throw late;
    const error: Guarded<T>['error'] = failureOf(e as Error);
    if (how === 'stop') throw e;
    if (how === 'soft') {
      hearSofts(softs, () => softFail(e as Error));
      return { ok: false, error: softError(softs), status: 'soft-failed' };
    }
    recordEvent({ type: 'attempt-failed', message: error.message });
    return { ok: false, error, status: 'failed' };
  }
}

export interface LogOptions {
  /**
   * When the steps inside finish without failing: a message to log, or steps to run then (a failure
   * there follows the block's ifItFails).
   */
  done?: string | (() => Promise<unknown>);
  /**
   * When something inside fails: a message to log (the error's message follows it), or steps to run
   * then, with the error readable as {{$error}} ({{$error.message}}); a failure there follows the
   * block's ifItFails.
   */
  failed?: string | (() => Promise<unknown>);
  /** Hard by default; soft, or ignore (a try). */
  ifItFails?: IfItFails;
  /** Keep its record under this name ({{name}} is true or false, {{name.$error.message}}). */
  name?: string;
  level?: 'info' | 'warn' | 'error';
  /**
   * What the block is: a plain container (holds steps and passes its
   * settings on; logs nothing itself unless done or failed are set), or a log at a level.
   */
  type?: 'container' | 'log' | 'trace' | 'debug' | 'info' | 'warn' | 'error';
  /** The block's own profile, for every step inside: a map ({ phrasePause: 300, whenever: { screenshot: 'off' } }) or a named profile ('Pega'). */
  profile?: string | SettingsPatch;
  /**
   * Take a screenshot captioned with the message when it starts (for the illustrated report). Or a
   * picture of part of the screen: `{ of: 'the "Total" Section', around: 20 }`.
   */
  screenshot?: boolean | { of: string; around?: number };
  /** The block's own table: each column reads the first row for the steps inside, {{row}}, {{rows}}. */
  table?: Record<string, unknown>[];
  /** Disabled: kept in the code, skipped with everything inside, reported as skipped. */
  skip?: boolean;
}

type Level = 'trace' | 'debug' | 'info' | 'warn' | 'error';
const levelOf = (o: LogOptions): Level =>
  (o.type && o.type !== 'container' && o.type !== 'log' ? o.type : (o.level ?? 'info')) as Level;

async function captioned(message: string, shot: LogOptions['screenshot'] = true): Promise<void> {
  const { attachScreenshot, pageInFocus, pb } = await later(() => import('./run.ts'));
  if (typeof shot === 'object') {
    // The same phrase a sentence would use, so it is found and written the same way.
    const around = shot.around ? ` with ${shot.around} px around it` : '';
    await pb(`take a screenshot of ${shot.of}${around} as ${JSON.stringify(message)}`);
    return;
  }
  await attachScreenshot(pageInFocus(), `screenshot: ${message}`);
}

/**
 * The log container: steps nest inside it, with a message when it starts, an optional one when it finishes and one if it fails.
 * It gives back true or false. Without steps it is a plain one-line log.
 */
export async function log(
  message: string,
  fn?: (() => Promise<unknown>) | LogOptions['level'] | LogOptions,
  opts: LogOptions = {},
): Promise<boolean> {
  if (typeof fn !== 'function') {
    const o = typeof fn === 'object' ? fn : { ...opts, ...(fn ? { level: fn } : {}) };
    recordEvent({ type: 'log', msg: message, level: levelOf(o) });
    if (o.screenshot) await captioned(message, o.screenshot);
    return true;
  }
  if (opts.skip) {
    await step(message, async () => undefined, { skip: true });
    return true;
  }
  const container = opts.type === 'container';
  const level = levelOf(opts);
  let r: Guarded<unknown> = { ok: true, status: 'passed' };
  let run: Run | undefined;
  try {
    if (opts.name) run = beginHere(opts.name, { title: message });
  } catch {
    // A name something else has: the step below says so as it begins.
  }
  const inside = async () => {
    if (opts.profile) await startProfile(currentScope(), opts.profile);
    else await runProfileBodies(currentScope());
    if (opts.table) useTable(opts.table, currentScope());
    if (!container) recordEvent({ type: 'log', msg: message, level });
    if (opts.screenshot) await captioned(message, opts.screenshot);
    const how = opts.ifItFails ?? 'stop';
    const { done, failed } = opts;
    const failedBy = (e: unknown): Guarded<unknown> => ({
      ok: false,
      status: 'failed',
      error: { message: (e as Error).message },
    });
    // A hard failure is held until the moments have run, then thrown on.
    let thrown: { e: unknown } | undefined;
    try {
      r = await guarded(how, fn);
    } catch (e) {
      r = failedBy(e);
      thrown = { e };
    }
    if (r.ok && typeof done === 'string') recordEvent({ type: 'log', msg: done, level });
    else if (r.ok && typeof done === 'function') {
      // Steps to run when it is done: their failure is the block's.
      try {
        const d = await guarded(how, done);
        if (!d.ok) r = d;
      } catch (e) {
        r = failedBy(e);
        thrown = { e };
      }
    }
    if (!r.ok && (!container || typeof failed === 'string'))
      recordEvent({
        type: 'log',
        msg: `${typeof failed === 'string' ? failed : `${message}: failed`}${r.error ? ` (${r.error.message})` : ''}`,
        level: 'error',
      });
    if (!r.ok && typeof failed === 'function') {
      // Steps to run when it fails, the error readable as {{$error}}.
      currentScope().set('$error', r.error ?? { message: `${message}: failed` });
      try {
        await guarded(how, failed);
      } catch (e) {
        thrown ??= { e };
      }
    }
    if (thrown) throw thrown.e;
  };
  try {
    await runAs(run ? [run] : [], () => step(message, inside, { name: opts.name, endName: message }));
  } finally {
    run?.tell(
      {
        $RETURN: r.ok,
        $status: r.status,
        $passed: r.status === 'passed',
        ...(r.error ? { $error: r.error } : {}),
      },
      true,
    );
  }
  return r.ok;
}

/** "True when ... works": true unless it throws; the error is suppressed, as a try. */
export async function works(fn: () => Promise<unknown>): Promise<boolean> {
  return (await asHere('the works block', () => guarded('ignore', fn))).ok;
}

/**
 * End the test here, as passed: the later PlayBlocks steps are skipped and recorded so. A test that
 * failed softly before ends failed all the same, unless it passes `anyway`: its soft failures stay in
 * its record, and no longer decide how it ends.
 */
export function endTest(why = '', anyway = false): void {
  const o = outcome();
  o.ended = why;
  recordEvent({ type: 'log', msg: `the test ends here${why ? `: ${why}` : ''}`, level: 'info' });
  const ti = currentTestInfo();
  if (!anyway || !ti?.errors.length) return;
  const n = ti.errors.length;
  recordEvent({
    type: 'log',
    msg: `passed anyway, after ${n} soft failure${n > 1 ? 's' : ''}`,
    level: 'info',
  });
  o.softs = [];
  forgiveSofts();
  ti.errors.length = 0;
  ti.status = 'passed';
}

/**
 * Ensure and verify as blocks around steps: any step inside that fails
 * makes ensure fail the test (hard) and verify record a soft failure, the test going on.
 */
export function ensure(
  title: string,
  fn: () => Promise<unknown>,
  opts: Omit<LogOptions, 'type' | 'ifItFails'> = {},
): Promise<boolean> {
  return log(title, fn, { ...opts, type: 'container' });
}

export function verify(
  title: string,
  fn: () => Promise<unknown>,
  opts: Omit<LogOptions, 'type' | 'ifItFails'> = {},
): Promise<boolean> {
  return log(title, fn, { ...opts, type: 'container', ifItFails: 'soft' });
}

/**
 * Try (the one condition block): the steps inside are the question. True when they
 * all worked; when one fails, false, the test goes on quietly and the failure stays on the record.
 * Like `works`, but a titled step of its own in the report. With `if (await attempt(...))` the
 * steps nested under it run on yes, and an `else` runs on no.
 */
export function attempt(
  title: string,
  fn: () => Promise<unknown>,
  opts: Omit<LogOptions, 'type' | 'ifItFails'> = {},
): Promise<boolean> {
  return log(title, fn, { ...opts, type: 'container', ifItFails: 'ignore' });
}
