import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import { hintKinds, hintsFor } from './hints.ts';

test('hints: a repeat with no count check before it (with its fix), a plain plural; kinds can be turned off', async () => {
  const h = hintsFor([
    'navigate to the "Kitchen" Page',
    'for every Row in the "Orders" Table: ensure the "Paid" Text is visible',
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
    sentence: 'ensure the Rows count in the "Orders" Table is at least 1',
  });
  assert.match(h[1]!.message, /any Button/);
  // With the check before it, no hint.
  assert.equal(
    hintsFor([
      'ensure the Rows count in the "Orders" Table is at least 1',
      'for every Row in the "Orders" Table: ensure the "Paid" Text is visible',
    ]).length,
    0,
  );
  assert.equal(hintsFor(['click Buttons'], ['plural-means-two']).length, 0);
  assert.equal(hintsFor(['click any Button', 'click every Button', 'click the Button']).length, 0);
  assert.deepEqual(
    hintKinds().map((k) => k.id),
    [
      'does-not-read',
      'repeat-without-count',
      'unused-name',
      'dead-code',
      'plural-means-two',
      'unknown-key',
      'spelling',
      'it-reach',
    ],
  );
  // A step that does not read says why.
  const bad = hintsFor(['click the Button..']);
  assert.equal(bad[0]?.id, 'does-not-read');
  // The agents' tools return the same hints.
  const out: string[] = [];
  const e = await main(['parse', 'click Buttons'], { out: (s) => out.push(s), cwd: process.cwd(), env: {} });
  assert.match(JSON.stringify(e.items), /plural-means-two/);
  const e2 = await main(['hints', 'for every Row: click the "x" Button'], {
    out: () => {},
    cwd: process.cwd(),
    env: {},
  });
  assert.match(JSON.stringify(e2.items), /repeat-without-count/);
});

test('unknown-key: a key nothing saves or checks gets a hint; saved, checked or data keys do not', () => {
  const ids = (list: string[]) => hintsFor(list).filter((h) => h.id === 'unknown-key');
  const h = ids(['save "Ada" as "name"', 'enter "{{nmae}}" into the "Name" Textbox']);
  assert.equal(h.length, 1);
  assert.match(h[0]!.message, /\{\{nmae\}\} is not saved before this step/);
  assert.deepEqual(ids(['save "Ada" as "name"', 'enter "{{name}}" into the "Name" Textbox']), []);
  assert.deepEqual(
    ids(['save "x" as "y"', 'if {{nick}} has a value, enter "{{nick}}" into the "Name" Textbox']),
    [],
    'checked',
  );
  assert.deepEqual(
    ids(['save "x" as "y"', 'enter "{{$default(nick, \\"Guest\\")}}" into the "Name" Textbox']),
    [],
  );
  // A list that saves nothing may read what its caller saved: no hint.
  assert.deepEqual(ids(['enter "{{name}}" into the "Name" Textbox']), []);
});

test('hints: a name saved with "as" that nothing after it uses', () => {
  const ids = (s: string[]) => hintsFor(s).filter((h) => h.id === 'unused-name');
  assert.match(
    ids(['save "12" as "total"', 'log "done"'])[0]?.message ?? '',
    /"total" is saved here, but nothing/,
  );
  assert.equal(ids(['save "12" as "total"', 'log "{{total}}"']).length, 0);
  // A space just inside the braces is plain text, so it uses nothing.
  assert.equal(ids(['save "12" as "total", then log "{{ total }}"']).length, 1);
});

test('hints: steps that can never run are shaded', () => {
  const dead = (s: string[]) => hintsFor(s).filter((h) => h.id === 'dead-code');
  const one = dead(['for no Row, log "x"'])[0];
  assert.equal(one?.shade, 'this');
  assert.match(one?.message ?? '', /never runs; to check there are none, write "ensure no Row exists"/);
  assert.equal(dead(['for no Rows:'])[0]?.shade, 'nested');
  assert.match(dead(['if "1" is "1" then log "a", else log "b"'])[0]?.message ?? '', /its else never runs/);
  assert.match(dead(['if "1" is "2" then log "a"'])[0]?.message ?? '', /never holds/);
  assert.equal(dead(['if "{{x}}" is "1" then log "a"']).length, 0);
});
