// The Project view, an editor for everything: the profiles, the files and folders, and the value types
// on one zoomable map, with a side panel that shows and edits what is picked.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { resetValueTypes } from '../lexicon/index.ts';
import { startWorkbench } from './index.ts';
import { clickMoved } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(process.env.CHR ? { executablePath: process.env.CHR } : {}),
  });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { test, pb } from 'playblocks';

test('a', async () => {
  await pb('click the "Save" Button');
});
`;

test('the Project view: lanes, a file, a value type tried and made up, a project type saved', async (t) => {
  t.after(resetValueTypes);
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'tests/a.spec.ts': SPEC,
    'data/users.yaml': 'ada:\n  name: Ada\n',
    'flows/checkout.ts': 'export {};\n',
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await clickMoved(page, '#project');
  await page.waitForSelector('#project-view .pv-lane');
  // Three lanes.
  assert.deepEqual(await page.locator('#project-view .pv-lane > h3').allTextContents(), [
    'Profiles',
    'Element types',
    'Files and folders',
    'Value types',
  ]);
  // Element types, built in under their fold; one opens its definition.
  assert.ok((await page.locator('#project-view [data-element="Button"]').count()) === 1);
  // The built-in profile tree, the branch in force marked.
  assert.ok((await page.locator('#project-view .pv-static.in-force').count()) >= 1);
  // A data file: what it holds, read as data.
  await page.click('#project-view [data-path="data/users.yaml"]');
  await page.waitForSelector('#project-view .pv-panel .pv-data');
  assert.match((await page.locator('#project-view .pv-panel').textContent()) ?? '', /ada\s*name\s*"Ada"/);
  // Edit it: a file that would not read is refused; a good one is written and read again.
  await page.fill('#project-view .pv-edit', 'ada: [unclosed');
  await page.click('#project-view .pv-panel button:has-text("Save")');
  await page.waitForSelector('#project-view .pv-err');
  await page.fill('#project-view .pv-edit', 'ada:\n  name: Ada Lovelace\n');
  await page.click('#project-view .pv-panel button:has-text("Save")');
  await page.waitForFunction(() =>
    /Ada Lovelace/.test(document.querySelector('#project-view .pv-data')?.textContent ?? ''),
  );
  assert.equal(readFileSync(join(dir, 'data/users.yaml'), 'utf8'), 'ada:\n  name: Ada Lovelace\n');
  // A value type: try it on text, make some up.
  await page.click('#project-view [data-type="address"]');
  await page.fill(
    '#project-view .pv-sample',
    'Ship to 200 W Washington St, Phoenix, AZ 85003 or 1 Main St, Albany, AZ 12207.',
  );
  await page.waitForFunction(() =>
    /Written like one, and none: 1 Main St/.test(
      document.querySelector('#project-view .pv-panel')?.textContent ?? '',
    ),
  );
  assert.match(
    (await page.locator('#project-view .pv-found').first().textContent()) ?? '',
    /200 W Washington St, Phoenix, AZ 85003.*state\s*AZ/s,
  );
  await page.getByRole('button', { name: 'Make some up' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#project-view .pv-found').length >= 2);
  // Search narrows the map.
  await page.fill('#project-view .pv-top input[type=search]', 'zip');
  await page.waitForFunction(() => !document.querySelector('#project-view [data-type="email"]'));
  assert.equal(await page.locator('#project-view [data-type="zip-code"]').count(), 1);
  await page.fill('#project-view .pv-top input[type=search]', '');
  // Zoom out: the cards keep their titles only.
  await page.locator('#project-view').getByRole('button', { name: 'Zoom out' }).click();
  await page.locator('#project-view').getByRole('button', { name: 'Zoom out' }).click();
  assert.equal(await page.locator('#project-view .pv-canvas.far').count(), 1);
  // A project's own value type, a definition of its own file, listed as the project's.
  await page.click('#project-view .pv-top .pv-new-top');
  await page.fill('#project-view .pv-form [name=name]', 'order-id');
  await page.fill('#project-view .pv-form [name=writings]', 'ORD-\\d{4}');
  await page.fill('#project-view .pv-form [name=reads]', 'ORD-1234 → ORD-1234');
  await page.click('#project-view .pv-form button[type=submit]');
  await page.waitForSelector('#project-view [data-type="order-id"] .pv-badge.own');
  const { kind, name, parts } = readDefinitionFile(join(dir, 'profiles/default/value-types/order-id.ts'))!;
  assert.deepEqual(
    [kind, name, parts],
    ['valuetype', 'order-id', { writings: ['ORD-\\d{4}'], reads: { 'ORD-1234': 'ORD-1234' } }],
  );
  // A test opens in the blocks (back to the whole map first).
  await page.click('#project-view .pv-zoom button[title=Fit]');
  await page.click('#project-view [data-path="tests/a.spec.ts"]');
  await page.getByRole('button', { name: 'Open in the blocks' }).click();
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  assert.deepEqual(errors, []);
});
