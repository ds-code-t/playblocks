// A refused line comes with the nearest lines that do read: the line with one small change, each
// one checked by reading it. The reader itself never guesses: a hint is offered, never applied.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineFor, read } from './index.ts';

const engine = engineFor();
const hints = (line: string): string[] => {
  const r = read(engine, line);
  assert.ok(!r.ok, `${line} should not read`);
  return r.tryThis ?? [];
};

test('a joiner in the wrong place: the hint puts the comma in, takes it out, or adds `that`', () => {
  assert.deepEqual(hints('ensure the Row is checked and the Cell is visible'), [
    'ensure the Row is checked, and the Cell is visible',
  ]);
  assert.deepEqual(hints('ensure the Row contains "Dan", and is enabled'), [
    'ensure the Row contains "Dan" and is enabled',
  ]);
  assert.deepEqual(hints('click the Row that is checked and is enabled'), [
    'click the Row that is checked and that is enabled',
  ]);
  // A comma where a joiner belongs.
  assert.deepEqual(hints('select "Red", "Blue" from the "Colors" Dropdown'), [
    'select "Red" and "Blue" from the "Colors" Dropdown',
    'select "Red" or "Blue" from the "Colors" Dropdown',
  ]);
});

test('two joiners in one list: the hint puts what the first joined in parentheses', () => {
  assert.deepEqual(hints('wait for the "A" Button and the "B" Button or 1 second'), [
    'wait for (the "A" Button and the "B" Button) or 1 second',
  ]);
  assert.deepEqual(hints('ensure the Row is visible and checked or enabled'), [
    'ensure the Row is (visible and checked) or enabled',
  ]);
  assert.deepEqual(hints('click the Row with the "A" Button or the "B" Button and the "C" Button'), [
    'click the Row with (the "A" Button or the "B" Button) and the "C" Button',
    'click (the Row with the "A" Button or the "B" Button) and the "C" Button',
  ]);
});

test('a missing grammar word: the hint puts it in where the line stops, or one word before', () => {
  assert.deepEqual(hints(`ensure the Rows' count is greater 5`), [
    `ensure the Rows' count is greater than 5`,
  ]);
  assert.deepEqual(hints('wait 1 second'), ['wait for 1 second']);
  // The count word of a check stands before the number, one word before the stop.
  assert.equal(hints('ensure the Row contains 3 Cells')[0], 'ensure the Row contains exactly 3 Cells');
  assert.equal(hints('ensure 3 Rows are visible')[0], 'ensure exactly 3 Rows are visible');
  // After `is`, a noun needs its article.
  assert.equal(hints('ensure the Row is Row #2')[0], 'ensure the Row is the Row #2');
  // An ordering word after a noun needs `that is`: two words.
  assert.ok(
    hints('ensure the Cell with a number greater than 5 is visible').includes(
      'ensure the Cell with a number that is greater than 5 is visible',
    ),
  );
  // A check after a comma needs its mode word again, or `then`.
  assert.deepEqual(hints('ensure the Row is checked, the Cell is visible').slice(0, 1), [
    'ensure the Row is checked, ensure the Cell is visible',
  ]);
});

test('a how-many word in front of a reference: the hint writes it as it stands before `of`, and an article goes', () => {
  for (const [line, instead] of [
    ['wait for no {{b}}', 'wait for none of {{b}}'],
    ['ensure no {{b}} exists', 'ensure none of {{b}} exists'],
    ['ensure every {{b}} is visible', 'ensure all of {{b}} is visible'],
    ['ensure the Row contains no {{b}}', 'ensure the Row contains none of {{b}}'],
    ['click every {{b}}', 'click all of {{b}}'],
    ['click 2 {{b}}', 'click 2 of {{b}}'],
    ['ensure exactly 2 {{b}} are visible', 'ensure exactly 2 of {{b}} are visible'],
    ['click the {{b}}', 'click {{b}}'],
    ['in the {{b}}, click the "Go" Button', 'in {{b}}, click the "Go" Button'],
  ])
    assert.deepEqual(hints(line), [instead]);
});

test('two words the wrong way round, and a word spelt nearly right', () => {
  assert.equal(hints('click the Row "Dan"')[0], 'click the "Dan" Row');
  assert.deepEqual(hints('clik the Row'), ['click the Row', 'clicks the Row']);
  assert.deepEqual(hints('click teh Row'), ['click the Row']);
});

