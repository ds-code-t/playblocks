// What changed between two snapshots, as outline lines: by the element's own changes, so a scroll
// lists nothing that only moved with the page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { snapshotChanges } from './diff.ts';
import type { SnapshotFile } from './model.ts';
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

test('a tick changes one line, a toast adds one, a removed row takes its lines', () => {
  const a = page();
  const tick = snapshotChanges(a, page({ ticked: true }));
  assert.deepEqual(tick.changed, ['n202']);
  assert.equal(tick.lines.length, 1);
  assert.match(tick.lines[0], /^~ n202 .*\(was: n202 /);
  const toast = snapshotChanges(a, page({ toast: true }));
  assert.deepEqual(toast.added, ['n900']);
  assert.match(toast.lines[0], /^\+ n900 /);
  const gone = snapshotChanges(a, page({ gone: true }));
  assert.ok(gone.removed.includes('n211'));
  assert.ok(gone.lines.every((l) => l.startsWith('- ')));
});

test('a scroll that keeps the same elements in view lists none of the lines that only moved with the page', () => {
  const r = snapshotChanges(page(), page({ scroll: 5 }));
  assert.deepEqual([...r.added, ...r.changed, ...r.moved, ...r.removed], []);
  assert.deepEqual(r.lines, []);
});

test('max caps the lines and says how many more there were', () => {
  const r = snapshotChanges(page(), page({ ticked: true, toast: true }), {}, 1);
  assert.equal(r.lines.length, 1);
  assert.equal(r.truncated, 1);
});

test('a control whose words are in a part of it is listed when they change', () => {
  const at = (words: string) =>
    new Snapshot({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      html: `<html data-pb-id="n1" data-pb-box="0,0,800,600"><body data-pb-id="n2" data-pb-box="0,0,800,600"><button data-pb-id="n4" data-pb-box="0,40,80,20"><span data-pb-id="n5" data-pb-box="0,40,80,20">${words}</span></button></body></html>`,
    });
  const r = snapshotChanges(at('Save'), at('Saving…'));
  assert.deepEqual(r.changed, ['n4']);
  assert.match(r.lines[0], /^~ n4 button "Saving…" .*\(was: n4 button "Save"\)$/);
});

test('the changes of one part of the page: both snapshots are cut by the same slice', () => {
  const now = page({ ticked: true, toast: true });
  assert.deepEqual(snapshotChanges(page(), now, { under: 'n5' }).changed, ['n202']);
  assert.deepEqual(snapshotChanges(page(), now, { under: 'n5' }).added, []);
  assert.deepEqual(snapshotChanges(page(), now, { roles: ['status'] }).added, ['n900']);
  // A part that came with the change: everything in it is new.
  assert.deepEqual(snapshotChanges(page(), now, { under: 'n900' }).added, ['n900']);
});

test('two documents share no element, though their numbers repeat; an address that changes within one does', () => {
  const at = (document: string | undefined, url: string, button: string) =>
    new Snapshot({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      html: `<html data-pb-id="n1" data-pb-box="0,0,800,600"><body data-pb-id="n2" data-pb-box="0,0,800,600"><button data-pb-id="n10" data-pb-box="0,40,80,20">${button}</button></body></html>`,
      meta: { url, ...(document ? { document } : {}) },
    });
  const counts = (a: Snapshot, b: Snapshot) => {
    const c = snapshotChanges(a, b);
    return [c.added.length, c.changed.length, c.removed.length];
  };
  const pay = at('A', 'http://shop.test/a', 'Pay');
  assert.deepEqual(counts(pay, at('B', 'http://shop.test/a', 'Print')), [1, 0, 1]);
  assert.deepEqual(counts(pay, at('A', 'http://shop.test/b', 'Print')), [0, 1, 0]);
  // A stored page names no document: another site is another one.
  const stored = at(undefined, 'http://shop.test/a', 'Pay');
  assert.deepEqual(counts(stored, at(undefined, 'http://bank.test/a', 'Print')), [1, 0, 1]);
  assert.deepEqual(counts(stored, at(undefined, 'http://shop.test/a', 'Print')), [0, 1, 0]);
});
