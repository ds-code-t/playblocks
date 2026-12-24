// What turned between two moments of a page, by what its stamps said of each.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { turnedIn, type Turning, turnsIn } from './turning.ts';

const key = { holds: (text: string) => text.includes('Kv7-key') };
const says = (leg: string, ...words: string[]): Turning => ({ leg, says: words });

test('what turns may hold a text where it says it, or where it is not known what it moves', () => {
  assert.equal(turnsIn([], key), false);
  assert.equal(turnsIn([says('1', 'Live')], key), false);
  assert.equal(turnsIn([says('1', 'Live'), says('2', 'Key', 'Kv7-key')], key), true);
  assert.equal(turnsIn([{ leg: '1' }], key), true);
  assert.equal(turnsIn(undefined, key), true, 'nobody told');
});

test('a letter that turns holds the word it stands in, and not one that stands beside it', () => {
  const beside = (before: string, letter: string, after: string): Turning[] => [
    { leg: '1', says: [letter], beside: [before, after] },
  ];
  assert.equal(turnsIn(beside('Kv7-', 'k', 'ey'), key), true);
  assert.equal(turnsIn(beside('', 'Live', 'Kv7-key'), key), false);
  assert.equal(turnsIn(beside('Kv7-key', '!', ''), key), false);
  assert.equal(turnsIn(beside('Kv7-key and Kv7-', 'k', 'ey, not Kv7-key'), key), true, 'one beside it too');
});

test('a part of a text in each of several fields is held where one of them turns, and not where one beside them does', () => {
  const together = (texts: string[]) => (texts.join('') === 'NoteKv7key' ? [1, 2] : []);
  const turns = (from: number, to: number): Turning[] => [
    { leg: '1', says: ['', 'Kv7'], fields: { texts: ['Note', 'Kv7', 'key'], from, to } },
  ];
  assert.equal(turnsIn(turns(1, 3), { ...key, together }), true, 'both');
  assert.equal(turnsIn(turns(2, 3), { ...key, together }), true, 'one of them');
  assert.equal(turnsIn(turns(0, 1), { ...key, together }), false);
  assert.equal(turnsIn(turns(1, 3), key), false, 'nobody looks for it there');
});

test('it turned where a leg of it ended or began, and stood where none did', () => {
  const one = [says('run.0.1', 'Kv7-key')];
  assert.equal(turnedIn([one, one], key), false);
  assert.equal(turnedIn([one, [says('run.0.2', 'Kv7-key')]], key), true, 'the next keyframe');
  assert.equal(turnedIn([one, [says('run.1.1', 'Kv7-key')], one], key), true, 'there and back');
  assert.equal(turnedIn([one, []], key), true, 'it ended');
  assert.equal(turnedIn([[], one], key), true, 'it began');
  assert.equal(turnedIn([[says('a', 'Live')], [says('b', 'Live')]], key), false, 'something else');
  assert.equal(turnedIn([[{ leg: 'a' }], [{ leg: 'b' }]], key), true, 'it may have moved it');
  assert.equal(turnedIn([one, undefined, one], key), false, 'a moment nobody told of says nothing');
  assert.equal(turnedIn([], key), false);
});
