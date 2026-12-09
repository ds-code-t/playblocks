// The consonant-pair prefix pattern (B10-1, lexicon row 10), held on the global built-in profile.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONSONANT_PREFIX } from '../describe/index.ts';
import { cleanAttributeName } from './index.ts';

test('the consonant-pair pattern: pxTable and czButton lose their prefix, isOpen and noData keep their words', async () => {
  const lists = { prefixes: [], noise: [], pattern: CONSONANT_PREFIX };
  assert.equal(cleanAttributeName('pxTable', 'id', lists), 'table');
  assert.equal(cleanAttributeName('czSaveButton', 'id', lists), 'save button');
  assert.equal(cleanAttributeName('isOpen', 'id', lists), 'is open');
  assert.equal(cleanAttributeName('noData', 'id', lists), 'no data');
  assert.equal(
    cleanAttributeName('pyLabel', 'id', lists),
    'py label',
    "y is not a consonant here: py is on Pega's own list",
  );
  assert.equal(cleanAttributeName('pxTable', 'id', { prefixes: [], noise: [] }), 'px table', 'switched off');
});
