// Scope chain for the current run, worker, test, and step.
import {
  AsyncDefinitionNeeded,
  defines,
  definesAlike,
  type Definition,
  scopeDefinition,
  withDefinitionsReady,
} from './definitions.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { basename, dirname, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, type TestInfo } from '@playwright/test';
import { type LeftOverBecame, leftOverSaid, masked, PbError } from '../registry/index.ts';
import { placesAsWritten } from './aswritten.ts';
import {
  beginNoKey,
  beginRun,
  keyedMap,
  link,
  type Run,
  runIn,
  runNamed,
  runsAround,
  sameMap,
  unlink,
} from './keyed.ts';
import { recordOf, type ValueMap } from './map.ts';
import { saveToRun } from './runstore.ts';
import { useWriter } from './save.ts';
import { maskError, onForget, onSave, type Saved, Scope, type ScopeKind, useSavingFrom } from './scope.ts';
import { fromJson, toJson } from './written.ts';

export const RUN_DATA_ENV = 'PLAYBLOCKS_RUN_DATA';

const als = new AsyncLocalStorage<Scope>();
let runScope: Scope | undefined;
let workerScope: Scope | undefined;
const testScopes = new WeakMap<TestInfo, Scope>();

const inWorker = () => process.env.TEST_WORKER_INDEX !== undefined;
// What says where a step stands is a stack.
if (inWorker()) placesAsWritten();

function readRunEnv(): Record<string, unknown> {
  const raw = process.env[RUN_DATA_ENV];
  if (!raw) return {};
  try {
    return fromJson(raw) as Record<string, unknown>;
  } catch {
    throw new PbError('E_STATE', `${RUN_DATA_ENV} is not valid JSON`);
  }
}

class RunScope extends Scope {
  /** Before the workers start, what the run starts with; from then on, what is saved to the run. */
  override set(key: string, value: unknown): void {
    if (this.readonly && !this.map.has(key.trim())) {
      saveToRun(key, value, { oneEntry: true });
      return;
    }
    super.set(key, value);
    // Workers start after globalSetup and inherit the environment.
    process.env[RUN_DATA_ENV] = toJson(this.map.values());
  }
}

export function getRunScope(): Scope {
  if (!runScope) {
    runScope = new RunScope('run', 'run', undefined, readRunEnv());
    if (inWorker()) runScope.freeze();
  }
  return runScope;
}

export function getWorkerScope(): Scope {
  workerScope ??= new Scope('worker', `worker ${process.env.TEST_WORKER_INDEX ?? 'main'}`, getRunScope());
  return workerScope;
}

/** The test each test scope is of. */
const testOf = new WeakMap<Scope, TestInfo>();

/** The test Playwright runs now, and the one that began what runs here, where a step or a scope of it is around. */
function testsHere(): { now?: TestInfo; mine?: TestInfo } {
  const scope = als.getStore()?.find('test');
  const mine = scope && testOf.get(scope);
  try {
    return { now: base.info(), mine };
  } catch {
    return { mine };
  }
}

/**
 * The running test, for the code that asks. None for what a test left running once it is over: the test
 * Playwright names is another by then, and none of its pages, values and records are that code's.
 */
export function currentTestInfo(): TestInfo | undefined {
  const { now, mine } = testsHere();
  return mine && mine !== now ? undefined : now;
}

/** What Playwright runs of a test beside its body, by its own word; the fixture that is given up, too. */
type Around = 'beforeAll' | 'beforeEach' | 'afterEach' | 'afterAll' | 'teardown';

/** Which hook of the running test it is now, or that a fixture of it is given up; undefined in its body. */
export function hookNow(): Around | undefined {
  // Playwright tells it to its own fixtures alone.
  const info = currentTestInfo() as
    | (TestInfo & {
        _currentHookType?(): Around | undefined;
        _timeoutManager?: { _running?: { runnable?: { fixture?: { phase?: string } } } };
      })
    | undefined;
  const phase = info?._timeoutManager?._running?.runnable?.fixture?.phase;
  return info?._currentHookType?.() ?? (phase === 'teardown' ? 'teardown' : undefined);
}

