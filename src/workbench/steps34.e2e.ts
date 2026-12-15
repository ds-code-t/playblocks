// Phase 34: the Workbench blocks for Phases 31 to 33: "if it fails" on every step (hidden while it
// stops the test), the log container, "true when" on the if block, the table block and its
// editor, the get row, the raw JSONata pill, and suites.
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

const SPEC = `import { test, pb, log, isTrue, table } from 'playblocks';

test('p', async ({ page }) => {
  await pb('try click the "Save" Button', { timeout: 300 });
  await log('Checking out', async () => {
    await pb('click the "Buy" Button');
  }, { failed: 'no buy' });
  if (isTrue(ok)) {
    await pb('click the "Save" Button');
  }
  await pb('save "{{table}}" as "users"', {
    with: {
      table: table([
        ["name", "role"],
        ["Ada", null],
      ]),
    },
  });
  await pb('save every /R-(\\\\d+)/ Match in "{{email}}" as "ref"');
});
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const all = `ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true))`;
const first = (type: string) => `${all}.find((x) => x.type === '${type}')`;
const phrases = `${all}.filter((x) => x.type === 'pb_phrase')`;
const menu = (id: string, block: string) =>
  `window.Blockly.ContextMenuRegistry.registry.getItem('${id}').callback({ block: ${block} });`;

async function save(page: Page, dir: string): Promise<string> {
  await page.evaluate(() => {
    document.querySelector('#status')!.textContent = '';
  });
  await page.click('#save');
  await page.waitForFunction(() => document.querySelector('#status')!.textContent!.trim() !== '');
  const st = await page.textContent('#status');
  assert.match(st ?? '', /^Saved|^No changes/, st ?? '');
  return readFileSync(join(dir, 'p.spec.ts'), 'utf8');
}

test('Workbench blocks: if it fails, the log container, true when, tables, get, expressions, suites', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC,
    'data/suites/smoke.yaml': 'tags: ["@smoke"]\n',
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  // Suites are listed beside the specs, each with a Run button.
  await page.waitForSelector('#suite-list button[data-suite="smoke"]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  // Opened as blocks: "try to" is the step's setting, shown as a label; the log container, the if
  // block's "true when", the table block and the get row.
  const opened = (await run(
    page,
    `const p = ${phrases}[0], l = ${first('pb_log')}, i = ${first('pb_if')}, tb = ${first('pb_table')};
     const g = ${phrases}.find((x) => x.actions_[0].verb === 'get');
     return {
       fails: window.pbBlocks.getData(p).ifItFails, label: p.getFieldValue('FAILSLABEL'),
       msg: l.getFieldValue('MESSAGE'), failed: l.getFieldValue('FAILED'),
       when: window.pbBlocks.getData(i).trueWhen, cond: i.getFieldValue('COND'), whenLabel: i.getFieldValue('WHENLABEL'),
       table: tb.getFieldValue('PREVIEW'), name: tb.getFieldValue('NAME'),
       what: g.getFieldValue('R0_WHAT'), from: g.getInputTargetBlock('R0_FROM').text_,
     };`,
  )) as Record<string, string>;
  assert.equal(opened.fails, 'ignore');
  assert.match(opened.label, /ignore/);
  assert.equal(opened.msg, 'Checking out');
  assert.equal(opened.failed, 'no buy');
  assert.equal(opened.when, 'isTrue');
  assert.equal(opened.cond, 'ok');
  assert.match(opened.whenLabel, /is true/);
  assert.match(opened.table, /name \| role.*1 row/);
  assert.equal(opened.name, 'users');
  assert.equal(opened.what, '"ref" matching "R-(\\\\d+)"');
  assert.equal(opened.from, '{{email}}');

  // Unchanged blocks save byte for byte.
  assert.equal(await save(page, dir), SPEC);

  // Change the settings from the context menu.
  await run(page, menu('pb_fails_stop', `${phrases}[0]`));
  await run(page, menu('pb_fails_soft', first('pb_log')));
  await run(page, menu('pb_when_hasValue', first('pb_if')));
  assert.equal(
    await run(page, `return ${phrases}[0].getInput('FAILS')`),
    null,
    'the label goes away on "stop"',
  );
  // The get row: what to collect is typed as the sentence says it.
  await run(
    page,
    `const g = ${phrases}.find((x) => x.actions_[0].verb === 'get'); g.setFieldValue('the "email" property', 'R0_WHAT');`,
  );
  let text = await save(page, dir);
  assert.ok(text.includes(`await pb('click the "Save" Button', { timeout: 300 });`), text);
  assert.ok(text.includes(`}, { failed: 'no buy', ifItFails: 'soft' });`), text);
  assert.ok(text.includes('if (hasValue(ok)) {'), text);
  // The get block in the grammar's wording: every '**.email' Data in it.
  assert.match(
    text,
    /await pb\((?:'get every \\'\*\*\.email\\' Data in "\{\{email\}\}"'|"get every '\*\*\.email' Data in \\"\{\{email\}\}\\"")\);/,
  );
  // The import gains what the blocks now write.
  assert.match(text, /import \{ test, pb, log, isTrue, table, hasValue \} from 'playblocks';/);

  // The table editor: add a row, fill it, a special value, flip the header.
  await run(page, `window.pbEditTable(${first('pb_table')});`);
  await page.waitForSelector('#table-dialog[open] #table-grid');
  await page.locator('#table-grid tr').nth(1).getByRole('button', { name: '+ row' }).click();
  await page.locator('#table-grid input[data-r="2"][data-c="0"]').fill('Bo');
  await page
    .locator('#table-grid input[data-r="2"][data-c="1"]')
    .locator('xpath=..')
    .getByTitle('empty text')
    .click();
  await page.click('#table-ok');
  await page.waitForSelector('#table-dialog:not([open])', { state: 'attached' });
  await page.waitForFunction(
    `(() => { const ws = window.pbWorkspace; return /2 rows/.test(${first('pb_table')}.getFieldValue('PREVIEW')); })()`,
  );
  text = await save(page, dir);
  assert.ok(text.includes('["Bo", ""]'), text);
  assert.ok(text.includes('["Ada", null]'), text);

  // A blank cell is written as a hole; null stays null.
  await run(page, `window.pbEditTable(${first('pb_table')});`);
  await page.waitForSelector('#table-dialog[open] #table-grid');
  await page.locator('#table-grid td.special').first().getByTitle('Make it blank').click();
  await page.selectOption('#table-header', 'top');
  await page.click('#table-ok');
  await page.waitForSelector('#table-dialog:not([open])', { state: 'attached' });
  await page.waitForTimeout(100);
  text = await save(page, dir);
  assert.ok(text.includes('["Ada"]'), text);

  // The raw JSONata pill: passed exactly as written, parentheses added when it would read as a path.
  const fromText = `${phrases}.find((x) => x.actions_[0].verb === 'get').getInputTargetBlock('R0_FROM').text_`;
  const original = String(await run(page, `return ${fromText};`));
  await run(
    page,
    `const g = ${phrases}.find((x) => x.actions_[0].verb === 'get'); window.pbEditPill(g.getInputTargetBlock('R0_FROM'));`,
  );
  await page.waitForSelector('#pill-magnifier:not([hidden]) #pill-kind');
  assert.equal(await page.locator('dialog[open]').count(), 0, 'the pill grows in place: no dialog');
  await page.selectOption('#pill-kind', 'expr');
  // Two changes in one visit, each in the block before the next.
  await page.fill('#pill-value', 'price');
  await page.waitForFunction(
    `(() => { const ws = window.pbWorkspace; return ${fromText} === '{{(price)}}'; })()`,
  );
  await page.fill('#pill-value', 'price * qty');
  await page.waitForFunction(() => document.querySelector('#pill-text')!.textContent === '{{(price * qty)}}');
  // No Cancel: Esc shrinks the pill, and Ctrl+Z takes the whole visit back in one step.
  await page.keyboard.press('Escape');
  await page.waitForSelector('#pill-magnifier[hidden]', { state: 'attached' });
  await page.keyboard.press('Control+z');
  await page.waitForFunction(
    `(() => { const ws = window.pbWorkspace; const g = ${phrases}.find((x) => x.actions_[0].verb === 'get'); return !String(g.getInputTargetBlock('R0_FROM').text_).includes('price * qty'); })()`,
  );
  assert.equal(
    await run(page, `return ${fromText};`),
    original,
    'the whole visit is taken back, not only its last change',
  );

  // A new log container and table block from the toolbox write the package's forms.
  await run(
    page,
    `const lg = ws.newBlock('pb_log'); lg.initSvg(); lg.render();
     const last = ${first('pb_test')}.getInputTargetBlock('BODY');
     let end = last; while (end.getNextBlock()) end = end.getNextBlock();
     end.nextConnection.connect(lg.previousConnection);`,
  );
  text = await save(page, dir);
  assert.ok(text.includes(`await log('Checking out', async () => {`), text);
});
