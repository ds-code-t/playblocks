// The settings panel. The project's settings from the toolbar (written to the master
// block, the root profile profiles/default/profile.ts); a block's own settings from its menu, with inherited values shown
// faintly and where they come from; the log block's type.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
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

const SPEC = `import { test, pb, log } from 'playblocks';

test('p', async ({ page }) => {
  await log('Quiet part', async () => {
    await pb('click the "Next" Button');
  }, { type: 'container', profile: { stepPause: 20 } });
});
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const all = `ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true))`;
const first = (type: string) => `${all}.find((x) => x.type === '${type}')`;

test('the settings panel: project and block settings, inherited values and their sources', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC,
    // A service of the project's own, defined in the root profile.
    'profiles/default/profile.ts':
      "export default profile({ services: { myReporter: { name: 'My reporter', fields: { endpoint: { type: 'text', help: 'Where results go' }, token: { type: 'text', secret: true } } } } });\n",
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  assert.equal(await run(page, `return ${first('pb_log')}.getFieldValue('TYPE');`), 'container');

  // The project's settings, from the toolbar.
  await clickMoved(page, '#settings');
  await page.waitForSelector('#settings-dialog[open]');
  assert.match(
    (await page.getAttribute('[data-setting="phrasePause"]', 'placeholder')) ?? '',
    /^50 \(default\)$/,
  );
  await page.fill('[data-setting="phrasePause"]', '120');
  await page.click('#settings-ok');
  await page.waitForFunction(() =>
    /^Saved profiles\/default\/profile\.ts/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  assert.match(readFileSync(join(dir, 'profiles', 'default', 'profile.ts'), 'utf8'), /phrasePause: 120,/);

  // The step in the container inherits from the project and from the container.
  await run(page, `window.pbEditSettings(${all}.find((x) => x.type === 'pb_line'));`);
  await page.waitForSelector('#settings-dialog[open]');
  assert.match(
    (await page.getAttribute('[data-setting="phrasePause"]', 'placeholder')) ?? '',
    /^120 \(master\)$/,
  );
  assert.match(
    (await page.getAttribute('[data-setting="stepPause"]', 'placeholder')) ?? '',
    /^20 \(container "Quiet part"\)$/,
  );
  // PlayBlocks' default whenever rows: the screenshot is listed, inherited on, and switched off for this step.
  assert.match(
    (await page.textContent('[data-row="screenshot"]')) ?? '',
    /screenshot[\s\S]*after each page interaction[\s\S]*inherit: on/,
  );
  // "Pin here": an inherited value is copied onto this step and is set here.
  await page.click('[data-pin="phrasePause"]');
  assert.equal(await page.inputValue('[data-setting="phrasePause"]'), '120');
  await page.selectOption('[data-row-switch="screenshot"]', 'off');
  await page.click('#settings-ok');
  await page.waitForFunction(() => !document.querySelector('#settings-dialog')!.hasAttribute('open'));
  await page.click('#save');
  await page.waitForFunction(() =>
    /^Saved p\.spec\.ts/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  const out = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(
    out,
    /await pb\('click the "Next" Button', \{ profile: \{ phrasePause: 120, whenever: \{ screenshot: 'off' \} \} \}\);/,
  );
  // The block now carries the whenever badge.
  await page.waitForSelector('g.pb-switched[data-whenever="screenshot"]', { state: 'attached' });
  assert.match(out, /\}, \{ type: 'container', profile: \{ stepPause: 20 \} \}\);/);

  // The audit toggle on the container: on, then its submenu leaves out SEO and the end snapshot.
  await run(page, `window.pbEditSettings(${first('pb_log')});`);
  await page.waitForSelector('#settings-dialog[open]');
  // Settings are grouped: a group says when it holds a change made here.
  assert.match(
    (await page.textContent('details[data-group="Joiners and pauses"] > summary')) ?? '',
    /1 changed here/,
  );
  assert.doesNotMatch(
    (await page.textContent('details[data-group="Reveal"] > summary')) ?? '',
    /changed here/,
  );
  // Auto-opening turned on shows a warning on the settings block.
  await page.$eval('details[data-group="Reveal"]', (d) => ((d as HTMLDetailsElement).open = true));
  assert.equal(await page.locator('[data-warn="reveal.expand"]').count(), 0);
  await page.selectOption('[data-setting="reveal.expand"]', 'on');
  await page.waitForSelector('[data-warn="reveal.expand"]');
  assert.match((await page.textContent('[data-warn="reveal.expand"]')) ?? '', /unreliable on many apps/);
  await page.selectOption('[data-setting="reveal.expand"]', '');
  // Every reveal switch the defaults leave off warns the same way; scrolling, on by default, never does.
  await page.selectOption('[data-setting="reveal.resize"]', 'on');
  await page.waitForSelector('[data-warn="reveal.resize"]');
  await page.selectOption('[data-setting="reveal.resize"]', '');
  await page.selectOption('[data-setting="reveal.scroll"]', 'on');
  assert.equal(await page.inputValue('[data-setting="reveal.scroll"]'), 'on');
  assert.equal(await page.locator('[data-warn]').count(), 0);
  await page.selectOption('[data-setting="reveal.scroll"]', '');
  // A project's own service is a group of its own; its secret field is environment-only.
  assert.ok(await page.locator('details[data-group="My reporter"]').count());
  assert.match(
    (await page.textContent('details[data-group="My reporter"]')) ?? '',
    /token \(secret: from PLAYBLOCKS_MY_REPORTER_TOKEN\)[\s\S]*never written in a file/,
  );
  // Each setting shows its plain label, its name in code and its description.
  const logRow =
    (await page.textContent(
      'details[data-group="Logs and pictures"] tr:has([data-setting="timeline.logDepth"]) th',
    )) ?? '';
  assert.match(logRow, /How much the log keeps/);
  assert.match(logRow, /timeline\.logDepth/);
  assert.match(logRow, /normal, deep/);
  await page.$eval(
    'details[data-group="Level and diagnosis"]',
    (d) => ((d as HTMLDetailsElement).open = true),
  );
  await page.selectOption('[data-setting="audit"]', 'on');
  await page.waitForSelector('[data-audit-menu]');
  await page.click('[data-audit-cat="seo"]');
  await page.click('[data-audit-snapshot]');
  await page.$eval('details[data-group="Logs and pictures"]', (d) => ((d as HTMLDetailsElement).open = true));
  // The timeline's word sets its density; a part of it joins the word.
  await page.selectOption('[data-setting="timeline"]', 'onFailure');
  await page.selectOption('[data-setting="timeline.diagnosis"]', 'full');
  await page.click('#settings-ok');
  await page.waitForFunction(() => !document.querySelector('#settings-dialog')!.hasAttribute('open'));
  await page.click('#save');
  await page.waitForFunction(() =>
    /^Saved p\.spec\.ts/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  const out2 = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(
    out2,
    /profile: \{ stepPause: 20, audit: \{ categories: \['performance', 'accessibility', 'best-practices'\], snapshot: false \}, timeline: \{ density: 'onFailure', diagnosis: 'full' \} \}/,
  );
});

test('a setting given by a reference: any row that takes one, shown as it is written; the level alone is a word', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC.replace('stepPause: 20', "stepPause: '{{pace}}', canvasText: '{{shop.canvas}}'"),
    'profiles/default/profile.ts': "export default profile({ dialogWait: '{{shop.slow}}' });\n",
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  const open = async () => {
    await run(page, `window.pbEditSettings(${first('pb_log')});`);
    await page.waitForSelector('#settings-dialog[open]');
    await page.$$eval('#settings-body details', (all) =>
      all.forEach((d) => {
        (d as HTMLDetailsElement).open = true;
      }),
    );
  };
  const shut = async () => {
    await page.click('#settings-ok');
    await page.waitForFunction(() => !document.querySelector('#settings-dialog')!.hasAttribute('open'));
  };
  await open();
  // A number's row and a switch's show the reference they hold.
  assert.equal(await page.inputValue('[data-setting="stepPause"]'), '{{pace}}');
  assert.equal(await page.inputValue('[data-setting="canvasText"]'), '{{shop.canvas}}');
  assert.equal(
    await page.getAttribute('[data-setting="dialogWait"]', 'placeholder'),
    '{{shop.slow}} (master)',
  );
  // Any row that takes one is given by a reference, and by its value again.
  await page.click('[data-reference-switch="waitTime"]');
  await page.fill('[data-setting="waitTime"]', '{{shop.wait}}');
  await page.click('[data-reference-switch="canvasText"]');
  await page.selectOption('[data-setting="canvasText"]', 'on');
  await page.selectOption('[data-setting="level.steps"]', 'page');
  // What decides how lines read takes none.
  assert.equal(await page.locator('[data-reference-switch="timeline"]').count(), 1);
  assert.equal(await page.locator('[data-reference-switch^="pin"]').count(), 0);
  await shut();
  await page.click('#save');
  await page.waitForFunction(() =>
    /^Saved p\.spec\.ts/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  assert.match(
    readFileSync(join(dir, 'p.spec.ts'), 'utf8'),
    /profile: \{ stepPause: '\{\{pace\}\}', waitTime: '\{\{shop\.wait\}\}', canvasText: true, level: 'page' \}/,
  );
  await open();
  assert.equal(await page.inputValue('[data-setting="level.steps"]'), 'page');
  assert.equal(await page.inputValue('[data-setting="waitTime"]'), '{{shop.wait}}');
  await shut();
  // The project's: a run-wide setting takes none, since the run reads it outside every test.
  await clickMoved(page, '#settings');
  await page.waitForSelector('#settings-dialog[open]');
  assert.equal(await page.inputValue('[data-setting="dialogWait"]'), '{{shop.slow}}');
  assert.equal(await page.locator('[data-reference-switch="localDashboard"]').count(), 0);
  assert.equal(await page.locator('[data-setting="localDashboard"]').count(), 1);
});

test("run-wide settings are the project's only: a block's settings do not offer them", async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  await run(page, `window.pbEditSettings(${first('pb_log')});`);
  await page.waitForSelector('#settings-dialog[open]');
  assert.equal(await page.locator('[data-setting="publish"]').count(), 0);
  assert.equal(await page.locator('[data-setting="localDashboard"]').count(), 0);
  await page.keyboard.press('Escape');
  await clickMoved(page, '#settings');
  await page.waitForSelector('#settings-dialog[open]');
  assert.equal(await page.locator('[data-setting="publish"]').count(), 1);
});

test('the Run menu holds the timeline switch: by default one test dense and several light; your own choice holds every run', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await clickMoved(page, '#menu-run');
  await page.waitForSelector('#run-timeline');
  assert.equal(await page.inputValue('#run-timeline'), '');
  const own = async () =>
    (
      (await page.evaluate(() =>
        (window as unknown as { pbApi: { call: (op: string) => Promise<unknown[]> } }).pbApi.call(
          'launch.show',
        ),
      )) as { own: { settings?: { timeline?: string } } }[]
    )[0]!;
  const said = (re: RegExp) =>
    page.waitForFunction(
      (src) => new RegExp(src).test(document.querySelector('#status')!.textContent ?? ''),
      re.source,
    );
  await page.selectOption('#run-timeline', 'light');
  await said(/keep a light timeline\./);
  assert.equal((await own()).own.settings?.timeline, 'light');
  await page.selectOption('#run-timeline', 'dense');
  await said(/keep a dense timeline\./);
  assert.equal((await own()).own.settings?.timeline, 'dense');
  await page.selectOption('#run-timeline', '');
  await said(/light one for several/);
  assert.equal((await own()).own.settings?.timeline, undefined);
});
