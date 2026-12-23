// Definition maps for the grammar's words: comparison modifiers, coupling
// words per what they hold, quantifiers and acting words, overridable by type, variant and profile.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Adapter,
  compare,
  coreOverrides,
  defineMeaning,
  definitionOf,
  Evaluator,
  type Check,
  resetDefinitions,
} from './index.ts';
import { readCheck, stepEngine } from '../steps/index.ts';

// The trees come from the grammar's one reading, as every step's do.
const engine = stepEngine();
const parseCheck = (src: string, _o?: unknown) => readCheck(src, engine);

interface N {
  type: string;
  text: string;
}
const flat = (all: N[]): Adapter<N> => ({
  find: async (type) => all.filter((n) => type === undefined || n.type === type),
  state: async () => false,
  relate: async () => false,
  text: async (n) => n.text,
  same: (a, b) => a === b,
});
const P = {};
const check = (all: N[], s: string | Check, opts = {}) => {
  const c = typeof s === 'string' ? parseCheck(s, P) : s;
  return new Evaluator(flat(all), opts).check(c.subject, c.claim);
};

/** The plain test an adverb's code is given. */
type Plain = (a: string, b: string) => boolean;
/** Give a word a meaning, as a definition of a project does. */
const give = (key: string, meaning: Record<string, unknown>, o: { profile?: string; from?: string } = {}) =>
  defineMeaning(key, meaning, { from: 'a test', ...o });

test('row 3: the default comparison is whitespace-normalised and case-sensitive; loosely is shipped and chosen per comparison', async () => {
  const all = [{ type: 'Cell', text: '  Order   DONE ' }];
  assert.equal(compare('contains', 'Order   DONE', 'order done'), false);
  assert.equal(compare('contains', ' Order   DONE', 'Order DONE'), true);
  assert.equal(compare('contains', 'Order DONE', 'order done', { adverb: 'loosely' }), true);
  assert.equal((await check(all, 'the Cell containing "order done"')).pass, false);
  assert.equal((await check(all, 'the Cell loosely contains "order done"')).pass, true);
  // A run's default modifier (the evaluator option) applies where a comparison names none.
  assert.equal((await check(all, 'the Cell containing "order done"', { modifier: 'loosely' })).pass, true);
  assert.throws(() => compare('contains', 'a', 'a', { adverb: 'nope' }), /no comparison modifier "nope"/);
});

test('row 3: a profile defines its own modifier and overrides the default (tidily); a type overrides it for itself', async () => {
  try {
    const bare = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '');
    give('modifier:accent-blindly', {
      compare: (h: string, w: string, _word: string, base: Plain) => base(bare(h), bare(w)),
    });
    const all = [{ type: 'Cell', text: 'Café' }];
    // A modifier of the project's own has no wording yet: the tree is written out.
    const accents: Check = {
      subject: { kind: 'thing', type: 'Cell', article: 'the', states: [], filters: [] },
      claim: {
        kind: 'couple',
        word: 'equals',
        object: { kind: 'value', quote: 'double', text: 'Cafe', modifier: 'accent-blindly' },
      },
    };
    assert.equal((await check(all, accents)).pass, true);
    give(
      'modifier:tidily',
      {
        compare: (h: string, w: string, _x: string, base: Plain) => base(h.toLowerCase(), w.toLowerCase()),
      },
      { profile: 'Lenient' },
    );
    assert.equal((await check(all, 'the Cell equaling "café"')).pass, false);
    assert.equal((await check(all, 'the Cell equaling "café"', { profiles: ['Lenient'] })).pass, true);
  } finally {
    resetDefinitions();
  }
});

