import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  convert,
  durationOf,
  holdsKind,
  isOfValueType,
  defineDefinition,
  resetDefinitions,
  actionQuery,
  type Adapter,
  checkItReach,
  checkQuantifiedSlots,
  closest,
  defineWord,
  Evaluator,
  everyNth,
  formFor,
  formOf,
  noAction,
  normaliseCheck,
  normaliseQuery,
  normaliseSentence,
  type Operand,
  parseCheck,
  parseLoopHead,
  parseQuery,
  parseWaitUntil,
  pickPosition,
  pluralOf,
  QUANTITY,
  resetWords,
  singularOf,
  splitLimits,
  type Thing,
  typesFrom,
  valueState,
  verbForms,
  writeCheck,
  writeLoopHead,
  writeOperand,
} from './index.ts';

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
    async relate(n, word, o) {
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

const TYPES = typesFrom([
  'Row',
  'Cell',
  'Button',
  'Checkbox',
  'Link',
  'Table',
  'Dialog',
  'Panel',
  'Card',
  'Heading',
  'Paragraph',
  'Textbox',
  'Column Header Cell',
  'Column',
  'Box',
  'Label',
  'Element',
]);
const P = { types: TYPES };

const row = (...cells: (string | [string, string[]])[]): N => ({
  type: 'Row',
  kids: cells.map((c) =>
    typeof c === 'string' ? { type: 'Cell', text: c } : { type: 'Cell', text: c[0], states: c[1] },
  ),
});

async function check(all: N[], src: string, opts = {}) {
  const c = parseCheck(src, P);
  return new Evaluator(adapter(all), opts).check(c.subject, c.claim);
}

async function find(all: N[], src: string) {
  const { query } = parseQuery(src, P);
  const items = await new Evaluator(adapter(all)).set(query);
  return items.map((x) => ('node' in x ? textOf(x.node) : x.value));
}

// ---------- word forms (batch 20, G169) ----------

describe('word forms from the dictionary', () => {
  test('plurals: irregular from the list, the rest by rule and marked unsure', () => {
    assert.deepEqual(pluralOf('Child'), { word: 'Children' });
    assert.deepEqual(pluralOf('Checkbox'), { word: 'Checkboxes' });
    assert.deepEqual(pluralOf('Column Header Cell'), { word: 'Column Header Cells' });
    assert.deepEqual(pluralOf('Gizmo'), { word: 'Gizmos', unsure: true });
    assert.deepEqual(pluralOf('Case ID'), { word: 'Case IDs' });
    assert.equal(singularOf('Children')?.word, 'Child');
    assert.equal(singularOf('Rows')?.word, 'Row');
    assert.equal(singularOf('Loading'), undefined);
    assert.equal(singularOf('Box'), undefined);
  });
  test('verbs looked up exactly: hoping is hope, hopping is hop', () => {
    assert.deepEqual(formOf('hoping'), { base: 'hope', form: 'ing' });
    assert.deepEqual(formOf('hopping'), { base: 'hop', form: 'ing' });
    assert.deepEqual(formOf('overlaps'), { base: 'overlap', form: 's' });
    assert.equal(verbForms('equal').ing, 'equaling');
    assert.equal(verbForms('start with').s, 'starts with');
    assert.equal(verbForms('wibble').unsure, true);
  });
  test('spell check gives the closest known word', () => {
    assert.equal(closest('Chekbox', ['Checkbox', 'Button']), 'Checkbox');
    assert.equal(closest('Zebra', ['Checkbox', 'Button']), undefined);
  });
  test('every query word has a filter form and a claim form (batch 20)', () => {
    assert.equal(formFor('contain', 'filter'), 'containing');
    assert.equal(formFor('contain', 'claim'), 'contains');
    assert.equal(formFor('contain', 'claim', true), 'contain');
    assert.equal(formFor('near', 'claim'), 'is near');
    assert.equal(formFor('with', 'claim'), 'has');
    assert.equal(formFor('checked', 'claim', true), 'are checked');
    assert.equal(formFor('equal', 'filter'), 'equaling');
    assert.equal(formFor('before', 'claim'), 'is before');
  });
  test('a project word: forms filled in, clashes refused', () => {
    try {
      const w = defineWord({ kind: 'coupling', word: 'abutting' });
      assert.equal(typeof w === 'object' && w.claim[0], 'abuts');
      assert.throws(() => defineWord({ kind: 'coupling', word: 'contains' }), /already a word/);
      assert.throws(() => defineWord({ kind: 'value type', word: 'Phone' }), /lowercase/);
      defineWord({ kind: 'value type', word: 'phone-number' });
    } finally {
      resetWords();
    }
  });
});

// ---------- the parser and writer (G167, G168, G173 to G176) ----------

describe('Queries: reading and writing back', () => {
  const round = (src: string, want = src) => assert.equal(normaliseQuery(src, P).text, want);
  test('names, counts and picks never mix (batch 18, 19)', () => {
    round('the "Save" Button');
    round('Row #2');
    round('the 2nd Row containing a "Save" Button');
    const q = parseQuery('Row with 3 Cells', P).query as Thing;
    assert.equal(q.filters[0].kind === 'couple' && (q.filters[0].object as Thing).count?.n, 3);
    round('Row with at least 2 checked Cells');
    round('Row with more than 1 Cells', 'Row with more than 1 Cell');
  });
  test('ordinals, from last, ranges, every Nth (batch 18, 27)', () => {
    round('the 2nd from last Row');
    round('the 1st to 3rd Rows');
    round('the 3rd to 2nd from last Rows');
    round('every 2nd Cell');
    round('every 2nd from last Cell');
    assert.throws(() => parseQuery('the 2nd Row #3', P), /inside an ordinal/);
  });
  test('the -ing form filters, nearest attachment, and climbing back (batch 19)', () => {
    const q = parseQuery('Row containing a Cell containing a Link', P).query as Thing;
    assert.equal(q.filters.length, 1);
    const cell = (q.filters[0] as { object: Thing }).object;
    assert.equal(cell.type, 'Cell');
    assert.equal(cell.filters.length, 1);
    const both = parseQuery('a Row containing a Cell and containing a Link', P).query as Thing;
    assert.equal(both.filters.length, 2, 'and climbs back to the Row');
    round('Row equaling "x"');
  });
  test('`that` goes only with is <state>, is a <type>, has a value (2026-12-12 03:15)', () => {
    for (const s of [
      'the Row that' + ' contains "A"',
      'the Row that' + ' is containing "A"',
      'the Row that' + ' "A"',
    ])
      assert.throws(() => parseQuery(s, P), s);
    round('Checkbox #2 that is checked');
    const front = normaliseQuery('the Checkbox that is checked', P);
    assert.ok(front.hints.some((h) => /in front/.test(h.to)));
  });
  test('quantifiers: one form each; all and none of read as every and no with a hint (batch 25)', () => {
    round('every Row');
    round('Row with every Cell checked');
    round('Row with no Cells checked');
    round('Row with any Cell checked');
    const all = normaliseQuery('all Rows', P);
    assert.equal(all.text, 'every Row');
    assert.equal(all.hints[0].to, 'every');
    assert.equal(normaliseQuery('none of the Cells', P).text, 'no Cells');
  });
  test('value types read their left side, and the of form (batch 18)', () => {
    round('Cells count');
    round('the Rows count');
    round('(the Cells containing "5") count');
    round('the /\\d+/ matches in "order 123"');
    round('the /\\d+/ match in "order 123"');
    round('/\\d+/ matches in "order 123"');
    // <value type> of is dropped (locked 2026-12-12 01:45).
    for (const x of ['count of Rows', 'matches of /x/ in "y"', 'label of the Button'])
      assert.throws(() => parseQuery(x, P), x);
    round('"5" number');
    round('{{total}} number');
    assert.throws(() => parseQuery('the button', P), /lowercase/);
  });
  test('type names: longest known wins, case-sensitive (G161)', () => {
    const q = parseQuery('the Column Header Cell', P).query as Thing;
    assert.equal(q.type, 'Column Header Cell');
    const u = parseQuery('the Column_Header_Cell', P).query as Thing;
    assert.equal(u.type, 'Column Header Cell');
  });
  test('negation flips the next filter; without is not with', () => {
    round('Row not containing "x"');
    const w = normaliseQuery('Row without a Link', P);
    assert.equal(w.text, 'Row not with a Link');
    assert.throws(() => parseQuery('Row whose Cell is red', P), /whose/);
  });
  test('between, before, after (batch 27)', () => {
    round('Paragraph after the "Billing" Heading');
    round('Paragraph between the "A" Heading and the "B" Heading');
  });
});

describe('the claim slot (batch 24, judgment call 4)', () => {
  test('a claim written is the claim', () => {
    const c = parseCheck('Row #3 contains "Done"', P);
    assert.equal(c.claim.kind, 'couple');
    assert.equal(writeCheck(c), 'Row #3 contains "Done"');
  });
  test('the last piece at the subject level pops out', () => {
    const c = parseCheck('the Row containing "Done"', P);
    assert.equal(c.popped, 'filter');
    assert.equal(writeCheck(c), 'the Row contains "Done"');
    const s = parseCheck('Checkbox #2 that is checked', P);
    assert.equal(writeCheck(s), 'Checkbox #2 is checked');
  });
  test('never from inside a coupling word object: the in-chain test stays', () => {
    const c = parseCheck('the Row with every Cell checked', P);
    assert.equal(c.claim.kind, 'couple');
    assert.equal(writeCheck(c), 'the Row has every Cell checked');
    const lone = parseCheck('the "Save" Button', P);
    assert.equal(lone.claim.kind, 'exists');
  });
  test('claims agree with the subject (batch 20)', () => {
    assert.equal(writeCheck(parseCheck('the Rows are checked', P)), 'the Rows are checked');
    assert.equal(writeCheck(parseCheck('every Row is checked', P)), 'every Row is checked');
    assert.equal(writeCheck(parseCheck('no Cell is red', P)), 'no Cell is red');
    assert.equal(writeCheck(parseCheck('the Row does not contain "x"', P)), 'the Row does not contain "x"');
    assert.equal(writeCheck(parseCheck('the Box is near the Label', P)), 'the Box is near the Label');
    assert.equal(writeCheck(parseCheck('the Row has 3 Cells', P)), 'the Row has 3 Cells');
  });
  test('is with a value is a comparison word of its own (held 2026-12-11 10:06; batch 17 rewrote it to equals)', () => {
    const c = parseCheck('the Textbox is "Ada"', P);
    assert.equal(writeCheck(c), 'the Textbox is "Ada"', 'kept as written');
    assert.equal(c.hints.length, 0, 'no longer rewritten, so no hint');
    assert.equal(writeCheck(parseCheck('the Textbox is not "Ada"', P)), 'the Textbox is not "Ada"');
    assert.equal(
      normaliseCheck('the Row containing "A" is checked', P).text,
      'the Row containing "A" is checked',
    );
  });
  test('values take states too: empty and blank', () => {
    assert.equal(valueState('', 'empty'), true);
    assert.equal(valueState('  ', 'empty'), false);
    assert.equal(valueState('  ', 'blank'), true);
    const c = parseCheck('{{name}} is blank', P);
    assert.equal(c.subject.kind, 'value');
  });
});

// ---------- the worked examples (docs/research/quantifiers-worked-examples.md) ----------

describe('quantifiers: the worked table', () => {
  const rows = (states: (string | undefined)[]) =>
    tree({
      type: 'Page',
      kids: states.map((s, k) => ({ type: 'Row', text: `r${k}`, states: s ? [s] : [] })),
    });
  const empty = tree({ type: 'Page', kids: [] });
  const some = rows(['red', undefined]);
  const allRed = rows(['red', 'red']);
  const cases: [string, boolean, boolean, boolean][] = [
    ['every Row is red', false, false, true],
    ['any Row is red', false, true, true],
    ['no Row is red', true, false, false],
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
      (await check(empty, 'every Row is red', { emptyEvery: 'warn', warn: (m: string) => warned.push(m) }))
        .pass,
      true,
    );
    assert.equal(warned.length, 1);
    assert.equal((await check(empty, 'every Row is red', { emptyEvery: 'silent' })).pass, true);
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
  // The how-many words read one table (quantity.ts; held by Dan on 2026-12-11).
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
    assert.equal((await check(boxes, 'some Checkboxes are red')).pass, false);
    assert.equal((await check(empty, 'some Checkboxes are checked')).pass, false, 'on nothing it is false');
    const typed = parseCheck('any Checkbox is checked', P);
    assert.equal(typed.subject.kind === 'thing' && typed.subject.quant, 'some');
    assert.equal(typed.hints[0]?.to, 'some');
    assert.equal(writeCheck(parseCheck('some Checkboxes are checked', P)), 'some Checkboxes are checked');
    assert.throws(() => actionQuery('some Checkboxes', P), /does not say which to act on/);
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
    assert.equal((await check(boxes, '2 Checkboxes are checked')).pass, true, 'exactly 2 are checked');
    assert.equal((await check(boxes, '3 Checkboxes are checked')).pass, false);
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
    assert.equal(
      writeCheck(parseCheck('the only 3 Checkboxes are checked', P)),
      'the only 3 Checkboxes are checked',
    );
  });
  test('one table: a count where a word acts says how many to take', async () => {
    const boxes = tree({
      type: 'Page',
      kids: [
        { type: 'Checkbox', text: 'a' },
        { type: 'Checkbox', text: 'b', states: ['checked'] },
        { type: 'Checkbox', text: 'c', states: ['checked'] },
      ],
    });
    const ev = new Evaluator(adapter(boxes));
    const take = async (src: string) =>
      (await ev.targets(actionQuery(src, P).query)).items.map((x) =>
        'node' in x ? textOf(x.node) : x.value,
      );
    assert.deepEqual(await take('2 Checkboxes'), ['a', 'b'], 'a bare count: the first two');
    await assert.rejects(take('4 Checkboxes'), /3 found, and it needs 4/);
    assert.deepEqual(await take('at least 2 Checkboxes'), ['a', 'b', 'c'], 'all of them');
    await assert.rejects(take('at least 4 Checkboxes'), /needs 4/);
    assert.deepEqual(await take('at most 2 Checkboxes'), ['a', 'b']);
    assert.deepEqual(await take('at most 5 Checkboxes'), ['a', 'b', 'c']);
    assert.deepEqual(await take('fewer than 2 Checkboxes'), ['a']);
    assert.deepEqual(await take('more than 2 Checkboxes'), ['a', 'b', 'c']);
    await assert.rejects(take('more than 3 Checkboxes'), /needs 4/);
    assert.deepEqual(await take('the only 3 Checkboxes'), ['a', 'b', 'c']);
    await assert.rejects(take('the only 2 Checkboxes'), /"the only" says there are exactly 2/);
    assert.deepEqual(await take('the only "a" Checkbox'), ['a']);
    assert.deepEqual(await ev.targets(actionQuery('at most 2 red Checkboxes', P).query), {
      items: [],
      noAction: 'empty',
    });
  });
  test('one table: a count in a relation counts the members that pass its test', async () => {
    const all = tree({ type: 'Page', kids: [row('a', ['b', ['checked']], ['c', ['checked']]), row('d')] });
    assert.equal((await find(all, 'Row with 3 Cells')).length, 1);
    assert.equal((await find(all, 'Row with at least 1 Cell')).length, 2);
    assert.equal((await find(all, 'Row with the only 1 Cell')).length, 1);
    assert.equal((await find(all, 'Row with some checked Cells')).length, 1);
  });
  test('one table: a how-many word in front of a list (none of, 2 of, at least 2 of)', async () => {
    const page = tree({ type: 'Page', kids: [{ type: 'Paragraph', text: 'terms and privacy apply' }] });
    const holds = async (src: string) => (await check(page, src)).pass;
    assert.equal(await holds('the Paragraph contains none of "error" "failed"'), true);
    assert.equal(await holds('the Paragraph contains none of "error" "terms"'), false);
    assert.equal(await holds('the Paragraph contains 2 of "terms" "privacy" "cookies"'), true);
    assert.equal(await holds('the Paragraph contains 3 of "terms" "privacy" "cookies"'), false);
    assert.equal(await holds('the Paragraph contains at least 2 of "terms" "privacy" "cookies"'), true);
    assert.equal(await holds('the Paragraph contains at most 1 of "terms" "privacy" "cookies"'), false);
    assert.equal(await holds('the Paragraph contains fewer than 3 of "terms" "privacy" "cookies"'), true);
    // The joiners are the same table: and is every one, or is at least one.
    assert.equal(await holds('the Paragraph contains "terms" and "privacy"'), true);
    assert.equal(await holds('the Paragraph contains "terms" and "cookies"'), false);
    assert.equal(await holds('the Paragraph contains "cookies" or "privacy"'), true);
    for (const src of [
      'the Paragraph contains none of "error" "failed"',
      'the Paragraph contains 2 of "terms" "privacy" "cookies"',
      'the Paragraph contains at least 2 of "terms" "privacy" "cookies"',
    ])
      assert.equal(writeCheck(parseCheck(src, P)), src, 'written back as read');
    assert.equal(
      (await find(page, 'Paragraph containing none of "error" "failed"')).length,
      1,
      'as a filter too',
    );
    assert.equal((await find(page, 'Paragraph containing 2 of "terms" "error" "failed"')).length, 0);
  });
  test('is: with a value, is the (the same element), is a as a filter (held 2026-12-11 10:06, 10:49)', async () => {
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
    defineDefinition(
      'coupling',
      'is',
      (have, want) => String(have).toLowerCase() === String(want).toLowerCase(),
    );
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
    assert.equal(
      writeCheck(parseCheck('the Row containing "Closed" is the 2nd checked Row', P)),
      'the Row containing "Closed" is the 2nd checked Row',
    );
    // is a <Type> as a filter: a type check, nothing is searched for.
    assert.deepEqual(await find(page, 'Row containing "Open" and that is a Row'), ['Open']);
    assert.deepEqual(await find(page, 'Row that is not a Cell'), ['Open', 'Closed']);
    assert.deepEqual(await find(page, 'Cell that is a Row'), []);
    assert.equal(
      writeOperand(parseQuery('the Element containing "Open" and that is a Row', P).query),
      'the Element containing "Open" and that is a Row',
    );
  });
  test('where the identifier is the long form of the text in front of a type (locked 2026-12-12 01:45)', async () => {
    const page = tree({
      type: 'Page',
      kids: [
        { type: 'Textbox', text: 'Name' },
        { type: 'Textbox', text: 'Email' },
        { type: 'Button', text: 'Name' },
      ],
    });
    assert.deepEqual(await find(page, 'Textbox where the identifier is "Name"'), ['Name']);
    assert.deepEqual(await find(page, '"Name" Textbox'), ['Name']);
    assert.deepEqual(await find(page, 'Textbox where the identifier is "Name" or "Email"'), [
      'Name',
      'Email',
    ]);
    assert.deepEqual(await find(page, 'Textbox where the identifier is not "Name"'), ['Email']);
    assert.equal(
      (await check(page, 'the 1st Textbox is the Textbox where the identifier is "Name"')).pass,
      true,
    );
    assert.equal(
      (await check(page, 'the 2nd Textbox is the Textbox where the identifier is "Name"')).pass,
      false,
    );
    assert.equal((await check(page, 'the 2nd Textbox is not the "Name" Textbox')).pass, true);
    for (const s of [
      'the Textbox where the identifier is "Name"',
      'the Textbox where the identifier contains "Nam"',
      'the Textbox where the label is "name" ignoring case',
      'the Textbox where the label starts with "Na" and where the identifier is "Name"',
      'the Textbox where the label is not "Name"',
      'the Textbox where the label does not contain "Na"',
      'the Textbox where the label equals "Name"',
      'the /^Na/ Textbox',
    ])
      assert.equal(writeOperand(parseQuery(s, P).query), s);
    for (const s of [
      'the Textbox label is "Name"',
      'the Textbox where the label is "Name" is visible',
      'the Textbox where the label contains /^N/ exists',
    ])
      assert.equal(writeCheck(parseCheck(s, P)), s);
    // with only relates things; has the <part> and that are not forms (locked 2026-12-12 01:45).
    for (const s of ['the Textbox with' + ' the label "Name"', 'the Textbox which' + ' is checked'])
      assert.throws(() => parseQuery(s, P), s);
    assert.throws(() => parseCheck('the Textbox has the label "Name"', P));
    assert.throws(() => parseQuery('the Textbox where the label "Name"', P), /needs a comparison|compares/);
    // labelled is not a word of the grammar any more (Dan, 23:11).
    assert.throws(() => parseQuery('the Textbox labelled "Name"', P));
  });
  test('is asserts a value, a state, or the type of its owner; a comparison word takes a kind of value (Dan, 2026-12-11 22:06, 22:09)', async () => {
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
    // is a <type> asks the owner itself: an element is of an element type, never of a value type
    assert.equal(await holds('the 1st Cell is a Cell'), true);
    assert.equal(await holds('the 1st Cell is a number'), false, 'a Cell is not a number');
    assert.equal(await holds('the 1st Cell is not a number'), true);
    assert.deepEqual(await find(page, 'Cell that is a number'), []);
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
    for (const src of [
      'the Cell contains a number',
      'the Cell contains a number or a date',
      'the Cell content is not an integer',
    ])
      assert.equal(writeCheck(parseCheck(src, P)), src, 'written back as read');
    // the rules themselves
    assert.equal(isOfValueType('1,234.5', 'number'), true);
    assert.equal(isOfValueType('1,23', 'number'), false);
    assert.equal(isOfValueType('2026-02-30', 'date'), false, 'not a day that exists');
    assert.equal(isOfValueType('12/10/2026', 'date'), true);
    assert.equal(isOfValueType('#ff0000', 'color'), true);
    assert.equal(isOfValueType('5 seconds', 'duration'), true);
    assert.equal(holdsKind('contain', 'wait 5 seconds then retry', 'duration'), true);
    assert.throws(() => isOfValueType('x', 'label'), /cannot be asked/);
  });
  test('a unit after a number: the units of a duration are its variants (held 2026-12-11 09:30)', async () => {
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
    assert.equal(
      await holds('the 3rd Cell duration is less than 2 hours'),
      false,
      'not a duration: no comparison holds',
    );
    assert.equal(await holds('the 1st Cell contains a duration'), true);
    assert.equal(await holds('the 3rd Cell contains a duration'), false);
    assert.deepEqual(
      await find(page, 'Cell duration less than 2 hours'),
      [5_400_000],
      'read in milliseconds, its plain form',
    );
    assert.equal(convert(2, 'hours'), 7_200_000);
    assert.equal(convert('250', 'milliseconds'), 250);
    assert.equal(durationOf('1.5 h'), 5_400_000);
    assert.equal(
      writeCheck(parseCheck('the Cell duration is less than 2 hours', P)),
      'the Cell duration is less than 2 hours',
    );
  });
  test('one table: a loop takes what an action takes', () => {
    assert.deepEqual(parseLoopHead('for 3 Buttons'), { kind: 'for', need: 'count', what: '3 Buttons' });
    assert.deepEqual(parseLoopHead('for the only 3 Rows as "r"'), {
      kind: 'for',
      need: 'count',
      what: 'the only 3 Rows',
      as: 'r',
    });
    assert.equal(writeLoopHead(parseLoopHead('for at least 3 Rows')!), 'for at least 3 Rows');
    assert.equal(
      parseLoopHead('for some Rows'),
      undefined,
      'some is not a word for actions, so not for loops',
    );
    for (const q of QUANTITY) assert.equal(typeof q.holds(1, 1, 1), 'boolean', q.word);
  });
  test('the strict form: every Cell is not red (at least one, none red)', async () => {
    assert.equal((await check(empty, 'every Row is not red')).pass, false);
    assert.equal((await check(rows([undefined]), 'every Row is not red')).pass, true);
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
  test('Row with every Cell checked: at least one Cell, all checked', async () => {
    assert.deepEqual(await find(page, 'every Row with every Cell checked'), ['a b']);
  });
  test('Row with any Cell checked: at least one checked', async () => {
    assert.deepEqual(await find(page, 'every Row with any Cell checked'), ['a b', 'c d']);
  });
  test('Row with no Cells checked: zero checked, empty rows too', async () => {
    assert.deepEqual(await find(page, 'every Row with no Cells checked'), ['e f', 'empty']);
  });
  test('counts are taken after the filters (batch 26)', async () => {
    assert.deepEqual(await find(page, 'every Row with 1 checked Cell'), ['c d']);
    assert.deepEqual(await find(page, 'every Row with 2 Cells and no unchecked Cell'), ['a b']);
    assert.deepEqual(await find(page, 'every Row with at least 1 checked Cell'), ['a b', 'c d']);
    assert.deepEqual(await find(page, 'every Row with fewer than 1 Cells'), ['empty']);
  });
  test('verify the Row with every Cell checked keeps the in-chain test (judgment call 4)', async () => {
    assert.equal((await check(page, 'the Row with every Cell checked')).pass, true);
    const none = tree({ type: 'Page', kids: [row('x')] });
    assert.equal((await check(none, 'the Row with every Cell checked')).pass, false);
  });
});

describe('positions', () => {
  const cells = tree({
    type: 'Page',
    kids: [row('1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16')],
  });
  test('ordinals filter first, then pick; #n picks first (batch 19)', async () => {
    const page = tree({ type: 'Page', kids: [row('A1', 'x', 'A2'), row('y', 'A3')] });
    assert.deepEqual(await find(page, 'the 2nd Cell containing "A"'), ['A2']);
    assert.deepEqual(await find(page, 'Cell #2 containing "A"'), []);
    assert.equal((await check(page, 'Cell #2 contains "A"')).pass, false);
  });
  test('ranges, from last, and reversed ranges (batch 18)', async () => {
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
  test('every Nth, from either end, counting restarting in a range (batch 27)', async () => {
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
  test('an ordinal inside a quantifier works per member (batch 26)', async () => {
    const page = tree({ type: 'Page', kids: [row('a', 'b'), row('c', 'd'), row('e')] });
    assert.deepEqual(await find(page, 'the 2nd Cell in any Row'), ['b', 'd']);
    assert.deepEqual(await find(page, 'the 2nd Cell in the Rows'), ['b']);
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
  test('after, between (batch 27)', async () => {
    assert.deepEqual(await find(page, 'every Paragraph after the "Shipping" Heading'), ['p2']);
    assert.deepEqual(
      await find(page, 'every Paragraph between the "Billing" Heading and the "Shipping" Heading'),
      ['p1'],
    );
  });
  test('count and matches', async () => {
    assert.deepEqual(await find(page, 'Cells count'), [2]);
    assert.deepEqual(await find(page, '(the Cells containing "5") count'), [1]);
    assert.deepEqual(await find(page, 'the /\\d/ matches in "order 123"'), ['1', '2', '3']);
    assert.deepEqual(await find(page, 'the /\\d/ match in "order 123"'), ['1']);
    assert.equal((await check(page, 'Cells count equals 2')).pass, true);
    assert.equal((await check(page, 'the 2nd Cell number greater than 6')).pass, true);
  });
  test('value lists: the last joining word decides', async () => {
    assert.equal((await check(page, 'the "Billing" Heading equals "x" "Billing" or "y"')).pass, true);
    assert.equal((await check(page, 'the 1st Paragraph contains "p" and "1"')).pass, true);
  });
  test('values with states, through the data hook', async () => {
    const ev = new Evaluator(adapter([], { name: '  ' }));
    const c = parseCheck('{{name}} is blank', P);
    assert.equal((await ev.check(c.subject, c.claim)).pass, true);
  });
});

// ---------- sentences (G175, G177) ----------

describe('loops, waits and limits (batch 28)', () => {
  test('for every|any|no with an as name', () => {
    assert.deepEqual(parseLoopHead('for every Row containing a Link as "order"'), {
      kind: 'for',
      need: 'every',
      what: 'Row containing a Link',
      as: 'order',
    });
    assert.equal(parseLoopHead('for no Row')?.kind, 'for');
    const hints: { from: string }[] = [];
    assert.deepEqual(parseLoopHead('repeat for any "Order" Rows', hints as never), {
      kind: 'for',
      need: 'any',
      what: '"Order" Rows',
    });
    assert.equal(hints.length, 1);
  });
  test('repeat by times or a claim, with or limits', () => {
    assert.deepEqual(parseLoopHead('repeat 3 times'), { kind: 'times', times: '3' });
    assert.deepEqual(parseLoopHead('repeat {{n}} times'), { kind: 'times', times: '{{n}}' });
    assert.deepEqual(parseLoopHead('repeat Rows count times'), { kind: 'times', times: 'Rows count' });
    assert.throws(() => parseLoopHead('repeat 3 Rows times'), /repeat takes a number/);
    assert.throws(() => parseLoopHead('repeat 3 Rows'), /a number of times or a claim/);
    assert.deepEqual(parseLoopHead('repeat until the "Case ID" Text is visible or 3 minutes or 5 times'), {
      kind: 'until',
      claim: 'the "Case ID" Text is visible',
      limits: { ms: 180000, times: 5 },
    });
    assert.deepEqual(splitLimits('the "Done" Text or 20 seconds'), {
      claim: 'the "Done" Text',
      limits: { ms: 20000 },
    });
  });
  test('wait until a claim; the step wait stays itself', () => {
    assert.deepEqual(parseWaitUntil('wait until the Dialog is visible or 10 seconds'), {
      claim: 'the Dialog is visible',
      limits: { ms: 10000 },
    });
    assert.equal(parseWaitUntil('wait until the "X" step has finished'), undefined);
  });
  test('no and not with actions do nothing (batch 28)', () => {
    assert.deepEqual(noAction('click no Button'), { phrase: 'click no Button', why: 'no' });
    // `do not` is dropped (locked 2026-12-12 01:45).
    assert.equal(noAction('do' + ' not click the Button'), undefined);
    assert.equal(noAction('click the Button'), undefined);
    assert.equal(noAction('ensure no Button is visible'), undefined);
  });
  test('one quantified slot per step', () => {
    const q = (s: string) => parseQuery(s, P).query as Operand;
    assert.throws(() => checkQuantifiedSlots([q('every Card'), q('every Panel')], 'drag'), /two slots/);
    checkQuantifiedSlots([q('every Card'), q('the "Archive" Panel')], 'drag');
    checkQuantifiedSlots([q('every Card'), q('every Panel')], 'drag', true);
  });
  test('it reaches a parent only through a colon with a subject (batch 26)', () => {
    assert.deepEqual(
      checkItReach([{ sentence: 'for every Row containing a Link:', children: [{ sentence: 'click it' }] }]),
      [],
    );
    assert.deepEqual(
      checkItReach([
        {
          sentence: 'if a Dialog is visible:',
          children: [{ sentence: 'click the Link and ensure it is visible' }],
        },
      ]),
      [],
    );
    const bad = checkItReach([{ sentence: 'repeat 3 times:', children: [{ sentence: 'click it' }] }]);
    assert.equal(bad.length, 1);
    assert.match(bad[0].message, /nothing to point at/);
  });
  test('the sentence normaliser (judgment call 5)', () => {
    const r = normaliseSentence('repeat for every "Order" Rows: click it');
    assert.equal(r.text, 'for every "Order" Rows: click it');
    assert.equal(normaliseSentence('click the Row containing "x"').hints.length, 0);
    // is with a value is a word of its own (locked 2026-12-11 23:08): no hint towards equals.
    assert.equal(normaliseSentence('ensure the "Name" Textbox is "Ada"').hints.length, 0);
    assert.equal(normaliseSentence('ensure the Textbox contains "is "').hints.length, 0);
    assert.ok(normaliseSentence('click no Button').hints.some((h) => /nothing is done/.test(h.why)));
    assert.equal(normaliseSentence('click {{which}} Button').hints.length, 0);
  });
});

describe('typed text and the blocks give the same result (batch 26, the typed-text pass)', () => {
  // Each pair: a typed form and the locked form the blocks write; both read to the same tree.
  const pairs: [string, string][] = [
    ['all Rows', 'every Row'],
    ['none of the Cells', 'no Cells'],
    ['Row without a Link', 'Row not with a Link'],
  ];
  for (const [typed, locked] of pairs)
    test(typed, () => {
      assert.deepEqual(parseQuery(typed, P).query, parseQuery(locked, P).query);
      assert.equal(writeOperand(parseQuery(typed, P).query), locked);
    });
});
