import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// One test per work area (Dan, 2026-12-14 8:18 PM). The canvas holds one test; saving puts it back.
const ctx: { window: { pbTestView?: any } } = { window: {} };
runInNewContext(readFileSync(join(import.meta.dirname, 'site', 'testview.js'), 'utf8'), ctx);
const tv = ctx.window.pbTestView;
const step = (s: string) => ({ kind: 'step', sentence: s });
const model = () => ({
  trailer: '',
  blocks: [
    { kind: 'code', code: "import { pb, test } from 'playblocks';" },
    { kind: 'code', code: 'test.beforeEach(...)' },
    { kind: 'test', title: 'one', body: [step('a')] },
    {
      kind: 'describe',
      title: 'group',
      body: [
        { kind: 'test', title: 'two', body: [step('b')] },
        { kind: 'test', title: 'three', body: [step('c')] },
      ],
    },
    { kind: 'code', code: 'const x = 1;' },
  ],
});
const plain = (x: unknown) => JSON.parse(JSON.stringify(x));

test('the tests of a file, in order, with their groups; a name picks one', () => {
  const m = model();
  assert.deepEqual(plain(tv.tests(m)), [
    { path: [2], title: 'one', label: 'one' },
    { path: [3, 0], title: 'two', label: 'group › two' },
    { path: [3, 1], title: 'three', label: 'group › three' },
  ]);
  assert.equal(tv.pick(m).title, 'one', 'the first test by default');
  assert.equal(tv.pick(m, 'three').label, 'group › three', 'by its own title');
  assert.equal(tv.pick(m, 'group › two').title, 'two', 'by its label');
  assert.equal(tv.pick(m, '#3').title, 'three', 'by its place');
  assert.equal(tv.pick(m, 'setup'), 'setup');
  assert.equal(tv.pick(m, 'nope'), null);
  assert.equal(tv.pick({ blocks: [{ kind: 'code' }] }), 'setup', 'a file with no test opens its setup');
});

test('the canvas loads only the test, inside the groups on its path', () => {
  const v = tv.view(model(), [3, 1]);
  assert.deepEqual(plain(v.blocks), [
    { kind: 'describe', title: 'group', body: [{ kind: 'test', title: 'three', body: [step('c')] }] },
  ]);
  assert.deepEqual(plain(tv.view(model(), [2]).blocks), [{ kind: 'test', title: 'one', body: [step('a')] }]);
});

test('saving puts the test back in its place and leaves the rest of the file as it was', () => {
  const m = model();
  const edited = [
    {
      kind: 'describe',
      title: 'group',
      body: [{ kind: 'test', title: 'three', body: [step('c'), step('d')] }],
    },
  ];
  const out = plain(tv.merge(m, [3, 1], edited));
  assert.deepEqual(
    out.blocks[3].body[0],
    (m.blocks[3] as { body: unknown[] }).body[0],
    'the other test in the group is untouched',
  );
  assert.deepEqual(out.blocks[3].body[1].body, [step('c'), step('d')]);
  assert.deepEqual(out.blocks.slice(0, 3), plain(m.blocks.slice(0, 3)));
  assert.deepEqual(out.blocks[4], m.blocks[4]);
  // A group renamed on the canvas is renamed in the file; its other tests stay in it.
  const renamed = plain(
    tv.merge(
      m,
      [3, 0],
      [{ kind: 'describe', title: 'renamed', body: [{ kind: 'test', title: 'two', body: [] }] }],
    ),
  );
  assert.equal(renamed.blocks[3].title, 'renamed');
  assert.equal(renamed.blocks[3].body.length, 2);
});

test('a test added beside the current one goes in at its place; a removed test is gone', () => {
  const m = model();
  const added = plain(
    tv.merge(
      m,
      [2],
      [
        { kind: 'test', title: 'one', body: [] },
        { kind: 'test', title: 'new', body: [] },
      ],
    ),
  );
  assert.deepEqual(
    added.blocks.map((b: { title?: string; kind: string }) => b.title ?? b.kind),
    ['code', 'code', 'one', 'new', 'group', 'code'],
  );
  const removed = plain(tv.merge(m, [3, 0], [{ kind: 'describe', title: 'group', body: [] }]));
  assert.deepEqual(
    removed.blocks[3].body.map((b: { title: string }) => b.title),
    ['three'],
  );
  assert.deepEqual(plain(tv.merge(m, [2], [])).blocks.length, 4, 'the whole test removed');
});
