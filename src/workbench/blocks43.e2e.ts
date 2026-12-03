// Phases 42 and 43: a new if block starts on "is true", an if read from code keeps "as written",
// and the repeat block opens, flips its slot between the top and the bottom, and saves back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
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

const SPEC = `import { test, pb, repeat, table } from 'playblocks';

test('p', async ({ page }) => {
  await repeat(3, async () => {
    await pb('click the "Next" Button');
  });
  if (ok) {
    await pb('click the "Save" Button');
  }
  await pb('enter "{{name}}" into the "Name" Textbox', { table: table([["name"], ["Ada"], ["Bo"]]) });
});
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const all = `ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true))`;
const first = (type: string) => `${all}.find((x) => x.type === '${type}')`;

test('the repeat block and the if block default', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  const opened = (await run(
    page,
    `const r = ${first('pb_repeat')}, i = ${first('pb_if')};
     return { mode: r.getFieldValue('MODE'), value: r.getFieldValue('VALUE'), at: r.getFieldValue('AT'),
       slotFirst: r.inputList[0].name, when: window.pbBlocks.getData(i).trueWhen ?? '' };`,
  )) as Record<string, string>;
  assert.deepEqual(opened, { mode: 'times', value: '3', at: 'top', slotFirst: 'SLOT', when: '' });
  // A step's own table hangs off its bottom.
  const label = await run(
    page,
    `return ${all}.filter((x) => x.type === 'pb_phrase').map((x) => x.getField('TABLELABEL')?.getValue()).filter(Boolean);`,
  );
  assert.deepEqual(label, ['▦ table: name · 2 rows']);

  // A new if block starts on "is true".
  const fresh = await run(
    page,
    `const b = ws.newBlock('pb_if'); b.initSvg(); b.render(); return new Promise((r) => setTimeout(() => r({ when: window.pbBlocks.getData(b).trueWhen, label: b.getFieldValue('WHENLABEL') }), 50));`,
  );
  assert.deepEqual(fresh, { when: 'isTrue', label: 'true when: is true' });
  await run(
    page,
    `${all}.filter((x) => x.type === 'pb_if' && !x.getParent() && !x.getPreviousBlock()).forEach((x) => x.dispose());`,
  );

  // Flip the slot to the bottom: the slot row moves below the steps.
  await run(page, `const r = ${first('pb_repeat')}; r.setFieldValue('bottom', 'AT');`);
  await page.waitForTimeout(100);
  const flipped = await run(
    page,
    `const r = ${first('pb_repeat')}; return r.inputList.map((x) => x.name).join(',');`,
  );
  assert.equal(flipped, 'BODY,SLOT');
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(
    out,
    /await repeat\(\{ times: 3, check: 'bottom' \}, async \(\) => \{\n {4}await pb\('click the "Next" Button'\);\n {2}\}\);/,
  );
  assert.match(out, /if \(ok\) \{/);
  assert.match(out, /\{ table: table\(\[\["name"\], \["Ada"\], \["Bo"\]\]\) \}\);/);
});
