import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { main } from '../cli/index.ts';

// Dan, 2026-12-14 2:16 PM: a type may use a variant's find rule (only the find rule, never the
// rest), and the whole set is checked like the grammar: no loop, nothing missing, or nothing is written.
const dir = mkdtempSync(join(tmpdir(), 'pb-typeref-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
const items = (e: Awaited<ReturnType<typeof run>>) => (e.items as Record<string, unknown>[])[0];

test("a type uses its own variant's find rule, and another type uses it by path", async () => {
  const set = await run(
    'categories.set',
    'Picker',
    '--variants',
    JSON.stringify([{ ref: 'picker/searchable' }, { name: 'searchable', find: 'css=.search-pick' }]),
  );
  assert.ok(set.ok, JSON.stringify(set));
  assert.match(String(items(await run('categories.show', 'picker')).query), /css=\.search-pick/);
  assert.ok(
    (
      await run(
        'categories.set',
        'Quick Picker',
        '--variants',
        JSON.stringify([{ ref: 'picker/searchable' }]),
      )
    ).ok,
  );
  assert.equal(items(await run('categories.show', 'quick picker')).query, 'css=.search-pick');
});

test('a reference that comes back to itself, or names nothing, is refused and the file is unchanged', async () => {
  const before = readFileSync(join(dir, 'categories.selectors.yaml'), 'utf8');
  const loop = await run(
    'categories.set',
    'Picker',
    '--variants',
    JSON.stringify([{ ref: 'picker/searchable' }, { name: 'searchable', ref: 'quick picker' }]),
  );
  assert.equal(loop.ok, false);
  assert.match(JSON.stringify(loop), /loop/);
  const missing = await run(
    'categories.set',
    'Other',
    '--variants',
    JSON.stringify([{ ref: 'picker/nothing' }]),
  );
  assert.equal(missing.ok, false);
  assert.match(JSON.stringify(missing), /names no variant \\"nothing\\"/);
  assert.equal(readFileSync(join(dir, 'categories.selectors.yaml'), 'utf8'), before);
  assert.equal(items(await run('categories.show', 'quick picker')).query, 'css=.search-pick');
});

test('an own find rule stays beside explicit variants, and the definition shows it (W7 editor)', async () => {
  assert.ok(
    (
      await run(
        'categories.set',
        'Card',
        'css=.card',
        '--variants',
        JSON.stringify([{ name: 'big', find: 'css=.big' }]),
      )
    ).ok,
  );
  const d = items(await run('categories.show', 'card'));
  assert.equal(d.own, 'css=.card');
  assert.deepEqual(d.variants, [{ name: 'big', find: 'css=.big' }]);
});
