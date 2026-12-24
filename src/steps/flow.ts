// The doers of running and ending: `run` (a flow, a test or a named step, by name, by path or by
// key), `call` (a service), and the words that end the test, this flow or a named block. Running
// and ending belong to a test: where a phrase runs in none (a live session), they are refused,
// naming that, from `testSide`.
import {
  asItStands,
  catalogEntry,
  currentScope,
  data,
  EndSignal,
  enclosingBlocks,
  filledNow,
  type Flow,
  flowNamed,
  flowNames,
  matching,
  onFlowCall,
  onWrittenInput,
  runInScope,
  runOf,
  type Scope,
  step,
} from '../data/index.ts';
import { standsFor } from '../lexicon/index.ts';
import { recordEvent } from '../records/index.ts';
import { later, PbError, withArticle } from '../registry/index.ts';
import { currentSettings, setSettings } from '../settings/index.ts';
import { apart, lookFor, namesOf, onlyReference, references, resolve, settling } from '../template/index.ts';
import { inBackground } from './background.ts';
import { defineDoer, type DoKit, type TestSide, testSide } from './doers.ts';
import { isPathRef, loadFlows, pathTarget, runTestByPath, testNamed, unfound } from './flows.ts';
import type { StepAction } from './grammar.ts';
import { handedBack } from './itvalue.ts';
import { endTest, softFail } from './outcome.ts';
import { afterTest, skipCleanups } from './pacing.ts';
import { userActing } from './users.ts';

/** `run test "…"` that found a flow, or `run flow "…"` that found a test. */
function notA(want: 'test' | 'flow', key: string, got: string): PbError {
  return new PbError('E_INPUT', `"${key}" is ${withArticle(got)}, not ${withArticle(want)}`, {
    possibleCause: `this may be because the step says what it runs; this one is run ${got === 'test' ? 'test' : 'flow'} "${key}" (or run "${key}", which takes either)`,
  });
}

/** run flow "…": no flow has the name (a named step is not a flow). */
async function noFlow(key: string, why = ''): Promise<PbError> {
  return new PbError('E_NOT_FOUND', `no flow called "${key}"${why}`, {
    possibleCause: await unfound(
      key,
      'this may be because no flow (flow("Name", ...)) in the project has this name, or it is defined only in a test file that is not running; a path reaches a flow anywhere (run flow "flows/checkout.ts > Checkout")',
    ),
    candidates: flowNames().slice(0, 20),
  });
}

/** A service call by key (calls/ in the data tree, or a .call file), run when used. */
function callEntry(key: string, given: Record<string, unknown> = {}): (() => Promise<unknown>) | undefined {
  const def = resolve(`{{data:calls.${key}}}`) ?? (catalogEntry(key, 'call') ? `call:${key}` : null);
  if (def === null || def === undefined) return undefined;
  return () => calling(key, given);
}

/** Call a service, by its name or as it is defined, with what it is given. */
async function calling(what: unknown, given: Record<string, unknown>): Promise<unknown> {
  const { call } = await later(() => import('../calls/index.ts'));
  // What an element holds is sent, never the element.
  const params = Object.fromEntries(Object.entries(given).map(([n, v]) => [n, standsFor(v)]));
  return call(what as Parameters<typeof call>[0], params, { unresolved: currentSettings().unresolved });
}

/**
 * What a key names, as the run of it: a flow, a named step, a finished step's record, a service
 * call, or any value with that key; a part after a dot is read from what it gives
 * (`{{run:checkout.total}}`). A name nothing has stops the step here, before anything starts.
 */
async function keyed(
  ref: string,
  side: TestSide,
  given: Record<string, unknown> = {},
): Promise<() => Promise<unknown>> {
  const [head, ...rest] = ref.split('.');
  const pick = (v: unknown) =>
    rest.length ? resolve(`{{__k.${rest.join('.')}}}`, { values: { __k: v } }) : v;
  if (!flowNamed(head)) await loadFlows();
  const c = flowNamed(head) ?? side.named(head);
  if (c) return async () => pick(await c());
  const fin = runOf(head);
  if (fin) return async () => pick('$RETURN' in fin && !rest.length ? fin.$RETURN : fin);
  const call = callEntry(head, given);
  if (call) return async () => pick(await call());
  const v = resolve(`{{key:${ref}}}`);
  if (v === null)
    throw new PbError('E_NOT_FOUND', `nothing to run called "${head}"`, {
      possibleCause: await unfound(
        head,
        'this may be because no flow (flow("Name", ...)), named step (pb(..., { name })), call in calls/ or file with that $key has this name, or it has another name, or it is not loaded yet',
      ),
      candidates: [...flowNames(), ...side.namedKeys()].slice(0, 20),
    });
  return async () => v;
}

