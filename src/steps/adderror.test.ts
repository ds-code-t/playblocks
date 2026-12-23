import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addToError, errorThrown } from './adderror.ts';

test('whatever code of the project throws can be told more', () => {
  const plain = new Error('one\ntwo');
  assert.equal(errorThrown(plain), plain);
  for (const [thrown, message] of [
    ['no', 'no'],
    [{ why: 'late' }, '{"why":"late"}'],
    [undefined, 'undefined'],
    [Object.freeze(new TypeError('frozen')), 'frozen'],
  ] as const) {
    const e = errorThrown(thrown);
    assert.equal(e.message, message);
    assert.equal(e.cause, thrown);
    addToError(e, 'In the custom step');
    assert.equal(e.message, `${message}\nIn the custom step`);
    assert.match(e.stack!, /In the custom step/);
  }
  assert.equal(errorThrown(Object.freeze(new TypeError('frozen'))).name, 'TypeError');
});
