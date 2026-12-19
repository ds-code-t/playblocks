// Value types with a pattern and a check.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Adapter,
  compareTyped,
  convertTo,
  defineValueType,
  readAs,
  Evaluator,
  isWholeValue,
  resetValueTypes,
  valuesIn,
  valueTypeDef,
  valueTypeNames,
  type Operand,
  useLocale,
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
  // The city must fit the ZIP code (GeoNames): its own place or another in the same mail area.
  assert.deepEqual(valuesIn('200 W Washington St, Tucson, AZ 85003', 'address'), []);
  assert.equal(valuesIn('1 Market St, St. Louis, MO 63101', 'address').length, 1);
  assert.equal(valuesIn('1 Market St, Saint Louis, MO 63101', 'address').length, 1);
  assert.equal(valuesIn('200 W Washington St, PHOENIX, AZ 85003', 'address').length, 1);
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

test('a value type compares by its definition: its precision, its tolerance, a margin and about', async () => {
  // A time read to the minute: seconds are not counted.
  assert.equal(await check('"10:05:30" minute-time equals "10:05"'), true);
  assert.equal(await check('"10:05:30" time equals "10:05"'), false);
  assert.equal(await check('"9:30 PM" time equals "21:30"'), true, 'the same time, written another way');
  // about: as near as the type allows (5% of a number or of money, five minutes of a time).
  assert.equal(await check('"$10.40" money is about "$10"'), true);
  assert.equal(await check('"$10.60" money is about "$10"'), false);
  assert.equal(await check('"104" is about 100'), true);
  assert.equal(await check('"9:34" time is about "9:30"'), true);
  // A margin in the type's own units.
  assert.equal(await check('"125 minutes" duration equals 2 hours within 10 minutes'), true);
  assert.equal(await check('"135 minutes" duration equals 2 hours within 10 minutes'), false);
  assert.equal(await check('"5.5" number equals 5 within 1'), true);
  // One rule for every order word: greater than is more than the tolerance above.
  assert.equal(await check('"6.5" number is greater than 5 within 1'), true);
  assert.equal(await check('"5.5" number is greater than 5 within 1'), false);
  assert.equal(compareTyped('at least', '4.5', '5', 'number', { margin: 1 }), true);
  // Money in two currencies is never equal; a sign that stands only for itself is not compared with a currency.
  assert.equal(compareTyped('equals', '£10', '10 EUR', 'money'), false);
  assert.throws(
    () => compareTyped('equals', '$10', '10 EUR', 'money'),
    /which currency \$ is, the locale says/,
  );
  // A date that could be either of two days is not read.
  assert.equal(readAs('12/10/2026', 'date'), undefined);
  assert.equal(readAs('13/10/2026', 'date'), readAs('2026-10-13', 'date'));
});

test('units are variants of their value type: sizes, lengths, money, percentages and time', async () => {
  assert.equal(await check('"1.5 MB" size is less than 2 megabytes'), true);
  assert.equal(await check('"2 KiB" size equals 2048 bytes'), true);
  assert.equal(await check('"96px" length equals 1 inch'), true);
  assert.equal(await check('"50%" percentage equals 50 percent'), true);
  assert.equal(await check('"$0.50" money equals 50 cents'), true);
  assert.equal(await check('"90 minutes" duration equals 5400 seconds'), true);
  // A bare number read as a unit is that many of it, in the type's plain units.
  assert.equal(convertTo('2', 'megabytes')?.value, 2_000_000);
  assert.equal(convertTo(3, 'inch')?.value, '288px', 'written as its type writes a length');
  assert.deepEqual(valuesIn('took 2 MB and 3 hours', 'size'), ['2 MB']);
});

test('colours: RGB with transparency, compared by how different they look, written any way', async () => {
  assert.equal(await check('"#ff0000" color equals "red"'), true);
  assert.equal(await check('"rgb(254, 1, 0)" color equals "red"'), true, 'a difference no one can see');
  assert.equal(await check('"rgb(230, 40, 40)" color equals "red"'), false);
  assert.equal(await check('"rgb(230, 40, 40)" color is about "red"'), true);
  assert.equal(await check('"rgba(255, 0, 0, 0.5)" color equals "red"'), false, 'transparency counts');
  assert.equal(await check('"transparent" color equals "rgba(1, 2, 3, 0)"'), true);
  assert.throws(() => compareTyped('greater than', 'red', 'blue', 'color'), /have no order/);
  // Converting: a colour already written in the form asked for stays exactly as it came.
  assert.equal(convertTo('rgb(255, 0, 0)', 'hex')?.value, '#ff0000');
  assert.equal(convertTo('#FF0000', 'hex')?.value, '#FF0000');
  assert.equal(convertTo('#ff000080', 'rgb')?.value, 'rgba(255, 0, 0, 0.502)');
  assert.equal(convertTo('red', 'hsl')?.value, 'hsl(0, 100%, 50%)');
  // The nearest CSS colour name, on request.
  assert.equal(convertTo('rgb(100, 149, 240)', 'color-name')?.value, 'cornflowerblue');
  assert.deepEqual(valueTypeDef('color')?.parts?.('#6495ed80'), {
    red: '100',
    green: '149',
    blue: '237',
    alpha: '0.502',
    hex: '#6495ed80',
    name: 'cornflowerblue',
  });
});

