// A kept page as the views draw it: where its elements stand and what each is, what changed since the
// page before, its copy; a desktop app's window has no copy, and its elements stand where its picture
// shows them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SnapshotFile } from '../snapshot/index.ts';
import { seen } from './index.ts';
// @ts-expect-error a page's own script, which has no types
import { pageMarks, pictureMarks, stepsOnPage } from './site/marks.js';

const page = (body: string, more: Partial<SnapshotFile> = {}): SnapshotFile => ({
  v: 1,
  kind: 'browser',
  viewport: { width: 400, height: 300 },
  html: `<html data-pb-id="n0"><body data-pb-id="n1">${body}</body></html>`,
  ...more,
});
const SAVE = '<button data-pb-id="n2" data-pb-box="110,60,80,30">Save</button>';

test('a page gives its elements, its copy, and what changed since the one before', () => {
  const before = page(`${SAVE}<p role="status" data-pb-id="n3" data-pb-box="10,100,80,20">Wait</p>`);
  const now = page(
    `${SAVE.replace('Save', 'Saved')}<h1 data-pb-id="n4" data-pb-box="10,10,200,30">Orders</h1><button data-pb-id="n5" data-pb-box="10,900,80,30">Below</button>`,
  );
  const p = seen(now, '', 'abc', before);
  assert.deepEqual(
    p.elements.map((e) => [e.ref, e.role, e.name, e.act, e.box]),
    [
      ['n2', 'button', 'Saved', true, [110, 60, 80, 30]],
      ['n4', 'heading', 'Orders', undefined, [10, 10, 200, 30]],
      // Below the window: the page is drawn whole, and a scroll brings it.
      ['n5', 'button', 'Below', true, [10, 900, 80, 30]],
    ],
  );
  assert.deepEqual([p.frame, p.w, p.h, p.scroll], ['abc', 400, 300, { x: 0, y: 0 }]);
  assert.match(p.html ?? '', /<button data-pb-id="n2">Saved<\/button>/);
  const kinds = Object.fromEntries(p.changes!.map((c) => [c.ref, c.kind]));
  assert.deepEqual([kinds.n2, kinds.n3, kinds.n4], ['changed', 'gone', 'added']);
  assert.deepEqual(p.changes!.find((c) => c.ref === 'n3')?.box, [10, 100, 80, 20]);
  assert.equal(seen(now, '', '').changes, undefined);
});

test("an app's window has no copy, and its elements stand where its picture shows them", () => {
  // The window is on a monitor to the left: where it is on the screen moves nothing.
  const p = seen(
    page(
      `${SAVE}<div role="tab" aria-selected="false" data-pb-id="n3" data-pb-box="200,60,80,30">Other</div>`,
      {
        kind: 'desktop',
        frame: { scroll: { x: 0, y: 0 }, origin: { x: -1559, y: 90 }, treeAt: 0 },
      },
    ),
    '',
    '',
  );
  assert.equal(p.html, undefined);
  assert.deepEqual(p.elements[0]!.box, [110, 60, 80, 30]);
  assert.deepEqual([p.elements[0]!.shut, p.elements[1]!.shut], [undefined, true]);
});

test('the steps on a page are those of its own tab, whatever was done in another between them', () => {
  const kept = (st: number, tab: string, url: string) => ({ st, tab, url, sentence: `click ${st}` });
  const pages = [
    kept(1, 't1', '/a'),
    kept(2, 'a1', '/a'),
    kept(3, 't1', '/a'),
    kept(4, 't2', '/b'),
    kept(5, 't1', '/a'),
    kept(6, 't1', '/c'),
  ];
  const on = (i: number) => stepsOnPage({ pages }, pages[i]).map((p: { st: number }) => p.st);
  assert.deepEqual([on(2), on(1), on(3), on(5)], [[1, 3, 5], [2], [4], [6]]);
});

test('the marks: a press the picture shows, and every element, those in the window first when they are too many', () => {
  const press = (t: number, msg: string) => ({ k: 'input', t, msg, x: 5, y: 5 });
  const moment = {
    picture: {},
    marks: [press(1, 'first'), press(3, 'wheel'), press(4, 'later')],
    pointer: [4, 5, 5],
  };
  const labels = (m: object) => pictureMarks({ ...moment, ...m }).map((x: { label: string }) => x.label);
  assert.deepEqual(labels({}), ['first', 'wheel', 'later', 'the pointer']);
  assert.deepEqual(labels({ scrolled: 3 }), ['first', 'wheel']);
  const row = (i: number) => ({
    ref: `n${i}`,
    role: 'row',
    name: '',
    level: 'visible',
    box: [0, 5000 - i, 10, 1],
  });
  const all = { w: 400, h: 300, elements: Array.from({ length: 5000 }, (_, i) => row(i)) };
  const boxes = pageMarks({ pages: [] }, {}, all, { boxes: true });
  assert.equal(boxes.length, 3000);
  assert.deepEqual([boxes[0].ref, boxes[299].ref], ['n4701', 'n0']);
});
