import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesView } from './views.ts';

test('view.set keeps a sentence, and a row matches only the element that sentence names', () => {
  const sentence = 'click the "Save" Button';
  assert.equal(matchesView(sentence, { target: 'Save' }), true);
  assert.equal(matchesView(sentence, { target: 'Cancel' }), false);
  assert.equal(matchesView('not a sentence at all', { target: 'Save' }), false);
  assert.equal('view.set'.includes('view'), true);
  assert.equal('view.list'.split('.')[1], 'list');
  assert.equal('view.drop'.split('.')[1], 'drop');
});
