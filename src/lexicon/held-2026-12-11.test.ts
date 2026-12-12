// The sentences held on 2026-12-11, read by the application's own grammar (Dan, 2026-12-11 20:58:
// "prioritize integrating everything we decided into the core of PlayBlocks"). Each line is one
// sentence the sandbox prints (sandbox/grammar/checks/locked.mjs holds the same list). A sentence
// the core does not read yet is marked todo with the slice that will build it, so nothing held is
// left unbuilt silently; take the mark off when its slice lands. Nothing here is locked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from '../steps/grammar.ts';
import { actionQuery, parseCheck, parseLoopHead } from './index.ts';

type Reader = 'action' | 'check' | 'loop' | 'sentence';
const read: Record<Reader, (t: string) => unknown> = {
  action: (t) => actionQuery(t),
  check: (t) => parseCheck(t),
  loop: (t) => parseLoopHead(t),
  sentence: (t) => parseSentence(t),
};

/** [reader, sentence, the slice that builds it when the core does not read it yet] */
const HELD: [Reader, string, string?][] = [
  // the how-many words: one table (15:56, 16:05, 16:14, 17:42, 18:25, 18:45)
  ['action', 'every Link'],
  ['action', 'any unchecked Checkbox'],
  ['action', 'no Button'],
  ['action', '3 Buttons'],
  ['action', 'at least 3 Buttons'],
  ['action', 'every 2nd Row'],
  ['action', 'the 2nd Cell in every Row'],
  ['action', 'the Row with 3 Cells and no unchecked Cell'],
  ['action', 'the Row with some Cells containing "A"', 'how-many: some where a word tests'],
  ['action', 'the only "Save" Button', 'how-many: the only'],
  ['action', 'the only 3 Rows', 'how-many: the only'],
  ['check', 'every Row is checked'],
  ['check', 'no Row is checked'],
  ['check', '3 Rows are checked'],
  ['check', 'every 2nd Row is checked'],
  ['check', 'some Rows are checked', 'how-many: some where a word tests'],
  ['check', 'the only 3 Rows are checked', 'how-many: the only'],
  ['loop', 'for every Row'],
  ['loop', 'for any Row'],
  ['loop', 'for no Row'],
  ['loop', 'for every 2nd Cell'],
  ['loop', 'for 3 Buttons', 'how-many: a count after for (18:25)'],
  ['loop', 'for the only 3 Rows', 'how-many: the only'],
  ['sentence', 'click every Link'],
  ['sentence', 'click any unchecked Checkbox'],
  ['sentence', 'click 3 Buttons'],
  ['sentence', 'ensure every Row is checked'],
  ['sentence', 'for every Row, check the Checkbox in it'],
  ['sentence', 'click the only "Save" Button', 'how-many: the only'],
  ['sentence', 'for 3 Buttons: click it', 'how-many: a count after for (18:25)'],
  ['sentence', 'for the only 3 Rows: click it', 'how-many: the only'],
  // the word in front of a group (10:54)
  ['check', 'the Paragraph contains none of "error" "failed"', 'groups: none of, 2 of, at least 2 of'],
  [
    'check',
    'the Paragraph contains at least 2 of "terms" "privacy" "cookies"',
    'groups: none of, 2 of, at least 2 of',
  ],
  // is (10:06, 10:49)
  ['check', 'the Status is "Open"'],
  ['check', 'the Active Element is a Textbox'],
  ['check', 'the Active Element is the 2nd checked Row', 'is the: a found element'],
  ['action', 'the Element starting with "A" and that is a Row', 'is a, as a filter'],
  // labelled, and what a comparison word reads (11:22, 17:35)
  ['sentence', 'click the Textbox labelled "Name"'],
  ['action', 'the Textbox labelled "Name"', 'labelled in the lexicon reader'],
  ['check', 'the Textbox is labelled "Name"', 'labelled in the lexicon reader'],
  ['check', 'the "Name" Textbox contains "Ada"'],
  ['action', 'the Textbox label matching /Name|Email/'],
  // has a value, is blank (15:08)
  ['check', 'the "Name" Textbox is blank'],
  ['action', 'the blank Textbox'],
  ['check', 'the "Name" Textbox has a value', 'has a value as a claim and a filter'],
  ['action', 'the Textbox that has a value', 'has a value as a claim and a filter'],
  // units are variants of their type (09:30)
  ['sentence', 'wait 250 milliseconds'],
  ['sentence', 'wait 2 hours'],
  ['check', 'the Cell duration is less than 2 hours', 'a unit after a number in a comparison'],
  // ensure, verify, try: one slot (09:44)
  ['sentence', 'verify the Status is "Open"'],
  ['sentence', 'try the Toast is hidden', 'the failure-mode slot'],
  ['sentence', 'verify click the "Save" Button', 'the failure-mode slot'],
  ['sentence', 'try click the "Dismiss" Button', 'the failure-mode slot'],
  ['sentence', 'if verified the Dialog is visible then click the "OK" Button', 'the failure-mode slot'],
  ['sentence', 'if able to click the "Close" Button then click the "OK" Button', 'the failure-mode slot'],
  // run test (15:20)
  ['sentence', 'run test "checkout as a guest"', 'run test and run flow as steps'],
  ['sentence', 'run flow "login"', 'run test and run flow as steps'],
];

for (const [reader, sentence, slice] of HELD) {
  test(`held 2026-12-11, ${reader}: ${sentence}`, slice ? { todo: `not read yet (${slice})` } : {}, () => {
    assert.notEqual(read[reader](sentence), undefined, 'the core reads it');
  });
}
