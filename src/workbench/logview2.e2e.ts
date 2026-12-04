// Phase 29: the log view's run selector, compare, resolution trace and replay; the run step's
// panel; split view (two files side by side, Save writes both).
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

const FLOWS = `import { flow, pb } from 'playblocks';
export const fill = flow('Fill name', async () => {
  await pb('enter "x" into the "Name" Textbox');
});
`;

const SPEC = `import { test, pb } from 'playblocks';
import { fill } from './flows.ts';

test('order', async ({ page }) => {
  await page.setContent('<label>Name <input id="n"></label>');
  await pb('save "{{person.name}}" as "who"');
  await pb('enter "{{$uppercase(who)}}" into the "Name" Textbox, then ensure the "Name" Textbox has value "{{$uppercase(who)}}"');
  await pb('run "Fill name"');
  void fill;
});
`;

const OTHER = `import { test, pb } from 'playblocks';

test('other', async ({ page }) => {
  await pb('click the "Other" Button');
});
`;

test('run selector, compare, trace, replay, the run panel and split view', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'order.spec.ts': SPEC,
    'data/person.yaml': 'name: ada\n',
    'other.spec.ts': OTHER,
    'flows.ts': FLOWS,
  });
  assert.equal((await runTests(dir, { files: ['order.spec.ts'] })).failed, 0);
  await new Promise((r) => setTimeout(r, 1100));
  // A second run with another value, to compare.
  writeFileSync(join(dir, 'data', 'person.yaml'), 'name: bo\n');
  assert.equal((await runTests(dir, { files: ['order.spec.ts'] })).failed, 0);

  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  t.after(() => page.close());
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="order.spec.ts"]');
  await page.waitForSelector('body[data-opened="order.spec.ts"]');
  await page.click('#log'); // templates
  await page.click('#log'); // resolved values
  // The run selector lists both runs; the latest shows BO.
  await page.waitForFunction(() => document.querySelectorAll('#log-run option').length === 3);
  const pillLabel = () =>
    page.evaluate(() =>
      (window as any).pbWorkspace
        .getAllBlocks(true)
        .find((b: any) => b.type === 'pb_pill' && b.text_ === '{{$uppercase(who)}}')
        ?.getFieldValue('LABEL'),
    );
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some(
        (b: any) =>
          b.type === 'pb_pill' && b.text_ === '{{$uppercase(who)}}' && /"BO"/.test(b.getFieldValue('LABEL')),
      ),
  );
  // Pick the older run for the whole view, and compare with the newer one: the change is marked.
  const runs = await page
    .locator('#log-run option')
    .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  await page.selectOption('#log-run', runs[2]);
  await page.waitForFunction(async () => true);
  await page.selectOption('#log-compare', runs[1]);
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some(
        (b: any) =>
          b.type === 'pb_pill' &&
          b.text_ === '{{$uppercase(who)}}' &&
          /^≠ "ADA"/.test(b.getFieldValue('LABEL')),
      ),
  );
  assert.match(String(await pillLabel()), /≠ "ADA"/);

  // The resolution trace: the template, the names it read and where, the final value.
  await page.evaluate(() => {
    const w = window as any;
    w.pbOpenTrace(
      w.pbWorkspace
        .getAllBlocks(true)
        .find((b: any) => b.type === 'pb_pill' && b.text_ === '{{$uppercase(who)}}'),
    );
  });
  await page.waitForSelector('#trace:not([hidden])');
  const trace = (await page.textContent('#trace-body')) ?? '';
  assert.match(trace, /Template: \{\{\$uppercase\(who\)\}\}/);
  assert.match(trace, /read who = "ada"/);
  assert.match(trace, /= "ADA"/);
  assert.match(trace, /compared run: "BO"/);
  await page.click('#trace-close');

  // Replay: step by step, then phrase by phrase; the current step is highlighted.
  await page.click('#replay-first');
  await page.waitForFunction(() =>
    /^1 \/ \d+ · step/.test(document.querySelector('#replay-label')!.textContent!),
  );
  const steps = Number(/\/ (\d+)/.exec((await page.textContent('#replay-label')) ?? '')![1]);
  await page.click('#replay-next');
  await page.waitForFunction(() => /^2 \//.test(document.querySelector('#replay-label')!.textContent!));
  assert.equal(await page.locator('.pb-replay-now').count(), 1);
  await page.selectOption('#replay-by', 'phrase');
  await page.waitForFunction(() => /^1 \//.test(document.querySelector('#replay-label')!.textContent!));
  const phrases = Number(/\/ (\d+)/.exec((await page.textContent('#replay-label')) ?? '')![1]);
  assert.ok(phrases > steps, `phrase stepping has more stops (${phrases} > ${steps})`);
  await page.click('#replay-play');
  await page.waitForFunction(() => /^[2-9] \//.test(document.querySelector('#replay-label')!.textContent!));
  await page.click('#replay-play');

  // The run step's panel: the flow's own blocks beside it, read-only.
  await page.evaluate(() => (window as any).pbOpenRunPanel('Fill name'));
  await page.waitForSelector('#run-panel:not([hidden])');
  assert.match((await page.textContent('#run-panel-title')) ?? '', /flows\.ts, read-only/);
  await page.waitForFunction(() => (window as any).pbRunWorkspace?.getAllBlocks(false).length > 0);
  // With the toolbox's flyout open, the panel is still on top: its close button is what a click
  // there reaches (round 8, R8-7: the flyout swallowed it on a 1600x1000 screen).
  await page.evaluate(() => (window as any).pbWorkspace.getToolbox()?.selectItemByPosition(0));
  await page.waitForFunction(() => {
    const f = document.querySelector('.blocklyFlyout') as SVGElement | null;
    return !!f && getComputedStyle(f).display !== 'none' && f.getBoundingClientRect().width > 0;
  });
  const onTop = await page.evaluate(() => {
    const b = document.getElementById('run-panel-close')!.getBoundingClientRect();
    const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return hit?.id === 'run-panel-close' || !!hit?.closest('#run-panel-close');
  });
  assert.ok(onTop, 'the run panel is above the flyout');
  const panelTop = await page.evaluate(() => {
    const p = document.getElementById('run-panel')!.getBoundingClientRect();
    const hit = document.elementFromPoint(p.x + 10, p.y + p.height / 2);
    return !!hit?.closest('#run-panel');
  });
  assert.ok(panelTop, "the run panel's left side is above the flyout");
  await page.click('#run-panel-close');

  // Split view: the other spec beside this one; drag its step across, Save writes both files.
  await page.click('#log'); // off
  await page.evaluate(() => (window as any).pbOpenSplit('other.spec.ts'));
  await page.waitForFunction(() =>
    /beside order\.spec\.ts/.test(document.querySelector('#status')!.textContent!),
  );
  await page.evaluate(() => {
    const w = window as any;
    const ws = w.pbWorkspace;
    const moved = ws
      .getAllBlocks(false)
      .find((b: any) => b.type === 'pb_phrase' && /Other/.test(JSON.stringify(b.actions_)));
    const target = ws
      .getAllBlocks(false)
      .find(
        (b: any) =>
          b.type === 'pb_phrase' &&
          /save/.test(JSON.stringify(b.actions_)) &&
          !w.pbBlocks.getData(b.getRootBlock()).file,
      );
    moved.unplug(true);
    target.nextConnection.connect(moved.previousConnection);
  });
  await page.click('#save');
  await page.waitForFunction(() =>
    /Saved order\.spec\.ts and other\.spec\.ts/.test(document.querySelector('#status')!.textContent!),
  );
  assert.match(
    readFileSync(join(dir, 'order.spec.ts'), 'utf8'),
    /save "\{\{person\.name\}\}" as "who"'\);\n {2}await pb\('click the "Other" Button'\);/,
  );
  assert.doesNotMatch(readFileSync(join(dir, 'other.spec.ts'), 'utf8'), /Other/);
});
