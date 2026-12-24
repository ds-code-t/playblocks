// A custom step in the Workbench: typed in the picker and in no profile yet, it is written in the editor of
// definitions, its words and slots taken from what was typed; the picker lists it after that, and a step that
// writes it is drawn from its words, a field for each slot. Its definition opens from the step, and one that a
// profile has from above is edited where it is or as a copy, by the one question.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { codeText } from '../registry/index.ts';
import { clickMoved } from './e2ereveal.ts';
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

test('the orders of today', async () => {
  await pb('click the "Save" Button');
});
`;

async function open(t: TestContext, files: Record<string, string>) {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', ...files });
  const start = async () => {
    const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
    t.after(() => wb.stop());
    const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    t.after(() => page.close());
    page.on('pageerror', (e) => assert.fail(e.message));
    await page.goto(`${wb.url}&file=a.spec.ts`);
    await page.waitForSelector('body[data-opened="a.spec.ts"]');
    return page;
  };
  return { dir, start };
}
/** Open the picker on the step that begins so, and type in it. */
async function pick(page: Page, after: string, typed?: string) {
  await page.evaluate((s) => {
    const w = window as any;
    const step = w.pbWorkspace.getAllBlocks(true).find((x: any) => x.sentence_?.().startsWith(s));
    w.Blockly.getFocusManager().focusNode(step);
  }, after);
  await page.keyboard.press('/');
  await page.waitForSelector('#picker[open]');
  if (typed !== undefined) await page.fill('#picker-q', typed);
}
const offered = (page: Page) =>
  page.locator('#picker-list li:has(.group:text-is("Custom step"))').allTextContents();
/** The definition in the editor: its name as its block has it, and what a part of it says, or is given. */
const part = (page: Page, key: string, say?: string) =>
  page.evaluate(
    ([k, v]) => {
      const w = window as any;
      const ws = w.pbSelection.editors.get('definition').ws;
      const root = w.pbBlocks.rootOf(ws);
      const p = w.pbBlocks.ENTRY_PARTS['custom step'].find((x: any) => x.key === k);
      const b = p ? ws.getAllBlocks(false).find((x: any) => x.type === p.block) : root;
      const field = p ? 'V' : 'KEY';
      if (v !== undefined) b.setFieldValue(v, field);
      return b.getFieldValue(field) as string;
    },
    [key, say] as const,
  );
const inEditor = (page: Page, name: string) =>
  page.waitForFunction((n) => (window as any).pbDefEditor.state()?.entry === n, name);
const steps = (page: Page) =>
  page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_line')
      .map((b: any) => b.sentence_()),
  );

test('one is made from what was typed, placed with a field for each slot, and edited', async (t) => {
  const { dir, start } = await open(t, { 'a.spec.ts': SPEC });
  const page = await start();
  // A value in parentheses begins no custom step.
  await pick(page, 'click the "Save"', `enter '(555) 123-4567' into the "Phone" Textbox`);
  await page.waitForSelector('#picker-list li:has-text("Reads as")');
  assert.equal(await page.locator('#picker-define button').count(), 0);
  // None fits: it offers to define the one typed.
  const typed = `'(mark (the "Case 1" Row) as (late))'`;
  await page.fill('#picker-q', typed);
  await page.click('#picker-define button:has-text("mark (row: Row) as (late: data)")');
  await inEditor(page, 'mark (row: Row) as (late: data)');
  assert.equal(await part(page, 'run'), 'async ({ row, late }) => {\n    \n  }');
  // Its words are typed on its block; the code not written yet is given the slots they name.
  await part(page, 'its words', 'mark (row: Row) as (state: late/paid)');
  await page.waitForFunction(() =>
    (window as any).pbSelection.editors
      .get('definition')
      .ws.getAllBlocks(false)
      .some((b: any) => /\{ row, state \}/.test(b.getFieldValue('V'))),
  );
  await part(page, 'about', 'Marks an order');
  await part(
    page,
    'run',
    'async ({ state }) => {\n    await pb(`click the "${state}" Button in {{row}}`);\n  }',
  );
  await page.click('#def-save');
  await inEditor(page, 'mark (row: Row) as (state: late/paid)');
  const file = join(dir, 'profiles/default/custom-steps/mark-row-row-as-state-late-paid.ts');
  assert.deepEqual(readDefinitionFile(file)?.parts.about, 'Marks an order');
  assert.match(readFileSync(file, 'utf8'), /^import \{ define, pb \} from 'playblocks';/);

  // Back in the test the picker opens with what was typed, and reads it now.
  await page.click('#tabs [data-kind="test"]');
  await page.waitForSelector('#def-editor:not(.on)', { state: 'hidden' });
  await pick(page, 'click the "Save"');
  await page.waitForSelector('#picker-list li:has-text("Reads as")');
  assert.equal(await page.inputValue('#picker-q'), typed);
  assert.equal(await page.locator('#picker-define button').count(), 0);
  // The steps in force are listed by the words typed so far, whatever is in their slots.
  await page.fill('#picker-q', `'(mark (the "B" Row) as`);
  assert.equal((await offered(page)).length, 1);
  await page.fill('#picker-q', `'(mork`);
  assert.equal((await offered(page)).length, 0);
  await page.fill('#picker-q', typed);
  await page.waitForSelector('#picker-list li:has-text("Reads as")');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() =>
    (window as any).pbWorkspace.getAllBlocks(true).some((b: any) => b.custom_),
  );
  assert.deepEqual(await steps(page), ['click the "Save" Button', typed]);
  const drawn = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.custom_);
    const slots = b.inputList.map((i: any) => i.connection?.targetBlock()).filter(Boolean);
    // Its own words are no menu of verbs.
    const words = b.getField('W0');
    slots[1].setFieldValue('paid', 'V');
    return { slots: slots.map((s: any) => s.type), menu: typeof words.getOptions };
  });
  assert.deepEqual(drawn, { slots: ['sb_query', 'sb_value'], menu: 'undefined' });
  await clickMoved(page, '#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent!));
  const written = readFileSync(join(dir, 'a.spec.ts'), 'utf8');
  assert.ok(written.includes(`  await pb(\`'(mark (the "Case 1" Row) as (paid))'\`);`), written);

  // A new one with the words of one that is there, its slots called otherwise, does not write over it.
  const kept = readFileSync(file, 'utf8');
  await pick(page, 'click the "Save"', `'(`);
  await page.click('#picker-define button:has-text("New custom step")');
  await page.waitForFunction(
    () => (window as any).pbDefEditor.state()?.entry !== 'mark (row: Row) as (state: late/paid)',
  );
  await part(page, 'its words', 'mark (order: Row) as (how: data)');
  await part(page, 'about', 'Another');
  await part(page, 'run', 'async () => {}');
  await page.click('#def-save');
  await page.waitForFunction(() =>
    /There is one already/.test(document.querySelector('#def-note')!.textContent!),
  );
  assert.equal(readFileSync(file, 'utf8'), kept);
  assert.deepEqual(readdirSync(join(dir, 'profiles/default/custom-steps')), [basename(file)]);
});