/** Run what a key names, and give back what it gives. */
export async function runKeyed(ref: string, side: TestSide): Promise<unknown> {
  return (await keyed(ref, side))();
}

/** What a step passes to what it runs: a whole map of named values, inputs set by their names, and what the groups around it hold. */
interface Passed {
  map: Record<string, unknown>;
  named: Record<string, unknown>;
  around: Record<string, unknown>;
}

/** An input that may be left out is nothing where its reference finds nothing, and the run goes on: a misspelt name would show nowhere. */
async function tellNothing(input: string, what: string, written: unknown): Promise<void> {
  const ref = onlyReference(written);
  if (ref !== undefined && (await lookFor(ref, false)).missing)
    recordEvent({
      type: 'log',
      level: 'warn',
      msg: `the ${input} of ${what} is nothing: {{${ref.trim()}}} found nothing`,
    });
}

/** The references a default or a set's value holds, in a map or a list as far as it is plain data. */
function heldIn(v: unknown, seen = new Set<unknown>()): string[] {
  if (typeof v === 'string') return references(v).map((r) => r.raw);
  if (!v || typeof v !== 'object' || seen.has(v)) return [];
  if (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype) return [];
  seen.add(v);
  return Object.values(v).flatMap((x) => heldIn(x, seen));
}

// One reference alone is what it names, a thing itself, as where a line passes it; in a map or a list each is
// filled as in any data.
onWrittenInput({
  names(v) {
    const refs = heldIn(v);
    return refs.length ? refs.flatMap(namesOf) : undefined;
  },
  async fill(v, { name, what }) {
    const fill = () => (typeof v === 'string' ? resolve(v, { whole: true }) : filledNow(v, name));
    const is = await settling(() => apart(fill));
    if (is === null) await tellNothing(name, what, v);
    return is;
  },
});

async function passedBy(a: StepAction, k: DoKit, key: string): Promise<Passed> {
  // A kept date or element is one value, and no map.
  const map = a.input !== undefined ? standsFor(k.value(a.input)) : {};
  if (map === null || typeof map !== 'object' || Array.isArray(map))
    throw new PbError('E_INPUT', `${a.word} "${key}" passing … needs a map of named values`, {
      possibleCause: `this may be because what follows \`passing\` is not a map of named values: an input is set by its name (${a.word} "${key}" passing "name" set to "Ada"), or a saved map is passed whole (passing "{{buyer}}")`,
    });
  const named: Passed['named'] = {};
  for (const { name, from } of a.passing ?? []) {
    const input = k.text(name);
    named[input] = await k.handed(from);
    if (named[input] === null) await tellNothing(input, `"${key}"`, from.value);
  }
  const around = a.passContext ? testSide(k, a.word, 'passing the current context').parent() : {};
  return { map: map as Record<string, unknown>, named, around };
}

/** All that is passed as one map: what a step sets by name goes over the map, and both over the context. */
const together = ({ map, named, around }: Passed): Record<string, unknown> => ({
  ...around,
  ...map,
  ...named,
});

/** What a flow takes of what it is passed: a whole map fills the inputs its names match, and the log says what it left. */
function givenTo(f: Flow<unknown>, { map, named }: Passed): Record<string, unknown> {
  const { given, left } = matching(f.inputs, map);
  const misspelt = left.filter((x) => x.meant !== undefined);
  for (const { name, meant } of misspelt)
    recordEvent({
      type: 'log',
      level: 'warn',
      msg: `"${f.flowName}" takes no input "${name}" of the map it is passed (did you mean "${meant}", which is not filled?)`,
    });
  const rest = left.filter((x) => x.meant === undefined).map((x) => `"${x.name}"`);
  if (rest.length)
    recordEvent({
      type: 'log',
      level: 'debug',
      msg: `"${f.flowName}" takes no input ${rest.join(', ')} of the map it is passed`,
    });
  return { ...given, ...named };
}

/** Refuse values passed to what takes none. */
function takesNone(a: StepAction, key: string, passed: Passed): void {
  if (!Object.keys({ ...passed.map, ...passed.named }).length) return;
  throw new PbError('E_INPUT', `${a.word} "${key}": it takes no inputs`, {
    possibleCause: `this may be because "${key}" is a step or a value of this test, and only a flow, a test and a service call are passed values`,
  });
}

/**
 * What a run step runs, found: a flow by name, a test, a named step, anything a path reaches, or what a
 * key names. `tells` marks a run that keeps its own record under the key the step gives it.
 */
