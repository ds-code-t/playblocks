import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { main } from '../cli/index.ts';
import { compareTyped, removeValueType } from '../lexicon/index.ts';

// The open gaps, built (2026-12-17): what a value type says as data is written in its file and as
// blocks: its tolerance, precision, what "about" allows, its unit and units, and how a variant's
// writing reads as its parent's (readsAs); with no generator, it makes one up from its examples.
const dir = mkdtempSync(join(tmpdir(), 'pb-vtfile-'));
after(() => {
  removeValueType('eur-amount');
  rmSync(dir, { recursive: true, force: true });
});
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });

test('a variant written differently reads as its parent through readsAs, compared with its own tolerance', async () => {
  const r = await run(
    'valuetypes.save',
    'eur-amount',
    '(EUR) (\\d+(?:\\.\\d+)?)',
    '--of',
    'money',
    '--readsAs',
    '$2 $1',
    '--tolerance',
    '0.01',
    '--examples',
    'EUR 40',
  );
  assert.ok(r.ok, JSON.stringify(r));
  const yaml = readFileSync(join(dir, 'valuetypes.selectors.yaml'), 'utf8');
  assert.match(yaml, /readsAs: \$2 \$1/);
  assert.match(yaml, /tolerance: 0\.01/);
  assert.equal(compareTyped('equals', 'EUR 40.004', '40 EUR', 'eur-amount'), true);
  assert.equal(compareTyped('equals', 'EUR 40.5', '40 EUR', 'eur-amount'), false);
  assert.equal(compareTyped('greater than', 'EUR 41', '40 EUR', 'eur-amount'), true);
  const listed = ((await run('valuetypes.list')).items as Record<string, unknown>[]).find(
    (t) => t.name === 'eur-amount',
  )!;
  assert.equal(listed.readsAs, '$2 $1');
  assert.equal(listed.tolerance, 0.01);
  // Made up from its examples: not a code part.
  assert.deepEqual(listed.code, []);
  const made = await run('valuetypes.generate', 'eur-amount');
  assert.ok(made.ok, JSON.stringify(made));
  assert.match(JSON.stringify(made.items), /EUR 40/);
});

test('a bad data part is refused with what it is', async () => {
  for (const [args, why] of [
    [['--tolerance', '-1'], /tolerance \(two values within\) is a number, 0 or more/],
    [['--near', '{"share":0.1}'], /near is \{ fraction, by \}/],
    [['--units', '{"kg":0}'], /units \(.*\) is \{ word: size \}/],
    [['--readsAs', '$1'], /readsAs is a replacement/],
  ] as const) {
    const r = await run('valuetypes.save', 'weight-x', '\\d+ kg', ...args);
    assert.equal(r.ok, false, JSON.stringify(args));
    assert.match(String(r.err?.msg), why);
  }
});
