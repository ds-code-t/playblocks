// What the backbone takes from the catalog and the value types (src/backbone/types.ts) is written
// by `npm run backbone` from them, so that the backbone reads nothing of the running project. This
// test fails when that file is not what the catalog and the value types give now.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogTypes, valueTypeTagsShipped } from '../../scripts/backbone-types.ts';
import { DEFINITIONS, engineFor, read } from './index.ts';
import { CATALOG_TYPES, VALUE_TYPE_TAGS } from './types.ts';

test('the file is current: every catalog type with its plural, other names and tags, every value type with its tags', () => {
  assert.deepEqual(CATALOG_TYPES, catalogTypes(), 'run `npm run backbone`');
  assert.deepEqual(VALUE_TYPE_TAGS, valueTypeTagsShipped(), 'run `npm run backbone`');
});

test('another name that is a type of its own stays that type: one spelling is one word', () => {
  const names = new Set(CATALOG_TYPES.map((t) => t.name));
  for (const t of CATALOG_TYPES) for (const a of t.also ?? []) assert.ok(!names.has(a), `${a} of ${t.name}`);
});

test('every catalog type is a word of the backbone, under each of its names, one and many, with its tags', () => {
  const engine = engineFor();
  const types = new Map(DEFINITIONS.words.filter((w) => w.kind === 'type').map((w) => [w.key, w]));
  for (const t of CATALOG_TYPES) {
    const word = types.get(t.name);
    assert.ok(word, t.name);
    // Its group first, then what its definition carries.
    assert.deepEqual(word.tags, ['catalog', ...(t.tags ?? [])], t.name);
    for (const name of [t.name, ...(t.also ?? [])]) {
      const r = read(engine, `click the ${name}`);
      assert.ok(r.ok, `click the ${name}: ${r.ok ? '' : r.message}`);
    }
    const many = engine.compiled.forms.find((f) => f.key === t.name && f.role === 'many' && !f.alias);
    assert.ok(many, `${t.name} has a plural`);
    const all = read(engine, `ensure the ${many.text} are enabled`);
    assert.ok(all.ok, `ensure the ${many.text} are enabled: ${all.ok ? '' : all.message}`);
  }
});

test('every value type of the lexicon that carries tags is a word of the backbone carrying them', () => {
  const words = new Map(DEFINITIONS.words.filter((w) => w.kind === 'valuetype').map((w) => [w.key, w]));
  for (const [name, tags] of Object.entries(VALUE_TYPE_TAGS)) {
    const chain: string[] = [];
    for (let w = words.get(name); w; w = w.variantOf ? words.get(w.variantOf) : undefined)
      chain.push(...(w.tags ?? []));
    for (const t of tags) assert.ok(chain.includes(t), `${name} carries ${t}`);
  }
});
