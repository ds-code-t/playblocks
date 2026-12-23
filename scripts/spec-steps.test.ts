// One reader says where a file's step sentences are (src/spec-steps). A table of spec texts, each
// read by everything that needs a file's steps: the Workbench's spec model, the save check, the
// nesting check, the runner's failure line, the coverage map and the leftover check give the same
// sentences in the same scopes.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { sentencesIn } from '../src/cli/coverage.ts';
import { main } from '../src/cli/index.ts';
import { failureText } from '../src/config/runner.ts';
import { stepCalls } from '../src/spec-steps/index.ts';
import { specSteps } from '../src/steps/specnest.ts';
import { type Block, parseSpec, stepLists } from '../src/workbench/spec.ts';
import { checkBoundaries } from './check-boundaries.ts';
import { sentencesInCode } from './check-leftovers.ts';
import { tempDir } from './testkit.ts';

const WORDS = {
  words: [{ key: 'archived', kind: 'state', about: 'Moved to the archive.' }],
  meanings: { 'state:archived': { shows: '.archived' } },
};
/** A sentence the grammar does not read: the save check names it wherever a step holds it. */
const UNREAD = 'dance with the "Save" Button';

interface Row {
  text: string;
  /** Each step in the order written: how its call uses the sentence, the sentence, and how many layers of grammar are around it. */
  steps: ['step' | 'test' | 'check', string, number][];
  /** Every step is a block of the spec shape (the Workbench's model holds them all). */
  shape: boolean;
  /** The sentences of the code the text holds as strings: read only by the coverage map. */
  quoted?: string[];
}

const TEXTS: Record<string, Row> = {
  'a plain test': {
    text: [
      `import { pb, test } from 'playblocks';`,
      `test('plain', async ({ page }) => {`,
      `  await pb('click the "Save" Button');`,
      `  const total = await pb('get the "Total" Text');`,
      `  await pb('${UNREAD}');`,
      `});`,
    ].join('\n'),
    steps: [
      ['step', 'click the "Save" Button', 0],
      ['step', 'get the "Total" Text', 0],
      ['step', UNREAD, 0],
    ],
    shape: true,
  },
  'nested groups': {
    text: [
      `test('nested', async ({ page }) => {`,
      `  await step('first', async () => {`,
      `    await pb('in the "Orders" Table:', async () => {`,
      `      await pb('for every Row:', async () => {`,
      `        await pb('click it');`,
      `      });`,
      `    });`,
      `  });`,
      `  await log('its own words', async () => {`,
      `    await pb('ensure the "Order" Row is archived');`,
      `    await pb('${UNREAD}');`,
      `  }, { profile: ${JSON.stringify({ grammar: WORDS })} });`,
      `});`,
    ].join('\n'),
    steps: [
      ['step', 'in the "Orders" Table:', 0],
      ['step', 'for every Row:', 0],
      ['step', 'click it', 0],
      ['step', 'ensure the "Order" Row is archived', 1],
      ['step', UNREAD, 1],
    ],
    shape: true,
  },
  'a flow': {
    text: [
      `import { flow, pb } from 'playblocks';`,
      `export const signIn = flow('sign in', async ({ who }) => {`,
      `  await pb('enter "{{who}}" into the "Name" Textbox');`,
      `  await pb('${UNREAD}');`,
      `});`,
    ].join('\n'),
    steps: [
      ['step', 'enter "{{who}}" into the "Name" Textbox', 0],
      ['step', UNREAD, 0],
    ],
    shape: true,
  },
  'a sentence inside a template string': {
    text: [
      `test('writes a spec', async () => {`,
      "  const spec = `test('inner', async () => {",
      `    await pb('click the "Quoted" Button');`,
      `    await pb('${UNREAD}');`,
      '  });`;',
      `  await pb('click the "Real" Button');`,
      `});`,
    ].join('\n'),
    steps: [['step', 'click the "Real" Button', 0]],
    shape: false,
    quoted: ['click the "Quoted" Button', UNREAD],
  },
  'a commented-out call': {
    text: [
      `test('commented', async () => {`,
      `  // await pb('${UNREAD}');`,
      `  /* await pb('click the "Blocked" Button'); */`,
      `  await pb('click the "Real" Button'); // pb('${UNREAD}')`,
      `});`,
    ].join('\n'),
    steps: [['step', 'click the "Real" Button', 0]],
    shape: true,
  },
  'a call split over lines': {
    text: [
      `test('split', async () => {`,
      `  await pb(`,
      `    'click the "Save" Button',`,
      `  );`,
      `  await pb(`,
      `    '${UNREAD}',`,
      `    { timeout: 300 },`,
      `  );`,
      `});`,
    ].join('\n'),
    steps: [
      ['step', 'click the "Save" Button', 0],
      ['step', UNREAD, 0],
    ],
    shape: true,
  },
  'code outside the shape': {
    text: [
      `test('outside', async ({ page }) => {`,
      `  const rows = await page.locator('tr').all();`,
      `  for (const [i, row] of rows.entries()) {`,
      `    if (await pb.test('the "Cookie" Button is visible')) await pb('click it');`,
      `    await Promise.all([pb('click the "Save" Button'), pb('${UNREAD}')]);`,
      `  }`,
      `  await pb('log in', { name: 'login', check: 'ensure the "Hello" Heading is visible' });`,
      `});`,
    ].join('\n'),
    steps: [
      ['test', 'the "Cookie" Button is visible', 0],
      ['step', 'click it', 0],
      ['step', 'click the "Save" Button', 0],
      ['step', UNREAD, 0],
      ['step', 'log in', 0],
      ['check', 'ensure the "Hello" Heading is visible', 0],
    ],
    shape: false,
  },
};

