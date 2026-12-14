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
