// Running in the background: any run (a flow, a step, a service call)
// can start and let the test move straight on. Every step record carries a live status as
// ordinary values ($status: running, passed, failed, soft-failed; $runs: how many times it ran),
// so waits, whiles, repeats and ifs can use them ("wait until the "Upload" step has finished").
// A background run's failure follows its own "if it fails" setting; it shows when something waits
// on it, and at the latest when the test ends, so it is never lost.
import type { TestInfo } from '@playwright/test';
import {
  beginHere,
  currentScope,
  currentTestInfo,
  endScope,
  keyedOf,
  maskError,
  refuseLeftOver,
  rootOf,
  type Run,
  runAround,
  runAs,
  runInScope,
  runOf,
  unheard,
  type ValueMap,
} from '../data/index.ts';
import { asOne } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import { holdSettings } from '../settings/index.ts';
import { ownStrand } from './focus.ts';
import { guarded, type IfItFails, isSoft, unanswered } from './outcome.ts';
import { TriggerStop } from './triggerstop.ts';

interface Pending {
  name: string;
  /** The map its name is in: the test's, or that of the flow or the group with a key it began in. */
  root: ValueMap;
  run: Run;
  promise: Promise<unknown>;
  error?: Error;
  how: IfItFails;
  /** It runs no more. */
  over?: boolean;
  reported?: boolean;
}

/** The runs a test has in the background, in the order they began. */
type Runs = Set<Pending>;
const pending = new WeakMap<TestInfo, Runs>();
const outside: Runs = new Set();

function table(): Runs {
  const ti = currentTestInfo();
  if (!ti) return outside;
  let m = pending.get(ti);
  if (!m) {
    m = new Set();
    pending.set(ti, m);
  }
  return m;
}

/**
 * The run in the background that a name is told of here, one of its own name inside it too; none where what is
 * told of is another run.
 */
function entryOf(name: string): Pending | undefined {
  const runs = [...table()];
  for (let map = keyedOf(runOf(name)); map; map = runAround(map)) {
    const told = map;
    const entry = runs.find((p) => p.run.map === told && p.run.stands());
    if (entry) return entry;
  }
  return undefined;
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
  const root = rootOf(currentScope()).map;
  if ([...t].some((p) => p.name === name && p.root === root && !p.over))
    throw new PbError('E_STATE', `"${name}" is already running in the background`, {
      possibleCause:
        'this may be because a run of that name has not finished (a second one has a key of its own: run "Upload" in the background as "second")',
    });
  // Running now. What the named step or flow it runs tells of itself is told of this run.
  const run = beginHere(name, { noKey: opts.noKey });
  // Started inside a `verify`, which answers for it, its failure counts softly, as any step's there.
  const answersFor = isSoft();
  const how = opts.ifItFails ?? (answersFor ? 'soft' : 'stop');
  const entry: Pending = { name, root, run, how, promise: Promise.resolve() };
  // In the scope it was started from: that says whose run it is, however long it goes on. It is a group of its
  // own there, as a flow is: who acts in it, and what a line of it sets, is its own, and the test's stays the test's.
  const from = currentScope();
  const own = from.child('step', name);
  own.settingsParent = from;
  // It goes by what the blocks around it say now, with what the bodies of their profiles do, which run first.
  const hold = holdSettings();
  hold(own);
  entry.promise = runInScope(own, async () => {
    const does = () => {
      const first = hold.bodies();
      // What a time limit watched may be over by now, and answers for nothing beside it.
      return (first ? first.then(fn) : fn()).catch((e) => {
        throw e instanceof TriggerStop ? new PbError('E_TIMEOUT', e.message) : e;
      });
    };
    // It begins where the steps are now, and leaves them there. It is no part of the line that began it: the two
    // take turns with the mouse and the keyboard.
    const go = () =>
      runAs([run], () =>
        ownStrand(currentTestInfo(), () => asOne(does, { apart: true }), { background: true }),
      );
    const runs = () => (how === 'stop' ? guarded('ignore', () => unanswered(go)) : guarded(how, go));
    // Where nothing around it answers for it, nothing around it hears of what fails softly in it either.
    const r = await (answersFor && how !== 'stop' ? runs() : unheard(runs));
    entry.over = true;
    endScope(own);
    run.tell({
      $status: r.ok ? 'passed' : how === 'soft' ? 'soft-failed' : 'failed',
      $passed: r.ok,
      ...(r.value !== undefined ? { $RETURN: r.value } : {}),
      ...(r.error ? { $error: r.error } : {}),
    });
    if (!r.ok && how === 'stop') {
      entry.error = new PbError('E_ASSERT', `"${name}" failed in the background: ${r.error?.message}`);
      maskError(entry.error);
    }
    return r.value;
  });
  // Outside a test nothing ends that would tell of them all.
  if (t === outside) for (const p of t) if (p.over) t.delete(p);
  t.add(entry);
}

/** The failure of a background run, told by whoever waits on it now; none where it goes on, or did not fail. */
function takeFailure(p: Pending | undefined): Error | undefined {
  if (p?.error) p.reported = true;
  return p?.error;
}

/** How a background run ended, with the failure that whoever waits on it tells; undefined while it goes on, and for a name none has. */
export function backgroundEnd(name: string): { status: string; tell(): Error | undefined } | undefined {
  const p = entryOf(name);
  const status = p && stepStatus(name);
  return status && STEP_STATES.finished(status) ? { status, tell: () => takeFailure(p) } : undefined;
}

/** Wait for a background run to finish; gives back what it returned, or throws its failure. */
export async function waitFor(name: string, opts: { timeout?: number } = {}): Promise<unknown> {
  const p = entryOf(name);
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
  const failure = takeFailure(p);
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
      const failure = state === 'failed' ? undefined : takeFailure(entryOf(name));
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
 * failures nothing waited on. Until all have ended each is there by name, so one may wait for another. A run
 * is part of its test: one that still goes on at `until`, when the test's time is over, is a failure too.
 */
export async function settleBackground(ti: TestInfo, until: number): Promise<Error[]> {
  const runs: Runs = pending.get(ti) ?? new Set();
  const ended = new Set<Pending>();
  const goingOn = () => [...runs].filter((p) => !ended.has(p));
  for (let left = goingOn(); left.length; left = goingOn()) {
    const all = Promise.all(left.map((p) => p.promise.catch(() => undefined).then(() => ended.add(p))));
    if (!(await inTime(all, until))) break;
  }
  pending.delete(ti);
  const lost = [...ended].flatMap((p) => (p.error && !p.reported ? [p.error] : []));
  const over = goingOn().map(
    ({ name }) =>
      new PbError(
        'E_TIMEOUT',
        `"${name}" was still running in the background when the time of its test was over (${ti.timeout} ms)`,
        {
          possibleCause:
            'this may be because it takes longer than the test may (test.setTimeout gives it more), or never ends',
        },
      ),
  );
  return [...lost, ...over];
}

/** Whether something is done by a time. */
async function inTime(done: Promise<unknown>, until: number): Promise<boolean> {
  if (until === Number.POSITIVE_INFINITY) return done.then(() => true);
  let timer: NodeJS.Timeout | undefined;
  const over = new Promise<false>((ok) => {
    timer = setTimeout(() => ok(false), Math.max(0, until - Date.now()));
  });
  try {
    return await Promise.race([done.then(() => true), over]);
  } finally {
    clearTimeout(timer);
  }
}
