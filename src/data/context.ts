// Scope chain for the current run, worker, test, and step.
import { defines } from './definitions.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, type TestInfo } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { keyedMap, link, rootOf, runNamed, runsAround, tell } from './keyed.ts';
import { recordOf, ValueMap } from './map.ts';
import { saveToRun } from './runstore.ts';
import { useWriter } from './save.ts';
import { maskError, masked, onSave, type Saved, Scope, type ScopeKind, useSavingFrom } from './scope.ts';
import { fromJson, toJson } from './written.ts';

export const RUN_DATA_ENV = 'PLAYBLOCKS_RUN_DATA';

const als = new AsyncLocalStorage<Scope>();
let runScope: Scope | undefined;
let workerScope: Scope | undefined;
const testScopes = new WeakMap<TestInfo, Scope>();

const inWorker = () => process.env.TEST_WORKER_INDEX !== undefined;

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

/**
 * Refuse to begin what a test left running once that test is over. It is told by its place: its words may
 * hold a secret, and what the test knew of its secrets went with it.
 */
export function refuseLeftOver(what: string): void {
  const { now, mine } = testsHere();
  if (!mine || mine === now) return;
  const { file, line } = callerLocation() ?? runningStep()?.at ?? mine;
  throw new PbError(
    'E_STATE',
    `${what} at ${basename(file)}:${line} did not run: its test "${mine.title}" was over`,
    {
      possibleCause:
        'this may be because the test did not wait for it (an `await` missing in front of it, or of what runs it)',
    },
  );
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

/** Flows' own scopes: who writes an ordered linked map's entry from inside one. */
const flowScopes = new WeakSet<Scope>();

// Who writes now (an ordered linked map's default key): the innermost flow, else the test.
useWriter(() => {
  for (let s: Scope | undefined = als.getStore(); s; s = s.parent) if (flowScopes.has(s)) return s.name;
  return (
    currentTestInfo()?.titlePath.slice(1).join(' > ') ??
    `worker ${process.env.TEST_WORKER_INDEX ?? process.pid}`
  );
});

/** The innermost scope: current step, else current test, else worker. */
export function currentScope(): Scope {
  return als.getStore() ?? getTestScope() ?? getWorkerScope();
}

/** Run fn in a new child scope without a Playwright step. */
export function withScope<T>(kind: ScopeKind, name: string, fn: () => T, parent: Scope = currentScope()): T {
  return als.run(parent.child(kind, name), fn);
}

/** What the phrases of a line, or everything in a block with an ID, have saved past themselves so far. */
interface Gathering {
  saved: Saved[];
  block: boolean;
  /** The nearest block with an ID around it. */
  around?: Gathering;
}
const gathering = new AsyncLocalStorage<Gathering>();
onSave((e) => {
  // What stays in a group or a line ends with it, and is no part of what a step leaves.
  if (!e.entry || (e.map.kind === 'step' && !e.map.under)) return;
  for (let g = gathering.getStore(); g; g = g.around) g.saved.push(e);
});

/** Run a line, or a `block` of them, noting what it saves. */
export function gather<T>(saved: Saved[], fn: () => T, block = false): T {
  const now = gathering.getStore();
  return gathering.run({ saved, block, around: now?.block ? now : now?.around }, fn);
}

/** The map a step's name has here, made when there is none. */
export const mapNamed = (name: string, title = name): ValueMap => keyedMap(name, currentScope(), { title })!;

/** Tell of a run by its name here: how it stands, what it gave back, why it failed. `over`: it runs no more. */
export function tellRun(
  name: string,
  facts: Record<string, unknown>,
  o: { over?: boolean; implicit?: boolean } = {},
): void {
  const map = keyedMap(name, currentScope(), { implicit: o.implicit });
  if (map) tell(map, facts, o.over ?? facts.$status !== 'running');
}

/** What the map of a run by that name says and holds, as it stands; undefined when nothing of that name has run. */
export function runOf(name: string): Record<string, unknown> | undefined {
  const map = runNamed(name, currentScope());
  return map && recordOf(map);
}

/** The names of the test's runs so far. */
export const runNames = (): string[] => [...new Set(runsAround(currentScope()).map((m) => m.under!.key))];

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
  /**
   * The scope this step's own scope hangs from (a flow's sealed scope); by default the current
   * scope, so a step sees everything its callers saved.
   */
  scope?: Scope;
  /** Disabled: kept in the code and skipped, with everything inside it. */
  skip?: boolean;
  /** The name an end step can end this block by, when it has no record name (internal). */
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

let softFailures: () => Failure[] = () => [];
let softEnd: (why: string) => void = () => {};
/** The step library tells a block the soft failures so far, and how to add one. */
export function setSoftHooks(soFar: () => Failure[], add: (why: string) => void): void {
  softFailures = soFar;
  softEnd = add;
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
function callerLocation(): Place | undefined {
  for (const l of (new Error().stack ?? '').split('\n').slice(1)) {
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
      } finally {
        ends();
      }
    },
    { box, location: at },
  );
}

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
  let named: ValueMap | undefined;
  try {
    if (opts.name && !opts.scope) named = mapNamed(opts.name, masked(title));
  } catch (e) {
    // A name something else has: the step failed, in the report as any other.
    return reported(title, () => Promise.reject(e), { box: opts.box });
  }
  const child = opts.scope ?? here.child('step', title, named);
  if (opts.defines) defines(opts.defines, child);
  const meta = opts.name || opts.id || opts.kind || opts.tags?.length;
  // What is told of a named step is live: running while it runs, then passed or failed, with how many
  // times it ran. A reader of its name hears of it once it is over.
  const told = opts.name ? child.map : undefined;
  if (told)
    tell(told, {
      $status: 'running',
      $runs: Number(told.read('$runs') ?? 0) + 1,
      $startedAt: Date.now(),
      $endedAt: null,
    });
  const saved: Saved[] = [];
  const myName = opts.name ?? opts.endName;
  const outer = blockChain.getStore() ?? { names: [], flows: 0 };
  const chain: typeof outer = {
    names: myName ? [...outer.names, myName] : outer.names,
    flows: outer.flows + (opts.isFlow ? 1 : 0),
    step: outer.step,
  };
  const softBefore = softFailures().length;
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
              out = await (opts.id ? gather(saved, fn, true) : fn());
            } catch (e) {
              // An end step aimed at this block (by name, or "this flow" at the innermost flow).
              const mine =
                e instanceof EndSignal &&
                ((myName && e.target === myName) || (e.target === 'flow' && opts.isFlow));
              if (!mine) throw e;
              const end = e as EndSignal;
              if (end.outcome === 'fail')
                throw new PbError('E_ASSERT', end.why || `"${myName ?? title}" ended as failed`);
              if (end.outcome === 'soft') softEnd(end.why || `"${myName ?? title}" ended as soft failed`);
              forced = end.force;
              out = end.value as T;
            }
          } catch (e) {
            maskError(e);
            if (told)
              tell(told, {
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
          // Passed means no error and no soft failure inside (unless an end step forced a pass).
          const softs = softFailures().slice(softBefore);
          const soft = softs.length > 0 && !forced;
          if (told)
            tell(
              told,
              {
                ...(out === undefined ? {} : { $RETURN: out }),
                $status: soft ? 'soft-failed' : 'passed',
                $endedAt: Date.now(),
                $passed: !soft,
                ...(soft ? { $error: softError(softs) } : {}),
              },
              !told.under?.implicit,
            );
          if (opts.id) link(keyedMap(`#${opts.id}`, here)!, saved);
          return out;
        }),
      ),
    ) as Promise<T>;
  // Awaited, here and in `reported`: Playwright tells where in the test's code a step failed by who waits for it.
  return await runSteps(() =>
    reported(title, body, {
      box: opts.box,
      begun: (me) => {
        chain.step = me;
      },
    }),
  );
}

