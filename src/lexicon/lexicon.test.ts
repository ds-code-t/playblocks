import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { PbError } from '../registry/index.ts';
import { bindLine, readCheck, readQuery, stepEngine } from '../steps/index.ts';
import {
  convert,
  kindsHeld,
  isOf,
  plainOf,
  defineMeaning,
  resetDefinitions,
  type Adapter,
  checkQuantifiedSlots,
  Evaluator,
  everyNth,
  formByRule,
  type Operand,
  pickPosition,
  pluralOf,
  type Check,
  type Claim,
  type CountWord,
  type Thing,
  type Value,
  type RuleForm,
  type ValueList,
} from './index.ts';

// The trees come from the grammar's one reading, as every step's do.
const engine = stepEngine();
const parseQuery = (src: string, _o?: unknown) => ({ query: readQuery(src, engine) });
/** What an action acts on, read as the object of `click`. */
const actionQuery = (src: string) => {
  const a = bindLine(`click ${src}`, engine).actions[0];
  return { query: (a.lex?.query ?? a.target) as Operand };
};
const parseCheck = (src: string, _o?: unknown) => readCheck(src, engine);

// ---------- a plain tree for the evaluator (principle 21) ----------

interface N {
  type: string;
  text?: string;
  states?: string[];
  kids?: N[];
  parent?: N;
  order?: number;
}

function tree(root: N): N[] {
  const all: N[] = [];
  const walk = (n: N, parent?: N) => {
    n.parent = parent;
    n.order = all.length;
    all.push(n);
    for (const k of n.kids ?? []) walk(k, n);
  };
  walk(root);
  return all;
}

const inside = (n: N, a: N): boolean => {
  for (let p = n.parent; p; p = p.parent) if (p === a) return true;
  return false;
};
const textOf = (n: N): string => [n.text ?? '', ...(n.kids ?? []).map(textOf)].filter(Boolean).join(' ');

function adapter(all: N[], vars: Record<string, unknown> = {}): Adapter<N> {
  return {
    async find(type, { name, within }) {
      return all.filter(
        (n) =>
          (type === undefined || n.type === type) &&
          (name === undefined || textOf(n) === name.text) &&
          (within === undefined || inside(n, within)) &&
          n.type !== 'Page',
      );
    },
    async state(n, s) {
      if (s === 'unchecked') return !n.states?.includes('checked');
      return !!n.states?.includes(s);
    },
    async relate(n, word, o, sides) {
      if (word === 'in' && sides?.several && n === o) return true;
      if (word === 'in' || word === 'of') return inside(n, o);
      if (word === 'before') return n.order! < o.order! && !inside(n, o) && !inside(o, n);
      if (word === 'after') return n.order! > o.order! && !inside(n, o) && !inside(o, n);
      if (word === 'near') return n.parent === o.parent && n !== o;
      return false;
    },
    async text(n) {
      return textOf(n);
    },
    same: (a, b) => a === b,
    async isType(n, t) {
      return n.type === t;
    },
    value: (v) => vars[v.text],
  };
}

const P = {};

// Trees written out, for what the evaluator does that no sentence reaches yet (docs/open-items.md,
// "Features with no wording in the grammar").
const T = (type: string, more: Partial<Thing> = {}): Thing => ({
  kind: 'thing',
  type,
  states: [],
  filters: [],
  ...more,
});
const V = (text: string): Value => ({ kind: 'value', quote: 'double', text });
const how = (word: string, n: number | undefined, items: string[]): ValueList => ({
  kind: 'list',
  by: 'and',
  how: { word, ...(n !== undefined ? { n } : {}) },
  items: items.map(V),
});
const contains = (o: Operand): Claim => ({ kind: 'couple', word: 'contains', object: o });

const row = (...cells: (string | [string, string[]])[]): N => ({
  type: 'Row',
  kids: cells.map((c) =>
    typeof c === 'string' ? { type: 'Cell', text: c } : { type: 'Cell', text: c[0], states: c[1] },
  ),
});

async function check(all: N[], src: string | Check, opts = {}) {
  const c = typeof src === 'string' ? parseCheck(src, P) : src;
  return new Evaluator(adapter(all), opts).check(c.subject, c.claim);
}

async function find(all: N[], src: string | Operand) {
  const query = typeof src === 'string' ? parseQuery(src, P).query : src;
  const items = await new Evaluator(adapter(all)).set(query);
  return items.map((x) => ('node' in x ? textOf(x.node) : x.value));
}

test('a how-many word counts what is written, what a name holds and what a member holds, on either side', async () => {
  const all = tree({ type: 'Table', kids: [row('Red', 'Green'), row('Blue')] });
  const vars = { l: ['Red', 'Blue'], ways: [['Red'], ['x']], way: ['Red'], none: [] };
  const holds = async (src: string) => {
    const c = parseCheck(src, P);
    return (await new Evaluator(adapter(all, vars)).check(c.subject, c.claim)).pass;
  };
  for (const [yes, no] of [
    ['none of ("Red" and "Blue") is "Green"', 'none of ("Red" and "Blue") is "Red"'],
    ['exactly 1 of ("Red" and "Blue") is "Red"', 'exactly 2 of ("Red" and "Blue") are "Red"'],
    ['all of ("Red" and "Red") are "Red"', 'all of ("Red" and "Blue") are "Red"'],
    ['any of {{l}} is "Blue"', 'none of {{l}} is "Blue"'],
    ['none of {{none}} is "Red"', 'all of {{none}} are "Red"'],
    ['the 1st Cell is any of {{l}}', 'the 1st Cell is none of {{l}}'],
    ['the 2nd Cell is none of {{l}}', 'the 2nd Cell is any of {{l}}'],
    ['{{way}} is any of {{ways}}', '{{way}} is none of {{ways}}'],
    ['"Red" is the 1st Cell', '"Red" is not the 1st Cell'],
    ['"Blue" is any of the Cells', '"Blue" is none of the Cells'],
  ]) {
    assert.equal(await holds(yes), true, yes);
    assert.equal(await holds(no), false, no);
  }
});

test('no email in what is not there holds, and the log says that nothing was looked in', async () => {
  const warned: string[] = [];
  const all = tree({ type: 'Table', kids: [row('a@b.cc')] });
  const pass = async (src: string) => {
    const c = parseCheck(src, P);
    return (await new Evaluator(adapter(all), { warn: (m) => warned.push(m) }).check(c.subject, c.claim))
      .pass;
  };
  assert.equal(await pass('no email in the "x" Cell exists'), true);
  assert.deepEqual(warned, ['no email was found because nothing was there to look in: no Cell "x"']);
  assert.equal(await pass('no zip-code in the 1st Cell exists'), true);
  assert.equal(await pass('any email in the 2nd Cell exists'), false);
  assert.equal(warned.length, 1);
});

