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

test('grammar.words lists every word defined anywhere, with where it comes from and where it is removed', async (t) => {
  const { freshProject } = await import('../../scripts/testkit.ts');
  const dir = freshProject(t, { 'profiles/Shop/.keep': '' });
  const at = async (...a: string[]) => {
    const e = await main(a, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e));
    return (e.items as Record<string, unknown>[])[0] as {
      count: number;
      words: { word: string; kind: string; from: string[]; removedIn?: string[] }[] | string[];
    };
  };
  await at('profile.grammar', 'Shop', '--action', 'word', '--key', 'nudge', '--kind', 'verb');
  await at('profile.grammar', 'Shop', '--action', 'remove', '--key', 'near');
  const all = (await at('grammar.words')).words as {
    word: string;
    kind: string;
    from: string[];
    removedIn?: string[];
  }[];
  assert.deepEqual(all.find((w) => w.word === 'click')?.from, ['PlayBlocks']);
  assert.deepEqual(all.find((w) => w.word === 'nudge')?.from, ['profile Shop']);
  assert.deepEqual(all.find((w) => w.word === 'near')?.removedIn, ['profile Shop']);
  const mine = await at('grammar.words', '--from', 'Shop', '--plain');
  assert.deepEqual(mine.words, ['nudge']);
  assert.equal((await at('grammar.words', '--kind', 'verb', '--find', 'nudg')).count, 1);
});
