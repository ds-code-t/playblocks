// Round 2 of 2026-12-09 (judgment call 9): steps in the locked grammar open as editable rows drawn
// with the lexicon module itself: the claim slot, text by position, the position pill, quantifier
// wrappers, loops and waits, the no-action label and the normaliser's quiet hints.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await pb('verify the Row #3 containing "Done"');
  await pb('ensure the 2nd to last Rows are checked');
  await pb('click every 2nd from last Cell in the 5th to last Rows');
  await pb('for every Row containing "x" as "order":', async () => {
    await pb('click it');
  });
  await pb('until the "Done" Label is visible, or the Step round is greater than 5:', async () => {
    await pb('click the "Next" Button');
  });
  await pb('until the Spinner is hidden, or the Step duration is greater than 5 seconds then wait for 1 second');
  await pb('click no Row #2');
  await pb('if the Row #3 containing "Done", click the "X" Button');
  await pb('click every Row');
});
`;

const run = (page: Page, fn: string) =>
  page.evaluate(`(async () => { const ws = window.pbWorkspace;
    const steps = ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true)).filter((b) => b.type === 'pb_phrase');
    const text = (b) => b.inputList.flatMap((i) => i.fieldRow).filter((f) => f.isVisible() && !(f instanceof Blockly.FieldImage)).map((f) => f.getText()).filter((x) => x && x !== '·').join(' ');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    ${fn} })()`);

test('locked-grammar steps open as editable rows with a claim slot', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1800, height: 900 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  const shown = (await run(page, 'await wait(100); return steps.map(text);')) as string[];
  // `it` under a header with a subject opens as a phrase too (batch 26), not as a custom step.
  assert.equal(
    await run(page, `return ws.getAllBlocks(false).filter((b) => b.type === 'pb_step').length;`),
    0,
  );
  assert.match(shown[4], /click (the )?it$/);
  // The claim slot holds the popped piece in its claim form, agreeing with the subject.
  assert.match(shown[0], /^verify the Row #3 contains "Done"/);
  assert.match(shown[1], /^ensure the # 2nd to last Rows are checked/);
  // The position pill and the quantifier wrapper; an action has no claim slot.
  assert.match(shown[2], /^click every # 2nd from last Cell in the 5th to last Rows/);
  assert.doesNotMatch(shown.join(' | '), /\+ filter|\+ piece/);
  assert.match(shown[3], /^for every Row containing "x" as order/);
  // A loop with a limit is the grammar's `until …, or the Step round is greater than 5` (the
  // grammar core); the row shows it as typed until the rows are built from the templates.
  assert.match(shown[5], /^repeat until/);
  // `until …, then <action>` on one line is a group. The row shows the writer's lines (A36).
  // Spinner is the typed word; the grammar's category word on the row is Loading.
  assert.match(
    shown[7],
    /^until the Loading is hidden, or the Step duration is greater than 5 seconds then wait for 1 second$/,
  );
  assert.match(shown[8], /^click no Row #2 no action/);
  assert.match(shown[9], /^if the Row #3 contains "Done"/);
  // The older `all Rows` is rewritten once by `grammar.migrate` (the grammar does not read it), so
  // the line is in its current form here and carries no hint and no warning.
  assert.match(shown[10], /click every Row$/);
  assert.equal(await run(page, 'return steps[10].warning ? "warn" : "none";'), 'none');
  // The claim slot is marked.
  assert.equal(
    await run(page, `return !!steps[0].getField('R0_CL').getSvgRoot().classList.contains('pb-claim-field');`),
    true,
  );

  // Adding a piece pushes the claim back into the set; the new piece takes the slot.
  const added = await run(
    page,
    `steps[0].addMenus_.R0.pick('s:checked'); await wait(150); return text(steps[0]);`,
  );
  assert.match(String(added), /the Row #3 containing "Done" is checked/);
  // Plural agreement follows the subject: every makes it one at a time.
  const every = await run(
    page,
    `steps[1].setFieldValue('every', 'R0_LLEAD'); steps[1].setFieldValue('none', 'R0_LTO'); await wait(150);
     return steps[1].getField('R0_CL').getText();`,
  );
  assert.equal(every, 'is checked');
  // Taking the claim away pops the piece before it; with none left the claim is exists.
  const dropped = await run(page, `steps[9].lexDrop_('R0'); await wait(150); return text(steps[9]);`);
  assert.match(String(dropped), /^if the Row #3 exists/);
  // Rewrite an older form in the locked form.
  await run(
    page,
    `Blockly.ContextMenuRegistry.registry.getItem('pb_locked_form').callback({ block: steps[10] }); await wait(300);`,
  );

  await page.click('#save');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('#status')?.textContent ?? ''));
  const saved = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(saved, /pb\('verify the Row #3 containing "Done" is checked'\)/);
  assert.match(saved, /pb\('ensure every 2nd Row is checked'\)/);
  assert.match(saved, /pb\('if the Row #3 exists, click the "X" Button'\)/);
  assert.match(saved, /pb\('click every Row'\)/);
  // Untouched steps stay byte for byte, colon headers too.
  assert.match(
    saved,
    /pb\('for every Row containing "x" as "order":', async \(\) => {\n {4}await pb\('click it'\);/,
  );
  assert.match(saved, /pb\('click every 2nd from last Cell in the 5th to last Rows'\)/);
  // The until-then row shows the writer's words. The file keeps the sentence that was typed.
  assert.match(
    saved,
    /until the Spinner is hidden, or the Step duration is greater than 5 seconds then wait for 1 second/,
  );
  assert.deepEqual(errors, []);
});

test('typed steps: autocomplete and spell check from the word list in force; hints stay quiet', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  // The older-form and no-action hints never put the warning icon on a phrase block.
  await page.waitForTimeout(1200);
  assert.equal(await run(page, 'return steps.filter((b) => b.warning).length;'), 0);
  await run(page, 'window.pbOpenPicker(); await wait(300);');
  await page.fill('#picker-q', 'verify the Row contians "Buton" and cont');
  await page.waitForFunction(() =>
    /did you mean/.test(document.querySelector('#picker-words')?.textContent ?? ''),
  );
  const words = await page.textContent('#picker-words');
  assert.match(words ?? '', /“contians”: did you mean contains\?/);
  assert.doesNotMatch(words ?? '', /Buton/, 'quoted values are never checked');
  assert.match(words ?? '', /Tab: .*containing/);
  await page.press('#picker-q', 'Tab');
  assert.match(await page.inputValue('#picker-q'), /and contain\w*$/);
  await page.click('#picker-words .spell button');
  assert.match(await page.inputValue('#picker-q'), /^verify the Row contains "Buton"/);
});

test('slots and declared slots are placeholder pills; a last-seen value is labelled, never resolved', async (t) => {
  const spec = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await pb(\`enter 'Text: {{name}}' into the "Name" Textbox\`);
  await pb(\`enter '{{who}}' into the "Who" Textbox\`);
});
`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': spec });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  const pills = (await run(
    page,
    `return ws.getAllBlocks(false).filter((b) => b.type === 'pb_pill' && b.slot_).map((p) => [p.getFieldValue('LABEL'), p.pathObject.svgPath.getAttribute('stroke-dasharray')]);`,
  )) as string[][];
  assert.deepEqual(pills, [
    ['‹Text: name›', '4 3'],
    ['‹who›', '4 3'],
  ]);
  const seen = await run(
    page,
    `const p = ws.getAllBlocks(false).find((b) => b.slot_?.raw === 'who'); p.showResolved_({ value: 'Ada' }); return [p.getFieldValue('LABEL'), p.text_];`,
  );
  assert.deepEqual(seen, ['who · last seen "Ada"', '{{who}}']);
  // Edited elsewhere in the row, the step keeps its slot's single quotes.
  await run(page, `steps[0].getInput('R0_TXT').connection.targetBlock().setPill_('Full name');`);
  await page.click('#save');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('#status')?.textContent ?? ''));
  assert.match(
    readFileSync(join(dir, 'p.spec.ts'), 'utf8'),
    /enter \\'Text: \{\{name\}\}\\' into the "Full name" Textbox/,
  );
});

