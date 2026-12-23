import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';

// A type may use a variant's find rule (only the find rule, never the rest), and the whole set is
// checked like the grammar: no loop, nothing missing, or nothing is written.
const dir = tempDir({ after: (fn: () => void) => after(fn) }, 'pb-typeref-');
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
const add = (key: string, value: object) =>
  run('defs.add', 'project', '--kind', 'element type', '--key', key, '--value', JSON.stringify(value));
const fileOf = (key: string) => join(dir, 'profiles/default/element-types', `${key}.ts`);
const items = (e: Awaited<ReturnType<typeof run>>) => (e.items as Record<string, unknown>[])[0];

test("a type uses its own variant's find rule, and another type uses it by path", async () => {
  const set = await add('Picker', {
    variants: [{ ref: 'picker/searchable' }, { name: 'searchable', query: 'css=.search-pick' }],
  });
  assert.ok(set.ok, JSON.stringify(set));
  assert.match(String(items(await run('categories.show', 'picker')).query), /css=\.search-pick/);
  assert.ok((await add('Quick Picker', { variants: [{ ref: 'picker/searchable' }] })).ok);
  assert.equal(items(await run('categories.show', 'quick picker')).query, 'css=.search-pick');
});

test('a reference that comes back to itself, or names nothing, is refused and the file is unchanged', async () => {
  const before = readFileSync(fileOf('picker'), 'utf8');
  const loop = await add('Picker', {
    variants: [{ ref: 'picker/searchable' }, { name: 'searchable', ref: 'quick picker' }],
  });
  assert.equal(loop.ok, false);
  assert.match(JSON.stringify(loop), /loop/);
  const missing = await add('Other', { variants: [{ ref: 'picker/nothing' }] });
  assert.equal(missing.ok, false);
  assert.match(JSON.stringify(missing), /names no variant \\"nothing\\"/);
  assert.equal(readFileSync(fileOf('picker'), 'utf8'), before);
  assert.ok(!existsSync(fileOf('other')));
  assert.equal(items(await run('categories.show', 'quick picker')).query, 'css=.search-pick');
});

test('an own find rule stays beside explicit variants, and the definition shows it', async () => {
  assert.ok((await add('Card', { query: 'css=.card', variants: [{ name: 'big', query: 'css=.big' }] })).ok);
  const d = items(await run('categories.show', 'card'));
  assert.equal(d.own, 'css=.card');
  assert.deepEqual(d.variants, [{ name: 'big', query: 'css=.big' }]);
});
