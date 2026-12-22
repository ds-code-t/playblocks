// Running in the background: any run (a flow, a step, a service call)
// can start and let the test move straight on. Every step record carries a live status as
// ordinary values ($status: running, passed, failed, soft-failed; $runs: how many times it ran),
// so waits, whiles, repeats and ifs can use them ("wait until the "Upload" step has finished").
// A background run's failure follows its own "if it fails" setting; it shows when something waits
// on it, and at the latest when the test ends, so it is never lost.
import { test as base, type TestInfo } from '@playwright/test';
import { finishedStep, finishStep, maskError } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { ownStrand } from './focus.ts';
import { guarded, type IfItFails, isSoft } from './outcome.ts';

interface Pending {
  promise: Promise<unknown>;
  error?: Error;
  how: IfItFails;
  reported?: boolean;
}

const pending = new WeakMap<TestInfo, Map<string, Pending>>();
const outside = new Map<string, Pending>();

function info(): TestInfo | undefined {
  try {
    return base.info();
  } catch {
    return undefined;
  }
}

function table(): Map<string, Pending> {
  const ti = info();
  if (!ti) return outside;
  let m = pending.get(ti);
  if (!m) {
    m = new Map();
    pending.set(ti, m);
  }
  return m;
}

/** Mark a named step as started: $status running, $runs one more. Keeps what it had. */
export function markRunning(name: string): void {
  const rec = (finishedStep(name) ?? {}) as Record<string, unknown>;
  finishStep(name, { ...rec, $status: 'running', $runs: Number(rec.$runs ?? 0) + 1 }, { quiet: true });
}

/**
 * Start fn in the background under a name and move on: inBackground('Upload', () => upload({ file })).
 * Its record ({{Upload.$status}}, {{Upload.$RETURN}}) is live; waitFor('Upload') waits for it.
 */
export function inBackground(
  name: string,
  fn: () => Promise<unknown>,
  opts: { ifItFails?: IfItFails } = {},
): void {
  const t = table();
  if (t.get(name) && finishedStep(name)?.$status === 'running')
    throw new PbError('E_STATE', `"${name}" is already running in the background`, {
      possibleCause:
        'this may be because a run of that name has not finished (a second run needs its own name)',
    });
  // Running now. The count goes up once per run: by the named step or flow it runs, or here when
  // it runs plain code.
  const runsBefore = Number(finishedStep(name)?.$runs ?? 0);
  finishStep(name, { ...(finishedStep(name) ?? {}), $status: 'running' }, { quiet: true });
  // Started inside a `verify`, its failure counts softly, as any step's there.
  const how = opts.ifItFails ?? (isSoft() ? 'soft' : 'stop');
  const entry: Pending = { how, promise: Promise.resolve() };
  entry.promise = (async () => {
    // It begins where the steps are now, and leaves them there.
    const own = () => ownStrand(info(), fn, { background: true });
    const r = await guarded(how === 'stop' ? 'ignore' : how, own);
    const rec = (finishedStep(name) ?? {}) as Record<string, unknown>;
    const failed = !r.ok;
    finishStep(name, {
      ...rec,
      $runs: Number(rec.$runs ?? 0) > runsBefore ? rec.$runs : runsBefore + 1,
      $status: failed ? (how === 'soft' ? 'soft-failed' : 'failed') : 'passed',
      ...(r.value !== undefined ? { $RETURN: r.value } : {}),
      ...(r.error ? { $error: r.error } : {}),
    });
    if (failed && how === 'stop') {
      entry.error = new PbError('E_ASSERT', `"${name}" failed in the background: ${r.error?.message}`);
      maskError(entry.error);
    }
    return r.value;
  })();
  t.set(name, entry);
}

/** Wait for a background run to finish; gives back what it returned, or throws its failure. */
export async function waitFor(name: string, opts: { timeout?: number } = {}): Promise<unknown> {
  const p = table().get(name);
  if (!p) {
    const rec = finishedStep(name);
    if (!rec)
      throw new PbError('E_NOT_FOUND', `nothing named "${name}" has run`, {
        possibleCause: 'this may be because no background run has that name',
      });
    return rec.$RETURN;
  }
  const timeout = opts.timeout;
  const value = await (timeout
    ? Promise.race([
        p.promise,
        new Promise((_, rej) =>
          setTimeout(
            () => rej(new PbError('E_TIMEOUT', `"${name}" was still running after ${timeout} ms`)),
            timeout,
          ),
        ),
      ])
    : p.promise);
  if (p.error) {
    p.reported = true;
    throw p.error;
  }
  return value;
}

/** How a named step stands: the `$status` of the run's record of it, or '' when nothing of that name has run. */
export const stepStatus = (name: string): string => String(finishedStep(name)?.$status ?? '');

/** What each of the grammar's states of a step says of its status. */
const STEP_STATES = {
  running: (s: string) => s === 'running',
  finished: (s: string) => s !== '' && s !== 'running',
  passed: (s: string) => s === 'passed',
  failed: (s: string) => s === 'failed' || s === 'soft-failed',
};

export type StepState = keyof typeof STEP_STATES;

/** Whether a status is one of a step's states; undefined for a word that is none of them. */
export const statusIs = (status: string, state: string): boolean | undefined =>
  Object.hasOwn(STEP_STATES, state) ? STEP_STATES[state as StepState](status) : undefined;

/** Wait until a named step is in a state (`wait for the "Upload" Step that is passed`). */
export async function waitForState(name: string, state: StepState, timeout = 30_000): Promise<string> {
  const end = Date.now() + timeout;
  for (;;) {
    const s = stepStatus(name);
    const done = STEP_STATES.finished(s);
    if (STEP_STATES[state](s)) {
      // A background failure surfaces when something waits on it.
      const p = table().get(name);
      if (p?.error && state !== 'failed') {
        p.reported = true;
        throw p.error;
      }
      return s;
    }
    if (state !== 'running' && done && state !== 'finished')
      throw new PbError('E_ASSERT', `"${name}" ${s}, not ${state}`);
    if (Date.now() > end)
      throw new PbError(
        'E_TIMEOUT',
        `"${name}" did not reach "${state}" in ${timeout} ms (it is ${s || 'not started'})`,
      );
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** At the end of a test: wait for every background run; gives back the failures nothing waited on. */
export async function settleBackground(ti: TestInfo): Promise<Error[]> {
  const runs = [...(pending.get(ti)?.values() ?? [])];
  pending.delete(ti);
  await Promise.allSettled(runs.map((p) => p.promise));
  return runs.flatMap((p) => (p.error && !p.reported ? [p.error] : []));
}
