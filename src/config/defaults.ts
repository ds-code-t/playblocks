// Default Playwright configuration shipped inside the Library.
import { REPORTER_PATH } from '../records/index.ts';
import { detectBrowsers } from './browsers.ts';
import type { Plain } from './merge.ts';

export function defaultConfig(): Plain {
  const browser = detectBrowsers()[0];
  const use: Plain = {
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  };
  if (browser && browser.channel !== 'chromium') use.channel = browser.channel;
  return {
    testDir: '.',
    // A sandbox's tree lives inside .playblocks/: there, only the tree's own .playblocks is skipped.
    testIgnore: process.env.PLAYBLOCKS_SANDBOX
      ? ['**/node_modules/**', `${process.cwd().replaceAll('\\', '/')}/.playblocks/**`]
      : ['**/node_modules/**', '**/.playblocks/**'],
    timeout: 30_000,
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: 0,
    outputDir: 'test-results',
    reporter: [['list'], [REPORTER_PATH]],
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
  return Object.keys(use).length ? { use } : {};
}
