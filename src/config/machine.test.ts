import assert from 'node:assert/strict';
import { test } from 'node:test';
import { suggestWorkers } from './ops.ts';

test('the worker suggestion: cores less one, held back by load and by free memory (about 1 GB a worker)', () => {
  assert.equal(suggestWorkers({ cores: 8, freeGb: 16, load: 0.5 }), 7);
  assert.equal(suggestWorkers({ cores: 8, freeGb: 3.5, load: 0 }), 3);
  assert.equal(suggestWorkers({ cores: 8, freeGb: 16, load: 4.2 }), 4);
  assert.equal(suggestWorkers({ cores: 1, freeGb: 0.2, load: 9 }), 1);
});
