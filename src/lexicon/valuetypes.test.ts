// Value types with a pattern and a check.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Adapter,
  compare,
  convert,
  defineValueType,
  Evaluator,
  isOf,
  membersOf,
  type Operand,
  parseColor,
  plainOf,
  readValue,
  resetValueTypes,
  textOf,
  typeOf,
  useLocale,
  useProfilesInForce,
  valuesIn,
  valueTypeDef,
  valueTypeNames,
  wrongExamples,
  writtenAs,
  zipExists,
  zipState,
} from './index.ts';
import { readCheck, readQuery, stepEngine } from '../steps/index.ts';

/** Two values compared as a type. */
const as = (type: string, word: string, a: unknown, b: unknown, o: { margin?: string | number } = {}) =>
  compare(word, a, b, { as: type, ...o });
/** Why a value is not one of a type: the type on its line that says no, and its words. */
const refusal = (v: unknown, type: string) => {
  const r = readValue(v, type);
  return r.ok ? undefined : { level: r.level, why: r.why };
};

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
const matches = (type: string, text: string, first?: true): Operand => ({
  kind: 'found',
  what: { kind: 'value', quote: 'kind', text: type },
  inside: { kind: 'value', quote: 'double', text },
  ...(first ? { position: { n: 1 } } : { quant: 'every' }),
});
const check = async (src: string) => {
  const c = parseCheck(src, P);
  return (await new Evaluator(adapter).check(c.subject, c.claim)).pass;
};

test('every shipped value type reads and refuses what its examples say', () => {
  for (const name of valueTypeNames()) {
    const d = valueTypeDef(name)!;
    assert.deepEqual(wrongExamples(name), [], name);
    if (name === 'data' || (d.hands && !d.writings)) continue;
    assert.ok(Object.keys(d.reads ?? {}).length, `${name} says what it reads`);
    assert.ok(d.refuses, `${name} says what it refuses`);
  }
});

test('one path: up to the type two share and down again, naming the level that refuses', (t) => {
  t.after(resetValueTypes);
  type Account = { letter: string; digits: string };
  defineValueType({
    name: 'account-id',
    writings: [String.raw`(?<letter>[A-Z])-(?<digits>\d{5})`],
    read: (g) => ({ letter: g.letter, digits: g.digits }),
    write: (p) => `${(p as Account).letter}-${(p as Account).digits}`,
  });
  defineValueType({
    name: 'account-number',
    of: 'account-id',
    writings: [String.raw`(?<digits>\d{5})`],
    read: (g) => ({ letter: 'A', digits: g.digits }),
    narrows: (p) =>
      (p as Account).letter === 'A' ? undefined : `its letter is ${(p as Account).letter}, not A`,
    write: (p) => (p as Account).digits,
  });
  assert.equal(String(convert('A-12345', 'account-number')), '12345');
  assert.deepEqual(refusal('B-12345', 'account-number'), {
    level: 'account-number',
    why: 'its letter is B, not A',
  });
  assert.equal(refusal('12345', 'account-id')?.level, 'account-id');
  assert.equal(String(convert('EUR 40', 'amount-code')), '40.00 EUR');
  assert.equal(refusal('12/10/2026', 'date')?.why, 'it could be 2026-12-10 or 2026-10-12');
  assert.equal(refusal('2026-02-30', 'date')?.why, 'no calendar has month 2, day 30');
  assert.equal(refusal('1700000000000', 'date')?.level, 'date');
  assert.equal(String(convert('1700000000000', 'epoch-milliseconds')), '1700000000000');
  assert.equal(String(convert('rgb(250, 2, 2)', 'color-name')), 'red');
  assert.equal(refusal('12 items', 'number')?.level, 'number');
  // Two types that share only the root are read through the value's text, which says what it is.
  assert.throws(() => convert('$40', 'number'), /"\$40" cannot be read as number: it is written as money/);
  assert.throws(() => convert('2.5', 'integer'), /cannot be read as integer: it is not whole/);
});

