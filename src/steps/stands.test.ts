// Where a reference in a line stands for the element it names, and where for the value it gives.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { referencesToThings } from '../lexicon/index.ts';
import { parseSentence, type StepAction } from './grammar.ts';
import { readsValue } from './lexrun.ts';
import './run.ts';

/** The references of a line that stand for a thing, in what the evaluator reads of it. */
function things(line: string): string[] {
  const read = (a: StepAction): string[] => [
    ...(a.contexts?.items ?? []).flatMap(read),
    ...(a.lex ? referencesToThings({ ...a.lex, read: readsValue(a) }).map((v) => v.text) : []),
  ];
  return parseSentence(line).actions.flatMap(read);
}

test('a reference is a thing where a line asks for one, and its value elsewhere', () => {
  for (const line of [
    'ensure {{r}} is visible',
    'ensure {{r}} exists',
    'ensure {{r}} is a Row',
    'ensure {{r}} contains the "Pay" Button',
    'ensure {{r}} is below the "Total" Text',
    'ensure the "Pay" Button is in {{r}}',
    'ensure every Row that is not in {{r}} is visible',
  ])
    assert.deepEqual(things(line), ['r'], line);
  assert.deepEqual(things('ensure {{r}} and {{q}} are visible'), ['r', 'q']);
  for (const line of [
    'ensure {{r}} is "Ada"',
    'ensure {{r}} contains "Ada"',
    'ensure {{r}} is after {{q}}',
    'ensure {{r}} is a date',
    'ensure {{r}} is empty',
    'save {{r}} as "x"',
  ])
    assert.deepEqual(things(line), [], line);
});
