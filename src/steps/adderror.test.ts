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

test('an error that takes no change is told by one that says the same, and none is lost', async () => {
  const stopped = AbortSignal.timeout(1);
  await new Promise((ok) => {
    stopped.addEventListener('abort', ok);
    setTimeout(ok, 1000);
  });
  /** One whose message is worked out of what it holds, as a validator's is. */
  class Issues extends Error {
    override name = 'Issues';
    override get message() {
      return JSON.stringify([{ path: 'n' }], null, 2);
    }
  }
  for (const [thrown, name, told] of [
    [stopped.reason, 'TimeoutError', 'The operation was aborted due to timeout\nLINE'],
    [Object.seal(new Error('sealed')), 'Error', 'sealed\nLINE'],
    // What is JSON stays whole, with the line over it.
    [new Issues(), 'Issues', 'LINE\n[\n  {\n    "path": "n"\n  }\n]'],
  ] as const) {
    // As it is, a line is not added, and nothing is thrown in its place.
    addToError(thrown, 'LINE');
    const e = errorThrown(thrown);
    assert.notEqual(e, thrown);
    addToError(e, 'LINE');
    assert.deepEqual([e.name, e.message, e.cause], [name, told, thrown]);
  }
  // The stack, which the test runner reports from, says a line once, and where the error was made.
  for (const thrown of ['text', Object.freeze(new Error('frozen'))]) {
    const e = errorThrown(thrown);
    addToError(e, 'LINE');
    assert.equal(e.stack!.split('LINE').length, 2);
  }
  const frozen = Object.freeze(new Error('here'));
  assert.equal(errorThrown(frozen).stack, frozen.stack);
});