/** Whether what runs now cleans up after a test: that runs whatever became of the test. */
export const cleaningUp = (): boolean => {
  const hook = hookNow();
  return hook === 'afterEach' || hook === 'afterAll' || hook === 'teardown';
};

/** What is told of what a test left running, in place of anything of its own. */
const leftOvers = new WeakSet<object>();

/**
 * It is told by its place: its words, and why it failed, may hold a secret, and what the test knew of its
 * secrets went with it.
 */
function leftOver(what: string, became: LeftOverBecame, test: TestInfo, at = callerLocation()): PbError {
  const { file, line } = at ?? runningStep()?.at ?? test;
  const e = new PbError('E_STATE', leftOverSaid(what, `${basename(file)}:${line}`, became, test.title), {
    possibleCause: `this may be because the test did not wait for it (an \`await\` missing in front of it, or of what runs it)${
      // Nothing says which code a fixture runs, so what stands behind its `use` in a block is its first test's.
      testsHere().now
        ? ''
        : ', or because it stands after `use` in a block of a fixture that lives as long as its worker: behind that block, it runs as the worker ends'
    }`,
  });
  leftOvers.add(e);
  return e;
}

/** Refuse to begin what a test left running once that test is over; `at`: where it was called, where that is known. */
export function refuseLeftOver(what: string, at?: Place): void {
  const { now, mine } = testsHere();
  if (mine && mine !== now) throw leftOver(what, 'did not run', mine, at);
}

/** The test what begins here is of: the one a step or a scope of it is around, else the one that runs. */
export function testAround(): TestInfo | undefined {
  const { now, mine } = testsHere();
  return mine ?? now;
}

/**
 * What to say in place of a failure that came once the test it is of (`began`, where nothing around it says) was
 * over: the test that runs by then would be told of it, as if it were its own. Undefined for any other.
 */
export function failedLate(
  err: unknown,
  began?: TestInfo,
  { what = 'the step', at }: { what?: string; at?: Place } = {},
): PbError | undefined {
  if (leftOvers.has(err as object)) return err as PbError;
  const { now, mine = began } = testsHere();
  return mine && mine !== now ? leftOver(what, 'failed too late', mine, at) : undefined;
}

/**
 * Run a block that holds steps and is none of its own (a lock, `walk`, `works`) in the scope it stands in, the
 * test's where no step is around it: so what it holds is known for that test's, however late it runs. `still`
 * refuses to go on where that test is over by then.
 */
export function asHere<T>(what: string, fn: (still: () => void) => Promise<T>): Promise<T> {
  const at = callerLocation();
  const still = () => refuseLeftOver(what, at);
  return als.run(currentScope(), async () => {
    still();
    try {
      return await fn(still);
    } catch (e) {
      throw e instanceof EndSignal ? e : (failedLate(e, undefined, { what, at }) ?? e);
    }
  });
}

/**
 * The master block: every test runs as if nested inside it. The step library
 * gives each test a master block scope, which becomes the parent of the test's own scope.
 */
let masterScopeOf: ((info: TestInfo) => Scope | undefined) | undefined;
export function useMasterScope(fn: (info: TestInfo) => Scope | undefined): void {
  masterScopeOf = fn;
}

/** Run fn with scope as the current scope (the master block's body runs in its own scope). */
export function runInScope<T>(scope: Scope, fn: () => T): T {
  return als.run(scope, fn);
}

export function getTestScope(info: TestInfo | undefined = currentTestInfo()): Scope | undefined {
  if (!info) return undefined;
  let s = testScopes.get(info);
  if (!s) {
    s = new Scope('test', info.title, masterScopeOf?.(info) ?? getWorkerScope());
    testScopes.set(info, s);
    testOf.set(s, info);
    // Keyed tables defined at the top of the test's file are readable by key in its tests.
    for (const [k, v] of fileTables.get(info.file) ?? []) s.map.put(k, v);
  }
  return s;
}

/** Keyed tables defined at the top level of a spec file: file -> key -> rows. */
const fileTables = new Map<string, Map<string, unknown>>();
const testTables = new WeakMap<Scope, Set<string>>();

