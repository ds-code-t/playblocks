// A flow and how a step runs it, in the blocks: a row for each input on the flow's own block, and on the run
// block a slot for each input its flow declares, with a menu of what its kind may be set to, the key, the
// named set and each way it may go. The line written is the grammar's, and an untouched one stays as it was.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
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

const FLOW = `import { flow, pb } from 'playblocks';

export const checkout = flow(
  'Checkout',
  {
    inputs: {
      // As the shop sells it.
      size: { kind: 'text', default: 'Small' },
      buyer: { kind: 'Row', help: 'Who buys' },
      paid: { kind: 'yes/no', default: 'no' },
    },
    sets: { guest: { size: 'Medium' }, admin: { size: 'Large' } },
  },
  async ({ size }) => {
    await pb('log "{{size}}"');
  },
);

const common = { a: { kind: 'text' } };
export const worked = flow('Worked out', { inputs: common }, async () => {
  await pb('log "{{a}}"');
});
`;

const LINES = [
  'run "Checkout" passing "buyer" set to the "Ada" Row in isolation as "first"',
  'run "Checkout" in the background passing "size" set to "Large" passing "{{more}}" using the "admin" Profile',
  'run "Worked out" passing "a" set to 5',
  'run test "tests/pay.spec.ts > Pays" as "paid"',
  'call the "getPrice" Service passing "item" set to "pen" as "price"',
  'User "Bob" runs "Checkout"',
];
const spec = (lines: string[]) =>
  `import { pb, test } from 'playblocks';\n\ntest('p', async () => {\n${lines.map((l) => `  await pb('${l}');\n`).join('')}});\n`;

const FLOWS = '../flows/checkout.ts';
const CODE = `import { test } from 'playblocks';
import { checkout } from '${FLOWS}';

test('in code', async () => {
  await checkout({ size: 'Large' }, { as: 'first', isolated: true });
  await checkout({}, { set: 'admin' });
});

test('another', async () => {});
`;

const FILES = {
  'package.json': '{ "type": "module" }\n',
  'flows/checkout.ts': FLOW,
  'tests/p.spec.ts': spec(LINES),
  'tests/c.spec.ts': CODE,
};

