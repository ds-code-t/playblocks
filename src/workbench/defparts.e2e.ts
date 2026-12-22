// Definitions as blocks: an element type opens with one block per part it has; a part is added from the
// right-click menu and its queries are query blocks; Save writes the whole definition, an untouched
// part byte for byte; a verb line the grammar does not read is refused. A value type opens the same
// way, its code parts listed read only.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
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

const TYPES = [
  'categories:',
  '  Promo Card:',
  '    about: A card that offers a deal.',
  '    query: css=.promo AND NOT css=.hidden',
  '    aliases:',
  '      - Offer',
  '    states:',
  '      selected: .is-on',
  '      disabled: builtin:disabled',
  '    words:',
  '      contains: css=[data-title*="$words"]',
  '    of:',
  '      Label: builtin:label',
  '    relations:',
  '      near: "400"',
  '      in: opens',
  '    verbs:',
  '      click: |-',
  '        hover over it',
  '        click it',
  '    lookTokens:',
  '      - deal',
  '    note: made by hand',
  '    variants:',
  '      - name: wide',
  '        query: css=.promo.wide',
  '        when: css=.grid',
  '',
].join('\n');

async function open(t: TestContext) {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'tests/a.spec.ts':
      "import { pb, test } from 'playblocks';\n\ntest('one', async () => {\n  await pb('click the \"Save\" Button');\n});\n",
    'categories.selectors.yaml': TYPES,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  page.on('console', (m) => process.env.PB_DEBUG && console.log('PAGE', m.text()));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  return { dir, page };
}
const defWs = (page: Page) =>
  page.evaluate(() => (window as any).pbSelection.editors.get('definition').ws.id as string);
const saved = (page: Page) =>
  page.waitForFunction(() => /^Saved/.test(document.querySelector('#def-note')?.textContent ?? ''));

test('an element type opens with a block per part; saved untouched, its file is byte for byte the same', async (t) => {
  const { dir, page } = await open(t);
  const file = join(dir, 'categories.selectors.yaml');
  await page.evaluate(() => (window as any).pbDefEditor.open('Promo Card'));
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.parts?.length > 5);
  const st = await page.evaluate(() => (window as any).pbDefEditor.state());
  assert.deepEqual(st.parts, [
    'about',
    'alias',
    'find',
    'state',
    'state',
    'word',
    'of',
    'in',
    'near',
    'verb',
    'lookToken',
  ]);
  // A query part is query blocks: all of css .promo and NOT css .hidden.
  const find = await page.evaluate(
    (id) => {
      const ws = (window as any).Blockly.Workspace.getById(id);
      // The type's own find rule (a variant has one too).
      let f = (window as any).pbBlocks.rootOf(ws).getInputTargetBlock('PARTS');
      while (f && f.type !== 'pd_find') f = f.getNextBlock();
      const q = f.getInputTargetBlock('Q');
      return [q.type, q.getInputTargetBlock('X0').getFieldValue('KIND'), q.getInputTargetBlock('X1').type];
    },
    await defWs(page),
  );
  assert.deepEqual(find, ['q_and', 'css', 'q_not']);
  await page.click('#def-save');
  await saved(page);
  assert.equal(readFileSync(file, 'utf8'), TYPES);
});