/**
 * A standalone table with a key, readable by key or path from any step ({{buyers}},
 * {{buyers[1].name}}): defined inside a test, it belongs to that test; at the top of a spec file,
 * to every test in the file. A key used twice there is a hard error, as is a key a data file has.
 */
export function registerKeyedTable(key: string, rows: unknown, fileKeyExists: (k: string) => boolean): void {
  if (!/^[A-Za-z_][\w-]*$/.test(key))
    throw new PbError('E_INPUT', `bad table key "${key}": use a plain name`, {
      possibleCause:
        "this may be because a table key is a plain name, with no dots or brackets (table([...], { key: 'buyers' }))",
    });
  if (fileKeyExists(key))
    throw new PbError('E_INPUT', `two things have the key "${key}": this table and a data file`, {
      possibleCause: 'this may be because a data file already has that key',
    });
  const info = currentTestInfo();
  if (info) {
    const scope = getTestScope(info)!;
    const seen = testTables.get(scope) ?? new Set<string>();
    if (seen.has(key) || fileTables.get(info.file)?.has(key))
      throw new PbError('E_INPUT', `the table key "${key}" is used twice in this test`, {
        possibleCause: 'this may be because two tables in this test have the same key',
      });
    seen.add(key);
    testTables.set(scope, seen);
    scope.set(key, rows);
    return;
  }
  const file = callerLocation()?.file ?? '(no file)';
  const m = fileTables.get(file) ?? new Map<string, unknown>();
  if (m.has(key))
    throw new PbError('E_INPUT', `the table key "${key}" is used twice in ${file}`, {
      possibleCause: 'this may be because two tables in this test have the same key',
    });
  m.set(key, rows);
  fileTables.set(file, m);
}

/** The scopes flows run in. */
export const flowScopes = new WeakSet<Scope>();

/** The scope of the flow that runs around here, the innermost; undefined in a test's own steps. */
export function flowAround(from: Scope | undefined = als.getStore()): Scope | undefined {
  for (let s = from; s; s = s.parent) if (flowScopes.has(s)) return s;
  return undefined;
}

// Who writes now (an ordered linked map's default key): the innermost flow, else the test.
useWriter(() => {
  const flow = flowAround();
  if (flow) return flow.name;
  return (
    currentTestInfo()?.titlePath.slice(1).join(' > ') ??
    `worker ${process.env.TEST_WORKER_INDEX ?? process.pid}`
  );
});

/** The innermost scope: current step, else current test, else worker. */
export function currentScope(): Scope {
  return als.getStore() ?? getTestScope() ?? getWorkerScope();
}

/** The blocks and steps that are over. */
const ended = new WeakSet<Scope>();
export function endScope(scope: Scope): void {
  ended.add(scope);
}
export const hasEnded = (scope: Scope): boolean => ended.has(scope);

/** The innermost of a scope and the blocks around it, a flow's caller's among them, that still runs. */
export function stillAround(scope: Scope): Scope | undefined {
  let at: Scope | undefined = scope;
  for (let s: Scope | undefined = scope; s; s = s.settingsParent ?? s.parent)
    if (ended.has(s)) at = s.settingsParent ?? s.parent;
  return at;
}

/** Run fn in a new child scope without a Playwright step. */
export function withScope<T>(kind: ScopeKind, name: string, fn: () => T, parent: Scope = currentScope()): T {
  const scope = parent.child(kind, name);
  const out = als.run(scope, fn);
  const over = () => endScope(scope);
  if (out instanceof Promise) out.then(over, over);
  else over();
  return out;
}

/** What the phrases of a line, or everything in a block with an ID, have saved past themselves so far. */
interface Gathering {
  saved: Saved[];
  /** The maps the step has by its name and its ID, which hold it too from the moment it is saved. */
  own: readonly ValueMap[];
  block: boolean;
  /** The nearest block with an ID around it. */
  around?: Gathering;
}
const gathering = new AsyncLocalStorage<Gathering>();
/** What stays in a group or a line ends with it, and is no part of what a step leaves. */
const staysThere = (map: ValueMap): boolean => map.kind === 'step' && !map.under;
onSave((e) => {
  // What is saved to the ledger is read there alone.
  if (!e.entry || staysThere(e.map) || e.map.kind === 'ledger') return;
  for (let g = gathering.getStore(); g; g = g.around) {
    for (const map of g.own) link(map, e, g.saved);
    g.saved.push(e);
  }
});
// A value the step itself lets go is nothing it leaves, under its own name either.
onForget((at, name) => {
  if (staysThere(at)) return;
  const there = (e: Saved): boolean => e.name === name && sameMap(e.map, at);
  for (let g = gathering.getStore(); g; g = g.around) {
    const gone = g.saved.filter(there);
    for (const map of g.own) unlink(map, name, gone);
    for (const e of gone) g.saved.splice(g.saved.indexOf(e), 1);
  }
});