/** What a flow is called with: named values (a map), plus the reserved keys below. */
export type FlowInput = Record<string, unknown> & {
  /** A page for the flow's steps, passed on purpose (otherwise the test's browser in focus). */
  page?: unknown;
  /** A user for the flow's steps, passed on purpose (otherwise the test's user). */
  user?: string;
};

export interface FlowOptions extends StepOptions {
  /** The flow's own default values; the caller's map overrides or adds to them. */
  defaults?: Record<string, unknown>;
  /** The flow's own profile, for every step in it (the step library reads it): a map ({ phrasePause: 200 }) or a named profile ('Pega'). */
  profile?: string | Record<string, unknown>;
  /**
   * Named sets of defaults, like pickleball's tagged example rows:
   * { admin: { user: 'alice' }, guest: { user: 'guest' } }. A call picks one by name
   * (checkout({ name }, 'admin'), or run "Checkout" with "admin"); with none, the first set is
   * used. The set goes over `defaults`, and the caller's map over both.
   */
  sets?: Record<string, Record<string, unknown>>;
  /**
   * Also run the flow as a regular top-level test (off by default): once
   * per named set ("Checkout as admin"), or once with its defaults. flowTests() registers them.
   */
  test?: boolean;
  /**
   * "If this flow fails, record it": a ledger entry under this key
   * when the flow fails, recorded once where the failure happens (the step library writes it).
   */
  ledger?: string | { key: string; text?: string };
}

