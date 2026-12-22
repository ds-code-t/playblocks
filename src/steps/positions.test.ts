// `next` and `previous` are positions from `it`; dialog steps answer the dialog that is open or that
// the phrase before opens; a "page blocked" trigger answers page dialogs the moment they open.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindLine } from './bind.ts';
import { dialogAnswerOf } from './blocked.ts';
import { stepEngine } from './core.ts';
import { fromHere } from './session.ts';
import type { Description } from '../element-types/index.ts';

/** What a line's plan does: its actions, without the reading each was bound from. */
const plan = (line: string) =>
  JSON.parse(
    JSON.stringify(bindLine(line, stepEngine()).actions, (k, v) => (k === 'reading' ? undefined : v)),
  ) as Record<string, unknown>[];
const filterOf = (a: Record<string, unknown>) =>
  (a.lex as { query: { filters: { word: string; object: { kind: string } }[] } }).query.filters[0];

test('next is the thing after it; previous is the last one before it', () => {
  const next = plan('click the "A" Button, then click the next Button')[1];
  assert.equal(filterOf(next).word, 'after');
  assert.equal(filterOf(next).object.kind, 'it');
  const prev = plan('click the "A" Button, then click the previous Button')[1];
  assert.equal(filterOf(prev).word, 'before');
  // One of them, or as many as the line says: never every one after it.
  const at = (line: string) =>
    (plan(`click the "A" Button, then ${line}`)[1].lex as { query: { position: unknown } }).query.position;
  assert.deepEqual(at('click the next Button'), { n: 1 });
  assert.deepEqual(at('click the previous Button'), { n: 1, fromEnd: true });
  assert.deepEqual(at('click the next 2 Buttons'), { n: 1, to: { n: 2 } });
  assert.deepEqual(at('click the previous 2 Buttons'), { n: 2, fromEnd: true, to: { n: 1, fromEnd: true } });
});

test('next and previous tabs are positions from the current tab', () => {
  assert.deepEqual(plan('switch to the next Tab'), [{ word: 'switch to', kind: 'tab', tab: 'next' }]);
  assert.deepEqual(plan('switch to the previous Tab'), [{ word: 'switch to', kind: 'tab', tab: 'previous' }]);
  assert.deepEqual(plan('switch to the new Tab'), [{ word: 'switch to', kind: 'tab', tab: 'new' }]);
  assert.deepEqual(plan('close the other Tab'), [{ word: 'close', kind: 'tab', tab: 'other' }]);
});

test('a tab and a browser are told by their place in the order they opened, from either end', () => {
  const at = (line: string) => {
    const [{ kind, index, value }] = plan(line);
    return [kind, index, value];
  };
  assert.deepEqual(at('switch to the 2nd Tab'), ['tab', 2, undefined]);
  assert.deepEqual(at('switch to the first Tab'), ['tab', 1, undefined]);
  assert.deepEqual(at('close the last Tab'), ['tab', -1, undefined]);
  assert.deepEqual(at('switch to the 2nd from last Browser'), ['browser', -2, undefined]);
  assert.deepEqual(at('switch to the 2nd "Orders" Tab'), ['tab', 2, 'Orders']);
  assert.throws(() => plan('switch to the last 2 Tabs'), /one Tab, not several/);
  assert.throws(() => plan('close the 2nd "Admin" Browser'), /by its name or by its place, not by both/);
});

test('next, previous and other are told from the one in use', () => {
  const all = ['a', 'b', 'c'];
  assert.equal(fromHere(all, 'b', 'next', 'Tab'), 'c');
  assert.equal(fromHere(all, 'b', 'previous', 'Tab'), 'a');
  assert.equal(fromHere(['a', 'b'], 'b', 'other', 'Tab'), 'a');
  // Among those a name leaves, still by the order of them all.
  assert.equal(fromHere(all, 'b', 'other', 'Tab', ['c']), 'c');
  assert.throws(() => fromHere(all, 'c', 'next', 'Tab'), /there is no Tab after this one/);
  assert.throws(() => fromHere(['a'], 'a', 'other', 'Browser'), /there is no other Browser/);
  assert.throws(() => fromHere(all, 'b', 'other', 'Tab'), /"the other Tab" could be any of 2/);
});

test("a margin is a count's: it is planned with it, and refused where nothing is counted", () => {
  const { quantity, within } = plan('ensure exactly 4 Rows within 1 are visible')[0].target as Description;
  assert.deepEqual([quantity, within], [4, 1]);
  for (const line of ['ensure the Rows within 1 are visible', 'click the 2nd Button within 1'])
    assert.throws(() => plan(line), /how far off a count may be, and nothing is counted here/, line);
});

test('the data of a name is what is kept under it; the key is the name', () => {
  assert.equal(plan('save the "users" data as "all"')[0].value, '{{users}}');
  assert.match(JSON.stringify(plan('save the "users" key as "k"')[0].lex), /"text":"users","vtype":"key"/);
  assert.throws(
    () => plan('save the "{{which}}" data as "all"'),
    /the name of what is kept is written as it is/,
  );
});

test('a dialog step answers now; a Dialog has no position', () => {
  assert.deepEqual(plan('click the "Delete" Button, then accept the Dialog')[1], {
    word: 'accept',
    dialog: 'accept',
    now: true,
  });
  assert.deepEqual(plan('answer "Ava" to the Dialog'), [
    { word: 'answer', dialog: 'accept', value: 'Ava', now: true },
  ]);
  assert.deepEqual(plan('dismiss the Dialog'), [{ word: 'dismiss', dialog: 'dismiss', now: true }]);
  for (const line of [
    'accept the next Dialog',
    'dismiss the previous Dialog',
    'answer "Ava" to the next Dialog',
  ])
    assert.throws(() => plan(line), /a Dialog has no position/, line);
});

test('a "page blocked" whenever row answers with its one dialog phrase', () => {
  const row = plan('whenever the page is blocked, accept the Dialog')[0].whenever as {
    on: string;
    step: string;
  };
  assert.deepEqual([row.on, row.step], ['page blocked', 'accept the Dialog']);
  assert.deepEqual(dialogAnswerOf({ on: 'page blocked', step: 'accept the Dialog' } as never), {
    action: 'accept',
  });
  assert.deepEqual(dialogAnswerOf({ on: 'page blocked', step: 'answer "Ava" to the Dialog' } as never), {
    action: 'accept',
    text: 'Ava',
  });
  assert.equal(dialogAnswerOf({ on: 'page blocked', step: 'click the "OK" Button' } as never), undefined);
});
