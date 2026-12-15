import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Dan, voice, 2026-12-14 3:48 PM: parts inside a query are selected one at a time but cannot be
// dragged out of their parent query.
const site = (f: string) => readFileSync(join(import.meta.dirname, 'site', f), 'utf8');

test('a query part is movable only while it has no parent part', () => {
  const window: { pbQueryParts?: { keepInQuery(this: unknown): void } } = {};
  runInNewContext(site('queryparts.js'), { window });
  const keep = window.pbQueryParts!.keepInQuery;
  const part = (parent: unknown, flyout = false) => {
    let movable = true;
    return {
      workspace: {},
      isInFlyout: flyout,
      getParent: () => parent,
      isMovable: () => movable,
      setMovable(v: boolean) {
        movable = v;
      },
    };
  };
  const inside = part({});
  keep.call(inside);
  assert.equal(inside.isMovable(), false, 'inside a parent: not dragged out');
  const top = part(null);
  keep.call(top);
  assert.equal(top.isMovable(), true, 'the top of the query still moves');
  const inMenu = part({}, true);
  keep.call(inMenu);
  assert.equal(inMenu.isMovable(), true, 'the toolbox copy is left alone');
});

test('every query block uses it', () => {
  const js = site('blocks.js');
  for (const b of [
    'q_op = {\n    onchange: keepInQuery',
    'q_not = {\n    onchange: keepInQuery',
    'q_within = {\n    onchange: keepInQuery',
  ])
    assert.ok(js.includes(b), b);
  assert.match(js, /const group = \(word, colour\) => \(\{\n {4}onchange: keepInQuery/);
});