test('a thing in a place of its own where a bare one stands goes in parentheses', () => {
  assert.deepEqual(hints('ensure 5 is between the 2nd Cell number in the 2nd Row and 50'), [
    'ensure 5 is between (the 2nd Cell number in the 2nd Row) and 50',
  ]);
  assert.deepEqual(hints('ensure 5 is between 3 and the 2nd Cell number in the 2nd Row'), [
    'ensure 5 is between 3 and (the 2nd Cell number in the 2nd Row)',
  ]);
});

test('every hint reads; a line with no near reading has none; a line that reads has none', () => {
  const lines = [
    'ensure the Row is checked and the Cell is visible',
    'ensure the Row contains 3 Cells',
    'click the Row "Dan"',
    'ensure the Row is Row #2',
    'click the Row with 2 Cells',
    'ensure the Row is checked, the Cell is visible',
  ];
  for (const line of lines)
    for (const h of hints(line)) {
      assert.notEqual(h, line);
      assert.equal(read(engine, h).ok, true, `${h} (hint for: ${line})`);
    }
  // At most three, and none where a single small change does not make the line read.
  for (const line of lines) assert.ok(hints(line).length <= 3);
  assert.deepEqual(hints('click the Wibble'), []);
  assert.deepEqual(hints('click at least 3 Buttons'), []);
  assert.deepEqual(hints('the of and is'), []);
  // Hints can be turned off, and a hint never asks for hints of its own.
  const plain = read(engine, 'wait 1 second', { hints: false });
  assert.ok(!plain.ok && plain.tryThis === undefined);
  const fine = read(engine, 'wait for 1 second');
  assert.ok(fine.ok && !('tryThis' in fine));
});

test('a hint puts in grammar words only: never a relation, a name, `not` or `as`, and never a second step', () => {
  // An article, not a relation between the two nouns, and not `not`.
  assert.deepEqual(hints('ensure the Row is Row #2'), [
    'ensure the Row is the Row #2',
    'ensure the Row is a Row #2',
  ]);
  // The count word, not a relation before the type.
  assert.deepEqual(hints('click the Row with 2 Cells'), ['click the Row with exactly 2 Cells']);
  // The mode word, and not `else` with it.
  assert.deepEqual(hints('the Row is checked'), ['ensure the Row is checked']);
  // A word with a meaning is put in only where it finishes a word of several: the verb `wait for`.
  assert.deepEqual(hints('wait 1 second'), ['wait for 1 second']);
  for (const line of [
    'click the Row "Dan"',
    'click the Table Row',
    'click the Row the Cell',
    'ensure the Row contains 3 Cells',
  ])
    for (const h of hints(line)) {
      assert.doesNotMatch(h, / (from|with|of|for|in|as|not) /, `${h} (hint for: ${line})`);
      assert.doesNotMatch(h, /then ensure|else /, `${h} (hint for: ${line})`);
    }
});

test('a comma another member of a list stands after: its joiner is offered, and no verb of its own', () => {
  assert.deepEqual(hints('wait for the "A" Text, the "B" Text and the "C" Text'), [
    'wait for the "A" Text and the "B" Text and the "C" Text',
  ]);
  assert.deepEqual(hints('click the "A" Button, the "B" Button'), [
    'click the "A" Button and the "B" Button',
    'click the "A" Button or the "B" Button',
  ]);
  assert.deepEqual(hints('in the "A" Section, the "B" Button'), [
    'in the "A" Section, ensure the "B" Button',
  ]);
});

test('a unit after the number a reference holds: the two go in quotes, said to be of their kind', () => {
  assert.deepEqual(hints('wait for "{{n}}" seconds'), ['wait for "{{n}} seconds" duration']);
  assert.deepEqual(hints('wait for {{n}} minutes'), ['wait for "{{n}} minutes" duration']);
  assert.deepEqual(hints("wait for '{{n}}' seconds"), ['wait for "{{n}} seconds" duration']);
  assert.deepEqual(hints('save "2.5" megabytes as "s"'), ['save "2.5 megabytes" size as "s"']);
  // Where that does not read either, no line without the unit is offered for it.
  assert.deepEqual(hints('click "{{n}}" seconds'), []);
});
