// Breakpoints: "Pause here" on a step; a Workbench run stops before it,
// shows where and the values the test holds, and goes on with Continue (Step and Stop work the same way).
// Nothing is saved in the test file.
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

const SPEC = `import { test, pb } from 'playblocks';

test('stops', async ({ page }) => {
  await page.setContent('<label>Name <input id="n"></label>');
  await pb('enter "a" into the "Name" Textbox');
  await pb('enter "b" into the "Name" Textbox');
});
`;

test('a Workbench run stops at a breakpoint and goes on', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'b.spec.ts': SPEC,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="b.spec.ts"]');
  await page.waitForSelector('body[data-opened="b.spec.ts"]');
  await page.evaluate(() => {
    const w = window as unknown as {
      pbWorkspace: { getAllBlocks: (o: boolean) => { id: string; type: string }[] };
      pbBreakpoints: Set<string>;
    };
    const steps = w.pbWorkspace.getAllBlocks(true).filter((b) => b.type === 'pb_line');
    w.pbBreakpoints.add(steps[1].id);
  });
  await page.click('#run');
  await page.waitForSelector('#pause-bar:not([hidden])', { timeout: 60_000 });
  assert.match(
    (await page.textContent('#pause-where')) ?? '',
    /Paused before: enter "b" into the "Name" Textbox/,
  );
  await page.click('#pause-continue');
  await page.waitForFunction(
    () => /1 passed/.test(document.querySelector('#status')!.textContent ?? ''),
    null,
    {
      timeout: 60_000,
    },
  );
  assert.equal(readFileSync(join(dir, 'b.spec.ts'), 'utf8'), SPEC);
});

const VALUES = `import { flow, pb, test } from 'playblocks';

flow('Add up', { inputs: { size: { kind: 'text' } } }, async () => {
  await pb('save "{{size}}" as "total"');
});

test('holds values', async () => {
  await pb('save "one" as "note"');
  await pb('save "two" as "note"');
  await pb('run "Add up" passing "size" set to "Large" as "first"');
  await pb('run "Add up" passing "size" set to "Small" as "first"');
  await pb('save "hunter2" kept secret as "pin"');
  await pb('save "90210" as "zip"');
  await pb('save "loud" as "tone"');
  await pb('given "tone" is "quiet"');
  await pb('log "stop here, {{tone}}"');
  await pb('ensure "{{note}} {{first.total}}" is "three Huge"');
  await pb('run "Add up" passing "size" set to {{zip}}, then ensure "{{total}}" is "90211"');
});
`;

test('while it stops, the values are one tree: a branch for a key, each save with its time; a change goes back in its place', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'v.spec.ts': VALUES,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="v.spec.ts"]');
  await page.waitForSelector('body[data-opened="v.spec.ts"]');
  await page.evaluate(() => {
    const w = window as any;
    const stop = w.pbWorkspace.getAllBlocks(true).find((b: any) => /stop here/.test(b.sentence_?.() ?? ''));
    w.pbBreakpoints.add(stop.id);
  });
  await page.click('#run');
  await page.waitForSelector('#pause-bar:not([hidden])', { timeout: 60_000 });
  await page.click('#pause-values > summary');
  const tree = await page.evaluate(() => {
    const text = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const at = (key: string) =>
      document.querySelector(`#pause-tree [data-in="test"] .vt-value[data-key="${key}"]`)!;
    const value = (key: string) => {
      const i = at(key).querySelector('input')!;
      return [i.value, i.disabled, [...at(key).querySelectorAll('.vt-saves code')].map(text)];
    };
    return {
      places: [...document.querySelectorAll('.vt-place > summary')].map(text),
      branch: text(document.querySelector('.vt-key[data-key="first"] > summary')),
      inside: !!document.querySelector('.vt-key[data-key="first"] .vt-value[data-key="first.total"]'),
      whence: text(at('note').querySelector('.muted')),
      note: value('note'),
      total: value('first.total'),
      pin: value('pin'),
      zip: value('zip'),
      tone: value('tone'),
      reads:
        text(at('tone')).includes('(not the one the step reads)') &&
        at('tone').querySelector('.vt-name')!.getAttribute('title'),
    };
  });
  assert.deepEqual(tree.places, ['the test']);
  assert.match(tree.branch, /^first passed · 2 runs · \d+ ms$/);
  assert.ok(tree.inside);
  assert.match(tree.whence, /^\d\d:\d\d:\d\d from save "two" as "note"$/);
  assert.deepEqual(tree.note, ['two', false, ['one']]);
  assert.deepEqual(tree.total, ['Small', false, ['Large']]);
  assert.deepEqual(tree.pin, ['******', true, []]);
  // A text of digits is told from a number, and is a text still once it is changed.
  assert.deepEqual(tree.zip, ['"90210"', false, []]);
  // The step reads what the line above it gives.
  assert.deepEqual(tree.tone, ['loud', false, []]);
  assert.equal(tree.reads, '{{tone}} reads another there: that of what the step is given');
  await page.fill('#pause-tree input[data-key="zip"]', '"90211"');
  await page.fill('#pause-tree input[data-key="note"]', 'three');
  await page.fill('#pause-tree input[data-key="first.total"]', 'Huge');
  await page.click('#pause-continue');
  await page.waitForFunction(
    () => /\d (passed|failed)/.test(document.querySelector('#status')!.textContent ?? ''),
    null,
    { timeout: 60_000 },
  );
  assert.match((await page.textContent('#status')) ?? '', /1 passed/);
});

test('a value that a nearer place covers is told as not the one the step reads', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  const told = await page.evaluate(() => {
    const value = (key: string, more = {}) => ({
      name: key.split('.').at(-1),
      key,
      saves: [],
      value: 1,
      ...more,
    });
    const host = document.createElement('div');
    (window as any).pbValueTree.show(host, [
      { in: '2', title: 'what "Pay" saved as "first"', values: [value('total')] },
      {
        in: 'test',
        title: 'the test',
        values: [
          value('total', { covered: 'what "Pay" saved as "first"' }),
          { ...value('first', { covered: 'elsewhere' }), values: [value('first.total')] },
          value('note'),
        ],
      },
    ]);
    const words = (e: Element) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
    return {
      names: [...host.querySelectorAll('.vt-name')].map((e) => e.getAttribute('title')),
      said: [...host.querySelectorAll('.vt-value, .vt-key > summary')].map((e) =>
        /not the one the step reads/.test(words(e)),
      ),
    };
  });
  assert.deepEqual(told.names, [
    '{{total}}',
    '{{total}} reads another there: that of what "Pay" saved as "first"',
    '{{first.total}} reads another there: that of elsewhere',
    '{{note}}',
  ]);
  assert.deepEqual(told.said, [false, true, true, false, false]);
});