/** Run a line, or a `block` of them, noting what it saves, in the maps of its `own` too. */
export function gather<T>(
  { saved = [], own = [], block = false }: Partial<Pick<Gathering, 'saved' | 'own' | 'block'>>,
  fn: () => T,
): T {
  const now = gathering.getStore();
  return gathering.run({ saved, own, block, around: now?.block ? now : now?.around }, fn);
}

/** Run lines that are part of the line around them: what they save, that line saves. */
export function partOfLine<T>(fn: () => T): T {
  const line = gathering.getStore();
  return line ? gathering.run({ ...line, block: true }, fn) : fn();
}

/** The map a step's name has here, made when there is none. */
export const mapNamed = (name: string, title = name): ValueMap => keyedMap(name, currentScope(), title);

/** Tell of a run by its name here, all at once: how it stands, what it gave back, why it failed. `over`: it runs no more. */
export function tellRun(name: string, facts: Record<string, unknown>, o: { over?: boolean } = {}): void {
  runIn(mapNamed(name)).tell(facts, o.over ?? true);
}

/** A run begins here under a name; `noKey`: one nobody gave a key, told of apart from what is saved. */
export const beginHere = (name: string, o: { title?: string; noKey?: boolean } = {}): Run =>
  o.noKey ? beginNoKey(name, currentScope()) : beginRun(mapNamed(name, masked(o.title ?? name)));

/** What is told of a run by that name, and what its map holds, as it stands; undefined when nothing of that name has run. */
export function runOf(name: string): Record<string, unknown> | undefined {
  const map = runNamed(name, currentScope());
  return map && recordOf(map);
}

/** Whether a name is that of a run nobody gave a key, and of nothing a reference reads. */
export const runWithNoKey = (name: string): boolean => {
  const map = runNamed(name, currentScope());
  return !!map && !map.under;
};

/** The names of the test's runs so far. */
export const runNames = (): string[] => [...new Set(runsAround(currentScope()).map((r) => r.name))];

export interface StepOptions {
  /** Report failures at the step call instead of inside it (Playwright's `box`). */
  box?: boolean;
  /**
   * A name of its own: what is saved in the step is read by it ({{createOrder.id}}), with how its run
   * went ({{createOrder.$status}}).
   */
  name?: string;
  /** A permanent ID (from playblocks step.bookmark); reachable as {{#s7f3k2.id}}. */
  id?: string;
  /** One kind per step (plain by default; service for service calls). */
  kind?: string;
  /** Free labels for filtering; they do not select what runs. */
  tags?: string[];
  /** The scope a flow's steps run in, and where its run is told of (internal); any other step has one of its own here. */
  runs?: () => { scope: Scope; told: ValueMap };
  /** Disabled: kept in the code and skipped, with everything inside it. */
  skip?: boolean;
  /** A name an end step can end this block by beside its own: a flow's (internal). */
  endName?: string;
  /** This block is a flow: "end this flow" ends it (internal). */
  isFlow?: boolean;
  /**
   * A step's own definitions (written in a spec as `given` lines): definitions belonging to this step and its nested steps,
   * worked out only when used, gone when the step finishes.
   */
  defines?: Record<string, unknown>;
}

/**
 * The end step: ends this flow (whatever is running now), or a named
 * block the step is inside, as passed, failed or soft failed, with an optional value. Thrown by
 * the step and caught by that block, which finishes there; the run goes on right after it.
 */
