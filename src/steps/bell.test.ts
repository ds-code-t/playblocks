// What the bell says appeared in a changed box of the window, read from two frames of a page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Snapshot } from '../snapshot/index.ts';
import { appearedIn } from './bell.ts';

const frame = (outcome: string, more = '') =>
  new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 1280, height: 720 },
    html: `<html><body data-pb-id="n1" data-pb-box="0,0,1280,720"><main data-pb-id="n2" data-pb-box="24,24,1232,300">
      <input data-pb-id="n3" data-pb-box="24,134,185,21" data-pb-hit="5">
      <button data-pb-id="n4" data-pb-box="24,155,39,21" data-pb-hit="5" data-pb-focused="1">Pay</button>
      <p data-pb-id="n5" data-pb-box="24,192,1232,${outcome ? 18 : 0}"${outcome ? ' data-pb-hit="5"' : ''}>${outcome}</p>${more}
    </main></body></html>`,
  });

test('a line of text away from the middle of the changed box is what appeared', () => {
  const box = { x: 64, y: 192, width: 64, height: 64 };
  assert.deepEqual(appearedIn(frame('Card declined'), box, frame('')), {
    role: 'generic',
    name: '"Card declined"',
  });
  // It was there before: nothing newly shows.
  assert.equal(appearedIn(frame('Card declined'), box, frame('Card declined')), undefined);
});

test('a change where the keyboard has its focus is the step’s own input', () => {
  const box = { x: 0, y: 128, width: 192, height: 64 };
  assert.equal(appearedIn(frame(''), box, frame('')), undefined);
  // The text it brings up in the same box is not.
  const both = { x: 0, y: 128, width: 192, height: 128 };
  assert.equal(appearedIn(frame('Card declined'), both, frame(''))?.name, '"Card declined"');
});

test('of several new elements in the box the one that fills most of it is named', () => {
  const more =
    '<div data-pb-id="n6" role="status" data-pb-box="300,260,300,60" data-pb-hit="5">Try another card</div>';
  const box = { x: 0, y: 192, width: 448, height: 128 };
  assert.deepEqual(appearedIn(frame('Card declined', more), box, frame('')), {
    role: 'status',
    name: '"Try another card"',
  });
});

test('what a scroll brings into the window was there before', () => {
  const at = (top: number) =>
    new Snapshot({
      v: 1,
      kind: 'browser',
      viewport: { width: 1280, height: 720 },
      html: `<html data-pb-id="n0" data-pb-page-scroll="0,${900 - top},1280,3000,1280,720"><body data-pb-id="n1" data-pb-box="0,${top - 900},1280,3000">
        <p data-pb-id="n2" data-pb-box="0,${top},300,40"${top < 720 ? ' data-pb-hit="5"' : ''}>Row 40</p></body></html>`,
    });
  assert.equal(at(900).node('n2').level, 'reachable');
  assert.equal(at(300).node('n2').level, 'visible');
  assert.equal(appearedIn(at(300), { x: 0, y: 256, width: 320, height: 128 }, at(900)), undefined);
});
