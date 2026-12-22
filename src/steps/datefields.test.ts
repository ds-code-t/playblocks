// What a field drawn in parts takes: the text of a step, read by the value types, as the field holds it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asHeld } from './datefields.ts';

test('a date is written as each kind of field holds it', () => {
  for (const [text, kind, held] of [
    ['2026-12-24', 'date', '2026-12-24'],
    ['24/12/2026', 'date', '2026-12-24'],
    ['2026-12-24T09:30Z', 'date', '2026-12-24'],
    ['2026-12-24T09:30', 'datetime-local', '2026-12-24T09:30'],
    ['2026-12-24 09:30:15', 'datetime-local', '2026-12-24T09:30:15'],
    ['2026-12', 'month', '2026-12'],
    ['2026-12-24', 'month', '2026-12'],
    ['2026-W07', 'week', '2026-W07'],
    // A year's first week holds its first Thursday: the days round New Year fall in either year.
    ['2026-12-31', 'week', '2026-W53'],
    ['2027-01-03', 'week', '2026-W53'],
    ['2027-01-04', 'week', '2027-W01'],
    ['2024-12-30', 'week', '2025-W01'],
    ['9:30 PM', 'time', '21:30'],
    ['12:05 AM', 'time', '00:05'],
    ['21:05:10', 'time', '21:05:10'],
    [' ', 'date', ''],
  ])
    assert.equal(asHeld(text, kind), held, `${text} in a ${kind} field`);
});

test('a text that says no such value is refused, never guessed at', () => {
  assert.throws(() => asHeld('next week', 'date'), /"next week" cannot be read as date/);
  assert.throws(() => asHeld('2026-02-30', 'date'), /no calendar has month 2, day 30/);
  assert.throws(() => asHeld('10/12/2026', 'date'), /it could be 2026-10-12 or 2026-12-10/);
  assert.throws(() => asHeld('noon', 'time'), /cannot be read as time/);
  assert.throws(() => asHeld('2026-12-24', 'datetime-local'), /says no time of day/);
});
