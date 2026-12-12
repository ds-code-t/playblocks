// The sentences held on 2026-12-11, read by the application's own grammar (Dan, 2026-12-11 20:58:
// "prioritize integrating everything we decided into the core of PlayBlocks"). Each line is one
// sentence the sandbox prints (sandbox/grammar/checks/locked.mjs holds the same list). A sentence
// the core does not read yet is marked todo with the slice that will build it, so nothing held is
// left unbuilt silently; take the mark off when its slice lands. Nothing here is locked. The whole
// sentences are in src/steps/held-2026-12-11.test.ts (the step reader lives there).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionQuery, parseCheck, parseLoopHead } from './index.ts';

type Reader = 'action' | 'check' | 'loop';
const read: Record<Reader, (t: string) => unknown> = {
  action: (t) => actionQuery(t),
  check: (t) => parseCheck(t),
  loop: (t) => parseLoopHead(t),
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
  ['action', 'the Row with some Cells containing "A"'],
  ['action', 'the only "Save" Button'],
  ['action', 'the only 3 Rows'],
  ['check', 'every Row is checked'],
  ['check', 'no Row is checked'],
  ['check', '3 Rows are checked'],
  ['check', 'every 2nd Row is checked'],
  ['check', 'some Rows are checked'],
  ['check', 'the only 3 Rows are checked'],
  ['loop', 'for every Row'],
  ['loop', 'for any Row'],
  ['loop', 'for no Row'],
  ['loop', 'for every 2nd Cell'],
  ['loop', 'for 3 Buttons'],
  ['loop', 'for the only 3 Rows'],
  // the word in front of a group (10:54)
  ['check', 'the Paragraph contains none of "error" "failed"'],
  ['check', 'the Paragraph contains at least 2 of "terms" "privacy" "cookies"'],
  // is (10:06, 10:49)
  ['check', 'the Status is "Open"'],
  ['check', 'the Active Element is a Textbox'],
  ['check', 'the Active Element is the 2nd checked Row'],
  ['action', 'the Element starting with "A" and that is a Row'],
  // is asserts the type of its owner; a comparison word takes a kind of value (22:06, 22:09)
  ['check', '{{total}} is a number'],
  ['check', 'the Cell content is a number'],
  ['check', 'the Cell contains a number'],
  ['check', 'the Cell contains a number or a date'],
  ['action', 'the Cell containing a number'],
  // the label and the identifier named as parts (23:14, 23:27; labelled is not kept), and what a comparison word reads (17:35)
  ['action', 'the Textbox where the label is "Name"'],
  ['action', 'the Field where the identifier contains "Case"'],
  ['action', 'the Button where the identifier is "save" ignoring case'],
  ['check', 'the Textbox label is "Name"'],
  ['check', 'the "Name" Textbox contains "Ada"'],
  ['action', 'the Textbox where the label is /Name|Email/'],
  ['action', 'the /^Case/ Field'],
  ['action', 'the Link where the attribute "href" contains "/help"'],
  // has a value, is blank (15:08)
  ['check', 'the "Name" Textbox is blank'],
  ['action', 'the blank Textbox'],
  ['check', 'the "Name" Textbox has a value'],
  ['action', 'the Textbox that has a value'],
  // units are variants of their type (09:30)
  ['check', 'the Cell duration is less than 2 hours'],
  // ensure, verify, try: one slot (09:44)
  // run test (15:20)
];

for (const [reader, sentence, slice] of HELD) {
  test(`held 2026-12-11, ${reader}: ${sentence}`, slice ? { todo: `not read yet (${slice})` } : {}, () => {
    assert.notEqual(read[reader](sentence), undefined, 'the core reads it');
  });
}
