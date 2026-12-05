// The strict full-coverage regression (Dan, voice, 17:35, locked): run only on request
// (`npm run regression:coverage`), never in `npm run check` or CI. It fails listing every feature
// that has no test in the demo project or none through the Workbench.
import { coverageMap, strictGaps } from '../src/cli/coverage.ts';

const gaps = strictGaps(await coverageMap(process.cwd()));
for (const g of gaps) console.log(`${g.kind} ${g.name}: no ${g.missing.join(' and no ')} test`);
console.log(`${gaps.length} features short of full coverage`);
process.exitCode = gaps.length ? 1 : 0;
