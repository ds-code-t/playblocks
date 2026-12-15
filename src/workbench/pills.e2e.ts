// Phase 29: pills in the Workbench (grey and live, the editor's kinds, the click-in tree, layers,
// defaults, position, red on bad syntax), compare and save rules on phrase rows, and joiners.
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
  await pb('enter "{{users.admin.name}}" into the "Name" Textbox');
  await pb('ensure "{{total}}" equals "12.50"');
  await pb('save "{{total}}" as "kept"');
  await pb('click the "Save" Button, then wait for 1 second');
});
`;

const blocks = (page: Page, fn: string) =>
  page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const phrase = (n: number) =>
  `ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true)).filter((x) => x.type === 'pb_phrase')[${n}]`;

async function save(page: Page, dir: string, has: string | RegExp) {
  await page.evaluate(() => {
    document.querySelector('#status')!.textContent = '';
  });
  await page.click('#save');
  await page
    .waitForFunction(() => document.querySelector('#status')!.textContent!.startsWith('Saved'), undefined, {
      timeout: 8000,
    })
    .catch(async (e) => {
      console.error('STATUS', await page.textContent('#status'));
      throw e;
    });
  const text = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  if (typeof has === 'string') assert.ok(text.includes(has), `${has}\n---\n${text}`);
  else assert.match(text, has);
  return text;
}

test('pills: grey and live, the editor, red on bad syntax; compare, save rules and joiners', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC,
    'data/users/admin.yaml': 'name: Ada\nrole: owner\n',
    'data/order-items.json': '{"first": {"sku": "A1"}}',
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  // Element text is a grey pill (plain text); a template is a live reference pill.
  const looks = (await blocks(
    page,
    `const b = ${phrase(0)};
     const v = b.getInputTargetBlock('R0_VAL'), e = b.getInputTargetBlock('R0_TXT');
     return [v.text_, v.kind_, e.text_, e.getColour()];`,
  )) as string[];
  assert.deepEqual(looks.slice(0, 3), ['{{users.admin.name}}', 'reference', 'Name']);
  assert.equal(looks[3].toLowerCase(), '#9e9e9e', 'plain text is grey');

  // The editor: pick a kind, walk the data tree, change the layers, add defaults and a position.
  await blocks(page, `window.pbEditPill(${phrase(0)}.getInputTargetBlock('R0_VAL'));`);
  await page.waitForSelector('#pill-magnifier:not([hidden]) #pill-kind');
  assert.equal(await page.locator('dialog[open]').count(), 0, 'the pill grows in place: no dialog');
  assert.equal(await page.inputValue('#pill-kind'), 'ref');
  await page.locator('#pill-tree .crumbs button').first().click();
  await page.locator('#pill-tree ul.tree button', { hasText: 'users' }).click();
  await page.locator('#pill-tree ul.tree button', { hasText: 'admin' }).click();
  await page.locator('#pill-tree ul.tree button', { hasText: 'role' }).click();
  await page.waitForFunction(
    () => document.querySelector('#pill-text')!.textContent === '{{users.admin.role}}',
  );
  await page.locator('#pill-layers li[data-layer="override"] input').uncheck();
  await page.waitForFunction(() =>
    /skips override/.test(document.querySelector('.changed')?.textContent ?? ''),
  );
  await page.locator('#pill-layers li[data-layer="step"] input').uncheck();
  await page.waitForFunction(() =>
    /skips override, step/.test(document.querySelector('.changed')?.textContent ?? ''),
  );
  // Drag "run" in front of "test": a custom order.
  await page.dragAndDrop('#pill-layers li[data-layer="run"]', '#pill-layers li[data-layer="test"]');
  await page.waitForFunction(() =>
    document.querySelector('#pill-text')!.textContent!.startsWith('{{run,test,'),
  );
  await page.fill('#pill-def', 'nobody');
  await page.waitForFunction(() => document.querySelector('#pill-text')!.textContent!.includes('$default('));
  const written = await page.textContent('#pill-text');
  assert.equal(written, '{{run,test,steps,data:$default(users.admin.role, "nobody")}}');
  // No OK: the change is already in the block; Esc shrinks the pill back.
  await page.keyboard.press('Escape');
  await page.waitForSelector('#pill-magnifier[hidden]', { state: 'attached' });
  await page.waitForTimeout(100);
  const marked = (await blocks(
    page,
    `return ${phrase(0)}.getInputTargetBlock('R0_VAL').getFieldValue('LABEL');`,
  )) as string;
  assert.ok(marked.startsWith('•'), `a changed lookup is marked: ${marked}`);
  await save(
    page,
    dir,
    // A whole reference with quotes of its own is written bare.
    `enter {{run,test,steps,data:$default(users.admin.role, "nobody")}} into the "Name" Textbox`,
  );

  // A value pill: the kind dropdown's value types write the literal forms.
  await blocks(page, `window.pbEditPill(${phrase(0)}.getInputTargetBlock('R0_TXT'));`);
  await page.waitForSelector('#pill-magnifier:not([hidden]) #pill-kind');
  assert.equal(await page.locator('dialog[open]').count(), 0, 'the pill grows in place: no dialog');
  assert.equal(await page.inputValue('#pill-kind'), 'plain');
  await page.selectOption('#pill-kind', 'live');
  await page.waitForFunction(() => document.querySelector('#pill-text')!.textContent === '[[Name]]');
  // No OK: the change is already in the block; Esc shrinks the pill back.
  await page.keyboard.press('Escape');
  await page.waitForSelector('#pill-magnifier[hidden]', { state: 'attached' });
  await page.waitForTimeout(100);
  await save(page, dir, 'into the "[[Name]]" Textbox');

  // The file selector: search, pick a file, click into it.
  await blocks(page, `window.pbEditPill(${phrase(0)}.getInputTargetBlock('R0_VAL'));`);
  await page.waitForSelector('#pill-magnifier:not([hidden]) #pill-kind');
  assert.equal(await page.locator('dialog[open]').count(), 0, 'the pill grows in place: no dialog');
  await page.selectOption('#pill-kind', 'file');
  await page.fill('#pill-file-q', 'ORDER');
  await page.locator('#pill-file button.file', { hasText: 'order-items.json' }).click();
  await page.locator('#pill-tree ul.tree button', { hasText: 'first' }).click();
  await page.locator('#pill-tree ul.tree button', { hasText: 'sku' }).click();
  await page.waitForFunction(
    () => document.querySelector('#pill-text')!.textContent === '{{file:order-items.json#first.sku}}',
  );
  // No Cancel: Esc shrinks the pill, and Ctrl+Z takes the whole visit back in one step.
  await page.keyboard.press('Escape');
  await page.waitForSelector('#pill-magnifier[hidden]', { state: 'attached' });
  await page.keyboard.press('Control+z');

  // Red on bad syntax, with the reason; an operator in a path asks for parentheses; a hyphen is a name.
  await blocks(page, `${phrase(0)}.getInputTargetBlock('R0_VAL').setPill_('{{users[}}');`);
  await page.waitForFunction(
    `(() => { const ws = window.pbWorkspace; return ${phrase(0)}.getInputTargetBlock('R0_VAL').problem_ })()`,
  );
  await blocks(page, `${phrase(0)}.getInputTargetBlock('R0_VAL').setPill_('{{order+items.first}}');`);
  await page.waitForFunction(
    `(() => { const ws = window.pbWorkspace; return /parentheses/.test(${phrase(0)}.getInputTargetBlock('R0_VAL').problem_) })()`,
  );
  await blocks(page, `${phrase(0)}.getInputTargetBlock('R0_VAL').setPill_('{{order-items.first.sku}}');`);
  await page.waitForFunction(
    `(() => { const ws = window.pbWorkspace; return ${phrase(0)}.getInputTargetBlock('R0_VAL').problem_ === '' })()`,
  );

  // A value check: its compare dropdown writes the adverb; a margin is a field beside it.
  const vrow = (await blocks(
    page,
    `const b = ${phrase(1)}; return [b.getFieldValue('R0_VERB'), b.getFieldValue('R0_VOP'), b.getFieldValue('R0_CMP')];`,
  )) as string[];
  assert.deepEqual(vrow, ['ensurevalue', 'equals', 'normal']);
  const labels = (await blocks(
    page,
    `const f = ${phrase(1)}.getField('R0_CMP'); return f.getOptions(false).map((o) => o[0]);`,
  )) as string[];
  // One row per stored value, every adverb that binds to it on the row: `loosely` and
  // `literally / precisely`. Each word is checked as a word of a row's label.
  const words = labels.map((l) => l.split(' / '));
  assert.ok(words.some((w) => w.includes('loosely')) && words.some((w) => w.includes('literally')));
  assert.equal(labels.includes('ignore case'), false);
  assert.equal(labels.includes('letters only'), false);
  assert.equal(labels.includes('precisely'), false);
  const verbLabels = (await blocks(
    page,
    `return ${phrase(0)}.getField('R0_VERB').getOptions(false).map((o) => o[0]);`,
  )) as string[];
  assert.ok(verbLabels.includes('set … to'));
  assert.equal(verbLabels.includes('overwrite'), false);
  await blocks(
    page,
    `const b = ${phrase(1)}; b.setFieldValue('ignore-case', 'R0_CMP'); b.setFieldValue('0.01', 'R0_MARGIN');`,
  );
  // The spec quotes the sentence in single quotes, so the margin's quotes are escaped in the file.
  await save(page, dir, `ensure "{{total}}" loosely equals "12.50" within \\'0.01\\'`);

  // Saving: how it saves and the rules, on the key-name pill's row.
  await blocks(
    page,
    `const b = ${phrase(2)}; b.setFieldValue('constant', 'R0_HOW'); b.setFieldValue('numbers', 'R0_KEEP'); b.setFieldValue('run', 'R0_TO');`,
  );
  await save(page, dir, 'save "{{total}}" to the run kept constant keeping numbers only as "kept"');

  // A position block around a pill writes the zero-based form around the whole query.
  await blocks(
    page,
    `const b = ${phrase(2)};
     const inp = b.getInput('R0_VAL');
     const pill = inp.connection.targetBlock();
     pill.unplug();
     pill.setPill_('{{total}}');
     const pos = ws.newBlock('pb_pos'); pos.initSvg(); pos.render();
     pos.setFieldValue('1,3-4', 'POS');
     pos.getInput('PILL').connection.connect(pill.outputConnection);
     inp.connection.connect(pos.outputConnection);`,
  );
  // Save options stand before the name.
  await save(
    page,
    dir,
    'save "{{(total)[[0,2..3]]}}" to the run kept constant keeping numbers only as "kept"',
  );

  // Joiners: the row's dropdown picks then, and, a comma or _.
  await blocks(page, `${phrase(3)}.setFieldValue(' and ', 'R1_JOIN');`);
  await save(page, dir, `await pb('click the "Save" Button and wait for 1 second');`);

  // New actions in the dropdown: log with a level, return, call, log in.
  await blocks(page, `const b = ${phrase(3)}; b.setVerb_(1, 'log');`);
  await blocks(
    page,
    `const b = ${phrase(3)}; b.getInputTargetBlock('R1_VAL').setPill_('done'); b.setFieldValue('warn', 'R1_LEVEL');`,
  );
  await save(page, dir, 'click the "Save" Button, then warn "done"');
});

test('C14: a verb change reshapes safely, even when the block is deleted at once, and one undo restores it', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  // Change the verb and delete the block in the same tick: the deferred reshape must not run.
  await blocks(page, `const b = ${phrase(3)}; b.setFieldValue('hover', 'R0_VERB'); b.dispose(true);`);
  await page.waitForTimeout(300);
  assert.deepEqual(errors, []);
  // Change a verb (the row changes shape: enter has a value pill, click does not), then undo once.
  const shape = () =>
    blocks(
      page,
      `const b = ${phrase(0)}; return [b.getFieldValue('R0_VERB'), b.inputList.map((x) => x.name).join(' ')];`,
    );
  const before = (await shape()) as string[];
  assert.equal(before[0], 'enter');
  await blocks(page, `${phrase(0)}.setFieldValue('click', 'R0_VERB');`);
  await page.waitForFunction(
    `(() => { const ws = window.pbWorkspace; return !${phrase(0)}.getInput('R0_VAL'); })()`,
  );
  const changed = (await shape()) as string[];
  assert.equal(changed[0], 'click');
  // What one undo will take back (Grok r3 could not see why it did not restore the verb): the last
  // undo entries with their group, so a failure names the entry that was on top.
  const stack = await blocks(
    page,
    `const id = ${phrase(0)}.id; return (ws.getUndoStack?.() ?? ws.undoStack_ ?? []).slice(-6).map((e) => [e.type, e.element ?? '', e.name ?? '', e.group ?? '', e.blockId === id]);`,
  );
  // The undo runs once the changes made before it are on the undo stack; its promise says when.
  await blocks(page, 'return ws.undo(false);');
  await page.waitForTimeout(200);
  assert.deepEqual(
    await shape(),
    before,
    `one undo puts back the old verb and the old shape together; undo stack before: ${JSON.stringify(stack)}`,
  );
  assert.deepEqual(errors, []);
});

test('under the hood: a light bluish outline and a tooltip, no text label (CS 27)', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': `import { test, pb } from 'playblocks';

