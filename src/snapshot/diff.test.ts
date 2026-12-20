// What changed between two snapshots, as outline lines: by the element's own changes, so a scroll
// lists nothing that only moved with the page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { snapshotChanges } from './diff.ts';
import type { SnapshotFile } from './model.ts';
import { outline } from './outline.ts';
import { Snapshot } from './snapshot.ts';

const page = (o: { scroll?: number; ticked?: boolean; toast?: boolean; gone?: boolean } = {}): Snapshot => {
  const s = o.scroll ?? 0;
  const rows = Array.from(
    { length: 12 },
    (_, i) =>
      `<li data-pb-id="n${100 + i}" data-pb-box="0,${60 + i * 30},600,30">Order ${i} <input data-pb-id="n${200 + i}" type="checkbox" aria-label="Pick ${i}" data-pb-checked="${!!o.ticked && i === 2}" data-pb-box="560,${64 + i * 30},16,16"></li>`,
  );
  if (o.gone) rows.pop();
  const file: SnapshotFile = {
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<html data-pb-id="n1" data-pb-box="0,${-s},800,1200"><body data-pb-id="n2" data-pb-box="0,${-s},800,1200"><h1 data-pb-id="n3" data-pb-box="0,${10 - s},600,30">Orders</h1><button data-pb-id="n4" data-pb-box="0,${40 - s},80,20">Save</button><ul data-pb-id="n5" data-pb-box="0,${60 - s},600,360">${rows.join('')}</ul>${
      o.toast ? `<div data-pb-id="n900" role="status" data-pb-box="600,${-s},200,40">Saved</div>` : ''
    }</body></html>`,
  };
  return new Snapshot(file);
};
const lines = (sn: Snapshot) => outline(sn, { mode: 'human' }).split('\n').filter(Boolean);

test('a tick changes one line, a toast adds one, a removed row takes its lines', () => {
  const a = page();
  const tick = snapshotChanges(a, page({ ticked: true }), lines);
  assert.deepEqual(tick.changed, ['n202']);
  assert.equal(tick.lines.length, 1);
  assert.match(tick.lines[0], /^~ n202 .*\(was: n202 /);
  const toast = snapshotChanges(a, page({ toast: true }), lines);
  assert.deepEqual(toast.added, ['n900']);
  assert.match(toast.lines[0], /^\+ n900 /);
  const gone = snapshotChanges(a, page({ gone: true }), lines);
  assert.ok(gone.removed.includes('n211'));
  assert.ok(gone.lines.every((l) => l.startsWith('- ')));
});

test('a scroll that keeps the same elements in view lists none of the lines that only moved with the page', () => {
  const r = snapshotChanges(page(), page({ scroll: 5 }), lines);
  assert.deepEqual([...r.added, ...r.changed, ...r.moved, ...r.removed], []);
  assert.deepEqual(r.lines, []);
});

test('max caps the lines and says how many more there were', () => {
  const r = snapshotChanges(page(), page({ ticked: true, toast: true }), lines, 1);
  assert.equal(r.lines.length, 1);
  assert.equal(r.truncated, 1);
});
