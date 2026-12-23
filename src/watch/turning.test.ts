// What turned between two moments of a page, by what its stamps said of each.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { turnedIn, type Turning, turnsIn } from './turning.ts';

const holds = (text: string) => text.includes('Kv7-key');
const says = (leg: string, ...words: string[]): Turning => ({ leg, says: words });

test('what turns may hold a text where it says it, or where it is not known what it moves', () => {
  assert.equal(turnsIn([], holds), false);
  assert.equal(turnsIn([says('1', 'Live')], holds), false);
  assert.equal(turnsIn([says('1', 'Live'), says('2', 'Key', 'Kv7-key')], holds), true);
  assert.equal(turnsIn([{ leg: '1' }], holds), true);
  assert.equal(turnsIn(undefined, holds), true, 'nobody told');
});

test('a letter that turns holds the word it stands in, and not one that stands beside it', () => {
  const beside = (before: string, letter: string, after: string): Turning[] => [
    { leg: '1', says: [letter], beside: [before, after] },
  ];
  assert.equal(turnsIn(beside('Kv7-', 'k', 'ey'), holds), true);
  assert.equal(turnsIn(beside('', 'Live', 'Kv7-key'), holds), false);
  assert.equal(turnsIn(beside('Kv7-key', '!', ''), holds), false);
});

test('it turned where a leg of it ended or began, and stood where none did', () => {
  const one = [says('run.0.1', 'Kv7-key')];
  assert.equal(turnedIn([one, one], holds), false);
  assert.equal(turnedIn([one, [says('run.0.2', 'Kv7-key')]], holds), true, 'the next keyframe');
  assert.equal(turnedIn([one, [says('run.1.1', 'Kv7-key')], one], holds), true, 'there and back');
  assert.equal(turnedIn([one, []], holds), true, 'it ended');
  assert.equal(turnedIn([[], one], holds), true, 'it began');
  assert.equal(turnedIn([[says('a', 'Live')], [says('b', 'Live')]], holds), false, 'something else');
  assert.equal(turnedIn([[{ leg: 'a' }], [{ leg: 'b' }]], holds), true, 'it may have moved it');
  assert.equal(turnedIn([one, undefined, one], holds), false, 'a moment nobody told of says nothing');
  assert.equal(turnedIn([], holds), false);
});