test('what a relation is to is found once for the whole set, not once for each member', async () => {
  const table = (): N => ({ type: 'Table', kids: [row('a', 'b')] });
  const all = tree({ type: 'Page', kids: [table(), table(), table()] });
  const finds = new Map<string | undefined, number>();
  const a = adapter(all);
  const ev = new Evaluator({
    ...a,
    async find(type, opts) {
      finds.set(type, (finds.get(type) ?? 0) + 1);
      return a.find(type, opts);
    },
  });
  const cells = parseQuery('Cells in the Table', P).query;
  assert.equal((await ev.set(cells)).length, 6);
  assert.deepEqual(
    [...finds],
    [
      ['Cell', 1],
      ['Table', 1],
    ],
  );
  // A how-many word on the other side still says how many it must stand to.
  assert.equal((await ev.set(parseQuery('Cells in every Table', P).query)).length, 0);
  finds.clear();
  const c = parseCheck('every Cell is in a Table', P);
  assert.equal((await ev.check(c.subject, c.claim)).pass, true);
  assert.deepEqual(
    [...finds],
    [
      ['Cell', 1],
      ['Table', 1],
    ],
  );
});

// ---------- word forms ----------

describe('word forms', () => {
  test("the editor's guess at a plural: irregular from the list, the rest by the rules and marked unsure", () => {
    assert.deepEqual(pluralOf('Child'), { word: 'Children' });
    assert.deepEqual(pluralOf('Checkbox'), { word: 'Checkboxes', unsure: true });
    assert.deepEqual(pluralOf('Column Header Cell'), { word: 'Column Header Cells', unsure: true });
    assert.deepEqual(pluralOf('Loading'), { word: 'Loading' });
    assert.deepEqual(pluralOf('Case ID'), { word: 'Case IDs' });
  });
  test('the usual rules, one set for the grammar and the guesses', () => {
    const rows: [string, RuleForm, string][] = [
      ['box', 'plural', 'boxes'],
      ['entry', 'plural', 'entries'],
      ['radio', 'plural', 'radios'],
      ['go', 's', 'goes'],
      ['press', 's', 'presses'],
      ['hope', 'ing', 'hoping'],
      ['hop', 'ing', 'hopping'],
      ['drag', 'past', 'dragged'],
      ['equal', 'ing', 'equaling'],
      ['carry', 'past', 'carried'],
      ['display', 'past', 'displayed'],
    ];
    for (const [w, f, want] of rows) assert.equal(formByRule(w, f), want, `${w} ${f}`);
  });
});

// ---------- the parser and writer ----------

// ---------- the worked examples ----------

