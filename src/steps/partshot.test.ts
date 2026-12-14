// Pictures of part of the screen (Dan, 2026-12-06, batch 3, G86): the phrase reads and writes back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLegacy, writeLegacySentence } from './grammar.ts';

test('take a screenshot of an element, with room around it and a caption', () => {
  const p = parseLegacy('take a screenshot of the "Total" Section with 20 px around it as "The total"');
  const a = p.actions[0]!;
  assert.equal(a.verb, 'screenshot');
  assert.equal(a.around, 20);
  assert.equal(a.value, 'The total');
  assert.ok(a.target);
  assert.equal(
    writeLegacySentence(p.actions),
    'take a screenshot of the "Total" Section with 20 px around it as "The total"',
  );
});

test('the whole-screen screenshot reads as before', () => {
  const p = parseLegacy('take a screenshot as "Cart"');
  assert.equal(p.actions[0]!.target, undefined);
  assert.equal(writeLegacySentence(p.actions), 'take a screenshot as "Cart"');
  const q = parseLegacy('take a screenshot of the "Save" Button');
  assert.equal(q.actions[0]!.around, undefined);
  assert.equal(writeLegacySentence(q.actions), 'take a screenshot of the "Save" Button');
});