test('rows 7 and 8: a coupling word overridden per what it holds, per type; a quantifier and an acting word overridden, noted as core', async () => {
  try {
    // containing a number on a Cell: the number in the text, as a number.
    give('coupling:contains', {
      compare: (have: unknown, want: number) => (String(have).match(/\d+/g) ?? []).map(Number).includes(want),
      type: 'Cell',
      holds: 'number',
    });
    const all = [
      { type: 'Cell', text: 'Qty 12' },
      { type: 'Label', text: 'Qty 12' },
    ];
    assert.equal((await check(all, 'the Cell containing 12')).pass, true);
    assert.equal((await check(all, 'the Cell containing 1')).pass, false, 'the number 1 is not in "Qty 12"');
    assert.equal((await check(all, 'the Label containing 1')).pass, true, 'other types keep the default');
    assert.equal((await check(all, 'the Cell containing "1"')).pass, true, 'text keeps the default');
    // every overridden: at least half pass.
    assert.deepEqual(coreOverrides(), []);
    give(
      'quantifier:every',
      { check: (p: number, n: number) => n > 0 && p * 2 >= n },
      { from: 'profile Loose' },
    );
    const two = [
      { type: 'Cell', text: 'a' },
      { type: 'Cell', text: 'b' },
    ];
    assert.equal((await check(two, 'every Cell contains "a"')).pass, true);
    give('mode:verify', { ifItFails: 'stop' });
    assert.equal(definitionOf('mode', 'verify')?.def.ifItFails, 'stop');
    assert.deepEqual(coreOverrides().length, 2);
    assert.match(coreOverrides()[0], /core word "every" is overridden by profile Loose/);
  } finally {
    resetDefinitions();
  }
  assert.equal(
    (
      await check(
        [
          { type: 'Cell', text: 'a' },
          { type: 'Cell', text: 'b' },
        ],
        'every Cell contains "a"',
      )
    ).pass,
    false,
  );
  assert.equal(definitionOf('mode', 'verify')?.def.ifItFails, 'soft');
});

test('what a meaning holds is said of a comparing word alone: of another word it would be found by nothing', () => {
  try {
    const compare = () => true;
    for (const [key, meaning] of [
      ['modifier:sort of', { compare }],
      ['quantifier:every', { atLeast: 1 }],
      ['mode:verify', { ifItFails: 'stop' }],
    ] as const)
      assert.throws(() => give(key, { ...meaning, holds: 'text' }), /narrows a comparing word alone/, key);
    give('coupling:equals', { compare, holds: 'text' });
  } finally {
    resetDefinitions();
  }
});

test('row 7: the most specific definition wins: variant, type, profile, global', () => {
  try {
    give('coupling:equals', { compare: () => true }, { profile: 'A' });
    give('coupling:equals', { compare: () => false, type: 'Cell' });
    assert.equal(definitionOf('coupling', 'equals', { profiles: ['A'] })?.def('x', 'y'), true);
    assert.equal(definitionOf('coupling', 'equals', { profiles: ['A'], type: 'Cell' })?.def('x', 'x'), false);
    assert.equal(definitionOf('coupling', 'equals', { type: 'Row' }), undefined);
  } finally {
    resetDefinitions();
  }
});

test('row 3: as written switches off the clean-up of spacing, per comparison or as the run default', async () => {
  const all = [{ type: 'Cell', text: 'Order  DONE' }];
  assert.equal(compare('equals', 'Order  DONE', 'Order DONE'), true);
  assert.equal(compare('equals', 'Order  DONE', 'Order DONE', { adverb: 'precisely' }), false);
  assert.equal(compare('equals', 'Order  DONE', 'Order  DONE', { adverb: 'precisely' }), true);
  assert.equal(compare('contains', ' a\tb ', 'a\tb', { adverb: 'precisely' }), true);
  assert.equal((await check(all, 'the Cell equaling "Order DONE"')).pass, true);
  assert.equal((await check(all, 'the Cell precisely equals "Order DONE"')).pass, false);
  assert.equal((await check(all, 'the Cell precisely equals "Order  DONE"')).pass, true);
  assert.equal((await check(all, 'the Cell equaling "Order DONE"', { modifier: 'precisely' })).pass, false);
});

test('an adverb that says how letters count leaves a number a number; one that takes the text as it is compares texts', () => {
  for (const adverb of [undefined, 'loosely', 'alphabetically', 'numerically'])
    assert.equal(compare('is', '5.0', 5, { adverb }), true, adverb);
  for (const adverb of ['precisely', 'literally', 'alphanumerically'])
    assert.equal(compare('is', '5.0', 5, { adverb }), false, adverb);
  assert.equal(compare('is', '5.0', '5', { adverb: 'loosely' }), false);
});
