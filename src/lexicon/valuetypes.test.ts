// Value types with a pattern and a check (held, Dan, voice, 2026-12-12 02:46 to 02:56).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Adapter,
  defineValueType,
  Evaluator,
  isWholeValue,
  parseCheck,
  parseQuery,
  resetValueTypes,
  typesFrom,
  valuesIn,
  valueTypeDef,
  valueTypeNames,
  writeOperand,
  zipExists,
  zipState,
} from './index.ts';

const P = { types: typesFrom(['Text', 'Cell']) };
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
const values = async (src: string) =>
  (await new Evaluator(adapter).set(parseQuery(src, P).query)).map((x) => ('value' in x ? x.value : x));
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
  assert.deepEqual(await values('the phone matches in "call 602-555-0143 or (480) 555-0199"'), [
    '602-555-0143',
    '(480) 555-0199',
  ]);
  assert.deepEqual(await values('the zip-code match in "Phoenix AZ 85003, then 10001"'), ['85003']);
  assert.equal(
    writeOperand(parseQuery('the email matches in "a@b.co"', P).query),
    'the email matches in "a@b.co"',
  );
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
  assert.deepEqual(await values('the order-id matches in "ORD-0000 then ORD-1234"'), ['ORD-1234']);
  assert.throws(() => defineValueType({ name: 'OrderId', pattern: 'x' }), /lowercase/);
  assert.throws(() => defineValueType({ name: 'bad', pattern: '(' }), /not a regex/);
});