test('conversions come from the definitions: to the parent and back, siblings through the parent', () => {
  // A variant reads what its parent reads: a time with seconds read as a minute-time.
  assert.equal(convertTo('10:05:30', 'minute-time')?.value, '10:05');
  assert.equal(convertTo('9:30 PM', 'minute-time')?.value, '9:30 PM', 'already one: kept as written');
  // Any type to any other through its text: a number written as a percentage.
  assert.equal(convertTo(12.5, 'percentage')?.value, '12.5%');
  assert.equal(convertTo('2026-12-31T23:00', 'date')?.value, '2026-12-31T23:00');
  // A value that cannot be read is kept, never guessed.
  assert.equal(convertTo('soon', 'duration')?.value, 'soon');
  assert.equal(convertTo('x', 'uuid'), undefined, 'a type with no plain form converts nothing');
});

test('a value read as several types in turn: each converts what the last one gave', async () => {
  const typed: Adapter<{ t: string }> = { ...adapter, value: () => '12/31/2026', holdsReference: () => true };
  const q = parseQuery('"{{x}}" date text', P).query;
  assert.deepEqual(q, { kind: 'value', quote: 'double', text: '{{x}}', vtype: 'text', via: ['date'] });
  const got = await new Evaluator(typed).set(q);
  assert.deepEqual(got, [{ value: '12/31/2026' }], 'already a date: kept as written, then its text');
  const rgb: Adapter<{ t: string }> = {
    ...adapter,
    value: () => 'rgb(255, 0, 0)',
    holdsReference: () => true,
  };
  assert.deepEqual(await new Evaluator(rgb).set(parseQuery('"{{c}}" hex', P).query), [{ value: '#ff0000' }]);
});

test('the locale reads what is written its way: the date order, the decimal mark, what $ stands for', () => {
  try {
    // No locale: 03/04/2026 could be either, so it is not read; $ stands for itself.
    useLocale(() => ({}));
    assert.throws(() => compareTyped('equals', '03/04/2026', '2026-03-04', 'date'), /cannot be read as date/);
    assert.equal(compareTyped('equals', '$10', '$10.00', 'money'), true);
    assert.throws(
      () => compareTyped('equals', '$10', '10 USD', 'money'),
      (e: { possibleCause?: string }) => /no locale/.test(e.possibleCause ?? ''),
    );
    // 1,234 reads either way: only a locale reads it; 1,234.5 and 1,5 read alone.
    assert.throws(
      () => compareTyped('equals', '1,234', '1234', 'number'),
      (e: { possibleCause?: string }) => /Locale list/.test(e.possibleCause ?? ''),
    );
    assert.equal(compareTyped('equals', '1,234.5', '1234.5', 'number'), true);
    assert.equal(compareTyped('equals', '1,5', '1.5', 'number'), true);
    // us: month first, $ is USD.
    useLocale(() => ({ dateOrder: 'month-first', decimalMark: '.', currencySigns: { $: 'USD' } }));
    assert.equal(compareTyped('equals', '03/04/2026', '2026-03-04', 'date'), true);
    assert.equal(compareTyped('equals', '$10', '10 USD', 'money'), true);
    assert.equal(compareTyped('equals', '1,234.5', '1234.5', 'number'), true);
    // eu: day first, a decimal comma.
    useLocale(() => ({ dateOrder: 'day-first', decimalMark: ',' }));
    assert.equal(compareTyped('equals', '03/04/2026', '2026-04-03', 'date'), true);
    assert.equal(compareTyped('equals', '1.234,5', '1234,5', 'number'), true);
    assert.equal(compareTyped('greater than', '2,5', '2,25', 'number'), true);
    assert.equal(compareTyped('equals', '€1.234,50', '1234,50 EUR', 'money'), true);
    // A date that reads only one way needs no locale.
    useLocale(() => ({}));
    assert.equal(compareTyped('equals', '25/12/2026', '2026-12-25', 'date'), true);
  } finally {
    useLocale(() => ({}));
  }
});

test('a value that cannot be read as its type fails the comparison saying so, never read as 0', () => {
  assert.throws(() => compareTyped('equals', 'abc', '0', 'number'), /"abc" cannot be read as number/);
  // A blank value (N/A, null, empty, a lone dash) is no value at all.
  assert.throws(() => compareTyped('equals', 'N/A', '0', 'number'), /"N\/A" is blank/);
  assert.throws(() => compareTyped('equals', ' null ', '0', 'number'), /is blank/);
  assert.throws(
    () => compareTyped('less than', 'abc', '5', 'number'),
    (e: { possibleCause?: string }) => /never read as 0/.test(e.possibleCause ?? ''),
  );
});
