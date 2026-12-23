// Every step and every error of a test says the line a person wrote it on, wherever its file was loaded:
// with the test's own, or while the test runs (a flow, what it imports, a definition, a file the test itself
// imports), in a project of modules and in one that is none.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { listRecords, RESULTS_DIR } from '../records/index.ts';

const TYPES = `interface Order {
  id: string;

  paid: boolean;
}

/** What the compiled file leaves out moves every line under it. */
type Orders = Order[];
`;

const FILES: Record<string, string> = {
  'flows/pay.ts': `import { flow, pb } from 'playblocks';
import { helped } from './helped.ts';

${TYPES}
export const pay = flow('Pay', async () => {
  const none: Orders = [];

  await pb('save "a" as "in the flow"');
  await helped(none.length);
});
`,
  'flows/helped.ts': `import { expect } from '@playwright/test';
import { pb } from 'playblocks';

${TYPES}
export async function helped(n: number): Promise<Orders> {

  await pb('save "a" as "in what it imports"');
  expect.soft(n, 'a check of Playwright').toBe(1);
  return [];
}
`,
  'tests/statically.ts': `import { pb } from 'playblocks';

${TYPES}
export const statically = async (_: Orders) => {

  await pb('save "a" as "in a file the spec imports"');
};
`,
  'tests/later.ts': `import { pb } from 'playblocks';

${TYPES}
export const said = (_: Orders) => new Error('the stack').stack;
export const later = async (_: Orders) => {

  await pb('save "a" as "in a file the test imports"');
};
`,
  'profiles/default/say-it.ts': `import { define, pb } from 'playblocks';

${TYPES}
export default define('custom step', 'say it', {
  run: async () => {
    const none: Orders = [];

    await pb('save "a" as "in a definition"');
    return none;
  },
});
`,
  'tests/places.spec.ts': `import { writeFileSync } from 'node:fs';
import { pb, test } from 'playblocks';
import { statically } from './statically.ts';

${TYPES}
test('places', async () => {
  const none: Orders = [];
  await pb('run "Pay"');
  await statically(none);
  const { later, said } = await import('./later.ts');
  await later(none);
  await pb(\`'(say it)'\`);
  writeFileSync('stack.txt', said(none) ?? '');
  await pb('save "a" as "in the test"');
});
`,
};

/** The line of a file that holds some words, from 1. */
const lineOf = (file: string, words: string): number => {
  const [before, after, more] = FILES[file].split(words);
  assert.ok(after !== undefined && more === undefined, `${words} stands once in ${file}`);
  return before.split('\n').length;
};

const WHERE = {
  'flows/pay.ts': 'in the flow',
  'flows/helped.ts': 'in what it imports',
  'tests/statically.ts': 'in a file the spec imports',
  'tests/later.ts': 'in a file the test imports',
  'profiles/default/say-it.ts': 'in a definition',
  'tests/places.spec.ts': 'in the test',
};

for (const kind of ['module', 'commonjs'])
  test(`a step says the line it is written on, in a project of the type ${kind}`, async (t) => {
    const dir = freshProject(t, { 'package.json': JSON.stringify({ type: kind }), ...FILES });
    // The one that fails is a check of Playwright's own, which a record keeps as a step.
    await assert.rejects(runTests(dir, {}), /a check of Playwright/);
    const [run] = listRecords(join(dir, RESULTS_DIR));
    const places = Object.fromEntries(run.steps.map((s) => [s.title, `${s.file}:${s.line}`]));
    for (const [file, words] of Object.entries(WHERE))
      assert.equal(places[`save "a" as "${words}"`], `${file}:${lineOf(file, words)}`);
    assert.equal(
      places['a check of Playwright'],
      `flows/helped.ts:${lineOf('flows/helped.ts', 'expect.soft')}`,
    );
    const stack = readFileSync(join(dir, 'stack.txt'), 'utf8');
    assert.match(stack, new RegExp(`later\\.ts:${lineOf('tests/later.ts', 'new Error')}:\\d+`));
    assert.match(
      stack,
      new RegExp(`places\\.spec\\.ts:${lineOf('tests/places.spec.ts', 'said(none)')}:\\d+`),
    );
  });
