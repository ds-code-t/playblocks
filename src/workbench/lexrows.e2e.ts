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

test('p', async ({ page }) => {
  await pb('verify the Row #3 containing "Done"');
  await pb('ensure the 2nd to last Rows are checked');
  await pb('click every 2nd from last Cell in the 5th to last Rows');
  await pb('for every Row containing "x" as "order":', async () => {
    await pb('click the "Open" Button');
  });
  await pb('repeat until the "Done" Label is visible or 5 times:', async () => {
    await pb('click the "Next" Button');
  });
  await pb('wait until the Spinner is hidden or 5 seconds');
  await pb('click no Row #2');
  await pb('do not click the "X" Button');
  await pb('if the Row #3 containing "Done", click the "X" Button');
  await pb('verify the Row that contains "x"');
  await pb('click all Rows');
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
  // The claim slot holds the popped piece in its claim form, agreeing with the subject.
  assert.match(shown[0], /^verify the Row #3 contains "Done"/);
  assert.match(shown[1], /^ensure the # 2nd to last Rows are checked/);
  // The position pill and the quantifier wrapper; an action has no claim slot.
  assert.match(shown[2], /^click every # 2nd from last \+ Cell in the 5th to last Rows \+ filter/);
  assert.match(shown[3], /^for every Row containing "x" as order/);
  assert.match(shown[5], /^repeat until the "Done" Label is visible .* or 5 times/);
  assert.match(shown[7], /^wait until the Spinner is hidden .* or 5 seconds/);
  assert.match(shown[8], /^click no Row #2 \+ filter no action/);
  assert.match(shown[9], /do not click .* no action/);
  assert.match(shown[10], /^if the Row #3 contains "Done"/);
  // Older forms: a quiet hint (a label, never the warning triangle).
  assert.match(shown[11], /ⓘ older form: that contains → containing/);
  assert.equal(await run(page, 'return steps[11].warning ? "warn" : "none";'), 'none');
  // The claim slot is marked.
  assert.equal(
    await run(page, `return !!steps[0].getField('R0_CL').getSvgRoot().classList.contains('pb-claim-field');`),
    true,
  );

  // Adding a piece pushes the claim back into the set; the new piece takes the slot.
  const added = await run(
    page,
    `steps[0].setFieldValue('s:checked', 'R0_LADD'); await wait(150); return text(steps[0]);`,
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
  const dropped = await run(page, `steps[10].lexDrop_('R0'); await wait(150); return text(steps[10]);`);
  assert.match(String(dropped), /^if the Row #3 exists/);
  // Rewrite an older form in the locked form.
  await run(
    page,
    `Blockly.ContextMenuRegistry.registry.getItem('pb_locked_form').callback({ block: steps[12] }); await wait(300);`,
  );

  await page.click('#save');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('#status')?.textContent ?? ''));
  const saved = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(saved, /pb\('verify the Row #3 containing "Done" that is checked'\)/);
  assert.match(saved, /pb\('ensure every 2nd Row is checked'\)/);
  assert.match(saved, /pb\('if the Row #3, click the "X" Button'\)/);
  assert.match(saved, /pb\('click every Row'\)/);
  // Untouched steps stay byte for byte, colon headers too.
  assert.match(saved, /pb\('for every Row containing "x" as "order":', async/);
  assert.match(saved, /pb\('click every 2nd from last Cell in the 5th to last Rows'\)/);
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
