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
