// What a comparison word reads: what the element holds. The text in front of a type is its
// identifier (what the type is found by); a part of the element is compared by naming it: `the
// Textbox where the label contains "Nam"`, `where the identifier is "name" ignoring case`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Adapter, type Check, Evaluator, type PartFilter, type Thing, type Value } from './index.ts';
import { readCheck, readQuery, stepEngine } from '../steps/index.ts';

// The trees come from the grammar's one reading, as every step's do.
const engine = stepEngine();
const parseQuery = (src: string, _o?: unknown) => ({ query: readQuery(src, engine) });
const parseCheck = (src: string, _o?: unknown) => readCheck(src, engine);

// A field is called one thing (its label) and holds another (what is typed in it).
interface F {
  type: string;
  label: string;
  holds: string;
  states?: string[];
}

const P = {};

const V = (text: string, modifier?: string): Value => ({
  kind: 'value',
  quote: 'double',
  text,
  ...(modifier ? { modifier } : {}),
});
const RE = (text: string): Value => ({ kind: 'value', quote: 'regex', text });
const where = (part: string, word: string | undefined, object: Value, not = false): PartFilter => ({
  kind: 'part',
  read: [part],
  claim: {
    kind: 'couple',
    ...(word ? { word } : { word: 'equals', is: true as const }),
    object,
    ...(not ? { not: true } : {}),
  },
});
const box = (f: PartFilter, more: Partial<Thing> = {}): Thing => ({
  kind: 'thing',
  type: 'Textbox',
  states: [],
  filters: [f],
  ...more,
});
const visible = (subject: Thing): Check => ({ subject, claim: { kind: 'state', state: 'visible' } });
const PAGE: F[] = [
  { type: 'Textbox', label: 'Name', holds: 'Ada Lovelace', states: ['visible'] },
  { type: 'Textbox', label: 'Email', holds: 'ada@example.com', states: ['visible'] },
  { type: 'Textbox', label: 'Notes', holds: '' },
  // On a plain element the label and what it holds are one thing.
  { type: 'Button', label: 'Save order', holds: 'Save order', states: ['visible'] },
];

const adapter: Adapter<F> = {
  async find(type, { name, how }) {
    // What the type is found by: here, its label, compared by the word given (none: the name match).
    const fold = (x: string) => (name?.modifier === 'loosely' ? x.toLowerCase() : x);
    const re = name?.quote === 'regex' ? new RegExp(name.text) : undefined;
    const named = (n: F) =>
      name === undefined ||
      (re
        ? re.test(n.label)
        : how === 'contains'
          ? fold(n.label).includes(fold(name.text))
          : how === 'starts with'
            ? fold(n.label).startsWith(fold(name.text))
            : fold(n.label) === fold(name.text));
    return PAGE.filter((n) => (type === undefined || n.type === type) && named(n));
  },

  async state(n, s) {
    return !!n.states?.includes(s);
  },
  async relate() {
    return false;
  },
  async text(n) {
    return n.holds;
  },
  async read(n, vtype) {
    return vtype === '.label' ? n.label : n.holds;
  },
  same: (a, b) => a === b,
  async isType(n, t) {
    return n.type === t;
  },
  value: () => undefined,
};

const check = async (src: string | Check) => {
  const c = typeof src === 'string' ? parseCheck(src, P) : src;
  return (await new Evaluator(adapter).check(c.subject, c.claim)).pass;
};
const find = async (src: string | Thing) =>
  (await new Evaluator(adapter).set(typeof src === 'string' ? parseQuery(src, P).query : src)).map((x) =>
    'node' in x ? x.node.label : x.value,
  );

