// Phase 19: component-call blocks and the phrase table in the Workbench editor.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { PHRASES } from '../steps/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const FLOWS = `import { component, pb } from 'playblocks';

export const signIn = component('Sign in', async (page, user) => {
  await pb('enter "{{user}}" into the "Name" Textbox');
});
`;

const SPEC = `import { test, pb } from 'playblocks';
import { signIn } from './flows.ts';

test('buy', async ({ page }) => {
  await signIn(page, 'ava');
  await pb('click the "Buy" Button');
});
`;

test('component calls open as blocks and save back; the phrase editor offers every phrase', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'flows.ts': FLOWS,
    'buy.spec.ts': SPEC,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="buy.spec.ts"]');
  await page.waitForSelector('body[data-opened="buy.spec.ts"]');
  const call = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_call');
    return b && [b.getFieldValue('NAME'), b.getFieldValue('ARGS')];
  });
  assert.deepEqual(call, ['signIn', "page, 'ava'"]);
  // Edit the call's arguments like a person, then save.
  await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_call');
    b.setFieldValue("page, 'bo'", 'ARGS');
  });
  await page.click('#save');
  await page.waitForFunction(() => document.querySelector('#status')!.textContent!.startsWith('Saved'));
  assert.equal(readFileSync(join(dir, 'buy.spec.ts'), 'utf8'), SPEC.replace("'ava'", "'bo'"));

  // The code view is a CodeMirror editor; typing in it updates the spec text.
  await page.click('#code');
  await page.waitForSelector('#code-view .cm-editor');
  await page.click('#code-view .cm-content');
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('// typed in CodeMirror');
  assert.match(await page.inputValue('#code-text'), /\/\/ typed in CodeMirror$/);
  await page.click('#code');

  // The phrase editor offers every sentence form of the grammar.
  const step = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_step');
    const r = b.getSvgRoot().getBoundingClientRect();
    return { x: r.x + 20, y: r.y + 10 };
  });
  await page.mouse.click(step.x, step.y, { button: 'right' });
  await page.getByText('Phrases…').click();
  await page.waitForSelector('#phrase-dialog[open] #phrase-add option:nth-child(2)', { state: 'attached' });
  const offered = await page
    .locator('#phrase-add option')
    .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
  for (const p of PHRASES) assert.ok(offered.includes(p.example), p.example);
  await page.selectOption('#phrase-add', 'wait 2 seconds');
  await page.click('#phrase-dialog button[value="ok"]');
  await page.waitForFunction(
    () =>
      (window as any).pbWorkspace
        .getAllBlocks(true)
        .find((x: any) => x.type === 'pb_step')
        .getFieldValue('SENTENCE') === 'click the "Buy" Button, then wait 2 seconds',
  );
});
