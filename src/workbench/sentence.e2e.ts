// Steps as lines of phrase blocks (Dan, 2026-12-15): a line opens cut by the grammar's reading, a
// query with parts is one folded pill that a click opens in place, the claim of a check is its own
// dropdown, an if with nothing after it is a C with its colon and a "+ else" at its foot, a phrase
// dropped loose becomes a step, an edit saves only its own line, and the gallery plays an example.
// Real mouse clicks on the canvas, as a person makes them.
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

const SPEC = `import { pb, test } from 'playblocks';

test('t', async () => {
  await pb('if the "Extra" Text is visible then:', async () => {
    await pb('click the last "View" Button in the "Orders" Table');
  });
  await pb('ensure the "Name" Textbox is visible');
  await pb('ensure the "Name" Textbox "value" attribute is "Ada"');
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
    'ensure the "Name" Textbox "value" attribute is "Ada"',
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
  assert.match(text, /await pb\('ensure the "Name" Textbox "value" attribute is "Ada"'\);/);
  assert.deepEqual(errors, []);
});

test('a phrase dropped from the toolbox becomes a step; the gallery plays an example with a narrated log', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/a.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=tests/a.spec.ts`);
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  await page.waitForTimeout(400);
  // The toolbox is the profile editor's: its first block group holds the main pieces, each a real
  // block from a line the grammar reads; a click opens the group beside the canvas.
  await page.click('#itab-defs');
  await page.click('.pf-kind[data-kind="blocks"]');
  await page.click('.pf-cat[data-category="Build a step"]');
  await page.waitForTimeout(400);
  const flyoutIf = await page.evaluate(() => {
    const fly = (window as any).pbWorkspace.getFlyout().getWorkspace();
    const b = fly.getTopBlocks(true).find((x: any) => x.type === 'sb_if');
    const r = b.getSvgRoot().getBoundingClientRect();
    return { x: r.x + 22, y: r.y + r.height / 2, text: b.toString() };
  });
  assert.match(flyoutIf.text, /^if the "Total" Text is visible/);
  // Dropped on the empty canvas, it becomes a step line of its own (parked until moved into a test).
  await page.mouse.move(flyoutIf.x, flyoutIf.y);
  await page.mouse.down();
  // The group opens on the canvas's right edge: the canvas is to its left.
  await page.mouse.move(flyoutIf.x - 360, Math.min(flyoutIf.y + 120, 800), { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const after = await lines(page);
  assert.ok(after.includes('if the "Total" Text is visible then:'), JSON.stringify(after));

  // The gallery: examples open in the scratch area, never in the project; Run says what happened.
  await page.click('#gallery-open');
  await page.waitForSelector('#gallery-bar:not([hidden])');
  await page.getByRole('listitem').filter({ hasText: 'An if over nested steps (the colon)' }).click();
  await page.waitForTimeout(500);
  await page.click('#gallery-run');
  await page.waitForSelector('#gallery-log li.done', { timeout: 20000 });
  const log = await page.locator('#gallery-log li').allTextContents();
  assert.ok(
    log.some((l) => /the if did not hold/.test(l)),
    log.join('\n'),
  );
  assert.ok(
    log.some((l) => /the else ran/.test(l)),
    log.join('\n'),
  );
  assert.ok(
    log.some((l) => /log: the else ran/.test(l)),
    log.join('\n'),
  );
  assert.ok(!readFileSync(join(dir, 'tests/a.spec.ts'), 'utf8').includes('Goodbye'));
});