test('it is a custom step still when another test of the file was shown', async (t) => {
  const line = `'(tidy (the "A" Row))'`;
  const { dir, start } = await open(t, {
    'a.spec.ts': `${SPEC.replace(`'click the "Save" Button'`, () => `\`${line}, then log "tidied"\``)}
test('the next one', async () => {
  await pb('click the "Next" Button');
});
`,
  });
  defineIn(dir, 'custom step', 'tidy (order: Row)', { about: 'Tidies', run: codeText('async () => {}') });
  const page = await start();
  /** What its line says of itself: its words' field, what its menu opens, the quiet look of its log. */
  const drawn = () =>
    page.evaluate(() => {
      const w = window as any;
      const [b, log] = w.pbWorkspace.getAllBlocks(true).filter((x: any) => x.type === 'sb_do');
      const { preconditionFn } = w.Blockly.ContextMenuRegistry.registry.getItem('sb_ph_custom');
      return [typeof b.getField('W0').getOptions, preconditionFn({ block: b }), log.look_?.quiet];
    });
  assert.deepEqual(await drawn(), ['undefined', 'enabled', true]);
  await page.evaluate(() => (window as any).pbSwitchTest('the next one'));
  await page.evaluate(() => (window as any).pbSwitchTest('the orders of today'));
  assert.deepEqual(await drawn(), ['undefined', 'enabled', true]);
});

test('its definition opens from the step; one from above is edited in place or as a copy', async (t) => {
  const line = `'(tidy (the "A" Row))'`;
  const { dir, start } = await open(t, {
    'a.spec.ts': `import { pb, profile, test } from 'playblocks';

test('the orders of today', async () => {
  profile('Shop');
  await pb(\`${line}\`);
});
`,
  });
  const name = 'tidy (order: Row)';
  defineIn(dir, 'custom step', name, {
    about: 'Tidies',
    example: `'(tidy (the 1st Row))'`,
    run: codeText('async () => {}'),
  });
  defineIn(dir, 'state', 'archived', { about: 'Moved to the archive.' }, 'Shop');
  const page = await start();
  await page.evaluate(() => {
    const w = window as any;
    const b = w.pbWorkspace.getAllBlocks(true).find((x: any) => x.custom_);
    w.Blockly.ContextMenuRegistry.registry.getItem('sb_ph_custom').callback({ block: b });
  });
  await inEditor(page, name);
  assert.equal(await page.textContent('#def-where'), 'inherited from Project: read only here');
  await page.click('#def-own');
  const ask = page.locator('#def-editor .inline-bar');
  assert.match((await ask.textContent()) ?? '', /Used in 1 place\..*or make a copy in Shop\?/);
  await ask.locator('button[data-choice="copy"]').click();
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.profile === 'Shop');
  assert.equal(
    readDefinitionFile(join(dir, 'profiles/Shop/custom-steps/tidy-order-row.ts'))?.parts.about,
    'Tidies',
  );
});