test('a definition with only data: its named groups are its members, a variant is what its writings say', (t) => {
  t.after(resetValueTypes);
  defineValueType({
    name: 'dimensions',
    writings: [String.raw`(?<width>\d+) x (?<height>\d+)`],
    members: { width: { kind: 'number' }, height: { kind: 'number' } },
  });
  assert.deepEqual(membersOf('12 x 12', 'dimensions'), { width: 12, height: 12 });
  defineValueType({ name: 'order-id', writings: ['/ord-\\d{4}/i'] });
  defineValueType({ name: 'vip-id', of: 'order-id', writings: [String.raw`ORD-9\d{3}`] });
  assert.equal(
    String(convert('ord-1234', 'order-id')),
    'ord-1234',
    'a writing between slashes carries flags',
  );
  assert.equal(String(convert('ORD-9234', 'vip-id')), 'ORD-9234');
  assert.equal(refusal('ORD-1234', 'vip-id')?.level, 'vip-id');
});

test('is a number asks what reading one answers; a spelling is what is written so', () => {
  assert.equal(isOf('1.234,50', 'number'), true);
  assert.equal(isOf('12 items', 'number'), false);
  assert.equal(isOf(5, 'number'), true);
  assert.equal(isOf(true, 'number'), false);
  assert.equal(isOf('yes', 'boolean'), true);
  assert.equal(isOf('red', 'color'), true);
  assert.equal(isOf('red', 'hex'), false);
  assert.throws(() => isOf('x', 'mask'), /cannot be asked/);
  assert.deepEqual(writtenAs('$40'), ['money']);
  assert.deepEqual(writtenAs('40'), ['number']);
  assert.deepEqual(writtenAs('Ada'), []);
});

test('two texts compare as texts; a side with a type decides for both', () => {
  assert.equal(compare('is', '02134', '2134'), false);
  assert.equal(compare('is', '1e3', '1000'), false);
  assert.equal(compare('is', '1.0', '1'), false);
  assert.equal(compare('is', '1.0', '1', { adverb: 'numerically' }), true);
  assert.equal(compare('is', '1.0', 1), true, 'a number on one side');
  assert.equal(compare('is', ' a  b ', 'a b'), true, 'spacing tidied');
  assert.equal(as('phone', 'equals', '(602) 555-0143', '602-555-0143'), true);
  assert.equal(as('email', 'equals', 'ada@Example.com', 'ada@example.com'), true);
  assert.equal(as('email', 'equals', 'Ada@example.com', 'ada@example.com'), false);
  assert.equal(compare('is', { total: 40 }, '{"total": 40}'), true);
});

test('is and equals: what is plainly none of the type is not it, a bare number counts in the main unit', () => {
  // None of it, so not the same; nothing is guessed, and the reason is there to be told.
  for (const have of ['hello', '', 'N/A', '5 items', '2026-02-30', true, { total: 5 }, [5], undefined])
    assert.equal(compare('is', have, 5), false, JSON.stringify(have));
  assert.equal(compare('is', 5, 'hello'), false, 'on either side');
  assert.equal(compare('equals', 5, true), false);
  assert.equal(compare('is', 'soon', { total: 5 }), false);
  assert.equal(as('date', 'equals', '2026-02-30', '2026-03-02'), false, 'a day no calendar has is no date');
  assert.equal(as('money', 'equals', 'free', '$0'), false);
  assert.equal(compare('equals', 'abc', '5', { adverb: 'numerically' }), false);
  assert.equal(compare('equals', 'hello', 10, { about: true }), false);
  let why = () => '';
  compare('is', 'hello', 5, { because: (f) => (why = f) });
  assert.match(why(), /"hello" cannot be read as number/);
  // One that could be two of it stops, whatever is asked.
  for (const [have, want] of [
    ['1,234', 1234],
    ['$1,234', 1234],
    [1234, '1,234'],
  ])
    assert.throws(() => compare('is', have, want), /it could be 1234 or 1\.234/);
  assert.throws(
    () => as('date', 'equals', '12/10/2026', '2026-12-10'),
    /it could be 2026-12-10 or 2026-10-12/,
  );
  // In the main unit of what the other side is, as greater than reads it.
  for (const have of ['$5.00', 'EUR 5.00', '5,00 €', '5%', '5', '5.0', '5px'])
    assert.equal(compare('is', have, 5), true, have);
  assert.equal(compare('is', 5, '$5.00'), true, 'on either side');
  assert.equal(compare('is', '$5.01', 5), false);
  assert.equal(compare('is', '5 seconds', 5), false, 'the main unit of time is the millisecond');
  assert.equal(compare('is', '5 seconds', 5000), true);
  // An order word stops on what is none of it: no answer would be true.
  for (const word of ['greater than', 'at most'])
    assert.throws(() => compare(word, 'hello', 5), /has none/, word);
  assert.throws(() => as('date', 'before', 'soon', '2026-12-10'), /"soon" cannot be read as date/);
});

