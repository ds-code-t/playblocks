// Every work area has one root block that says what it holds, always there, never deleted; a block
// left loose beside it is parked: kept in the file at its top level inside parked(...), drawn greyed,
// never run and never a test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { parked, pb, test } from 'playblocks';

test('one', async () => {
  await pb('click the "A" Button');
  await pb('click the "B" Button');
});

parked(async () => {
  await pb('click the "Later" Button');
  test('not a test', async () => {});
});

test('two', async () => {
  await pb('click the "C" Button');
});
`;

const CARD = { query: 'css=.card', plural: 'Cards', variants: [{ name: 'plain', query: 'css=.plain' }] };

/** The canvas as the person sees it: the root, its kind, and each loose stack with whether it is greyed. */
const canvas = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    const ws = w.pbWorkspace;
    const B = w.pbBlocks;
    const root = B.rootOf(ws);
    return {
      root: root && [
        root.type,
        root.getFieldValue('TITLE') ?? root.getFieldValue('LABEL'),
        root.isDeletable(),
      ],
      loose: B.looseOf(ws).map((t: any) => [
        t.toString(),
        t.getSvgRoot().classList.contains('pb-parked'),
        w.pbStylesOf(t).includes('parked'),
      ]),
    };
  });

/** Wait for the status line to match, and say what it holds when it does not. */
async function statusMatches(page: Page, re: RegExp) {
  await page
    .waitForFunction(
      (src) => new RegExp(src).test(document.querySelector('#status')?.textContent ?? ''),
      re.source,
      {
        timeout: 15000,
      },
    )
    .catch(async () => {
      throw new Error(`status: ${await page.textContent('#status')}`);
    });
}

test('the root block of each work area, and loose blocks parked in the file', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'tests/m.spec.ts': SPEC,
  });
  const card = defineIn(dir, 'element type', 'Card', CARD);
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, any>;
  };
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="tests/m.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/m.spec.ts"]');

  // The test is the root; the file's parked block lies loose beside it, greyed; it is never a test.
  await page.waitForFunction(
    () => (window as any).pbBlocks.looseOf((window as any).pbWorkspace).length === 1,
  );
  let c = await canvas(page);
  assert.deepEqual(c.root, ['pb_test', 'one', false]);
  assert.equal(c.loose.length, 1);
  assert.match(c.loose[0][0], /Later/);
  assert.deepEqual(c.loose[0].slice(1), [true, true]);
  // Each test is a tab of its own; the one open is "one".
  const tests = await page.evaluate(() =>
    (window as any).pbTestView.tests((window as any).pbApp.currentModel()).map((x: any) => x.label),
  );
  assert.deepEqual(tests, ['one', 'two']);
  assert.match((await page.getAttribute('#tabs [aria-selected="true"]', 'data-tab')) ?? '', /#one$/);
  let st = await agent('wb.state');
  assert.deepEqual(st.root, { kind: 'test', title: 'one', label: 'one' });
  assert.equal(st.parked.length, 1);
  // The root cannot be deleted, not even by the Delete key.
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    (window as any).pbBlocks.rootOf(ws).select();
  });
  await page.keyboard.press('Delete');
  assert.deepEqual((await canvas(page)).root, ['pb_test', 'one', false]);

  // A step taken out of the test and left loose is parked; saving keeps it in the file.
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const b = ws.getAllBlocks(true).find((x: any) => x.type === 'pb_line' && /"B"/.test(x.toString()));
    b.unplug(true);
    b.moveBy(600, 300);
  });
  await page.waitForFunction(() => {
    const loose = (window as any).pbBlocks.looseOf((window as any).pbWorkspace);
    return loose.length === 2 && loose.every((x: any) => x.getSvgRoot().classList.contains('pb-parked'));
  });
  c = await canvas(page);
  assert.ok(
    c.loose.every((l: unknown[]) => l[1] && l[2]),
    'both loose stacks are greyed',
  );
  await page.click('#save');
  await statusMatches(page, /^Saved/);
  let text = readFileSync(join(dir, 'tests', 'm.spec.ts'), 'utf8');
  assert.equal(
    text,
    `${SPEC.replace(`  await pb('click the "B" Button');\n`, '')}parked(async () => {\n  await pb('click the "B" Button');\n});\n`,
    'the step is parked at the end of the file; the rest is as it was',
  );

  // Every view of the file shows its parked blocks; the setup view's root is the file.
  await agent('wb.open', 'tests/m.spec.ts', '--test', 'two');
  c = await canvas(page);
  assert.deepEqual(c.root, ['pb_test', 'two', false]);
  assert.equal(c.loose.length, 2);
  await agent('wb.open', 'tests/m.spec.ts', '--test', 'setup');
  c = await canvas(page);
  assert.deepEqual(c.root, ['pb_file', 'File setup · tests/m.spec.ts', false]);
  assert.equal(c.loose.length, 2);
  st = await agent('wb.state');
  assert.deepEqual(st.root, { kind: 'file setup', file: 'tests/m.spec.ts' });
  // Saving the setup view unchanged writes the file as it was.
  await page.click('#save');
  await statusMatches(page, /No changes|^Saved/);
  assert.equal(readFileSync(join(dir, 'tests', 'm.spec.ts'), 'utf8'), text);

  // Dragged back into the root, a parked step is used again and its parked(...) is gone.
  await agent('wb.open', 'tests/m.spec.ts', '--test', 'one');
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const B = (window as any).pbBlocks;
    const loose = B.looseOf(ws).find((x: any) => /"B"/.test(x.toString()));
    let last = B.rootOf(ws).getInputTargetBlock('BODY');
    while (last.getNextBlock()) last = last.getNextBlock();
    last.nextConnection.connect(loose.previousConnection);
  });
  await page.click('#save');
  await statusMatches(page, /^Saved/);
  text = readFileSync(join(dir, 'tests', 'm.spec.ts'), 'utf8');
  assert.equal(text, SPEC, 'back as it was');

  // A thing dragged off its slot and dropped on the empty canvas goes back to its slot.
  const pillBox = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const pill = ws
      .getAllBlocks(true)
      .find((x: any) => x.type === 'sb_query' && x.getParent()?.type === 'sb_do' && /"A"/.test(x.toString()));
    const r = pill.getSvgRoot().getBoundingClientRect();
    return { id: pill.id, parent: pill.getParent().id, x: r.x + 6, y: r.y + r.height / 2 };
  });
  await page.mouse.move(pillBox.x, pillBox.y);
  await page.mouse.down();
  await page.mouse.move(pillBox.x + 60, pillBox.y + 200, { steps: 8 });
  await page.mouse.move(pillBox.x + 120, pillBox.y + 400, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(
    (p) => (window as any).pbWorkspace.getBlockById(p.id)?.getParent()?.id === p.parent,
    pillBox,
  );
  assert.equal((await canvas(page)).loose.length, 1, 'only the file parked block lies loose');

  // An element type's root is the type; a variant left loose is kept with it, never used (parked).
  const opened = await page.evaluate(() => (window as any).pbDefEditor.open('Card').then((x: any) => x));
  assert.equal(opened.type.toLowerCase(), 'card', JSON.stringify(opened));
  const def = await page.evaluate(() => {
    const w = window as any;
    const ws = w.pbSelection.editors.get('definition').ws;
    const root = w.pbBlocks.rootOf(ws);
    const v = root.getInputTargetBlock('VARIANTS');
    v.unplug(true);
    v.moveBy(500, 0);
    return [root.type, root.isDeletable()];
  });
  assert.deepEqual(def, ['pb_typedef', false]);
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.parked === 1);
  await page.click('#def-save');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('#def-note')?.textContent ?? ''));
  // A parked variant keeps the key its find rule was written under, and lies in a parked(...) of the file.
  const { parts, parked } = readDefinitionFile(card)!;
  assert.deepEqual(parts, { query: 'css=.card', plural: 'Cards' });
  assert.deepEqual(parked, [{ variants: [{ name: 'plain', query: 'css=.plain' }] }]);
  const shown = await agent('categories.show', 'Card');
  assert.equal(shown.variants, undefined, 'a parked variant is never read as one');
  assert.deepEqual(shown.parked, [{ name: 'plain', query: 'css=.plain' }]);
  // Opened again, it lies loose beside the type, greyed.
  await page.evaluate(() => (window as any).pbDefEditor.open('Card'));
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.parked === 1);

  // A profile's collection: its root says whose it is; a line per kind.
  await page.evaluate(() =>
    (window as any).pbDefEditor.openCollection({ pointer: 'project', kind: 'profile', name: 'The project' }),
  );
  const coll = await page.evaluate(() => (window as any).pbDefEditor.state());
  assert.equal(coll.collection, 'project');
  assert.match(coll.root, /^Profile The project: \d+ kinds?/);
  assert.ok(coll.entries >= 1);

  // The scratch area's root holds what is tried; clearing keeps it.
  await page.evaluate(() => (window as any).pbScratch.open());
  const scratch = await page.evaluate(() => {
    const w = window as any;
    w.pbScratch.clear();
    const ws = w.pbScratch.ws();
    const root = w.pbBlocks.rootOf(ws);
    return [root.type, root.getFieldValue('LABEL'), root.isDeletable()];
  });
  assert.deepEqual(scratch, ['pb_holder', 'Scratch area · not saved', false]);
});
