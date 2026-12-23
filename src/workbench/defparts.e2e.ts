// Definitions as blocks: an element type opens with one block per part it has; a part is added from the
// right-click menu and its queries are query blocks; Save writes the whole definition, an untouched
// part byte for byte; a verb line the grammar does not read is refused. A type that is refused stops
// no other. A value type opens the same
// way, its code parts listed read only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

// Written by hand, with what the writer would lay out another way.
const CARD = `// A card of the shop's.
import { define } from 'playblocks';

export default define('element type', 'Promo Card', {
  about: 'A card that offers a deal.',
  query: 'css=.promo AND NOT css=.hidden', // the hidden ones are kept for later
  aliases: ['Offer'],
  states: { selected: '.is-on', disabled: 'builtin:disabled' },
  words: { contains: 'css=[data-title*="$words"]' },
  of: { Label: 'builtin:label' },
  relations: { near: '400', in: 'opens' },
  verbs: { click: 'hover over it\\nclick it' },
  members: {
    status: 'css=.status',
    owner: { read: 'attribute:data-owner', kind: 'email', cause: 'nobody took it yet' },
  },
  value: 'attribute:data-value',
  lookTokens: ['deal'],
  variants: [{ name: 'wide', query: 'css=.promo.wide', when: 'css=.grid' }],
});

const later = 'nothing reads this';

parked({ plural: 'Promos' });
`;
const CARD_FILE = 'profiles/default/element-types/promo-card.ts';

async function open(t: TestContext, card = CARD, more?: (dir: string) => void) {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'tests/a.spec.ts':
      "import { pb, test } from 'playblocks';\n\ntest('one', async () => {\n  await pb('click the \"Save\" Button');\n});\n",
    [CARD_FILE]: card,
  });
  more?.(dir);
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
  const file = join(dir, CARD_FILE);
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
    'member',
    'member',
    'value',
    'lookToken',
  ]);
  // A part parked in the file lies loose; what stands beside the definition is shown at its foot.
  assert.equal(st.parked, 1);
  const beside = await page.evaluate(
    (id) => {
      const all = (window as any).Blockly.Workspace.getById(id).getAllBlocks(false);
      return all.filter((b: any) => b.type === 'pb_beside').map((b: any) => b.toString());
    },
    await defWs(page),
  );
  assert.match(String(beside), /line 22 const later = 'nothing reads this';/);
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
  // A member says its name, how it is read as query blocks, and the kind of value it is.
  const members = await page.evaluate(
    (id) =>
      (window as any).Blockly.Workspace.getById(id)
        .getAllBlocks(true)
        .filter((b: any) => b.type === 'pd_member')
        .map((b: any) => {
          const q = b.getInputTargetBlock('Q');
          return [
            b.getFieldValue('K'),
            q.getFieldValue('KIND'),
            q.getFieldValue('TEXT'),
            b.getFieldValue('M_kind'),
          ];
        }),
    await defWs(page),
  );
  assert.deepEqual(members, [
    ['status', 'css', '.status', ''],
    ['owner', 'desc', 'attribute:data-owner', 'email'],
  ]);
  await page.click('#def-save');
  await saved(page);
  assert.equal(readFileSync(file, 'utf8'), CARD);
});

