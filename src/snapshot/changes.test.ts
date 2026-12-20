// A frame kept as changes: what differs between two frames, element by element, and the frame read
// back from them, byte for byte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedRefs, changesOf, withChanges } from './changes.ts';
import type { SnapshotFile } from './model.ts';

/** A page of rows; `scroll` moves every box up, `top` adds a row above the others. */
function page(o: { scroll?: number; top?: boolean; ticked?: boolean; rows?: number } = {}): SnapshotFile {
  const s = o.scroll ?? 0;
  const rows: string[] = [];
  let y = 40 - s;
  if (o.top) {
    rows.push(`<li data-pb-id="n900" data-pb-box="0,${y},800,20">New row</li>`);
    y += 20;
  }
  for (let i = 0; i < (o.rows ?? 50); i++) {
    rows.push(
      `<li data-pb-id="n${100 + i}" data-pb-box="0,${y},800,20">Row ${i} <input data-pb-id="n${300 + i}" type="checkbox" data-pb-checked="${!!o.ticked && i === 3}" data-pb-box="760,${y + 2},16,16"></li>`,
    );
    y += 20;
  }
  return {
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<html data-pb-id="n1" data-pb-box="0,${-s},800,1200" data-pb-page-scroll="0,${s},800,1200,800,600"><head data-pb-id="n2"><title data-pb-id="n3">Rows</title></head><body data-pb-id="n4" data-pb-box="0,${-s},800,1200">
<h1 data-pb-id="n5" data-pb-box="0,${-s},800,30">Rows</h1><ul data-pb-id="n6" data-pb-box="0,${40 - s},800,1000">${rows.join('\n')}</ul></body></html>`,
    meta: { url: 'https://app.test/rows' },
    frame: { scroll: { x: 0, y: s }, treeAt: 0 },
  };
}

test('a frame read back from its changes is the same frame, byte for byte', () => {
  const a = page();
  for (const b of [page({ ticked: true }), page({ scroll: 400 }), page({ top: true }), page({ rows: 48 })]) {
    const c = changesOf(a, b);
    assert.ok(c, 'kept as changes');
    assert.equal(JSON.stringify(withChanges(a, c)), JSON.stringify(b));
  }
});

test('a tick, a scroll and a row added above change few elements: boxes are relative to the element around them', () => {
  const a = page();
  assert.deepEqual(changedRefs(a, page({ ticked: true })), {
    added: [],
    changed: ['n303'],
    gone: [],
    moved: [],
  });
  // A scroll moves the page's root: what lies inside keeps its place in it.
  assert.deepEqual(changedRefs(a, page({ scroll: 400 }))?.changed, ['n1']);
  const top = changedRefs(a, page({ top: true }));
  assert.deepEqual(top?.added, ['n900']);
  // Every row below moved down 20 pixels inside the list.
  assert.equal(top?.changed.length, 50);
  const fewer = changedRefs(a, page({ rows: 48 }));
  assert.deepEqual(fewer?.gone.sort(), ['n148', 'n149', 'n348', 'n349']);
});

test('markup that does not read back the same is not kept as changes', () => {
  const a = page();
  assert.equal(changesOf(a, { ...a, html: '<html><body>no refs</body></html>' }), undefined);
  assert.equal(changesOf(a, { ...a, html: a.html.replace('n5', 'n4') }), undefined);
  assert.equal(changesOf({ ...a, html: `${a.html}<p data-pb-id="n7">` }, a), undefined);
});
