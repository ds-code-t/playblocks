// "Define … in …": a typed word the grammar does not know (its own report of where the line stops)
// offers to become a word of the grammar, in the profile the step is under or one around it; after
// that the grammar reads the line.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { pb, test } from 'playblocks';

test('d', async () => {
  await pb('click the "Save" Button');
});
`;

test('an unknown word in a typed step is defined in place, in the project', async (t: TestContext) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'd.spec.ts': SPEC,
    'profiles/Pega/grammar.json': `${JSON.stringify({ words: [{ key: 'gleamed', kind: 'state', about: 'Polished.' }] })}\n`,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=d.spec.ts`);
  await page.waitForSelector('body[data-opened="d.spec.ts"]');
  await page.keyboard.press('/');
  await page.waitForSelector('#picker[open]');
  // A word another profile defines: where it lives, greyed.
  await page.fill('#picker-q', 'ensure the "Case" Row is gleamed');
  await page.waitForSelector('#picker-define .elsewhere:has-text("profile Pega")');
  // A word the grammar knows in another place of the line is no unknown word: nothing is offered.
  await page.fill('#picker-q', 'ensure the "Case" Row visible is');
  await page.waitForSelector(
    '#picker-list li:has-text("Row visible is"):has-text("Not a built-in sentence")',
  );
  assert.equal(await page.locator('#picker-define button').count(), 0);
  await page.fill('#picker-q', 'ensure the "Case" Row is frobbed');
  await page.click('#picker-define button.define:has-text("frobbed")');
  await page.waitForSelector('#defs-inspector form select[name="kind"]');
  assert.deepEqual(await page.locator('#defs-inspector form select[name="at"] option').allTextContents(), [
    'the project',
  ]);
  // The kinds offered are the program's: the kinds of the open vocabulary that one can be added of.
  assert.deepEqual(
    await page
      .locator('#defs-inspector form select[name="kind"] option')
      .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value)),
    ['verb', 'state', 'valuetype', 'type'],
  );
  await page.selectOption('#defs-inspector form select[name="kind"]', 'state');
  await page.fill('#defs-inspector form input[name="about"]', 'Run through the frobber.');
  await page.fill('#defs-inspector form input[name="example"]', 'ensure the "Case" Row is frobbed');
  await page.click('#defs-inspector form button[type="submit"]');
  await page.waitForSelector('#picker[open]');
  assert.equal(await page.inputValue('#picker-q'), 'ensure the "Case" Row is frobbed');
  // The typed line is read again: the word is known now, so nothing is left to define.
  await page.waitForSelector('#picker-list li:has-text("Row is frobbed")');
  assert.equal(await page.locator('#picker-define button').count(), 0);
  const words = JSON.parse(readFileSync(join(dir, 'grammar.json'), 'utf8')).words;
  assert.ok(
    words.some((w: { key: string; kind: string }) => w.key === 'frobbed' && w.kind === 'state'),
    JSON.stringify(words),
  );
});
