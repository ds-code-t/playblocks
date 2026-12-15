// Runs the proof of the grammar backbone, keeps the passing hash (src/backbone/proof.json) and
// writes the reference page docs/reference/grammar-backbone.md (npm run backbone).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFINITIONS } from '../src/backbone/definitions.ts';
import { engineFor, prove } from '../src/backbone/prove.ts';
import { backboneReport } from '../src/backbone/report.ts';

const proof = prove(DEFINITIONS, { force: true, write: true });
const page = join(import.meta.dirname, '..', 'docs', 'reference', 'grammar-backbone.md');
writeFileSync(page, backboneReport(engineFor(), proof));
for (const p of proof.problems) console.log(`- ${p.kind}: ${p.message}`);
for (const p of proof.examples.problems) console.log(`- example (${p.kind}): ${p.text}: ${p.message}`);
console.log(
  proof.ok
    ? `proved: ${proof.counts.templates} templates, ${proof.counts.words} words, ${proof.counts.states} states, no conflict; ${proof.examples.read} examples read, ${proof.examples.refused} refused; hash ${proof.hash.slice(0, 12)} kept`
    : `not proved: ${proof.problems.length + proof.examples.problems.length} problems; the kept proof was not changed`,
);
process.exitCode = proof.ok ? 0 : 1;
