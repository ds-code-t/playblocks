import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { definitionsIn, projectDefinitions, saveDefinition, writeDefinition } from './source.ts';

const SRC = `import { component, defineFunction, defineStep, pb } from 'playblocks';

/** Sign in as someone. */
export async function signIn(page, user, password = 'x') {
  await pb('enter "{{user}}" into the "Name" Textbox');
}

export const checkout = component('Check out', async (page, cart) => {});

defineStep('set the {theme} theme', {
  help: 'Pick a colour theme.',
  slots: { theme: { type: 'choice', values: ['Light', 'Dark'], help: 'Which theme' } },
}, async ({ page }, theme) => {});

defineFunction('shout', { help: 'Capitals and !', params: [{ name: 'text', type: 'text' }] }, (text) => text.toUpperCase());
`;

test('the source reader finds steps, functions, components and plain functions without running them', () => {
  const defs = definitionsIn(SRC, 'flows.ts');
  const by = Object.fromEntries(defs.map((d) => [d.name, d]));
  assert.deepEqual(
    by.signIn.params.map((p) => p.name),
    ['page', 'user', 'password'],
  );
  assert.equal(by.signIn.title, 'Sign in as someone.');
  assert.equal(by.checkout.kind, 'component');
  assert.equal(by.checkout.title, 'Check out');
  assert.deepEqual(
    by.checkout.params.map((p) => p.name),
    ['page', 'cart'],
  );
  const step = by['set the {theme} theme'];
  assert.equal(step.kind, 'step');
  assert.equal(step.help, 'Pick a colour theme.');
  assert.deepEqual(step.params, [
    { name: 'theme', type: 'choice', values: ['Light', 'Dark'], help: 'Which theme' },
  ]);
  assert.equal(by.shout.kind, 'function');
  assert.deepEqual(by.shout.params, [{ name: 'text', type: 'text' }]);
});

test('the builder writes ordinary defineStep and defineFunction code that reads back the same', (t) => {
  const step = writeDefinition({
    kind: 'step',
    name: 'pick the {size} size',
    help: "Choose a size (it's required).",
    params: [{ name: 'size', type: 'choice', values: ['S', 'M'], help: 'The size' }],
    body: `await pb('click the "{{size}}" Button');`,
    returns: '{{size}}',
  });
  assert.match(step, /data\.set\('size', size\);/);
  assert.match(step, /return resolve\('\{\{size\}\}'\);/);
  const back = definitionsIn(step, 'x.ts')[0];
  assert.equal(back.sentence, 'pick the {size} size');
  assert.equal(back.help, "Choose a size (it's required).");
  assert.deepEqual(back.params, [{ name: 'size', type: 'choice', values: ['S', 'M'], help: 'The size' }]);
  const fn = writeDefinition({
    kind: 'function',
    name: 'initials',
    params: [
      { name: 'first', type: 'text' },
      { name: 'last', type: 'text' },
    ],
    body: 'return first[0] + last[0];',
  });
  const f = definitionsIn(fn, 'y.ts')[0];
  assert.equal(f.kind, 'function');
  assert.deepEqual(
    f.params.map((p) => p.name),
    ['first', 'last'],
  );
  const dir = tempDir(t, 'pb-builder-');
  const r = saveDefinition(dir, join(dir, 'blocks'), {
    kind: 'function',
    name: 'initials',
    params: [],
    body: 'return 1;',
  });
  assert.equal(r.file, 'blocks/initials.ts');
  assert.throws(
    () =>
      saveDefinition(dir, join(dir, 'blocks'), { kind: 'function', name: 'initials', params: [], body: '' }),
    /already exists/,
  );
  assert.match(readFileSync(join(dir, r.file), 'utf8'), /defineFunction/);
  assert.equal(projectDefinitions(dir)[0].name, 'initials');
});
