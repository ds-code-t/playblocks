// What a line that runs a flow gets wrong of it, told from the flow's declaration before anything runs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type FlowDeclared, parseSentence, runProblems } from './index.ts';

const FLOWS: Record<string, FlowDeclared> = {
  Checkout: {
    inputs: {
      size: { kind: 'text', default: 'Small' },
      buyer: { kind: 'Row' },
      count: { kind: 'number', default: 1 },
      how: { kind: 'fast/slow', default: 'fast' },
    },
    sets: {},
  },
  Greet: { inputs: { who: { kind: 'text' } }, sets: { admin: { who: 'Alice' }, none: {} } },
  Plain: { inputs: {}, sets: {} },
  // What only running its file tells is there, and no more is known of it.
  Worked: { inputs: { day: { kind: 'date', default: null } }, sets: {} },
};
const wrong = (line: string) => runProblems(parseSentence(line), (name) => FLOWS[name]);
const right = (...lines: string[]) => {
  for (const line of lines) assert.deepEqual(wrong(line), [], line);
};

test('a name the flow does not take, and an input that is left out', () => {
  right(
    'run "Checkout" passing "buyer" set to the "Ada" Row and "size" set to "Large" as "checkout"',
    'run "Greet"',
    'run "Greet" using the "admin" Profile',
    'run "Plain", then run "Worked"',
    'run "Nobody" passing "x" set to "1"',
    'run "tests/pay.spec.ts > Pay" passing "x" set to "1"',
  );
  assert.deepEqual(wrong('run "Checkout" passing "sise" set to "Large"'), [
    '"Checkout" takes no input "sise"',
  ]);
  // No name is every flow's: who acts and where are no inputs.
  for (const name of ['user', 'page'])
    assert.deepEqual(wrong(`run "Greet" passing "who" set to "Bo" and "${name}" set to "Ada"`), [
      `"Greet" takes no input "${name}"`,
    ]);
  assert.deepEqual(wrong('run "Checkout" passing "size" set to "Large"'), [
    '"Checkout" needs its input "buyer" (Row)',
  ]);
  assert.deepEqual(wrong('if "1" is "1" then run flow "Plain" passing "x" set to "1"'), [
    '"Plain" takes no input "x"',
  ]);
  assert.deepEqual(wrong('run "Greet" using the "nobody" Profile'), [
    'flow "Greet" has no set of values named "nobody"',
  ]);
});

test('what only the run tells is left to it: a map, the context, a reference', () => {
  right(
    'run "Checkout" passing "{{order}}"',
    'run "Checkout" passing the current context',
    'run "Checkout" passing "{{name}}" set to "x" and "buyer" set to "{{row}}"',
    'run "Greet" using the "{{who}}" Profile',
    'run "{{which}}" passing "x" set to "1"',
  );
  assert.deepEqual(wrong('run "Checkout" passing "{{order}}" passing "sise" set to "L"'), [
    '"Checkout" takes no input "sise"',
  ]);
});

test('a value written out is of the kind the flow says', () => {
  const buyer = 'passing "buyer" set to "Ada"';
  right(
    `run "Checkout" ${buyer} and "count" set to "3" and "how" set to "slow"`,
    `run "Checkout" ${buyer} and "count" set to 3`,
  );
  // A number written without quotes is the number, as a save keeps it.
  assert.deepEqual(wrong(`run "Checkout" ${buyer} and "size" set to 5`), [
    'the size of "Checkout" is a text, and this is the number 5',
  ]);
  assert.deepEqual(wrong(`run "Checkout" ${buyer} and "count" set to "many"`), [
    'the count of "Checkout" is a number, and this is "many"',
  ]);
  assert.deepEqual(wrong(`run "Checkout" ${buyer} and "how" set to "quick"`), [
    'the how of "Checkout" is "fast" or "slow", and this is "quick"',
  ]);
});
