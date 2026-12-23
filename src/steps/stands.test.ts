// Where a reference in a line stands for the element it names, and where for the value it gives.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { referencesToThings, type Value } from '../lexicon/index.ts';
import { parseSentence, type StepAction } from './grammar.ts';
import { readsValue } from './lexrun.ts';
import './run.ts';

/** The references of a line that stand for a thing, in what the evaluator reads of it. */
function things(line: string, names: (ref: Value) => boolean = () => false): string[] {
  const read = (a: StepAction): string[] => [
    ...(a.contexts?.items ?? []).flatMap(read),
    ...(a.lex ? referencesToThings({ ...a.lex, read: readsValue(a), names }).map((v) => v.text) : []),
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

test('what a thing contains is a thing where the reference names one, and so is the reference that contains it', () => {
  const named = (v: Value) => v.text !== 'word';
  assert.deepEqual(things('ensure {{r}} contains {{k}}', named), ['r', 'k']);
  assert.deepEqual(things('ensure {{r}} contains ({{word}} and {{k}})', named), ['r', 'k']);
  assert.deepEqual(things('ensure {{r}} contains {{word}}', named), []);
  for (const line of [
    'ensure the 1st Row contains {{k}}',
    'ensure the Row with {{k}} is visible',
    'click the "Pay" Button in the Row containing {{k}}',
  ])
    assert.deepEqual(things(line, named), ['k'], line);
  // Beside a value, and of what is read off a thing, it is what was kept.
  for (const line of [
    'ensure "Ada" contains {{k}}',
    'ensure {{word}} contains {{k}}',
    "ensure the 1st Row's label contains {{k}}",
  ])
    assert.deepEqual(things(line, named), [], line);
});
