// Adverbs and options from a phrase's own menu (the open gaps, 2026-12-17): the menu offers each
// word the grammar reads in that phrase, in place of one of its kind already there or put in; a
// word already there is ticked, to take it off.
import assert from 'node:assert/strict';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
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

test('o', async () => {
  await pb('ensure the "Code" Text loosely equals "AB-12"');
  await pb('save "1" as "a"');
});
`;

const lines = (page: Page) =>
  page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_line')
      .map((b: any) => b.sentence_()),
  );
const menuOf = (page: Page, kind: string) =>
  page.evaluate(async (k): Promise<string[]> => {
    const ph = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === k);
    const offers = await (window as any).pbSentence.optionsMenu(ph);
    return offers.map((o: any) => `${o.group}:${o.on ? '✓' : ''}${o.word}`);
  }, kind);

test("a phrase's menu offers the adverbs and options the grammar reads there", async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'o.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=o.spec.ts`);
  await page.waitForSelector('body[data-opened="o.spec.ts"]');
  // The check: loosely is there (ticked); alphanumerically and literally go in its place.
  const check = await menuOf(page, 'sb_check');
  assert.ok(check.includes('how:✓loosely'), JSON.stringify(check));
  assert.ok(check.includes('how:alphanumerically'), JSON.stringify(check));
  assert.ok(check.includes('how:literally'), JSON.stringify(check));
  assert.ok(!check.some((x) => x.startsWith('saving:')), JSON.stringify(check));
  // An adverb is offered only where it applies: the mouse path says nothing of how to compare.
  assert.ok(!check.some((x) => /straight|horizontally|vertically/.test(x)), JSON.stringify(check));
  await page.click('.sb-options button[data-word="alphanumerically"]');
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some((b: any) => b.type === 'pb_line' && /alphanumerically equals/.test(b.sentence_())),
  );
  assert.deepEqual((await lines(page))[0], 'ensure the "Code" Text alphanumerically equals "AB-12"');
  // The save: its options, put in before "as".
  const save = await menuOf(page, 'sb_do');
  assert.ok(save.includes('saving:kept constant'), JSON.stringify(save));
  assert.ok(!save.some((x) => /loosely|alphanumerically/.test(x)), JSON.stringify(save));
  await page.click('.sb-options button[data-word="kept constant"]');
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some((b: any) => b.type === 'pb_line' && b.sentence_() === 'save "1" kept constant as "a"'),
  );
});
