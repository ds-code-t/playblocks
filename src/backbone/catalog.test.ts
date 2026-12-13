// The backbone's list of element types is a copy of the catalog's names (src/describe/catalog.ts),
// so that the backbone reads nothing of the running project. This test keeps the copy in step.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG } from '../describe/index.ts';
import { DEFINITIONS, engineFor, read } from './index.ts';
import { CATALOG_TYPES, type TypeName } from './types.ts';

const cap = (s: string): string =>
  s
    .split(' ')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

/**
 * The one name the copy leaves out, and why: the catalog lists `sort button` as a type of its own
 * and also as another name of `sort control`. One spelling is one word, so the backbone keeps the
 * type and drops the other name (call B51 of the report). The catalog itself is not changed.
 */
const LEFT_OUT: Record<string, string[]> = { 'Sort Control': ['Sort Button'] };

test("the copy of the catalog's type names is current: every type, its plural and its other names", () => {
  const expected: TypeName[] = [];
  for (const [key, entry] of Object.entries(CATALOG) as [string, { plural?: string; aliases?: string[] }][]) {
    if (key.includes('*')) continue;
    const name = cap(key);
    const also = (entry.aliases ?? []).map(cap).filter((a) => !LEFT_OUT[name]?.includes(a));
    expected.push({
      name,
      ...(entry.plural ? { plural: cap(entry.plural) } : {}),
      ...(also.length ? { also } : {}),
    });
  }
  assert.deepEqual(CATALOG_TYPES, expected);
});

test('what the copy leaves out is still a clash in the catalog; when the catalog is fixed, the note goes', () => {
  for (const [name, others] of Object.entries(LEFT_OUT))
    for (const other of others) {
      const key = other.toLowerCase();
      assert.ok(key in CATALOG, `${other} is a type of its own in the catalog`);
      const entry = (CATALOG as Record<string, { aliases?: string[] }>)[name.toLowerCase()];
      assert.ok(entry.aliases?.includes(key), `${other} is also another name of ${name} in the catalog`);
    }
});

test('every catalog type is a word of the backbone, under each of its names, one and many', () => {
  const engine = engineFor();
  const types = new Map(DEFINITIONS.words.filter((w) => w.kind === 'type').map((w) => [w.key, w]));
  for (const t of CATALOG_TYPES) {
    assert.ok(types.has(t.name), t.name);
    for (const name of [t.name, ...(t.also ?? [])]) {
      const r = read(engine, `click the ${name}`);
      assert.ok(r.ok, `click the ${name}: ${r.ok ? '' : r.message}`);
    }
    const many = engine.compiled.forms.find((f) => f.key === t.name && f.role === 'many' && !f.alias);
    assert.ok(many, `${t.name} has a plural`);
    const all = read(engine, `ensure the ${many.text} are visible`);
    assert.ok(all.ok, `ensure the ${many.text} are visible: ${all.ok ? '' : all.message}`);
  }
});
