// The override layer: values that win over everything saved, for the whole run.
import { PbError } from '../registry/index.ts';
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

/** Values that win over every other for the whole run (command line, environment, config). */
export function setOverride(key: string, value: unknown): void {
  overrideMap().set(key, value);
  // Workers inherit the environment, so overrides set before they start reach them too.
  process.env[OVERRIDE_ENV] = toJson(Object.fromEntries(overrideMap()));
}

export function overrideValue(head: string): { found: boolean; value?: unknown } {
  const m = overrideMap();
  return m.has(head) ? { found: true, value: m.get(head) } : { found: false };
}

/** The names that have an override. */
export const overrideNames = (): string[] => [...overrideMap().keys()];

/** Test-only: forget overrides. */
export function resetLayers(): void {
  overrides = undefined;
}
