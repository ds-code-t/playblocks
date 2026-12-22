import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { main } from '../cli/index.ts';
import { compare, removeValueType, useLocale } from '../lexicon/index.ts';

// What a value type says as data is written in its file and as blocks: its tolerance, precision,
// what "about" allows, its unit and units, and, for a money sign's spelling, the currency the sign
// stands for; with no generator, it makes one up from its examples.
const dir = mkdtempSync(join(tmpdir(), 'pb-vtfile-'));
after(() => {
  removeValueType('eur-amount');
  removeValueType('cad-dollar');
  rmSync(dir, { recursive: true, force: true });
});
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });

test('a spelling of money is a variant read by money, compared with its own tolerance', async () => {
  const r = await run(
    'valuetypes.save',
    'eur-amount',
    'EUR \\d+(?:\\.\\d+)?',
    '--of',
    'money',
    '--tolerance',
    '0.01',
    '--reads',
    '{"EUR 40":"€40.00"}',
  );
  assert.ok(r.ok, JSON.stringify(r));
  const yaml = readFileSync(join(dir, 'valuetypes.selectors.yaml'), 'utf8');
  assert.match(yaml, /tolerance: 0\.01/);
  assert.equal(compare('equals', 'EUR 40.0040', '40 EUR', { as: 'eur-amount' }), true);
  assert.equal(compare('equals', 'EUR 40.5', '40 EUR', { as: 'eur-amount' }), false);
  assert.equal(compare('greater than', 'EUR 41', '40 EUR', { as: 'eur-amount' }), true);
  const listed = ((await run('valuetypes.list')).items as Record<string, unknown>[]).find(
    (t) => t.name === 'eur-amount',
  )!;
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
  const r = await run(
    'valuetypes.save',
    'cad-dollar',
    '[+-]?\\$\\s?[+-]?\\d+(?:\\.\\d+)?',
    '--of',
    'dollar-sign',
    '--currency',
    'CAD',
  );
  assert.ok(r.ok, JSON.stringify(r));
  assert.match(readFileSync(join(dir, 'valuetypes.selectors.yaml'), 'utf8'), /currency: CAD/);
  assert.equal(compare('equals', '$10', '10 CAD', { as: 'money' }), true);
  assert.equal(compare('equals', '$10', '10 USD', { as: 'money' }), false);
});

test('a value type spelt like a word of another kind is refused: one name, one meaning', async () => {
  const r = await run('valuetypes.save', 'click', '\\d+');
  assert.equal(r.ok, false);
  assert.match(String(r.err?.msg), /spelt like the verb "click"/);
});

test('a bad data part is refused with what it is', async () => {
  for (const [args, why] of [
    [['--tolerance', '-1'], /tolerance \(two values within\) is a number, 0 or more/],
    [['--near', '{"share":0.1}'], /near is \{ fraction, by \}/],
    [['--units', '{"kg":0}'], /units \(.*\) is \{ word: size \}/],
    [['--currency', 'dollars'], /currency is a three-letter currency code/],
  ] as const) {
    const r = await run('valuetypes.save', 'weight-x', '\\d+ kg', ...args);
    assert.equal(r.ok, false, JSON.stringify(args));
    assert.match(String(r.err?.msg), why);
  }
});
