// Default Playwright configuration shipped inside the Library.
import { dirname, join } from 'node:path';
import { REPORTER_PATH } from '../records/index.ts';
import { detectBrowsers } from './browsers.ts';
import type { Plain } from './merge.ts';
import { toPosix } from '../paths/index.ts';

const EXT = import.meta.filename.slice(-3);
/**
 * PlayBlocks' own run start and end (Playwright's global setup and teardown): the run's id and
 * name, the master block's health checks, the ledger and crash-safe publishing. A path, not an
 * import: they live with the steps, which this module never loads.
 */
export const RUN_SETUP = join(dirname(import.meta.filename), '..', 'steps', `runsetup${EXT}`);
export const RUN_TEARDOWN = join(dirname(import.meta.filename), '..', 'steps', `runteardown${EXT}`);
/** The ReportPortal block's reporter: always listed, idle while the setting reportPortal is off. */
export const RP_REPORTER = join(dirname(import.meta.filename), '..', 'steps', `reportportal${EXT}`);

export function defaultConfig(): Plain {
  const browser = detectBrowsers()[0];
  // Playwright's own features (trace, screenshot, video) are the project's to set (Dan, 2026-12-06,
  // batch 4): PlayBlocks sets none of them; what is here is the plumbing PlayBlocks needs to run at
  // all (the browser it found, its reporter, its run start and end, where tests and results live).
  const use: Plain = {
    browserName: 'chromium',
    headless: true,
  };
  if (browser && browser.channel !== 'chromium') use.channel = browser.channel;
  return {
    testDir: '.',
    // A sandbox's tree lives inside .playblocks/: there, only the tree's own .playblocks is skipped.
    testIgnore: process.env.PLAYBLOCKS_SANDBOX
      ? ['**/node_modules/**', `${toPosix(process.cwd())}/.playblocks/**`]
      : ['**/node_modules/**', '**/.playblocks/**'],
    timeout: 30_000,
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: 0,
    outputDir: 'test-results',
    reporter: [['list'], [REPORTER_PATH], [RP_REPORTER]],
    globalSetup: RUN_SETUP,
    globalTeardown: RUN_TEARDOWN,
    use,
  };
}

/** Values taken from the environment. */
export function envConfig(env: Record<string, string | undefined> = process.env): Plain {
  const use: Plain = {};
  if (env.PLAYBLOCKS_CHANNEL) use.channel = env.PLAYBLOCKS_CHANNEL;
  if (env.PLAYBLOCKS_HEADED === '1') use.headless = false;
  // A Workbench person's own base URL (their preferences, never committed).
  if (env.PLAYBLOCKS_BASE_URL) use.baseURL = env.PLAYBLOCKS_BASE_URL;
  // Workbench runs only (Phase 58): each worker's Chrome gets a debugging port of its own, so the
  // audit toggle can attach Lighthouse to the test's own browser. The base port is picked once in
  // the main process and passed to the workers; each worker adds its index.
  if (env.PLAYBLOCKS_RUN_KIND === 'workbench') {
    if (!env.PLAYBLOCKS_CDP_BASE)
      env.PLAYBLOCKS_CDP_BASE = String(20_000 + Math.floor(Math.random() * 20_000));
    const port = cdpPort(env);
    if (port)
      use.launchOptions = {
        args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'],
      };
  }
  return Object.keys(use).length ? { use } : {};
}

/** The debugging port of this worker's browser in a Workbench run (undefined outside a worker). */
export function cdpPort(env: Record<string, string | undefined> = process.env): number | undefined {
  const base = Number(env.PLAYBLOCKS_CDP_BASE);
  const i = env.TEST_WORKER_INDEX;
  return base > 0 && i !== undefined ? base + Number(i) : undefined;
}
