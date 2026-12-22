// The doers of running and ending: `run` (a flow, a test or a named step, by name, by path or by
// key), `call` (a service), and the words that end the test, this flow or a named block. Running
// and ending belong to a test: where a phrase runs in none (a live session), they are refused,
// naming that, from `testSide`.
import {
  catalogEntry,
  EndSignal,
  enclosingBlocks,
  finishedStep,
  flowNamed,
  flowNames,
} from '../data/index.ts';
import { standsFor } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { currentSettings } from '../settings/index.ts';
import { resolve, takeHoles } from '../template/index.ts';
import { inBackground } from './background.ts';
import { defineDoer, type DoKit, type TestSide, testSide } from './doers.ts';
import { isPathRef, loadFlows, pathTarget, runTestByPath, testNamed } from './flows.ts';
import type { StepAction } from './grammar.ts';
import { endTest, softFail } from './outcome.ts';
import { afterTest, skipCleanups } from './pacing.ts';

/** `run test "…"` that found a flow, or `run flow "…"` that found a test. */
function notA(want: 'test' | 'flow', key: string, got: string): PbError {
  return new PbError('E_INPUT', `"${key}" is a ${got}, not a ${want}`, {
    possibleCause: `this may be because the step says what it runs; this one is run ${got === 'test' ? 'test' : 'flow'} "${key}" (or run "${key}", which takes either)`,
  });
}

/** run flow "…": no flow has the name (a named step is not a flow). */
function noFlow(key: string): PbError {
  return new PbError('E_NOT_FOUND', `no flow called "${key}"`, {
    possibleCause:
      'this may be because no flow (flow("Name", ...)) in the project has this name, or it is defined only in a test file that is not running; a path reaches a flow anywhere (run flow "flows/checkout.ts > Checkout")',
    candidates: flowNames().slice(0, 20),
  });
}

/** A service call by key (calls/ in the data tree, or a .call file), run when used. */
function callEntry(key: string): (() => Promise<unknown>) | undefined {
  const def = resolve(`{{data:calls.${key}}}`) ?? (catalogEntry(key, 'call') ? `call:${key}` : null);
  if (def === null || def === undefined) return undefined;
  return async () => {
    const { call } = await import('../calls/index.ts');
    return call(key, {}, { unresolved: currentSettings().unresolved });
  };
}

/**
 * What a key names, as the run of it: a flow, a named step, a finished step's record, a service
 * call, or any value with that key; a part after a dot is read from what it gives
 * (`{{run:checkout.total}}`). A name nothing has stops the step here, before anything starts.
 */
async function keyed(ref: string, side: TestSide): Promise<() => Promise<unknown>> {
  const [head, ...rest] = ref.split('.');
  const pick = (v: unknown) =>
    rest.length ? resolve(`{{__k.${rest.join('.')}}}`, { values: { __k: v } }) : v;
  if (!flowNamed(head)) await loadFlows();
  const c = flowNamed(head) ?? side.named(head);
  if (c) return async () => pick(await c());
  const fin = finishedStep(head);
  if (fin) return async () => pick('$RETURN' in fin && !rest.length ? fin.$RETURN : fin);
  const call = callEntry(head);
  if (call) return async () => pick(await call());
  const v = resolve(`{{key:${ref}}}`);
  if (v === null)
    throw new PbError('E_NOT_FOUND', `nothing to run called "${head}"`, {
      possibleCause:
        'this may be because no flow (flow("Name", ...)), named step (pb(..., { name })), call in calls/ or file with that $key has this name, or it has another name, or it is not loaded yet',
      candidates: [...flowNames(), ...side.namedKeys()].slice(0, 20),
    });
  return async () => v;
}

/** Run what a key names, and give back what it gives. */
export async function runKeyed(ref: string, side: TestSide): Promise<unknown> {
  return (await keyed(ref, side))();
}

/** Start a run in the background, or run it now and give back what it gives. */
function now(a: StepAction, key: string, go: () => Promise<unknown>): Promise<unknown> | undefined {
  if (!a.background) return go();
  // Started and left; its record is live ({{Name.$status}}).
  inBackground(key, go);
  return undefined;
}

/**
 * Run and come back: a flow by name, a test, a named step, anything a path reaches, or what a key
 * names. A flow gets an explicit map of named values; nothing else.
 */