test('an order word takes the one ordered type both sides are written as', () => {
  assert.equal(compare('greater than', '$40', '$30'), true);
  assert.equal(compare('greater than', '$1,234.50', 10), true, 'a bare number is in the main unit');
  assert.throws(() => compare('greater than', 'Bob', 'Al'), /has none/);
  // Dates and times come before and after; amounts are greater and less.
  assert.equal(compare('before', '2026-12-09', '2026-12-10'), true);
  assert.equal(compare('after', '10:00', '9:30'), true);
  assert.throws(
    () => compare('greater than', '2026-12-10', '2026-12-09'),
    (e: { possibleCause?: string }) => /a date is before or after another/.test(e.possibleCause ?? ''),
  );
  assert.throws(() => compare('before', '$30', '$40'), /has none/);
  // A number the locale has to read is a number, and says so; two of different kinds are named.
  assert.throws(() => compare('greater than', '1,234', '9'), /"1,234" cannot be read as number: it could be/);
  assert.throws(
    () => compare('after', '2026-12-24', '12:00'),
    /"2026-12-24" is written as date, and "12:00" as time/,
  );
  assert.throws(() => compare('at least', '$5', '5 cm'), /"\$5" is written as money, and "5 cm" as length/);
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
  // Amounts of time written together are one; a unit with more of a word or a digit after it is none.
  assert.deepEqual(valuesIn('took 1h30m, then 2h 5m30s.', 'duration'), ['1h30m', '2h 5m30s']);
  assert.deepEqual(valuesIn('1h30 in room 5m2, 90mx', 'duration'), []);
});

test('the values of a kind in a text: each is of its kind, and is written as it stands there', async () => {
  const found = async (type: string, text: string, first?: true) =>
    (await values(matches(type, text, first))).map((v) => [typeOf(v), textOf(v)]);
  assert.deepEqual(await found('phone', 'call 602-555-0143 or (480) 555-0199'), [
    ['phone', '602-555-0143'],
    ['phone', '(480) 555-0199'],
  ]);
  assert.deepEqual(await found('zip-code', 'Phoenix AZ 85003, then 10001', true), [['zip-code', '85003']]);
});

test('a comparison word takes a kind of value with a pattern: contains an email, is an address', async () => {
  assert.equal(await check('"write to ada@example.com today" contains an email'), true);
  assert.equal(await check('"no address here" contains an email'), false);
  assert.equal(await check('"200 W Washington St, Phoenix, AZ 85003" is an address'), true);
  assert.equal(await check('"12 Nowhere Rd, Springfield, AZ 99999" is an address'), false);
  assert.equal(await check('"12 Nowhere Rd, Springfield, AZ 99999" is a loose-address'), true);
});

