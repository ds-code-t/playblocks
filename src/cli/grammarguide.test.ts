// The guide's grammar chapter and the kinds' pages are written from the grammar's words (part of
// `npm run check`).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { kinds } from '../registry/index.ts';
import { GUIDE_DIR, guideChapters, guidePage } from './agentguide.ts';
import { GRAMMAR_PAGE, grammarPage, KINDS_FOLDER, kindPages } from './grammarguide.ts';

const root = join(GUIDE_DIR, '..');

test('guide/writing.md and guide/grammar/ are what the grammar says (npm run backbone writes them)', async () => {
  assert.equal(
    readFileSync(join(GUIDE_DIR, GRAMMAR_PAGE), 'utf8'),
    grammarPage(root),
    `guide/${GRAMMAR_PAGE}: run npm run backbone`,
  );
  const pages = kindPages(root);
  assert.deepEqual(readdirSync(join(GUIDE_DIR, KINDS_FOLDER)).sort(), Object.keys(pages).sort());
  for (const [file, text] of Object.entries(pages))
    assert.equal(
      readFileSync(join(GUIDE_DIR, KINDS_FOLDER, file), 'utf8'),
      text,
      `guide/${KINDS_FOLDER}/${file}: run npm run backbone`,
    );
  // A short index of the kinds, then a kind's page: every word kind with words has both.
  const index = grammarPage(root);
  for (const k of kinds().filter((x) => x.layer && pages[`${x.id}.md`])) {
    assert.match(index, new RegExp(`\\(\`${KINDS_FOLDER}/${k.id}\`, \\d+ words?\\)`), k.id);
    assert.ok(guideChapters().includes(`${KINDS_FOLDER}/${k.id}`), k.id);
    assert.equal(await guidePage(`${KINDS_FOLDER}/${k.id}`), pages[`${k.id}.md`]);
  }
  // Every word of the kind is on its page, once.
  const verbs = pages['verb.md'];
  assert.match(verbs, /^- `click`: /m);
  assert.equal(verbs.match(/^- `click`: /gm)?.length, 1);
  // A chapter name outside the guide is refused.
  await assert.rejects(guidePage('../package'), /no guide chapter/);
});
