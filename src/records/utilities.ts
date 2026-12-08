// The utilities block and its clean-up rules (batch 7, D5 10, G122; Dan, voice, 2026-12-07 02:23
// to 02:26, locked). Clean-up is housekeeping, not part of running a test, so its rules live on a
// block outside the master and launch chain, saved like every other block (AGENTS.md principle 18,
// batch 11, G155) in pb_settings/utilities.ts:
//
//   export default utilities({
//     cleanUp: {
//       days: 30,       // local run records older than this go (oldest first)
//       size: '5GB',    // and, past this size together, the oldest go first
//       on: ['run', 'workbench', 'dashboard', 'ledger'], // the triggers that run it (default: all four)
//     },
//   });
//
// Its header is read without running the file, so a CI job reads it without loading the project.
// The old pb_settings/utilities.yaml is still read; `records clean` and the Workbench migrate it.
//
// Pinned runs (`records pin`), the newest launch and the running one are always kept. With no
// background service, it runs on triggers: when a test run starts, when the Workbench opens, when
// the dashboard opens, when the ledger is used, and by `playblocks records clean` for a scheduled
// CI job. The dashboard's own published history stays with its admin page (retention.json).
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { readBlockFile, writeBlockFile } from '../data/index.ts';
import { join, resolve } from 'node:path';
import { RESULTS_DIR } from './model.ts';
import { lazyModule, PbError } from '../registry/index.ts';
import { KEEP_RUNS_DAYS, KEEP_RUNS_SIZE, parseSize, pruneOnce, pruneRecords } from './prune.ts';
import type * as YAMLTypes from 'yaml';

const YAML = lazyModule<typeof YAMLTypes>('yaml');

export const UTILITIES_FILE = 'pb_settings/utilities.ts';
/** The utilities block's old file (batch 7): still read, migrated by `records clean` and the Workbench. */
export const OLD_UTILITIES_FILE = 'pb_settings/utilities.yaml';

function readOld(root: string): unknown {
  try {
    return YAML.parse(readFileSync(join(root, OLD_UTILITIES_FILE), 'utf8'));
  } catch (e) {
    throw new PbError('E_CONFIG', `cannot read ${OLD_UTILITIES_FILE}: ${(e as Error).message}`);
  }
}

/** Move an old utilities.yaml into the block file (G155); returns what it moved, if anything. */
export function migrateUtilities(root: string): string | undefined {
  const old = join(root, OLD_UTILITIES_FILE);
  if (!existsSync(old) || existsSync(join(root, UTILITIES_FILE))) return undefined;
  const v = (readOld(root) ?? {}) as Record<string, unknown>;
  writeBlockFile(
    join(root, UTILITIES_FILE),
    'utilities',
    v,
    '// The utilities block (batch 7, D5 10; a block since batch 11, G155): upkeep outside the run chain.\n',
    UTILITIES_FILE,
  );
  rmSync(old);
  return `${OLD_UTILITIES_FILE} -> ${UTILITIES_FILE}`;
}
export const CLEAN_TRIGGERS = ['run', 'workbench', 'dashboard', 'ledger'] as const;
export type CleanTrigger = (typeof CLEAN_TRIGGERS)[number];

export interface CleanUpRules {
  days: number;
  size: number | string;
  on: CleanTrigger[];
}

export interface UtilitiesBlock {
  cleanUp: CleanUpRules;
  /** Where the rules came from: the utilities block, the master block's old settings, or defaults. */
  from: 'utilities' | 'master (deprecated)' | 'defaults';
}

/**
 * The utilities block as written (its clean-up rules over the defaults). `fallback` is what the
 * master block still sets under the old names keepRunsDays and keepRunsSize (deprecated, read with
 * a note) when the project has no utilities block.
 */
export function readUtilities(
  root: string,
  fallback?: { days?: number; size?: number | string },
): UtilitiesBlock {
  const f = join(root, UTILITIES_FILE);
  const base: CleanUpRules = { days: KEEP_RUNS_DAYS, size: KEEP_RUNS_SIZE, on: [...CLEAN_TRIGGERS] };
  const has = existsSync(f) || existsSync(join(root, OLD_UTILITIES_FILE));
  if (!has) {
    if (fallback && (fallback.days !== undefined || fallback.size !== undefined))
      return {
        cleanUp: {
          ...base,
          ...(fallback.days !== undefined ? { days: fallback.days } : {}),
          ...(fallback.size !== undefined ? { size: fallback.size } : {}),
        },
        from: 'master (deprecated)',
      };
    return { cleanUp: base, from: 'defaults' };
  }
  const v: unknown = existsSync(f) ? readBlockFile(f, 'utilities', UTILITIES_FILE)?.header : readOld(root);
  const c = ((v ?? {}) as { cleanUp?: Record<string, unknown> }).cleanUp ?? {};
  const bad = (what: string) =>
    new PbError('E_CONFIG', `${UTILITIES_FILE}: cleanUp.${what}`, {
      possibleCause:
        'the rules may be written in another form (cleanUp: { days: <number>, size: <"5GB">, on: [run, workbench, dashboard, ledger] })',
    });
  if (c.days !== undefined && (typeof c.days !== 'number' || c.days < 0))
    throw bad('days is a number of days');
  if (c.size !== undefined) {
    if (typeof c.size !== 'number' && typeof c.size !== 'string') throw bad('size is a size such as 5GB');
    try {
      parseSize(c.size);
    } catch {
      throw bad(`size "${c.size}" is not a size such as 5GB`);
    }
  }
  if (
    c.on !== undefined &&
    (!Array.isArray(c.on) || !c.on.every((t) => (CLEAN_TRIGGERS as readonly string[]).includes(t as string)))
  )
    throw bad(`on lists triggers: ${CLEAN_TRIGGERS.join(', ')}`);
  return {
    cleanUp: {
      days: (c.days as number | undefined) ?? base.days,
      size: (c.size as number | string | undefined) ?? base.size,
      on: (c.on as CleanTrigger[] | undefined) ?? base.on,
    },
    from: 'utilities',
  };
}

/** The local results folder of a project (PLAYBLOCKS_RESULTS_DIR, else playblocks-results). */
export function localResults(root: string): string {
  const env = process.env.PLAYBLOCKS_RESULTS_DIR;
  return env ? resolve(root, env) : join(root, RESULTS_DIR);
}

const ranFor = new Set<string>();

/**
 * Clean up the local run records by the utilities block, when this trigger is one of its triggers.
 * A run start cleans once per launch (the running launch kept); the other triggers once per
 * process. Returns the launches removed, or undefined when this trigger is not on.
 */
export function cleanUp(
  root: string,
  resultsDir: string,
  trigger: CleanTrigger | 'command',
  o: { launch?: string; fallback?: { days?: number; size?: number | string } } = {},
): { removed: string[]; rules: UtilitiesBlock } | undefined {
  const rules = readUtilities(root, o.fallback);
  if (trigger !== 'command' && !rules.cleanUp.on.includes(trigger)) return undefined;
  const opts = { days: rules.cleanUp.days, size: rules.cleanUp.size };
  if (trigger === 'run' && o.launch) return { removed: pruneOnce(resultsDir, o.launch, opts), rules };
  const key = `${trigger}|${resultsDir}`;
  if (trigger !== 'command' && ranFor.has(key)) return { removed: [], rules };
  ranFor.add(key);
  return { removed: pruneRecords(resultsDir, opts), rules };
}
