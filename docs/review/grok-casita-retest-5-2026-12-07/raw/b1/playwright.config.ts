import { defineConfig } from 'playblocks';

// Fresh project: do not set Playwright trace, screenshot, or video.
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  use: {  },
});
