// The whole sentences held on 2026-12-11, read by the step reader (Dan, 2026-12-11 20:58). The
// pieces (targets, checks, loop heads) are in src/lexicon/held-2026-12-11.test.ts. A sentence the
// core does not read yet is marked todo with the slice that will build it; take the mark off when
// its slice lands. Nothing here is locked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';

/** [sentence, the slice that builds it when the core does not read it yet] */
const HELD: [string, string?][] = [
  ['click every Link'],
  ['click any unchecked Checkbox'],
  ['click 3 Buttons'],
  ['ensure every Row is checked'],
  ['for every Row, check the Checkbox in it'],
  ['click the only "Save" Button'],
  ['for 3 Buttons: click it'],
  ['for the only 3 Rows: click it'],
  ['click the Textbox labelled "Name"'],
  ['wait 250 milliseconds'],
  ['wait 2 hours'],
  ['verify the Status is "Open"'],
  ['try the Toast is hidden', 'the failure-mode slot'],
  ['verify click the "Save" Button', 'the failure-mode slot'],
  ['try click the "Dismiss" Button', 'the failure-mode slot'],
  ['if verified the Dialog is visible then click the "OK" Button', 'the failure-mode slot'],
  ['if able to click the "Close" Button then click the "OK" Button', 'the failure-mode slot'],
  ['run test "checkout as a guest"', 'run test and run flow as steps'],
  ['run flow "login"', 'run test and run flow as steps'],
];

for (const [sentence, slice] of HELD) {
  test(`held 2026-12-11, sentence: ${sentence}`, slice ? { todo: `not read yet (${slice})` } : {}, () => {
    assert.notEqual(parseSentence(sentence), undefined, 'the core reads it');
  });
}
