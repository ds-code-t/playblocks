// Phase 44: the settings panel. The project's settings from the toolbar (written to the master
// block, pb_settings/master.ts, since 2026-12-04); a block's own settings from its menu, with inherited values shown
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
  }, { type: 'container', settings: { stepPause: 20 } });
});
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const all = `ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true))`;
const first = (type: string) => `${all}.find((x) => x.type === '${type}')`;

test('the settings panel: project and block settings, inherited values and their sources', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC,
    // A settings block of the project's own (batch 4, G99).
    'pb_settings/blocks/myReporter.yaml':
      'name: My reporter\nfields:\n  endpoint: { type: text, help: Where results go }\n  token: { type: text, secret: true }\n',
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
    /^Saved pb_settings\/master\.ts/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  assert.match(readFileSync(join(dir, 'pb_settings', 'master.ts'), 'utf8'), /phrasePause: 120,/);

  // The step in the container inherits from the project and from the container.
  await run(page, `window.pbEditSettings(${all}.find((x) => x.type === 'pb_phrase'));`);
  await page.waitForSelector('#settings-dialog[open]');
  assert.match(
    (await page.getAttribute('[data-setting="phrasePause"]', 'placeholder')) ?? '',
    /^120 \(master\)$/,
  );
  assert.match(
    (await page.getAttribute('[data-setting="stepPause"]', 'placeholder')) ?? '',
    /^20 \(container "Quiet part"\)$/,
  );
  // Hooks (Phase 56): the default screenshot is listed, inherited, and switched off for this step.
  assert.match(
    (await page.textContent('[data-hook-moment="afterPhrase"] [data-hook="screenshot"]')) ?? '',
    /screenshot[\s\S]*everywhere · passive[\s\S]*from default/,
  );
  // "Pin here" (2026-12-04, locked): an inherited value is copied onto this step and is set here.
  await page.click('[data-pin="phrasePause"]');
  assert.equal(await page.inputValue('[data-setting="phrasePause"]'), '120');
  await page.click('[data-hook-moment="afterPhrase"] [data-hook-off="screenshot"]');
  await page.click('#settings-ok');
  await page.waitForFunction(() => !document.querySelector('#settings-dialog')!.hasAttribute('open'));
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(
    out,
    /await pb\('click the "Next" Button', \{ settings: \{ phrasePause: 120, hooks: \{ afterPhrase: \{ screenshot: 'off' \} \} \} \}\);/,
  );
  // The block now carries the hook badge.
  await page.waitForSelector('g.pb-hooked[data-hooks="afterPhrase"]', { state: 'attached' });
  assert.match(out, /\}, \{ type: 'container', settings: \{ stepPause: 20 \} \}\);/);

  // The audit toggle (Phase 58) on the container: on, then its submenu leaves out SEO and the end snapshot.
  await run(page, `window.pbEditSettings(${first('pb_log')});`);
  await page.waitForSelector('#settings-dialog[open]');
  // Settings are grouped (Dan, 2026-12-06 00:22): a group says when it holds a change made here.
  assert.match(
    (await page.textContent('details[data-group="Joiners and pauses"] > summary')) ?? '',
    /1 changed here/,
  );
  assert.doesNotMatch(
    (await page.textContent('details[data-group="Reveal"] > summary')) ?? '',
    /changed here/,
  );
  // Auto-opening turned on shows a warning on the settings block (batch 8, CS 54/55).
  await page.$eval('details[data-group="Reveal"]', (d) => ((d as HTMLDetailsElement).open = true));
  assert.equal(await page.locator('[data-warn="reveal.expand"]').count(), 0);
  await page.selectOption('[data-setting="reveal.expand"]', 'on');
  await page.waitForSelector('[data-warn="reveal.expand"]');
  assert.match((await page.textContent('[data-warn="reveal.expand"]')) ?? '', /unreliable on many apps/);
  await page.selectOption('[data-setting="reveal.expand"]', '');
  // A project's own settings block is a group of its own; its secret field is environment-only.
  assert.ok(await page.locator('details[data-group="My reporter"]').count());
  assert.match(
    (await page.textContent('details[data-group="My reporter"]')) ?? '',
    /token \(secret: from PLAYBLOCKS_MY_REPORTER_TOKEN\)[\s\S]*never written in a file/,
  );
  // Each setting shows its plain label, its name in code and its description (batch 3, G87).
  const logRow =
    (await page.textContent(
      'details[data-group="Logs and pictures"] tr:has([data-setting="logDepth"]) th',
    )) ?? '';
  assert.match(logRow, /How much the log keeps/);
  assert.match(logRow, /logDepth/);
  assert.match(logRow, /normal \(default\), deep/);
  await page.$eval(
    'details[data-group="Intrusiveness and diagnosis"]',
    (d) => ((d as HTMLDetailsElement).open = true),
  );
  await page.selectOption('[data-setting="audit"]', 'on');
  await page.waitForSelector('[data-audit-menu]');
  await page.click('[data-audit-cat="seo"]');
  await page.click('[data-audit-snapshot]');
  await page.selectOption('[data-setting="diagnosis"]', 'full');
  await page.click('#settings-ok');
  await page.waitForFunction(() => !document.querySelector('#settings-dialog')!.hasAttribute('open'));
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out2 = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(
    out2,
    /settings: \{ stepPause: 20, audit: \{ categories: \['performance', 'accessibility', 'best-practices'\], snapshot: false \}, diagnosis: 'full' \}/,
  );
});

test('the publish block: a block publishes when it finishes, shown in its footer (Dan, 2026-12-05)', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  // No end action: no footer.
  assert.equal(await run(page, `return !!${first('pb_log')}.getInput('PB_END');`), false);
  await run(page, `window.pbEditSettings(${first('pb_log')});`);
  await page.waitForSelector('#settings-dialog[open]');
  await page.$eval('details[data-group="Results"]', (d) => ((d as HTMLDetailsElement).open = true));
  await page.fill('[data-setting="publish"]', 'folder:shared-dashboard');
  await page.click('#settings-ok');
  await page.waitForFunction(() => !document.querySelector('#settings-dialog')!.hasAttribute('open'));
  await page.waitForSelector('g[data-end="when this finishes: publish to folder:shared-dashboard"]', {
    state: 'attached',
  });
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(out, /settings: \{ stepPause: 20, publish: 'folder:shared-dashboard' \}/);
  // Switched off again: the footer goes.
  await run(page, `window.pbEditSettings(${first('pb_log')});`);
  await page.waitForSelector('#settings-dialog[open]');
  await page.$eval('details[data-group="Results"]', (d) => ((d as HTMLDetailsElement).open = true));
  await page.fill('[data-setting="publish"]', 'off');
  await page.click('#settings-ok');
  await page.waitForFunction(
    (x) =>
      !(window as any).pbWorkspace
        .getAllBlocks(false)
        .find((b: any) => b.type === x)
        .getInput('PB_END'),
    'pb_log',
  );
});
