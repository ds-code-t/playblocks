import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { read } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import { compare, resetValueTypes, useLocale, valueTypeDef } from '../lexicon/index.ts';
import { stepEngine } from './core.ts';

// A value type is a definition of a profile, in force where the profile is: it is a word of the grammar
// there, its parts are its data and its code, and one that is wrong is told as a run would tell it.
const cleanup = { after: (fn: () => void) => after(fn) };
const dir = tempDir(cleanup, 'pb-vtfiles-');
after(resetValueTypes);
const callIn =
  (cwd: string) =>
  async (...a: string[]) =>
    (await main(a, { out: () => {}, cwd, env: {} })) as unknown as {
      ok: boolean;
      items: Record<string, unknown>[];
      err?: { msg: string };
    };
const run = callIn(dir);
const add = (key: string, value: object, ...more: string[]) =>
  run('defs.add', 'project', '--kind', 'value type', '--key', key, '--value', JSON.stringify(value), ...more);

defineIn(dir, 'value type', 'ticket-id', { writings: ['TK-\\d{4}'] });
defineIn(dir, 'value type', 'order-id', { writings: ['PEGA-\\d{6}'] }, 'Pega');
defineIn(dir, 'shortcut', 'Nothing', { otherwise: 'F9' }, 'Pega/Claims');

test("a value type is in force where its profile is: the project's everywhere, a profile's there and inside", () => {
  resetValueTypes();
  for (const chain of [['default'], ['default', 'Pega'], ['default', 'Pega', 'Pega/Claims']])
    stepEngine(dir, chain);
  assert.deepEqual(valueTypeDef('ticket-id', [])?.writings, ['TK-\\d{4}']);
  assert.equal(valueTypeDef('order-id', [])?.writings, undefined, 'not outside Pega');
  assert.deepEqual(valueTypeDef('order-id', ['Pega'])?.writings, ['PEGA-\\d{6}']);
  assert.deepEqual(
    valueTypeDef('order-id', ['Pega', 'Pega/Claims'])?.writings,
    ['PEGA-\\d{6}'],
    'nested profiles inherit',
  );
});

test('it is a word of the grammar where it is in force', () => {
  const line = (t: string) => `save every ${t} in the Text containing "Order" as "ids"`;
  assert.ok(read(stepEngine(dir, ['default']), line('ticket-id')).ok, 'a project value type is a word');
  assert.ok(
    read(stepEngine(dir, ['default', 'Pega']), line('order-id')).ok,
    "Pega's value type is a word under Pega",
  );
  assert.equal(read(stepEngine(dir, ['default']), line('order-id')).ok, false, 'and not outside it');
});

test('grammar.read, grammar.lookup and valuetypes.try know it where it is in force', async () => {
  const ask = async (...line: string[]) => {
    const r = await run(...line);
    assert.ok(r.ok, JSON.stringify(r.err));
    return JSON.stringify(r.items);
  };
  const line = 'ensure "TK-1234" is a ticket-id';
  assert.match(await ask('grammar.read', line), /"ok":true/, "the project's own is in force");
  assert.match(await ask('grammar.lookup', 'ticket-id'), /"kind":"valuetype"/);
  assert.match(await ask('grammar.lookup', 'order-id', '--profile', 'Pega'), /"kind":"valuetype"/);
  assert.match(await ask('grammar.lookup', 'order-id'), /"found":0/, 'not outside Pega');
  const pega = await run('valuetypes.try', 'order-id', 'PEGA-123456', '--profile', 'Pega');
  assert.equal(pega.items[0].whole, true);
  assert.equal((await run('valuetypes.try', 'ticket-id', 'TK-1234')).ok, true);
  assert.equal((await run('valuetypes.try', 'order-id', 'PEGA-123456')).ok, false, 'not without the profile');
});

