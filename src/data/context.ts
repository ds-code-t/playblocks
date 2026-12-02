// Scope chain for the current run, worker, test, and step.
import { AsyncLocalStorage } from 'node:async_hooks';
import { dirname, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, type TestInfo } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { finishStep } from './layers.ts';
import { Scope, type ScopeKind } from './scope.ts';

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
    return JSON.parse(raw);
  } catch {
    throw new PbError('E_STATE', `${RUN_DATA_ENV} is not valid JSON`);
  }
}

class RunScope extends Scope {
  override set(key: string, value: unknown): void {
    super.set(key, value);
    // Workers start after globalSetup and inherit the environment.
    process.env[RUN_DATA_ENV] = JSON.stringify(Object.fromEntries(this.values));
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

function currentTestInfo(): TestInfo | undefined {
  try {
    return base.info();
  } catch {
    return undefined;
  }
}

export function getTestScope(info: TestInfo | undefined = currentTestInfo()): Scope | undefined {
  if (!info) return undefined;
  let s = testScopes.get(info);
  if (!s) {
    s = new Scope('test', info.title, getWorkerScope());
    testScopes.set(info, s);
  }
  return s;
}

/** The innermost scope: current step, else current test, else worker. */
export function currentScope(): Scope {
  return als.getStore() ?? getTestScope() ?? getWorkerScope();
}

/** Run fn in a new child scope without a Playwright step. */
export function withScope<T>(kind: ScopeKind, name: string, fn: () => T, parent: Scope = currentScope()): T {
  return als.run(parent.child(kind, name), fn);
}

export interface StepOptions {
  /** Report failures at the step call instead of inside it (Playwright's `box`). */
  box?: boolean;
  /**
   * A readable address: once the step finishes, the values saved in it are reachable from
   * anywhere by this name ({{createOrder.id}}).
   */
  name?: string;
  /** A permanent ID (from playblocks step.bookmark); reachable as {{#s7f3k2.id}}. */
  id?: string;
  /** One kind per step (plain by default; service for service calls). */
  kind?: string;
  /** Free labels for filtering; they do not select what runs. */
  tags?: string[];
}

export interface StepMeta {
  title: string;
  name?: string;
  id?: string;
  kind?: string;
  tags?: string[];
}

const stepListeners: ((m: StepMeta) => void)[] = [];
const implicitNames = new WeakSet<StepOptions>();

/** Be told when a step with metadata (name, id, kind, tags) starts, inside that step. */
export function onStepMeta(fn: (m: StepMeta) => void): void {
  stepListeners.push(fn);
}

// PlayBlocks' own source folder (src or dist); frames inside it are not the step's caller.
const OWN = dirname(dirname(import.meta.filename));

/** Where the test code called into PlayBlocks: the first stack frame outside PlayBlocks. */
export function callerLocation(): { file: string; line: number; column: number } | undefined {
  for (const l of (new Error().stack ?? '').split('\n').slice(1)) {
    const m = /\(?((?:file:\/\/)?[^\s()]+?):(\d+):(\d+)\)?$/.exec(l.trim());
    if (!m || m[1].startsWith('node:')) continue;
    let file = m[1];
    try {
      if (file.startsWith('file:')) file = fileURLToPath(file);
    } catch {
      continue;
    }
    if (!isAbsolute(file) || file.startsWith(OWN + sep) || file.includes(`${sep}node_modules${sep}`))
      continue;
    return { file, line: Number(m[2]), column: Number(m[3]) };
  }
  return undefined;
}

/** A Playwright step with its own data scope. Outside a test it just runs fn in a child scope. */
export async function step<T>(title: string, fn: () => T | Promise<T>, opts: StepOptions = {}): Promise<T> {
  const child = currentScope().child('step', title);
  const meta = opts.name || opts.id || opts.kind || opts.tags?.length;
  const body = () =>
    als.run(child, async () => {
      if (meta)
        for (const l of stepListeners)
          l({
            title,
            ...(opts.name ? { name: opts.name } : {}),
            ...(opts.id ? { id: opts.id } : {}),
            ...(opts.kind ? { kind: opts.kind } : {}),
            ...(opts.tags?.length ? { tags: opts.tags } : {}),
          });
      const out = await fn();
      // A named step's saved values become its own layer, reachable by name.
      const values = Object.fromEntries(child.values);
      if (opts.name) finishStep(opts.name, values, { quiet: implicitNames.has(opts) });
      if (opts.id) finishStep(`#${opts.id}`, values);
      return out;
    }) as Promise<T>;
  if (!currentTestInfo()) return body();
  // Steps are located at the test's call, so records can key them by spec file and line.
  const location = callerLocation();
  return base.step(title, body, { box: opts.box, ...(location ? { location } : {}) });
}

export type Component<A extends unknown[], R> = ((...args: A) => Promise<R>) & { componentName: string };

/** A named reusable flow that runs as one step, with sub-steps nested inside. */
const components = new Map<string, Component<unknown[], unknown>>();

/**
 * A named reusable flow that runs as one step, with sub-steps nested inside. Its name is its
 * address: the run step finds it (run "Sign in"), and its saved values are reachable by name
 * once it finishes. Options can give a kind (service for a service call) and tags.
 */
export function component<A extends unknown[], R>(
  name: string,
  fnOrOpts: ((...args: A) => R | Promise<R>) | StepOptions,
  maybeFn?: ((...args: A) => R | Promise<R>) | StepOptions,
): Component<A, R> {
  const fn = (typeof fnOrOpts === 'function' ? fnOrOpts : maybeFn) as (...args: A) => R | Promise<R>;
  const opts = ((typeof fnOrOpts === 'function' ? maybeFn : fnOrOpts) ?? {}) as StepOptions;
  // The component's own name is its address unless it clashes with a data key.
  const stepOpts = { ...opts, name: opts.name ?? name };
  if (!opts.name) implicitNames.add(stepOpts);
  const run = (...args: A) => step(name, () => fn(...args), stepOpts);
  const c = Object.assign(run, { componentName: name, kind: opts.kind, tags: opts.tags, arity: fn.length });
  components.set(name, c as unknown as Component<unknown[], unknown>);
  return c;
}

/** A component by name (for the run step). */
export function componentNamed(name: string): Component<unknown[], unknown> | undefined {
  return components.get(name);
}

export function componentNames(): string[] {
  return [...components.keys()];
}

/** Test-only: forget cached scopes. */
export function resetScopes(): void {
  runScope = undefined;
  workerScope = undefined;
}
