// Pictures of part of the screen: the phrase reads and writes back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeReading } from '../backbone/index.ts';
import { stepEngine } from './core.ts';
import { parseSentence } from './grammar.ts';

const written = (p: ReturnType<typeof parseSentence>) => writeReading(stepEngine(), p.reading);

test('the whole-screen screenshot names no target', () => {
  const p = parseSentence('take a screenshot as "Cart"');
  assert.equal(p.actions[0]!.target, undefined);
  assert.equal(written(p), 'take a screenshot as "Cart"');
  const q = parseSentence('take a screenshot of the "Save" Button');
  assert.equal(q.actions[0]!.around, undefined);
  assert.equal(written(q), 'take a screenshot of the "Save" Button');
});
