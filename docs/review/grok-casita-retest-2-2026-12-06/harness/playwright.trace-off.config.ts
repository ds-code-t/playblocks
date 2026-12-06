import { defineConfig } from 'playblocks';

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  fullyParallel: false,
  timeout: 180_000,
  use: { trace: 'off' },
});
