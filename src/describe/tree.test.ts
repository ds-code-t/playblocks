// The built-in profile tree (lexicon row 15) and the prefix lists in profiles (row 10).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  activeBranch,
  branchFor,
  CONSONANT_PREFIX,
  getCategory,
  setActiveBranch,
  setTreeNode,
  treeList,
  treeValue,
  typeSources,
} from './index.ts';

test('the tree: global, browser with one profile per browser, desktop with each system', () => {
  assert.deepEqual(branchFor({ kind: 'browser', browser: 'chromium' }), ['global', 'browser', 'chromium']);
  assert.deepEqual(branchFor({ kind: 'browser', browser: 'firefox' }), ['global', 'browser', 'firefox']);
  assert.deepEqual(branchFor({ kind: 'browser', browser: 'webkit' }), ['global', 'browser', 'webkit']);
  assert.deepEqual(branchFor({ kind: 'desktop', os: 'win32' }), ['global', 'desktop', 'windows']);
  assert.deepEqual(branchFor({ kind: 'desktop', os: 'darwin' }), ['global', 'desktop', 'mac']);
  // The general prefix list is on global; desktop starts over (no web class names there).
  assert.ok(treeList('prefixes', ['global', 'browser', 'chromium']).includes('slds'));
  assert.deepEqual(treeList('prefixes', ['global', 'desktop', 'windows']), []);
  assert.deepEqual(treeList('nameAttributes', ['global', 'desktop', 'windows']), ['AutomationId']);
  assert.equal(treeValue('prefixPattern', ['global', 'browser']), CONSONANT_PREFIX);
  assert.equal(treeValue('unknownTypes', ['global', 'desktop', 'mac']), 'custom');
});

test('a node of the branch in force defines types over the catalog; switching the branch takes them away', () => {
  const before = activeBranch();
  setTreeNode('firefox', { types: { 'save button': { roles: ['button'], css: '.ff-save' } } });
  try {
    setActiveBranch({ kind: 'browser', browser: 'firefox' });
    assert.equal(getCategory('Save Button')?.css, '.ff-save');
    assert.match(typeSources('Save Button')[0].from, /built-in profile firefox/);
    setActiveBranch({ kind: 'browser', browser: 'chromium' });
    assert.equal(getCategory('Save Button'), undefined);
    // A node can switch the consonant-pair pattern off below it.
    setTreeNode('chromium', { prefixPattern: false });
    assert.equal(treeValue('prefixPattern', ['global', 'browser', 'chromium']), false);
  } finally {
    setTreeNode('firefox', undefined);
    setTreeNode('chromium', undefined);
    setActiveBranch(before);
  }
});
