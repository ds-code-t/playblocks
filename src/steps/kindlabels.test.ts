// Every kind has its name for people in the program (principle 25): the editor's headings, menus
// and Blocks tab groups read them, and keep no list of their own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KIND_LABELS, KINDS } from '../backbone/index.ts';
import { DEF_KINDS } from '../registry/index.ts';

test('every word kind outside the structure layer is named, by the grammar or by the registry', () => {
  const named = new Set([...Object.keys(KIND_LABELS), ...DEF_KINDS.map((k) => k.id)]);
  const missing = KINDS.filter((k) => k.layer !== 'structure' && !named.has(k.id)).map((k) => k.id);
  assert.deepEqual(missing, []);
  for (const k of DEF_KINDS) assert.ok(k.label, k.id);
});
