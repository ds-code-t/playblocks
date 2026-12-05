import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import { hintKinds, hintsFor } from './hints.ts';

test('hints: a repeat with no count check before it (with its fix), a plain plural; kinds can be turned off', async () => {
  const h = hintsFor([
    'navigate to the "Kitchen" Page',
    'repeat for every Row in the "Orders" Table: ensure the "Paid" Text is visible',
    'click Buttons',
  ]);
  assert.deepEqual(
    h.map((x) => [x.id, x.step]),
    [
      ['repeat-without-count', 1],
      ['plural-means-two', 2],
    ],
  );
  assert.deepEqual(h[0]!.fix, {
    label: 'Add the count check before it',
    insert: 'before',
    sentence: 'ensure the number of Rows in the "Orders" Table is at least 1',
  });
  assert.match(h[1]!.message, /any Button/);
  // With the check before it, no hint.
  assert.equal(
    hintsFor([
      'ensure the number of Rows in the "Orders" Table is at least 1',
      'repeat for every Row in the "Orders" Table: ensure the "Paid" Text is visible',
    ]).length,
    0,
  );
  assert.equal(hintsFor(['click Buttons'], ['plural-means-two']).length, 0);
  assert.equal(hintsFor(['click any Button', 'click every Button', 'click the Button']).length, 0);
  assert.deepEqual(
    hintKinds().map((k) => k.id),
    ['does-not-read', 'repeat-without-count', 'plural-means-two'],
  );
  // A step that does not read says why (R12-8).
  const bad = hintsFor(['click the Button..']);
  assert.equal(bad[0]?.id, 'does-not-read');
  // The agents' tools return the same hints.
  const out: string[] = [];
  const e = await main(['parse', 'click Buttons'], { out: (s) => out.push(s), cwd: process.cwd(), env: {} });
  assert.match(JSON.stringify(e.items), /plural-means-two/);
  const e2 = await main(['hints', 'repeat for every Row: click the "x" Button'], {
    out: () => {},
    cwd: process.cwd(),
    env: {},
  });
  assert.match(JSON.stringify(e2.items), /repeat-without-count/);
});
