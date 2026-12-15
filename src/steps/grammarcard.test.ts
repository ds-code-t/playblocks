import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';

const run = async (...a: string[]) => {
  const e = await main(a, { out: () => {}, cwd: process.cwd(), env: {} });
  assert.ok(e.ok, JSON.stringify(e));
  return (e.items as Record<string, unknown>[])[0] as Record<string, unknown>;
};

test('grammar.card is the language in a few KB with a version code; --since answers "same"', async () => {
  const card = await run('grammar.card');
  assert.match(String(card.version), /^[0-9a-f]{12}$/);
  assert.ok(JSON.stringify(card).length < 5000, 'a few KB');
  const words = card.words as Record<string, unknown>;
  assert.ok(Array.isArray(words.verb) && (words.verb as string[]).includes('click'));
  assert.match(String(words.type), /^\d+: /, 'element types are counted, not listed, by default');
  assert.deepEqual(await run('grammar.card', '--since', String(card.version)), {
    version: card.version,
    same: true,
  });
});

test('grammar.suggest turns rough words into the exact words', async () => {
  const dbl = (await run('grammar.suggest', 'double click')).words as { word: string }[];
  assert.equal(dbl[0].word, 'double-click');
  const wait = (await run('grammar.suggest', 'I need to wait')).words as { word: string }[];
  assert.ok(wait.some((w) => w.word === 'wait for'));
});

test('grammar.words lists every definition anywhere, with where it comes from and where it is removed', async (t) => {
  const { freshProject } = await import('../../scripts/testkit.ts');
  const dir = freshProject(t, { 'profiles/Shop/.keep': '' });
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
  await at('profile.grammar', 'Shop', '--action', 'word', '--key', 'nudge', '--kind', 'verb');
  await at('profile.grammar', 'Shop', '--action', 'remove', '--key', 'near');
  const all = (await at('grammar.words')).entries;
  const click = all.find((w) => w.key === 'click');
  assert.deepEqual(click?.where, [{ from: 'PlayBlocks', file: 'src/backbone/definitions.ts' }]);
  assert.deepEqual(all.find((w) => w.key === 'nudge')?.where, [
    { from: 'profile Shop', file: 'profiles/Shop/grammar.json' },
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
