import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { definitionsIn, definitionSource, flowsDeclared, projectDefinitions } from './source.ts';

const SRC = `import { flow, pb } from 'playblocks';

/** Sign in as someone. */
export async function signIn(page, user, password = 'x') {
  await pb('enter "{{user}}" into the "Name" Textbox');
}

export const checkout = flow('Check out', { inputs: { cart: { kind: 'data', help: 'What is bought.' }, coupon: { kind: 'text', default: '' } } }, async () => {});
`;

test('the source reader finds flows and plain functions without running them', () => {
  const defs = definitionsIn(SRC, 'flows.ts');
  const by = Object.fromEntries(defs.map((d) => [d.name, d]));
  assert.deepEqual(
    by.signIn.params.map((p) => p.name),
    ['page', 'user', 'password'],
  );
  assert.equal(by.signIn.title, 'Sign in as someone.');
  assert.equal(by.checkout.kind, 'flow');
  assert.equal(by.checkout.title, 'Check out');
  assert.deepEqual(by.checkout.params, [
    { name: 'cart', kind: 'data', help: 'What is bought.' },
    { name: 'coupon', kind: 'text' },
  ]);
});

test("a project's template functions are listed with its flows, each with what it takes and gives, from its file", async (t) => {
  const dir = tempDir(t, 'pb-functions-');
  // As the window's builder makes one.
  const e = await main(
    [
      'defs.add',
      'project',
      '--kind',
      'template function',
      '--key',
      'initials',
      '--value',
      JSON.stringify({
        about: "A name's first letters (it's short).",
        inputs: { first: { kind: 'text', help: 'The first name' }, size: { kind: 'small/large' } },
        gives: 'text',
      }),
      '--code',
      JSON.stringify({ run: '({ first, size }) => {\n    return first[0] + size;\n  }' }),
    ],
    { out: () => {}, cwd: dir, env: {} },
  );
  assert.ok(e.ok, JSON.stringify(e.err));
  const [f] = projectDefinitions(dir);
  assert.deepEqual(
    [f.kind, f.name, f.help, f.gives, f.file],
    [
      'function',
      'initials',
      "A name's first letters (it's short).",
      'text',
      'profiles/default/template-functions/initials.ts',
    ],
  );
  assert.deepEqual(f.params, [
    { name: 'first', kind: 'text', help: 'The first name' },
    { name: 'size', kind: 'small/large' },
  ]);
  const { text } = definitionSource(dir, 'initials');
  assert.equal(text, readFileSync(join(dir, f.file), 'utf8'));
  assert.match(
    text,
    /\n {2}run: \(\{ first, size \}\) => \{\n {4}return first\[0\] \+ size;\n {2}\},\n\}\);\n$/,
  );
});

test('the flows of a file are read once for as long as it stands as it is', (t) => {
  const cwd = tempDir(t, 'pb-flows-');
  const file = join(cwd, 'pay.ts');
  const write = (kind: string) =>
    writeFileSync(
      file,
      `import { flow } from 'playblocks';\nflow('Pay', { inputs: { n: { kind: '${kind}' } } }, async () => {});\n`,
    );
  const inputs = () => flowsDeclared(cwd).declared.get('Pay')?.inputs;
  write('text');
  const first = inputs();
  assert.equal(first?.n.kind, 'text');
  assert.equal(inputs(), first);
  write('number');
  assert.equal(inputs()?.n.kind, 'number');
  // What only running the file tells of one input leaves all of them to it.
  writeFileSync(file, `flow('Pay', { inputs: { n: N, m: { kind: 'text' } } }, async () => {});\n`);
  assert.equal(inputs(), undefined);
});