test('the tools say of a type what a run would: a wrong example, a part it does not take, why a text is none', async (t) => {
  const own = tempDir(t, 'pb-vttools-');
  const ask = callIn(own);
  defineIn(own, 'value type', 'order-id', {
    writings: ['ORD-\\d{4}'],
    reads: { 'ORD-12345': 'ORD-12345' },
  });
  defineIn(own, 'value type', 'rush-id', { of: 'order-id', writings: ['ORD-9\\d{3}'] });
  defineIn(own, 'value type', 'part-id', { writings: ['P\\d'], pattern: 'P' });
  defineIn(own, 'value type', 'item-id', { writings: ['I-\\d{3}'], reads: { 'I-123': 'I-123' } });
  const wrong = /order-id\.ts: .*does not do what its examples say: "ORD-12345" cannot be read as order-id/;
  for (const line of [
    ['valuetypes.try', 'order-id', 'ORD-1234'],
    ['valuetypes.generate', 'order-id'],
  ])
    assert.match((await ask(...line)).err?.msg ?? '', wrong, line.join(' '));
  const part = /part-id\.ts: not a value type: "pattern" is no part of a value type \(its parts: about, of, /;
  assert.match((await ask('valuetypes.try', 'part-id', 'P1')).err?.msg ?? '', part);
  // One refused stops no other, and each stands in the list with why.
  assert.equal((await ask('valuetypes.try', 'item-id', 'I-456')).items[0].whole, true);
  const made = await ask('valuetypes.generate', 'item-id');
  assert.equal(made.items[0].value, 'I-123');
  const listed = Object.fromEntries((await ask('valuetypes.list')).items.map((x) => [String(x.name), x]));
  assert.match(String(listed['order-id'].refused), wrong);
  assert.match(String(listed['part-id'].refused), part);
  assert.equal(listed['part-id'].from, 'profiles/default/value-types/part-id.ts');
  assert.equal(listed['item-id'].refused, undefined);
  // A step stops at it, and check says each by its file.
  assert.match((await ask('parse', 'click the Button')).err?.msg ?? '', /order-id|part-id/);
  const said = (await ask('check')).items.map((x) => `${x.file}: ${x.problem}`).join('\n');
  assert.match(said, /value-types\/part-id\.ts: not a value type: "pattern"/);
  assert.match(said, /value-types\/order-id\.ts: .*does not do what its examples say/);
  // Why a text is none of the type, in the words a step stops with.
  const why = async (type: string, text: string) => (await ask('valuetypes.try', type, text)).items[0].why;
  assert.match(String(await why('number', '12 items')), /^"12 items" cannot be read as number$/);
  assert.match(String(await why('number', '$40')), /cannot be read as number: it is written as money/);
  assert.match(String(await why('item-id', 'X')), /"X" cannot be read as item-id/);
  assert.match(String(await why('zip-code', '99999')), /no place has that ZIP code/);
  assert.equal(await why('item-id', 'I-456'), undefined);
});

test('a spelling of money is a variant read by money, compared with its own tolerance', async () => {
  const r = await add('eur-amount', {
    writings: ['EUR \\d+(?:\\.\\d+)?'],
    of: 'money',
    tolerance: 0.01,
    reads: { 'EUR 40': '€40.00' },
  });
  assert.ok(r.ok, JSON.stringify(r));
  assert.match(readFileSync(join(dir, String(r.items[0].file)), 'utf8'), /tolerance: 0\.01/);
  assert.equal(compare('equals', 'EUR 40.0040', '40 EUR', { as: 'eur-amount' }), true);
  assert.equal(compare('equals', 'EUR 40.5', '40 EUR', { as: 'eur-amount' }), false);
  assert.equal(compare('greater than', 'EUR 41', '40 EUR', { as: 'eur-amount' }), true);
  const listed = (await run('valuetypes.list')).items.find((t) => t.name === 'eur-amount')!;
  assert.equal(listed.tolerance, 0.01);
  // Made up from its examples: not a code part.
  assert.deepEqual(listed.code, []);
  const made = await run('valuetypes.generate', 'eur-amount');
  assert.ok(made.ok, JSON.stringify(made));
  assert.match(JSON.stringify(made.items), /EUR 40/);
});

test('a project says what a money sign stands for: a variant of the sign with its currency', async () => {
  // $ stands for itself unless the locale says otherwise (the us locale: USD).
  assert.throws(() => compare('equals', '$10', '10 USD', { as: 'money' }), /nothing says which currency/);
  useLocale(() => ({ currencySigns: { $: 'USD' } }));
  try {
    assert.equal(compare('equals', '$10', '10 USD', { as: 'money' }), true);
  } finally {
    useLocale(() => ({}));
  }
  const r = await add('cad-dollar', {
    writings: ['[+-]?\\$\\s?[+-]?\\d+(?:\\.\\d+)?'],
    of: 'dollar-sign',
    currency: 'CAD',
  });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(compare('equals', '$10', '10 CAD', { as: 'money' }), true);
  assert.equal(compare('equals', '$10', '10 USD', { as: 'money' }), false);
  // Taken back, the sign stands for nothing again.
  assert.ok((await run('defs.change', 'project/value-type/cad-dollar', '--action', 'inherit')).ok);
  await run('valuetypes.list');
  assert.throws(() => compare('equals', '$10', '10 CAD', { as: 'money' }), /nothing says which currency/);
});

test('one spelt like a word of another kind is refused, of PlayBlocks or of the profile: one name, one meaning', async () => {
  assert.match(String((await add('click', { writings: ['\\d+'] })).err?.msg), /spelt like the verb "click"/);
  defineIn(dir, 'state', 'archived', { about: 'Archived.', meaning: { shows: '.archived' } });
  const r = await add('archived', { writings: ['\\d+'] });
  assert.match(String(r.err?.msg), /spelt like the state "archived"/);
});

test('a bad part is refused with what it is', async () => {
  for (const [part, why] of [
    [{ tolerance: -1 }, /"tolerance" \(two values within\) is a number, 0 or more/],
    [{ near: { share: 0.1 } }, /"near" is \{ fraction, by \}/],
    [{ units: { kg: 0 } }, /"units" \(.*\) is \{ word: size \}/],
    [{ currency: 'dollars' }, /"currency" is a three-letter currency code/],
    [{ tags: ['nope'] }, /carries the tag "nope", which is not in the tag library/],
    [{ plural: 'Weights X' }, /"plural" is one word in lowercase/],
  ] as const) {
    const r = await add('weight-x', { writings: ['\\d+ kg'], ...part });
    assert.equal(r.ok, false, JSON.stringify(part));
    assert.match(String(r.err?.msg), why);
  }
  assert.match(
    String((await add('Weight', { writings: ['\\d+'] })).err?.msg),
    /no name of a value type: lowercase/,
  );
  assert.match(String((await add('empty-one', { about: 'x' })).err?.msg), /neither how it is written/);
});

test('one that starts from the type above changes the parts it gives, and gives it back when it goes', async () => {
  const r = await add('money', { above: 'PlayBlocks', tolerance: 5 });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(compare('equals', '40 EUR', '43 EUR', { as: 'money' }), true);
  // A copy says the same thing: what reads it is PlayBlocks' own code, which no file holds.
  const copied = await run('defs.copy', 'project/value-type/money', '--to', 'project/Pega');
  assert.ok(copied.ok, JSON.stringify(copied));
  assert.match(
    readFileSync(join(dir, String(copied.items[0].file)), 'utf8'),
    /above: 'PlayBlocks',[\s\S]*tolerance: 5|tolerance: 5,[\s\S]*above: 'PlayBlocks'/,
  );
  const other = await run('defs.copy', 'PlayBlocks/value-type/money', '--to', 'project', '--key', 'cash');
  assert.match(String(other.err?.msg), /not copied under another name/);
  for (const at of ['project', 'project/Pega'])
    assert.ok((await run('defs.change', `${at}/value-type/money`, '--action', 'inherit')).ok);
  await run('valuetypes.list');
  assert.equal(compare('equals', '40 EUR', '43 EUR', { as: 'money' }), false);
});

test('its code is kept by its path, and a tool says that it runs only in a test', async () => {
  const code = { narrows: '(plain) => (Number(plain) % 2 ? undefined : "it is even")' };
  const r = await add('odd-id', { writings: ['\\d+'] }, '--code', JSON.stringify(code));
  assert.ok(r.ok, JSON.stringify(r));
  const shown = (await run('defs.show', 'project/value-type/odd-id')).items[0];
  assert.deepEqual([shown.parts, shown.code], [{ writings: ['\\d+'] }, code]);
  assert.deepEqual((await run('valuetypes.list')).items.find((x) => x.name === 'odd-id')?.code, ['narrows']);
  assert.match(
    String((await run('valuetypes.try', 'odd-id', '13')).err?.msg),
    /the `narrows` of "odd-id" is code \(profiles\/default\/value-types\/odd-id\.ts\), and it runs only in a test/,
  );
  const plain = await add('odd-id', { writings: ['\\d+'], narrows: 'it is even' });
  assert.match(String(plain.err?.msg), /"narrows" \(what a variant leaves out\) is code/);
});
