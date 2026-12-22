// A profile's effective view and the ready Main Area block: the
// Workbench draws every entry in force, inherited ones greyed with their source and their actual
// definition; switching one off writes its file in the profile; the Main Area sits ready, undefined.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { openKind } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('the effective view of a profile, and the ready Main Area block', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'profiles/default/types.selectors.yaml': 'categories:\n  Button: css=.btn\n',
    'profiles/Pega/profile.ts': 'export default profile({});\n',
    'profiles/Pega/types.selectors.yaml': 'categories:\n  Field: css=.pega-field\n',
  });
  defineIn(dir, 'verb way', 'select', { way: 'click it' }, 'Pega');
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  // The Main Area: ready, undefined, pinned at the top of the project's element types.
  await openKind(page, 'type');
  await page.waitForSelector('.pf-pinned.main-area:not(.defined)');
  assert.match(
    (await page.getAttribute('.pf-pinned.main-area button', 'title')) ?? '',
    /default context of every step.*Undefined.*everywhere/,
  );
  await page.evaluate(() =>
    (window as unknown as { pbOpenProfileView: (n: string) => void }).pbOpenProfileView('Pega'),
  );
  await page.waitForSelector(
    '#profile-view-dialog[open] .profile-section[data-kind="verb way"] .entry-block',
  );
  // Own and inherited, with the source.
  assert.ok(
    await page.isVisible('.profile-section[data-kind="verb way"] .entry-block.own[data-key="select"]'),
  );
  await page.click('.profile-section[data-kind="type"] > summary');
  const button = '.profile-section[data-kind="type"] .entry-block.inherited[data-key="button"]';
  await page.waitForSelector(button);
  assert.equal((await page.textContent(`${button} .from-layer`))?.trim(), 'default');
  // Its actual definition, not a pointer.
  await page.click(`${button} details > summary`);
  assert.match((await page.textContent(`${button} .def-map`)) ?? '', /css=\.btn/);
  // Switch off: the same operation as everywhere (a file of Pega's says so); it is Pega's, with nothing in it.
  await page.click(`${button} button[data-act="off"]`);
  await page.waitForSelector('.entry-block.own[data-key="button"]:has-text("(not there)")');
  const off = readDefinitionFile(join(dir, 'profiles/Pega/element-types/button.ts'));
  assert.deepEqual([off?.kind, off?.name, off?.off], ['type', 'Button', true]);
  // Taken back, the one above is there again; copied, a kind with a file of its own is Pega's.
  await page.click('.entry-block.own[data-key="button"] button[data-act="inherit"]');
  await page.waitForSelector(button);
  const copy = '.profile-section[data-kind="shortcut"] .entry-block[data-key="Copy"]';
  await page.click(`${copy} button[data-act="copy"]`);
  await page.waitForSelector(`${copy}.own`);
  assert.equal(
    readDefinitionFile(join(dir, 'profiles/Pega/shortcuts/copy.ts'))?.parts.otherwise,
    'Control+C',
  );
});