export class EndSignal extends Error {
  /** 'flow', or a block's name. */
  readonly target: string;
  readonly outcome: 'pass' | 'fail' | 'soft';
  readonly value: unknown;
  readonly why: string;
  /** Pass even after soft failures inside ("as passed anyway"). */
  readonly force: boolean;
  constructor(target: string, outcome: 'pass' | 'fail' | 'soft', value: unknown, why: string, force = false) {
    super(`end ${target === 'flow' ? 'this flow' : `"${target}"`}${why ? `: ${why}` : ''}`);
    this.target = target;
    this.outcome = outcome;
    this.value = value;
    this.why = why;
    this.force = force;
  }
}

const blockChain = new AsyncLocalStorage<{ names: string[]; flows: number; step?: RunningStep }>();

/** The named blocks (and flows) around the current step, innermost last. */
export function enclosingBlocks(): { names: string[]; inFlow: boolean } {
  const c = blockChain.getStore();
  return { names: c?.names ?? [], inFlow: (c?.flows ?? 0) > 0 };
}

/** Why something failed, as a record keeps it. */
export interface Failure {
  message: string;
  code?: string;
}

/** What a record says of the soft failures inside it: the first, and how many more there were. */
export function softError(softs: Failure[]): Failure & { soft: true } {
  const more = softs.length - 1;
  return {
    ...softs[0],
    ...(more > 0
      ? { message: `${softs[0].message} (and ${more} more soft failure${more > 1 ? 's' : ''})` }
      : {}),
    soft: true,
  };
}

/** A step running now. */
interface RunningStep {
  title: string;
  /** Its titles as the reports show them, outermost first (`run "Pay" > Pay > click the "Go" Button`). */
  path: string;
  /** What the reporter finds it by among the test's steps (`stepRefs`). */
  ref: number;
  at: Place;
}

/** The step running now, through every flow and group around it; none outside a test's steps. */
export const runningStep = (): RunningStep | undefined => blockChain.getStore()?.step;

/**
 * A number for each step of a test: where it was called, its titles, and which of the steps alike in both
 * it is. The test and the reporter each count them as they begin, so both know a step by one number,
 * however many are written alike. The titles are those of the steps around it too: Playwright's own
 * `test.step('Pay', pay)` and the step that `pay` is have one place. A number, since a text may be masked.
 */
export function stepRefs(): (at: Place, titles: string) => number {
  const begun = new Map<string, number>();
  return ({ file, line, column }, titles) => {
    const step = `${file}:${line}:${column} ${titles}`;
    const nth = (begun.get(step) ?? 0) + 1;
    begun.set(step, nth);
    return Number.parseInt(createHash('sha1').update(`${nth} ${step}`).digest('hex').slice(0, 12), 16);
  };
}
/** Whether a step running is told the titles of the steps around it by this version of Playwright. */
export const tellsTitles = (playwright: string): boolean =>
  playwright.localeCompare('1.55', undefined, { numeric: true }) >= 0;
const refsOf = new WeakMap<TestInfo, ReturnType<typeof stepRefs>>();

let softEnd: (why: string) => void = () => {};
/** The step library says how a block that ends as soft failed fails softly. */
export function useSoftEnd(fail: typeof softEnd): void {
  softEnd = fail;
}

/** How a step went that came to its end, by the failures in it: what its record says. */
export function endedAs(softs: Failure[], hards: Failure[]): Record<string, unknown> {
  const $status = hards.length ? 'failed' : softs.length ? 'soft-failed' : 'passed';
  const $error = hards.length ? { ...hards[0], soft: false } : softs.length ? softError(softs) : undefined;
  return { $status, $passed: !$error, ...($error ? { $error } : {}) };
}

/** What hears of the failures in what runs here, and what does around it. */
interface Hearing {
  softs: Failure[];
  hards: Failure[];
  around?: Hearing;
}
const hearing = new AsyncLocalStorage<Hearing | undefined>();
/**
 * Do something, each soft failure in it noted in `softs`, and in `hards` each that stopped a step and was kept
 * for the end (`walk`): none of what goes on beside it.
 */
export const hearSofts = <T>(softs: Failure[], fn: () => T, hards: Failure[] = []): T =>
  hearing.run({ softs, hards, around: hearing.getStore() }, fn);
