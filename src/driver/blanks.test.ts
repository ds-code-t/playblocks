// Where a text goes on in a field whose mask shows its blanks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blanksIn } from './blanks.ts';

test('a mask shows its blanks from behind the last letter, and what a person wrote shows none', () => {
  for (const [value, ...want] of [
    ['____ ____', 0, 0, true],
    ['+1 (___) ___-____', 2, 4, true],
    ['+1 (555) ___-____', 7, 9, true],
    ['24/12/____', 5, 6, true],
    ['ID-_-_-_', 2, 3, true],
    // Signs alone, and none of them a blank.
    ['  /  /  ', 0, -1, true],
    // The mask's or a person's: the caret tells.
    ['NR 2026-____/A', 7, 8, false],
    ['123___', 3, 3, false],
    ['foo__bar', 3, 3, false],
    ['é__', 1, 1, false],
    [''],
    ['foo_'],
    ['snake_case_name'],
    ['+1 (555) 123-4567'],
  ] as const) {
    const [from, to, sure] = want;
    assert.deepEqual(blanksIn(value), from === undefined ? undefined : { from, to, sure }, value);
  }
});