describe('quantifiers: the worked table', () => {
  const rows = (states: (string | undefined)[]) =>
    tree({
      type: 'Page',
      kids: states.map((s, k) => ({ type: 'Row', text: `r${k}`, states: s ? [s] : [] })),
    });
  const empty = tree({ type: 'Page', kids: [] });
  const some = rows(['checked', undefined]);
  const allRed = rows(['checked', 'checked']);
  const cases: [string, boolean, boolean, boolean][] = [
    ['every Row is checked', false, false, true],
    ['any Row is checked', false, true, true],
    ['no Row is checked', true, false, false],
  ];
  for (const [src, e, s, a] of cases)
    test(`verify ${src}: empty ${e}, some ${s}, all ${a}`, async () => {
      assert.equal((await check(empty, src)).pass, e);
      assert.equal((await check(some, src)).pass, s);
      assert.equal((await check(allRed, src)).pass, a);
    });
  test('the empty-set setting lowers every to a warning or silent', async () => {
    const warned: string[] = [];
    assert.equal(
      (
        await check(empty, 'every Row is checked', {
          emptyEvery: 'warn',
          warn: (m: string) => warned.push(m),
        })
      ).pass,
      true,
    );
    assert.equal(warned.length, 1);
    assert.equal((await check(empty, 'every Row is checked', { emptyEvery: 'silent' })).pass, true);
  });
  test('actions: every fails on empty, any does nothing, no acts on nothing', async () => {
    const ev = new Evaluator(adapter(empty));
    await assert.rejects(
      ev.targets(parseQuery('every unchecked Checkbox', P).query),
      /every needs at least one/,
    );
    assert.deepEqual(await ev.targets(parseQuery('any unchecked Checkbox', P).query), {
      items: [],
      noAction: 'empty',
    });
    const boxes = tree({
      type: 'Page',
      kids: [
        { type: 'Checkbox', text: 'a' },
        { type: 'Checkbox', text: 'b', states: ['checked'] },
      ],
    });
    const ev2 = new Evaluator(adapter(boxes));
    assert.equal((await ev2.targets(parseQuery('every unchecked Checkbox', P).query)).items.length, 1);
    assert.equal((await ev2.targets(parseQuery('no Checkbox', P).query)).noAction, 'no');
  });
  // The how-many words read one table (quantity.ts).
  test('one table: some where a word tests; a typed any there is read as some', async () => {
    const boxes = tree({
      type: 'Page',
      kids: [
        { type: 'Checkbox', text: 'a' },
        { type: 'Checkbox', text: 'b', states: ['checked'] },
        { type: 'Checkbox', text: 'c', states: ['checked'] },
      ],
    });
    assert.equal((await check(boxes, 'some Checkboxes are checked')).pass, true);
    assert.equal((await check(boxes, 'some Checkboxes are disabled')).pass, false);
    assert.equal((await check(empty, 'some Checkboxes are checked')).pass, false, 'on nothing it is false');
  });
  test('one table: a count as a test tallies the members that pass; the only asserts how many there are', async () => {
    const boxes = tree({
      type: 'Page',
      kids: [
        { type: 'Checkbox', text: 'a' },
        { type: 'Checkbox', text: 'b', states: ['checked'] },
        { type: 'Checkbox', text: 'c', states: ['checked'] },
      ],
    });
    assert.equal(
      (await check(boxes, 'exactly 2 Checkboxes are checked')).pass,
      true,
      'exactly 2 are checked',
    );
    assert.equal((await check(boxes, 'exactly 3 Checkboxes are checked')).pass, false);
    assert.equal((await check(boxes, 'at least 2 Checkboxes are checked')).pass, true);
    assert.equal((await check(boxes, 'at most 1 Checkbox is checked')).pass, false);
    assert.equal((await check(boxes, 'fewer than 3 Checkboxes are checked')).pass, true);
    assert.equal((await check(boxes, 'more than 2 Checkboxes are checked')).pass, false);
    assert.equal(
      (await check(boxes, 'the only 3 Checkboxes are checked')).pass,
      false,
      'there are 3, but not all pass',
    );
    assert.equal((await check(boxes, 'the only 2 checked Checkboxes are checked')).pass, true);
    assert.equal((await check(boxes, 'the only 2 Checkboxes are checked')).pass, false, 'there are 3, not 2');
    // A margin: the number may be off by that much, either way.
    assert.equal((await check(boxes, 'exactly 3 Checkboxes within 1 are checked')).pass, true);
    assert.equal((await check(boxes, 'exactly 4 Checkboxes within 1 are checked')).pass, false);
    assert.equal((await check(boxes, 'exactly 3 of the Checkboxes within 1 are checked')).pass, true);
    assert.equal((await check(boxes, 'at least 3 Checkboxes within 1 are checked')).pass, true);
    assert.equal((await check(boxes, 'at most 1 Checkbox within 1 is checked')).pass, true);
    assert.equal((await check(boxes, 'the only 3 checked Checkboxes within 1 are checked')).pass, true);
  });
  test('one table: a number where a word acts says how many to take, and a count word how many there are', async () => {
    const boxes = tree({
      type: 'Page',
      kids: [
        { type: 'Checkbox', text: 'a' },
        { type: 'Checkbox', text: 'b', states: ['checked'] },
        { type: 'Checkbox', text: 'c', states: ['checked'] },
      ],
    });
    const ev = new Evaluator(adapter(boxes));
    const take = async (src: string | Operand) =>
      (await ev.targets(typeof src === 'string' ? actionQuery(src).query : src)).items.map((x) =>
        'node' in x ? textOf(x.node) : x.value,
      );
    // A count word goes with a context and not with an action: those trees are written out.
    const counted = (word: CountWord, n: number, more: Partial<Thing> = {}) =>
      T('Checkbox', { plural: n !== 1, count: { word, n }, ...more });
    assert.deepEqual(await take('2 Checkboxes'), ['a', 'b'], 'a plain number: the first two');
    await assert.rejects(take('4 Checkboxes'), /3 found, and it needs 4/);
    // It says how many there are, and not which: all of them, once there are that many.
    const tooMany = (e: PbError) =>
      e.code === 'E_NOT_FOUND' && /3 found, and there are to be/.test(e.message);
    assert.deepEqual(await take(counted('exactly', 3)), ['a', 'b', 'c']);
    await assert.rejects(take(counted('exactly', 2)), tooMany);
    await assert.rejects(take(counted('exactly', 4)), /exactly 4 Checkbox: 3 found, and it needs 4/);
    assert.deepEqual(await take(counted('at least', 2)), ['a', 'b', 'c']);
    await assert.rejects(take(counted('at least', 4)), /needs 4/);
    await assert.rejects(take(counted('at most', 2)), tooMany);
    assert.deepEqual(await take(counted('at most', 5)), ['a', 'b', 'c']);
    await assert.rejects(take(counted('fewer than', 3)), tooMany);
    assert.deepEqual(await take(counted('more than', 2)), ['a', 'b', 'c']);
    await assert.rejects(take(counted('more than', 3)), /needs 4/);
    assert.deepEqual(await take(counted('the only', 3)), ['a', 'b', 'c']);
    // Two that fit stop `the` at once, and `the only` as well.
    await assert.rejects(
      take(counted('the only', 2)),
      (e: PbError) => e.code === 'E_INPUT' && /"the only" says there are exactly 2/.test(e.message),
    );
    assert.deepEqual(await take(counted('the only', 1, { name: V('a'), plural: false })), ['a']);
    // A margin lets there be that many fewer, or more; a plain number takes no more than it says.
    assert.deepEqual(await take('4 Checkboxes within 1'), ['a', 'b', 'c']);
    assert.deepEqual(await take('2 Checkboxes within 1'), ['a', 'b']);
    await assert.rejects(take('5 Checkboxes within 1'), /3 found, and it needs 4/);
    const near = (n: number) =>
      take(T('Checkbox', { plural: true, count: { word: 'exactly', n, within: 1 } }));
    assert.deepEqual(await near(2), ['a', 'b', 'c']);
    await assert.rejects(near(1), /3 found, and there are to be at most 2/);
    assert.deepEqual(await ev.targets(counted('at most', 2, { states: [{ state: 'disabled' }] })), {
      items: [],
      noAction: 'empty',
    });
  });
  test('an action takes several things each as it says itself, and of those joined by or the first there is', async () => {
    const boxes = tree({
      type: 'Page',
      kids: [
        { type: 'Checkbox', text: 'a' },
        { type: 'Checkbox', text: 'b' },
        { type: 'Button', text: 'go' },
      ],
    });
    const ev = new Evaluator(adapter(boxes));
    const box = (n: number) => T('Checkbox', { plural: true, count: { word: 'first', n } });
    const no = T('Checkbox', { quant: 'no' });
    const go = T('Button');
    const list = (by: 'and' | 'or', items: Operand[], how?: string): Operand => ({
      kind: 'list',
      by,
      items,
      ...(how ? { how: { word: how } } : {}),
    });
    const take = async (o: Operand) => {
      const { items, noAction } = await ev.targets(o);
      return noAction ?? items.map((x) => ('node' in x ? textOf(x.node) : x.value));
    };
    assert.deepEqual(await take(list('and', [box(2), go])), ['a', 'b', 'go']);
    assert.deepEqual(await take(list('and', [no, go])), ['go']);
    assert.deepEqual(await take(list('and', [no, no])), 'no');
    await assert.rejects(take(list('and', [box(3), go])), /2 found, and it needs 3/);
    assert.deepEqual(await take(list('and', [go, T('Link')])), [], 'one that is not there yet is waited for');
    assert.deepEqual(await take(list('or', [box(3), go])), ['go']);
    assert.deepEqual(await take(list('or', [no, go])), ['go']);
    assert.deepEqual(await take(list('or', [go, box(2)])), ['go']);
    assert.deepEqual(await take(list('or', [T('Link'), box(3)])), []);
    assert.deepEqual(await take(list('and', [box(3), go], 'any')), ['go']);
    await assert.rejects(take(list('and', [box(2), go], 'no')), /goes with a check, not with an action/);
  });
  test('one table: a count in a relation counts the members that pass its test', async () => {
    const all = tree({ type: 'Page', kids: [row('a', ['b', ['checked']], ['c', ['checked']]), row('d')] });
    assert.equal((await find(all, 'Row with exactly 3 Cells')).length, 1);
    assert.equal((await find(all, 'Row with at least 1 Cell')).length, 2);
    assert.equal((await find(all, 'Row with the only 1 Cell')).length, 1);
    assert.equal((await find(all, 'Row with exactly 2 Cells within 1')).length, 2);
    assert.equal((await find(all, 'Row with some checked Cells')).length, 1);
  });
  test('one table: a how-many word in front of a list (none of, 2 of, at least 2 of)', async () => {
    const page = tree({ type: 'Page', kids: [{ type: 'Paragraph', text: 'terms and privacy apply' }] });
    const holds = async (src: string | Check) => (await check(page, src)).pass;
    // A how-many word in front of a list has no wording yet: those trees are written out.
    const para = T('Paragraph', { article: 'the' });
    const has = (word: string, n: number | undefined, items: string[]): Check => ({
      subject: para,
      claim: contains(how(word, n, items)),
    });
    assert.equal(await holds(has('no', undefined, ['error', 'failed'])), true);
    assert.equal(await holds(has('no', undefined, ['error', 'terms'])), false);
    assert.equal(await holds(has('exactly', 2, ['terms', 'privacy', 'cookies'])), true);
    assert.equal(await holds(has('exactly', 3, ['terms', 'privacy', 'cookies'])), false);
    assert.equal(await holds(has('at least', 2, ['terms', 'privacy', 'cookies'])), true);
    assert.equal(await holds(has('at most', 1, ['terms', 'privacy', 'cookies'])), false);
    assert.equal(await holds(has('fewer than', 3, ['terms', 'privacy', 'cookies'])), true);
    // The joiners are the same table: and is every one, or is at least one.
    assert.equal(await holds('the Paragraph contains "terms" and "privacy"'), true);
    assert.equal(await holds('the Paragraph contains "terms" and "cookies"'), false);
    assert.equal(await holds('the Paragraph contains "cookies" or "privacy"'), true);
    const filtered = (word: string, n: number | undefined, items: string[]) =>
      T('Paragraph', { filters: [{ kind: 'couple', word: 'contains', object: how(word, n, items) }] });
    assert.equal(
      (await find(page, filtered('no', undefined, ['error', 'failed']))).length,
      1,
      'as a filter too',
    );
    assert.equal((await find(page, filtered('exactly', 2, ['terms', 'error', 'failed']))).length, 0);
  });
  test('is: with a value, is the (the same element), is a as a filter', async () => {
    const page = tree({
      type: 'Page',
      kids: [
        { type: 'Row', text: 'Open', states: ['checked'] },
        { type: 'Row', text: 'Closed', states: ['checked'] },
        { type: 'Cell', text: 'Open' },
      ],
    });
    const holds = async (src: string) => (await check(page, src)).pass;
    // is with a value means what equals means, unless a project defines "is" apart from it.
    assert.equal(await holds('the 1st Row is "Open"'), true);
    assert.equal(await holds('the 1st Row is "Closed"'), false);
    assert.equal(await holds('the 1st Row is not "Closed"'), true);
    const compare = (have: unknown, want: unknown) =>
      String(have).toLowerCase() === String(want).toLowerCase();
    defineMeaning('coupling:is', { compare }, { from: 'a test' });
    try {
      assert.equal(await holds('the 1st Row is "OPEN"'), true, 'its own definition');
      assert.equal(await holds('the 1st Row equals "OPEN"'), false, 'equals is not touched by it');
    } finally {
      resetDefinitions();
    }
    // is the: the same element as the one the description finds.
    assert.equal(await holds('the Row containing "Closed" is the 2nd checked Row'), true);
    assert.equal(await holds('the Row containing "Closed" is the 1st Row'), false);
    assert.equal(await holds('the Row containing "Closed" is not the 1st Row'), true);
    // is a <Type> as a filter: a type check, nothing is searched for.
    assert.deepEqual(await find(page, 'Row containing "Open" that is a Row'), ['Open']);
    assert.deepEqual(await find(page, 'Row that is not a Cell'), ['Open', 'Closed']);
    assert.deepEqual(await find(page, 'Cell that is a Row'), []);
  });
  test('where the identifier is the long form of the text in front of a type', async () => {
    const page = tree({
      type: 'Page',
      kids: [
        { type: 'Textbox', text: 'Name' },
        { type: 'Textbox', text: 'Email' },
        { type: 'Button', text: 'Name' },
      ],
    });
    // What the finder matches a name by is asked as the filters say it, written out here.
    const where = (word: string | undefined, text: string | string[], not = false): Thing =>
      T('Textbox', {
        filters: [
          {
            kind: 'part',
            read: ['.name'],
            claim: {
              kind: 'couple',
              ...(word ? { word } : { word: 'equals', is: true as const }),
              object: Array.isArray(text) ? { kind: 'list', by: 'or', items: text.map(V) } : V(text),
              ...(not ? { not: true } : {}),
            },
          },
        ],
      });
    assert.deepEqual(await find(page, where(undefined, 'Name')), ['Name']);
    assert.deepEqual(await find(page, '"Name" Textbox'), ['Name']);
    assert.deepEqual(await find(page, where(undefined, ['Name', 'Email'])), ['Name', 'Email']);
    assert.deepEqual(await find(page, where(undefined, 'Name', true)), ['Email']);
    const first = readQuery('the 1st Textbox', engine);
    assert.equal(
      (await check(page, { subject: first, claim: { kind: 'same', object: where(undefined, 'Name') } })).pass,
      true,
    );
    assert.equal((await check(page, 'the 2nd Textbox is not the "Name" Textbox')).pass, true);
  });
  test('is asserts a value, a state, or the type of its owner; a comparison word takes a kind of value', async () => {
    const page = tree({
      type: 'Page',
      kids: [
        { type: 'Cell', text: '42' },
        { type: 'Cell', text: '12 items' },
        { type: 'Cell', text: 'due 2026-12-10.', states: ['checked'] },
        { type: 'Cell', text: '$1,234.50 total' },
      ],
    });
    const holds = async (src: string) => (await check(page, src)).pass;
    // is a <type> asks the owner itself: an element is of an element type, and a line that asks one
    // for a value type is refused, naming the one that asks what it holds
    assert.equal(await holds('the 1st Cell is a Cell'), true);
    for (const src of ['the 1st Cell is a number', 'the 1st Cell is not a number'])
      await assert.rejects(holds(src), (e: PbError) => {
        assert.match(e.message, /"is a number" asks what a thing itself is, and no thing is a number/);
        assert.match(e.possibleCause ?? '', /it equals a number, or contains a number/);
        return true;
      });
    await assert.rejects(find(page, 'Cell that is a number'), /no thing is a number/);
    await assert.rejects(holds('the 1st Cell is checked or is an integer'), /no thing is an integer/);
    // What `it` stands for is known only when the step runs.
    const it = parseCheck('it is a number', P);
    const cell = page.find((n) => n.type === 'Cell');
    await assert.rejects(
      new Evaluator({ ...adapter(page), it: () => [cell] }).check(it.subject, it.claim),
      /no thing is a number/,
    );
    // ... and a value is of a value type
    assert.equal(await holds('the 1st Cell content is a number'), true);
    assert.equal(await holds('the 2nd Cell content is a number'), false, '"12 items" is not a number');
    assert.equal(await holds('the 1st Cell content is an integer'), true);
    const c = parseCheck('{{n}} is a number', P);
    assert.equal((await new Evaluator(adapter(page, { n: '7.5' })).check(c.subject, c.claim)).pass, true);
    assert.equal((await new Evaluator(adapter(page, { n: 'seven' })).check(c.subject, c.claim)).pass, false);
    // what an element holds is asked with a comparison word and a kind of value
    assert.equal(await holds('the 1st Cell contains a number'), true);
    assert.equal(await holds('the 2nd Cell contains a number'), true, 'some part of "12 items" is a number');
    assert.equal(await holds('the 3rd Cell contains a number'), false);
    assert.equal(await holds('the 3rd Cell contains a date'), true);
    assert.equal(await holds('the 4th Cell contains a number'), true, 'the signs around it are left off');
    assert.equal(await holds('the 1st Cell equals a number'), true, 'the whole of it');
    assert.equal(await holds('the 2nd Cell equals a number'), false);
    assert.equal(await holds('the 2nd Cell starts with a number'), true);
    assert.equal(await holds('the 2nd Cell ends with a number'), false);
    assert.equal(await holds('the 3rd Cell contains a number or a date'), true);
    assert.equal(await holds('the 3rd Cell does not contain a number'), true);
    assert.deepEqual(await find(page, 'Cell containing a number'), ['42', '12 items', '$1,234.50 total']);
    assert.deepEqual(await find(page, 'Cell equaling a number'), ['42']);
    // the other uses of is: a state, a value
    assert.equal(await holds('the 3rd Cell is checked'), true);
    assert.equal(await holds('the 1st Cell is "42"'), true);
    // the rules themselves
    assert.equal(isOf('1,234.5', 'number'), true);
    assert.equal(isOf('1,23', 'number'), true, 'a decimal comma');
    assert.equal(isOf('2026-02-30', 'date'), false, 'not a day that exists');
    assert.equal(isOf('12/10/2026', 'date'), true);
    assert.equal(isOf('#ff0000', 'color'), true);
    assert.equal(isOf('5 seconds', 'duration'), true);
    assert.deepEqual(kindsHeld('contains', 'wait 5 seconds then retry', 'duration'), ['5 seconds']);
    assert.throws(() => isOf('x', 'label'), /cannot be asked/);
  });
  test('what is said of a kind of value is asked of each value found', async () => {
    const page = tree({
      type: 'Page',
      kids: [
        { type: 'Cell', text: 'Total 5 items' },
        { type: 'Cell', text: 'from 3 to 12, due 2026-05-01' },
        { type: 'Cell', text: '3 hours' },
        { type: 'Cell', text: 'none' },
      ],
    });
    const all: [string, string[]][] = [
      ['Cell with a number that is greater than 4', ['Total 5 items', 'from 3 to 12, due 2026-05-01']],
      ['Cell with a number that is greater than 9', ['from 3 to 12, due 2026-05-01']],
      ['Cell with a number equaling 5', ['Total 5 items']],
      ['Cell containing a duration that is less than 2 hours', []],
      ['Cell containing a duration that is less than 4 hours', ['3 hours']],
      ['Cell containing a date that is before "2026-06-01"', ['from 3 to 12, due 2026-05-01']],
      ['Cell containing a date that is before "2026-04-01"', []],
      // Both of one value: 3 is one, 12 the other.
      ['Cell with a number that is greater than 5 and that is less than 9', []],
      ['Cell containing no duration', ['Total 5 items', 'from 3 to 12, due 2026-05-01', 'none']],
      ['Cell containing no number that is greater than 9', ['Total 5 items', '3 hours', 'none']],
    ];
    for (const [src, texts] of all) assert.deepEqual(await find(page, src), texts, src);
    const holds = async (src: string) => (await check(page, src)).pass;
    assert.equal(await holds('the 1st Cell contains a number that is greater than 9'), false);
    assert.equal(await holds('the 1st Cell contains a number that is greater than 4'), true);
    assert.equal(await holds('the 1st Cell contains no number'), false);
    assert.equal(await holds('the 4th Cell contains no number'), true);
    assert.equal(await holds('"12" is a number that is greater than 9'), true);
    assert.equal(await holds('"12" is a number that is greater than 15'), false);
    assert.equal(await holds('"soon" is a number that is greater than 15'), false);
  });
  test('a unit after a number: the units of a duration are its variants', async () => {
    const page = tree({
      type: 'Page',
      kids: [
        { type: 'Cell', text: '90 minutes' },
        { type: 'Cell', text: '3 hours' },
        { type: 'Cell', text: 'soon' },
      ],
    });
    const holds = async (src: string) => (await check(page, src)).pass;
    assert.equal(await holds('the 1st Cell duration is less than 2 hours'), true);
    assert.equal(await holds('the 2nd Cell duration is less than 2 hours'), false);
    assert.equal(await holds('the 2nd Cell duration is greater than 120 minutes'), true);
    assert.equal(
      await holds('the 1st Cell duration equals 5400 seconds'),
      true,
      'the same length of time, written another way',
    );
    assert.equal(
      await holds('the 1st Cell duration is greater than 1 hour'),
      true,
      'the singular is read too',
    );
    await assert.rejects(
      holds('the 3rd Cell duration is less than 2 hours'),
      /"soon" cannot be read as/,
      'not a duration: the comparison fails saying so',
    );
    assert.equal(await holds('the 1st Cell contains a duration'), true);
    assert.equal(await holds('the 3rd Cell contains a duration'), false);
    // A value filter in a description has no wording yet: the tree is written out.
    assert.deepEqual(
      (
        await find(
          page,
          T('Cell', {
            plural: true,
            vtype: 'duration',
            filters: [
              {
                kind: 'couple',
                word: 'less than',
                object: { kind: 'value', quote: 'number', text: '2', vtype: 'hours' },
              },
            ],
          }),
        )
      ).map(String),
      ['90 minutes'],
      'an amount of time, written as it came',
    );
    assert.equal(plainOf(convert(2, 'hours'), 'duration'), 7_200_000);
    assert.equal(plainOf(convert('250', 'milliseconds'), 'duration'), 250);
    assert.equal(plainOf('1.5 h', 'duration'), 5_400_000);
  });
  test('the strict form: every Cell is not checked (at least one, none checked)', async () => {
    assert.equal((await check(empty, 'every Row is not checked')).pass, false);
    assert.equal((await check(rows([undefined]), 'every Row is not checked')).pass, true);
  });
});

