// `as "d"` after anything: the name of what a phrase
// found, written into the step's map. It names the nearest thing before it; parentheses name the
// whole. A save and a loop have an `as` of their own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';

const first = (s: string) => parseSentence(s).actions[0];

test('a phrase that names what it found can head nested steps', () => {
  assert.equal(parseSentence('wait for the Dialog as "d":').actions[0].nameAs?.name, 'd');
  assert.equal(parseSentence('in the "Orders" Table as "t":').actions[0].nameAs?.name, 't');
  assert.throws(
    () => parseSentence('wait for the Dialog:'),
    /a colon goes after a phrase that finds something/,
  );
});

test('the name is there for the rest of the line', () => {
  const p = parseSentence('click the "Add" Button as "b", hover over {{b}}');
  assert.equal(p.actions[0].nameAs?.name, 'b');
  assert.equal(p.actions[1].nameAs, undefined);
});

test('save and a loop keep their own as; a get and a wait for a value name what they read', () => {
  assert.equal(first('save the 2nd Row as "r"').nameAs, undefined);
  assert.equal(first('save the 2nd Row as "r"').saveAs, 'r');
  assert.equal(first('get the 2nd Row as "r"').nameAs?.name, 'r');
  assert.equal(first('get the 2nd Row as "r"').saveAs, undefined);
  assert.equal(parseSentence('get the 2nd Row as "r":').colon, true);
  assert.equal(parseSentence('wait for "{{run: token}}" as "t":').actions[0].nameAs?.name, 't');
  assert.equal(first('for every Row as "r":').nameAs, undefined);
});
