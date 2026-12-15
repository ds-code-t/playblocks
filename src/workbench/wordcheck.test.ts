import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import { closest } from '../lexicon/index.ts';
import './site/wordcheck.js';

const W = (
  globalThis as unknown as {
    pbWordCheck: {
      words(t: string): { word: string }[];
      vocabulary(v: Record<string, string[]>): unknown;
      check(
        t: string,
        v: unknown,
        c: typeof closest,
      ): {
        unknown: { word: string; suggestion?: string; start: number; end: number }[];
        completions: string[];
        partial?: { word: string; start: number; end: number };
      };
      replace(t: string, w: { start: number; end: number }, by: string): string;
    };
  }
).pbWordCheck;

const schema = await main(['phrases.schema'], { out: () => {}, cwd: process.cwd(), env: {} });
const vocab = W.vocabulary({
  words: (schema.items as { spellings: string[] }[])[0].spellings,
  verbs: ['click', 'enter', 'verify', 'ensure'],
  types: ['Row', 'Rows', 'Button', 'Buttons', 'Cell', 'Cells'],
});

test('quoted values, slots, templates and patterns are never checked', () => {
  assert.deepEqual(
    W.words(`click the "Sav e" Button 'x y' {{a b}} /ab c/ [~raw: q z~] Row`).map((w) => w.word),
    ['click', 'the', 'Button', 'Row'],
  );
});

test('unknown words get the closest word of the list in force', () => {
  const r = W.check('verify the Row contians "x" ', vocab, closest);
  assert.deepEqual(
    r.unknown.map((u) => [u.word, u.suggestion]),
    [['contians', 'contains']],
  );
  const t = W.check('click the Buton ', vocab, closest);
  assert.deepEqual(
    t.unknown.map((u) => [u.word, u.suggestion]),
    [['Buton', 'Button']],
  );
  assert.deepEqual(W.check('click the "Buton" Button ', vocab, closest).unknown, []);
});

test('the word being typed is completed from the list', () => {
  const r = W.check('verify the Row cont', vocab, closest);
  assert.ok(r.completions.includes('containing'));
  assert.ok(r.completions.includes('contains'));
  assert.equal(W.replace('verify the Row cont', r.partial!, 'containing'), 'verify the Row containing');
  assert.deepEqual(W.check('click the Bu', vocab, closest).completions, ['Button', 'Buttons']);
});
