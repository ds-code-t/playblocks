import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyOutline, diffOutlines } from './diff.ts';

const before = ['# Orders', 'n12 button "Save"', 'n14 textbox "Email" ="ava@x.test"', 'n20 link "Next"'].join(
  '\n',
);

test('an empty pair has no changes', () => {
  const d = diffOutlines('', '');
  assert.equal(d.lines.length, 0);
  assert.equal(d.truncated, 0);
  assert.deepEqual(d.added, []);
  assert.deepEqual(d.removed, []);
});

test('a line that appears is added, and one that vanishes is removed', () => {
  const after = [
    '# Orders',
    'n12 button "Save"',
    'n14 textbox "Email" ="ava@x.test"',
    'n30 button "Cancel"',
  ].join('\n');
  const d = diffOutlines(before, after);
  assert.deepEqual(
    d.added.map((c) => c.ref),
    ['n30'],
  );
  assert.deepEqual(
    d.removed.map((c) => c.ref),
    ['n20'],
  );
  assert.equal(d.changed.length, 0);
  assert.ok(d.lines.some((l) => l.startsWith('+ n30')));
  assert.ok(d.lines.some((l) => l.startsWith('- n20')));
});

test('the same ref with different text is a change', () => {
  const after = ['n12 button "Save" [disabled]', 'n14 textbox "Email" ="ava@x.test"', 'n20 link "Next"'].join(
    '\n',
  );
  const d = diffOutlines(before, after);
  assert.equal(d.changed.length, 1);
  assert.equal(d.changed[0]?.ref, 'n12');
  assert.match(d.lines[0] ?? '', /~ n12 button "Save" \[disabled\]/);
  assert.match(d.lines[0] ?? '', /was: n12 button "Save"/);
});

test('the same role and name under a new ref is a move', () => {
  const after = ['n12 button "Save"', 'n40 textbox "Email" ="ava@x.test"', 'n20 link "Next"'].join('\n');
  const d = diffOutlines(before, after);
  assert.equal(d.moved.length, 1);
  assert.equal(d.moved[0]?.fromRef, 'n14');
  assert.equal(d.moved[0]?.ref, 'n40');
  assert.equal(d.added.length, 0);
  assert.equal(d.removed.length, 0);
  assert.match(d.lines[0] ?? '', /> n14 -> n40 textbox "Email"/);
});

test('max caps the lines and counts the rest', () => {
  const from = 'n1 button "A"';
  const to = ['n2 button "B"', 'n3 button "C"', 'n4 button "D"'].join('\n');
  const d = diffOutlines(from, to, 2);
  assert.equal(d.lines.length, 2);
  assert.equal(d.truncated, 2);
});

test('applying an uncapped diff rebuilds the later outline', () => {
  const from = ['n1 button "Save"', 'n2 textbox "Name"', 'n3 link "Home"'].join('\n');
  const to = ['n1 button "Saved"', 'n4 link "Home"', 'n5 button "Cancel"'].join('\n');
  const diff = diffOutlines(from, to, -1);
  const back = applyOutline(from, diff).split('\n').sort();
  assert.deepEqual(back, to.split('\n').sort());
});