async function run(a: StepAction, k: DoKit): Promise<unknown> {
  const side = testSide(k, a.word, 'a flow or a test');
  const key = k.text(a.value);
  if (a.atEnd) {
    // Resolved now (the values as they are), run when the test ends.
    const input = a.input !== undefined ? k.value(a.input) : undefined;
    afterTest(key, async () => {
      if (a.runs === 'test') {
        const t = isPathRef(key) ? await pathTarget(key) : testNamed(key);
        if (t.kind !== 'test') throw notA('test', key, t.kind);
        return (await runTestByPath(t.file, t.title, (input as Record<string, unknown>) ?? {})).saved;
      }
      if (!flowNamed(key)) await loadFlows();
      const f = flowNamed(key);
      if (f) return f(input as Record<string, unknown> | undefined);
      if (a.runs === 'flow') throw noFlow(key);
      const named = side.named(key);
      if (named) return named();
      throw new PbError('E_NOT_FOUND', `nothing to run called "${key}"`);
    });
    return;
  }
  // A kept date or element is one value, and no map.
  let input = a.input !== undefined ? standsFor(k.value(a.input)) : undefined;
  const inputHoles = takeHoles();
  if (input !== undefined && (input === null || typeof input !== 'object' || Array.isArray(input)))
    throw new PbError('E_INPUT', `run "${key}" passing … needs a map of named values`, {
      possibleCause: `this may be because what follows \`passing\` is not a map of named values (run "${key}" passing {{({"name": "Ada"})}}, or a saved map: run "${key}" passing {{buyer}})`,
    });
  // "passing the current context": the values of the step this sentence is nested in, under the
  // call's own map.
  if (a.passParent) input = { ...side.parent(), ...((input as Record<string, unknown>) ?? {}) };
  const map = input as Record<string, unknown> | undefined;
  const set = a.set !== undefined ? k.text(a.set) : undefined;
  // The run block's toggles: bring my settings (on by default), run as if nested.
  const how = {
    ...(a.callSettings === 'without'
      ? { bringSettings: false }
      : a.callSettings === 'nested'
        ? { asIfNested: true }
        : {}),
    ...(inputHoles.length ? { holes: inputHoles } : {}),
  };
  // run test "…": the kind is said, so only a test will do. A path says which file; a written name
  // is the one test of the project with that title.
  if (a.runs === 'test') {
    if (set !== undefined)
      throw new PbError(
        'E_INPUT',
        `run test "${key}" using the "${set}" Profile: a set of defaults belongs to a flow`,
        {
          possibleCause: `this may be because \`using the … Profile\` names a flow's set of defaults; a test takes a map of named values (run test "${key}" passing {{buyer}})`,
        },
      );
    const t = isPathRef(key) ? await pathTarget(key) : testNamed(key);
    if (t.kind !== 'test') throw notA('test', key, t.kind);
    return now(a, key, async () => (await runTestByPath(t.file, t.title, map ?? {})).saved);
  }
  // A path reaches any flow, test or call.
  if (isPathRef(key)) {
    const t = await pathTarget(key);
    // run flow "…": the kind is said, so a test at that path is refused.
    if (a.runs === 'flow' && t.kind === 'test') throw notA('flow', key, t.kind);
    if (t.kind === 'call') {
      const { call } = await import('../calls/index.ts');
      return now(a, key, () =>
        call(t.def as Parameters<typeof call>[0], map ?? {}, { unresolved: currentSettings().unresolved }),
      );
    }
    if (t.kind === 'test')
      return now(a, key, async () => (await runTestByPath(t.file, t.title, map ?? {})).saved);
    const f = t.flow;
    return now(a, key, () => f(map, set, how));
  }
  // A plain name is a flow's name, wherever it is defined.
  if (!flowNamed(key)) await loadFlows();
  const c = flowNamed(key);
  if (c) return now(a, key, () => c(map, set, how));
  if (a.runs === 'flow') throw noFlow(key);
  if (set !== undefined)
    throw new PbError('E_NOT_FOUND', `no flow called "${key}" (a set of defaults belongs to a flow)`, {
      candidates: flowNames().slice(0, 20),
    });
  const named = side.named(key);
  if (named) return now(a, key, named);
  // Anything else a key names: a finished step, a service call, a value.
  return now(a, key, await keyed(key, side));
}
for (const w of ['run', 'run test', 'run flow']) defineDoer(w, run);

// A service call by name (calls/ in the data tree), or a call definition given inline.
defineDoer('call', async (a, k) => {
  const { call } = await import('../calls/index.ts');
  const v = k.value(a.value ?? '');
  let params = a.input !== undefined ? (k.value(a.input) as Record<string, unknown>) : {};
  if (a.passParent)
    params = { ...testSide(k, a.word, 'passing the current context').parent(), ...(params ?? {}) };
  return call((v && typeof v === 'object' ? v : String(v)) as Parameters<typeof call>[0], params ?? {}, {
    unresolved: currentSettings().unresolved,
  });
});

/** An end: the test, this flow or a named block ends, passed, failed or soft-failed. */
function end(a: StepAction, k: DoKit): unknown {
  testSide(k, a.word, 'a test to end');
  const why = a.value !== undefined ? k.text(a.value) : '';
  const value = a.returns !== undefined ? k.value(a.returns) : undefined;
  const blocks = enclosingBlocks();
  // "leave this flow" outside any flow ends the test, the same as ending the test.
  const target = a.endTarget === 'flow' && !blocks.inFlow ? 'test' : (a.endTarget ?? 'test');
  if (target !== 'test') {
    if (target !== 'flow' && !blocks.names.includes(target))
      throw new PbError('E_NOT_FOUND', `this step is not inside a block named "${target}"`, {
        candidates: blocks.names,
        possibleCause: blocks.names.length
          ? `the name may differ from the blocks around it: ${blocks.names.map((n) => `"${n}"`).join(', ')}`
          : 'this may be because no block around this step has a name (only "this flow" and "the test" can be ended here)',
      });
    throw new EndSignal(target, a.outcome ?? 'pass', value, why, !!a.force);
  }
  if (a.noCleanup) skipCleanups();
  if (a.outcome === 'fail') throw new PbError('E_ASSERT', why || 'the test failed on purpose');
  if (a.outcome === 'soft') softFail(new Error(why || 'the test ended as soft failed'));
  endTest(why, a.force);
  return value;
}
for (const w of [
  'pass the test',
  'fail the test',
  'soft-fail the test',
  'leave this flow',
  'fail this flow',
  'soft-fail this flow',
  'leave',
  'fail',
  'soft-fail',
])
  defineDoer(w, async (a, k) => end(a, k));
