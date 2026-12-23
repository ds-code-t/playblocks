// What a line says of a thing is read, or the line is refused: after `it`, a group and `of` it narrows
// what they name, and where nothing reads it the line does not bind.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Operand, Thing } from '../lexicon/index.ts';
import { bindLine, describeText, readCheck, readQuery } from './bind.ts';
import { stepEngine } from './core.ts';
import type { StepAction } from './grammar.ts';

/** What the first phrase of a line acts on, or asks. */
const about = (line: string): Operand | StepAction['target'] => {
  const [a] = bindLine(line, stepEngine()).actions;
  return written(a!.lex?.query ?? a!.lex?.check?.subject ?? a!.target);
};
/** A plan as it is written: what is undefined in it is not there. */
const written = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const contains = (text: string) => ({
  kind: 'couple',
  word: 'contains',
  object: { kind: 'value', quote: 'double', text },
});

test('what is said after it and after a group is asked of what they name', () => {
  const it = { kind: 'it', word: 'it' };
  const bare = { kind: 'thing', states: [], filters: [] };
  assert.deepEqual(about('click it containing "A"'), { ...bare, filters: [contains('A')], among: it });
  assert.deepEqual(about('ensure it containing "A" is visible'), {
    ...bare,
    filters: [contains('A')],
    among: it,
  });
  assert.deepEqual(about('save it containing "A" as "x"'), { ...bare, filters: [contains('A')], among: it });
  assert.deepEqual(about('click 2 of them'), { ...bare, among: it, count: { word: 'exactly', n: 2 } });
  assert.deepEqual(about('click them containing "A" or containing "B"'), {
    ...bare,
    filters: [{ kind: 'any', items: [contains('A'), contains('B')] }],
    among: it,
  });
  const group = about('click (the 2nd Row) containing "A"') as Thing;
  assert.deepEqual(group.filters, [contains('A')]);
  assert.deepEqual((group.among as Thing).position, { n: 2 });
  // With nothing said, `it` and a group are what they were.
  assert.deepEqual(about('click it'), { it: true });
  assert.deepEqual(about('click (the 2nd Row)'), about('click the 2nd Row'));
});

test('what is said after `of` its set describes the set, as it does with no `of`', () => {
  for (const said of [
    'containing "Ada"',
    'in the "Orders" Table',
    'that is checked',
    'below the 2nd Row or containing "x"',
    'in the "Alice" Browser',
  ]) {
    // The number its noun is written in is the form's alone.
    const plan = (line: string) => ({ ...(about(line) as Thing), plural: undefined });
    assert.deepEqual(plan(`click all of the Rows ${said}`), plan(`click every Row ${said}`), said);
  }
  const there = (line: string) => bindLine(line, stepEngine()).actions[0]!.there?.map((x) => x.value);
  assert.deepEqual(there('click all of the Rows in the "Alice" Browser'), ['Alice']);
});

test('a line that says something nothing reads is refused, not run without it', () => {
  for (const [line, why] of [
    ['wait for the "x" Download in the "A" Section', /nothing reads what is said here: "in the "A" Section"/],
    ['wait for the "/api" Request containing "x"', /nothing reads what is said here/],
    ['wait for the "Upload" Step that is not finished', /nothing reads what is said here/],
    ['for all of {{orders}} containing "A", log "x"', /nothing reads what is said here/],
    ['click all of {{rows}} containing "A"', /kept under a name is not narrowed/],
    ['click (no Row) containing "A"', /"no" does not say which things/],
    ['ensure "a" is any of ("a" and "b") containing "c"', /describes a thing, and this is a value/],
    ['click it in the "Alice" Browser', /`it` is where it was found/],
    ['click the "Pay" Button or in the 2nd Row', /"or" stands between two things said, and here is one/],
    ['click the "Pay" Button or in the "Alice" Browser, click the "Buy" Button', /"or" stands between two/],
  ] as const)
    assert.throws(() => bindLine(line, stepEngine()), why, line);
  // What a whenever line runs is read when it runs, and what an opener or a wait reads itself is read.
  for (const line of [
    'whenever the page loads, click the Row containing "A"',
    'wait for the "Upload" Step that is finished',
    'attach a new "a.txt" File containing "hi" to the File Upload',
    'in the last 5 seconds, ensure the Toast was displayed',
    'for every Row containing "A" as "r", click the Button in {{r}}',
    'click the "Pay" Button in the 1st Row or in the 2nd Row',
  ])
    assert.doesNotThrow(() => bindLine(line, stepEngine()), line);
  assert.equal(bindLine('wait for a Request containing "/api"', stepEngine()).actions[0]!.value, '/api');
});

test('a description or a check read by itself keeps what is said after a group', () => {
  assert.ok((readQuery('(the 2nd Row) containing "A"', stepEngine()) as Thing).among);
  assert.ok((readCheck('(the 2nd Row) containing "A" is visible', stepEngine()).subject as Thing).among);
  assert.throws(
    () => describeText('(the 2nd Row) containing "A"', stepEngine()),
    /not as a description to find/,
  );
  assert.equal(describeText('all of the Rows containing "A"', stepEngine()).text, 'A');
});
