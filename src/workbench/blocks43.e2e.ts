// A new if block starts on "is true", an if read from code keeps "as written", and the repeat block
// opens, flips its slot between the top and the bottom, and saves back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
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

const SPEC = `import { test, pb, repeat, table } from 'playblocks';

test('p', async ({ page }) => {
  await repeat(3, async () => {
    await pb('click the "Next" Button');
  });
  if (ok) {
    await pb('click the "Save" Button');
  }
  await pb('enter "{{name}}" into the "Name" Textbox', { table: table([["name"], ["Ada"], ["Bo"]]) });
});
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const all = `ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true))`;
const first = (type: string) => `${all}.find((x) => x.type === '${type}')`;

test('the repeat block and the if block default', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  const opened = (await run(
    page,
    `const r = ${first('pb_repeat')}, i = ${first('pb_if')};
     return { mode: r.getFieldValue('MODE'), value: r.getFieldValue('VALUE'), at: r.getFieldValue('AT'),
       slotFirst: r.inputList[0].name, when: window.pbBlocks.getData(i).trueWhen ?? '' };`,
  )) as Record<string, string>;
  assert.deepEqual(opened, { mode: 'times', value: '3', at: 'top', slotFirst: 'SLOT', when: '' });
  // The menus of the repeat block and the condition block are the program's rows (the schema's
  // repeatSlots and ifForms): each word shown, and the value the block keeps for it.
  const menus = await run(
    page,
    `const rows = (f) => f.getOptions(false).map((o) => o.join(' = '));
     return { mode: rows(${first('pb_repeat')}.getField('MODE')), form: rows(${first('pb_if')}.getField('FORM')) };`,
  );
  assert.deepEqual(menus, {
    mode: [
      'times = times',
      'while = while',
      'until = until',
      'for every = every',
      'for any = any',
      'for every row of = rows',
    ],
    form: ['if = if', 'try = try', 'verify = verify'],
  });
  // A step's own table hangs off its bottom.
  const label = await run(
    page,
    `return ${all}.filter((x) => x.type === 'pb_line').map((x) => x.getField('TABLELABEL')?.getValue()).filter(Boolean);`,
  );
  assert.deepEqual(label, ['▦ table: name · 2 rows']);

  // A new if block starts on "is true".
  const fresh = await run(
    page,
    `const b = ws.newBlock('pb_if'); b.initSvg(); b.render(); return new Promise((r) => setTimeout(() => r({ when: window.pbBlocks.getData(b).trueWhen, label: b.getFieldValue('WHENLABEL') }), 50));`,
  );
  assert.deepEqual(fresh, { when: 'isTrue', label: 'true when: is true' });
  await run(
    page,
    `${all}.filter((x) => x.type === 'pb_if' && !x.getParent() && !x.getPreviousBlock()).forEach((x) => x.dispose());`,
  );

  // Flip the slot to the bottom: the slot row moves below the steps.
  await run(page, `const r = ${first('pb_repeat')}; r.setFieldValue('bottom', 'AT');`);
  await page.waitForTimeout(100);
  const flipped = await run(
    page,
    `const r = ${first('pb_repeat')}; return r.inputList.map((x) => x.name).join(',');`,
  );
  assert.equal(flipped, 'BODY,SLOT');
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(
    out,
    /await repeat\(\{ times: 3, check: 'bottom' \}, async \(\) => \{\n {4}await pb\('click the "Next" Button'\);\n {2}\}\);/,
  );
  assert.match(out, /if \(ok\) \{/);
  assert.match(out, /\{ table: table\(\[\["name"\], \["Ada"\], \["Bo"\]\]\) \}\);/);
});

test('the one condition block: if, try and verify in one block with a dropdown (Dan, 2026-12-05)', async (t) => {
  const spec = `import { test, pb, attempt } from 'playblocks';

test('c', async ({ page }) => {
  if (await attempt('close the popup', async () => {
    await pb('click the "Close" Button');
  })) {
    await pb('click the "Save" Button');
  }
  if (ok) {
    await pb('click the "Next" Button');
  }
});
`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'c.spec.ts': spec });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="c.spec.ts"]');
  await page.waitForSelector('body[data-opened="c.spec.ts"]');
  const read = (await run(
    page,
    `const ifs = ${all}.filter((x) => x.type === 'pb_if');
     return ifs.map((i) => ({ form: i.getFieldValue('FORM'), cond: i.getFieldValue('COND'),
       asks: i.getInput('QUESTION') ? i.getInputTargetBlock('QUESTION')?.type ?? '' : null }));`,
  )) as unknown[];
  assert.deepEqual(read, [
    { form: 'try', cond: 'close the popup', asks: 'pb_line' },
    { form: 'if', cond: 'ok', asks: null },
  ]);
  // Switch the plain if to verify: it asks with steps now, under a title.
  await run(
    page,
    `const i = ${all}.filter((x) => x.type === 'pb_if')[1]; i.setFieldValue('verify', 'FORM');`,
  );
  await page.waitForTimeout(100);
  const switched = await run(
    page,
    `const i = ${all}.filter((x) => x.type === 'pb_if')[1]; i.setFieldValue('the page is ready', 'COND');
     return { inputs: i.inputList.map((x) => x.name).filter(Boolean).join(','), when: window.pbBlocks.getData(i).trueWhen ?? '' };`,
  );
  assert.deepEqual(switched, { inputs: 'QUESTION,BODY', when: '' });
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'c.spec.ts'), 'utf8');
  assert.match(
    out,
    /if \(await attempt\('close the popup', async \(\) => \{\n {4}await pb\('click the "Close" Button'\);\n {2}\}\)\) \{/,
  );
  assert.match(
    out,
    /if \(await verify\('the page is ready', async \(\) => \{\n {2}\}\)\) \{\n {4}await pb\('click the "Next" Button'\);/,
  );
  assert.match(out, /import \{[^}]*\bverify\b[^}]*\} from 'playblocks'/);
});
