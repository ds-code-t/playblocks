import { defineConfig } from 'playblocks';

// Default trace is retain-on-failure (PlayBlocks' own default). The big-page spec sets its
// test timeout to 180000 ms as well. Part 4.3 replaces this file with playwright.trace-off.config.ts.
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  fullyParallel: false,
  timeout: 180_000,
});
