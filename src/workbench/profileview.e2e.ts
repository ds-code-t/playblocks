// A profile's effective view and the ready Main Area block: the
// Workbench draws every entry in force, inherited ones greyed with their source and their actual
// definition; Delete writes the entry on the profile's block; the Main Area sits ready, undefined.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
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

test('the effective view of a profile, and the ready Main Area block', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'profiles/default/types.selectors.yaml': 'categories:\n  Button: css=.btn\n',
    'profiles/Pega/types.selectors.yaml': 'categories:\n  Field: css=.pega-field\n',
    'profiles/Pega/profile.ts':
      "import { profile } from 'playblocks';\n\nexport default profile({ verbs: { select: 'click it' } });\n",
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  // The Main Area: ready, undefined, pinned at the top of the project's element types.
  await page.click('#itab-defs');
  await page.click('.pf-kind[data-kind="type"]');
  await page.waitForSelector('.pf-pinned.main-area:not(.defined)');
  assert.match(
    (await page.getAttribute('.pf-pinned.main-area button', 'title')) ?? '',
    /default context of every step.*Undefined.*everywhere/,
  );
  await page.evaluate(() =>
    (window as unknown as { pbOpenProfileView: (n: string) => void }).pbOpenProfileView('Pega'),
  );
  await page.waitForSelector(
    '#profile-view-dialog[open] .profile-section[data-section="verbs"] .entry-block',
  );
  // Own and inherited, with the source.
  assert.ok(
    await page.isVisible('.profile-section[data-section="verbs"] .entry-block.own[data-key="select"]'),
  );
  await page.click('.profile-section[data-section="types"] > summary');
  const button = '.profile-section[data-section="types"] .entry-block.inherited[data-key="button"]';
  await page.waitForSelector(button);
  assert.equal((await page.textContent(`${button} .from-layer`))?.trim(), 'default');
  // Its actual definition, not a pointer.
  await page.click(`${button} details > summary`);
  assert.match((await page.textContent(`${button} .def-map`)) ?? '', /css=\.btn/);
  // Switch off: the same operation as everywhere (Pega's grammar takes it out); it leaves the view.
  await page.click(`${button} button[data-act="off"]`);
  await page.waitForFunction(() => !document.querySelector('.entry-block[data-key="button"]'));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'profiles/Pega/grammar.json'), 'utf8')).remove, [
    'Button',
  ]);
});
