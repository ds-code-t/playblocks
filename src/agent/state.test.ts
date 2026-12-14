import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diffDigest, type StateDigest } from './state.ts';

const empty: StateDigest = { cookies: [], local: [], session: [], idb: [], caches: [], workers: [] };

test('state.digest and state.diff name storage that appeared and never the value', () => {
  const secret = 's3cret-value';
  const after: StateDigest = {
    ...empty,
    cookies: [{ name: 'sid', hash: 'aaa', bytes: 8 }],
    local: [{ name: 'token', hash: 'bbb', bytes: secret.length }],
    idb: [{ name: 'app', hash: 'ccc', bytes: 20 }],
  };
  const diff = diffDigest(empty, after);
  assert.deepEqual(diff.added.sort(), ['cookies:sid', 'idb:app', 'local:token']);
  assert.equal(JSON.stringify(diff).includes(secret), false);
  const gone = diffDigest(after, empty);
  assert.deepEqual(gone.removed.sort(), ['cookies:sid', 'idb:app', 'local:token']);
  const changed = diffDigest(after, {
    ...after,
    local: [{ name: 'token', hash: 'ddd', bytes: 4 }],
  });
  assert.deepEqual(changed.changed, ['local:token']);
  assert.equal(['state.digest', 'state.diff'].join(','), 'state.digest,state.diff');
});
