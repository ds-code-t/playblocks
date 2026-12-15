import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Grok r3 (items 1 and 2): a selection plays its own steps and what is nested in them, never the
// steps that only follow; one step shows Play from here alone.
type B = { id: string; s: string; inputList: unknown[]; getNextBlock(): B | undefined };
function load() {
  const ctx = { window: {} as { pbPlaySel?: any } };
  runInNewContext(readFileSync(join(import.meta.dirname, 'site', 'playsel.js'), 'utf8'), ctx);
  return ctx.window.pbPlaySel;
}
// a, b, c, d, e in a row; b also holds n1, n2 in a statement input (a loop's body).
function blocks() {
  const mk = (id: string, next?: B, body?: B): B => ({
    id,
    s: id,
    inputList: body ? [{ connection: { type: 3, targetBlock: () => body } }] : [{ connection: { type: 1 } }],
    getNextBlock: () => next,
  });
  const n2 = mk('n2');
  const n1 = mk('n1', n2);
  const e = mk('e');
  const d = mk('d', e);
  const c = mk('c', d);
  const b = mk('b', c, n1);
  const a = mk('a', b);
  const all: Record<string, B> = { a, b, c, d, e, n1, n2 };
  return (id: string) => all[id];
}

test('the selected steps play, with what is nested in them, never the steps after them', () => {
  const ps = load();
  const get = blocks();
  const sentence = (x: B) => x.s;
  assert.deepEqual(
    [...ps.stepsOf(get, ['c', 'd'], sentence)],
    ['c', 'd'],
    'two of five selected: only those two',
  );
  assert.deepEqual([...ps.stepsOf(get, ['c'], sentence)], ['c'], 'one step is not a parent of the next');
  assert.deepEqual([...ps.stepsOf(get, ['b'], sentence)], ['b', 'n1', 'n2'], 'a parent counts its children');
  assert.deepEqual([...ps.stepsOf(get, ['b', 'n1'], sentence)], ['b', 'n1', 'n2'], 'each once');
});

test('the play bar: one step shows Play from here alone; two steps, or a parent, add Play selection', () => {
  const ps = load();
  const get = blocks();
  const btn = (ids: string[]) => ({ ...ps.buttons(ps.stepsOf(get, ids, (x: B) => x.s)) });
  assert.deepEqual(btn(['c']), { from: true, selection: false });
  assert.deepEqual(btn(['c', 'd']), { from: true, selection: true });
  assert.deepEqual(btn(['b']), { from: true, selection: true });
});
