import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseAgain, type Signature } from './refind.ts';

const sig = (o: Partial<Signature>): Signature => ({
  id: '',
  text: '',
  tag: 'BUTTON',
  name: '',
  label: '',
  href: '',
  ...o,
});

test('a single exact match wins outright', () => {
  const want = sig({ text: 'Save', context: 'Footer' });
  const c = chooseAgain(want, [
    sig({ text: 'Save', context: 'Header' }),
    sig({ text: 'Save', context: 'Footer' }),
  ]);
  assert.equal(c.how, 'exact');
  assert.equal(c.pick, 1);
});

test('duplicate ids say nothing; the row decides', () => {
  const want = sig({ id: 'submit', text: 'Submit', context: 'Spouse John' });
  const now = [
    sig({ id: 'submit', text: 'Submit', context: 'Applicant Jane' }),
    sig({ id: 'submit', text: 'Submit', context: 'Spouse John Roe' }),
  ];
  const c = chooseAgain(want, now);
  assert.equal(c.pick, 1);
  assert.equal(c.how, 'scored');
});

test('generated ids that all changed are no clue; a near tie stops', () => {
  const want = sig({ id: 'row_1001', text: 'Edit', index: 0 });
  const c = chooseAgain(want, [
    sig({ id: 'row_2001', text: 'Edit', index: 0 }),
    sig({ id: 'row_2002', text: 'Edit', index: 1 }),
  ]);
  assert.equal(c.how, 'ambiguous');
  assert.equal(c.pick, undefined);
});

test('identical lookalikes: only the count settles it', () => {
  const want = sig({ text: 'Retry' });
  assert.equal(chooseAgain(want, [sig({ text: 'Retry' }), sig({ text: 'Retry' })], { todo: 2 }).how, 'count');
  assert.equal(
    chooseAgain(want, [sig({ text: 'Retry' }), sig({ text: 'Retry' })], { todo: 1 }).how,
    'ambiguous',
  );
  assert.equal(chooseAgain(want, []).how, 'gone');
  assert.equal(chooseAgain(want, [sig({ tag: 'A', text: 'Other' })]).how, 'gone');
});

test('rows: a stable key and the neighbour line-up keep a renamed row (item 13, batch 5)', async () => {
  const { chooseAgain, lineUp } = await import('./refind.ts');
  // Anchors in place, only this row changed: the same row, renamed.
  assert.equal(lineUp(['Ann', 'Bob', 'Cy', 'Di'], 1, ['Ann', 'Robert', 'Cy', 'Di']), 1);
  // Anchors all moved by one: a row was inserted before it.
  assert.equal(lineUp(['Ann', 'Bob', 'Cy', 'Di'], 2, ['New', 'Ann', 'Bob', 'Zed', 'Di']), 3);
  // A re-sort breaks the anchors' order: no clear answer.
  assert.equal(lineUp(['Ann', 'Bob', 'Cy', 'Di'], 1, ['Di', 'Cy', 'Bob2', 'Ann']), undefined);
  // Repeated values leave nothing to anchor on.
  assert.equal(lineUp(['x', 'x', 'x'], 1, ['x', 'y', 'x']), undefined);
  // Never on one neighbour alone (a row edited to equal the next would fool it).
  assert.equal(lineUp(['Ann', 'Bob'], 1, ['Ann', 'Ann']), undefined);
  const sig = (text: string, extra: object = {}) => ({
    id: '',
    text,
    tag: 'TR',
    name: '',
    label: '',
    href: '',
    ...extra,
  });
  // A key keeps the row whatever its text says.
  const want = sig('Bob 7.50', { key: 'data-key=b' });
  const c = chooseAgain(want, [
    sig('Ann 1.00', { key: 'data-key=a' }),
    sig('Robert 9.99', { key: 'data-key=b' }),
  ]);
  assert.equal(c.pick, 1);
  // Without keys, the line-up names the renamed row.
  const rows = ['Ann 1', 'Bob 2', 'Cy 3', 'Di 4'];
  const now = ['Ann 1', 'Robert 2', 'Cy 3', 'Di 4'];
  const lined = chooseAgain(
    sig('Bob 2', { siblings: rows, itemPos: 1, context: '' }),
    now.map((t, k) => sig(t, { siblings: now, itemPos: k })),
  );
  assert.equal(lined.pick, 1, lined.why);
});