describe('quantifiers inside a chain', () => {
  const page = tree({
    type: 'Page',
    kids: [
      row(['a', ['checked']], ['b', ['checked']]),
      row(['c', ['checked']], 'd'),
      row('e', 'f'),
      { type: 'Row', text: 'empty' },
    ],
  });
  // The in-chain test (`Row with every Cell checked`) has no wording yet: the trees are written out.
  const rowWith = (quant: 'every' | 'any' | 'no', plural = false): Thing =>
    T('Row', {
      quant: 'every',
      filters: [
        {
          kind: 'couple',
          word: 'with',
          object: T('Cell', {
            quant,
            ...(plural ? { plural } : {}),
            test: { kind: 'state', state: 'checked' },
          }),
        },
      ],
    });
  test('Row with every Cell checked: at least one Cell, all checked', async () => {
    assert.deepEqual(await find(page, rowWith('every')), ['a b']);
  });
  test('Row with any Cell checked: at least one checked', async () => {
    assert.deepEqual(await find(page, rowWith('any')), ['a b', 'c d']);
  });
  test('Row with no Cells checked: zero checked, empty rows too', async () => {
    assert.deepEqual(await find(page, rowWith('no', true)), ['e f', 'empty']);
  });
  test('a state in front filters: a Row whose Cells are all checked is the Row with no unchecked Cell', async () => {
    // `every checked Cell`: the checked ones, every one of them (one at least), so a Row with any.
    assert.deepEqual(await find(page, 'every Row with every checked Cell'), ['a b', 'c d']);
    // All its Cells checked: none unchecked (a Row with no Cell too), or at least one and none unchecked.
    assert.deepEqual(await find(page, 'every Row with no unchecked Cell'), ['a b', 'empty']);
    assert.deepEqual(await find(page, 'every Row with at least 1 Cell and with no unchecked Cell'), ['a b']);
  });
  test('counts are taken after the filters', async () => {
    assert.deepEqual(await find(page, 'every Row with exactly 1 checked Cell'), ['c d']);
    assert.deepEqual(await find(page, 'every Row with exactly 2 Cells and with no unchecked Cell'), ['a b']);
    assert.deepEqual(await find(page, 'every Row with at least 1 checked Cell'), ['a b', 'c d']);
    assert.deepEqual(await find(page, 'every Row with fewer than 1 Cells'), ['empty']);
  });
  test('verify the Row with every Cell checked keeps the in-chain test', async () => {
    const the = { ...rowWith('every'), quant: undefined, article: 'the' };
    assert.equal((await check(page, { subject: the, claim: { kind: 'exists' } })).pass, true);
    const none = tree({ type: 'Page', kids: [row('x')] });
    assert.equal((await check(none, { subject: the, claim: { kind: 'exists' } })).pass, false);
  });
});

