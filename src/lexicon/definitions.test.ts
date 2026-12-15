// Definition maps for the grammar's words (lexicon rows 3, 7 and 8): comparison modifiers, coupling
// words per what they hold, quantifiers and acting words, overridable by type, variant and profile.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Adapter,
  compareValues,
  coreOverrides,
  defineDefinition,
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

test('row 3: the default comparison is whitespace-normalised and case-sensitive; ignoring case is shipped and chosen per comparison', async () => {
  const all = [{ type: 'Cell', text: '  Order   DONE ' }];
  assert.equal(compareValues('contains', 'Order   DONE', 'order done'), false);
  assert.equal(compareValues('contains', ' Order   DONE', 'Order DONE'), true);
  assert.equal(compareValues('contains', 'Order DONE', 'order done', { modifier: 'ignoring case' }), true);
  assert.equal((await check(all, 'the Cell containing "order done"')).pass, false);
  assert.equal((await check(all, 'the Cell loosely contains "order done"')).pass, true);
  // A run's default modifier (the evaluator option) applies where a comparison names none.
  assert.equal(
    (await check(all, 'the Cell containing "order done"', { modifier: 'ignoring case' })).pass,
    true,
  );
  assert.throws(
    () => compareValues('contains', 'a', 'a', { modifier: 'nope' }),
    /no comparison modifier "nope"/,
  );
});

test('row 3: a profile defines its own modifier and overrides normal; a type overrides it for itself', async () => {
  try {
    defineDefinition('modifier', 'ignoring accents', (h, w, _word, base) =>
      base(h.normalize('NFD').replace(/\p{M}/gu, ''), w.normalize('NFD').replace(/\p{M}/gu, '')),
    );
    const all = [{ type: 'Cell', text: 'Café' }];
    // A modifier of the project's own has no wording yet: the tree is written out.
    const accents: Check = {
      subject: { kind: 'thing', type: 'Cell', article: 'the', states: [], filters: [] },
      claim: {
        kind: 'couple',
        word: 'equals',
        object: { kind: 'value', quote: 'double', text: 'Cafe', modifier: 'ignoring accents' },
      },
    };
    assert.equal((await check(all, accents)).pass, true);
    defineDefinition('modifier', 'normal', (h, w, _x, base) => base(h.toLowerCase(), w.toLowerCase()), {
      profile: 'Lenient',
    });
    assert.equal((await check(all, 'the Cell equaling "café"')).pass, false);
    assert.equal((await check(all, 'the Cell equaling "café"', { profiles: ['Lenient'] })).pass, true);
  } finally {
    resetDefinitions();
  }
});

test('rows 7 and 8: a coupling word overridden per what it holds, per type; a quantifier and an acting word overridden, noted as core', async () => {
  try {
    // containing a number on a Cell: the number in the text, as a number.
    defineDefinition(
      'coupling',
      'contains',
      (have, want) => (String(have).match(/\d+/g) ?? []).map(Number).includes(want as number),
      { type: 'Cell', holds: 'number' },
    );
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
    defineDefinition(
      'quantifier',
      'every',
      { check: (p, n) => n > 0 && p * 2 >= n },
      { from: 'profile Loose' },
    );
    const two = [
      { type: 'Cell', text: 'a' },
      { type: 'Cell', text: 'b' },
    ];
    assert.equal((await check(two, 'every Cell contains "a"')).pass, true);
    defineDefinition('acting', 'verify', { soft: false });
    assert.equal(definitionOf('acting', 'verify')?.def.soft, false);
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
  assert.equal(definitionOf('acting', 'verify')?.def.soft, true);
});

test('row 7: the most specific definition wins: variant, type, profile, global', () => {
  try {
    defineDefinition('coupling', 'equals', () => true, { profile: 'A' });
    defineDefinition('coupling', 'equals', () => false, { type: 'Cell' });
    assert.equal(definitionOf('coupling', 'equals', { profiles: ['A'] })?.def('x', 'y'), true);
    assert.equal(definitionOf('coupling', 'equals', { profiles: ['A'], type: 'Cell' })?.def('x', 'x'), false);
    assert.equal(definitionOf('coupling', 'equals', { type: 'Row' }), undefined);
  } finally {
    resetDefinitions();
  }
});

test('row 3: as written switches off the clean-up of spacing, per comparison or as the run default (held 2026-12-12 02:14)', async () => {
  const all = [{ type: 'Cell', text: 'Order  DONE' }];
  assert.equal(compareValues('equals', 'Order  DONE', 'Order DONE'), true);
  assert.equal(compareValues('equals', 'Order  DONE', 'Order DONE', { modifier: 'as written' }), false);
  assert.equal(compareValues('equals', 'Order  DONE', 'Order  DONE', { modifier: 'as written' }), true);
  assert.equal(compareValues('contains', ' a\tb ', 'a\tb', { modifier: 'as written' }), true);
  assert.equal((await check(all, 'the Cell equaling "Order DONE"')).pass, true);
  assert.equal((await check(all, 'the Cell precisely equals "Order DONE"')).pass, false);
  assert.equal((await check(all, 'the Cell precisely equals "Order  DONE"')).pass, true);
  assert.equal((await check(all, 'the Cell equaling "Order DONE"', { modifier: 'as written' })).pass, false);
});
