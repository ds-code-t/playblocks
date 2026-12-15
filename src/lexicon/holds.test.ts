// What a comparison word reads (held by Dan on 2026-12-11 17:35, not locked): what the element
// holds. The text in front of a type is its identifier (what the type is found by); a part of the
// element is compared by naming it: `the Textbox where the label contains "Nam"`, `where the
// identifier is "name" ignoring case` (locked 2026-12-12 01:45; `labelled` and `with the label` are
// not kept).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Adapter,
  type Check,
  Evaluator,
  type PartFilter,
  type Thing,
  type Value,
  writeCheck,
} from './index.ts';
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

// `where the …` has no wording yet: the part filters are written out.
const V = (text: string, modifier?: string): Value => ({
  kind: 'value',
  quote: 'double',
  text,
  ...(modifier ? { modifier } : {}),
});
const RE = (text: string): Value => ({ kind: 'value', quote: 'regex', text });
const where = (part: string, word: string | undefined, object: Value, not = false): PartFilter => ({
  kind: 'part',
  part,
  ...(word ? { word } : { word: 'equals', is: true as const }),
  object,
  ...(not ? { not: true } : {}),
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
    const fold = (x: string) => (name?.modifier === 'ignoring case' ? x.toLowerCase() : x);
    const re = name?.quote === 'regex' ? new RegExp(name.text) : undefined;
    const named = (n: F) =>
      name === undefined ||
      (re
        ? how === undefined
          ? new RegExp(`^(?:${re.source})$`).test(n.label)
          : re.test(n.label)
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
    return vtype === 'label' ? n.label : n.holds;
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

test('the identifier and the label are compared by naming them', async () => {
  assert.deepEqual(await find('"Email" Textbox'), ['Email']);
  assert.deepEqual(await find(box(where('identifier', undefined, V('Email')))), ['Email']);
  assert.deepEqual(await find(box(where('identifier', undefined, V('ada@example.com')))), []);
  assert.deepEqual(await find(box(where('identifier', 'contains', V('mail')))), ['Email']);
  assert.deepEqual(await find(box(where('identifier', undefined, V('email', 'ignoring case')))), ['Email']);
  assert.deepEqual(await find(box(where('identifier', undefined, V('email')))), []);
  assert.deepEqual(await find(box(where('identifier', 'starts with', V('N')))), ['Name', 'Notes']);
  // A pattern in front of the type: the identifier contains it.
  assert.deepEqual(await find('/^N/ Textbox'), ['Name', 'Notes']);
  assert.deepEqual(await find('/mail/ Textbox'), ['Email']);
  // The label itself, with any comparison word and modifier.
  assert.deepEqual(await find(box(where('label', undefined, V('Email')))), ['Email']);
  assert.deepEqual(await find(box(where('label', 'contains', V('mail')))), ['Email']);
  assert.deepEqual(await find(box(where('label', undefined, V('EMAIL', 'ignoring case')))), ['Email']);
  assert.deepEqual(await find(box(where('label', undefined, RE('Name|Email')))), ['Name', 'Email']);
  assert.deepEqual(await find(box(where('label', undefined, V('Email'), true))), ['Name', 'Notes']);
  // What it holds is named the same way.
  assert.deepEqual(await find(box(where('value', undefined, V('ada@example.com')))), ['Email']);
  assert.equal(
    await check({
      subject: box(where('label', undefined, V('Email')), { article: 'the' }),
      claim: { kind: 'couple', word: 'equals', object: V('ada@example.com') },
    }),
    true,
  );
  assert.equal(await check('the "Name" Textbox label is "Name"'), true);
  assert.equal(await check('the "Name" Textbox label contains "Ada"'), false);
  // A pattern on a part: the part is named, and the comparison reads that part.
  assert.equal(
    await check(
      visible(
        box(where('label', undefined, RE('Name|Email')), { plural: true, count: { word: 'exactly', n: 2 } }),
      ),
    ),
    true,
  );
  assert.equal(
    await check(visible(box(where('label', undefined, RE('Name|Email')), { article: 'the' }))),
    true,
  );
  assert.equal(await check('the Textbox label containing "Notes" is visible'), false);
  assert.equal(await check('the "Name" Textbox label equals "Name"'), true);
  assert.equal(await check('the "Name" Textbox label equals "Ada Lovelace"'), false);
});

test('a state only elements have is asked of the elements, a value state of the value read', async () => {
  // visible is a state of the boxes, not of their labels.
  assert.equal(
    await check(visible(box(where('label', undefined, RE('Name|Email')), { quant: 'every' }))),
    true,
  );
  assert.equal(await check(visible(box(where('label', 'contains', RE('N')), { quant: 'every' }))), false);
  // empty is a state a value has: it is asked of the part read.
  assert.equal(await check('the "Notes" Textbox label is empty'), false);
  assert.equal(await check('the "Notes" Textbox value is empty'), true);
});

test('a pattern is compared by is, contains, starts with, ends with; written back as typed', () => {
  assert.equal(
    writeCheck(parseCheck('the "Name" Textbox contains /^Ada/', P)),
    'the "Name" Textbox contains /^Ada/',
  );
  assert.throws(() => parseCheck('the "Name" Textbox matches /^Ada/', P));
  const c = parseCheck('the "Name" Textbox contains /^Ada/', P);
  assert.equal(c.claim.kind, 'couple');
  assert.equal(c.subject.kind === 'thing' && c.subject.vtype, undefined);
});

test('has a value: an empty field has none; as a claim and as a filter, written back as typed', async () => {
  assert.equal(await check('the "Name" Textbox has a value'), true);
  assert.equal(await check('the "Notes" Textbox has a value'), false);
  assert.equal(await check('the "Notes" Textbox has no value'), true);
  assert.equal(await check('the "Notes" Textbox does not have a value'), true);
  assert.equal(await check('every Textbox has a value'), false);
  assert.deepEqual(await find('Textbox that has a value'), ['Name', 'Email']);
  assert.deepEqual(await find('Textbox that has no value'), ['Notes']);
  for (const s of [
    'the "Name" Textbox has a value',
    'the Textboxes have no value',
    'the Textbox that has a value is visible',
  ])
    assert.equal(writeCheck(parseCheck(s, P)), s);
  assert.equal(
    writeCheck(parseCheck('the "Notes" Textbox does not have a value', P)),
    'the "Notes" Textbox has no value',
  );
});
