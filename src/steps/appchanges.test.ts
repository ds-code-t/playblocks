// What came and went in an app's window between two looks at it, and the words round it: a key that an app cuts
// into several controls stands in no part of it once it is known, and in one row where it is told only later.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Snapshot } from '../snapshot/index.ts';
import { addSecret } from '../template/index.ts';
import { windowChanges } from './appchanges.ts';

const FAR = 'and so on '.repeat(9);
/** A window by the words of its labels; a list of them is a group. */
const windowOf = (...labels: (string | string[])[]): Snapshot => {
  let id = 0;
  const label = (text: string | string[]): string => {
    const at = `data-pb-id="n${++id}" data-pb-path="/Window/${id}" data-pb-box="0,${20 * id},200,20"`;
    return typeof text === 'string'
      ? `<pb-text ${at} aria-label="${text}">${text}</pb-text>`
      : `<pb-pane role="group" ${at}>${text.map(label).join('')}</pb-pane>`;
  };
  const inside = labels.map(label).join('');
  return new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 800, height: 600 },
    html: `<pb-window data-pb-id="n0" data-pb-path="/Window" aria-label="Licence" data-pb-box="0,0,800,600">${inside}</pb-window>`,
  });
};
/** The labels that came and went, and the rows of texts round them. */
const between = (before: Snapshot, now: Snapshot) => {
  const { changes, rows } = windowChanges(before, now, 7);
  return {
    came: changes.filter((c) => c.kind === 'appear' && c.role === 'text').map((c) => c.text || c.name),
    went: changes.filter((c) => c.kind === 'hide' && c.role === 'text').map((c) => c.text),
    rows: rows.map((r) => r.texts),
  };
};

test('a label that came is told with the words of those round it, a stretch of the window to a row', () => {
  const before = windowOf(FAR, 'Zqv', 'Jwx', FAR, 'end');
  assert.deepEqual(between(before, before), { came: [], went: [], rows: [] });
  // The first and the last part of it stood there before.
  assert.deepEqual(between(before, windowOf(FAR, 'Zqv', ['Kpw7'], 'Jwx', FAR, 'end')), {
    came: ['Kpw7'],
    went: [],
    rows: [[FAR.trim(), 'Zqv', 'Kpw7', 'Jwx', FAR.trim()]],
  });
  // Two of one name are two, and what is far from what changed is in no row.
  const far = between(windowOf('a1', FAR, FAR, 'b1', 'b1'), windowOf('a1', 'a2', FAR, FAR, 'b1'));
  assert.deepEqual([far.came, far.went], [['a2'], ['b1']]);
  assert.deepEqual(far.rows, [
    ['a1', 'a2', FAR.trim()],
    [FAR.trim(), 'b1', 'b1'],
  ]);
});

test('no part of a known secret is told that a window cuts into several labels', () => {
  addSecret('ZqvKpw7Jwx');
  const { came, rows } = between(
    windowOf('Your key', 'Zqv'),
    windowOf('Your key', 'Zqv', ['Kpw7'], 'Jwx', 'ok'),
  );
  assert.deepEqual(came, ['******', '******', 'ok']);
  assert.doesNotMatch(JSON.stringify(rows), /Zqv|Kpw|Jwx/);
});
