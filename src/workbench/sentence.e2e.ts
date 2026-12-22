// Steps as lines of phrase blocks: a line opens cut by the grammar's reading, a query with parts is one
// folded pill that a click opens in place, the claim of a check is its own dropdown, an if with nothing
// after it is a C with its colon and a "+ else" at its foot, a phrase dropped loose becomes a step, an
// edit saves only its own line, and the gallery plays an example. Real mouse clicks on the canvas, as a
// person makes them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { clickMoved } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { pb, test } from 'playblocks';

test('t', async () => {
  await pb('if the "Extra" Text is visible then:', async () => {
    await pb('click the last "View" Button in the "Orders" Table');
  });
  await pb('ensure the "Name" Textbox is visible');
  await pb(\`ensure the "Name" Textbox's "value" attribute is "Ada"\`);
});
`;

const lines = (page: Page) =>
  page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_line')
      .map((b: any) => b.sentence_()),
  );
/** The middle of a block's drawing on the screen. */
const centre = async (page: Page, pick: string) => {
  const box = await page.evaluate((js) => {
    const b = new Function('ws', `return ${js}`)((window as any).pbWorkspace);
    const r = b.getSvgRoot().getBoundingClientRect();
    return { x: r.x + 12, y: r.y + r.height / 2 };
  }, pick);
  return box;
};

test('lines of phrase blocks: fold and open in place, the joint, the C and its else, save one line', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/a.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${wb.url}&file=tests/a.spec.ts`);
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  await page.waitForTimeout(400);

  // Each sentence is one line, and the line's blocks give its text back exactly.
  assert.deepEqual(await lines(page), [
    'if the "Extra" Text is visible then:',
    'click the last "View" Button in the "Orders" Table',
    'ensure the "Name" Textbox is visible',
    `ensure the "Name" Textbox's "value" attribute is "Ada"`,
  ]);
  // The if line is a C with the step nested in it and a "+ else" at its foot.
  const ifLine = `ws.getAllBlocks(true).find((b) => b.type === 'pb_line' && /^if/.test(b.sentence_()))`;
  const shape = await page.evaluate((js) => {
    const b = new Function('ws', `return ${js}`)((window as any).pbWorkspace);
    return {
      nested: !!b.getInputTargetBlock('THEN'),
      ghost: !!b.getInput('GHOST'),
      first: b.getInputTargetBlock('P0').type,
    };
  }, ifLine);
  assert.deepEqual(shape, { nested: true, ghost: true, first: 'sb_if' });

  // A query with a part clipped on is folded into one pill; a click opens it in place.
  const folded = `ws.getAllBlocks(true).find((b) => b.type === 'sb_query' && b.filters_.length)`;
  assert.equal(
    await page.evaluate(
      (js) => new Function('ws', `return ${js}`)((window as any).pbWorkspace).isCollapsed(),
      folded,
    ),
    true,
  );
  const at = await centre(page, folded);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(300);
  assert.equal(
    await page.evaluate(
      (js) => new Function('ws', `return ${js}`)((window as any).pbWorkspace).isCollapsed(),
      folded,
    ),
    false,
  );

  // The word of a part, and the menu that clips a new part on, offer the grammar's filter words (its
  // claim verbs in their filter form, its relations) and no word of their own.
  const partWords = await page.evaluate((js) => {
    const b = new Function('ws', `return ${js}`)((window as any).pbWorkspace);
    const field = b.getField('FW0');
    (window as any).Blockly.ContextMenuRegistry.registry.getItem('sb_q_filter').callback({ block: b });
    const menu = [...document.querySelectorAll('.sb-menu button')].map((x) => x.textContent);
    document.querySelector('.sb-menu')?.remove();
    return {
      now: field.getValue(),
      field: field
        .getOptions(false)
        .map((o: string[]) => o[1].trim())
        .filter((w: string) => !w.startsWith('\u0000')),
      menu,
    };
  }, folded);
  assert.equal(partWords.now, ' in ');
  const schema = await page.evaluate(() => (window as any).pbSchema);
  const filters = [
    ...schema.grammar.claimverb.map((w: string) => schema.forms[w].filter),
    ...schema.grammar.relation,
  ] as string[];
  assert.deepEqual([...partWords.field].sort(), [...filters].sort());
  // What the grammar reads at this place comes first, the rest under "not here".
  // A thing is found by its members too (`whose label is …`): each a type has, served by the program.
  const whose = (schema.whose as string[]).map((m) => `whose ${m} is …`);
  assert.deepEqual([...partWords.menu].sort(), [...filters.map((w) => `${w} …`), ...whose].sort());
  assert.deepEqual(partWords.menu.slice(0, 3), ['containing …', 'overlapping …', 'with …']);
  for (const m of ['label', 'name', 'error', 'options']) assert.ok(schema.whose.includes(m), m);
  assert.ok(!schema.whose.includes('attribute'), 'a member with a name in front is no offer');
  for (const w of ['with', 'containing', 'in', 'near']) assert.ok(filters.includes(w), w);
  assert.ok(!filters.includes('without'));

  // The "+ else" at the foot of the C adds an else line beneath it.
  const ghost = await page.evaluate((js) => {
    const b = new Function('ws', `return ${js}`)((window as any).pbWorkspace);
    const r = b.getField('GHOSTELSE').getSvgRoot().getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, ifLine);
  await page.mouse.click(ghost.x, ghost.y);
  await page.waitForTimeout(400);
  assert.deepEqual((await lines(page)).slice(0, 3), [
    'if the "Extra" Text is visible then:',
    'click the last "View" Button in the "Orders" Table',
    'else:',
  ]);

  // The claim of a check is its own dropdown, with the grammar's claims; a new one changes that line only.
  const joint = `ws.getAllBlocks(true).find((b) => b.type === 'sb_check')`;
  await page.evaluate((js) => {
    const b = new Function('ws', `return ${js}`)((window as any).pbWorkspace);
    const i = b.tpl_.findIndex((x: any) => x.joint);
    b.getField(`W${i}`).setValue(' is hidden');
  }, joint);
  await page.waitForTimeout(200);
  assert.ok((await lines(page)).includes('ensure the "Name" Textbox is hidden'));

  // A step that reaches under the hood is outlined and says why.
  const hood = await page.evaluate(() =>
    [...document.querySelectorAll('[data-pb-hood]')].map((g) => g.getAttribute('data-pb-hood')),
  );
  assert.ok(
    hood.some((h) => /attribute/.test(String(h))),
    JSON.stringify(hood),
  );

  // Save: the edited lines are written; the rest of the file stays as it was.
  await page.click('#save');
  await page.waitForTimeout(600);
  const text = readFileSync(join(dir, 'tests/a.spec.ts'), 'utf8');
  assert.match(text, /await pb\('ensure the "Name" Textbox is hidden'\);/);
  assert.match(text, /await pb\('else:'/);
  assert.match(text, /await pb\('click the last "View" Button in the "Orders" Table'\);/);
  assert.match(text, /await pb\(`ensure the "Name" Textbox's "value" attribute is "Ada"`\);/);
  assert.deepEqual(errors, []);
});

test("a phrase dropped from the profile's tree becomes a step; the gallery plays an example with a narrated log", async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/a.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=tests/a.spec.ts`);
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  await page.waitForTimeout(400);
  // The blocks are the profile's tree, each drawn as its block in the group where a step uses it;
  // dragged in, a phrase starts from a line the grammar reads.
  await page.click('#profile-editor [data-branch="g:Conditions, groups and flows"] > .pf-twisty');
  const leaf = '#profile-editor [data-block="sb_if"]';
  await page.waitForSelector(leaf);
  // Dropped on the empty canvas, it becomes a step line of its own (parked until moved into a test).
  const box = (await page.locator('#blockly').boundingBox())!;
  await page.dragAndDrop(leaf, '#blockly', {
    targetPosition: { x: box.width - 260, y: Math.min(box.height - 80, 520) },
  });
  await page.waitForTimeout(500);
  const after = await lines(page);
  assert.ok(after.includes('if the "Total" Text is visible then:'), JSON.stringify(after));

  // The gallery (Help ▸ Examples gallery): the grammar's own sentence forms open in the scratch
  // area, never in the project; Run plays one on the page open and says what happened.
  await clickMoved(page, '#help-gallery');
  await page.waitForSelector('#gallery-bar:not([hidden])');
  await page
    .locator('#gallery-list button')
    .filter({ hasText: /^if the "Save" Button is visible then click it$/ })
    .click();
  await page.waitForTimeout(500);
  await page.click('#gallery-run');
  await page.waitForSelector('#gallery-log li.done', { timeout: 20000 });
  const log = await page.locator('#gallery-log li').allTextContents();
  assert.ok(
    log.some((l) => /the if did not hold/.test(l)),
    log.join('\n'),
  );
  assert.ok(!log.some((l) => /failed/.test(l)), log.join('\n'));
  // The blocks show it: the if's own answer, and what it passed over is faded.
  await page.waitForSelector('.sb-badge-not', { state: 'attached', timeout: 5000 });
  assert.equal(await page.locator('g.sb-ph-skipped').count(), 1);
  assert.ok(!readFileSync(join(dir, 'tests/a.spec.ts'), 'utf8').includes('"Save" Button is visible'));
});
