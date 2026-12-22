// Keeping runs: the clean-up rules are the run-wide setting cleanUp on the root profile
// (profiles/default/profile.ts), read without running the file, so a CI job reads it without
// loading the project:
//
//   export default profile({
//     cleanUp: {
//       days: 30,       // local run records older than this go (oldest first)
//       size: '5GB',    // and, past this size together, the oldest go first
//       on: ['run', 'workbench', 'dashboard', 'ledger'], // the moments that clean (default: all four)
//     },
//   });
//
// Pinned runs (`records pin`), the newest launch and the running one are always kept. With no
// background service, it runs on triggers: when a test run starts, when the Workbench opens, when
// the dashboard opens, when the ledger is used, and by `playblocks records clean` for a scheduled
// CI job. The dashboard's own published history stays with its admin page (retention.json).
import { existsSync } from 'node:fs';
import { readBlockFile } from '../data/index.ts';
import { sizeBytes, whyNot } from '../lexicon/index.ts';
import { join, resolve } from 'node:path';
import { RESULTS_DIR } from './model.ts';
import { PbError } from '../registry/index.ts';
import { KEEP_RUNS_DAYS, KEEP_RUNS_SIZE, pruneOnce, pruneRecords } from './prune.ts';

/** The root profile, which holds the run-wide cleanUp setting. */
export const ROOT_PROFILE_FILE = 'profiles/default/profile.ts';
const CLEAN_TRIGGERS = ['run', 'workbench', 'dashboard', 'ledger'] as const;
type CleanTrigger = (typeof CLEAN_TRIGGERS)[number];

interface CleanUpRules {
  days: number;
  size: number | string;
  on: CleanTrigger[];
}

interface CleanUpSetting {
  cleanUp: CleanUpRules;
  /** Where the rules came from: the root profile, or defaults. */
  from: 'root profile' | 'defaults';
}

/** The root profile's cleanUp setting over the defaults. */
export function readCleanUp(root: string): CleanUpSetting {
  const f = join(root, ROOT_PROFILE_FILE);
  const base: CleanUpRules = { days: KEEP_RUNS_DAYS, size: KEEP_RUNS_SIZE, on: [...CLEAN_TRIGGERS] };
  if (!existsSync(f)) return { cleanUp: base, from: 'defaults' };
  const v: unknown = readBlockFile(f, 'profile', ROOT_PROFILE_FILE)?.header;
  const set = (v ?? {}) as { cleanUp?: Record<string, unknown> };
  if (!set.cleanUp) return { cleanUp: base, from: 'defaults' };
  const c = set.cleanUp;
  const bad = (what: string) =>
    new PbError('E_CONFIG', `${ROOT_PROFILE_FILE}: cleanUp.${what}`, {
      possibleCause:
        'the rules may be written in another form (cleanUp: { days: <number>, size: <"5GB">, on: [run, workbench, dashboard, ledger] })',
    });
  if (c.days !== undefined && (typeof c.days !== 'number' || c.days < 0))
    throw bad('days is a number of days');
  if (c.size !== undefined) {
    if (typeof c.size !== 'number' && typeof c.size !== 'string') throw bad('size is a size such as 5GB');
    const why = whyNot(c.size, 'size');
    if (why) throw bad(`size: ${why.message}`);
    if (sizeBytes(c.size) < 0) throw bad('size is 0 or more');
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
    from: 'root profile',
  };
}

/** The local results folder of a project (PLAYBLOCKS_RESULTS_DIR, else playblocks-results). */
export function localResults(root: string): string {
  const env = process.env.PLAYBLOCKS_RESULTS_DIR;
  return env ? resolve(root, env) : join(root, RESULTS_DIR);
}

const ranFor = new Set<string>();

/**
 * Clean up the local run records by the cleanUp setting, when this trigger is one of its triggers.
 * A run start cleans once per launch (the running launch kept); the other triggers once per
 * process. Returns the launches removed, or undefined when this trigger is not on.
 */
export function cleanUp(
  root: string,
  resultsDir: string,
  trigger: CleanTrigger | 'command',
  o: { launch?: string } = {},
): { removed: string[]; rules: CleanUpSetting } | undefined {
  const rules = readCleanUp(root);
  if (trigger !== 'command' && !rules.cleanUp.on.includes(trigger)) return undefined;
  const opts = { days: rules.cleanUp.days, size: rules.cleanUp.size };
  if (trigger === 'run' && o.launch) return { removed: pruneOnce(resultsDir, o.launch, opts), rules };
  const key = `${trigger}|${resultsDir}`;
  if (trigger !== 'command' && ranFor.has(key)) return { removed: [], rules };
  ranFor.add(key);
  return { removed: pruneRecords(resultsDir, opts), rules };
}
