// The flipbook block (Dan, 2026-12-06 18:48, batch 3, G94): a test's last run frame by frame in the
// Workbench, each frame labelled with its step; a Raw switch; a step inserted after the step a frame
// belongs to lands in the editor as an ordinary step.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { test, pb } from 'playblocks';

test('order', async ({ page }) => {
  await page.setContent('<label>Name <input id="n"></label><button onclick="this.textContent=\\'Done\\'">Go</button>');
  await pb('enter "Ada" into the "Name" Textbox');
  await pb('click the "Go" Button');
  await pb('ensure the "Done" Button is visible');
});
`;

test('the flipbook plays the last run frame by frame and inserts a step after a frame', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'order.spec.ts': SPEC,
  });
  const s = await runTests(dir, {});
  assert.equal(s.failed, 0);
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="order.spec.ts"]');
  await page.waitForSelector('body[data-opened="order.spec.ts"]');
  await page.evaluate(() => {
    const w = window as any;
    const tb = w.pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'pb_test');
    return w.pbOpenFlipbook(tb);
  });
  await page.waitForSelector('#flip-dialog[open]');
  await page.waitForFunction(() =>
    (document.querySelector('#flip-pic') as HTMLImageElement).src.startsWith('data:image/png'),
  );
  assert.match((await page.textContent('#flip-where')) ?? '', /^frame 1 of \d+ · .* · step \d+: /);
  // Next frame, then insert a step after the step that frame belongs to.
  await page.click('#flip-next');
  await page.waitForFunction(() =>
    /^frame 2 of/.test(document.querySelector('#flip-where')!.textContent ?? ''),
  );
  const where = (await page.textContent('#flip-where')) ?? '';
  await page.click('#flip-raw');
  assert.equal(await page.locator('#flip-stage .flip-layer').count(), 0);
  await page.fill('#flip-sentence', 'ensure the "Name" Textbox has value "Ada"');
  await page.click('#flip-insert');
  await page.waitForFunction(() =>
    /^Added after step/.test(document.querySelector('#status')?.textContent ?? ''),
  );
  const order = await page.evaluate(() => {
    const w = window as any;
    const tb = w.pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'pb_test');
    const out: string[] = [];
    for (let x = tb.getInputTargetBlock('BODY'); x; x = x.getNextBlock())
      out.push(x.getFieldValue?.('SENTENCE') || (w.pbBlocks.getData(x).sentence ?? x.type));
    return out;
  });
  // Right after the step the frame belongs to.
  const stepTitle = /step \d+: (.*)$/.exec(where)![1];
  assert.equal(
    order.indexOf('ensure the "Name" Textbox has value "Ada"'),
    order.indexOf(stepTitle) + 1,
    JSON.stringify({ order, where }),
  );
});