test('h', async ({ page }) => {
  await pb('ensure the "Name" Textbox "value" attribute is "Ada"');
  await pb('click the @save');
  await pb('click the "Save" Button');
});
`,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  await page.waitForTimeout(200);
  const marks = (await blocks(
    page,
    `const ps = ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true)).filter((x) => x.type === 'pb_phrase');
     return ps.map((b) => {
       const pills = b.inputList.map((i) => i.connection?.targetBlock()).filter((x) => x && x.type === 'pb_pill' && x.hood_);
       const g = b.getSvgRoot();
       return {
         pills: pills.map((x) => [x.getSvgRoot().classList.contains('pb-hood'), x.pathObject.svgPath.getAttribute('stroke')]),
         step: g.classList.contains('pb-hood-step'),
         tip: pills[0]?.hood_ || g.getAttribute('data-pb-hood') || '',
       };
     });`,
  )) as { pills: [boolean, string][]; step: boolean; tip: string }[];
  // Each hood phrase is outlined (its pill, or the step when it stays as text); the plain one is not.
  assert.equal(marks.length, 3, JSON.stringify(marks));
  assert.ok(marks[0].pills.length || marks[0].step, JSON.stringify(marks));
  assert.ok(marks[1].pills.length || marks[1].step, JSON.stringify(marks));
  for (const m of marks.slice(0, 2))
    for (const [cls, stroke] of m.pills) assert.ok(cls && stroke === '#8ec5ff');
  assert.match(marks[0].tip, /value attribute.*not visible in the app's interface/);
  assert.match(marks[1].tip, /named selector/);
  assert.deepEqual([marks[2].pills.length, marks[2].step], [0, false]);
  // No "under the hood" text on any block.
  const texts = await page.locator('.blocklyText').allTextContents();
  assert.ok(!texts.some((x) => /under the hood/i.test(x)), texts.join('|'));
});
