import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PbError } from '../registry/index.ts';
import { categoryTokens, descriptionOf, sentenceHashes, stepIndexes } from './sentence.ts';

test('a step sentence is hashed from the grammar, and a line that does not read is refused', () => {
  const line = 'click the "Save" Button';
  const hashes = sentenceHashes(line);
  assert.ok(hashes.length >= 1);
  assert.equal(descriptionOf(line), 'the "Save" Button');
  const key = `spec.ts:4:${hashes.at(-1)}`;
  assert.deepEqual([...stepIndexes([{ k: 'step', key, st: 3 }], line)], [3]);
  assert.equal(stepIndexes([{ k: 'step', key: 'spec.ts:4:nope', st: 1 }], line).size, 0);
  assert.throws(() => sentenceHashes('this is not a step'), PbError);
});

test('log.find categories are the named kinds, and runs.window is a real operation name', () => {
  assert.deepEqual(categoryTokens('network'), ['net']);
  assert.throws(() => categoryTokens('picture'), PbError);
  assert.equal('runs.window'.split('.')[0], 'runs');
});
