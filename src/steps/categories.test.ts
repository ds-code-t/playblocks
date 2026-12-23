// Element types as definitions: a type built on another places the built-in reference, one over a type
// PlayBlocks ships stands in its place, and taken back it gives the built-in one again. (A type is
// switched off as any definition is.)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { getCategory } from '../element-types/index.ts';
import { categoriesShowOp } from './ops.ts';
import { ensureProfile, needDefinitions } from './profiles.ts';

test('a type is made, shown, given over a shipped one and taken back', async (t) => {
  assert.equal(categoriesShowOp.name, 'categories.show');
  const cwd = tempDir(t, 'pb-types-');
  t.after(() => ensureProfile('', tempDir(t, 'pb-none-')));
  const run = async (...a: string[]) => {
    const e = await main(a, { out: () => {}, cwd, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items![0] as Record<string, unknown>;
  };
  const add = (key: string, value: object) =>
    run('defs.add', 'project', '--kind', 'element type', '--key', key, '--value', JSON.stringify(value));
  // A type built on a built-in: the reference, stamped with this version, and a keep.
  const { file } = await add('Big button', { usual: 'Button', keep: 'css=.big' });
  const [first] = readDefinitionFile(join(cwd, String(file)))!.parts.variants as Record<string, string>[];
  assert.equal(first.usual, 'Button');
  assert.ok(first.version, 'the reference is stamped with a version');
  const shown = await run('categories.show', 'Big button');
  assert.equal(shown.source, 'project');
  assert.deepEqual(shown.routes, ['on it'], 'the routes come with the reference');
  // Over a type PlayBlocks ships: it stands in its place, and taken back the built-in one is there again.
  await add('Button', { query: 'role=button OR css=.btn' });
  assert.equal((await run('categories.show', 'Button')).source, 'project copy');
  await run('defs.change', 'project/type/Button', '--action', 'inherit');
  assert.equal((await run('categories.show', 'Button')).source, 'built-in');
  assert.ok(getCategory('Card'));
  // One with no way to find it is refused, and so is switching off one that is not there.
  defineIn(cwd, 'element type', 'Toggle2', { plural: 'Toggles' });
  await undefined;
  assert.throws(
    () => needDefinitions(cwd),
    /toggle2\.ts: it says nothing of how it is found: a query, roles/,
  );
  defineIn(cwd, 'element type', 'Toggle2', 'off');
  await undefined;
  assert.throws(() => needDefinitions(cwd), /there is no element type "Toggle2" above it to switch off/);
});
