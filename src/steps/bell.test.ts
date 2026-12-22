// What the bell says appeared in a changed box of the window, read from two frames of a page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Snapshot } from '../snapshot/index.ts';
import { appearedIn, named } from './bell.ts';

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
    words: 'Card declined',
  });
  // It was there before: nothing newly shows.
  assert.equal(appearedIn(frame('Card declined'), box, frame('Card declined')), undefined);
});

test('a change where the keyboard has its focus is the step’s own input', () => {
  const box = { x: 0, y: 128, width: 192, height: 64 };
  assert.equal(appearedIn(frame(''), box, frame('')), undefined);
  // The text it brings up in the same box is not.
  const both = { x: 0, y: 128, width: 192, height: 128 };
  assert.equal(appearedIn(frame('Card declined'), both, frame(''))?.words, 'Card declined');
});

test('of several new elements in the box the one that fills most of it is named', () => {
  const more =
    '<div data-pb-id="n6" role="status" data-pb-box="300,260,300,60" data-pb-hit="5">Try another card</div>';
  const box = { x: 0, y: 192, width: 448, height: 128 };
  assert.deepEqual(appearedIn(frame('Card declined', more), box, frame('')), {
    role: 'status',
    words: 'Try another card',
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

/** A form with a line for its message (`line`), and a paragraph under it that starts at `top`. */
const form = (line: string, top = 210) =>
  new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 1280, height: 720 },
    html: `<html><body data-pb-id="n1" data-pb-box="0,0,1280,720">
      <button data-pb-id="n4" data-pb-box="24,155,39,21" data-pb-hit="5" data-pb-focused="1">Pay</button>
      ${line}<p data-pb-id="n6" data-pb-box="24,${top},1232,18" data-pb-hit="5">We take every card.</p>
      <p data-pb-id="n7" data-pb-box="24,${top + 34},1232,18" data-pb-hit="5">Call us.</p></body></html>`,
  });
const says = (words: string, role = '') =>
  form(`<div data-pb-id="n5"${role} data-pb-box="24,186,1232,20" data-pb-hit="5">${words}</div>`);

test('new words in a line that was there are what appeared, and a number that goes on is not', () => {
  const box = { x: 0, y: 128, width: 192, height: 64 };
  const shown = (now: string, was: string, role = '') => appearedIn(says(now, role), box, says(was, role));
  // A line kept free, blank or with a space that holds it open; and one text in place of another.
  for (const was of ['', '&nbsp;', 'Checking your card'])
    assert.deepEqual(shown('Card declined', was), { role: 'generic', words: 'Card declined' }, was);
  assert.equal(shown('Card declined', 'Card declined'), undefined);
  assert.equal(shown('Checking, 11 s', 'Checking, 9 s'), undefined);
  // The message as a whole says it, whatever in it holds the words.
  const alert = ' role="alert"';
  const span = (words: string) =>
    `<span data-pb-id="n8" data-pb-box="24,186,90,18" data-pb-hit="5">${words}</span>`;
  assert.deepEqual(shown(span('Card declined'), span(''), alert), { role: 'alert', words: 'Card declined' });
  // Words that went away are nothing that appeared.
  assert.equal(shown('', 'Card declined'), undefined);
});

test('a text too small for the picture is found by what it pushed away', () => {
  const note = (words: string) =>
    `<div data-pb-id="n5" data-pb-box="24,176,1232,${words ? 14 : 0}"${words ? ' data-pb-hit="5"' : ''}>${words}</div>`;
  const box = { x: 0, y: 192, width: 192, height: 64 };
  assert.deepEqual(appearedIn(form(note('Card declined'), 210), box, form(note(''), 196)), {
    role: 'generic',
    words: 'Card declined',
    box: { x: 24, y: 176, width: 1232, height: 14 },
  });
  // Nothing moved there: what is new elsewhere is told by the box it changed.
  assert.equal(appearedIn(form(note('Card declined')), box, form(note(''))), undefined);
});

test('what appeared is called by whole words, and never by a part of a long one', () => {
  assert.equal(named(''), '');
  assert.equal(named('Card "Visa" declined'), JSON.stringify('Card "Visa" declined'));
  const long = `Your key is ${'k'.repeat(100)} and stays`;
  assert.equal(named(long), '"Your key is"');
  assert.equal(named('k'.repeat(61)), '"…"');
  assert.equal(named('k'.repeat(60)), JSON.stringify('k'.repeat(60)));
  assert.equal(named('カ'.repeat(80)), JSON.stringify('カ'.repeat(60)));
});