/** Do something whose soft failures are its own to tell: nothing around it hears of them. */
export const unheard = <T>(fn: () => T): T => hearing.run(undefined, fn);
/** Whatever this happens in, the innermost first. */
function* hearers(): Generator<Hearing> {
  for (let h = hearing.getStore(); h; h = h.around) yield h;
}
/** Tell all that this happens in of a soft failure. */
export function tellSoft(failure: Failure): void {
  for (const h of hearers()) h.softs.push(failure);
}
/** Tell the same of a failure that stops the steps after it, and not what is around them (`walk`). */
export function tellHard(failure: Failure): void {
  for (const h of hearers()) h.hards.push(failure);
}
/** What failed softly in all that this happens in counts no more. */
export function forgiveSofts(): void {
  for (const h of hearers()) h.softs.length = 0;
}

interface StepMeta {
  title: string;
  name?: string;
  id?: string;
  kind?: string;
  tags?: string[];
}

const stepListeners: ((m: StepMeta) => void)[] = [];

/** Be told when a step with metadata (name, id, kind, tags) starts, inside that step. */
export function onStepMeta(fn: (m: StepMeta) => void): void {
  stepListeners.push(fn);
}

// PlayBlocks' own source folder (src or dist); frames inside it are not the step's caller.
const OWN = dirname(dirname(import.meta.filename));

/** A place in the test's code. */
interface Place {
  file: string;
  line: number;
  column: number;
}

/** Whether a file is PlayBlocks' own code. */
export const isOwnCode = (file: string): boolean => file.startsWith(OWN + sep);

/** Where the test code called into PlayBlocks: the first stack frame outside PlayBlocks. */
export const callerLocation = (): Place | undefined => placeIn(new Error().stack);

/** Where the project's code threw an error; undefined where its stack is in no file of the project's. */
export const placeThrown = (e: Error): Place | undefined => placeIn(e.stack);

/** The first place in a stack that is the project's own. */
function placeIn(stack = ''): Place | undefined {
  for (const l of stack.split('\n').filter((x) => /^\s+at /.test(x))) {
    const m = /\(?((?:file:\/\/)?[^\s()]+?):(\d+):(\d+)\)?$/.exec(l.trim());
    if (!m || m[1].startsWith('node:')) continue;
    let file = m[1];
    try {
      if (file.startsWith('file:')) file = fileURLToPath(file);
    } catch {
      continue;
    }
    if (!isAbsolute(file) || isOwnCode(file) || file.includes(`${sep}node_modules${sep}`)) continue;
    return { file, line: Number(m[2]), column: Number(m[3]) };
  }
  return undefined;
}

const scopeEnders = new WeakMap<Scope, (() => Promise<void>)[]>();

/**
 * Run fn when a block's scope ends (passed or failed), before its step closes: for work that spans
 * a block, such as an audit. Errors in fn are ignored.
 */
export function onScopeEnd(scope: Scope, fn: () => Promise<void>): void {
  const list = scopeEnders.get(scope) ?? [];
  list.push(fn);
  scopeEnders.set(scope, list);
}

async function endingScope<T>(scope: Scope, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } finally {
    const list = scopeEnders.get(scope);
    scopeEnders.delete(scope);
    for (const e of list ?? []) await e().catch(() => undefined);
    endScope(scope);
  }
}

let stepBegins: (step: RunningStep) => () => void = () => () => {};
/** Be told as each step of a test begins, from inside it, and by what is given back as it ends. */
export function onStepRun(fn: typeof stepBegins): void {
  stepBegins = fn;
}

/**
 * The body as a step of the test's reports, located at the test's call, so records can key it by spec file
 * and line; one called from no code of the test's (what a test left to do at its end) is where the step
 * around it is, else the test. `begun` is told once the step has begun. Outside a test, the body alone.
 */