test('a part added from the right-click menu, and a query changed in its blocks, are saved; a verb line that does not read is refused', async (t) => {
  const { dir, page } = await open(t);
  const file = join(dir, CARD_FILE);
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
  const { parts } = readDefinitionFile(file)!;
  assert.equal(parts.query, 'css=.promo-card AND NOT css=.hidden');
  assert.deepEqual(parts.states, {
    selected: '.is-on',
    disabled: 'builtin:disabled',
    checked: 'css=.is-checked',
  });
  // Everything else is as it was.
  assert.match(text, /^\/\/ A card of the shop's\.\n/);
  assert.match(text, /\n {2}relations: \{ near: '400', in: 'opens' \},\n/);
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

test('a type that is refused leaves the others open; it opens as written, and is mended there with a new variant', async (t) => {
  const { dir, page } = await open(
    t,
    `import { define } from 'playblocks';

export default define('element type', 'Promo Card', {
  query: 'css=.promo',
  variants: [{ name: 'wide', find: 'css=.promo.wide' }],
});
`,
    (at) => defineIn(at, 'element type', 'Good Card', { query: 'css=.good' }),
  );
  const file = join(dir, CARD_FILE);
  const text = (id: string) => page.textContent(id);
  const opened = (name: string) =>
    page.evaluate((n) => (window as any).pbDefEditor.open(n), name) as Promise<{ parts: string[] } | null>;
  // Said as the Workbench opens, with every block of the grammar there.
  assert.match((await text('#status')) ?? '', /variant wide has "find", which is no part of a variant/);
  assert.deepEqual((await opened('Good Card'))?.parts, ['find']);
  assert.ok((await opened('Button'))?.parts.includes('about'));
  assert.equal(await text('#def-note'), '');
  // One that is not there at all: its tab says so, holds nothing of the one before and saves nothing.
  assert.equal(await opened('No Such Card'), null);
  assert.match((await text('#def-note')) ?? '', /no element type "No Such Card"/);
  assert.ok(await page.isDisabled('#def-save'));
  assert.equal(await page.evaluate(() => (window as any).pbDefEditor.state()), null);
  // The refused one: as it is written, with why.
  assert.deepEqual((await opened('Promo Card'))?.parts, ['find']);
  assert.match((await text('#def-note')) ?? '', /variant wide has "find"/);
  await page.evaluate(() => {
    const w = window as any;
    const ws = w.pbSelection.editors.get('definition').ws;
    // The part that is none, out; the variant with it, too; and a new one the editor makes.
    const wide = ws.getAllBlocks(false).find((b: any) => b.type === 'pb_variant');
    if (wide.getInputTargetBlock('PARTS').type !== 'pd_kept') throw new Error('the odd part is not kept');
    wide.dispose(true);
    w.pbDefEditor.addVariant(w.pbBlocks.rootOf(ws));
    const made = ws.getAllBlocks(false).find((b: any) => b.type === 'pb_variant');
    made.setFieldValue('wide', 'NAME');
    const q = made.getInputTargetBlock('PARTS').getInputTargetBlock('Q');
    q.setFieldValue('css', 'KIND');
    q.setFieldValue('.promo.wide', 'TEXT');
  });
  await page.click('#def-save');
  await saved(page);
  assert.deepEqual(readDefinitionFile(file)?.parts, {
    query: 'css=.promo',
    variants: [{ name: 'wide', query: 'css=.promo.wide' }],
  });
});

test('a value type opens as blocks: a built-in one read only with its code parts, a variant of it saved', async (t) => {
  const { dir, page } = await open(t);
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
    // A named group of its writing is a member of its own.
    first.setFieldValue('(?<yr>\\d{4})-\\d{2}-\\d{2}', 'V');
    (window as any).pbDefEditor.addPart(root);
  });
  await page.click('.dv-menu [role=menuitem]:text-is("a member: a part of the value, by name")');
  await page.evaluate(() => {
    const ws = (window as any).pbSelection.editors.get('definition').ws;
    const m = ws.getAllBlocks(false).find((b: any) => b.type === 'pv_member');
    m.setFieldValue('yr', 'K');
    m.setFieldValue('integer', 'M_kind');
  });
  await page.click('#def-save');
  await saved(page);
  const { parts } = readDefinitionFile(join(dir, 'profiles/default/value-types/due-date.ts'))!;
  assert.deepEqual(parts.writings, ['(?<yr>\\d{4})-\\d{2}-\\d{2}']);
  assert.equal(parts.of, 'date');
  assert.deepEqual(parts.members, { yr: 'integer' });
});
