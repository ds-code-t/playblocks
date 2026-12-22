// The flip book in the Workbench: one tab for the pages the steps of a spec's last run met, with Pick
// on; for a run beside another; and for a test's last run from its right-click. An element clicked on
// a page is a step after the step shown, named by the program so that it finds that element alone, and
// relative to the context the step stands in; right-click offers checks. A failed Frozen Page check
// shows the saved page beside the one the run saw.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { clickMoved } from './e2ereveal.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const CONFIG = "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n";
const row = (n: number) => `<tr><td>${n}</td><td><button>Edit</button></td></tr>`;
const SPEC = `import { test, pb } from 'playblocks';

test('pays', async ({ page }) => {
  await page.setContent('<h1>Pay for your order</h1><label>Full name <input id="c"></label> <button id="pay">Pay</button> <a href="#help">Help</a> <label>Color <select><option>Red</option><option>Blue</option><option>Green</option></select></label><table aria-label="Orders"><tr><th>Id</th><th></th></tr>${row(1041)}${row(1042)}</table><button>Edit</button><div id="blank" style="width:40px;height:40px"></div>');
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('click the "Pay" Button');
  await pb('in the "Orders" Table:', async () => {
    await pb('click the "Edit" Button in the "1041" Row');
  });
});
`;

const opened = async (t: { after(fn: () => unknown): void }, dir: string, file: string): Promise<Page> => {
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click(`[data-file="${file}"]`);
  await page.waitForSelector(`body[data-opened="${file}"]`);
  return page;
};
const said = (page: Page, re: RegExp) =>
  page.waitForFunction(
    ([src, flags]) => new RegExp(src, flags).test(document.querySelector('#status')!.textContent ?? ''),
    [re.source, re.flags] as const,
  );
/** The steps of the open test, as the blocks hold them. */
const steps = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const { pbLogView } = window as unknown as {
      pbLogView: { stepBlocks(): { b: unknown }[]; sentenceOf(b: unknown): string };
    };
    return pbLogView.stepBlocks().map(({ b }) => pbLogView.sentenceOf(b));
  });