describe('positions', () => {
  const cells = tree({
    type: 'Page',
    kids: [row('1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16')],
  });
  test('ordinals filter first, then pick; #n picks first', async () => {
    const page = tree({ type: 'Page', kids: [row('A1', 'x', 'A2'), row('y', 'A3')] });
    assert.deepEqual(await find(page, 'the 2nd Cell containing "A"'), ['A2']);
    assert.deepEqual(await find(page, 'Cell #2 containing "A"'), []);
    assert.equal((await check(page, 'Cell #2 contains "A"')).pass, false);
  });
  test('ranges, from last, and reversed ranges', async () => {
    assert.deepEqual(await find(cells, 'the 1st to 3rd Cells'), ['1', '2', '3']);
    assert.deepEqual(await find(cells, 'the 2nd from last Cell'), ['15']);
    assert.deepEqual(await find(cells, 'the 3rd to 1st Cells'), ['3', '2', '1']);
    const warned: string[] = [];
    assert.deepEqual(
      pickPosition([1, 2, 3, 4, 5], { n: 4, to: { n: 3, fromEnd: true } }, (m) => warned.push(m)),
      [4, 3],
    );
    assert.equal(warned.length, 1);
  });
  test('a range wants as many as it says, and one that holds fewer is not there', async () => {
    const page = tree({ type: 'Page', kids: [row('a', 'b'), row('c')] });
    const ev = new Evaluator(adapter(page));
    const take = async (src: string) =>
      (await ev.targets(actionQuery(src).query)).items.map((x) => ('node' in x ? textOf(x.node) : x.value));
    assert.deepEqual(await take('the first 2 Cells'), ['a', 'b']);
    assert.deepEqual(await take('the last 3 Cells'), ['a', 'b', 'c']);
    // Counted from both ends, it says no number.
    assert.deepEqual(await take('the 2nd to last Cells'), ['b', 'c']);
    await assert.rejects(take('the first 4 Cells'), /the first 4 Cell: 3 found, and it needs 4/);
    await assert.rejects(take('the last 4 Cells'), /the last 4 Cell: 3 found, and it needs 4/);
    await assert.rejects(take('the 2nd to 5th Cells'), /Cell 2 to 5: 2 found, and it needs 4/);
    await assert.rejects(take('any Cell in the first 3 Rows'), /the first 3 Row: 2 found, and it needs 3/);
    const { pass, passed, members } = await check(page, 'the first 4 Cells exist');
    assert.deepEqual([pass, passed, members], [false, 3, 4]);
    assert.equal((await check(page, 'the first 3 Cells exist')).pass, true);
  });
  test('every Nth, from either end, counting restarting in a range', async () => {
    assert.deepEqual(await find(cells, 'every 2nd Cell'), ['2', '4', '6', '8', '10', '12', '14', '16']);
    assert.deepEqual(everyNth([1, 2, 3, 4, 5, 6], { n: 2, fromEnd: true }), [5, 3, 1]);
    assert.deepEqual(await find(cells, 'every 2nd Cell in the 3rd to last Cells'), [
      '4',
      '6',
      '8',
      '10',
      '12',
      '14',
      '16',
    ]);
    assert.deepEqual(await find(cells, 'every 4th Cell in the 5th to last Cells'), ['8', '12', '16']);
  });
  test('an ordinal inside a quantifier works per member', async () => {
    const page = tree({ type: 'Page', kids: [row('a', 'b'), row('c', 'd'), row('e')] });
    assert.deepEqual(await find(page, 'the 2nd Cell in any Row'), ['b', 'd']);
    assert.deepEqual(await find(page, 'the 2nd Cell in the Rows'), ['b']);
    assert.deepEqual(await find(page, 'Cell #1 in every Row'), ['a', 'c', 'e']);
    assert.deepEqual(await find(page, 'the 1st /\\w/ Match in every Row'), ['a', 'c', 'e']);
  });
  test('what is said of one in every one of several is said of each', async () => {
    const page = tree({
      type: 'Page',
      kids: [
        { type: 'Table', kids: [row(['A 5', ['checked']]), row('B 6')] },
        { type: 'Table', kids: [row(['C 7', ['checked']], 'more')] },
      ],
    });
    const holds = async (src: string) => {
      const { pass, passed, members } = await check(page, src);
      return `${pass ? 'holds' : 'fails'}: ${passed} of ${members}`;
    };
    for (const [line, says] of [
      ['the 1st Cell in every Row contains "A"', 'fails: 1 of 3'],
      ['the 1st Cell in every Row does not contain "A"', 'fails: 2 of 3'],
      ['the 1st Cell in every Row contains ("A" or "B" or "C")', 'holds: 3 of 3'],
      ['the 1st Cell in every Row is checked', 'fails: 2 of 3'],
      ['the last Cell of every Row is checked', 'fails: 1 of 3'],
      ['Cell #1 in every Row is checked', 'fails: 2 of 3'],
      ['the 1st number in every Row equals 5', 'fails: 1 of 3'],
      ['the 1st number in every Row is greater than 4', 'holds: 3 of 3'],
      ['"A 5" equals the 1st Cell text in every Row', 'fails: 0 of 1'],
      ['"A 5" does not equal the 1st Cell text in every Row', 'fails: 0 of 1'],
      ['"D 8" does not equal the 1st Cell text in every Row', 'holds: 1 of 1'],
      // One in each of those that are one in each themselves.
      ['the 1st Cell in the 1st Row in every Table is checked', 'holds: 2 of 2'],
      ['the 1st Cell in the last Row in every Table is checked', 'fails: 1 of 2'],
      // One is enough where the line says so.
      ['the 1st Cell in any Row contains "A"', 'holds: 1 of 3'],
      ['any 1st Cell in every Row contains "A"', 'holds: 1 of 3'],
      // One that has none there is one of which it is not so, unless it is that none is there or shows.
      ['the 2nd Cell in every Row exists', 'fails: 1 of 3'],
      ['the 2nd Cell in every Row contains "more"', 'fails: 1 of 3'],
      ['the 9th Cell in every Row does not exist', 'holds: 0 of 0'],
      ['the 1st Cell in every Row exists', 'holds: 3 of 3'],
    ])
      assert.equal(await holds(line), says, line);
    assert.match(
      (await check(page, 'the 2nd Cell in every Row contains "more"')).because!,
      /one Row has no Cell at that position/,
    );
  });
});

