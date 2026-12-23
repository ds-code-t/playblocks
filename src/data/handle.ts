import { editDistance, PbError } from '../registry/index.ts';
import { currentScope, getRunScope, getTestScope, getWorkerScope } from './context.ts';
import { namesSeen } from './lookup.ts';
import { pathHead } from './path.ts';
import { forgetValue, savePlain } from './place.ts';
import type { Scope } from './scope.ts';

export interface DataHandle {
  /** Look up a dotted path, innermost scope first. */
  get<T = unknown>(path: string): T | undefined;
  /** Like get, but throws E_NOT_FOUND with the names nearest to it, of all that can be read here, as candidates. */
  require<T = unknown>(path: string): T;
  has(path: string): boolean;
  /** Let a saved value go, with its history, where `get` finds it; true when there was one. */
  forget(path: string): boolean;
  /**
   * Save a value, as a step's `save` does: in the flow or the group with a name around it, else in the
   * test. `data.step.set`, `data.test.set` and `data.run.set` name the place.
   */
  set(path: string, value: unknown): void;
  /**
   * All that is saved and seen here, each name with its value as `get` reads it: overrides, the values around
   * the step, the run's. A definition and a data file are saved by nobody, and are read when they are asked for.
   */
  all(): Record<string, unknown>;
  /** The current innermost scope. */
  readonly scope: Scope;
  readonly step: Scope;
  readonly test: Scope;
  readonly worker: Scope;
  readonly run: Scope;
}

function testScopeOrThrow(): Scope {
  const s = getTestScope();
  if (!s)
    throw new PbError('E_STATE', 'no test is running', {
      possibleCause:
        'this may be because this runs outside a test, where only data.worker and data.run exist',
    });
  return s;
}

/** Names in the order of how nearly they are spelt like one. */
const nearest = (name: string, names: string[]): string[] => {
  const far = new Map(names.map((n) => [n, editDistance(n.toLowerCase(), name.toLowerCase())]));
  return names.sort((a, b) => far.get(a)! - far.get(b)!);
};

export const data: DataHandle = {
  get: (path) => currentScope().get(path) as never,
  require(path) {
    const s = currentScope();
    if (!s.has(path)) {
      throw new PbError('E_NOT_FOUND', `no data value "${path}"`, {
        candidates: nearest(pathHead(path), namesSeen(s)).slice(0, 20),
      });
    }
    return s.get(path) as never;
  },
  has: (path) => currentScope().has(path),
  forget: (path) => forgetValue(currentScope(), path),
  set: (path, value) => {
    savePlain(currentScope(), path, value, { oneEntry: true });
  },
  all: () => currentScope().all(),
  get scope() {
    return currentScope();
  },
  get step() {
    const s = currentScope();
    return s.find('step') ?? s;
  },
  get test() {
    return testScopeOrThrow();
  },
  get worker() {
    return getWorkerScope();
  },
  get run() {
    return getRunScope();
  },
};

/** The values the run starts with. Set them in globalSetup; they are read-only in workers. */
export const runData = {
  set: (key: string, value: unknown) => getRunScope().set(key, value),
  get: (path: string) => getRunScope().get(path),
};
