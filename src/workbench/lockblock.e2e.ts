// The lock block (the open gaps, 2026-12-17): lock() around steps opens as a C block with its key,
// slots, gap and weight; an untouched file saves unchanged, and an edit writes the new options.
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

const SPEC = `import { test, pb, lock } from 'playblocks';

test('t', async () => {
  await lock({ key: 'qa-portal', slots: 2 }, async () => {
    await pb('click the "Save" Button');
  });
});
`;

test('a lock around steps is a block with its key and slots', async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'k.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=k.spec.ts`);
  await page.waitForSelector('body[data-opened="k.spec.ts"]');
  const got = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_lock');
    return [b.getFieldValue('KEY'), b.getFieldValue('SLOTS'), b.getInputTargetBlock('BODY')?.sentence_?.()];
  });
  assert.deepEqual(got, ['qa-portal', '2', 'click the "Save" Button']);
  await page.click('#save');
  await page.waitForFunction(() => /No changes|Saved/.test(document.querySelector('#status')!.textContent!));
  assert.equal(readFileSync(join(dir, 'k.spec.ts'), 'utf8'), SPEC);
  await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_lock');
    b.setFieldValue('1', 'SLOTS');
    b.setFieldValue('300', 'GAP');
  });
  await page.click('#save');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('#status')!.textContent!));
  assert.match(
    readFileSync(join(dir, 'k.spec.ts'), 'utf8'),
    /await lock\(\{ key: 'qa-portal', slots: 1, gap: 300 \}, async \(\) => \{\n {4}await pb\('click the "Save" Button'\);\n {2}\}\);/,
  );
});
