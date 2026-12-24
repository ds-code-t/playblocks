// What a line that runs a flow gets wrong of it, told from the flow's declaration before anything runs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declaredProblems, type FlowDeclared, parseSentence, runProblems } from './index.ts';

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
  // Its declaration is wrong in itself: a default, and a value of a set.
  Odd: {
    inputs: { count: { kind: 'number', default: 'many' }, by: { kind: 'Row', default: null } },
    sets: { few: { count: 2 }, some: { count: 'some' }, worked: { count: null } as never },
  },
  Plain: { inputs: {}, sets: {} },
  // An input called as every object has something, which nobody fills.
  Named: { inputs: { constructor: { kind: 'text' } } as never, sets: { few: {} } },
  Usual: { inputs: { valueOf: { kind: 'number', default: 'many' } } as never, sets: { few: {} } },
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
  const buyer = 'passing "buyer" set to the "Ada" Row';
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
  // One that says its type is that value, as the run has it.
  assert.deepEqual(wrong('run "Checkout" passing "buyer" set to 2 seconds'), [
    'the buyer of "Checkout" is a Row, and this is the duration "2 seconds"',
  ]);
  assert.deepEqual(wrong(`run "Checkout" ${buyer} and "count" set to "2026-01-02" date`), [
    'the count of "Checkout" is a number, and this is the date "2026-01-02"',
  ]);
  assert.deepEqual(wrong(`run "Checkout" ${buyer} and "size" set to "true" boolean`), [
    'the size of "Checkout" is a text, and this is the boolean true',
  ]);
  right(
    `run "Checkout" ${buyer} and "count" set to "3" number`,
    `run "Checkout" ${buyer} and "size" set to 2 seconds`,
    'run "Worked" passing "day" set to "2026-01-02" date',
    `run "Checkout" ${buyer} and "count" set to "{{n}}" number`,
  );
});

test('a text is no thing, where the flow says a type', () => {
  assert.deepEqual(wrong('run "Checkout" passing "buyer" set to "Ada"'), [
    'the buyer of "Checkout" is a Row, and this is the text "Ada"',
  ]);
  right(
    'run "Checkout" passing "buyer" set to {{row}}',
    `run "Checkout" passing "buyer" set to 'Row: {{row}}'`,
  );
});

test('what the flow itself declares is of its kinds, and a set fills what has no default', () => {
  right('run "Odd"', 'run "Odd" using the "few" Profile', 'run "Odd" using the "worked" Profile');
  right('run "Odd" passing "count" set to 3 using the "some" Profile');
  assert.deepEqual(wrong('run "Odd" using the "some" Profile'), [
    'the count of "Odd" is a number, and this is "some"',
  ]);
  assert.deepEqual(wrong('run "Greet" using the "none" Profile'), ['"Greet" needs its input "who" (text)']);
  right('run "Greet" passing "who" set to "Bo" using the "none" Profile');
});

test('a name that every object has is no input and no set', () => {
  assert.deepEqual(wrong('run "Named"'), ['"Named" needs its input "constructor" (text)']);
  assert.deepEqual(wrong('run "Plain" passing "toString" set to "x"'), ['"Plain" takes no input "toString"']);
  assert.deepEqual(wrong('run "Named" passing "constructor" set to "x" using the "valueOf" Profile'), [
    'flow "Named" has no set of values named "valueOf"',
  ]);
  right('run "Named" passing "constructor" set to "x"');
  assert.deepEqual(wrong('run "Usual"'), ['the valueOf of "Usual" is a number, and this is "many"']);
  assert.deepEqual(declaredProblems('Named', FLOWS.Named!), []);
});

test('a set of a flow that has none, in the words of the run', () => {
  assert.deepEqual(wrong('run "Plain" using the "x" Profile'), [
    'flow "Plain" has no set of values named "x" (it has none; an input is filled by its name)',
  ]);
});

test('what a declaration gets wrong, for which no run of it goes', () => {
  const told = (inputs: FlowDeclared['inputs'], sets: FlowDeclared['sets'] = {}) =>
    declaredProblems('Pay', { inputs, sets }).map((x) => [x.input ?? x.set, x.problem]);
  for (const name of ['Checkout', 'Greet', 'Plain', 'Worked'])
    assert.deepEqual(declaredProblems(name, FLOWS[name]), [], name);
  assert.deepEqual(told({ 'n.x': { kind: 'text' }, page: { kind: 'text' } }), [
    ['n.x', 'flow "Pay": "n.x" is no name of an input'],
  ]);
  assert.deepEqual(told({ n: { kind: ' ' }, by: { kind: 'Rowe' } }), [
    ['n', 'flow "Pay": its input "n" says no kind'],
    [
      'by',
      'flow "Pay": its input "by": no kind is called Rowe: with a capital it is an element type (did you mean Row?)',
    ],
  ]);
  assert.deepEqual(told({ n: { kind: 'text', default: 2 } }), [
    ['n', 'the n of "Pay" is a text, and this is the number 2 (its default)'],
  ]);
  assert.deepEqual(
    told({ who: { kind: 'text' }, n: { kind: 'number' } }, { a: { size: 'L' }, b: { n: 'x' } }),
    [
      ['a', 'flow "Pay": the set "a" fills "size", which it does not take'],
      ['n', 'the n of "Pay" is a number, and this is "x" (in its set "b")'],
    ],
  );
});