async function reported<T>(
  title: string,
  body: () => Promise<T>,
  { box, begun }: { box?: boolean; begun?: (step: RunningStep) => void } = {},
): Promise<T> {
  const info = currentTestInfo();
  if (!info) return body();
  const outer = runningStep();
  const { file, line, column } = callerLocation() ?? outer?.at ?? info;
  const at = { file, line, column };
  let refs = refsOf.get(info);
  if (!refs) refsOf.set(info, (refs = stepRefs()));
  return await base.step(
    title,
    async (me?: { titlePath?: string[] }) => {
      const titles = me?.titlePath?.slice(info.titlePath.length).join(' > ') ?? title;
      const path = outer ? `${outer.path} > ${title}` : title;
      const step: RunningStep = { title, path, ref: refs(at, titles), at };
      begun?.(step);
      const ends = stepBegins(step);
      try {
        return await body();
      } catch (e) {
        if (e && typeof e === 'object') failedIn.set(e, [...(failedIn.get(e) ?? []), step]);
        throw e;
      } finally {
        ends();
      }
    },
    { box, location: at },
  );
}

const failedIn = new WeakMap<object, RunningStep[]>();
/** The steps an error came through on its way out so far, the innermost first. */
export const stepsFailed = (e: object): readonly RunningStep[] => failedIn.get(e) ?? [];

let runSteps = <T>(fn: () => Promise<T>): Promise<T> => fn();
/** The step library runs what a step holds: where its steps are goes with them, and is nobody else's. */
export function useStepRunner(run: typeof runSteps): void {
  runSteps = run;
}

/** A Playwright step with its own data scope. Outside a test it just runs fn in a child scope. */
export async function step<T>(title: string, fn: () => T | Promise<T>, opts: StepOptions = {}): Promise<T> {
  refuseLeftOver('the step');
  if (opts.skip) {
    if (opts.name) tellRun(opts.name, { $status: 'skipped' }, { over: false });
    if (currentTestInfo()) await reported(`${title} (disabled)`, async () => {});
    return undefined as T;
  }
  const here = currentScope();
  let child: Scope;
  // What is told of a named step is live: running while it runs, then passed or failed, with how many
  // times it ran. A reader of its name hears of it once it is over.
  let told: ValueMap | undefined;
  let byId: ValueMap | undefined;
  try {
    if (opts.id) byId = keyedMap(`#${opts.id}`, here);
    if (opts.runs) ({ scope: child, told } = opts.runs());
    else {
      told = opts.name ? mapNamed(opts.name, masked(title)) : undefined;
      child = here.child('step', title, told);
    }
  } catch (e) {
    // A name something else has: the step failed, in the report as any other.
    return reported(title, () => Promise.reject(e), { box: opts.box });
  }
  if (opts.defines) defines(opts.defines, child);
  const meta = opts.name || opts.id || opts.kind || opts.tags?.length;
  const run = told && beginRun(told, { $startedAt: Date.now(), $endedAt: null });
  const own = byId ? [byId] : [];
  const mine = [...new Set([opts.name, opts.endName])].filter((n) => n !== undefined);
  const outer = blockChain.getStore() ?? { names: [], flows: 0 };
  const chain: typeof outer = {
    names: [...outer.names, ...mine],
    flows: outer.flows + (opts.isFlow ? 1 : 0),
    step: outer.step,
  };
  const softs: Failure[] = [];
  const hards: Failure[] = [];
  let forced = false;
  const body = () =>
    blockChain.run(chain, () =>
      als.run(child, () =>
        endingScope(child, async () => {
          if (meta)
            for (const l of stepListeners)
              l({
                title,
                ...(opts.name ? { name: opts.name } : {}),
                ...(opts.id ? { id: opts.id } : {}),
                ...(opts.kind ? { kind: opts.kind } : {}),
                ...(opts.tags?.length ? { tags: opts.tags } : {}),
              });
          let out: T;
          try {
            try {
              out = await (own.length ? gather({ own, block: true }, fn) : fn());
            } catch (e) {
              // An end step aimed at this block (by name, or "this flow" at the innermost flow).
              const isMine =
                e instanceof EndSignal && (mine.includes(e.target) || (e.target === 'flow' && opts.isFlow));
              if (!isMine) throw e;
              const end = e as EndSignal;
              const called = `"${mine.at(-1) ?? title}"`;
              if (end.outcome === 'fail')
                throw new PbError('E_ASSERT', end.why || `${called} ended as failed`);
              if (end.outcome === 'soft') softEnd(end.why || `${called} ended as soft failed`);
              forced = end.force;
              out = end.value as T;
            }
          } catch (failure) {
            const e = failure instanceof EndSignal ? failure : (failedLate(failure) ?? failure);
            maskError(e);
            if (run)
              run.tell({
                $status: 'failed',
                $endedAt: Date.now(),
                $passed: false,
                // The same shape as a sentence step's error: { message, code }.
                $error: {
                  message: e instanceof Error ? e.message : String(e),
                  ...(e && typeof e === 'object' && 'code' in e
                    ? { code: (e as { code: unknown }).code }
                    : {}),
                  ...(e && typeof e === 'object' && 'kind' in e
                    ? { kind: (e as { kind: unknown }).kind }
                    : {}),
                  soft: false,
                },
              });
            throw e;
          }
          // Passed means no error and no failure inside (unless an end step forced a pass).
          if (run)
            run.tell(
              {
                ...(out === undefined ? {} : { $RETURN: out }),
                ...endedAs(forced ? [] : softs, forced ? [] : hards),
                $endedAt: Date.now(),
              },
              true,
            );
          return out;
        }),
      ),
    ) as Promise<T>;
  // Awaited, here and in `reported`: Playwright tells where in the test's code a step failed by who waits for it.
  const begun = (me: RunningStep) => {
    chain.step = me;
  };
  return await runSteps(() => hearSofts(softs, () => reported(title, body, { box: opts.box, begun }), hards));
}

