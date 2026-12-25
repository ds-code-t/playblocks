import { defineConfig } from 'playblocks';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
});
