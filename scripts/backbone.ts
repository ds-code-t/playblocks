// Runs the proof of the grammar backbone, keeps the passing hash (src/backbone/proof.json) and
// writes the reference pages: docs/reference/grammar-backbone.md, and one page per kind of the
// registry of definitions (src/steps/reference.ts), the agents' map of tools, guide/tools.md, from
// each operation's guide (src/cli/toolsguide.ts), and the guide's page of the Workbench's blocks,
// guide/blocks.md, from the block catalog and the table of structures (src/cli/blocksguide.ts), and
// the guide's grammar chapter, guide/writing.md, with a page for each kind of word in guide/grammar/,
// from the grammar's words (src/cli/grammarguide.ts) (npm run backbone).
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

const { loadRegistry } = await import('../src/cli/catalog.ts');
const { sharedUtilitiesPage } = await import('./check-boundaries.ts');
const { referencePages } = await import('../src/steps/reference.ts');
const { TOOLS_PAGE, toolsPage } = await import('../src/cli/toolsguide.ts');
const { BLOCKS_PAGE, blocksPage } = await import('../src/cli/blocksguide.ts');
const { GRAMMAR_PAGE, KINDS_FOLDER, grammarPage, kindPages } = await import('../src/cli/grammarguide.ts');
const { DEFINITIONS } = await import('../src/backbone/definitions.ts');
const { engineFor, prove } = await import('../src/backbone/prove.ts');
const { backboneReport } = await import('../src/backbone/report.ts');

const proof = prove(DEFINITIONS, { force: true, write: true });
const page = join(root, 'docs', 'reference', 'grammar-backbone.md');
writeFileSync(page, backboneReport(engineFor(), proof));
const ops = (await loadRegistry()).list();
for (const [file, text] of Object.entries(referencePages(root, ops)))
  writeFileSync(join(root, 'docs', 'reference', file), text);
writeFileSync(join(root, 'docs', 'reference', 'shared-utilities.md'), sharedUtilitiesPage(join(root, 'src')));
writeFileSync(join(root, 'guide', TOOLS_PAGE), toolsPage(ops));
writeFileSync(join(root, 'guide', BLOCKS_PAGE), blocksPage());
writeFileSync(join(root, 'guide', GRAMMAR_PAGE), grammarPage(root));
// The kinds' pages are the folder's only files: a kind that is gone takes its page with it.
const kindsDir = join(root, 'guide', KINDS_FOLDER);
rmSync(kindsDir, { recursive: true, force: true });
mkdirSync(kindsDir);
for (const [file, text] of Object.entries(kindPages(root))) writeFileSync(join(kindsDir, file), text);
if (!readdirSync(kindsDir).length) throw new Error(`guide/${KINDS_FOLDER} holds no page`);
for (const p of proof.problems) console.log(`- ${p.kind}: ${p.message}`);
for (const p of proof.examples.problems) console.log(`- example (${p.kind}): ${p.text}: ${p.message}`);
console.log(
  proof.ok
    ? `proved: ${proof.counts.templates} templates, ${proof.counts.words} words, ${proof.counts.states} states, no conflict; ${proof.examples.read} examples read, ${proof.examples.refused} refused; hash ${proof.hash.slice(0, 12)} kept`
    : `not proved: ${proof.problems.length + proof.examples.problems.length} problems; the kept proof was not changed`,
);
process.exitCode = proof.ok ? 0 : 1;
