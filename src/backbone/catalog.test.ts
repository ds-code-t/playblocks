// The grammar reads the element types and the value types from their definitions: every catalog
// type is a word under each of its names, with its tags, and one name is one definition, refused as
// the set of types that brings a second meaning loads.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerCategory, typeNames, unregisterCategory } from '../element-types/index.ts';
import { shippedValueTypes } from '../lexicon/index.ts';
import { DEFINITIONS, engineFor, read } from './index.ts';

test('every catalog type is a word of the backbone, under each of its names, one and many, with its tags', () => {
  const engine = engineFor();
  const types = new Map(DEFINITIONS.words.filter((w) => w.kind === 'type').map((w) => [w.key, w]));
  for (const t of typeNames('shipped')) {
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

test('every value type of the lexicon is a word of the backbone, of the same type and with its tags', () => {
  const words = new Map(DEFINITIONS.words.filter((w) => w.kind === 'valuetype').map((w) => [w.key, w]));
  for (const { name, of, tags } of shippedValueTypes()) {
    const w = words.get(name);
    assert.ok(w, `${name} is a word`);
    assert.equal(w.variantOf, of, name);
    assert.deepEqual(w.tags ?? [], tags, name);
  }
});

test('one name is one definition: an alias that is another type name is refused as it loads', () => {
  // Card is also called Tile; Dropdown is also called Select.
  assert.throws(
    () => registerCategory('Panel', { roles: [], aliases: ['button'] }),
    /"Button" names two element types, Button and Panel/,
  );
  assert.throws(() => registerCategory('Select', { roles: [] }), /"Select" names two element types/);
  // Refused, so nothing of it is in force.
  assert.ok(!typeNames('in force').some((t) => t.name === 'Panel' || t.name === 'Select'));
  // A project's own definition of a type keeps its names, and adds names of its own.
  registerCategory('Button', { roles: ['button'], aliases: ['knob'] });
  try {
    assert.deepEqual(typeNames('in force').find((t) => t.name === 'Button')?.also, ['Knob']);
  } finally {
    unregisterCategory('Button');
  }
});