/** The Workbench on a project, with a file of it open. */
async function open(
  t: { after(fn: () => unknown): void },
  file: string,
): Promise<{ page: Page; dir: string }> {
  const dir = freshProject(t as never, FILES);
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=${encodeURIComponent(file)}`);
  await page.waitForSelector(`body[data-ready][data-opened="${file}"]`);
  // What a block does goes by these: the nth run block, and what it says.
  await page.evaluate(() => {
    const w = window as any;
    w.runs = () => w.pbWorkspace.getAllBlocks(true).filter((b: any) => b.type === 'pb_run');
    w.saidBy = (b: any) => ({
      kind: b.getFieldValue('KIND'),
      name: b.getFieldValue('NAME'),
      as: b.getFieldValue('AS'),
      set: b.getFieldValue('SET') ?? '',
      options: b.options_(),
      inputs: Object.fromEntries(
        b.rows_.map((r: any, k: number) => [
          `${r.name}${r.declared ? '' : '*'}`,
          b.getInputTargetBlock(`IN_${k}`)?.toString() ?? null,
        ]),
      ),
      map: b.getInputTargetBlock('MAP')?.toString() ?? null,
    });
  });
  return { page, dir };
}

async function save(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelector('#status')!.textContent = '';
  });
  await page.click('#save');
  await page.waitForFunction(() =>
    /^(Saved|No changes)/.test(document.querySelector('#status')!.textContent ?? ''),
  );
}
const lineOf = (page: Page, n: number) => page.evaluate((k) => (window as any).runs()[k].sentence_(), n);
/** Wait until the nth run block says what is wrong with its line, or nothing. */
const wrong = (page: Page, n: number, re: RegExp | null) =>
  page.waitForFunction(
    ([k, src]) => {
      const said = (window as any).runs()[k as number].wrong_;
      return src === null ? said === undefined : new RegExp(src as string).test(said ?? '');
    },
    [n, re?.source ?? null] as const,
  );
const pick = (page: Page, text: string) =>
  page.locator('.sb-kinds-menu button', { hasText: text }).first().click();

test('a run line opens as its parts, each input its flow declares with a slot, and is saved as it was', async (t) => {
  const { page, dir } = await open(t, 'tests/p.spec.ts');
  const said = await page.evaluate(() => {
    const w = window as any;
    return w.runs().map(w.saidBy);
  });
  const none = { as: '', set: '', options: [], map: null };
  assert.deepEqual(said, [
    {
      ...none,
      kind: 'flow',
      name: 'Checkout',
      as: 'first',
      options: ['in isolation'],
      inputs: { size: null, buyer: 'the "Ada" Row', paid: null },
    },
    {
      ...none,
      kind: 'flow',
      name: 'Checkout',
      set: 'admin',
      options: ['in the background'],
      inputs: { size: '"Large"', buyer: null, paid: null },
      map: '"{{more}}"',
    },
    // Inputs that code works out are not known: the line's own are there by name.
    { ...none, kind: 'flow', name: 'Worked out', inputs: { 'a*': '5' } },
    { ...none, kind: 'test', name: 'tests/pay.spec.ts > Pays', as: 'paid', inputs: {} },
    { ...none, kind: 'call', name: 'getPrice', as: 'price', inputs: { 'item*': '"pen"' } },
  ]);
  // Who does it is no part of the block, so that line is a line of phrases.
  const last = await page.evaluate(() => {
    const lines = (window as any).pbWorkspace.getAllBlocks(true).filter((b: any) => b.type === 'pb_line');
    return lines.map((b: any) => b.sentence_());
  });
  assert.deepEqual(last, [LINES.at(-1)]);
  // What a call leaves out that its flow needs is said on the block.
  await wrong(page, 1, null);
  await save(page);
  assert.equal(readFileSync(join(dir, 'tests/p.spec.ts'), 'utf8'), FILES['tests/p.spec.ts']);
});

test('the menu of a slot offers what its kind may be set to, and the line is written from the block', async (t) => {
  const { page, dir } = await open(t, 'tests/p.spec.ts');
  const menu = async (n: number, name: string) => {
    await page.evaluate(
      ([k, input]) => {
        const b = (window as any).runs()[k as number];
        return b.offerFills_(b.rows_.findIndex((r: any) => r.name === input));
      },
      [n, name] as const,
    );
    await page.waitForSelector('.sb-kinds-menu');
    return page.$$eval('.sb-kinds-menu button', (all) => all.map((x) => x.textContent));
  };
  // Words written out are the kind's own; a default is left to the flow.
  assert.deepEqual(await menu(0, 'paid'), ['a value kept under a name', '"yes"', '"no"']);
  await pick(page, '"yes"');
  await page.waitForFunction(() => /"paid" set to "yes"/.test((window as any).runs()[0].sentence_()));
  assert.deepEqual((await menu(0, 'paid')).slice(0, 2), [
    'leave it out: usually "no"',
    'a value kept under a name',
  ]);
  await page.keyboard.press('Escape');
  await page.mouse.click(700, 880);
  // A thing of the kind goes in as a thing, its name to be written.
  assert.deepEqual(await menu(1, 'buyer'), ['a value kept under a name', 'the "…" Row']);
  await pick(page, 'the "…" Row');
  await page.waitForFunction(() => /"buyer" set to the "…" Row/.test((window as any).runs()[1].sentence_()));
  await page.evaluate(() => {
    const [a, b, c] = (window as any).runs();
    a.setFieldValue('second', 'AS');
    b.getInputTargetBlock('IN_1').setFieldValue('"Bo"', 'NAME');
    b.setFieldValue('', 'SET');
    const at = (x: any, o: string) =>
      `O_${Object.keys((window as any).pbSchema.runWords[x.word_].options).indexOf(o)}`;
    b.setFieldValue('FALSE', at(b, 'in the background'));
    b.setFieldValue('TRUE', at(b, 'in isolation'));
    c.setFieldValue('b', 'N_0');
  });
  assert.equal(
    await lineOf(page, 0),
    'run "Checkout" passing "buyer" set to the "Ada" Row and "paid" set to "yes" in isolation as "second"',
  );
  assert.equal(
    await lineOf(page, 1),
    'run "Checkout" passing "{{more}}" passing "size" set to "Large" and "buyer" set to the "Bo" Row in isolation',
  );
  assert.equal(await lineOf(page, 2), 'run "Worked out" passing "b" set to 5');
  await save(page);
  const text = readFileSync(join(dir, 'tests/p.spec.ts'), 'utf8');
  for (const n of [0, 1, 2]) assert.ok(text.includes(`await pb('${await lineOf(page, n)}');`), text);
  for (const line of LINES.slice(3)) assert.ok(text.includes(`await pb('${line}');`), line);
});

test('a value picked and nothing else changed is saved; undone, the line is as it was, and done again as it became', async (t) => {
  const { page, dir } = await open(t, 'tests/p.spec.ts');
  const file = join(dir, 'tests/p.spec.ts');
  // A line whose parts stand in the order the block writes them, with a set.
  const SET =
    'run "Checkout" passing "size" set to "Large" and "buyer" set to the "Ada" Row using the "admin" Profile';
  // The verb is the flow's, and what it runs a test: an undo brings back that verb, as it is written.
  const PATH = 'run "tests/pay.spec.ts > Pays" as "paid"';
  const FROM = [SET, PATH, ...LINES.slice(4)];
  const reopen = async () => {
    writeFileSync(file, spec(FROM));
    await page.reload();
    await page.waitForSelector('body[data-ready][data-opened="tests/p.spec.ts"]');
    await page.evaluate(() => {
      const w = window as any;
      w.runs = () => w.pbWorkspace.getAllBlocks(true).filter((b: any) => b.type === 'pb_run');
      w.Blockly.getFocusManager().focusNode(w.runs()[0]);
    });
  };
  const settle = () => page.waitForTimeout(600);
  const fill = (input: string, text: string) => async () => {
    await page.evaluate((name) => {
      const b = (window as any).runs()[0];
      return b.offerFills_(b.rows_.findIndex((r: any) => r.name === name));
    }, input);
    await pick(page, text);
  };
  const verb = (n: number, to: string) => () =>
    page.evaluate(([k, v]) => (window as any).runs()[k as number].setFieldValue(v, 'KIND'), [n, to] as const);
  const admin = 'using the "admin" Profile';
  const both = '"size" set to "Large" and "buyer" set to the "Ada" Row';
  const acts: [act: () => Promise<unknown>, n: number, becomes: string][] = [
    [fill('paid', '"yes"'), 0, `run "Checkout" passing ${both} and "paid" set to "yes" ${admin}`],
    [fill('size', 'leave it out'), 0, `run "Checkout" passing "buyer" set to the "Ada" Row ${admin}`],
    [
      fill('buyer', 'the "…" Row'),
      0,
      `run "Checkout" passing "size" set to "Large" and "buyer" set to the "…" Row ${admin}`,
    ],
    // A verb with no place for a set says none.
    [verb(0, 'call'), 0, `call the "Checkout" Service passing ${both}`],
    [verb(1, 'call'), 1, 'call the "tests/pay.spec.ts > Pays" Service as "paid"'],
  ];
  for (const [act, n, becomes] of acts) {
    await reopen();
    await settle();
    await act();
    await settle();
    assert.equal(await lineOf(page, n), becomes);
    await page.keyboard.press('Control+z');
    await settle();
    assert.equal(await lineOf(page, n), FROM[n], 'undone');
    await page.keyboard.press('Control+Shift+z');
    await settle();
    assert.equal(await lineOf(page, n), becomes, 'done again');
    await save(page);
    assert.equal(readFileSync(file, 'utf8'), spec(FROM.map((l, k) => (k === n ? becomes : l))), 'saved');
  }
  // A verb and back keeps the set, the line laid out anew on the way too.
  await reopen();
  await verb(0, 'call')();
  await settle();
  await page.evaluate(() => {
    const w = window as any;
    return w.pbSentence.relayLine(w.runs()[0], w.runs()[0].sentence_().replace('"Large"', '"Big"'));
  });
  await verb(0, 'flow')();
  await settle();
  assert.equal(await lineOf(page, 0), SET.replace('"Large"', '"Big"'));
  // Another name and what was changed before it, undone at once: each value is in its own slot again.
  await reopen();
  await fill('buyer', 'the "…" Row')();
  await settle();
  writeFileSync(
    join(dir, 'flows/pay.ts'),
    `import { flow } from 'playblocks';\n\nexport const pay = flow('Pay', { inputs: { when: { kind: 'date', default: '2026-12-01' }, buyer: { kind: 'Row' } } }, async () => {});\n`,
  );
  await page.evaluate(() => (window as any).runs()[0].setFieldValue('Pay', 'NAME'));
  await page.waitForFunction(() => (window as any).runs()[0].rows_[0].name === 'when');
  await page.evaluate(() => {
    (window as any).pbWorkspace.undo(false);
    (window as any).pbWorkspace.undo(false);
  });
  await settle();
  assert.equal(await lineOf(page, 0), SET);
  // A block brought back is still the line as it is written, whatever order its parts stand in.
  writeFileSync(file, FILES['tests/p.spec.ts']);
  await page.reload();
  await page.waitForSelector('body[data-ready][data-opened="tests/p.spec.ts"]');
  await page.evaluate(() => {
    const w = window as any;
    const b = w.pbWorkspace.getAllBlocks(true).filter((x: any) => x.type === 'pb_run')[1];
    w.Blockly.getFocusManager().focusNode(b);
  });
  await page.keyboard.press('Delete');
  await settle();
  await page.keyboard.press('Control+z');
  await settle();
  await save(page);
  assert.equal(readFileSync(file, 'utf8'), FILES['tests/p.spec.ts']);
});

test('another name brings the slots of what it names; an input it does not take stays, with what is wrong of it', async (t) => {
  const { page, dir } = await open(t, 'tests/p.spec.ts');
  const file = join(dir, 'flows/checkout.ts');
  writeFileSync(
    file,
    `${FLOW}\nexport const pay = flow('Pay', { inputs: { buyer: { kind: 'Row' }, when: { kind: 'date', default: '2026-12-01' } } }, async () => {\n  await pb('log "x"');\n});\n`,
  );
  const inputs = (n: number) =>
    page.evaluate((k) => (window as any).saidBy((window as any).runs()[k]).inputs, n);
  await page.evaluate(() => (window as any).runs()[0].setFieldValue('Pay', 'NAME'));
  await page.waitForFunction(() => (window as any).runs()[0].rows_.some((r: any) => r.name === 'when'));
  assert.deepEqual(await inputs(0), { buyer: 'the "Ada" Row', when: null });
  await page.evaluate(() => (window as any).runs()[1].setFieldValue('Pay', 'NAME'));
  // The set it took is none of this flow's, and nor is an input.
  await wrong(page, 1, /flow "Pay" has no set of values named "admin"/);
  await page.evaluate(() => (window as any).runs()[1].setFieldValue('', 'SET'));
  await wrong(page, 1, /"Pay" takes no input "size"/);
  assert.deepEqual(await inputs(1), { buyer: null, when: null, 'size*': '"Large"' });
  // Taken off, the line is right again (a whole map may fill what is left).
  await page.evaluate(() => {
    const b = (window as any).runs()[1];
    b.dropRow_(b.rows_.findIndex((r: any) => r.name === 'size'));
  });
  await wrong(page, 1, null);
  // An input is added by its name where nothing says what is taken.
  await page.evaluate(() => {
    const b = (window as any).runs()[3];
    b.addRow_();
    b.setFieldValue('zip', 'N_0');
    b.getInputTargetBlock('IN_0').setValue_('"90210"');
  });
  assert.equal(
    await lineOf(page, 3),
    'run test "tests/pay.spec.ts > Pays" passing "zip" set to "90210" as "paid"',
  );
  // A row taken off is one step to undo, and a copy of the block says the same line.
  const zip = 'run test "tests/pay.spec.ts > Pays" passing "zip" set to "90210" as "paid"';
  await page.waitForTimeout(100);
  await page.evaluate(() => (window as any).runs()[3].dropRow_(0));
  assert.equal(await lineOf(page, 3), 'run test "tests/pay.spec.ts > Pays" as "paid"');
  await page.waitForTimeout(100);
  await page.evaluate(() => (window as any).pbWorkspace.undo(false));
  assert.equal(await lineOf(page, 3), zip);
  const copy = await page.evaluate(() => {
    const w = window as any;
    const { blocks } = w.Blockly.serialization;
    const b = blocks.append(blocks.save(w.runs()[3], { addNextBlocks: false }), w.pbWorkspace);
    const said = b.sentence_();
    b.dispose(false);
    return said;
  });
  assert.equal(copy, zip);
  // The right-click menu of a value in a slot is the one it has in any line.
  await page.evaluate(() => {
    const w = window as any;
    const v = w.runs()[3].getInputTargetBlock('IN_0');
    w.Blockly.ContextMenuRegistry.registry.getItem('sb_v_kinds').callback({ block: v });
  });
  await pick(page, 'zip-code');
  await page.waitForFunction(() => /set to "90210" zip-code as/.test((window as any).runs()[3].sentence_()));
});

test("a flow's block has a row for each input: its name, its kind, its default and what it is", async (t) => {
  const { page, dir } = await open(t, 'flows/checkout.ts');
  const file = join(dir, 'flows/checkout.ts');
  const flow = `window.pbWorkspace.getAllBlocks(true).find((b) => b.type === 'pb_flow')`;
  const rows = () =>
    page.evaluate(
      `(() => { const b = ${flow}; return b.inputs_.map((_, k) => ['N', 'K', 'D', 'H'].map((f) => b.getFieldValue(f + '_' + k))); })()`,
    );
  assert.deepEqual(await rows(), [
    ['size', 'text', 'Small', ''],
    ['buyer', 'Row', '', 'Who buys'],
    ['paid', 'yes/no', 'no', ''],
  ]);
  await save(page);
  assert.equal(readFileSync(file, 'utf8'), FLOW, 'untouched it is saved as it was');
  // A row taken off comes back with an undo.
  await page.evaluate(`${flow}.dropInput_(0)`);
  await page.waitForTimeout(100);
  await page.evaluate(() => (window as any).pbWorkspace.undo(false));
  assert.equal(((await rows()) as string[][])[0].join(), 'size,text,Small,');
  await page.evaluate(`(() => {
    const b = ${flow};
    b.setFieldValue('Large', 'D_0');
    b.dropInput_(2);
    b.addInput_();
    b.setFieldValue('count', 'N_2');
    b.offerKinds_(2);
  })()`);
  // Its kinds, several with slashes: a click takes one off or puts one beside the rest.
  await pick(page, '✓ text');
  await page.evaluate(`${flow}.offerKinds_(2)`);
  await page.fill('.sb-kinds-menu input', 'integer');
  await pick(page, 'integer');
  await page.evaluate(`${flow}.setFieldValue('3', 'D_2')`);
  await save(page);
  const text = readFileSync(file, 'utf8');
  assert.ok(
    text.includes(`    inputs: {
      // As the shop sells it.
      size: { kind: 'text', default: 'Large' },
      buyer: { kind: 'Row', help: 'Who buys' },
      count: { kind: 'integer', default: 3 },
    },`),
    text,
  );
  assert.ok(text.includes('async ({ size }) => {'), "the function's own parameters stay");
  // A kind that is none is said on the block.
  await page.evaluate(`${flow}.setFieldValue('Rwo', 'K_1')`);
  const saying = (k: number, kind: string, re: RegExp) =>
    page
      .evaluate(`${flow}.setFieldValue('${kind}', 'K_${k}')`)
      .then(() => page.waitForFunction(`${re}.test(${flow}.getIcon('warning')?.getText?.() ?? '')`));
  await page.waitForFunction(`/no kind is called Rwo/.test(${flow}.getIcon('warning')?.getText?.() ?? '')`);
  // Of two, each is said, and a right one in one row takes back what is said of that row alone.
  await saying(0, 'Lnik', /(?=[\s\S]*no kind is called Rwo)[\s\S]*no kind is called Lnik/);
  await saying(0, 'text', /^(?=[\s\S]*no kind is called Rwo)(?![\s\S]*Lnik)/);
  await page.evaluate(`${flow}.addInput_()`);
  await page.keyboard.press('Escape');
  await page.waitForFunction(`/no kind is called Rwo/.test(${flow}.getIcon('warning')?.getText?.() ?? '')`);
  await saying(1, 'Row', /^$/);
});

test('an input called something else is saved under that name alone; one with no name of its own is said, and never lost', async (t) => {
  const { page, dir } = await open(t, 'flows/checkout.ts');
  const file = join(dir, 'flows/checkout.ts');
  const flow = `window.pbWorkspace.getAllBlocks(true).find((b) => b.type === 'pb_flow')`;
  const name = (k: number, to: string) =>
    page.evaluate(`${flow}.setFieldValue(${JSON.stringify(to)}, 'N_${k}')`);
  const said = (re: RegExp) =>
    page.waitForFunction(`${re}.test(${flow}.getIcon('warning')?.getText?.() ?? '')`);
  await name(0, 'how big');
  // An input added and taken back leaves the names as they are.
  await page.evaluate(`${flow}.addInput_()`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  await page.evaluate(`${flow}.dropInput_(3)`);
  await name(2, 'buyer');
  await said(/^Two inputs are called "buyer": it is saved as "paid" until it has a name of its own$/);
  await name(1, '');
  await said(/An input has no name: it is saved as "buyer2"/);
  await name(1, 'buyer');
  await said(/^Two inputs are called "buyer": it is saved as "paid"/);
  // What was typed stays when a row comes or goes, and so does what is said of it.
  await page.evaluate(`${flow}.addInput_()`);
  await page.keyboard.press('Escape');
  const typed = () => page.evaluate(`${flow}.said_()`);
  assert.deepEqual(await typed(), ['how big', 'buyer', 'buyer', 'input']);
  await said(/^Two inputs are called "buyer": it is saved as "paid"/);
  await page.evaluate(`${flow}.dropInput_(3)`);
  assert.deepEqual(await typed(), ['how big', 'buyer', 'buyer']);
  // Undone and done again too.
  await page.evaluate('window.pbWorkspace.undo(false)');
  assert.deepEqual(await typed(), ['how big', 'buyer', 'buyer', 'input']);
  await page.evaluate('window.pbWorkspace.undo(true)');
  assert.deepEqual(await typed(), ['how big', 'buyer', 'buyer']);
  // A number is no name: code would put it in front of all the others.
  await name(2, '2');
  await said(/^"2" is a number and no name for an input: it is saved as "paid"/);
  await save(page);
  // The rest of the file, its comment and its steps, stays as it is written; what the sets give it goes along.
  assert.equal(
    readFileSync(file, 'utf8'),
    FLOW.replaceAll('{ size:', "{ 'how big':").replace("size: { kind: 'text'", "'how big': { kind: 'text'"),
  );
});

test("what a flow's runs would refuse of it is said on its block, and another title is saved with its tab", async (t) => {
  const { page, dir } = await open(t, 'flows/checkout.ts');
  const flow = `window.pbWorkspace.getAllBlocks(true).find((b) => b.type === 'pb_flow')`;
  const set = (field: string, to: string) =>
    page.evaluate(`${flow}.setFieldValue(${JSON.stringify(to)}, '${field}')`);
  const warning = `(${flow}.getIcon('warning')?.getText?.() ?? '')`;
  const said = (re: RegExp) => page.waitForFunction(`${re}.test(${warning})`);
  await set('N_0', 'n.x');
  await said(/^flow "Checkout": "n\.x" is no name of an input$/);
  await set('N_0', 'size');
  await set('K_2', '');
  await said(/^flow "Checkout": its input "paid" says no kind$/);
  await set('K_2', 'number');
  await said(/^the paid of "Checkout" is a number, and this is "no" \(its default\)$/);
  await set('D_2', '5');
  await page.waitForFunction(`!${warning}`);
  await page.evaluate(`${flow}.dropInput_(0)`);
  await said(/the set "guest" fills "size", which it does not take/);
  await page.keyboard.press('Control+z');
  await page.waitForFunction(`!${warning}`);
  // Its title, and that of its tab, with an edit of another test between.
  await set('TITLE', 'Buy');
  await page.evaluate(() => (window as any).pbSwitchTest('Worked out'));
  await page.click('#tabs [role="tab"]:has-text("Buy")');
  await page.waitForFunction(`${flow}.getFieldValue('TITLE') === 'Buy'`);
  await set('TITLE', 'Buy now');
  await save(page);
  assert.match((await page.textContent('#status')) ?? '', /^Saved/);
  assert.deepEqual(await page.locator('#tabs [role="tab"] > span:first-child').allTextContents(), [
    'Buy now',
    'Worked out',
  ]);
  const text = readFileSync(join(dir, 'flows/checkout.ts'), 'utf8');
  assert.equal(
    text,
    FLOW.replace("'Checkout'", "'Buy now'").replace(
      "{ kind: 'yes/no', default: 'no' }",
      "{ kind: 'number', default: 5 }",
    ),
  );
});

test('a flow run from code has a field for each input, and one for how it runs; a test left opens again as it was', async (t) => {
  const { page, dir } = await open(t, 'tests/c.spec.ts');
  const calls = `window.pbWorkspace.getAllBlocks(true).filter((b) => b.type === 'pb_call')`;
  const said = () =>
    page.evaluate(
      `${calls}.map((b) => [...b.keys_.map((k, i) => k + '=' + b.getFieldValue('A' + i)), b.getFieldValue('HOW')])`,
    );
  assert.deepEqual(await said(), [
    ["size='Large'", 'buyer=', 'paid=', "{ as: 'first', isolated: true }"],
    ['size=', 'buyer=', 'paid=', "{ set: 'admin' }"],
  ]);
  await page.evaluate(
    `${calls}[0].setFieldValue("'yes'", 'A2'); ${calls}[1].setFieldValue("{ as: 'second' }", 'HOW');`,
  );
  // A run line added in one test is there again, parts and all, once another test was open.
  await page.evaluate(async () => {
    const w = window as any;
    const last = w.pbWorkspace.getAllBlocks(true).filter((b: any) => b.type === 'pb_call')[1];
    const line = 'run "Checkout" passing "buyer" set to the "Ada" Row as "third"';
    const [r] = await w.pbApi.call('sentence.read', { lines: [line] });
    const b = w.pbBlocks.fromModel(w.pbWorkspace, { kind: 'step', sentence: line, run: r.run });
    last.nextConnection.connect(b.previousConnection);
    b.setFieldValue('fourth', 'AS');
    w.pbSwitchTest('another');
    w.pbSwitchTest('in code');
  });
  const again = await page.evaluate(() => {
    const [b] = (window as any).runs();
    return [b.sentence_(), (window as any).saidBy(b).inputs];
  });
  assert.deepEqual(again, [
    'run "Checkout" passing "buyer" set to the "Ada" Row as "fourth"',
    { size: null, buyer: 'the "Ada" Row', paid: null },
  ]);
  await save(page);
  const text = readFileSync(join(dir, 'tests/c.spec.ts'), 'utf8');
  for (const line of [
    `await checkout({ size: 'Large', paid: 'yes' }, { as: 'first', isolated: true });`,
    `await checkout({}, { as: 'second' });`,
    `await pb('run "Checkout" passing "buyer" set to the "Ada" Row as "fourth"');`,
  ])
    assert.ok(text.includes(line), text);
});
