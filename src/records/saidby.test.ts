import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saidBy } from './saidby.ts';

interface Failed {
  name: string;
  words: string;
  stack?: string;
}
/** Where it was thrown, with a tool's frames between, as Node (an address) or Playwright (a path) says it. */
const thrown = (...at: string[]) =>
  [
    'Error: x',
    '    at step (/p/node_modules/playblocks/dist/steps/run.js:9:1)',
    ...at.map((a) => `    at ${a}`),
  ].join('\n');
const helper = 'async save (file:///p/t.spec.ts:3:30)';
const test10 = 'file:///p/t.spec.ts:10:9';
const clean20 = 'file:///p/t.spec.ts:20:9';
const boxed = (at: string) => at.replace('file://', '').replace('async ', '');

const which = (errors: { words: string; stack?: string }[], all: Failed[]) => {
  const of = saidBy(
    errors,
    all,
    (e, left) => left.filter((f) => f.words === e.words),
    (f) => f.stack,
  );
  return errors.map((e) => of.get(e)?.name);
};

test('an error is of what failed at its place in the test, where several say its words', () => {
  const all = [
    { name: 'the test', words: 'no Save', stack: thrown(helper, test10) },
    { name: 'the clean-up', words: 'no Save', stack: thrown(helper, clean20) },
    { name: 'another', words: 'no Send', stack: thrown(test10) },
  ];
  const failed = { words: 'no Save', stack: thrown(boxed(helper), boxed(test10)) };
  const after = { words: 'no Save', stack: thrown(boxed(helper), boxed(clean20)) };
  assert.deepEqual(which([failed], all), ['the test']);
  assert.deepEqual(which([failed, after], all), ['the test', 'the clean-up']);
  assert.deepEqual(which([{ words: 'no Help' }], all), [undefined]);
  // A path of Windows, and the address of the same file.
  const there = thrown('save (C:\\p\\t.spec.ts:3:30)', 'C:\\p\\t.spec.ts:10:9');
  assert.deepEqual(which([{ words: 'no Save', stack: there }], all), ['the test']);
});

test('of several at one place each error is of one, from the last back', () => {
  const at = { words: 'no Save', stack: thrown(test10) };
  const all = ['1st', '2nd', '3rd'].map((name) => ({ ...at, name }));
  assert.deepEqual(which([{ ...at }], all), ['3rd']);
  assert.deepEqual(which([{ ...at }, { ...at }], all), ['2nd', '3rd']);
  // Without a place the words alone are asked for.
  assert.deepEqual(which([{ words: 'no Save' }, { ...at }], all), ['2nd', '3rd']);
  // An error thrown on again is of the one it was of.
  assert.deepEqual(which([{ ...at }, { ...at }], all.slice(0, 1)), ['1st', '1st']);
});