describe('values, value types and relations', () => {
  const page = tree({
    type: 'Page',
    kids: [
      { type: 'Heading', text: 'Billing' },
      { type: 'Paragraph', text: 'p1' },
      { type: 'Heading', text: 'Shipping' },
      { type: 'Paragraph', text: 'p2' },
      row('5', '7'),
    ],
  });
  test('after, between', async () => {
    assert.deepEqual(await find(page, 'every Paragraph after the "Shipping" Heading'), ['p2']);
    assert.deepEqual(
      await find(page, 'every Paragraph between the "Billing" Heading and the "Shipping" Heading'),
      ['p1'],
    );
  });
  test('count and matches', async () => {
    assert.deepEqual(await find(page, `Cells' count`), [2]);
    assert.deepEqual(await find(page, `(the Cells containing "5")'s count`), [1]);
    assert.deepEqual(await find(page, 'every /\\d/ Match in "order 123"'), ['1', '2', '3']);
    assert.deepEqual(await find(page, 'the first /\\d/ Match in "order 123"'), ['1']);
    assert.equal((await check(page, `Cells' count equals 2`)).pass, true);
    assert.equal((await check(page, 'the 2nd Cell number is greater than 6')).pass, true);
  });
  test('value lists: the last joining word decides', async () => {
    assert.equal((await check(page, 'the "Billing" Heading equals "x" or "Billing" or "y"')).pass, true);
    assert.equal((await check(page, 'the 1st Paragraph contains "p" and "1"')).pass, true);
  });
  test('values with states, through the data hook', async () => {
    const ev = new Evaluator(adapter([], { name: '  ' }));
    const c = parseCheck('{{name}} is blank', P);
    assert.equal((await ev.check(c.subject, c.claim)).pass, true);
  });
});

