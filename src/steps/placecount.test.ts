// How many of a thing a line looks in, or a phrase in parentheses names: which words may say it where, and
// what a line that says one thing is in several at once is told as it is written.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hintsFor } from './hints.ts';
import { parseSentence } from './grammar.ts';

const first = (line: string) => {
  const [a] = parseSentence(line).actions;
  return a.group?.[0] ?? a;
};
const refused = (line: string, why: RegExp) => assert.throws(() => parseSentence(line), why, line);

test('a context says how many places there are, and a word that names none is refused', () => {
  const count = (line: string) => {
    const q = first(line).lex?.query;
    return q?.kind === 'thing' ? (q.count ?? q.quant) : undefined;
  };
  assert.deepEqual(count('in exactly 3 Rows, click the "Go" Button'), { word: 'exactly', n: 3 });
  assert.deepEqual(count('in at most 3 Rows, click the "Go" Button'), { word: 'at most', n: 3 });
  assert.deepEqual(count('in any Row, click the "Go" Button'), 'any');
  // A plain number, which takes the first so many, is an action's and a loop's.
  assert.deepEqual(count('for 3 Rows, click the "Go" Button in it'), { word: 'first', n: 3 });
  refused('in 3 Rows, click the "Go" Button', /cannot stand here/);
  for (const word of ['no', 'some'])
    refused(`in ${word} Row, click the "Go" Button`, new RegExp(`"${word}" does not say where`));
  refused('in (the "A" Group and no Row), click the "Go" Button', /"no" does not say where/);
  for (const place of ['near exactly 2 Rows', 'above at least 2 Rows', 'not in the only 2 Rows'])
    refused(`${place}, click the "Go" Button`, /says how many there are of what a line looks in/);
  for (const app of ['no App', 'every "A" App', 'exactly 2 Apps'])
    refused(`in ${app}, click the "Go" Button`, /a step takes one App, not several/);
  assert.equal(first('in the "A" App, click the "Go" Button').app?.name, 'A');
});

test('what stands in parentheses is counted as what they stand in is', () => {
  const counts = (line: string) => {
    const { lex } = first(line);
    const q = lex?.query ?? lex?.check?.subject;
    return q?.kind === 'list' ? q.items.map((x) => (x.kind === 'thing' ? x.count : undefined)) : q;
  };
  for (const line of [
    'click (2 "A" Buttons and the "B" Button)',
    'click 2 "A" Buttons and the "B" Button',
    'save (2 "A" Buttons and the "B" Button) as "b"',
  ])
    assert.deepEqual(counts(line), [{ word: 'first', n: 2 }, undefined], line);
  refused('click (exactly 2 "A" Buttons and the "B" Button)', /"exactly" cannot stand here/);
  refused('ensure (2 "A" Buttons and the "B" Button) are visible', /cannot stand here/);
  assert.deepEqual(counts('in (exactly 2 "A" Groups and the "B" Group), click it'), [
    { word: 'exactly', n: 2 },
    undefined,
  ]);
});

test('a thing said to be in several at once is hinted at', () => {
  const at = (line: string) => hintsFor([line]).filter((h) => h.id === 'in-all-at-once');
  assert.match(at('click the "Go" Button in every Row')[0]!.message, /one Button is in every Row at once/);
  assert.match(
    at('ensure no "Go" Button in exactly 2 "A" Groups is visible')[0]!.message,
    /one Button is in exactly 2 Group "A" at once; a place in front of the line/,
  );
  for (const line of [
    'in every Row, click the "Go" Button',
    'click the 1st Button in every Row',
    'click the "Go" Button in the Rows',
    'click every Row with at least 2 Cells',
    'ensure no Button in any Row is visible',
  ])
    assert.deepEqual(at(line), [], line);
});
