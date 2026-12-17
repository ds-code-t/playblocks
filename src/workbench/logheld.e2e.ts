// The log block's "when done:" and "when it fails:" holding steps (the open gaps, 2026-12-17): read
// from code as a C under the block, saved back unchanged; added from the block's Add menu.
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

const SPEC = `import { test, pb, log } from 'playblocks';

test('t', async () => {
  await log('Delete', async () => {
    await pb('click the "Delete" Button');
  }, { failed: async () => {
    await pb('log "not deleted: {{$error.message}}"');
  }, ifItFails: 'ignore' });
});
`;

test('a log block holds steps for when it fails; Add gives it steps for when it is done', async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'l.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=l.spec.ts`);
  await page.waitForSelector('body[data-opened="l.spec.ts"]');
  const held = await page.evaluate(() => {
    const lg = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'pb_log');
    const kid = lg.getInputTargetBlock('FAILED_STEPS');
    return {
      label: lg.getInput('FAILED_STEPS')?.fieldRow[0]?.getText(),
      step: kid?.sentence_?.(),
      done: !!lg.getInput('DONE_STEPS'),
    };
  });
  assert.deepEqual(held, {
    label: 'when it fails:',
    step: 'log "not deleted: {{$error.message}}"',
    done: false,
  });
  // Saved unchanged.
  await page.click('#save');
  await page.waitForFunction(() => /No changes|Saved/.test(document.querySelector('#status')!.textContent!));
  assert.equal(readFileSync(join(dir, 'l.spec.ts'), 'utf8'), SPEC);
  // Add ▸ when done: steps: an empty C before "when it fails:", written as a function.
  await page.evaluate(() => {
    const lg = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'pb_log');
    lg.addHeld_('DONE', true);
  });
  const order = await page.evaluate(() => {
    const lg = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'pb_log');
    return lg.inputList.map((i: any) => i.name).filter((n: string) => /STEPS|BODY/.test(n));
  });
  assert.deepEqual(order, ['BODY', 'DONE_STEPS', 'FAILED_STEPS']);
  await page.click('#save');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('#status')!.textContent!));
  assert.match(
    readFileSync(join(dir, 'l.spec.ts'), 'utf8'),
    /\}, \{ done: async \(\) => \{\n {2}\}, failed: async \(\) => \{\n {4}await pb\('log "not deleted: \{\{\$error\.message\}\}"'\);\n {2}\}, ifItFails: 'ignore' \}\);/,
  );
});
