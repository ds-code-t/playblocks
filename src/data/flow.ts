import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { PbError } from '../registry/index.ts';
import {
  callerLocation,
  currentScope,
  flowScopes,
  getTestScope,
  getWorkerScope,
  handedAs,
  type StepOptions,
  step,
} from './context.ts';
import { checkInputs, filledInputs, type Inputs, type InputSets, noSet } from './inputs.ts';
import { keyedMap, rootOf, runsStepsOf, toldOf } from './keyed.ts';
import { ValueMap } from './map.ts';
import { Scope } from './scope.ts';

/** What a flow is given: its inputs by name. Its steps are where its caller's are, and act as its caller's user. */
export type FlowInput = Record<string, unknown>;

export interface FlowOptions extends Pick<StepOptions, 'box' | 'id' | 'kind' | 'tags'> {
  /**
   * What it takes: each input by its name, with the kind of value it is, and a default where it has one:
   * { size: { kind: 'text', default: 'Small' }, buyer: { kind: 'Row' } }.
   */
  inputs?: Inputs;
  /**
   * Named sets of values for its inputs: { admin: { who: 'Alice' }, guest: { who: 'Guest' } }. A call picks
   * one by its name (run "Greet" using the "admin" Profile); with none, the first is used. The set goes
   * over the inputs' defaults, and what the call gives over both. A value of a set, as a default, may name a
   * reference ('{{who}}'), filled where the flow's steps stand.
   */
  sets?: InputSets;
  /** The flow's own profile, for every step in it (the step library reads it): a map ({ phrasePause: 200 }) or a named profile ('Pega'). */
  profile?: string | Record<string, unknown>;
  /** Also run the flow as a test of its own: once for each named set ("Checkout as admin"), or once with its defaults. flowTests() registers them. */
  test?: boolean;
  /**
   * "If this flow fails, record it": a ledger entry under this key
   * when the flow fails, recorded once where the failure happens (the step library writes it).
   */
  ledger?: string | { key: string; text?: string };
}