// ---------- sentences ----------

describe('loops, waits and limits', () => {
  test('one quantified slot per step', () => {
    const q = (s: string) => parseQuery(s, P).query as Operand;
    assert.throws(() => checkQuantifiedSlots([q('every Card'), q('every Panel')], 'drag'), /two slots/);
    checkQuantifiedSlots([q('every Card'), q('the "Archive" Panel')], 'drag');
    checkQuantifiedSlots([q('every Card'), q('every Panel')], 'drag', true);
  });
});

test('a search skips a blank value quietly and an unreadable one with a warning; nothing comparable fails the step', async () => {
  const page = (texts: string[]) =>
    tree({ type: 'Page', kids: texts.map((text) => ({ type: 'Cell', text })) });
  const over5 = T('Cell', {
    plural: true,
    vtype: 'number',
    filters: [
      { kind: 'couple', word: 'greater than', object: { kind: 'value', quote: 'number', text: '5' } },
    ],
  });
  const warned: string[] = [];
  const ev = (all: N[]) => new Evaluator(adapter(all), { warn: (m: string) => warned.push(m) });
  const found = await ev(page(['12', 'N/A', '', '-', 'abc', '3', '40'])).set(over5);
  assert.deepEqual(
    found.map((x) => ('node' in x ? textOf(x.node) : x.value)),
    [12, 40],
    'read as numbers',
  );
  assert.equal(warned.length, 1, 'the blanks are quiet; abc is not');
  assert.match(warned[0], /left out: .*"abc"/);
  await assert.rejects(ev(page(['N/A', 'abc'])).set(over5), /none of the 2 could be compared: .*"abc"/);
  await assert.rejects(
    ev(page(['N/A', 'null'])).set(over5),
    /none of the 2 could be compared: "N\/A" is blank/,
  );
});

test('a row none of whose cells could be compared is left out, and the search goes on', async () => {
  const warned: string[] = [];
  const priced = tree({
    type: 'Page',
    kids: [row('Ada', '$40'), row('Bo', 'call us'), row('Cy', 'N/A'), row('Di', '$1,234.50')],
  });
  // Each row's own Cells are asked: its name has no order either, so a row of none is one left out.
  const ev = () => new Evaluator(adapter(priced), { warn: (m) => warned.push(m) });
  const rows = async (src: string) =>
    (await ev().set(parseQuery(src, P).query)).map((x) => ('node' in x ? textOf(x.node) : x.value));
  assert.deepEqual(await rows('the Rows with a Cell that is greater than "$50"'), ['Di $1,234.50']);
  assert.ok(
    warned.some((m) => /^left out: .*"call us" has none/.test(m)),
    warned.join('\n'),
  );
  assert.ok(
    !warned.some((m) => /none of the \d+ could be compared/.test(m)),
    'each said once, by what it is',
  );
  const c = parseCheck('no Row with a Cell that is greater than "$2,000.00" is present', P);
  assert.equal((await ev().check(c.subject, c.claim)).pass, true);
  // Where no row at all could be compared, the search itself cannot be told; a row with no Cell to
  // compare (the header) is no answer.
  const none = tree({
    type: 'Page',
    kids: [{ type: 'Row', text: 'Name' }, row('Ada', 'free'), row('Bo', 'call us')],
  });
  await assert.rejects(
    find(none, 'the Rows with a Cell that is greater than "$50"'),
    /^PbError: none of the 2 could be compared: "greater than" compares values .*"Ada" has none$/,
  );
});

test('is with a number or a named type: none of it answers no, an if takes its else, one that could be two stops', async () => {
  const words = tree({ type: 'Page', kids: [row('Ada', '5', 'hello', '', '$5.00')] });
  const holds = async (src: string, page = words) => (await check(page, src)).pass;
  assert.equal(await holds('the 3rd Cell is 5'), false);
  assert.equal(await holds('the 3rd Cell is not 5'), true);
  assert.equal(await holds('the 4th Cell is not 5'), true, 'an empty one');
  assert.equal(await holds('the 5th Cell is 5'), true, 'in the main unit of money');
  assert.equal(await holds('the 5th Cell is not 5'), false);
  assert.equal(await holds('no Cell is 7'), true);
  assert.equal(await holds('some Cells are 5'), true);
  assert.equal(await holds('no Row with a Cell that is 41 is present'), true);
  assert.deepEqual(await find(words, 'the Cells that are 5'), ['5', '$5.00']);
  assert.deepEqual(await find(words, 'the Cells that are not 5'), ['Ada', 'hello', '']);
  // A type named after the thing asks the same.
  assert.equal(await holds('the 3rd Cell money is "$5"'), false);
  assert.equal(await holds('the 3rd Cell money is not "$5"'), true);
  assert.equal(await holds('every Cell money is "$5"'), false);
  assert.equal(await holds('the 3rd Cell date is "2026-12-24" or is "2026-12-25"'), false);
  assert.match(
    (await check(words, 'the 3rd Cell money is 5')).because ?? '',
    /"hello" cannot be read as money/,
  );
  assert.match((await check(words, 'the 1st Cell is 5')).because ?? '', /"Ada" cannot be read as number/);
  assert.equal((await check(words, 'the 2nd Cell is 6')).because, undefined);
  await assert.rejects(holds('the 3rd Cell money is greater than "$5"'), /"hello" cannot be read as money/);
  await assert.rejects(holds('the 3rd Cell is greater than 5'), /has none/);
  // What the line writes has to be of the type: that is no answer about the page.
  await assert.rejects(holds('the 2nd Cell money is "soon"'), /"soon" cannot be read as money/);
  const two = tree({ type: 'Page', kids: [row('1,234', '12/10/2026')] });
  for (const src of [
    'the 1st Cell is 1234',
    'the 1st Cell is not 1234',
    'the 2nd Cell date is not "2026-12-10"',
  ])
    await assert.rejects(holds(src, two), /it could be/, src);
  // An amount in euros held against a bare number, with its type named and without.
  const euros = tree({ type: 'Page', kids: [row('1.234,50 €')] });
  assert.equal(await holds('the 1st Cell money is "1234.5"', euros), true);
  assert.equal(await holds('the 1st Cell money is greater than 1000', euros), true);
});

