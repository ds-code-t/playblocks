// Layers outside the scope chain: the override layer on top, and the finished-steps and files
// layers below the run. Lookup order, highest first: override, step (and its parents), test, run,
// finished steps, files; a template default comes last.
import { PbError } from '../registry/index.ts';
import { catalogEntry, fileValue } from './catalog.ts';
import { fromJson, toJson } from './written.ts';

const OVERRIDE_ENV = 'PLAYBLOCKS_OVERRIDE';

let overrides: Map<string, unknown> | undefined;

function overrideMap(): Map<string, unknown> {
  if (!overrides) {
    overrides = new Map();
    const raw = process.env[OVERRIDE_ENV];
    if (raw) {
      try {
        for (const [k, v] of Object.entries(fromJson(raw) as Record<string, unknown>)) overrides.set(k, v);
      } catch {
        throw new PbError('E_CONFIG', `${OVERRIDE_ENV} is not valid JSON`);
      }
    }
  }
  return overrides;
}

/** Values that win over every other layer for the whole run (command line, environment, config). */
export function setOverride(key: string, value: unknown): void {
  overrideMap().set(key, value);
  // Workers inherit the environment, so overrides set before they start reach them too.
  process.env[OVERRIDE_ENV] = toJson(Object.fromEntries(overrideMap()));
}

export function overrideValue(head: string): { found: boolean; value?: unknown } {
  const m = overrideMap();
  return m.has(head) ? { found: true, value: m.get(head) } : { found: false };
}

export function overrideValues(): Record<string, unknown> {
  return Object.fromEntries(overrideMap());
}

// ---------- finished steps ----------

// A named step's record belongs to the test that ran it and ends with that test (principle 15:
// every test starts clean), so a later test on the same worker never reads an earlier test's
// values. Records are kept per owner: the running test first, then the worker for steps run outside
// any test (a worker-level hook). The owners are held weakly, so a test's records go when its scope
// goes. With no owner known (plain code, outside any scope) the record goes on a list of its own.
type StepRecords = Map<string, Record<string, unknown>>;
let recordsOf = new WeakMap<object, StepRecords>();
const unowned: StepRecords = new Map();
let stepOwners: (() => object[]) | undefined;

/** Say who owns named-step records right now, nearest first (the test, then the worker). */
export function useStepOwners(fn: () => object[]): void {
  stepOwners = fn;
}

/** The lists a named step is read from, nearest first; a record is written to the first. */
function stepLists(create: boolean): StepRecords[] {
  const out: StepRecords[] = [];
  for (const o of stepOwners?.() ?? []) {
    let m = recordsOf.get(o);
    if (!m && create && !out.length) recordsOf.set(o, (m = new Map()));
    if (m) out.push(m);
  }
  out.push(unowned);
  return out;
}

/**
 * A named step finished: its saved values become reachable from anywhere by its name
 * ({{createOrder.id}}). A name that is also a data key is an error naming both.
 */
export function finishStep(
  name: string,
  values: Record<string, unknown>,
  opts: { quiet?: boolean } = {},
): void {
  const clash = catalogEntry(name);
  if (clash) {
    if (opts.quiet) return;
    throw new PbError('E_INPUT', `the step name "${name}" is also a data key (${clash.file}); rename one`);
  }
  const list = stepLists(true)[0];
  const rec: Record<string, unknown> = { ...(list.get(name) ?? {}), ...values };
  // Why it failed is said of this run of it alone, not of one before it.
  if (values.$status && values.$status !== 'running' && !values.$error) delete rec.$error;
  // Block timings: when it started and ended are fixed once set;
  // how long it took and how long since it ended are worked out when read.
  for (const k of ['$took', '$since']) delete (rec as Record<string, unknown>)[k];
  if (typeof rec.$startedAt === 'number') {
    Object.defineProperty(rec, '$took', {
      enumerable: true,
      configurable: true,
      get: () => (typeof rec.$endedAt === 'number' ? rec.$endedAt : Date.now()) - (rec.$startedAt as number),
    });
    Object.defineProperty(rec, '$since', {
      enumerable: true,
      configurable: true,
      get: () => (typeof rec.$endedAt === 'number' ? Date.now() - rec.$endedAt : null),
    });
  }
  list.set(name, rec);
  if (!opts.quiet && values.$status !== 'running') for (const fn of recordListeners) fn(name, rec);
}

const recordListeners: ((name: string, record: Record<string, unknown>) => void)[] = [];
/** Be told when a named step's record is final (run records keep it, for field suggestions). */
export function onStepRecord(fn: (name: string, record: Record<string, unknown>) => void): void {
  recordListeners.push(fn);
}

export function finishedStep(name: string): Record<string, unknown> | undefined {
  for (const m of stepLists(false)) {
    const rec = m.get(name);
    if (rec) return rec;
  }
  return undefined;
}

export function finishedSteps(): string[] {
  return [...new Set(stepLists(false).flatMap((m) => [...m.keys()]))];
}

/** Test-only: forget finished steps and overrides. */
export function resetLayers(): void {
  recordsOf = new WeakMap();
  unowned.clear();
  overrides = undefined;
}

/** The files layer: a top-level key from the catalog. */
export function filesValue(head: string): unknown {
  return fileValue(head);
}
