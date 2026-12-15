// Value types with a pattern and a check.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Adapter,
  defineValueType,
  Evaluator,
  isWholeValue,
  resetValueTypes,
  valuesIn,
  valueTypeDef,
  valueTypeNames,
  type Operand,
  zipExists,
  zipState,
} from './index.ts';
import { readCheck, readQuery, stepEngine } from '../steps/index.ts';

// The trees come from the grammar's one reading, as every step's do.
const engine = stepEngine();
const parseQuery = (src: string, _o?: unknown) => ({ query: readQuery(src, engine) });
const parseCheck = (src: string, _o?: unknown) => readCheck(src, engine);

const P = {};
const adapter: Adapter<{ t: string }> = {
  async find() {
    return [];
  },
  async state() {
    return false;
  },
  async relate() {
    return false;
  },
  async text(n) {
    return n.t;
  },
  same: (a, b) => a === b,
  value: () => undefined,
};
const values = async (src: string | Operand) =>
  (await new Evaluator(adapter).set(typeof src === 'string' ? parseQuery(src, P).query : src)).map((x) =>
    'value' in x ? x.value : x,
  );
const matches = (vtype: string, text: string, first?: true): Operand => ({
  kind: 'of',
  vtype: 'matches',
  article: 'the',
  extra: { kind: 'value', quote: 'kind', text: vtype },
  inside: { kind: 'value', quote: 'double', text },
  ...(first ? { first } : {}),
});
const check = async (src: string) => {
  const c = parseCheck(src, P);
  return (await new Evaluator(adapter).check(c.subject, c.claim)).pass;
};

test('every shipped value type recognises its own examples', () => {
  for (const name of valueTypeNames()) {
    const d = valueTypeDef(name)!;
    for (const ex of d.examples ?? []) assert.ok(isWholeValue(ex, name), `${name}: ${ex}`);
  }
});

test('ZIP codes: the Census list, and the state a code belongs to', () => {
  assert.equal(zipExists('85004'), true);
  assert.equal(zipExists('10001'), true);
  assert.equal(zipExists('00000'), false);
  assert.equal(zipExists('99999'), false);
  assert.equal(zipState('85004'), 'AZ');
  assert.equal(zipState('10001'), 'NY');
  assert.equal(zipState('94105'), 'CA');
});

test('extraction keeps only what passes the check; the loose variant keeps what looks like one', () => {
  const text =
    'Ship to 200 W Washington St, Phoenix, AZ 85003 or 12 Nowhere Rd, Springfield, AZ 99999; call (602) 555-0143.';
  assert.deepEqual(valuesIn(text, 'address'), ['200 W Washington St, Phoenix, AZ 85003']);
  assert.equal(valuesIn(text, 'loose-address').length, 2);
  // A ZIP code in the wrong state is not an address.
  assert.deepEqual(valuesIn('1 Main St, Albany, AZ 12207', 'address'), []);
  assert.deepEqual(valuesIn(text, 'phone'), ['(602) 555-0143']);
  assert.deepEqual(valuesIn('on 2026-02-30 and 2026-02-28', 'date'), ['2026-02-28']);
  assert.deepEqual(valuesIn('ada@example.com, bo@x.org', 'email'), ['ada@example.com', 'bo@x.org']);
});

test('a value type stands where a pattern stands: matches (every) and match (the first)', async () => {
  // `matches in` has no wording yet: the trees are written out.
  assert.deepEqual(await values(matches('phone', 'call 602-555-0143 or (480) 555-0199')), [
    '602-555-0143',
    '(480) 555-0199',
  ]);
  assert.deepEqual(await values(matches('zip-code', 'Phoenix AZ 85003, then 10001', true)), ['85003']);
});

test('a comparison word takes a kind of value with a pattern: contains an email, is an address', async () => {
  assert.equal(await check('"write to ada@example.com today" contains an email'), true);
  assert.equal(await check('"no address here" contains an email'), false);
  assert.equal(await check('"200 W Washington St, Phoenix, AZ 85003" is an address'), true);
  assert.equal(await check('"12 Nowhere Rd, Springfield, AZ 99999" is an address'), false);
  assert.equal(await check('"12 Nowhere Rd, Springfield, AZ 99999" is a loose-address'), true);
});

test('a project defines its own value type: lowercase, a regex, an optional check', async (t) => {
  t.after(resetValueTypes);
  defineValueType({ name: 'order-id', pattern: String.raw`ORD-\d{4}`, check: (s) => s !== 'ORD-0000' });
  assert.deepEqual(valuesIn('ORD-0000 then ORD-1234', 'order-id'), ['ORD-1234']);
  assert.deepEqual(await values(matches('order-id', 'ORD-0000 then ORD-1234')), ['ORD-1234']);
  assert.throws(() => defineValueType({ name: 'OrderId', pattern: 'x' }), /lowercase/);
  assert.throws(() => defineValueType({ name: 'bad', pattern: '(' }), /not a regex/);
});

test('a path: found in text for every OS, never a web address or a date, its parts by name', () => {
  const found = (t: string) => valuesIn(t, 'path');
  assert.deepEqual(found('attach uploads/report.pdf to the "Files" Upload'), ['uploads/report.pdf']);
  assert.deepEqual(found('copy C:\\R&D\\q1.csv and /home/dan/q1.csv.'), [
    'C:\\R&D\\q1.csv',
    '/home/dan/q1.csv',
  ]);
  assert.deepEqual(found('open https://example.com/help/a.pdf on 12/05/2026 and/or later'), []);
  assert.deepEqual(found('save C:\\x\\CON.txt'), [], 'a name Windows reserves is not a Windows path');
  assert.ok(isWholeValue('~/Downloads/r&d.csv', 'path'));
  assert.deepEqual(valueTypeDef('path')?.parts?.('C:\\Users\\dan\\report.pdf'), {
    kind: 'windows',
    folder: 'C:\\Users\\dan',
    name: 'report.pdf',
    extension: 'pdf',
  });
});
