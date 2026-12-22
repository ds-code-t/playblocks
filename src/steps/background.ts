// Running in the background: any run (a flow, a step, a service call)
// can start and let the test move straight on. Every step record carries a live status as
// ordinary values ($status: running, passed, failed, soft-failed; $runs: how many times it ran),
// so waits, whiles, repeats and ifs can use them ("wait until the "Upload" step has finished").
// A background run's failure follows its own "if it fails" setting; it shows when something waits
// on it, and at the latest when the test ends, so it is never lost.
import type { TestInfo } from '@playwright/test';
import {
  currentScope,
  currentTestInfo,
  maskError,
  refuseLeftOver,
  runInScope,
  runOf,
  tellNoKey,
  tellRun,
} from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { ownStrand } from './focus.ts';
import { guarded, type IfItFails, isSoft, unanswered } from './outcome.ts';

interface Pending {
  promise: Promise<unknown>;
  error?: Error;
  how: IfItFails;
  reported?: boolean;
}

/** The runs by name, the latest of each; an earlier one whose failure is still to be told has a key of its own. */
type Runs = Map<string | symbol, Pending>;
const pending = new WeakMap<TestInfo, Runs>();
const outside: Runs = new Map();

function table(): Runs {
  const ti = currentTestInfo();
  if (!ti) return outside;
  let m = pending.get(ti);
  if (!m) {
    m = new Map();
    pending.set(ti, m);
  }
  return m;
}

/**
 * Start fn in the background under a name and move on: inBackground('Upload', () => upload({ file })).
 * Its record ({{Upload.$status}}, {{Upload.$RETURN}}) is live; waitFor('Upload') waits for it. A line
 * that runs something with no key (`noKey`) is told of by the name of what it runs, and no reference reads it.
 */
export function inBackground(
  name: string,
  fn: () => Promise<unknown>,
  opts: { ifItFails?: IfItFails; noKey?: boolean } = {},
): void {
  refuseLeftOver(`the background run "${name}"`);
  const t = table();
  const tellOf = opts.noKey ? tellNoKey : tellRun;
  const earlier = t.get(name);
  if (earlier && runOf(name)?.$status === 'running')
    throw new PbError('E_STATE', `"${name}" is already running in the background`, {
      possibleCause:
        'this may be because a run of that name has not finished (a second one has a key of its own: run "Upload" in the background as "second")',
    });
  if (earlier?.error && !earlier.reported) t.set(Symbol(name), earlier);
  // Running now. The count goes up once per run: by the named step or flow it runs, or here when
  // it runs plain code.
  const runsBefore = Number(runOf(name)?.$runs ?? 0);
  tellOf(name, { $status: 'running' });
  // Started inside a `verify`, its failure counts softly, as any step's there.
  const how = opts.ifItFails ?? (isSoft() ? 'soft' : 'stop');
  const entry: Pending = { how, promise: Promise.resolve() };
  // In the scope it was started from: that says whose run it is, however long it goes on.
  entry.promise = runInScope(currentScope(), async () => {
    // It begins where the steps are now, and leaves them there.
    const own = () => ownStrand(currentTestInfo(), fn, { background: true });
    const r = await (how === 'stop' ? guarded('ignore', () => unanswered(own)) : guarded(how, own));
    const failed = !r.ok;
    const runs = Number(runOf(name)?.$runs ?? 0);
    tellOf(name, {
      $runs: runs > runsBefore ? runs : runsBefore + 1,
      $status: failed ? (how === 'soft' ? 'soft-failed' : 'failed') : 'passed',
      ...(r.value !== undefined ? { $RETURN: r.value } : {}),
      ...(r.error ? { $error: r.error } : {}),
    });
    if (failed && how === 'stop') {
      entry.error = new PbError('E_ASSERT', `"${name}" failed in the background: ${r.error?.message}`);
      maskError(entry.error);
    }
    return r.value;
  });
  t.set(name, entry);
}

/** The failure of a background run, told by whoever waits on it now; none where it goes on, or did not fail. */
function takeFailure(name: string): Error | undefined {
  const p = table().get(name);
  if (p?.error) p.reported = true;
  return p?.error;
}

/** How a background run ended, with the failure that whoever waits on it tells; undefined while it goes on, and for a name none has. */
export function backgroundEnd(name: string): { status: string; tell(): Error | undefined } | undefined {
  if (!table().has(name)) return undefined;
  const status = stepStatus(name);
  return STEP_STATES.finished(status) ? { status, tell: () => takeFailure(name) } : undefined;
}

/** Wait for a background run to finish; gives back what it returned, or throws its failure. */
export async function waitFor(name: string, opts: { timeout?: number } = {}): Promise<unknown> {
  const p = table().get(name);
  if (!p) {
    const rec = runOf(name);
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
  const failure = takeFailure(name);
  if (failure) throw failure;
  return value;
}

/** How a named step stands: the `$status` of the run's record of it, or '' when nothing of that name has run. */
export const stepStatus = (name: string): string => String(runOf(name)?.$status ?? '');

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
      const failure = state === 'failed' ? undefined : takeFailure(name);
      if (failure) throw failure;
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

/**
 * At the end of a test: wait for every background run, one that another starts among them; gives back the
 * failures nothing waited on. Until all have ended each is there by name, so one may wait for another.
 */
export async function settleBackground(ti: TestInfo): Promise<Error[]> {
  const runs: Runs = pending.get(ti) ?? new Map();
  const ended = new Set<Pending>();
  for (let left = [...runs.values()]; left.length; left = [...runs.values()].filter((p) => !ended.has(p))) {
    await Promise.allSettled(left.map((p) => p.promise));
    for (const p of left) ended.add(p);
  }
  pending.delete(ti);
  return [...ended].flatMap((p) => (p.error && !p.reported ? [p.error] : []));
}
