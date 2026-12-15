import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { invoke, Registry, SURFACES } from '../registry/index.ts';
import { checkInventory } from './check.ts';
import { codeWords } from './code.ts';
import { ops } from './ops.ts';
import { inventoryReport } from './report.ts';
import { CATEGORIES, DROPPED, ENTRIES } from './words.ts';

test('the inventory is well formed: known categories, one key per word, every category with a reason', () => {
  const broken = checkInventory(CATEGORIES, ENTRIES, DROPPED).filter((f) => f.kind === 'broken');
  assert.deepEqual(broken, []);
});

test('the check flags a category of one word, one spelling for two words, and a dropped word still live', () => {
  const flags = checkInventory(
    [
      { key: 'a', layer: 'grammar', job: 'j', reason: 'r', position: 'p' },
      { key: 'b', layer: 'grammar', job: 'j', reason: 'r', position: 'p' },
    ],
    [
      { key: 'x', category: 'a', forms: [{ text: 'go', where: 'w' }], status: 'locked', source: 's' },
      { key: 'y', category: 'b', forms: [{ text: 'go', where: 'w' }], status: 'locked', source: 's' },
      { key: 'z', category: 'b', forms: [{ text: 'stop', where: 'w' }], status: 'locked', source: 's' },
    ],
    [{ text: 'stop', instead: 'halt', source: 's' }],
  );
  const kinds = flags.map((f) => `${f.kind}:${f.subject}`);
  assert.ok(kinds.includes('single:a'));
  assert.ok(kinds.includes('one-spelling-two-words:go'));
  assert.ok(kinds.includes('dropped-but-live:stop'));
});

test('similar words share one group and do not count as one spelling for two words', () => {
  const flags = checkInventory(
    [{ key: 'a', layer: 'grammar', job: 'j', reason: 'r', position: 'p' }],
    [
      {
        key: 'x',
        category: 'a',
        forms: [{ text: 'go', where: 'w' }],
        similar: 'x',
        status: 'locked',
        source: 's',
      },
      {
        key: 'y',
        category: 'a',
        forms: [{ text: 'go', where: 'v' }],
        similar: 'x',
        status: 'locked',
        source: 's',
      },
    ],
    [],
  );
  assert.ok(!flags.some((f) => f.kind === 'one-spelling-two-words'));
});

test('the case rule: a capitalised type and a lowercase word are two spellings', () => {
  const flags = checkInventory(
    [
      { key: 't', layer: 'vocabulary', job: 'j', reason: 'r', position: 'p' },
      { key: 'v', layer: 'vocabulary', job: 'j', reason: 'r', position: 'p' },
    ],
    [
      { key: 'Data', category: 't', forms: [{ text: 'Data', where: 'w' }], status: 'locked', source: 's' },
      {
        key: 'Match',
        category: 't',
        forms: [{ text: 'Matches', where: 'w' }],
        status: 'locked',
        source: 's',
      },
      { key: 'data', category: 'v', forms: [{ text: 'data', where: 'w' }], status: 'locked', source: 's' },
      { key: 'x', category: 'v', forms: [{ text: 'x', where: 'w' }], status: 'locked', source: 's' },
    ],
    [{ text: 'matches', instead: 'equals', source: 's' }],
  );
  assert.ok(!flags.some((f) => f.kind === 'one-spelling-two-words'));
  assert.ok(!flags.some((f) => f.kind === 'dropped-but-live'));
});

test('a review call, a fixed word and an older form the code reads are each flagged', () => {
  const flags = checkInventory(
    [{ key: 'a', layer: 'vocabulary', job: 'j', reason: 'r', position: 'p' }],
    [
      {
        key: 'x',
        category: 'a',
        forms: [{ text: 'x', where: 'w' }],
        status: 'locked',
        source: 's',
        review: 'J1',
      },
      {
        key: 'y',
        category: 'a',
        forms: [{ text: 'y', where: 'w' }],
        status: 'locked',
        source: 's',
        fixed: 'ends the flow',
      },
    ],
    [],
    [{ source: 'code', words: ['x', 'old form', 'unknown'] }],
    [{ text: 'old form', what: 'an older step', fits: 'a verb' }],
  );
  const kinds = flags.map((f) => `${f.kind}:${f.subject}`);
  assert.ok(kinds.includes('review-call:x'));
  assert.ok(kinds.includes('fixed:y'));
  assert.ok(kinds.includes('code-uncovered:old form'));
  assert.ok(kinds.includes('code-extra:unknown'));
});

test('the operations: grammar.inventory looks a word or a layer up, grammar.check counts the flags', async () => {
  const reg = new Registry().add(...ops);
  const word = await invoke(reg, 'grammar.inventory', { word: 'has' }, { surface: SURFACES.agent });
  assert.ok(word.ok);
  const found = (word.items?.[0] ?? word) as { entries: { key: string; category: string }[] };
  assert.deepEqual(
    found.entries.map((e) => `${e.key}:${e.category}`),
    ['with:relation'],
  );
  const layer = await invoke(reg, 'grammar.inventory', { layer: 'structure' }, { surface: SURFACES.agent });
  const fixed = (layer.items?.[0] ?? layer) as { categories: { key: string }[]; entries: { key: string }[] };
  assert.ok(fixed.categories.some((c) => c.key === 'mark'));
  assert.ok(fixed.entries.some((e) => e.key === 'then'));
  assert.ok(!fixed.entries.some((e) => e.key === 'click'));
  const check = await invoke(reg, 'grammar.check', { code: false }, { surface: SURFACES.agent });
  const counts = ((check.items?.[0] ?? check) as { counts: Record<string, number> }).counts;
  assert.equal(counts.broken, 0);
  assert.equal(counts['one-spelling-two-words'], 0);
  assert.equal(counts['dropped-but-live'], 0);
});

test('the page docs/reference/word-inventory.md is up to date (npm run inventory)', () => {
  const page = readFileSync(
    join(import.meta.dirname, '..', '..', 'docs', 'reference', 'word-inventory.md'),
    'utf8',
  );
  assert.equal(page, inventoryReport(codeWords()).markdown);
});