test('the pages a run met, an element of one as a step, and a run beside another', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': CONFIG,
    'p.spec.ts': SPEC,
  });
  const page = await opened(t, dir, 'p.spec.ts');

  // Before any run there is nothing to show, and it says why.
  await page.click('#mode-picture');
  await said(page, /run the test once/);
  assert.equal((await runTests(dir, {})).failed, 0);

  // The page the first step met; then the second's, with what was typed, and its element numbered.
  await page.click('#mode-picture');
  await page.waitForSelector('#flipbook.on .fb-copy iframe[data-shown]:not([data-shown=""])');
  assert.match((await page.textContent('#flip-title')) ?? '', /^Run of .* · pays · passed$/);
  const copy = page.frameLocator('#flip-book [data-side="this"] iframe');
  const goto = async (text: string) => {
    await page.locator('.fb-steps button', { hasText: text }).first().click();
    await page.locator('.fb-steps li.on', { hasText: text }).waitFor();
  };
  await goto('click the "Pay" Button');
  await copy.locator('#c[value="Ada"]').waitFor();
  assert.match(
    (await page.textContent('.fb-caption')) ?? '',
    /^The page before step 2, .* step 1 already done/,
  );
  assert.equal(await page.getAttribute('.fb-step', 'title'), 'click the "Pay" Button');
  assert.equal(await page.textContent('.fb-step b'), '2');

  // Clicking the link adds a click step after the step shown; right-click offers checks.
  await copy.locator('a').click();
  await said(page, /Added: click the "Help" Link \(after step 2\)/);
  assert.equal((await steps(page))[2], 'click the "Help" Link');
  await copy.locator('h1').click({ button: 'right' });
  await page.click('#flip-required');
  await said(page, /Added: ensure the "Pay for your order" Heading is visible/);
  await copy.locator('h1').click({ button: 'right' });
  await page.click('#flip-checkpage');
  await said(page, /Added: ensure the ".*" Frozen Page's likeness is at least 70/);
  // One of several: narrowed by its row, or by where it stands.
  await copy.locator('tr:nth-child(3) button').click();
  await said(page, /Added: click the "Edit" Button in the "1042" Row/);

  // A list's options: tick those it must have, and the check says them.
  await copy.locator('select').click({ button: 'right' });
  await page.click('#flip-required');
  await page.waitForSelector('#flip-options-dialog[open]');
  assert.equal(await page.locator('#flip-options-list li').count(), 3);
  await page.uncheck('.flip-opt[data-k="2"]');
  await page.check('#flip-options-exact');
  await page.waitForFunction(
    () =>
      document.querySelector('#flip-options-preview')!.textContent ===
      `ensure the "Color" Dropdown's options equal "Red" and "Blue"`,
  );
  await page.click('#flip-options-ok');
  await said(page, /Added: ensure the "Color" Dropdown's options equal/);

  // Inside a context the rest of the page is dimmed, a pick outside it is refused, and one inside is
  // said relative to it.
  await page.click('[data-tab="flip"]');
  await goto('click the "Edit" Button in the "1041" Row');
  await page.waitForSelector('.fb-scope');
  await copy.locator('a').click();
  await said(page, /outside the context: in the "Orders" Table/);
  const before = (await steps(page)).length;
  await copy.locator('tr:nth-child(3) button').click();
  await said(page, /Added: click the "Edit" Button in the "1042" Row \(after step 4\)/);
  assert.equal((await steps(page)).length, before + 1);

  // A step typed by hand goes after the step shown.
  await goto('enter "Ada"');
  await page.fill('#flip-sentence', 'ensure the "Full name" Textbox is "Ada"');
  await page.click('#flip-insert');
  await said(page, /Added: ensure the "Full name" Textbox is "Ada" \(after step 1\)/);
  assert.equal((await steps(page))[1], 'ensure the "Full name" Textbox is "Ada"');

  // A step's block selected moves the playhead.
  await page.evaluate(() => {
    const w = window as any;
    w.pbLogView
      .stepBlocks()
      .find(({ b }: any) => w.pbLogView.sentenceOf(b) === 'click the "Pay" Button')
      .b.select();
  });
  await page.locator('.fb-steps li.on', { hasText: 'click the "Pay" Button' }).waitFor();

  // A second run: Runs shows it with the one before beside it, their steps linked.
  assert.equal((await runTests(dir, {})).failed, 0);
  await clickMoved(page, '#runs');
  await page.waitForSelector('[data-side="other"]');
  await goto('click the "Pay" Button');
  await page.frameLocator('[data-side="other"] iframe').locator('#c[value="Ada"]').waitFor();
  assert.match((await page.textContent('.fb-verdict')) ?? '', /same as in this run/i);
  // And the pictures, from the test's right-click.
  await page.evaluate(() => (window as any).pbFlipBook.open({ title: 'pays', view: 'picture' }));
  await page.waitForFunction(
    () => (document.querySelector('#flip-book .fb-picture img') as HTMLImageElement)?.naturalWidth > 0,
  );
});

test('a failed Frozen Page check shows the saved page beside the one the run saw, and takes it', async (t) => {
  const spec = (text: string) => `import { test, pb } from 'playblocks';

test('receipt', async ({ page }) => {
  await page.setContent('${text}');
  await pb('ensure the "Receipt" Frozen Page\\'s likeness is at least 90');
});
`;
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': CONFIG,
    'r.spec.ts': spec('<h1>Receipt</h1><button>Print</button><p>Total 12</p>'),
  });
  assert.equal((await runTests(dir, {})).failed, 0);
  writeFileSync(
    join(dir, 'r.spec.ts'),
    spec('<h1>Sorry</h1><p>Nothing here</p><a href="#x">Try again</a><input aria-label="Code">'),
  );
  await assert.rejects(runTests(dir, {}), /1 failed/);
  const page = await opened(t, dir, 'r.spec.ts');
  await clickMoved(page, '#runs');
  await page.waitForSelector('#flipbook.on');
  await page.locator('.fb-steps button', { hasText: 'Frozen Page' }).first().click();
  await page.frameLocator('[data-side="saved"] iframe').locator('h1', { hasText: 'Receipt' }).waitFor();
  await page.frameLocator('[data-side="this"] iframe').locator('h1', { hasText: 'Sorry' }).waitFor();
  await page.click('#flip-accept');
  await said(page, /Saved as the new page for "Receipt": frozen\/Receipt/);
  await page.frameLocator('[data-side="saved"] iframe').locator('h1', { hasText: 'Sorry' }).waitFor();
  // The diagnosis of the failure is a click away.
  await page.click('#flip-diagnosis');
  await page.waitForFunction(() => /alike/.test(document.querySelector('#diag-text')!.textContent ?? ''));
  assert.doesNotMatch(readFileSync(join(dir, 'r.spec.ts'), 'utf8'), /flip/);
});
