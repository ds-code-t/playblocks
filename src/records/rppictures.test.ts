// Which pictures go to ReportPortal: the failure's, the step before it when it differs, once each.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodePng } from '../select/index.ts';
import { type PictureIn, type PictureOut, PicturePolicy } from './rppictures.ts';

/** A 128 x 72 picture of one colour, with a dark box at x (or none). */
function pic(name: string, shade: number, box?: number): PictureIn {
  const w = 128;
  const h = 72;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dark = box !== undefined && x >= box && x < box + 40 && y >= 10 && y < 50;
      data.set(dark ? [0, 0, 0, 255] : [shade, shade, shade, 255], i);
    }
  return { name, contentType: 'image/png', bytes: encodePng({ width: w, height: h, data }) };
}
const T1 = { id: 't1', title: 'adds to cart' };
const T2 = { id: 't2', title: 'checks out' };
const sent = (o: PictureOut[]) => o.flatMap((x) => ('send' in x ? [x.as ?? x.send.name] : []));
const texts = (o: PictureOut[]) => o.flatMap((x) => ('text' in x ? [x.text] : []));

test('failure mode: nothing for passing steps; the failure and the step before it when they differ', () => {
  const p = new PicturePolicy('failure');
  assert.deepEqual(sent(p.decide(T1, [pic('after: open the page', 240)], false)), []);
  assert.deepEqual(sent(p.decide(T1, [pic('after: click "Add"', 240, 10)], false)), []);
  const out = p.decide(T1, [pic('screenshot', 240, 70)], true, true);
  assert.deepEqual(sent(out), ['before the failure: after: click "Add"', 'screenshot']);
  assert.equal(p.sent, 2);
});

test('failure mode: the step before is left out when the grid says it is the same', () => {
  const p = new PicturePolicy('failure');
  p.decide(T1, [pic('after: open the page', 240, 10)], false);
  // A different file of the same look (a lighter shade by 2: under the cell threshold).
  const out = p.decide(T1, [pic('screenshot', 242, 10)], true, true);
  assert.deepEqual(sent(out), ['screenshot']);
});

test('each distinct picture is sent once per launch; a repeat is a line naming where it was first', () => {
  const p = new PicturePolicy('every');
  assert.deepEqual(sent(p.decide(T1, [pic('after: open the page', 240)], false)), ['after: open the page']);
  const again = p.decide(T1, [pic('after: reload', 240)], false);
  assert.deepEqual(sent(again), []);
  assert.deepEqual(texts(again), ['after: reload: same picture as step 1']);
  const other = p.decide(T2, [pic('after: open the page', 240)], false);
  assert.deepEqual(texts(other), ['after: open the page: same picture as step 1 of "adds to cart"']);
  assert.equal(p.sent, 1);
});

test('none sends no pictures; other attachments are not the policy business', () => {
  const p = new PicturePolicy('none');
  const out = p.decide(
    T1,
    [pic('screenshot', 240), { name: 'trace', contentType: 'application/zip', bytes: new Uint8Array(3) }],
    true,
  );
  assert.deepEqual(sent(out), []);
  assert.equal(out.length, 1);
});

test('a captioned picture (asked for) is sent in failure mode too', () => {
  const p = new PicturePolicy('failure');
  assert.deepEqual(sent(p.decide(T1, [pic('screenshot: Cart before checkout', 200)], false)), [
    'screenshot: Cart before checkout',
  ]);
});

test('failureOnly: the failure picture alone, never the step before', () => {
  const p = new PicturePolicy('failureOnly');
  p.decide(T1, [pic('after: click "Add"', 240, 10)], false);
  assert.deepEqual(sent(p.decide(T1, [pic('screenshot', 240, 70)], true, true)), ['screenshot']);
});
