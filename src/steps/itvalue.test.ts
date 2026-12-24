// `it` where a value stands, and a value slot that names a thing's part: what each verb that takes a
// value does with them when a line is read. Nothing written in a value slot is ever dropped.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentScope, flow, step, withScope } from '../data/index.ts';
import { resolve } from '../template/index.ts';
import { parseSentence, type StepAction } from './grammar.ts';
import { currentIt, giveTo, giveUnder, givenAtStart, setIt } from './itvalue.ts';
import './index.ts';

const last = (s: string): StepAction => parseSentence(s).actions.at(-1)!;

/** Each verb that takes a value, with where the plan holds what stands for `$`. */
const TAKES: [string, (a: StepAction) => unknown][] = [
  ['enter $ into the "Amount" Textbox', (a) => a.value],
  ['enter $', (a) => a.value],
  ['paste $ into the "Amount" Textbox', (a) => a.value],
  ['press $ on the "Amount" Textbox', (a) => a.value],
  ['set "total" to $', (a) => a.value],
  ['set the "Amount" Textbox to $', (a) => a.value],
  ['set the Clock to $', (a) => a.value],
  ['set the Browser\'s "token" cookie to $', (a) => a.value],
  ['select $ from the "Colour" Dropdown', (a) => a.value],
  ['select "Red" and $ from the "Colours" Listbox', (a) => a.values?.[1]],
  ['attach $ to the "Upload" File Upload', (a) => a.value],
  ['attach a new "a.txt" File containing $ to the "Upload" File Upload', (a) => a.input],
  ['scroll down by $', (a) => a.value],
  ['navigate to $', (a) => a.value],
  ['pause the Clock at $', (a) => a.value],
  ['answer "/api" with $', (a) => a.input],
  ['run "Checkout" passing $', (a) => a.input],
  ['call the "Orders" Service passing $', (a) => a.input],
  ['leave this flow returning $', (a) => a.returns],
  ['pass the test with $', (a) => a.value],
  ['track "7" under $', (a) => a.trackKind],
  ['open a new Browser having "Locale" set to $', (a) => a.props?.[0][1]],
];

test('it stands where a value stands, for every verb that takes one', () => {
  for (const [line, slot] of TAKES) {
    const a = last(`get the "Total" Text, then ${line.replace('$', 'it')}`);
    assert.equal(slot(a), '{{it}}', line);
    assert.equal(a.reads, undefined, line);
  }
  // What a save, an insert, a log, a track and a return take is what was given, as it is.
  for (const line of [
    'save it as "x"',
    'insert it into "x"',
    'log it',
    'warn them',
    'track it under "order"',
    'return it',
    'get them',
  ])
    assert.equal(last(`get the "Total" Text, then ${line}`).fromIt, true, line);
});

test('a slot that names a part of a thing is read for its verb, never dropped', () => {
  for (const [line, slot] of TAKES) {
    // A slot for a written value alone takes no thing's part.
    if (/^(press|select|run|call|leave|pass|track|open)/.test(line)) continue;
    const a = last(line.replace('$', 'the "Name" Textbox\'s label'));
    assert.equal(slot(a), '{{__read0}}', line);
    assert.deepEqual(
      a.reads?.map((r) => (r.query as { vtype?: string }).vtype),
      ['.label'],
      line,
    );
  }
  // An insert keeps what it reads, as a save does.
  for (const line of ['save $ as "x"', 'insert $ into "x"']) {
    const { lex } = last(line.replace('$', 'the "Name" Textbox\'s label'));
    assert.equal((lex!.query as { vtype?: string }).vtype, '.label', line);
  }
  assert.equal(last('enter 2 megabytes into the "Amount" Textbox').reads?.length, 1);
  assert.equal(last('enter its label into the "Amount" Textbox').reads?.length, 1);
});

test('what names no value is refused as the line is read', () => {
  const refused = (line: string, why: RegExp) => assert.throws(() => parseSentence(line), why, line);
  refused('log anything', /cannot read/);
  refused('enter anything into the "Amount" Textbox', /cannot read/);
  refused('enter a number into the "Amount" Textbox', /nothing says where the number is/);
  refused('insert "5" into it', /needs the name of what is saved/);
  refused('click the "Rename" Button, then answer it to the Dialog', /answered as it opens/);
  // An offset and a length of time are written out.
  refused('drag the "Card" Drag Handle by it', /two numbers/);
  refused('advance the Clock by it', /no length of time/);
});

test("a flow's code reads what its own lines gave, and none of its caller's", async () => {
  const seen: unknown[] = [];
  const look = flow('Look', async () => {
    seen.push(currentIt());
    setIt('its own');
    seen.push(currentIt());
    await step('a group in it', async () => void seen.push(currentIt()));
  });
  await withScope('test', 'the caller', async () => {
    setIt("the caller's");
    await look();
    seen.push(currentIt());
  });
  assert.deepEqual(seen, [undefined, 'its own', 'its own', "the caller's"]);
});

test('it goes with the scope that runs the lines, and is the same for each step nested under one', () => {
  withScope('test', 'one', () => {
    setIt('first');
    withScope('step', 'a line', () => {
      const line = currentScope();
      // A template in a test's code reads the last line's from the steps inside it too.
      assert.equal(resolve('{{it}}'), 'first');
      assert.equal(givenAtStart(line).gave, undefined);
      giveUnder(line, { value: 'the header' });
      giveTo(line, { value: 'a nested line' });
      assert.deepEqual(givenAtStart(line), { gave: { value: 'the header' }, under: true });
      withScope('test', 'beside it', () => {
        setIt('another');
        assert.equal(currentIt(), 'another');
      });
      assert.equal(currentIt(), 'the header');
    });
    assert.equal(currentIt(), 'first');
  });
});
