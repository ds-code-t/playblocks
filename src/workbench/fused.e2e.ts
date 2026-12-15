// G219 (Dan, 2026-12-14, locked): a fused definition is not a block of its own. `:>` lines show as
// a thick top of the next step block and `<:` lines as a thick bottom of the step before, each a row
// marked "defines x"; an untouched file saves byte for byte with them back as their own lines.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

const SPEC = `import { pb, test } from 'playblocks';

test('fused', async () => {
  await pb('"row" is the Row with a "red" Cell :>');
  await pb('"n" is "5" :>');
  await pb('click {{row}}');
  await pb('<: "total" is {{price}}');
  await pb('ensure the "Save" Button is visible');
});
`;

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('fused definitions are a thick top and bottom of their step, and save byte for byte', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'fused.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="fused.spec.ts"]');
  await page.waitForSelector('body[data-opened="fused.spec.ts"]');
  const steps = await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_phrase' || b.type === 'pb_run')
      .map((b: any) => ({
        rows: b.inputList
          .filter((i: any) => /^FUSED_/.test(i.name))
          .map((i: any) => i.fieldRow.map((f: any) => f.getText()).join(' ')),
        first: b.inputList[0]?.name,
        last: b.inputList.filter((i: any) => i.name !== 'THEN').at(-1)?.name,
      })),
  );
  // Two step blocks: the fused lines are parts of them, not blocks.
  assert.equal(steps.length, 2, JSON.stringify(steps));
  assert.deepEqual(
    steps[0].rows.map((r: string) => /defines (\w+)/.exec(r)?.[1]),
    ['row', 'n', 'total'],
    JSON.stringify(steps[0]),
  );
  assert.match(steps[0].first, /^FUSED_top_/); // the thick top comes first
  assert.match(steps[0].last, /^FUSED_bottom_/); // the thick bottom comes last
  assert.deepEqual(steps[1].rows, []);
  // Saving without edits writes the fused lines back in place, byte for byte.
  await page.click('#save');
  await page.waitForFunction(() => /No changes|Saved/.test(document.querySelector('#status')!.textContent!));
  assert.equal(readFileSync(join(dir, 'fused.spec.ts'), 'utf8'), SPEC);
});
