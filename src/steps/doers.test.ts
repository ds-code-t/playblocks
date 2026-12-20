// Binders and doers are held in step: a doer is keyed by a verb of the shipped grammar that a
// binder binds, so what a word means and how it is done are both written under the word itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORDS } from '../backbone/index.ts';
import { binderWords } from './bind.ts';
import { doerWords } from './doers.ts';
import './run.ts';

test('every doer is a verb of the grammar with a binder', () => {
  const verbs = new Set(WORDS.filter((w) => w.kind === 'verb').map((w) => w.key));
  const bound = new Set(binderWords());
  const bad = doerWords().filter((w) => !verbs.has(w) || !bound.has(w));
  assert.deepEqual(bad, []);
  assert.ok(doerWords().includes('double-click'));
});