/** Whether a name of a group is handed over: a loop's own ($current, $loop) and its row itself are not. */
const isHanded = (name: string): boolean => !name.startsWith('$') && name !== 'row' && name !== 'rows';

/**
 * What a call is nested in, to pass into a flow, a test or a service call: the values of the groups
 * around it, out to the root they are in (inside a repeat for every row, the current row's).
 */
export function parentMap(scope: Scope = currentScope()): Record<string, unknown> {
  const maps = [scope.map];
  for (let s = scope; !s.root && s.parent; s = s.parent) maps.unshift(s.parent.map);
  const handed = maps.flatMap((m) => Object.entries(m.values()));
  return Object.fromEntries(handed.filter(([k]) => isHanded(k)));
}

/** What a scope hands over under a name (`parentMap`), what a line gives it among it (`given "id" is …`), worked out now. */
export async function handedAs(name: string, scope: Scope): Promise<unknown> {
  if (!isHanded(name)) return undefined;
  for (let s = scope; !s.root && s.parent; s = s.parent) {
    if (s.map.has(name)) return scope.get(name);
    if (!scopeDefinition(s, name)) continue;
    // What it is worked out from may be async in its turn (`{{order.id}}`): each is made ready as it is met.
    return withDefinitionsReady(async (ready) => {
      for (const met = new Set<Definition>(); ; )
        try {
          return scope.get(name);
        } catch (e) {
          if (!(e instanceof AsyncDefinitionNeeded) || met.has(e.definition)) throw e;
          met.add(e.definition);
          await ready.settle([e.definition]);
        }
    }, scope);
  }
  return undefined;
}

/**
 * The line and the groups around it as they stand, out to the root they are in, which is itself: for a run that
 * is passed them and goes on when they hold something else (a loop's next pass). What is saved in them later is
 * not there, and what the run changes there is changed in them too. Its settings are those of what it is a copy of.
 */
export function asItStands(scope: Scope = currentScope()): Scope {
  if (scope.root || !scope.parent) return scope;
  const now = new Scope(scope.kind, scope.name, asItStands(scope.parent), scope.map.asItStands());
  now.settingsParent = scope;
  if (flowScopes.has(scope)) flowScopes.add(now);
  definesAlike(now, scope);
  return now;
}

/** Test-only: forget cached scopes. */
export function resetScopes(): void {
  runScope = undefined;
  workerScope = undefined;
}

// The value map's "saved from" and "which test saved it last".
useSavingFrom(() => {
  const at = als.getStore();
  const test = currentTestInfo()?.title;
  return { from: at && at.kind !== 'test' ? at.name : '', ...(test === undefined ? {} : { test }) };
});