test('a step under a named profile is read, listed and typed with the words of that profile', async (t) => {
  const { dir, start } = await open(t, {
    'a.spec.ts': `import { pb, profile, test } from 'playblocks';

test('the orders of today', async () => {
  profile('Shop');
  await pb('ensure the "Ada" Row is archived');
  await pb(\`'(ship (the "Ada" Row) by (express))'\`);
  await pb('enter \\'555\\' into the "Phone" Textbox');
});

test('another', async () => {
  await pb('ensure the "Ada" Row is archived');
});
`,
  });
  defineIn(dir, 'state', 'archived', { about: 'Moved.', meaning: { shows: '.archived' } }, 'Shop');
  defineIn(
    dir,
    'custom step',
    'ship (order: Row) by (speed: data)',
    { example: `'(ship (the 1st Row) by (express))'`, run: codeText('async () => {}') },
    'Shop',
  );
  const page = await start();
  /** The steps of the open test that are drawn, and those kept as text. */
  const kinds = () =>
    page.evaluate(() =>
      (window as any).pbWorkspace
        .getAllBlocks(true)
        .filter((b: any) => ['pb_line', 'pb_step'].includes(b.type))
        .map((b: any) => b.type),
    );
  assert.deepEqual(await kinds(), ['pb_line', 'pb_line', 'pb_line']);
  await pick(page, 'ensure the "Ada"', `'(ship (the "Bo" Row) by (post))'`);
  await page.waitForSelector('#picker-list li:has-text("Reads as")');
  assert.equal((await offered(page)).length, 1);
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => (window as any).pbWorkspace.getAllBlocks(true).filter((b: any) => b.custom_).length === 2,
  );
  assert.deepEqual(await kinds(), ['pb_line', 'pb_line', 'pb_line', 'pb_line']);
  // What is typed in a field stands in the quotes it reads with.
  const type = async (now: string, text: string) => {
    const at = await page.evaluateHandle(
      (v) =>
        (window as any).pbWorkspace
          .getAllBlocks(true)
          .filter((b: any) => b.type === 'sb_value')
          .flatMap((b: any) => b.inputList.flatMap((i: any) => i.fieldRow))
          .find((f: any) => f.getValue() === v)
          .getSvgRoot(),
      now,
    );
    await at.asElement()!.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
  };
  await type('express', 'On hold');
  await type('555', '(555)');
  await page.waitForFunction(() =>
    (window as any).pbWorkspace.getAllBlocks(true).some((b: any) => /"\(555\)"/.test(b.sentence_?.() ?? '')),
  );
  assert.deepEqual(await steps(page), [
    'ensure the "Ada" Row is archived',
    `'(ship (the "Bo" Row) by (post))'`,
    `'(ship (the "Ada" Row) by ("On hold"))'`,
    'enter "(555)" into the "Phone" Textbox',
  ]);
  // The other test is the project's, which has no such word.
  const [model] = (await main(['spec.open', 'a.spec.ts'], { out: () => {}, cwd: dir, env: {} })).items as [
    { blocks: { kind: string; body: { invalid?: string }[] }[] },
  ];
  const tests = model.blocks.filter((b) => b.kind === 'test');
  assert.deepEqual(
    tests.map((b) => b.body.filter((x) => x.invalid).length),
    [0, 1],
  );
});

/** A state of Shop's, and one of Pega's, each a word that the project does not know. */
const SHOPS = `ensure the "Ada" Row is archived`;
const PEGAS = `ensure the "Ada" Row is dear`;

