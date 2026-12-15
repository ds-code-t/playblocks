// Build a test project's Windows Forms apps (winapp/<Name>.cs) for a run outside PlayBlocks' own
// e2e tests, which build them themselves: node scripts/test-apps.ts examples/consumer
import { resolve } from 'node:path';
import { buildTestApps } from './testkit.ts';

for (const exe of buildTestApps(resolve(process.argv[2] ?? '.'))) console.log(exe);