test('a project defines its own value type: lowercase, its writings, how it reads them', async (t) => {
  t.after(resetValueTypes);
  defineValueType({
    name: 'order-id',
    writings: [String.raw`ORD-\d{4}`],
    read: (_g, s) => (s === 'ORD-0000' ? undefined : s),
  });
  assert.deepEqual(valuesIn('ORD-0000 then ORD-1234', 'order-id'), ['ORD-1234']);
  assert.deepEqual((await values(matches('order-id', 'ORD-0000 then ORD-1234'))).map(String), ['ORD-1234']);
  assert.throws(() => defineValueType({ name: 'OrderId', writings: ['x'] }), /lowercase/);
  assert.throws(() => defineValueType({ name: 'bad', writings: ['('] }), /not a regex/);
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
  assert.ok(isOf('~/Downloads/r&d.csv', 'path'));
  assert.deepEqual(membersOf('C:\\Users\\dan\\report.pdf', 'path'), {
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
  // A margin in what the type adds: a date within two days.
  assert.equal(as('date', 'equals', '2026-12-10', '2026-12-12', { margin: '2 days' }), true);
  assert.equal(as('date', 'equals', '2026-12-10', '2026-12-13', { margin: '2 days' }), false);
  // One rule for every order word: greater than is more than the tolerance above.
  assert.equal(await check('"6.5" number is greater than 5 within 1'), true);
  assert.equal(await check('"5.5" number is greater than 5 within 1'), false);
  assert.equal(as('number', 'at least', '4.5', '5', { margin: 1 }), true);
  // Money in two currencies is never equal; a sign that stands only for itself is not compared with a currency.
  assert.equal(as('money', 'equals', '£10', '10 EUR'), false);
  assert.throws(() => as('money', 'equals', '$10', '10 EUR'), /nothing says which currency \$ is/);
  // A date that could be either of two days is not read.
  assert.equal(readValue('12/10/2026', 'date').ok, false);
  assert.equal(plainOf('13/10/2026', 'date'), plainOf('2026-10-13', 'date'));
});

test('units are variants of their value type: sizes, lengths, money, percentages and time', async () => {
  assert.equal(await check('"1.5 MB" size is less than 2 megabytes'), true);
  assert.equal(await check('"2 KiB" size equals 2048 bytes'), true);
  assert.equal(await check('"96px" length equals 1 inch'), true);
  assert.equal(await check('"50%" percentage equals 50 percent'), true);
  assert.equal(await check('"$0.50" money equals 50 cents'), true);
  assert.equal(await check('"90 minutes" duration equals 5400 seconds'), true);
  // A bare number read as a unit is that many of it, in the type's plain units.
  assert.equal(plainOf(convert('2', 'megabytes'), 'size'), 2_000_000);
  assert.equal(String(convert('2', 'megabytes')), '2 MB', 'written as its type writes a size');
  assert.equal(String(convert(3, 'inch')), '288px', 'written as its type writes a length');
  assert.deepEqual(valuesIn('took 2 MB and 3 hours', 'size'), ['2 MB']);
});

test('a colour a browser writes is read as the one it draws', () => {
  // Each as Chrome writes it, with the red, green and blue of its picture.
  const drawn: Record<string, string> = {
    'rgba(200, 30, 30, 0.4)': '200,30,30 0.4',
    'oklch(0.546 0.245 262.881)': '21,93,252 1',
    'oklch(0.627966 0.257704 29.2346 / 0.5)': '255,0,0 0.5',
    'oklch(0.5 none none)': '99,99,99 1',
    'oklab(0.522375 0.0704744 -0.13657)': '117,81,182 1',
    'lab(50 20 30)': '161,105,69 1',
    'lch(50 30 200)': '29,132,135 1',
    'color(srgb 0 0 0 / 0.4)': '0,0,0 0.4',
    'color(srgb-linear 0.5 0.5 0.5)': '188,188,188 1',
    'color(display-p3 1 0 0)': '255,0,0 1',
    'color(xyz-d65 0.5 0.5 0.5)': '204,183,180 1',
    'color(xyz-d50 0.5 0.5 0.5)': '190,185,207 1',
    'hsl(none 0% 50%)': '128,128,128 1',
    'rgb(none 128 none / none)': '0,128,0 0',
  };
  for (const [written, as] of Object.entries(drawn)) {
    const c = parseColor(written);
    assert.equal(c && `${[c.r, c.g, c.b].map(Math.round)} ${c.a}`, as, written);
  }
  for (const none of ['color(rec2020 0.5 0.5 0.5)', 'oklch(0.5 0.1)', 'color(srgb a b c)', 'oklch'])
    assert.equal(parseColor(none), undefined, none);
});

test('colours: RGB with transparency, compared by how different they look, written any way', async () => {
  assert.equal(await check('"#ff0000" color equals "red"'), true);
  assert.equal(await check('"rgb(254, 1, 0)" color equals "red"'), true, 'a difference no one can see');
  assert.equal(await check('"rgb(230, 40, 40)" color equals "red"'), false);
  assert.equal(await check('"rgb(230, 40, 40)" color is about "red"'), true);
  assert.equal(await check('"rgba(255, 0, 0, 0.5)" color equals "red"'), false, 'transparency counts');
  assert.equal(await check('"transparent" color equals "rgba(1, 2, 3, 0)"'), true);
  assert.throws(() => as('color', 'greater than', 'red', 'blue'), /have no order/);
  // In a line and in a text, each function a browser writes one by.
  for (const red of [
    'oklch(0.628 0.2577 29.23)',
    'oklab(0.628 0.2249 0.1258)',
    'lab(54.29 80.8 69.89)',
    'lch(54.29 106.84 40.86)',
    'color(srgb 1 0 0)',
  ]) {
    assert.equal(await check(`"${red}" color equals "red"`), true, red);
    assert.equal(await check(`"red" color equals "${red}"`), true, red);
    assert.deepEqual(valuesIn(`from ${red} to the lab(room 3), collab(1 2 3)`, 'color'), [red]);
  }
  // Converting: a colour already written in the form asked for stays exactly as it came.
  assert.equal(String(convert('rgb(255, 0, 0)', 'hex')), '#ff0000');
  assert.equal(String(convert('#FF0000', 'hex')), '#FF0000');
  assert.equal(String(convert('#ff000080', 'rgb')), 'rgba(255, 0, 0, 0.502)');
  assert.equal(String(convert('red', 'hsl')), 'hsl(0, 100%, 50%)');
  // The nearest CSS colour name, on request.
  assert.equal(String(convert('rgb(100, 149, 240)', 'color-name')), 'cornflowerblue');
  assert.deepEqual(JSON.parse(JSON.stringify(membersOf('#6495ed80', 'color'))), {
    red: 100,
    green: 149,
    blue: 237,
    alpha: 0.502,
    hex: '#6495ed80',
    name: 'cornflowerblue',
  });
});

test('conversions come from the definitions: to the parent and back, siblings through the parent', () => {
  // A variant reads what its parent reads: a time with seconds read as a minute-time.
  assert.equal(String(convert('10:05:30', 'minute-time')), '10:05');
  assert.equal(String(convert('9:30 PM', 'minute-time')), '9:30 PM', 'already one: kept as written');
  // Any type to any other through its text: a number written as a percentage.
  assert.equal(String(convert(12.5, 'percentage')), '12.5%');
  assert.equal(String(convert('2026-12-31T23:00', 'date')), '2026-12-31T23:00');
  // A value that is not one stops the step, never guessed and never kept as it was.
  assert.throws(() => convert('soon', 'duration'), /"soon" cannot be read as duration/);
  assert.throws(() => convert('99999', 'zip-code'), /no place has that ZIP code/);
  assert.throws(() => convert('x', 'uuid'), /cannot be read as uuid/);
  // A text in capitals, small letters, as true or false, as what a JSON text holds.
  assert.equal(String(convert('A-1', 'lowercase')), 'a-1');
  assert.equal(String(convert('a-1', 'uppercase')), 'A-1');
  assert.equal(convert('Yes', 'boolean'), true);
  assert.deepEqual(convert('{"total": 40}', 'json'), { total: 40 });
  assert.deepEqual(convert('total: 40', 'yaml'), { total: 40 });
  assert.deepEqual(convert('<o><id>7</id></o>', 'xml'), { o: { id: '7' } });
  assert.throws(() => convert('40 items', 'json'), /cannot be read as json/);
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
  const [read] = await new Evaluator(rgb).set(parseQuery('"{{c}}" hex', P).query);
  assert.equal(String('value' in read && read.value), '#ff0000');
});

test('the locale reads what is written its way: the date order, the decimal mark, what $ stands for', () => {
  try {
    // No locale: 03/04/2026 could be either, so it is not read; $ stands for itself.
    useLocale(() => ({}));
    assert.throws(() => as('date', 'equals', '03/04/2026', '2026-03-04'), /cannot be read as date/);
    assert.equal(as('money', 'equals', '$10', '$10.00'), true);
    assert.throws(
      () => as('money', 'equals', '$10', '10 USD'),
      (e: { possibleCause?: string }) => /no locale/.test(e.possibleCause ?? ''),
    );
    // 1,234 reads either way: only a locale reads it; 1,234.5 and 1,5 read alone.
    assert.throws(
      () => as('number', 'equals', '1,234', '1234'),
      (e: { possibleCause?: string }) => /Locale list/.test(e.possibleCause ?? ''),
    );
    assert.equal(as('number', 'equals', '1,234.5', '1234.5'), true);
    assert.equal(as('number', 'equals', '1,5', '1.5'), true);
    // us: month first, $ is USD.
    useLocale(() => ({ dateOrder: 'month-first', decimalMark: '.', currencySigns: { $: 'USD' } }));
    assert.equal(as('date', 'equals', '03/04/2026', '2026-03-04'), true);
    assert.equal(as('money', 'equals', '$10', '10 USD'), true);
    assert.equal(as('number', 'equals', '1,234.5', '1234.5'), true);
    // eu: day first, a decimal comma.
    useLocale(() => ({ dateOrder: 'day-first', decimalMark: ',' }));
    assert.equal(as('date', 'equals', '03/04/2026', '2026-04-03'), true);
    assert.equal(as('number', 'equals', '1.234,5', '1234,5'), true);
    assert.equal(as('number', 'greater than', '2,5', '2,25'), true);
    assert.equal(as('money', 'equals', '€1.234,50', '1234,50 EUR'), true);
    assert.throws(
      () => as('money', 'equals', '$5', '€5'),
      (e: { possibleCause?: string }) => /names no currency for \$/.test(e.possibleCause ?? ''),
    );
    // A zero begins no group of thousands: 0.125 is no 125.
    for (const t of ['0.125', '0.125.000', '-0.500'])
      assert.throws(() => plainOf(t, 'number'), /cannot be read as number/, t);
    assert.throws(() => plainOf('0.125%', 'percentage'), /cannot be read as percentage/);
    assert.throws(() => plainOf('$0.005', 'money'), /cannot be read as money/);
    assert.equal(plainOf('0,125', 'number'), 0.125);
    // An amount that names no currency is in the locale's own, and dollars are dollars.
    useLocale(() => ({ decimalMark: ',', currencySigns: { '€': 'EUR' } }));
    assert.equal(String(convert('40', 'money')), '€40,00');
    assert.equal(String(convert('40', 'dollar')), '$40,00');
    // A date that reads only one way needs no locale.
    useLocale(() => ({}));
    assert.equal(as('date', 'equals', '25/12/2026', '2026-12-25'), true);
  } finally {
    useLocale(() => ({}));
  }
});

test('a value that could be two is compared where the answer is the same for both, and else stops', async () => {
  assert.equal(compare('is', '1,234', 5), false);
  assert.equal(compare('greater than', '1,234', 1), true);
  assert.equal(compare('less than', '$1,234', '$1'), false);
  assert.equal(as('date', 'before', '03/04/2026', '2027-01-01'), true);
  assert.equal(as('duration', 'greater than', '1,500 hours 2 minutes', '1 hour'), true);
  assert.equal(as('integer', 'is', '1,234', 5), false);
  for (const [word, want] of [
    ['is', 1234],
    ['is', 1.234],
    ['greater than', 5],
  ] as const)
    assert.throws(() => compare(word, '1,234', want), /it could be 1234 or 1\.234/, `${word} ${want}`);
  assert.throws(() => as('integer', 'greater than', '1,234', 5), /it could be 1234 or 1\.234/);
  assert.throws(() => plainOf('1,234', 'number'), /it could be/, 'nothing is made of it');
  // Read as a type before it is compared, it is asked the same way.
  assert.equal(await check('"1,234" number is not 5'), true);
  assert.equal(await check('"1,234" number is between 1 and 2000'), true);
  await assert.rejects(() => check('"1,234" number is greater than 5'), /it could be 1234 or 1\.234/);
});

test('a check stops for a member that cannot be compared only where that member would decide it', async () => {
  const cells = ['$40', 'call us', '$1,234.50'];
  const over: Adapter<{ t: string }> = { ...adapter, find: async () => cells.map((t) => ({ t })) };
  const ask = async (src: string) => {
    const c = parseCheck(src, P);
    return (await new Evaluator(over).check(c.subject, c.claim)).pass;
  };
  assert.equal(await ask('any Cell is greater than "$50"'), true);
  assert.equal(await ask('at least 1 Cell is greater than "$50"'), true);
  assert.equal(await ask('no Cell is greater than "$50"'), false);
  assert.equal(await ask('every Cell is greater than "$50"'), false);
  for (const src of [
    'any Cell is greater than "$5000"',
    'no Cell is less than "$1"',
    'exactly 1 Cell is greater than "$50"',
  ])
    await assert.rejects(() => ask(src), /"call us"/, src);
});

test('what a type writes it reads back as it was, in every locale', () => {
  const locales = {
    none: {},
    us: { dateOrder: 'month-first', decimalMark: '.', currencySigns: { $: 'USD' } },
    eu: { dateOrder: 'day-first', decimalMark: ',' },
  } as const;
  const lost: string[] = [];
  try {
    for (const [locale, l] of Object.entries(locales)) {
      useLocale(() => l);
      for (const name of valueTypeNames()) {
        const d = valueTypeDef(name)!;
        const say = (what: string) => lost.push(`${locale} ${name}: ${what}`);
        for (let k = 0; d.generate && k < 25; k++) {
          const made = d.generate();
          if (!readValue(made, name).ok) say(`${made}, made up, does not read`);
        }
        const { write, unit } = d.write ? d : { ...d, write: undefined };
        if (!write) continue;
        const plains = Object.keys(d.reads ?? {}).flatMap((t) => {
          const r = readValue(t, name);
          return r.ok ? [r.plain] : [];
        });
        // Amounts of every length after the mark: three digits could be thousands.
        if (unit && plains.every((p) => typeof p === 'number')) plains.push(1.5, 7.559, 12.345, 1234.125);
        for (const p of plains) {
          if (name === 'calendar-span' && !Number.isInteger(p)) continue;
          const back = readValue(write(p), name);
          if (!back.ok || write(back.plain) !== write(p)) say(`${write(p)} for ${JSON.stringify(p)}`);
        }
      }
    }
    useLocale(() => locales.eu);
    assert.equal(String(convert('12,345', 'percentage')), '12,345%');
    assert.equal(String(convert('€1.234,50', 'code-amount')), 'EUR 1234,50');
    useLocale(() => ({}));
    assert.equal(String(convert('$0.50', 'amount-code')), '0.50 $');
    assert.equal(compare('is', plainOf('0.50 $', 'money'), plainOf('$0.50', 'money')), true);
    assert.equal(
      String(convert('2', 'millimeter')),
      '7.5590px',
      'three digits after the mark read either way',
    );
  } finally {
    useLocale(() => ({}));
  }
  assert.deepEqual(lost, []);
});

test('money is read with its sign behind it, its thousands parted by a point, a space or nothing', () => {
  const cents = (t: string, name = 'money') => {
    const r = readValue(t, name);
    return r.ok ? (r.plain as { n: number; cur: string }) : undefined;
  };
  // As Chrome writes 1234.5 euros for German, French and Spanish (its spaces do not break).
  for (const t of [
    '1.234,50 €',
    '1\u202f234,50\u00a0€',
    '1234,50 €',
    '1 234,50 €',
    '€ 1 234,50',
    '1 234,50 EUR',
  ])
    assert.deepEqual(cents(t), { n: 1234.5, cur: 'EUR' }, t);
  assert.deepEqual(cents('-1.234,50 €', 'euro-sign'), { n: -1234.5, cur: 'EUR' });
  assert.equal(compare('greater than', '1.234,50 €', '€1.000,00'), true);
  assert.equal(cents('1 23,50 €'), undefined);
  // In a text, a sign belongs to the amount it touches, and a space parts two numbers in front of one.
  assert.deepEqual(valuesIn('Qty 5 $10.00, then 10 € or 12 €', 'money'), ['$10.00', '10 €', '12 €']);
  assert.deepEqual(valuesIn('paid $5 200 times', 'money'), ['$5']);
});

test('digits a number cannot hold are not read as another one', () => {
  for (const t of [
    '90071992547409931',
    '12345678901234567890',
    '-12345678901234567890',
    '$90071992547409931',
    '1234567890.12345678',
    '0.123456789012345678',
  ])
    assert.throws(
      () => plainOf(t, t.startsWith('$') ? 'money' : 'number'),
      /more digits than a number holds/,
      t,
    );
  assert.throws(() => compare('is', '90071992547409931', 9007199254740992 * 10), /more digits than a number/);
  assert.throws(() => as('number', 'is', '0.123456789012345678', '0.123456789012345679'), /more digits/);
  assert.equal(compare('is', '90071992547409931', 5), false, 'far from it, what is lost is no matter');
  assert.equal(compare('greater than', '0.123456789012345678', 0), true);
  assert.equal(compare('is', '90071992547409931', '90071992547409930'), false, 'as text they are told apart');
  assert.equal(plainOf('9007199254740992', 'number'), 9007199254740992);
  assert.equal(plainOf('1e21', 'number'), 1e21);
  // Every number a program writes, and zeros behind it, say what a number holds.
  for (const n of [0.1 + 0.2, 1 / 3, 123456789.12345679, 5e-324, 2 ** 60 * 1.5])
    assert.equal(plainOf(String(n), 'number'), n);
  assert.equal(plainOf('12.500000000000000000', 'number'), 12.5);
  assert.equal(isOf('12345678901234567890', 'number'), true, 'it is one');
});

test('two maps are the same whatever the order of their keys; a list keeps its own', () => {
  assert.equal(compare('is', { a: 1, b: { c: 2, d: [1, 2] } }, '{"b": {"d": [1, 2], "c": 2}, "a": 1}'), true);
  assert.equal(compare('is', { a: 1, b: 2 }, { b: 2, a: 1 }), true);
  assert.equal(compare('is', { a: [1, 2] }, { a: [2, 1] }), false);
  assert.equal(compare('is', { a: 1 }, { a: 1, b: 2 }), false);
});

test('months and years are the units of calendar time', async () => {
  assert.equal(await check('"2026-12-31" date equals "2027-01-31" within 1 month'), true);
  assert.equal(await check('"2026-12-31" date equals "2027-02-28" within 1 month'), false);
  assert.equal(await check('"2026-12-31" date equals "2024-12-31" within 2 years'), true);
  assert.equal(String(convert('2', 'years')), '2 years');
  assert.equal(String(convert('18', 'month')), '18 months');
});

test('a value that cannot be read as its type stops an order word, never read as 0', () => {
  assert.throws(() => as('number', 'at least', 'abc', '0'), /"abc" cannot be read as number/);
  // A blank value (N/A, null, empty, a lone dash) is no value at all.
  assert.throws(() => as('number', 'at least', 'N/A', '0'), /"N\/A" is blank/);
  assert.throws(() => as('number', 'at least', ' null ', '0'), /is blank/);
  assert.throws(
    () => as('number', 'less than', 'abc', '5'),
    (e: { possibleCause?: string }) => /never read as 0/.test(e.possibleCause ?? ''),
  );
});

test('a value is read without asking which profiles or locale are in force, unless one of them settles it', (t) => {
  const asked = { profiles: 0, locale: 0 };
  t.after(() => {
    useProfilesInForce(() => []);
    useLocale(() => ({}));
    resetValueTypes();
  });
  // Each of these joins every setting in force, so a check over many cells would pay for it each time.
  useProfilesInForce(() => {
    asked.profiles++;
    return ['shop'];
  });
  useLocale(() => {
    asked.locale++;
    return {};
  });
  compare('equals', 'Bob', 'Bob');
  compare('greater than', '900', '12');
  writtenAs('hello there');
  convert('2026-01-01', 'date');
  assert.deepEqual(asked, { profiles: 0, locale: 0 });
  convert('$40', 'money');
  assert.equal(asked.profiles, 0);
  assert.ok(asked.locale <= 4, `asked the locale ${asked.locale} times for one amount`);
  // A type a profile defines is that profile's where it is in force.
  defineValueType({ name: 'code', writings: ['[a-z]+'] });
  defineValueType({ name: 'code', writings: ['[A-Z]+'] }, { profile: 'shop' });
  assert.equal(String(convert('ABC', 'code')), 'ABC');
  assert.ok(asked.profiles > 0);
});