test('every comparison word reads what the element holds; the name picks it', async () => {
  for (const claim of [
    'equals "Ada Lovelace"',
    'is "Ada Lovelace"',
    'contains "Ada"',
    'starts with "Ada"',
    'ends with "Lovelace"',
    'contains /^Ada/',
    'is /Ada Lovelace/',
    'starts with /A/',
  ])
    assert.equal(await check(`the "Name" Textbox ${claim}`), true, claim);
  // "Name" is how the box is picked, not what is compared.
  assert.equal(await check('the "Name" Textbox contains "Name"'), false);
  assert.equal(await check('the "Name" Textbox does not contain "Name"'), true);
  // The same in a filter.
  assert.deepEqual(await find('Textbox containing "ada@"'), ['Email']);
  assert.deepEqual(await find('Textbox starting with "Ada"'), ['Name']);
  assert.deepEqual(await find('Textbox equaling "ada@example.com"'), ['Email']);
  assert.deepEqual(await find('Textbox containing /@/'), ['Email']);
  assert.deepEqual(await find('Textbox containing "Email"'), []);
  // On a plain element the two are one thing.
  assert.deepEqual(await find('Button containing "order"'), ['Save order']);
});

test('between, and one of several, ask what a thing holds and not the words on it', async () => {
  // A box holds whether it is ticked, a field what is typed; the words on them are others.
  const things: F[] = [
    { type: 'Textbox', label: '900', holds: '3' },
    { type: 'Checkbox', label: 'News', holds: 'true' },
  ];
  const ev = new Evaluator<F>({
    ...adapter,
    find: async (type) => things.filter((n) => n.type === type),
    text: async (n) => n.label,
    holds: async (n) => n.holds,
  });
  const holds = async (src: string) => {
    const c = parseCheck(src, P);
    return (await ev.check(c.subject, c.claim)).pass;
  };
  for (const [src, pass] of [
    ['the Textbox is between 1 and 5', true],
    ['the Textbox is between 800 and 1000', false],
    ['the Textbox is any of (3 and 4)', true],
    ['the Textbox is any of (900 and 901)', false],
    ['the Checkbox is any of ("true" and "maybe")', true],
    ['the Checkbox is none of ("false" and "News")', true],
  ] as const)
    assert.equal(await holds(src), pass, src);
});

test('the identifier and the label are compared by naming them', async () => {
  assert.deepEqual(await find('"Email" Textbox'), ['Email']);
  assert.deepEqual(await find(box(where('.name', undefined, V('Email')))), ['Email']);
  assert.deepEqual(await find(box(where('.name', undefined, V('ada@example.com')))), []);
  assert.deepEqual(await find(box(where('.name', 'contains', V('mail')))), ['Email']);
  assert.deepEqual(await find(box(where('.name', undefined, V('email', 'loosely')))), ['Email']);
  assert.deepEqual(await find(box(where('.name', undefined, V('email')))), []);
  assert.deepEqual(await find(box(where('.name', 'starts with', V('N')))), ['Name', 'Notes']);
  // A pattern in front of the type: the identifier contains it.
  assert.deepEqual(await find('/^N/ Textbox'), ['Name', 'Notes']);
  assert.deepEqual(await find('/mail/ Textbox'), ['Email']);
  // The label itself, with any comparison word and modifier.
  assert.deepEqual(await find(box(where('.label', undefined, V('Email')))), ['Email']);
  assert.deepEqual(await find(box(where('.label', 'contains', V('mail')))), ['Email']);
  assert.deepEqual(await find(box(where('.label', undefined, V('EMAIL', 'loosely')))), ['Email']);
  assert.deepEqual(await find(box(where('.label', undefined, RE('Name|Email')))), ['Name', 'Email']);
  assert.deepEqual(await find(box(where('.label', undefined, V('Email'), true))), ['Name', 'Notes']);
  // What it holds is named the same way.
  assert.deepEqual(await find(box(where('value', undefined, V('ada@example.com')))), ['Email']);
  assert.equal(
    await check({
      subject: box(where('.label', undefined, V('Email')), { article: 'the' }),
      claim: { kind: 'couple', word: 'equals', object: V('ada@example.com') },
    }),
    true,
  );
  assert.equal(await check(`the "Name" Textbox's label is "Name"`), true);
  assert.equal(await check(`the "Name" Textbox's label contains "Ada"`), false);
  // A pattern on a part: the part is named, and the comparison reads that part.
  assert.equal(
    await check(
      visible(
        box(where('.label', undefined, RE('Name|Email')), { plural: true, count: { word: 'exactly', n: 2 } }),
      ),
    ),
    true,
  );
  // Two fit, and `the` is the one meant.
  await assert.rejects(
    check(visible(box(where('.label', undefined, RE('Name|Email')), { article: 'the' }))),
    /2 elements match/,
  );
  assert.equal(await check(`the Textbox's label containing "Notes" is visible`), false);
  assert.equal(await check(`the "Name" Textbox's label equals "Name"`), true);
  assert.equal(await check(`the "Name" Textbox's label equals "Ada Lovelace"`), false);
});

