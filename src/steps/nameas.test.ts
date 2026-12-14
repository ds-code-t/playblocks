// `as "d"` after anything (held by Dan on 2026-12-11 09:36, not locked): the name of what a phrase
// found, written into the step's map. It names the nearest thing before it; parentheses name the
// whole. save, get and a loop keep the `as` they always had.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLegacy, writeLegacySentence } from './grammar.ts';

const first = (s: string) => parseLegacy(s).actions[0];

test('as at the end of a phrase is read on any step and written back', () => {
  for (const s of [
    'click the "Save" Button as "b"',
    'click the Link in the Row as "r"',
    'enter "a" into the "Name" Textbox as "box"',
    'ensure the "Save" Button is visible as "b"',
    'click the Textbox where the label is "Name" as "n"',
  ]) {
    const a = first(s);
    assert.equal(a.nameAs?.name, s.slice(s.lastIndexOf('"', s.length - 2) + 1, -1), s);
    assert.equal(a.nameAs?.whole, undefined, s);
    assert.equal(writeLegacySentence(parseLegacy(s).actions), s);
  }
});

test('parentheses name the whole thing, not the nearest one', () => {
  const a = first('click (the Link in the Row) as "l"');
  assert.deepEqual(a.nameAs, { name: 'l', whole: true });
  assert.equal(a.verb, 'click');
  assert.equal(writeLegacySentence([a]), 'click (the Link in the Row) as "l"');
});

test('a phrase that names what it found can head nested steps', () => {
  assert.equal(parseLegacy('wait for the Dialog as "d":').actions[0].nameAs?.name, 'd');
  assert.equal(parseLegacy('in the "Orders" Table as "t":').actions[0].nameAs?.name, 't');
  assert.throws(
    () => parseLegacy('wait for the Dialog:'),
    /a colon goes after a phrase that finds something/,
  );
});

test('the name is there for the rest of the line', () => {
  const p = parseLegacy('click the "Add" Button as "b", hover over {{b}}');
  assert.equal(p.actions[0].nameAs?.name, 'b');
  assert.equal(p.actions[1].nameAs, undefined);
});

test('save, get and a loop keep their own as', () => {
  assert.equal(first('save the 2nd Row as "r"').nameAs, undefined);
  assert.equal(first('save the 2nd Row as "r"').saveAs, 'r');
  assert.equal(first('get the 2nd Row as "r"').nameAs, undefined);
  assert.equal(first('for every Row as "r":').nameAs, undefined);
});