/** The step blocks of the Workbench's model, in the order written. */
function modelSteps(blocks: Block[]): string[] {
  return blocks.flatMap((b) => [
    ...(b.kind === 'step' ? [b.sentence] : []),
    ...stepLists(b).flatMap(modelSteps),
  ]);
}

for (const [name, row] of Object.entries(TEXTS))
  test(`${name}: every reader of a file's steps gives the same sentences and scopes`, async (t) => {
    const calls = stepCalls(row.text);
    assert.deepEqual(
      calls.map((c) => [c.how, c.sentence, c.grammar.length]),
      row.steps,
      'the reader',
    );
    const run = row.steps.filter(([how]) => how === 'step').map(([, s]) => s);

    // The Workbench's model: its step blocks are steps the reader gives, all of them inside the shape.
    const model = modelSteps(parseSpec(row.text).blocks);
    if (row.shape) assert.deepEqual(model, run, "the Workbench's model");
    else for (const s of model) assert.ok(run.includes(s), `the Workbench's model: ${s}`);

    // The nesting check: the tree's steps, flattened.
    const flat = (list: ReturnType<typeof specSteps>): string[] =>
      list.flatMap((s) => [s.sentence, ...flat(s.children)]);
    assert.deepEqual(flat(specSteps(row.text)), run, 'the nesting check');

    // The leftover check: every sentence as the grammar reads it, with its scope.
    assert.deepEqual(
      sentencesInCode('x.spec.ts', row.text).map((s) => [s.sentence, !!s.claim, s.grammar?.length]),
      row.steps.map(([how, s, layers]) => [s, how === 'test', layers]),
      'the leftover check',
    );

    // The coverage map: the same, and the code the file holds as text.
    assert.deepEqual(
      [...sentencesIn(row.text)].sort(),
      [...row.steps.map(([, s]) => s), ...(row.quoted ?? [])].sort(),
      'the coverage map',
    );

    // The save check: it names the unread sentence on the line of each step that holds it, and no other line.
    const cwd = tempDir(t, 'pb-spec-steps-');
    const file = join(cwd, 'a.spec.ts');
    writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
    writeFileSync(file, row.text);
    const checked = (await main(['check', 'a.spec.ts'], { out: () => {}, cwd, env: {} })).items as {
      line: number;
      sentence?: string;
    }[];
    assert.deepEqual(
      checked.map((p) => [p.line, p.sentence]),
      calls.filter((c) => c.sentence === UNREAD).map((c) => [c.line, UNREAD]),
      'the save check',
    );

    // The runner's failure line: the first step on the line the failure names.
    for (const c of calls) {
      const first = calls.find((x) => x.line === c.line)!;
      assert.equal(
        failureText({ message: 'x', location: { file, line: c.line } }, 'failed').endsWith(
          `in "${first.sentence}"`,
        ),
        true,
        `the runner's failure line ${c.line}`,
      );
    }
  });

test('a second finder of step calls is refused: the reader is the shared utility for the job', (t) => {
  const src = tempDir(t, 'pb-finder-');
  const reader = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src', 'modules.json'), 'utf8'))[
    'spec-steps'
  ];
  writeFileSync(
    join(src, 'modules.json'),
    JSON.stringify({ 'spec-steps': reader, a: { side: 'library', deps: ['spec-steps'] } }),
  );
  for (const m of ['spec-steps', 'a']) mkdirSync(join(src, m));
  writeFileSync(join(src, 'spec-steps', 'index.ts'), 'export const stepCalls = (text: string) => [text];\n');
  const problems = (code: string) => {
    writeFileSync(join(src, 'a', 'index.ts'), code);
    return checkBoundaries(src);
  };
  for (const finder of [
    String.raw`export const re = /\bpb\(\s*(['"])/g;`,
    String.raw`export const re = /\bpb(?:\.test)?\(/;`,
    String.raw`export const re = new RegExp('\\bpb\\(');`,
    `export const is = (n: { callee: { name: string } }) => n.callee.name === 'pb';`,
  ])
    assert.match(problems(finder)[0] ?? '', /does by hand what the shared utility "spec-steps" does/, finder);
  assert.deepEqual(
    problems(
      "import { stepCalls } from '../spec-steps/index.ts';\nexport const steps = (t: string) => stepCalls(t);\n",
    ),
    [],
  );
});
