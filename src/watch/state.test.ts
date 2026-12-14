import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diffDigest, digestNames, digestStorageState } from './state.ts';

test('a storage state becomes names and hashes, never values, and a diff names what changed', () => {
  const start = digestStorageState({ cookies: [], origins: [] });
  assert.deepEqual(digestNames(start), []);
  const end = digestStorageState({
    cookies: [{ name: 'sid', value: 's3cret', domain: '127.0.0.1', path: '/' }],
    origins: [{ origin: 'http://127.0.0.1:3000', localStorage: [{ name: 'cart', value: '[1,2]' }] }],
  });
  assert.equal(JSON.stringify(end).includes('s3cret'), false);
  assert.deepEqual(digestNames(end), ['cookies:127.0.0.1 sid', 'local:http://127.0.0.1:3000 cart']);
  assert.deepEqual(diffDigest(start, end), {
    added: ['cookies:127.0.0.1 sid', 'local:http://127.0.0.1:3000 cart'],
    removed: [],
    changed: [],
  });
});
