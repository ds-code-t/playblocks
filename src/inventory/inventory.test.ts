import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkInventory } from './check.ts';
import { codeWords } from './code.ts';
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

test('the page docs/review/word-inventory.md is up to date (npm run inventory)', () => {
  const page = readFileSync(
    join(import.meta.dirname, '..', '..', 'docs', 'review', 'word-inventory.md'),
    'utf8',
  );
  assert.equal(page, inventoryReport(codeWords()).markdown);
});
