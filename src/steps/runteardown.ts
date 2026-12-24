// The run's own end (Playwright's global teardown, added by PlayBlocks' default config): the
// master block's end checks (a post-mortem that can read the run's signal counts), an end to what
// its tests shared, the run summary above the test results, and the run's ledger file. The reporter
// folds them into the launch record when it writes it last.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FullConfig } from '@playwright/test';
import { healthLine, type HealthResult, runHealth, runSummary, signalCounts } from './health.ts';
import { endRunFolder } from '../data/index.ts';
import { closeRunLedger } from './ledger.ts';
import { resultsOf, rootOf } from './runsetup.ts';
import { runSettings } from '../settings/index.ts';
import { later } from '../registry/index.ts';

/** The run's counts so far, from the records the reporter wrote. */
function countsIn(dir: string): { failed: number; passed: number; timedOut: number } {
  const c = { failed: 0, passed: 0, timedOut: 0 };
  if (!existsSync(dir)) return c;
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const f = join(dir, d.name, 'record.json');
    if (!existsSync(f)) continue;
    try {
      const st = JSON.parse(readFileSync(f, 'utf8')).status as string;
      if (st === 'passed') c.passed++;
      else if (st === 'failed') c.failed++;
      else if (st === 'timedOut') c.timedOut++;
    } catch {}
  }
  return c;
}

export default async function runTeardown(config: FullConfig): Promise<void> {
  const id = process.env.PLAYBLOCKS_LAUNCH_ID;
  if (!id) return;
  const root = rootOf(config);
  const dir = join(resultsOf(root), id);
  const file = join(dir, 'health.json');
  const before: HealthResult[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  const s = runSettings(root, 'launch');
  let end: HealthResult[] = [];
  try {
    end = await runHealth(s.health, 'end', { root, network: s.network, launchDir: dir });
  } catch (e) {
    end = (e as { results?: HealthResult[] }).results ?? [];
  }
  // Its last test is over and its last check told, so nobody reads again what its tests saved to it.
  endRunFolder();
  for (const r of end)
    if (r.level !== 'pass' || process.env.PLAYBLOCKS_HEALTH_VERBOSE)
      console.log(`PlayBlocks health ${healthLine(r)}`);
  const all = [...before, ...end];
  writeFileSync(file, JSON.stringify(all, null, 1));
  const summary = runSummary(countsIn(dir), all, signalCounts(dir));
  writeFileSync(join(dir, 'summary.txt'), `${summary}\n`);
  if (all.some((r) => r.level !== 'pass')) console.log(`PlayBlocks run summary: ${summary}`);
  await closeRunLedger(root, dir).catch(() => undefined);
  await structureAfterRun(dir).catch(() => undefined);
}

/**
 * The passive structure analysis after a run: across the pages this run
 * kept (the frames before element actions, failures' composites), the repeating structures and
 * which attributes are stable, with the profile builder's own code. Information only, in
 * structure.json beside the launch; it changes no profile (that cluster is paused).
 */
async function structureAfterRun(dir: string): Promise<void> {
  const files: string[] = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const comp = join(dir, d.name, 'diagnosis', 'snapshot.json');
    if (existsSync(comp)) files.push(comp);
  }
  // The pages the run kept before element actions: the launch's frames.
  const frames = join(dir, 'frames');
  if (existsSync(frames)) for (const f of readdirSync(frames)) files.push(join(frames, f));
  if (files.length < 2) return;
  const { learnStructure, loadSnapshot } = await later(() => import('../snapshot/index.ts'));
  const t0 = Date.now();
  const shots = [];
  for (const f of files.slice(0, 30)) {
    if (Date.now() - t0 > 3000) break;
    try {
      shots.push({ snap: loadSnapshot(f), env: process.env.PLAYBLOCKS_ENV ?? 'run' });
    } catch {}
  }
  if (shots.length < 2) return;
  writeFileSync(
    join(dir, 'structure.json'),
    JSON.stringify({ pages: shots.length, ...learnStructure(shots) }, null, 1),
  );
}
