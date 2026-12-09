// The step parser's forms built in the second round of 2026-12-09 (docs/review/build-2026-12-09-round2-engine.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';

test('row 14: `it` after two subjects joined by and is refused, with a hint to say them', () => {
  assert.throws(
    () => parseSentence('ensure the "Name" Textbox and the "Email" Textbox are visible, then clear it'),
    (e: Error & { candidates?: string[]; possibleCause?: string }) =>
      /could mean any of 2 subjects/.test(e.message) &&
      /say "them"/.test(e.possibleCause ?? '') &&
      e.candidates?.[0] === 'clear them',
  );
  // `them` is all of them; `or` leaves one subject; a single subject is it.
  assert.doesNotThrow(() =>
    parseSentence('ensure the "Name" Textbox and the "Email" Textbox are visible, then clear them'),
  );
  assert.doesNotThrow(() =>
    parseSentence('ensure the "Name" Textbox or the "Email" Textbox is visible, then clear it'),
  );
  assert.doesNotThrow(() => parseSentence('click the "A" Button, then ensure it is visible'));
});
