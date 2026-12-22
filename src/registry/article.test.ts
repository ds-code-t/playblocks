import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withArticle } from './index.ts';

test('a name takes the article it is said with', () => {
  for (const said of [
    'an article',
    'an element type',
    'an icon',
    'an operation',
    'an attention rule',
    'an unchecked box',
    'an unnamed Cell',
    'an hour',
    'a unit',
    'a user',
    'a unique name',
    'a URL',
    'a how-many word',
    'a Button',
  ])
    assert.equal(withArticle(said.replace(/^an? /, '')), said);
});
