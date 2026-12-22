// The controls nothing names: which elements a click handler makes a control, and the name each is
// given, with what it is guessed from.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentFacts, outline, Snapshot } from './index.ts';

let ref = 0;
/** Markup as a capture writes it: `@x,y,w,h` is a box, `!` a click handler (Chrome's isClickable). */
const page = (body: string) => {
  ref = 0;
  const html = `<body @0,0,800,600>${body}</body>`
    .replace(/<([a-z][\w-]*)/g, (_m, tag: string) => `<${tag} data-pb-id="n${++ref}"`)
    .replace(/ @([\d.,]+)/g, ' data-pb-box="$1"')
    .replace(/ !(?=[ >/])/g, ' data-pb-click="1"');
  return new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<html data-pb-id="n0" data-pb-box="0,0,800,600">${html}</html>`,
  });
};
const controls = (body: string) =>
  outline(page(body), { fp: false })
    .split('\n')
    .filter((l) => /clickable|button/.test(l))
    .map((l) => l.replace(/^n\d+ /, ''));

test('a handler makes a control of a plain box, not of what holds controls, the page or a text field', () => {
  const lines = controls(`
    <div @0,0,800,600 !>
      <div @0,0,200,40 !>Use another card</div>
      <section @0,50,400,100 !><button @0,60,80,20>Save</button></section>
      <div @0,200,300,40 ! contenteditable="true">Notes <b @50,200,40,20 !>bold</b></div>
      <ul @0,300,200,60 !><li @0,300,200,20 !><span @0,300,40,20>Red</span></li></ul>
      <h3 @0,400,200,20 !>Details</h3>
    </div>`);
  assert.deepEqual(lines, [
    'clickable "Use another card" (guessed from its text)',
    'button "Save"',
    'clickable "Red"',
    'heading "Details" [clickable]',
  ]);
  // It counts among the controls to act on, and its words have no line of their own.
  const one = page('<div @0,0,200,40 !><span @0,0,80,20>Use another card</span></div>');
  assert.equal(agentFacts(one).targets, 1);
  assert.equal(outline(one, { fp: false }), 'n2 clickable "Use another card" (guessed from its text)');
});

test('a control with no words is named by the text beside it, then its icon, then where it is', () => {
  const bin = '<svg @410,85,20,20><use href="#icon-trash"/></svg>';
  assert.deepEqual(
    controls(
      `<div @16,80,420,40><span @27,90,100,20>Quarterly report</span><div @406,90,20,20 !>${bin}</div></div>`,
    ),
    ['clickable "Quarterly report" (no name; guessed from the text beside it)'],
  );
  assert.deepEqual(controls(`<div @406,90,20,20 !>${bin}</div>`), [
    'clickable "delete" (no name; guessed from its icon)',
  ]);
  assert.deepEqual(controls(`<button @406,90,20,20>${bin}</button>`), [
    'button "delete" (no name; guessed from its icon)',
  ]);
  assert.deepEqual(
    controls('<div role="region" aria-label="Orders" @0,0,800,300><div @780,5,20,20 !></div></div>'),
    ['clickable "top right of the Orders region" (no name; guessed from where it is)'],
  );
  // The words of another control name that one, not this.
  assert.deepEqual(controls('<div @0,0,300,20><button @0,0,80,20>Open</button><i @90,0,20,20 !></i></div>'), [
    'button "Open"',
    'clickable "top left of the page" (no name; guessed from where it is)',
  ]);
});

test('two that would read alike are told apart by the next clue; two that still do say so', () => {
  const row = (y: number, id: string) =>
    `<tr @0,${y},400,20 !><td @0,${y},80,20>${id}</td><td @80,${y},80,20>
      <i @80,${y},16,16 ! class="fa fa-pencil"></i><i @100,${y},16,16 ! class="fa fa-trash"></i></td></tr>`;
  assert.deepEqual(controls(`<table @0,0,400,40>${row(0, '1042')}${row(20, '1043')}</table>`), [
    'clickable "1042, edit" (no name; guessed from the text beside it and its icon)',
    'clickable "1042, delete" (no name; guessed from the text beside it and its icon)',
    'clickable "1043, edit" (no name; guessed from the text beside it and its icon)',
    'clickable "1043, delete" (no name; guessed from the text beside it and its icon)',
  ]);
  assert.deepEqual(controls('<i @780,580,16,16 !></i><i @760,580,16,16 !></i>'), [
    'clickable "bottom right of the page" (no name; guessed from where it is; 2 read alike)',
    'clickable "bottom right of the page" (no name; guessed from where it is; 2 read alike)',
  ]);
});
