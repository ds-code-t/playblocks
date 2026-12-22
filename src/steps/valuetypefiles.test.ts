import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { read } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import { resetValueTypes, valueTypeDef } from '../lexicon/index.ts';
import { stepEngine } from './core.ts';
import { loadSelectorFiles, valueTypeFromFile } from './session.ts';

// A profile's own value types are loaded (the catalog leaves profile folders alone), and a
// project's value types are words of the grammar.
const dir = mkdtempSync(join(tmpdir(), 'pb-vtfiles-'));
after(() => rmSync(dir, { recursive: true, force: true }));
mkdirSync(join(dir, 'profiles', 'Pega', 'Claims'), { recursive: true });
for (const n of ['Pega', 'Pega/Claims'])
  writeFileSync(join(dir, 'profiles', n, 'profile.ts'), 'export default profile({});\n');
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

test("grammar.read and grammar.lookup know a file's value type where it is in force", async () => {
  const ask = async (...line: string[]) => {
    const r = await main(line, { out: () => {}, cwd: dir, env: {} });
    assert.ok(r.ok, JSON.stringify(r.err));
    return JSON.stringify(r.items);
  };
  const line = 'ensure "TK-1234" is a ticket-id';
  assert.match(await ask('grammar.read', line), /"ok":true/, "the project's own is in force");
  assert.match(await ask('grammar.lookup', 'ticket-id'), /"kind":"valuetype"/);
  assert.match(await ask('grammar.lookup', 'order-id', '--profile', 'Pega'), /"kind":"valuetype"/);
  assert.match(await ask('grammar.lookup', 'order-id'), /"found":0/, 'not outside Pega');
});

test('valuetypes.try reads the files and the profile in force', async () => {
  const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
  const pega = await run('valuetypes.try', 'order-id', 'PEGA-123456', '--profile', 'Pega');
  assert.ok(pega.ok, JSON.stringify(pega));
  assert.equal((pega.items as { whole: boolean }[])[0].whole, true);
  assert.equal((await run('valuetypes.try', 'ticket-id', 'TK-1234')).ok, true);
  assert.equal((await run('valuetypes.try', 'order-id', 'PEGA-123456')).ok, false, 'not without the profile');
});

test('the tools say of a type what a run would: a wrong example, a part it does not take, why a text is none', async (t) => {
  const { main } = await import('../cli/index.ts');
  const own = mkdtempSync(join(tmpdir(), 'pb-vttools-'));
  t.after(() => {
    rmSync(own, { recursive: true, force: true });
    resetValueTypes();
  });
  const run = async (...a: string[]) => {
    const r = await main(a, { out: () => {}, cwd: own, env: {} });
    return r as unknown as { items: Record<string, unknown>[]; err?: { msg: string } };
  };
  const write = (text: string) => writeFileSync(join(own, 'valuetypes.selectors.yaml'), text);
  write(`valueTypes:
  order-id:
    writings: ['ORD-\\d{4}']
    reads: { ORD-12345: ORD-12345 }
  rush-id: { of: order-id, writings: ['ORD-9\\d{3}'] }
  part-id: { writings: ['P\\d'], pattern: 'P' }
  item-id: { writings: ['I-\\d{3}'], reads: { I-123: I-123 } }
`);
  const wrong = /does not do what its examples say: "ORD-12345" cannot be read as order-id/;
  for (const line of [
    ['valuetypes.try', 'order-id', 'ORD-1234'],
    ['valuetypes.try', 'rush-id', 'ORD-9234'],
    ['valuetypes.generate', 'order-id'],
  ])
    assert.match((await run(...line)).err?.msg ?? '', wrong, line.join(' '));
  assert.match(
    (await run('valuetypes.try', 'part-id', 'P1')).err?.msg ?? '',
    /has pattern, which a value type/,
  );
  // One refused stops no other, and each stands in the list with why.
  assert.equal((await run('valuetypes.try', 'item-id', 'I-456')).items[0].whole, true);
  const made = await run('valuetypes.generate', 'item-id');
  assert.equal(made.items[0].value, 'I-123');
  const listed = Object.fromEntries((await run('valuetypes.list')).items.map((x) => [String(x.name), x]));
  assert.match(String(listed['order-id'].refused), wrong);
  assert.match(
    String(listed['part-id'].refused),
    /has pattern, which a value type does not take \(about, of, /,
  );
  assert.equal(listed['part-id'].from, 'valuetypes.selectors.yaml');
  assert.equal(listed['item-id'].refused, undefined);
  // Why a text is none of the type, in the words a step stops with.
  const why = async (type: string, text: string) => (await run('valuetypes.try', type, text)).items[0].why;
  assert.match(String(await why('number', '12 items')), /^"12 items" cannot be read as number$/);
  assert.match(String(await why('number', '$40')), /cannot be read as number: it is written as money/);
  assert.match(String(await why('item-id', 'X')), /"X" cannot be read as item-id/);
  assert.match(String(await why('zip-code', '99999')), /no place has that ZIP code/);
  assert.equal(await why('item-id', 'I-456'), undefined);
});

test('a type written as its name and a pattern alone is told each part it may have, once', () => {
  assert.throws(
    () => valueTypeFromFile('f.yaml', 'order-id', 'ORD-\\d{4}'),
    (e: Error) => {
      assert.match(e.message, /value type "order-id": is \{ about, of, writings, members, .*\}/);
      assert.equal(e.message.match(/\bnear\b/g)?.length, 1);
      return true;
    },
  );
});