test('a type after a filter`s value belongs to that value, and a thing is in a thing', async () => {
  const page = tree({ type: 'Page', kids: [row('save me', 'soon', '2026-12-10')] });
  assert.deepEqual(await find(page, 'the Cells containing "SAVE ME" lowercase'), ['save me']);
  await assert.rejects(find(page, 'the Cells containing "soon" date'), /"soon" cannot be read as date/);
  assert.throws(() => bindLine('save every Cell in the "Orders" Table number as "m"', engine), {
    message: /^nothing is in the number of a thing/,
  });
  assert.throws(() => bindLine('ensure the "Pay" Button is below the "Total" Text money', engine), {
    message: /"money" cannot stand here/,
  });
  for (const line of [
    'save every Cell number in the "Orders" Table as "m"',
    'save every email in the "Contact" Cell text as "m"',
    'ensure the "Due" Text date is after the "Start" Text date',
  ])
    bindLine(line, engine);
});

test('a bare number too long to hold is refused as the line is read, and one with a point says how it is written', () => {
  for (const line of [
    'ensure the "Order" Textbox is 90071992547409931',
    'click the Row with a Cell that is 90071992547409931',
  ])
    assert.throws(() => bindLine(line, engine), {
      message: /"90071992547409931" cannot be read as number: it has more digits than a number holds/,
    });
  bindLine('enter 90071992547409931 into the "Order" Textbox', engine);
  const refusal = (line: string) => {
    try {
      bindLine(line, engine);
    } catch (e) {
      return e as PbError & { candidates?: string[] };
    }
    throw new Error(`${line} reads`);
  };
  const line = refusal('ensure the "Rate" Text is less than 6.5');
  assert.match(line.message, /a number with a decimal point goes in quotes \("6\.5" number/);
  assert.deepEqual(line.candidates, ['ensure the "Rate" Text is less than "6.5" number']);
  assert.deepEqual(refusal('ensure the "Disk" Text size is 1.5 MB').candidates, [
    'ensure the "Disk" Text size is "1.5 MB"',
  ]);
  assert.match(refusal('ensure the "Version" Text is 1.2.3').message, /1\.2\.3 goes in quotes \("1\.2\.3"\)/);
  // One below zero too, whole or not.
  const below = refusal('ensure the "Balance" Text is -5');
  assert.match(below.message, /a number with a minus sign goes in quotes \("-5" number/);
  assert.deepEqual(below.candidates, ['ensure the "Balance" Text is "-5" number']);
  bindLine(below.candidates[0], engine);
});

test('a claim about it is asked of each it stands for, and of one that is gone as of a thing that is not there', async () => {
  const buttons = ['Keep', 'Kin', 'Stay'].map(
    (text): N => ({ type: 'Button', text, states: ['visible', ...(text === 'Stay' ? [] : ['enabled'])] }),
  );
  const all = tree({ type: 'Main', kids: buttons });
  /** Whether a claim holds with it as the first `n` of the buttons, and so many gone. */
  const holds = async (src: string, n: number, gone = 0) => {
    const { subject, claim } = parseCheck(src, P);
    const on = {
      ...adapter(all),
      read: async (x: N) => x.text,
      it: () => buttons.slice(0, n),
      gone: () => gone,
    };
    const unseen = (state: string) => state === 'hidden' || state === 'not visible';
    return new Evaluator(on, { unseen }).check(subject, claim);
  };
  const EACH = [
    'they are enabled and visible',
    'they start with "K"',
    'it starts with "K"',
    'it is not "Stay"',
    'its label starts with "K"',
    'their labels start with "K"',
    'all of them start with "K"',
    'they are not the "Stay" Button',
  ];
  for (const src of EACH) {
    assert.equal((await holds(src, 2)).pass, true, `${src}, of two`);
    assert.equal((await holds(src, 3)).pass, false, `${src}, with one that is not so`);
    const one = await holds(src, 2, 1);
    assert.equal(one.pass, false, `${src}, with one gone`);
    assert.deepEqual(
      [one.passed, one.members, one.because],
      [2, 3, '1 of them is gone or out of sight'],
      src,
    );
    const none = await holds(src, 0, 1);
    assert.deepEqual([none.pass, none.because], [false, 'it was removed'], `${src}, gone`);
  }
  // That it is not there, or does not show, is so of one that is gone, whatever else is said is not.
  const GONE: [src: string, there: number, gone: number, pass: boolean][] = [
    ['they are not visible', 0, 2, true],
    ['they are not visible', 1, 1, false],
    ['they are hidden and enabled', 0, 1, false],
    ['they are hidden or enabled', 1, 1, true],
    ['they are hidden and are not visible', 0, 1, true],
    ['they are not (visible or enabled)', 0, 1, false],
    ['they do not exist', 0, 2, true],
    ['they do not exist', 1, 1, false],
    ['they exist', 1, 1, false],
    ['they exist', 2, 0, true],
    ['none of them is visible', 0, 2, true],
    ['none of them is visible', 1, 1, false],
    ['any of them is not visible', 2, 1, true],
    ['any of them is visible', 1, 1, true],
    ['exactly 1 of them is not visible', 2, 1, true],
    ['exactly 2 of them are visible', 2, 1, true],
    ['exactly 2 of them are visible', 1, 1, false],
    ['their count is 1', 1, 1, true],
    ['them containing "K" are visible', 1, 1, true],
    ['it and the "Stay" Button are visible', 1, 1, false],
    ['it or the "Stay" Button is visible', 0, 1, true],
  ];
  for (const [src, there, gone, pass] of GONE)
    assert.equal((await holds(src, there, gone)).pass, pass, `${src}, with ${there} there and ${gone} gone`);
  // Why it does not hold is not that one is gone where the others hold too many times.
  assert.equal((await holds('none of them is visible', 1, 1)).because, undefined);
  // Read for something else than a check, one that is gone is told as that.
  const { subject } = parseCheck('its label is "Keep"', P);
  const lost = new Evaluator({ ...adapter(all), it: () => [], gone: () => 1 });
  await assert.rejects(lost.set(subject), /it was removed/);
});

test('each of a list is asked by itself, so one that is not there is not left out', async () => {
  const states = ['visible', 'enabled'];
  const all = tree({
    type: 'Main',
    kids: ['Keep', 'Stay', 'Stay'].map((text): N => ({ type: 'Button', text, states })),
  });
  const on = new Evaluator(adapter(all), { unseen: (state) => state === 'not visible' });
  const ask = (src: string) => {
    const { subject, claim } = parseCheck(src, P);
    return on.check(subject, claim);
  };
  const lost = await ask('the "Keep" Button and the "Nope" Button are enabled and visible');
  assert.deepEqual([lost.pass, lost.because], [false, 'no Button "Nope" was found']);
  assert.equal((await ask('the "Keep" Button or the "Nope" Button is enabled and visible')).pass, true);
  assert.equal((await ask('no "Nope" Button and the "Keep" Button are enabled and visible')).pass, true);
  assert.equal((await ask('the "Nope" Button and the "Gone" Button are not visible')).pass, true);
  assert.equal((await ask('the "Keep" Button and the "Nope" Button are not visible')).pass, false);
  // `the` is one there too.
  await assert.rejects(
    ask('the "Keep" Button and the "Stay" Button are enabled and visible'),
    /2 elements match Button "Stay"/,
  );
});