async function found(
  a: StepAction,
  k: DoKit,
  key: string,
  passed: Passed,
): Promise<{ go: () => Promise<unknown>; tells?: boolean }> {
  const side = testSide(k, a.word, 'a flow or a test');
  const set = a.set !== undefined ? k.text(a.set) : undefined;
  const aFlow = (f: Flow<unknown>) => ({
    go: () =>
      f(givenTo(f, passed), {
        as: a.as,
        set,
        isolated: a.isolated,
        ownSettings: a.ownSettings,
        // Its settings are its own; the user this very phrase names is who runs it.
        ...(a.ownSettings && a.actor
          ? { begins: (scope: Scope) => setSettings(scope, { user: userActing() }) }
          : {}),
        context: a.passContext,
        gives: handedBack,
      }),
    tells: true,
  });
  const aTest = (t: { file: string; title: string }) => {
    const values = together(passed);
    return {
      go: async () => {
        const { saved } = await runTestByPath(t.file, t.title, values);
        // Under a key, what the test saved is read by the key as a flow's saves are.
        if (a.as !== undefined) for (const [n, v] of Object.entries(saved)) data.step.set(n, v);
        return saved;
      },
    };
  };
  // run test "…": the kind is said, so only a test will do. A path says which file; a written name
  // is the one test of the project with that title.
  if (a.runs === 'test') {
    if (set !== undefined)
      throw new PbError(
        'E_INPUT',
        `run test "${key}" using the "${set}" Profile: a named set of values belongs to a flow`,
        {
          possibleCause: `this may be because \`using the … Profile\` names a flow's set of values; a test is passed its values (run test "${key}" passing "name" set to "Ada")`,
        },
      );
    const t = isPathRef(key) ? await pathTarget(key) : testNamed(key);
    if (t.kind !== 'test') throw notA('test', key, t.kind);
    return aTest(t);
  }
  // A path reaches any flow, test or call.
  if (isPathRef(key)) {
    const t = await pathTarget(key);
    // run flow "…": the kind is said, so a test at that path is refused.
    if (a.runs === 'flow' && t.kind === 'test') throw notA('flow', key, t.kind);
    if (t.kind === 'call') return { go: () => calling(t.def, together(passed)) };
    return t.kind === 'test' ? aTest(t) : aFlow(t.flow);
  }
  // A plain name is a flow's name, wherever it is defined.
  if (!flowNamed(key)) await loadFlows();
  const f = flowNamed(key);
  if (f) return aFlow(f);
  if (a.runs === 'flow') throw await noFlow(key);
  if (set !== undefined) throw await noFlow(key, ' (a named set of values belongs to a flow)');
  // Anything else a key names: a named step, a finished one, a service call, a value.
  const named = side.named(key);
  const go = named ?? (await keyed(key, side, together(passed)));
  if (named || !callEntry(key.split('.')[0])) takesNone(a, key, passed);
  return { go };
}

/** Run something under the key its step gives it: what is saved in it is read by the key, with how it went. */
const underKey = (a: StepAction, key: string, go: () => Promise<unknown>): Promise<unknown> =>
  a.as === undefined ? go() : step(key, go, { name: a.as });

/**
 * Run and come back. In the background it is started and left, and its record is live: by its key
 * ({{upload.$status}}), and to a question about the step by its key, else by the name of what runs.
 */
async function run(a: StepAction, k: DoKit): Promise<unknown> {
  testSide(k, a.word, 'a flow or a test');
  const key = k.text(a.value);
  // Read now, the values as they are, whenever it runs.
  const passed = await passedBy(a, k, key);
  const go = async (): Promise<() => Promise<unknown>> => {
    const { go, tells } = await found(a, k, key, passed);
    return tells ? go : () => underKey(a, key, async () => handedBack(await go()));
  };
  // What goes on past this line reads the context it is passed as it stands here.
  const here = a.passContext ? asItStands : currentScope;
  if (a.atEnd) {
    runInScope(here(), () => afterTest(key, async () => (await go())()));
    return undefined;
  }
  const runs = await go();
  if (!a.background) return runs();
  runInScope(here(), () => inBackground(a.as ?? key, runs, { noKey: a.as === undefined }));
  return undefined;
}
for (const w of ['run', 'run test', 'run flow']) defineDoer(w, run);

// A service call by name (calls/ in the data tree), or a call definition given inline.
defineDoer('call', async (a, k) => {
  const v = k.value(a.value ?? '');
  const what = v && typeof v === 'object' ? v : String(v);
  const key = typeof what === 'string' ? what : 'call';
  const given = together(await passedBy(a, k, key));
  return underKey(a, key, () => calling(what, given));
});

// Whether a flow is run in isolation: as its call says, else by the setting where it is called; one that is
// pinned there holds over the call.
onFlowCall(({ name, isolated }) => {
  const s = currentSettings();
  if (isolated === undefined || isolated === s.isolated) return s.isolated;
  if (!s.pin.includes('isolated')) return isolated;
  recordEvent({
    type: 'log',
    level: 'warn',
    msg: `"${name}" runs ${s.isolated ? 'in isolation' : 'without isolation'}: the setting "isolated" is pinned around it`,
  });
  return s.isolated;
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
