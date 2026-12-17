import { defineConfig } from 'playblocks';

// The demo site is served by serve.mjs on this port (PLAYBLOCKS_DEMO_PORT changes it).
process.env.PLAYBLOCKS_DEMO_PORT ??= '4791';
const port = Number(process.env.PLAYBLOCKS_DEMO_PORT);
// A {{secret:...}} value resolves from the environment: PLAYBLOCKS_SECRET_<NAME>.
process.env.PLAYBLOCKS_SECRET_ALICE_PASSWORD ??= 'alice-demo-password';

export default defineConfig({
  testDir: 'tests',
  // Tests in a file run in order, in one worker (1-saving reads in one test what the test before saved).
  fullyParallel: false,
  // Run-wide values (runData), set once before the workers start.
  globalSetup: './setup.ts',
  // Several workers share the one test server below, which Playwright starts once for the run.
  // Tests in a file run in order in one worker; files run in parallel.
  workers: 4,
  webServer: {
    command: 'node serve.mjs',
    cwd: import.meta.dirname,
    url: `http://127.0.0.1:${port}/`,
    // A site already running (npm run site) is used as it is.
    reuseExistingServer: true,
    env: { PLAYBLOCKS_DEMO_PORT: String(port) },
  },
});
