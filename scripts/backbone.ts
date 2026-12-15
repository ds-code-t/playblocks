// Runs the proof of the grammar backbone, keeps the passing hash (src/backbone/proof.json) and
// writes the reference pages: docs/reference/grammar-backbone.md, and one page per kind of the
// registry of definitions (src/steps/reference.ts) (npm run backbone).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistry } from '../src/cli/catalog.ts';
import { sharedUtilitiesPage } from './check-boundaries.ts';
import { referencePages } from '../src/steps/reference.ts';
import { DEFINITIONS } from '../src/backbone/definitions.ts';
import { engineFor, prove } from '../src/backbone/prove.ts';
import { backboneReport } from '../src/backbone/report.ts';

const proof = prove(DEFINITIONS, { force: true, write: true });
const page = join(import.meta.dirname, '..', 'docs', 'reference', 'grammar-backbone.md');
writeFileSync(page, backboneReport(engineFor(), proof));
const root = join(import.meta.dirname, '..');
const ops = (await loadRegistry()).list();
for (const [file, text] of Object.entries(referencePages(root, ops)))
  writeFileSync(join(root, 'docs', 'reference', file), text);
writeFileSync(join(root, 'docs', 'reference', 'shared-utilities.md'), sharedUtilitiesPage(join(root, 'src')));
for (const p of proof.problems) console.log(`- ${p.kind}: ${p.message}`);
for (const p of proof.examples.problems) console.log(`- example (${p.kind}): ${p.text}: ${p.message}`);
console.log(
  proof.ok
    ? `proved: ${proof.counts.templates} templates, ${proof.counts.words} words, ${proof.counts.states} states, no conflict; ${proof.examples.read} examples read, ${proof.examples.refused} refused; hash ${proof.hash.slice(0, 12)} kept`
    : `not proved: ${proof.problems.length + proof.examples.problems.length} problems; the kept proof was not changed`,
);
process.exitCode = proof.ok ? 0 : 1;
