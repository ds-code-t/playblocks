import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoryWord, getCategory } from '../element-types/index.ts';
import '../steps/index.ts';
import { drawnDate, partKinds } from './drawndate.ts';
import { query } from './query.ts';
import { Snapshot } from './snapshot.ts';

type Part = [min: number, max: number, now?: number];
const field = (label: string, parts: Part[], more = '') =>
  `<span id="${label}">${label}</span><div role="group" aria-labelledby="${label}">${parts
    .map(
      ([min, max, now], i) =>
        `<span role="spinbutton" id="${label}${i}" aria-label="part ${i}," aria-labelledby="${label}${i} ${label}" aria-valuemin="${min}" aria-valuemax="${max}"${now === undefined ? '' : ` aria-valuenow="${now}"`} contenteditable="true" ${more}>${now ?? '--'}</span>`,
    )
    .join('/')}</div>`;
const page = (body: string) => {
  let n = 0;
  const html = `<html><body>${body}</body></html>`.replace(
    /<([a-z]+)(?=[ >])/g,
    (m) => `${m} data-pb-id="n${n++}"`,
  );
  return new Snapshot({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html });
};
const MONTH: Part = [1, 12, 3];
const DAY: Part = [1, 31, 14];
const YEAR: Part = [0, 9999, 2027];

test('what a part of a date holds is told by its numbers, in any order and any language', () => {
  const kinds = (...parts: Part[]) => partKinds(parts.map(([min, max]) => ({ min, max })));
  assert.deepEqual(kinds([1, 31], [1, 12], [1, 9999]), ['day', 'month', 'year']);
  // A 1 to 12 in front of the minutes is an hour, else a month.
  assert.deepEqual(kinds([1, 12], [1, 29], [0, 99], [1, 12], [0, 59], [0, 59], [0, 1]), [
    'month',
    'day',
    'year',
    'hour',
    'minute',
    'second',
    'ampm',
  ]);
  assert.deepEqual(kinds([0, 23], [0, 59]), ['hour', 'minute']);
  assert.equal(kinds([1, 12], [0, 500]), undefined);
});

test("a date a page draws in parts is one field, and holds what the browser's own would", () => {
  const snap = page(
    [
      field('Start', [MONTH, DAY, YEAR]),
      field('End', [MONTH, [1, 31], YEAR]),
      field('Card', [
        [1, 12, 12],
        [0, 99, 27],
      ]),
      field('Alarm', [
        [1, 12, 12],
        [0, 59, 7],
        [0, 1, 0],
      ]),
      field('Meeting', [DAY, MONTH, YEAR, [1, 12, 9], [0, 59, 5], [0, 1, 1]]),
      field('Locked', [MONTH, DAY, YEAR], 'aria-disabled="true"'),
      field('Size', [
        [1, 500, 2],
        [1, 500, 3],
      ]),
      `<div role="group" aria-label="Trip">${field('Back', [MONTH, DAY, YEAR])}</div>`,
    ].join(''),
  );
  const told = (words: string) => {
    const [hit, ...more] = query(snap, words);
    assert.equal(more.length, 0, words);
    const n = hit && snap.node(hit.ref);
    return n && [n.date, n.value];
  };
  assert.deepEqual(told('the "Start" Date Box'), ['date', '2027-03-14']);
  assert.deepEqual(told('the "End" Date Box'), ['date', '']);
  assert.deepEqual(told('the "Card" Date Box'), ['month', '2027-12']);
  assert.deepEqual(told('the "Alarm" Textbox'), ['time', '00:07']);
  assert.deepEqual(told('the "Meeting" Date Box'), ['datetime-local', '2027-03-14T21:05']);
  assert.deepEqual(told('the "Back" Date Box'), ['date', '2027-03-14']);
  assert.equal(query(snap, 'the disabled Date Box').length, 1);
  // Its label names the whole of it, and a part by what it says of itself.
  assert.deepEqual(told('the "part 1, Start" Textbox'), [undefined, '14']);
  // Two numbers that are no date, and a group round such a field, are none.
  assert.equal(told('the "Size" Date Box'), undefined);
  assert.equal(told('the "Trip" Date Box'), undefined);
});

test('what is told of a drawn date and what the type finds are the same groups', () => {
  const css = getCategory(categoryWord('date box')?.own ?? 'date box')?.css ?? '';
  const all: Part[][] = [
    [MONTH, DAY, YEAR],
    [MONTH, [0, 99]],
    [YEAR, MONTH],
    [
      [1, 12],
      [0, 59],
    ],
    [
      [0, 23],
      [0, 59],
      [0, 59],
    ],
    [DAY, YEAR],
    [MONTH, [1, 500]],
  ];
  for (const parts of all) {
    const el = page(field('X', parts)).root.querySelector('[role="group"]')!;
    const kind = drawnDate(el)?.kind;
    assert.equal(el.matches(css), !!kind && kind !== 'time', JSON.stringify(parts));
  }
});
