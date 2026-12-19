// The guide's page of the Workbench's blocks is written from the block catalog and the table of
// structures (part of `npm run check`).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { blockCatalog, STRUCTURES } from '../workbench/index.ts';
import { GUIDE_DIR } from './agentguide.ts';
import { BLOCKS_PAGE, blocksPage } from './blocksguide.ts';

test('guide/blocks.md is what the block catalog and the table of structures say (npm run backbone writes it)', () => {
  const page = blocksPage();
  assert.equal(
    readFileSync(join(GUIDE_DIR, BLOCKS_PAGE), 'utf8'),
    page,
    `guide/${BLOCKS_PAGE}: run npm run backbone`,
  );
  // A short index of the groups, then each group, then each block in it.
  const { groups, blocks } = blockCatalog();
  const heads = [...page.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  for (const g of groups) assert.ok(heads.includes(g.name), g.name);
  assert.ok(heads.indexOf('The groups') < heads.indexOf(groups[0].name));
  for (const b of blocks) assert.match(page, new RegExp(`^### .+ \\(\`${b.type}\`\\)$`, 'm'), b.type);
  // Each structure with the call it writes and its example.
  for (const s of STRUCTURES)
    assert.ok(page.includes(`It writes \`${s.call}\`:\n\n\`\`\`ts\n${s.example}\n\`\`\``), s.name);
});
