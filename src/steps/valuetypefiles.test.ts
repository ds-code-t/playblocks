import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { read } from '../backbone/index.ts';
import { resetValueTypes, valueTypeDef } from '../lexicon/index.ts';
import { stepEngine } from './core.ts';
import { loadSelectorFiles } from './session.ts';

// A profile's own value types are loaded (the catalog leaves profile folders alone), and a
// project's value types are words of the grammar.
const dir = mkdtempSync(join(tmpdir(), 'pb-vtfiles-'));
after(() => rmSync(dir, { recursive: true, force: true }));
mkdirSync(join(dir, 'profiles', 'Pega', 'Claims'), { recursive: true });
writeFileSync(
  join(dir, 'valuetypes.selectors.yaml'),
  "valueTypes:\n  ticket-id:\n    writings: ['TK-\\d{4}']\n",
);
writeFileSync(
  join(dir, 'profiles', 'Pega', 'valuetypes.selectors.yaml'),
  "valueTypes:\n  order-id:\n    writings: ['PEGA-\\d{6}']\n",
);

test("value types load from the project's file and from profile folders, each scoped where it belongs", async () => {
  resetValueTypes();
  await loadSelectorFiles(dir);
  assert.deepEqual(valueTypeDef('ticket-id', [])?.writings, ['TK-\\d{4}']);
  assert.equal(valueTypeDef('order-id', [])?.writings, undefined, 'not outside Pega');
  assert.deepEqual(valueTypeDef('order-id', ['Pega'])?.writings, ['PEGA-\\d{6}']);
  assert.deepEqual(
    valueTypeDef('order-id', ['Pega', 'Pega/Claims'])?.writings,
    ['PEGA-\\d{6}'],
    'nested profiles inherit',
  );
});

test('those value types are words of the grammar where they are in force', async () => {
  await loadSelectorFiles(dir);
  const line = (t: string) => `save every ${t} Match in the Text containing "Order" as "ids"`;
  assert.ok(read(stepEngine(dir, ['default']), line('ticket-id')).ok, 'a project value type is a word');
  assert.ok(
    read(stepEngine(dir, ['default', 'Pega']), line('order-id')).ok,
    "Pega's value type is a word under Pega",
  );
  assert.equal(read(stepEngine(dir, ['default']), line('order-id')).ok, false, 'and not outside it');
});

test('valuetypes.try reads the files and the profile in force', async () => {
  const { main } = await import('../cli/index.ts');
  const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
  const pega = await run('valuetypes.try', 'order-id', 'PEGA-123456', '--profile', 'Pega');
  assert.ok(pega.ok, JSON.stringify(pega));
  assert.equal((pega.items as { whole: boolean }[])[0].whole, true);
  assert.equal((await run('valuetypes.try', 'ticket-id', 'TK-1234')).ok, true);
  assert.equal((await run('valuetypes.try', 'order-id', 'PEGA-123456')).ok, false, 'not without the profile');
});
