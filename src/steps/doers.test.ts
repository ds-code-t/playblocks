// Binders and doers are held in step: a doer is keyed by a verb of the shipped grammar that a
// binder binds, by the check's (`ensure`, a mode word) or by a custom step's template, so what a word means and how it is
// done are both written under the word itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORDS } from '../backbone/index.ts';
import { binderWords } from './bind.ts';
import { doerOf, doerWords } from './doers.ts';
import { parseSentence, type StepAction } from './grammar.ts';
import { doneInApp } from './ondriver.ts';
import './run.ts';

test('every doer is a verb of the grammar with a binder, a mode word of a check, or a custom step', () => {
  const verbs = new Set(WORDS.filter((w) => w.kind === 'verb').map((w) => w.key));
  const modes = new Set(WORDS.filter((w) => w.kind === 'mode').map((w) => w.key));
  const bound = new Set(binderWords());
  // A custom step's words are its own: one template, and one doer, for every one.
  const bad = doerWords().filter(
    (w) => !(verbs.has(w) && bound.has(w)) && !modes.has(w) && w !== 'action.custom',
  );
  assert.deepEqual(bad, []);
  assert.ok(doerWords().includes('double-click'));
  assert.ok(doerWords().includes('ensure'));
});

test('with an app in focus a phrase is done there when its word has a doer; what only a browser has is not', () => {
  const of = (line: string): StepAction => {
    const a = parseSentence(line).actions[0];
    return a.word === 'group' ? a.group![0] : a;
  };
  // Every word with a doer, asked of its doer: no list of words to keep.
  for (const w of doerWords()) {
    const a = { word: w } as StepAction;
    assert.equal(doneInApp(a), !!doerOf(a), w);
  }
  for (const line of [
    'ensure the "Name" Textbox value is "Ada"',
    'expand the "More" Tree Item',
    'minimize the "Orders" Window',
    'close the "Orders" Window',
    'press the mouse on the "Save" Button',
    'in the "Lines" Group and below the "Save" Button, click the "Edit" Button',
    'wait for the "Save" Button',
    'accept the Dialog',
    'take a screenshot of the "Lines" Group',
    'log the "Name" Textbox value',
  ])
    assert.ok(doneInApp(of(line)), line);
  for (const line of [
    'go offline',
    'open a new Browser',
    'open the "Orders" App',
    'switch to the 1st Browser',
    'close the "Orders" App',
    'in the "Orders" App, click the "Save" Button',
  ])
    assert.ok(!doneInApp(of(line)), line);
});