test('a state only elements have is asked of the elements, a value state of the value read', async () => {
  // visible is a state of the boxes, not of their labels.
  assert.equal(
    await check(visible(box(where('.label', undefined, RE('Name|Email')), { quant: 'every' }))),
    true,
  );
  assert.equal(await check(visible(box(where('.label', 'contains', RE('N')), { quant: 'every' }))), false);
  // empty is a state a value has: it is asked of the part read.
  assert.equal(await check(`the "Notes" Textbox's label is empty`), false);
  assert.equal(await check('the "Notes" Textbox value is empty'), true);
});

test('a pattern is compared by is, contains, starts with, ends with', () => {
  assert.throws(() => parseCheck('the "Name" Textbox matches /^Ada/', P));
  const c = parseCheck('the "Name" Textbox contains /^Ada/', P);
  assert.equal(c.claim.kind, 'couple');
  assert.equal(c.subject.kind === 'thing' && c.subject.vtype, undefined);
});

test('has a value: an empty field has none; as a claim and as a filter', async () => {
  assert.equal(await check('the "Name" Textbox has a value'), true);
  assert.equal(await check('the "Notes" Textbox has a value'), false);
  assert.equal(await check('the "Notes" Textbox has no value'), true);
  assert.equal(await check('the "Notes" Textbox does not have a value'), true);
  assert.equal(await check('every Textbox has a value'), false);
  assert.deepEqual(await find('Textbox that has a value'), ['Name', 'Email']);
  assert.deepEqual(await find('Textbox that has no value'), ['Notes']);
});

test('a part is read off what stands in parentheses, found first by what it holds', async () => {
  // The words in the parentheses are the box's, and never the label's that is read.
  assert.deepEqual(await find(`(the Textbox containing "ada@")'s label`), ['Email']);
  assert.deepEqual(await find(`(the Textbox containing "Email")'s label`), []);
  assert.deepEqual(await find(`(every Textbox containing "a")'s label`), ['Name', 'Email']);
  assert.equal(await check(`(the Textbox starting with "Ada")'s label is "Name"`), true);
  // With none, what is said after the part is said of the part.
  assert.deepEqual(await find(`the Textbox's label containing "mail"`), ['Email']);
  assert.deepEqual(await find(`the Textbox's label containing "ada@"`), []);
});

// Words that run over elements: a Total with its amount in it, a note, and a cell that holds both.
interface W {
  words: string[];
  in?: W;
  states?: string[];
}
const cell: W = { words: ['Total 40 Paid late'] };
const total: W = { words: ['Total 40', 'Total 40 kg'], in: cell, states: ['red'] };
const amount: W = { words: ['40'], in: total };
const note: W = { words: ['Paid late', 'Paid late, new'], in: cell, states: ['red'] };
const TEXTS = [cell, total, amount, note];
/** Words in a panel that is shut: there, and read by nobody yet. */
const shut: W = { words: ['Refund'], states: ['shut'] };
const holdsOne = (n: W): boolean => {
  for (const x of TEXTS) for (let up = x.in; up; up = up.in) if (up === n) return true;
  return false;
};

