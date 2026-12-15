// Pictures of part of the screen (Dan, 2026-12-06, batch 3, G86): the phrase reads and writes back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';
import { writeLine } from './write.ts';

test('the whole-screen screenshot reads as before', () => {
  const p = parseSentence('take a screenshot as "Cart"');
  assert.equal(p.actions[0]!.target, undefined);
  assert.equal(writeLine(p.actions), 'take a screenshot as "Cart"');
  const q = parseSentence('take a screenshot of the "Save" Button');
  assert.equal(q.actions[0]!.around, undefined);
  assert.equal(writeLine(q.actions), 'take a screenshot of the "Save" Button');
});
