import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { definitionsIn, projectDefinitions, saveDefinition, writeDefinition } from './source.ts';

const SRC = `import { flow, defineFunction, pb } from 'playblocks';

/** Sign in as someone. */
export async function signIn(page, user, password = 'x') {
  await pb('enter "{{user}}" into the "Name" Textbox');
}

export const checkout = flow('Check out', { inputs: { cart: { kind: 'data', help: 'What is bought.' }, coupon: { kind: 'text', default: '' } } }, async () => {});

defineFunction('shout', { help: 'Capitals and !', params: [{ name: 'text', kind: 'text' }] }, (text) => text.toUpperCase());
`;

test('the source reader finds functions, flows and plain functions without running them', () => {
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
  assert.equal(by.shout.kind, 'function');
  assert.deepEqual(by.shout.params, [{ name: 'text', kind: 'text' }]);
});

test('the builder writes ordinary defineFunction code that reads back the same', (t) => {
  const fn = writeDefinition({
    name: 'initials',
    help: "A name's first letters (it's short).",
    params: [
      { name: 'first', kind: 'text', help: 'The first name' },
      { name: 'size', kind: 'S/M' },
    ],
    body: 'return first[0] + size;',
    gives: 'text',
  });
  const f = definitionsIn(fn, 'y.ts')[0];
  assert.equal(f.kind, 'function');
  assert.equal(f.help, "A name's first letters (it's short).");
  assert.equal(f.gives, 'text');
  assert.deepEqual(f.params, [
    { name: 'first', kind: 'text', help: 'The first name' },
    { name: 'size', kind: 'S/M' },
  ]);
  const dir = tempDir(t, 'pb-builder-');
  const r = saveDefinition(dir, join(dir, 'blocks'), {
    name: 'initials',
    params: [],
    body: 'return 1;',
  });
  assert.equal(r.file, 'blocks/initials.ts');
  assert.throws(
    () => saveDefinition(dir, join(dir, 'blocks'), { name: 'initials', params: [], body: '' }),
    /already exists/,
  );
  assert.match(readFileSync(join(dir, r.file), 'utf8'), /defineFunction/);
  assert.equal(projectDefinitions(dir)[0].name, 'initials');
});
