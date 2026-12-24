// Adverbs and options from a phrase's own menu: the menu offers each word the grammar reads in that
// phrase, in place of one of its kind already there or put in; a word already there is ticked, to take
// it off.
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

/** What a pick makes of a line; `undefined`: it is not offered. */
const PICKS: [line: string, picked: string, made?: string][] = [
  ['save "1" kept secret as "a"', 'to the run', 'save "1" to the run kept secret as "a"'],
  ['save "1" to the run as "a"', 'kept secret', 'save "1" kept secret to the run as "a"'],
  [
    'save "1" keeping non-blank only as "a"',
    'to the run',
    'save "1" to the run keeping non-blank only as "a"',
  ],
  ['save "1" kept secret as "a"', 'kept whole', 'save "1" kept whole kept secret as "a"'],
  ['save "1" kept secret as "a"', 'to the ledger'],
  ['save "1" to the ledger as "a"', 'kept secret'],
  ['save "1" to the ledger as "a"', 'to the run', 'save "1" to the run as "a"'],
  ['save "1" to the run kept secret as "a"', 'to the test', 'save "1" to the test kept secret as "a"'],
  ['save "1" to the run kept secret as "a"', 'to the ledger'],
  ['straight hover over the "A" Button', 'vertically', 'vertically hover over the "A" Button'],
  ['straight hover over the "A" Button', 'immediately'],
];

test('an option that is picked stands beside the others, and in place of one that says the same sort of thing', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'o.spec.ts': `import { pb, test } from 'playblocks';\n\ntest('o', async () => {\n${PICKS.map(([line]) => `  await pb('${line}');\n`).join('')}});\n`,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=o.spec.ts`);
  await page.waitForSelector('body[data-opened="o.spec.ts"]');
  const made: typeof PICKS = [];
  for (const [line, picked] of PICKS) {
    const offered = await page.evaluate(
      async ([said, word]): Promise<string | undefined> => {
        const w = window as any;
        const line = w.pbWorkspace.getAllBlocks(true).find((b: any) => b.sentence_?.() === said);
        const offers = await w.pbSentence.optionOffers(line.getInputTargetBlock('P0'));
        return offers.find((o: any) => o.word === word)?.line;
      },
      [line, picked],
    );
    made.push(offered === undefined ? [line, picked] : [line, picked, offered]);
  }
  assert.deepEqual(made, PICKS);
});