/** Inside a flow: the caller's values, reachable only on purpose. */
export interface FlowParent {
  /** A value the caller can see (its nearest saved value for the key or path). */
  get(path: string): unknown;
  /** The caller's name (the test's title, or the flow or step that ran this one). */
  readonly name: string;
}

/**
 * The run block's two toggles. bringSettings (on by
 * default): the caller's settings, hooks and triggers reach the flow; its values stay sealed.
 * asIfNested (off by default, tucked away): everything passes, saved values included, exactly as if
 * the flow were a block nested in the caller.
 */
interface FlowCallOptions {
  bringSettings?: boolean;
  asIfNested?: boolean;
}

/**
 * What Playwright hands the body of a plain step: its own object for that step. A flow that is the body
 * (`test.step('Pay', pay)`) runs with its defaults, since nobody gave it a value.
 */
interface PlainStep {
  attach(name: string, options?: object): Promise<void>;
  skip(...because: never[]): void;
}
const isPlainStep = (x: unknown): x is PlainStep =>
  !!x &&
  typeof x === 'object' &&
  Object.getPrototypeOf(x) !== Object.prototype &&
  typeof (x as PlainStep).attach === 'function' &&
  typeof (x as PlainStep).skip === 'function';

export type Flow<R> = ((
  input?: FlowInput | PlainStep,
  set?: string,
  call?: FlowCallOptions,
) => Promise<R>) & {
  flowName: string;
  kind?: string;
  tags?: string[];
  defaults: Record<string, unknown>;
  /** The named sets of defaults, in order. */
  sets: Record<string, Record<string, unknown>>;
  /** Runs as a top-level test too (flowTests()). */
  asTest: boolean;
};

const flows = new Map<string, Flow<unknown>>();
/**
 * The flows each file defines, keyed by the file: an app folder and a path find a flow by the file
 * that defines it, whatever was imported before (two apps may each have a flow named "values").
 */
const flowsByFile = new Map<string, Flow<unknown>[]>();

/** One key for one file on this computer, however its path was written. */
function fileKey(file: string): string {
  let f = resolve(file);
  try {
    f = realpathSync(f);
  } catch {}
  return process.platform === 'win32' ? f.toLowerCase() : f;
}
const flowCallers = new AsyncLocalStorage<Scope>();
type FlowHook = (input: FlowInput, scope: Scope, opts: FlowOptions) => void | Promise<void>;
const flowHooks: FlowHook[] = [];
const flowFailHooks: ((name: string, opts: FlowOptions, error: unknown) => void)[] = [];

/** Called when a flow fails, before the error goes on to its caller (the ledger's "record it"). */
export function onFlowFail(fn: (name: string, opts: FlowOptions, error: unknown) => void): void {
  flowFailHooks.push(fn);
}

/** For the step library: be told when a flow starts, with its input and its sealed scope. */
export function onFlowStart(fn: FlowHook): void {
  flowHooks.push(fn);
}

/** The current flow's caller, reachable on purpose ({{parent: key}} or input.parent). */
export function flowParent(): FlowParent | undefined {
  const caller = flowCallers.getStore();
  return caller && { name: caller.name, get: (path) => caller.get(path) };
}

/**
 * A flow: a named, sealed container step. It declares its own
 * defaults; the caller passes an explicit map that overrides or adds to them, and every step
 * inside sees those values. Nothing else from the caller leaks in: the flow's scope hangs from
 * the worker and run scopes, not from the caller's test or steps. The caller is reachable only
 * on purpose, through `parent` ({{parent: key}}). A page or user is passed in the map when the
 * flow should use one other than the test's own. Its name is its address: the run step finds it
 * (run "Sign in"), and once it finishes its saved values are reachable by name.
 */
