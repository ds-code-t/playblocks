// Every step and every error of a test says the line a person wrote it on, wherever its file was loaded:
// with the test's own, or while the test runs (a flow, what it imports, a definition, a file the test itself
// imports, a package compiled with a map of its own), in a project of modules and in one that is none. An error
// thrown between the steps of a flow or in a definition's code says where, though it is reported where the test
// calls that.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';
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

/** A package as it is built, as the spec asks for it. */
const BUILT = '../shared/dist/say.js';

const FILES: Record<string, string> = {
  'flows/pay.ts': `import { flow, pb } from 'playblocks';
import { helped } from './helped.ts';

${TYPES}
export const pay = flow('Pay', async () => {
  const none: Orders = [];

  await pb('save "a" as "in the flow"');
  await helped(none.length);
});

export const thrown = flow('Thrown', async () => {
  await pb('save "a" as "before it"');
  throw new Error('thrown by the flow, as told at\\n/elsewhere/told.ts:1:1');
});

export const outer = flow('Outer', async () => {
  await thrown();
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
  'profiles/default/fail-it.ts': `import { define } from 'playblocks';

${TYPES}
export default define('custom step', 'fail it', {
  run: async () => {
    const none: Orders = [];

    if (!none.length) throw new Error('thrown by the custom step');
  },
});
`,
  'profiles/default/fee.ts': `import { define } from 'playblocks';

${TYPES}
export default define('template function', 'fee', {
  run: () => {
    const none: Orders = [];

    if (!none.length) throw new Error('thrown by the function');
  },
});
`,
  'shared/src/say.ts': `import { pb } from 'playblocks';

${TYPES}
export const say = async (_: Orders) => {

  await pb('save "a" as "in a package"');
  return new Error('two\\nlines').stack;
};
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
  const { say } = await import('${BUILT}');
  writeFileSync('stack.txt', \`\${said(none)}\\n\${await say(none)}\`);
  await pb('save "a" as "in the test"');
});

test('thrown', async () => {
  const lines = ['run "Outer"', \`'(fail it)'\`, 'log "{{$fee()}}"'];
  const all: string[] = [];
  for (const line of lines) await pb(line).catch((e: Error) => void all.push(e.message));
  writeFileSync('thrown.txt', all.join('\\n'));
});
`,
};

/** A file of a shared package as the package is built: the file that runs, with its map beside it. */
function built(module: ts.ModuleKind): Record<string, string> {
  const { outputText, sourceMapText } = ts.transpileModule(FILES['shared/src/say.ts'], {
    fileName: 'say.ts',
    compilerOptions: { module, target: ts.ScriptTarget.ES2022, sourceMap: true },
  });
  const map = { ...JSON.parse(sourceMapText!), sources: ['../src/say.ts'] };
  return { 'shared/dist/say.js': outputText, 'shared/dist/say.js.map': JSON.stringify(map) };
}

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
  'shared/src/say.ts': 'in a package',
  'profiles/default/say-it.ts': 'in a definition',
  'tests/places.spec.ts': 'in the test',
};

for (const kind of ['module', 'commonjs'])
  test(`a step says the line it is written on, in a project of the type ${kind}`, async (t) => {
    const isModule = kind === 'module';
    const dir = freshProject(t, {
      'package.json': JSON.stringify({ type: kind }),
      ...FILES,
      ...built(isModule ? ts.ModuleKind.ESNext : ts.ModuleKind.CommonJS),
    });
    // The one that fails is a check of Playwright's own, which a record keeps as a step.
    await assert.rejects(runTests(dir, {}), /a check of Playwright/);
    const run = listRecords(join(dir, RESULTS_DIR)).find((r) =>
      r.steps.some((s) => /in the test/.test(s.title)),
    )!;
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
    assert.match(stack, new RegExp(`shared.src.say\\.ts:${lineOf('shared/src/say.ts', 'new Error')}:\\d+`));
    // One thrown in a step in another says it once.
    const thrown = readFileSync(join(dir, 'thrown.txt'), 'utf8');
    for (const [file, line] of [
      [
        'flows/pay.ts',
        `as told at
Thrown at flows/pay.ts:${lineOf('flows/pay.ts', "'thrown by")}, in the flow "Thrown"
/elsewhere/told.ts:1:1`,
      ],
      [
        'profiles/default/fail-it.ts',
        `In the custom step "fail it" (profiles/default/fail-it.ts:${lineOf('profiles/default/fail-it.ts', "'thrown by")})`,
      ],
      [
        'profiles/default/fee.ts',
        `Thrown at profiles/default/fee.ts:${lineOf('profiles/default/fee.ts', "'thrown by")}, in the function $fee`,
      ],
    ])
      assert.equal(thrown.split(line).length, 2, `${file}: ${line} stands once in ${thrown}`);
  });