/** How one run of a flow goes. */
export interface FlowCall {
  /** The key it has: what it saves is read by it ({{checkout.total}}), with how the run went ({{checkout.$status}}). The same key twice is the same map. */
  as?: string;
  /** It reads only what it is passed, never what the test saved, and what it saves ends with it. */
  isolated?: boolean;
  /** Which of the flow's named sets of values it takes. */
  set?: string;
  /** Its steps read all that its caller's step reads, what the groups around the call hold included. */
  context?: boolean;
  /** Its steps take the settings its own blocks say, not its caller's. */
  ownSettings?: boolean;
  /** Told of the scope its steps run in before they do: what the step that runs it says of it (internal). */
  begins?: (scope: Scope) => void;
  /** What the run gives of what its function gives back, and is told under its key: the element a short reference stands for (internal). */
  gives?: (value: unknown) => Promise<unknown>;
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

export type Flow<R> = ((input?: FlowInput | PlainStep, call?: FlowCall) => Promise<R>) & {
  flowName: string;
  kind?: string;
  tags?: string[];
  inputs: Inputs;
  /** The named sets of values, in order. */
  sets: InputSets;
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
export function fileKey(file: string): string {
  let f = resolve(file);
  try {
    f = realpathSync(f);
  } catch {}
  return process.platform === 'win32' ? f.toLowerCase() : f;
}

type FlowHook = (scope: Scope, opts: FlowOptions) => void | Promise<void>;
const flowHooks: FlowHook[] = [];
const flowFailHooks: ((name: string, opts: FlowOptions, error: unknown) => void)[] = [];

/** Called when a flow fails, before the error goes on to its caller (the ledger's "record it"). */
export function onFlowFail(fn: (name: string, opts: FlowOptions, error: unknown) => void): void {
  flowFailHooks.push(fn);
}

/** For the step library: be told when a flow starts, with the scope its steps run in. */
export function onFlowStart(fn: FlowHook): void {
  flowHooks.push(fn);
}

/** Whether a run is in isolation: as its call says, by the setting in force where it is called. */
let isolation: (call: { name: string; isolated?: boolean }) => boolean = ({ isolated }) => !!isolated;
export function onFlowCall(decide: typeof isolation): void {
  isolation = decide;
}

/** The scopes a run of a flow has, and where the run is told of. */
function placeOfRun(name: string, call: FlowCall): { scope: Scope; told: ValueMap } {
  const caller = currentScope();
  const isolated = isolation({ name, isolated: call.isolated });
  // Every test and flow runs inside the master block, the nearest that holds nothing a test saved.
  const master = getTestScope()?.parent ?? getWorkerScope();
  const around = call.context ? caller : isolated ? master : rootOf(caller);
  const own =
    call.as !== undefined ? keyedMap(call.as, caller, name) : isolated ? new ValueMap('step') : undefined;
  let within = around;
  if (own) {
    within = new Scope('step', name, around, own, true);
    if (isolated) within.runsIn = rootOf(caller);
  }
  // Its inputs are the line's that runs it: they never touch what is saved under their names.
  const scope = new Scope('step', name, within);
  scope.settingsParent = call.ownSettings ? master : caller;
  flowScopes.add(scope);
  call.begins?.(scope);
  if (call.as !== undefined) return { scope, told: own! };
  const told = toldOf(name, caller, own);
  runsStepsOf(scope, name, { told, inside: own, caller });
  return { scope, told };
}

const notAMap = (name: string): PbError =>
  new PbError('E_INPUT', `flow "${name}" takes a map of named values`, {
    possibleCause: `this may be because what the flow was given is not a map of named values (${name}({ name: 'Ada' }); in a sentence: run "${name}" passing "name" set to "Ada")`,
  });

/** The named set of values a call takes: the one it names, else the first. */
function setOf(name: string, sets: InputSets, set: string | undefined): Readonly<Record<string, unknown>> {
  const names = Object.keys(sets);
  if (set === undefined) return names.length ? sets[names[0]] : {};
  if (Object.hasOwn(sets, set)) return sets[set];
  throw noSet(`"${name}"`, sets, set);
}

/**
 * A flow. Its name is its address: the run step finds it (run "Sign in"). It declares what it takes
 * (`inputs`), and every step in it reads those by name; the function is given the same values. What it gives
 * back is the run's result.
 */
export function flow<R>(
  name: string,
  fnOrOpts: ((input: FlowInput) => R | Promise<R>) | FlowOptions,
  maybeFn?: ((input: FlowInput) => R | Promise<R>) | FlowOptions,
): Flow<R> {
  const fn = (typeof fnOrOpts === 'function' ? fnOrOpts : maybeFn) as (input: FlowInput) => R | Promise<R>;
  if (typeof fn !== 'function')
    throw new PbError('E_INPUT', `flow "${name}" needs a function`, {
      possibleCause:
        "this may be because the flow was registered without its function (flow('Checkout', async ({ name }) => { ... }))",
    });
  const opts = ((typeof fnOrOpts === 'function' ? maybeFn : fnOrOpts) ?? {}) as FlowOptions;
  const inputs = { ...(opts.inputs ?? {}) };
  const sets = { ...(opts.sets ?? {}) };
  checkInputs(`flow "${name}"`, inputs, sets);
  const run = async (passed: FlowInput | PlainStep = {}, call: FlowCall = {}): Promise<R> => {
    const input: FlowInput = isPlainStep(passed) ? {} : passed;
    const caller = currentScope();
    /** What it is given: what the call says, over what the context it is passed has. */
    const given = async (): Promise<Record<string, unknown>> => {
      if (input === null || typeof input !== 'object' || Array.isArray(input)) throw notAMap(name);
      const said = Object.entries(input).filter(([, v]) => v !== undefined);
      const known: [string, unknown][] = [];
      for (const k of Object.keys(call.context ? inputs : {}))
        if (!said.some(([n]) => n === k)) known.push([k, await handedAs(k, caller)]);
      return Object.fromEntries([...known.filter(([, v]) => v !== undefined), ...said]);
    };
    const body = async (): Promise<R> => {
      const scope = currentScope();
      const called = await given();
      const set = setOf(name, sets, call.set);
      const values = await filledInputs(`"${name}"`, inputs, set, called, (k, v) => scope.set(k, v));
      for (const h of flowHooks) await h(scope, opts);
      try {
        const out = await fn(values);
        return call.gives ? ((await call.gives(out)) as R) : out;
      } catch (e) {
        for (const h of flowFailHooks) h(name, opts, e);
        throw e;
      }
    };
    // Awaited: Playwright tells where in the test's code a step failed by who waits for it.
    return await step(name, body, {
      box: opts.box,
      kind: opts.kind,
      tags: opts.tags,
      id: opts.id,
      name: call.as,
      endName: name,
      runs: () => placeOfRun(name, call),
      isFlow: true,
    });
  };
  const f = Object.assign(run, {
    flowName: name,
    kind: opts.kind,
    tags: opts.tags,
    inputs,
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