export function flow<R>(
  name: string,
  fnOrOpts: ((input: FlowInput & { parent: FlowParent }) => R | Promise<R>) | FlowOptions,
  maybeFn?: ((input: FlowInput & { parent: FlowParent }) => R | Promise<R>) | FlowOptions,
): Flow<R> {
  const fn = (typeof fnOrOpts === 'function' ? fnOrOpts : maybeFn) as (
    input: FlowInput & { parent: FlowParent },
  ) => R | Promise<R>;
  if (typeof fn !== 'function')
    throw new PbError('E_INPUT', `flow "${name}" needs a function`, {
      possibleCause:
        "this may be because the flow was registered without its function (flow('Checkout', async ({ name }) => { ... }))",
    });
  const opts = ((typeof fnOrOpts === 'function' ? maybeFn : fnOrOpts) ?? {}) as FlowOptions;
  const defaults = { ...(opts.defaults ?? {}) };
  const sets = { ...(opts.sets ?? {}) };
  const run = async (given: FlowInput | PlainStep = {}, set?: string, call: FlowCallOptions = {}) => {
    const input: FlowInput = isPlainStep(given) ? {} : given;
    if (input === null || typeof input !== 'object' || Array.isArray(input))
      throw new PbError('E_INPUT', `flow "${name}" takes a map of named values`, {
        possibleCause: `this may be because what the flow was given is not a map of named values (${name}({ name: 'Ada' }); in a sentence: run "${name}" with {{({"name": "Ada"})}})`,
      });
    const setNames = Object.keys(sets);
    if (set !== undefined && !(set in sets))
      throw new PbError(
        'E_NOT_FOUND',
        `flow "${name}" has no set of defaults named "${set}"${setNames.length ? '' : ' (it has none; values go in a map of named values)'}`,
        {
          candidates: setNames,
          possibleCause: setNames.length
            ? `the set may be misnamed (one of: ${setNames.join(', ')})`
            : `the flow may have been given no values (run "${name}" with {{({"name": "Ada"})}}, or give it sets: flow('${name}', fn, { sets: { ${set}: { ... } } }))`,
        },
      );
    const chosen = set ?? setNames[0];
    const caller = currentScope();
    // What it saves is kept under its name. Sealed: the flow hangs from the master block (every test
    // and flow runs inside it), not from the caller, unless it runs as if nested.
    const key = opts.name ?? name;
    const own = keyedMap(key, caller, { title: name, ...(opts.name ? {} : { implicit: true, fresh: true }) });
    const sealed = new Scope(
      'step',
      name,
      call.asIfNested ? caller : (getTestScope()?.parent ?? getWorkerScope()),
      own ?? new ValueMap(rootOf(caller).map.kind),
      true,
    );
    flowScopes.add(sealed);
    if (!call.asIfNested) sealed.runsIn = rootOf(caller);
    if (call.bringSettings !== false && !call.asIfNested) sealed.settingsParent = caller;
    const values: Record<string, unknown> = { ...defaults, ...(chosen ? sets[chosen] : {}) };
    for (const [k, v] of Object.entries(input)) if (k !== 'page' && v !== undefined) values[k] = v;
    for (const [k, v] of Object.entries(values)) sealed.set(k, v);
    const parent: FlowParent = { name: caller.name, get: (p) => caller.get(p) };
    const stepOpts: StepOptions = {
      box: opts.box,
      kind: opts.kind,
      tags: opts.tags,
      id: opts.id,
      name: key,
      scope: sealed,
      isFlow: true,
    };
    return await flowCallers.run(caller, () =>
      step(
        name,
        async () => {
          for (const h of flowHooks) await h(input, sealed, opts);
          try {
            return await fn({ ...values, ...(input.page ? { page: input.page } : {}), parent });
          } catch (e) {
            for (const h of flowFailHooks) h(name, opts, e);
            throw e;
          }
        },
        stepOpts,
      ),
    );
  };
  const f = Object.assign(run, {
    flowName: name,
    kind: opts.kind,
    tags: opts.tags,
    defaults,
    sets,
    asTest: !!opts.test,
  });
  flows.set(name, f as Flow<unknown>);
  const file = callerLocation()?.file;
  if (file) {
    const k = fileKey(file);
    const mine = (flowsByFile.get(k) ?? []).filter((x) => x.flowName !== name);
    flowsByFile.set(k, [...mine, f as Flow<unknown>]);
  }
  return f;
}

/** The flows a file defines, in the order it defines them (after it is imported). */
export function flowsIn(file: string): Flow<unknown>[] {
  return flowsByFile.get(fileKey(file)) ?? [];
}

/** A flow by name (for the run step). */
export function flowNamed(name: string): Flow<unknown> | undefined {
  return flows.get(name);
}

export function flowNames(): string[] {
  return [...flows.keys()];
}

/** Every flow defined so far (for flowTests and the Workbench). */
export function allFlows(): Flow<unknown>[] {
  return [...flows.values()];
}

/**
 * What a call is nested in, to pass into a flow, a test or a service call: the values of the groups
 * around it, out to the root they are in (inside a repeat for every row, the current row's). Names
 * starting with $ ($current, $loop) and the row itself are left out.
 */
export function parentMap(scope: Scope = currentScope()): Record<string, unknown> {
  const maps = [scope.map];
  for (let s = scope; !s.root && s.parent; s = s.parent) maps.unshift(s.parent.map);
  const handed = maps.flatMap((m) => Object.entries(m.values()));
  return Object.fromEntries(handed.filter(([k]) => !k.startsWith('$') && k !== 'row' && k !== 'rows'));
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