test('a step is under the profile that the file names for it, whichever way it does', async (t) => {
  const { dir, start } = await open(t, {
    'a.spec.ts': `import { flow, pb, profile, test } from 'playblocks';

test('by a line in front', async () => {
  await pb('log "not yet"');
  profile('Shop');
  await pb('${SHOPS}');
  profile('Pega');
  await pb('${PEGAS}');
});

test('by its own option', async () => {
  await pb('${SHOPS}', { profile: 'Shop' });
  await pb('for every Row:', { profile: 'Pega' }, async () => {
    await pb('${PEGAS}');
  });
  await pb('log "the project again"');
});

test.describe('hooked', () => {
  test.beforeEach(() => {
    profile('Shop');
  });
  test('by a hook', async () => {
    await pb('${SHOPS}');
  });
});

const ship = flow('Ship', { profile: 'Shop' }, async () => {
  await pb('${SHOPS}');
});

const pay = flow('Pay', async () => {
  profile('Pega');
  await pb('${PEGAS}');
});
`,
  });
  defineIn(dir, 'state', 'archived', { about: 'Moved.', meaning: { shows: '.archived' } }, 'Shop');
  defineIn(dir, 'state', 'dear', { about: 'It costs more.', meaning: { shows: '.dear' } }, 'Pega');
  const page = await start();
  /** The open test's lines, each with the profile it is under and the one for a line behind it, and what warns on it. */
  const told = () =>
    page.evaluate(async () => {
      const w = window as any;
      const all = w.pbWorkspace
        .getAllBlocks(true)
        .filter((b: any) => ['pb_line', 'pb_step'].includes(b.type));
      await w.pbHints.refresh();
      return Promise.all(
        all.map(async (b: any) => [
          b.type,
          await w.pbProfiles.profileAt(b),
          await w.pbProfiles.profileAt({ after: b }),
          b.hints_.filter((h: any) => h.id === 'does-not-read').length,
        ]),
      );
    });
  /** Each line as text and back, drawn from its words again. */
  const textAndBack = () =>
    page.evaluate(async () => {
      const w = window as any;
      const lines = (type: string) => w.pbWorkspace.getAllBlocks(true).filter((b: any) => b.type === type);
      const n = lines('pb_line').length;
      for (let k = 0; k < n; k++) await w.pbToggleText(lines('pb_line')[0]);
      const texts = lines('pb_step');
      for (const b of texts) await w.pbToggleText(b);
      return [texts.length, lines('pb_line').length];
    });
  const at = (name: string) => page.evaluate((n) => (window as any).pbSwitchTest(n), name);
  const by: Record<string, unknown[][]> = {
    'by a line in front': [
      ['pb_line', 'default', 'default', 0],
      ['pb_line', 'Shop', 'Shop', 0],
      ['pb_line', 'Pega', 'Pega', 0],
    ],
    'by its own option': [
      ['pb_line', 'Shop', 'default', 0],
      ['pb_line', 'Pega', 'default', 0],
      ['pb_line', 'Pega', 'Pega', 0],
      ['pb_line', 'default', 'default', 0],
    ],
    'by a hook': [['pb_line', 'Shop', 'Shop', 0]],
    Ship: [['pb_line', 'Shop', 'Shop', 0]],
    Pay: [['pb_line', 'Pega', 'Pega', 0]],
  };
  for (const [name, lines] of Object.entries(by)) {
    await at(name);
    assert.deepEqual(await told(), lines, name);
    assert.deepEqual(await textAndBack(), [lines.length, lines.length], name);
    assert.deepEqual(await told(), lines, `${name}, as text and back`);
  }
  // A line picked behind a step is read with the words in force there: the step's own profile is not.
  const reads = async (after: string, line: string) => {
    await pick(page, after, line);
    const shown = page.locator('#picker-list li:has(.group:text-is("Sentence")) .muted').first();
    await shown.waitFor();
    const text = (await shown.textContent()) ?? '';
    await page.keyboard.press('Escape');
    return text.startsWith('Reads as');
  };
  await at('by its own option');
  assert.equal(await reads('ensure the "Ada" Row is archived', SHOPS), false);
  assert.equal(await reads('ensure the "Ada" Row is dear', PEGAS), true);
  await at('by a line in front');
  assert.equal(await reads('log "not yet"', SHOPS), false);
  assert.equal(await reads('ensure the "Ada" Row is archived', SHOPS), true);
  // What changes on the canvas changes it there and then: the line that names the profile taken out.
  await page.evaluate(() => {
    const w = window as any;
    const named = w.pbWorkspace
      .getAllBlocks(true)
      .find((b: any) => /profile\('Shop'\)/.test(w.pbBlocks.getData(b).code ?? ''));
    // Blockly tells of a change a moment after it.
    const told = new Promise<void>((done) =>
      w.pbWorkspace.addChangeListener((e: any) => e.type === w.Blockly.Events.BLOCK_DELETE && done()),
    );
    named.dispose(true);
    return told;
  });
  assert.deepEqual(
    (await told()).map((l: unknown[]) => [l[1], l[3]]),
    [
      ['default', 0],
      ['default', 1],
      ['Pega', 0],
    ],
  );
});
