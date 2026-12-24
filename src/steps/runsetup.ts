// The run's own start (Playwright's global setup, added by PlayBlocks' default config): it gives
// the run its id, its name and the folder its tests share values in before anything else, runs the
// master block's health checks at the start and launch moments, and publishes what an earlier run on
// this machine left unpublished when it died (crash-safe publishing). It runs once, in the main
// process, before any worker.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { FullConfig } from '@playwright/test';
import { beginRunFolder, checkTreeNames } from '../data/index.ts';
import { newLaunchId, RESULTS_DIR } from '../records/index.ts';
import { healthLine, type HealthResult, runHealth } from './health.ts';
import { launchNameOf, runSettings } from '../settings/index.ts';
import { recoverInterrupted } from './runrecover.ts';
import { prepareRunForMachines } from './remote.ts';

const RUN_PREPARED = 'PLAYBLOCKS_RUN_PREPARED';

/** The project's folder: what PlayBlocks' reporter was given, else the config file's folder. */
export function rootOf(config: FullConfig): string {
  for (const r of config.reporter ?? []) {
    const o = (Array.isArray(r) ? r[1] : undefined) as { rootDir?: string } | undefined;
    if (o?.rootDir) return o.rootDir;
  }
  const d = config.configFile ? dirname(config.configFile) : (config.rootDir ?? process.cwd());
  // `playblocks test` writes its config into the project's .playblocks folder.
  return /[\\/]\.playblocks$/.test(d) ? dirname(d) : d;
}

export function resultsOf(root: string): string {
  return resolve(root, process.env.PLAYBLOCKS_RESULTS_DIR ?? RESULTS_DIR);
}

export default async function runSetup(config: FullConfig): Promise<void> {
  const root = rootOf(config);
  // The global map's names: a clash is a hard error at load.
  checkTreeNames(root);
  const results = resultsOf(root);
  const id = newLaunchId();
  process.env.PLAYBLOCKS_LAUNCH_ID = id;
  process.env[RUN_PREPARED] = id;
  const dir = join(results, id);
  mkdirSync(dir, { recursive: true });
  // Every test starts clean: nothing that was saved to a run is there in the next.
  beginRunFolder(results);
  // Remote machines: the initiator's facts, and the run map in whole-run mode.
  await prepareRunForMachines().catch(() => undefined);
  const all: HealthResult[] = [];
  const say = (rs: HealthResult[]) => {
    for (const r of rs)
      if (r.level !== 'pass' || process.env.PLAYBLOCKS_HEALTH_VERBOSE)
        console.log(`PlayBlocks health ${healthLine(r)}`);
  };
  const save = () => writeFileSync(join(dir, 'health.json'), JSON.stringify(all, null, 1));
  try {
    // Before anything resolves: the master block's own values only.
    const start = runSettings(root, 'start');
    all.push(...(await runHealth(start.health, 'start', { root, network: start.network })));
    // After the launch settings and outside variables apply.
    const s = runSettings(root, 'launch');
    process.env.PLAYBLOCKS_LAUNCH_NAME = launchNameOf(root, s);
    all.push(...(await runHealth(s.health, 'launch', { root, network: s.network })));
  } catch (e) {
    const rs = (e as { results?: HealthResult[] }).results ?? [];
    all.push(...rs);
    save();
    say(rs);
    throw e;
  }
  save();
  say(all);
  await recoverInterrupted(results, root, id).catch(() => undefined);
}
