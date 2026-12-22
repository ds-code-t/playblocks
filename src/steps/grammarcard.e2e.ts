// `grammar.words` over a project with a profile of its own (the built package stands in the project).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import { freshProject } from '../../scripts/testkit.ts';

test('grammar.words lists every definition anywhere, with where it comes from and where it is removed', async (t) => {
  const dir = freshProject(t, {});
  type Entry = {
    key: string;
    kind: string;
    about: string;
    example: string;
    where: { from: string; file?: string }[];
    removedIn?: string[];
  };
  const at = async (...a: string[]) => {
    const e = await main(a, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e));
    return (e.items as Record<string, unknown>[])[0] as { count: number; entries: Entry[]; keys: string[] };
  };
  await at('profile.new', 'Shop');
  await at('defs.add', 'project/Shop', '--kind', 'verb', '--key', 'nudge', '--value', '{"way":"click it"}');
  await at('defs.change', 'project/Shop/relation/near', '--action', 'off');
  const all = (await at('grammar.words')).entries;
  const click = all.find((w) => w.key === 'click');
  assert.deepEqual(click?.where, [{ from: 'PlayBlocks', file: 'src/backbone/definitions.ts' }]);
  assert.deepEqual(all.find((w) => w.key === 'nudge')?.where, [
    { from: 'profile Shop', file: 'profiles/Shop/verbs/nudge.ts' },
  ]);
  assert.deepEqual(all.find((w) => w.key === 'near')?.removedIn, ['profile Shop']);
  assert.deepEqual((await at('grammar.words', '--from', 'Shop', '--plain')).keys, ['nudge']);
  assert.equal((await at('grammar.words', '--kind', 'verb', '--find', 'nudg')).count, 1);
  // Every kind of definition is in the one registry.
  for (const kind of [
    'template',
    'word kind',
    'setting',
    'signal',
    'trigger',
    'secret field',
    'service',
    'operation',
  ])
    assert.ok(
      all.some((e) => e.kind === kind),
      kind,
    );
  assert.equal(
    (await at('grammar.words', '--kind', 'element type', '--find', 'checkbox')).entries[0].kind,
    'type',
  );
  // In force: a profile's own word is there for the profile and not for the project.
  assert.equal((await at('grammar.words', '--here', '--find', 'nudge')).count, 0);
  const shop = await at('grammar.words', '--profile', 'Shop', '--find', 'nudge');
  assert.deepEqual(
    shop.entries.map((e) => e.where[0].from),
    ['profile Shop'],
  );
  assert.equal(
    (await at('grammar.words', '--profile', 'Shop', '--kind', 'relation', '--find', 'near')).count,
    0,
  );
});