test('types: Custom * in amber, the variants dropdown, inheritance in place, create a variant', async (t) => {
  const spec = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await pb('click the "Dark mode" Checkbox');
  await pb('click the "Go" Button');
});
`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': spec });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  const answers: string[] = [];
  page.on('dialog', (d) => d.accept(answers.shift() ?? ''));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  await page.waitForFunction(() => !!(window as unknown as { pbTypeFamily?: unknown }).pbTypeFamily);
  // Checkbox has a type that builds on it (Toggle): the second dropdown lists it.
  const vars = await run(
    page,
    `await wait(100); const f = steps[0].getField('R0_VAR'); return [f.isVisible(), f.getOptions(false).map((o) => o[1])];`,
  );
  assert.deepEqual(vars, [true, ['', 'Toggle']]);
  await run(page, `steps[0].setFieldValue('Toggle', 'R0_VAR'); await wait(100);`);
  assert.equal(await run(page, `return steps[0].getFieldValue('R0_CAT');`), 'Toggle');
  // Custom *: a type PlayBlocks does not define, by name, drawn in amber.
  answers.push('Fancy widget');
  await run(page, `steps[1].setFieldValue('__custom', 'R0_CAT'); await wait(200);`);
  assert.deepEqual(
    await run(
      page,
      `const f = steps[1].getField('R0_CAT'); return [f.getValue(), f.getSvgRoot().classList.contains('pb-custom-type')];`,
    ),
    ['Fancy widget', true],
  );
  await page.click('#save');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('#status')?.textContent ?? ''));
  const saved = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(saved, /click the "Dark mode" Toggle/);
  // A type is written in capitals word by word (the grammar core): the finder takes any case.
  assert.match(saved, /click the "Go" Fancy Widget/);

  // A type's definition: what it builds on, greyed in place, with its three choices.
  await run(page, `await window.pbOpenType('toggle'); await wait(200);`);
  const body = await page.textContent('#type-body');
  assert.match(body ?? '', /Builds on Checkbox \(a live reference/);
  assert.equal(await page.locator('#type-body .inherited .greyed').count(), 1);
  for (const b of ['Leave as it is', 'Copy to edit', 'Make conditional…'])
    assert.equal(await page.locator(`#type-body button:has-text("${b}")`).count(), 1, b);
  // Create a variant: a type that builds on this one, everything inherited until changed.
  answers.push('Toggle-Pill');
  await page.click('#type-variant');
  await page.waitForFunction(() =>
    /Toggle-pill|Toggle-Pill/i.test(document.querySelector('#type-body h3')?.textContent ?? ''),
  );
  assert.match((await page.textContent('#type-body')) ?? '', /Builds on Toggle/);
  assert.match(
    readFileSync(join(dir, 'categories.selectors.yaml'), 'utf8'),
    /Toggle-Pill:[\s\S]*usual: toggle/,
  );
  // Its plural is a guess: greyed and unsure until confirmed.
  assert.match((await page.textContent('#type-body .type-forms')) ?? '', /\(unsure\)/);
  answers.push('Toggle-Pills');
  await page.click('#type-body .type-forms button');
  await page.waitForFunction(
    () => !/unsure/.test(document.querySelector('#type-body .type-forms')?.textContent ?? 'unsure'),
  );
  assert.match(readFileSync(join(dir, 'categories.selectors.yaml'), 'utf8'), /formsConfirmed: true/);
  // Copy to edit: the reference becomes the type's own query.
  await page.click('#type-body button:has-text("Copy to edit")');
  await page.waitForFunction(() => !document.querySelector('#type-body .inherited'));
  assert.doesNotMatch(
    readFileSync(join(dir, 'categories.selectors.yaml'), 'utf8'),
    /Toggle-Pill:[\s\S]*usual: toggle/,
  );
});

// The forms held on 2026-12-11 (has a value, the parts named, is with a value) open as rows too.
test('held forms of 2026-12-11 open as editable rows, with their claim words', async (t) => {
  const spec = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await pb('ensure the "Name" Textbox has a value');
  await pb('ensure the Textbox label is "Name"');
  await pb('click the Field with an identifier containing "Case"');
  await pb('ensure the Status is "Open"');
});
`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': spec });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1800, height: 900 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  const shown = (await run(page, 'await wait(100); return steps.map(text);')) as string[];
  assert.equal(shown.length, 4, shown.join(' | '));
  assert.match(shown[0], /has a value/);
  assert.match(shown[1], /label is "Name"|kept as typed/);
  assert.match(shown[2], /where the identifier contains "Case"/);
  // Read by the older reader, so it opens as a phrase kept as typed (not as rows), without an error.
  assert.match(shown[3], /is "Open"|kept as typed/);
  assert.deepEqual(errors, []);
});