test('of Texts one in another, the innermost that says all the line says is the one meant', async () => {
  let looks = 0;
  const nested: Adapter<W> = {
    async find(_type, { so }) {
      looks++;
      if (!so) return TEXTS.filter((n) => !holdsOne(n));
      const held: W[] = [];
      for (const n of [...TEXTS, shut]) if (await so(n)) held.push(n);
      const over = new Set(held.flatMap((n) => [n.in, n.in?.in]));
      return held.filter((n) => !over.has(n));
    },
    nests: () => true,
    words: (n, _type, now) => (now && n === shut ? [] : n.words),
    says: (n) => n.words,
    state: async (n, s) => !!n.states?.includes(s) || (s === 'visible' && n !== shut),
    relate: async () => false,
    text: async (n) => n.words[0],
    same: (a, b) => a === b,
  };
  const texts = async (src: string) =>
    (await new Evaluator(nested).set(readQuery(src, engine))).map((x) =>
      'node' in x ? x.node.words[0] : x.value,
    );
  for (const [src, found] of [
    ['every Text containing "Total"', ['Total 40']],
    ['every Text containing "40"', ['40']],
    ['every Text starting with "Total" that contains "40"', ['Total 40']],
    ['every Text containing ("40" and "late")', ['Total 40 Paid late']],
    ['every Text containing ("40" or "late")', ['40', 'Paid late']],
    ['every Text containing /l 4/', ['Total 40']],
    ['every Text containing "40 kg"', ['Total 40']],
    ['every Text that is "Total 40"', ['Total 40']],
    ['every Text containing a number', ['40']],
    ['(the Text containing "Total") text', ['Total 40']],
    // What is denied is asked of those no other is in: a cell without the words says nothing of its own.
    ['every Text not containing "40"', ['Paid late']],
    ['every Text containing none of ("40" or "x")', ['Paid late']],
    ['every Text', ['40', 'Paid late']],
    // One that shows only once something is opened is found, to be opened.
    ['every Text containing "Refund"', ['Refund']],
  ] as const)
    assert.deepEqual(await texts(src), found, src);
  const holds = async (src: string) => {
    const c = readCheck(src, engine);
    return new Evaluator(nested, { unseen: (s) => s === 'not visible' }).check(c.subject, c.claim);
  };
  for (const [src, pass] of [
    ['no Text contains "Total 40"', false],
    ['no Text is "Total 40"', false],
    ['no Text contains "Tax"', true],
    ['any Text is "Total 40"', true],
    ['at least 1 Text starts with "Total"', true],
    ['exactly 2 Texts contain "40"', false],
    ['exactly 2 Texts contain "a"', true],
    ['no Text contains "Total" and is visible', false],
    ['no Text contains "Total" and does not contain "40"', true],
    ['any Text contains "Total" and contains "40"', true],
    ['any Text does not contain "40"', true],
    ['every Text contains "4"', false],
    // Every one of them is asked by each way its words are read, as none is: a word drawn beside the note's.
    ['no Text contains "new"', false],
    ['every Text does not contain "new"', false],
    ['every Text does not end with "new"', false],
    ['every Text does not contain /n.w/', false],
    ['every Text contains none of ("new" and "old")', false],
    ['every Text does not contain ("old" or "new")', false],
    ['every Text is visible and does not contain "new"', false],
    ['every Text is not "Paid late, new"', false],
    ['every Text does not contain "old"', true],
    ['the Text containing "Total" is "Total 40 kg"', true],
    ['the Text containing "Total" is "Total 40"', true],
    ['the Text containing "Total" is not "Total 40"', false],
    ['the Text containing "Total" does not contain "kg"', false],
    // Nobody reads it yet, so it says nothing, but where the line asks for one that does not show.
    ['any Text contains "Refund"', false],
    ['no Text contains "Refund"', true],
    ['any Text contains "Refund" and is not visible', true],
  ] as const)
    assert.equal((await holds(src)).pass, pass, src);
  // It is told how many there are, and the one that says so is `it` for what follows.
  const said = await holds('no Text contains "Total 40"');
  assert.deepEqual([said.passed, said.members, said.held], [1, 2, [{ node: total }]]);
  // Where it is not to say something, a failure shows the way it is read that says so.
  assert.deepEqual((await holds('every Text does not contain "new"')).saw, ['Paid late, new']);
  assert.deepEqual((await holds('every Text contains none of ("new" and "old")')).saw, ['Paid late, new']);
  looks = 0;
  await texts('every Text containing "Total"');
  assert.equal(looks, 1, 'the page is looked over once');
});
