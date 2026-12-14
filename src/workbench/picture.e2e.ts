// Picture mode and the Run view (Dan, 2026-12-03, locked; mockups approved). A run saves the page
// each page step acts on; picture mode shows them with numbered markers, adds a step for an element
// clicked on the page, and plays them as a flip-book. The Run view shows one run, view only.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { clickMoved } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { test, pb } from 'playblocks';

test('pays', async ({ page }) => {
  await page.setContent('<h1>Pay for your order</h1><label>Card number <input id="c"></label> <label>Expiry <input id="e"></label> <button>Pay</button> <a href="#help">Help</a> <label>Color <select><option>Red</option><option>Blue</option><option>Green</option></select></label>');
  await pb('enter "4242" into the "Card number" Textbox');
  await pb('enter "12/30" into the "Expiry" Textbox');
  await pb('click the "Pay" Button');
});
`;

test('picture mode shows the saved page of each step; the Run view shows a run', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'p.spec.ts': SPEC,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  // Before any run there is nothing to show, and it says why.
  await page.click('#mode-picture');
  await page.waitForFunction(() =>
    /run the test once/.test(document.querySelector('#status')!.textContent ?? ''),
  );

  await page.click('#mode-steps');
  await page.click('#run');
  await page.waitForFunction(
    () => /1 passed/.test(document.querySelector('#status')!.textContent ?? ''),
    null,
    {
      timeout: 60_000,
    },
  );

  await page.click('#mode-picture');
  await page.waitForSelector('#picture:not([hidden])');
  await page.waitForFunction(() =>
    /before step 1/.test(document.querySelector('#pic-caption')!.textContent ?? ''),
  );
  assert.equal(await page.locator('#pic-all li').count(), 3);
  // All three steps are on the same page; the first one is outlined, and each has its number.
  assert.equal(await page.locator('#pic-steps li').count(), 3);
  const frame = page.frameLocator('#pic-frame');
  await frame.locator('[data-pb-outline]').waitFor();
  assert.deepEqual(await frame.locator('[data-pb-mark]').allTextContents(), ['1', '2', '3']);
  // The saved page keeps what was typed before step 3.
  await page.click('#pic-all li:nth-child(3) button');
  await page.waitForFunction(() =>
    /before step 3 · steps 1–2 already done here/.test(
      document.querySelector('#pic-caption')!.textContent ?? '',
    ),
  );
  await page.waitForSelector('#pic-frame[data-shown="3"]');
  assert.equal(await frame.locator('#c').getAttribute('value'), '4242');

  // Clicking the link on the page adds a click step after the shown step; right-click marks as required.
  const count = () =>
    page.evaluate(
      () =>
        (
          window as unknown as { pbWorkspace: { getAllBlocks: (o: boolean) => { type: string }[] } }
        ).pbWorkspace
          .getAllBlocks(true)
          .filter((b) => ['pb_phrase', 'pb_step'].includes(b.type)).length,
    );
  const before = await count();
  await frame.locator('a').click();
  await page.waitForFunction(() =>
    /Added: click the "Help" Link \(after step 3\)/.test(
      document.querySelector('#status')!.textContent ?? '',
    ),
  );
  await frame.locator('h1').click({ button: 'right' });
  await page.click('#pic-required');
  await page.waitForFunction(() =>
    /Added: ensure the "Pay for your order" Heading is visible/.test(
      document.querySelector('#status')!.textContent ?? '',
    ),
  );
  await frame.locator('h1').click({ button: 'right' });
  await page.click('#pic-checkpage');
  await page.waitForFunction(() =>
    /Added: ensure the ".*" Frozen Page likeness is at least 70/.test(
      document.querySelector('#status')!.textContent ?? '',
    ),
  );
  // Mark a dropdown as required: a small editor of its options; the check lists the ones ticked.
  await frame.locator('select').click({ button: 'right' });
  await page.click('#pic-required');
  await page.waitForSelector('#pic-options-dialog[open]');
  assert.equal(await page.locator('#pic-options-list li').count(), 3);
  await page.uncheck('.pic-opt[data-k="2"]');
  await page.check('#pic-options-exact');
  assert.equal(
    await page.textContent('#pic-options-preview'),
    'ensure the "Color" Dropdown options equal "Red" and "Blue"',
  );
  await page.click('#pic-options-ok');
  await page.waitForFunction(() =>
    /Added: ensure the "Color" Dropdown options equal/.test(
      document.querySelector('#status')!.textContent ?? '',
    ),
  );
  assert.equal(await count(), before + 4);

  // The flip-book plays the steps, then stops.
  await page.click('#pic-flip');
  await page.waitForFunction(
    () => /before step 1/.test(document.querySelector('#pic-caption')!.textContent ?? ''),
    null,
    {
      timeout: 5000,
    },
  );
  await page.click('#pic-flip');
  assert.equal(await page.textContent('#pic-flip'), '▶ Flip-book');

  // The Run view: view only, each step passed, the page the run saw beside the saved one.
  await clickMoved(page, '#runs');
  await page.waitForSelector('#runview:not([hidden])');
  assert.match((await page.textContent('#run-banner-text')) ?? '', /Run of .* · pays · passed · view only/);
  assert.ok((await page.locator('#run-steps li.ok').count()) >= 3);
  const step = page.locator('#run-steps li', { hasText: 'click the "Pay" Button' }).first();
  await step.locator('button').click();
  await page.frameLocator('#run-live').locator('button', { hasText: 'Pay' }).waitFor();
  await page.frameLocator('#run-saved').locator('button', { hasText: 'Pay' }).waitFor();
  await page.waitForFunction(() =>
    /Same as the saved page/.test(document.querySelector('#run-verdict')!.textContent ?? ''),
  );
  await page.click('#run-back');
  assert.equal(await page.isHidden('#runview'), true);
});
