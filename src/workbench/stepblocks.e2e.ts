// Workbench blocks: "if it fails" on every step (hidden while it stops the test), the log container,
// "true when" on the if block, the table block and its editor, the get row, the raw JSONata pill, and
// suites.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { savePlaces } from '../steps/index.ts';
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
const phrases = `${all}.filter((x) => x.type === 'pb_line')`;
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
     return {
       fails: window.pbBlocks.getData(p).ifItFails, label: p.getFieldValue('FAILSLABEL'),
       msg: l.getFieldValue('MESSAGE'), failed: l.getFieldValue('FAILED'),
       when: window.pbBlocks.getData(i).trueWhen, cond: i.getFieldValue('COND'), whenLabel: i.getFieldValue('WHENLABEL'),
       table: tb.getFieldValue('PREVIEW'), name: tb.getFieldValue('NAME'),
       get: ${phrases}.find((x) => /^save every/.test(x.sentence_())).sentence_(),
     };`,
  )) as Record<string, string>;
  assert.equal(opened.fails, 'ignore');
  // What a log block may be is the program's list (the schema's logTypes): the words shown, in order.
  assert.deepEqual(
    await run(
      page,
      `return ${first('pb_log')}.getField('TYPE').getOptions(false).map((o) => o.join(' = '));`,
    ),
    [
      'log = log',
      'container = container',
      'ensure = ensure',
      'verify = verify',
      'trace = trace',
      'debug = debug',
      'info = info',
      'warning = warn',
      'error = error',
    ],
  );
  assert.match(opened.label, /ignore/);
  assert.equal(opened.msg, 'Checking out');
  assert.equal(opened.failed, 'no buy');
  assert.equal(opened.when, 'isTrue');
  assert.equal(opened.cond, 'ok');
  assert.match(opened.whenLabel, /is true/);
  assert.match(opened.table, /name \| role.*1 row/);
  assert.equal(opened.name, 'users');
  assert.equal(opened.get, 'save every /R-(\\d+)/ Match in "{{email}}" as "ref"');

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
  let text = await save(page, dir);
  assert.ok(text.includes(`await pb('click the "Save" Button', { timeout: 300 });`), text);
  assert.ok(text.includes(`}, { failed: 'no buy', ifItFails: 'soft' });`), text);
  assert.ok(text.includes('if (hasValue(ok)) {'), text);
  // An untouched step is written back as it was.
  assert.ok(text.includes(`await pb('save every /R-(\\\\d+)/ Match in "{{email}}" as "ref"');`), text);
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

  // The table block's place: the menu is the place left unwritten, then the grammar's save places;
  // a chosen place is written where the grammar reads it, before the name.
  const offered = (await run(
    page,
    `return ${first('pb_table')}.getField('TO').getOptions(false).map((o) => o[1]);`,
  )) as string[];
  assert.deepEqual(offered, ['', ...savePlaces()]);
  assert.equal(await run(page, `return ${first('pb_table')}.getField('TO').getText();`), '(default)');
  await run(page, `${first('pb_table')}.setFieldValue('to the test', 'TO');`);
  text = await save(page, dir);
  assert.ok(text.includes(`await pb('save "{{table}}" to the test as "users"', {`), text);
  // Opened again, the block holds the place the line says.
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  assert.deepEqual(
    await run(page, `const f = ${first('pb_table')}.getField('TO'); return [f.getValue(), f.getText()];`),
    ['to the test', 'to the test'],
  );
  assert.equal(await save(page, dir), text);

  // A pattern written in a step is handed to a new value type as the way it is written.
  await run(page, menu('pb_pattern_add', `${phrases}.find((x) => /^save every/.test(x.sentence_()))`));
  await page.waitForFunction(
    () =>
      document.querySelector('#def-title')?.textContent === 'New value type' &&
      [...document.querySelectorAll('.blocklyText')].some((x) => x.textContent === 'R-(\\d+)'),
  );
});
