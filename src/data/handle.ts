import { PbError } from '../registry/index.ts';
import { currentScope, getRunScope, getTestScope, getWorkerScope } from './context.ts';
import type { Scope } from './scope.ts';

export interface DataHandle {
  /** Look up a dotted path, innermost scope first. */
  get<T = unknown>(path: string): T | undefined;
  /** Like get, but throws E_NOT_FOUND with the visible keys as candidates. */
  require<T = unknown>(path: string): T;
  has(path: string): boolean;
  /** Forget a saved name in every step scope up to the test (not run or worker values). */
  forget(key: string): boolean;
  /** Set a value in the innermost scope (current step, else test). */
  set(key: string, value: unknown): void;
  /** Every visible value, innermost wins. */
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

export const data: DataHandle = {
  get: (path) => currentScope().get(path) as never,
  require(path) {
    const s = currentScope();
    if (!s.has(path)) {
      throw new PbError('E_NOT_FOUND', `no data value "${path}"`, {
        candidates: Object.keys(s.all()).slice(0, 20),
      });
    }
    return s.get(path) as never;
  },
  has: (path) => currentScope().has(path),
  forget: (key) => {
    let gone = false;
    for (
      let s: Scope | undefined = currentScope();
      s && (s.kind === 'step' || s.kind === 'test');
      s = s.parent
    )
      gone = s.forget(key) || gone;
    return gone;
  },
  set: (key, value) => currentScope().set(key, value),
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

/** Run-scope values. Set them in globalSetup; they are read-only in workers. */
export const runData = {
  set: (key: string, value: unknown) => getRunScope().set(key, value),
  get: (path: string) => getRunScope().get(path),
};
