// Layers outside the scope chain (data-model decision 2): the override layer on top, and the
// finished-steps and files layers below the run. Lookup order, highest first: override, step
// (and its parents), test, run, finished steps, files; a template default comes last.
import { PbError } from '../registry/index.ts';
import { catalogEntry, fileValue } from './catalog.ts';

export const OVERRIDE_ENV = 'PLAYBLOCKS_OVERRIDE';

let overrides: Map<string, unknown> | undefined;

function overrideMap(): Map<string, unknown> {
  if (!overrides) {
    overrides = new Map();
    const raw = process.env[OVERRIDE_ENV];
    if (raw) {
      try {
        for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, unknown>)) overrides.set(k, v);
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
  process.env[OVERRIDE_ENV] = JSON.stringify(Object.fromEntries(overrideMap()));
}

export function overrideValue(head: string): { found: boolean; value?: unknown } {
  const m = overrideMap();
  return m.has(head) ? { found: true, value: m.get(head) } : { found: false };
}

export function overrideValues(): Record<string, unknown> {
  return Object.fromEntries(overrideMap());
}

// ---------- finished steps ----------

const finished = new Map<string, Record<string, unknown>>();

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
  const rec = { ...(finished.get(name) ?? {}), ...values };
  // Block timings (Dan, 2026-12-05 02:15, locked): when it started and ended are fixed once set;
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
  finished.set(name, rec);
  if (!opts.quiet && values.$status !== 'running')
    for (const fn of recordListeners) fn(name, finished.get(name)!);
}

const recordListeners: ((name: string, record: Record<string, unknown>) => void)[] = [];
/** Be told when a named step's record is final (run records keep it, for field suggestions). */
export function onStepRecord(fn: (name: string, record: Record<string, unknown>) => void): void {
  recordListeners.push(fn);
}

export function finishedStep(name: string): Record<string, unknown> | undefined {
  return finished.get(name);
}

export function finishedSteps(): string[] {
  return [...finished.keys()];
}

/** Test-only: forget finished steps and overrides. */
export function resetLayers(): void {
  finished.clear();
  overrides = undefined;
}

/** The files layer: a top-level key from the catalog. */
export function filesValue(head: string): unknown {
  return fileValue(head);
}
