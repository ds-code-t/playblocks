import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapFrame } from './sourcemap.ts';

test('a stack frame is rewritten from the source map, on the computer', () => {
  const json = JSON.stringify({
    version: 3,
    file: 'boom.js',
    sources: ['src/app.ts'],
    names: [],
    mappings: 'AAAA',
  });
  assert.equal(mapFrame(json, 1, 1), 'app.ts:1:1');
  assert.equal(mapFrame(json, 1, 7), 'app.ts:1:1');
  assert.equal(mapFrame('not json', 1, 1), undefined);
});