test('a part added from the right-click menu, and a query changed in its blocks, are saved; a verb line that does not read is refused', async (t) => {
  const { dir, page } = await open(t);
  const file = join(dir, 'categories.selectors.yaml');
  await page.evaluate(() => (window as any).pbDefEditor.open('Promo Card'));
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.parts?.length > 5);
  // Right-click the type › Add a part… › "a state: how it shows it is checked, selected …": a new state part to fill in.
  const at = await page.evaluate(
    (id) => {
      const ws = (window as any).Blockly.Workspace.getById(id);
      const r = (window as any).pbBlocks.rootOf(ws).getSvgRoot().getBoundingClientRect();
      return { x: r.x + 30, y: r.y + 10 };
    },
    await defWs(page),
  );
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.click('.blocklyContextMenu .blocklyMenuItem:has-text("Add a part…")');
  await page.waitForSelector('.dv-menu [role=menuitem]');
  const offered = await page.$$eval('.dv-menu [role=menuitem]', (bs) => bs.map((b) => b.textContent));
  assert.ok(offered.includes('a state: how it shows it is checked, selected …'), JSON.stringify(offered));
  // One of each: the find rule is there already, so it is not offered again; a state always is.
  assert.ok(!offered.includes('found on the page by'), JSON.stringify(offered));
  await page.click('.dv-menu [role=menuitem]:text-is("a state: how it shows it is checked, selected …")');
  await page.evaluate(
    (id) => {
      const ws = (window as any).Blockly.Workspace.getById(id);
      const parts = ws.getAllBlocks(false).filter((b: any) => b.type === 'pd_state');
      const fresh = parts.at(-1);
      fresh.setFieldValue('checked', 'K');
      fresh.getInputTargetBlock('Q').setFieldValue('.is-checked', 'TEXT');
      // And the type's own find rule's first test changes.
      let f = (window as any).pbBlocks.rootOf(ws).getInputTargetBlock('PARTS');
      while (f && f.type !== 'pd_find') f = f.getNextBlock();
      f.getInputTargetBlock('Q').getInputTargetBlock('X0').setFieldValue('.promo-card', 'TEXT');
    },
    await defWs(page),
  );
  await page.click('#def-save');
  await saved(page);
  let text = readFileSync(file, 'utf8');
  assert.match(text, /checked: css=\.is-checked/);
  assert.match(text, /query: css=\.promo-card AND NOT css=\.hidden/);
  // Everything else is as it was.
  assert.match(text, /selected: \.is-on/);
  assert.match(text, /lookTokens:\n\s+- deal/);
  // A verb line the grammar does not read: a warning on the line, and Save refuses it.
  await page.evaluate(
    (id) => {
      const ws = (window as any).Blockly.Workspace.getById(id);
      const line = ws.getAllBlocks(false).find((b: any) => b.type === 'pb_wayline');
      line.setFieldValue('wobble the thing about', 'S');
    },
    await defWs(page),
  );
  await page.waitForFunction(() => {
    const ws = (window as any).pbSelection.editors.get('definition').ws;
    const line = ws.getAllBlocks(false).find((b: any) => b.type === 'pb_wayline');
    const B = (window as any).Blockly;
    const icon = line.getIcon?.(B.icons?.IconType?.WARNING ?? 'warning');
    return /does not read/.test(icon?.getText?.() ?? line.warning?.getText?.() ?? '');
  });
  const before = readFileSync(file, 'utf8');
  await page.click('#def-save');
  await page.waitForFunction(() =>
    /the grammar does not read/.test(document.querySelector('#def-note')?.textContent ?? ''),
  );
  text = readFileSync(file, 'utf8');
  assert.equal(text, before);
});

test('a value type opens as blocks: a built-in one read only with its code parts, a variant of it saved', async (t) => {
  const { dir, page } = await open(t);
  writeFileSync(join(dir, 'valuetypes.selectors.yaml'), '');
  await page.evaluate(() => (window as any).pbDefEditor.openValueType('date'));
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.valueType === 'date');
  const st = await page.evaluate(() => (window as any).pbDefEditor.state());
  assert.equal(st.readOnly, true);
  for (const p of ['writing', 'member', 'reads', 'refuses'])
    assert.ok(st.parts.includes(p), `${p}: ${JSON.stringify(st)}`);
  assert.match(st.root, /in code \(PlayBlocks\): reading/);
  assert.match((await page.textContent('#def-own')) ?? '', /Make a variant of it/);
  await page.click('#def-own');
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.valueType === '(new)');
  await page.evaluate(() => {
    const ws = (window as any).pbSelection.editors.get('definition').ws;
    const root = (window as any).pbBlocks.rootOf(ws);
    root.setFieldValue('due-date', 'NAME');
    // The parent's writings are there to change: one is kept, written its own way.
    const [first, ...rest] = ws.getAllBlocks(false).filter((b: any) => b.type === 'pv_writing');
    first.setFieldValue('\\d{4}-\\d{2}-\\d{2}', 'V');
    for (const b of rest) b.dispose(true);
  });
  await page.click('#def-save');
  await saved(page);
  const yaml = readFileSync(join(dir, 'valuetypes.selectors.yaml'), 'utf8');
  assert.match(yaml, /due-date:\n\s+writings:\n\s+- \\d\{4\}-\\d\{2\}-\\d\{2\}\n\s+of: date/);
});
