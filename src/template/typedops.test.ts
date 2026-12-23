import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NamedElement } from '../data/index.ts';
import { convert, TypedValue, useLocale } from '../lexicon/index.ts';
import { convertDataType, displayTagged, forUse, maskText, registerFunction, resolve } from './index.ts';

const values = {
  due: convert('2026-12-24', 'date'),
  today: convert('2026-12-22', 'date'),
  wait: convert('90 minutes', 'duration'),
  price: convert('$40', 'money'),
  tax: convert('$2.50', 'money'),
  euros: convert('40 EUR', 'money'),
  pounds: convert('40 GBP', 'money'),
  phone: convert('(602) 555-0143', 'phone'),
  days: [convert('12/30/2026', 'date'), convert('2026-01-02', 'date')],
  text: 'x',
  n: 3,
  ticked: new NamedElement({ type: 'Checkbox', description: 'the 1st Checkbox', value: false, parts: {} }),
  row: new NamedElement({
    type: 'Row',
    description: 'the 1st Row',
    value: 'Ada $40',
    parts: { label: () => 'Ada', attribute: () => ({ href: '/ada' }) },
  }),
};
const r = (expr: string) => resolve(`{{${expr}}}`, { values });

test('a typed value alone is itself; its parts are read by name', () => {
  assert.ok(r('due') instanceof TypedValue);
  assert.equal(r('due.month'), 12);
  assert.equal(r('due.type'), 'date');
  assert.equal(r('due.original'), '2026-12-24');
  assert.equal(r('phone.area-code'), '602');
  assert.equal(resolve('Due {{due}}', { values }), 'Due 2026-12-24');
  assert.equal(JSON.stringify(resolve('{{price}}', { values })), '"$40"');
});

test('each operator with a typed side goes by its type', () => {
  for (const [expr, want] of [
    ['(due > today)', true],
    ['(due < today)', false],
    ['(due >= due)', true],
    ['(due <= today)', false],
    ['(due = "2026-12-24")', true],
    ['(due = "24.12.2026")', true],
    ['("24/12/2026" = due)', true],
    ['(due != today)', true],
    ['(due = "soon")', false],
    ['(due = gone)', false],
    ['(due < gone)', null],
    ['(due > "2026-01-01")', true],
    ['(wait > "1 hour")', true],
    ['(wait = "1h30m")', true],
    ['(price = 40)', true],
    ['(price > 39.5)', true],
    ['(price < tax)', false],
    ['(phone = "602-555-0143")', true],
    ['(due in days)', false],
    ['("2026-12-30" in days)', true],
    ['(due & "!")', '2026-12-24!'],
    ['("by " & price)', 'by $40'],
    ['(row & "!")', 'Ada $40!'],
    ['(row = "Ada $40")', true],
    ['(ticked and true)', false],
    ['(ticked ? "yes" : "no")', 'no'],
    ['($not(ticked))', true],
    // With nothing typed, JSONata's own rules hold.
    ['(n + 1)', 4],
    ['(n = "3")', false],
    ['(text & n)', 'x3'],
    ['([1, 2] = [1, 2])', true],
    ['(n in [1, 3])', true],
    ['(gone & "x")', 'x'],
  ] as const)
    assert.deepEqual(r(expr), want, expr);
  assert.throws(() => r('(due > "soon")'), /"soon" has none/);
  assert.throws(() => r('(price > due)'), /"2026-12-24" has none/);
  assert.throws(() => r('(n > text)'), /either side of operator ">" must be of the same data type/);
});

test('+ and - go by what the type on the left takes, and give one of that type', () => {
  for (const [expr, want] of [
    ['(due + "3 days")', '2026-12-27'],
    ['(due - "1 month")', '2026-11-24'],
    ['(due + wait)', '2026-12-24T01:30:00Z'],
    ['(wait + "30 minutes")', '2 hours'],
    ['(price + tax)', '$42.50'],
    ['(price - 0.5)', '$39.50'],
    ['(due + "3 days" - "3 days")', '2026-12-24'],
  ] as const)
    assert.equal(String(r(expr)), want, expr);
  assert.equal(r('((due + "8 days").year)'), 2027);
  const refused = (expr: string, message: RegExp, cause?: RegExp) =>
    assert.throws(
      () => r(expr),
      (e: Error & { possibleCause?: string }) =>
        message.test(e.message) && (!cause || cause.test(e.possibleCause ?? '')),
      expr,
    );
  refused(
    '(due + 3)',
    /"3" is not added to a date, which takes a duration or a calendar-span/,
    /says no unit/,
  );
  refused('(price + euros)', /\$ and EUR cannot be added: nothing says which currency \$ is/);
  refused('(pounds + euros)', /GBP and EUR are not added: no rate/);
  refused('(n + price)', /"\$40" is not added to a number/);
  refused('(phone + 1)', /a phone takes nothing/);
  refused('(price * 2)', /"\*" works on numbers, and "\$40" is a money/, /x\.amount \* 2/);
  refused('(wait / 1000)', /is a duration/, /x\.plain \/ 2/);
  assert.equal(r('(price.amount * 2)'), 80);
});

test('each value type is a function; a function that knows no types is given what a value stands for', () => {
  assert.equal(r('$date("2026-12-24").day'), 24);
  assert.equal(String(r('$money("40")')), '$40.00');
  assert.equal(r('$zipCode("10001").state'), 'NY');
  assert.equal(r('$as("16px", "length").type'), 'length');
  assert.equal(r('$number("1,234.50")'), 1234.5);
  assert.equal(r('$boolean("Yes")'), true);
  assert.equal(r('$default($number(gone), 7)'), 7);
  assert.throws(() => r('$number("12 items")'), /cannot be read as number/);
  assert.throws(() => r('$zipCod("10001")'), /unknown function "zipCod"/);
  assert.throws(() => r('$fee(due, 0.2)'), /unknown function "fee"/);
  assert.throws(() => r('$zipCode("10001", "NY")'), /\$zipCode takes one value, the zip-code to read/);
  assert.equal(r('$substring(due, 0, 4)'), '2026');
  assert.equal(r('$uppercase(row)'), 'ADA $40');
  assert.equal(r('$join(days, " to ")'), '12/30/2026 to 2026-01-02');
  assert.equal(r('$count(days)'), 2);
  assert.equal(r('$map(days, function($d) { $d.year })[0]'), 2026);
  assert.equal(r('$formatTime(due, "dd MMM")'), '24 Dec');
  assert.equal(r('($f := function($x) { $x + 1 }; $f(2))'), 3, 'a function an expression makes itself');
  assert.equal(r('(due ~> $formatTime("yyyy"))'), '2026');
  assert.equal(r('(price ~> $string)'), '$40');
  registerFunction('shout', (v) => `${typeof v} ${String(v)}!`);
  assert.equal(r('$shout(due)'), 'string 2026-12-24!');
  assert.deepEqual(r('({ "for": due })'), { for: values.due });
});

test('typed values are sorted by their type', () => {
  assert.deepEqual((r('(days^($))') as unknown[]).map(String), ['2026-01-02', '12/30/2026']);
  assert.deepEqual((r('$sort(days)') as unknown[]).map(String), ['2026-01-02', '12/30/2026']);
  assert.deepEqual(r('$sort([3, 1, 2])'), [1, 2, 3]);
});

test('a masked text in an expression is what it hides, and what is made of it is masked', () => {
  const pin = convertDataType('7305918', 'mask');
  const word = convertDataType('Wombat-9', 'mask');
  const m = (expr: string) => resolve(`{{${expr}}}`, { values: { pin, word } });
  assert.equal(m('$number(pin)'), 7305918);
  assert.equal(m('$length(word)'), 8);
  const loud = m('$uppercase(word)');
  assert.match(String(loud), /^\[~mask: pbm-/);
  assert.equal(forUse(loud), 'WOMBAT-9');
  assert.equal(maskText('it is WOMBAT-9'), 'it is ******');
  assert.equal(m('(word = "Wombat-9")'), true);
  assert.equal(m('($number(pin) > 5)'), true);
  assert.match(displayTagged(String(m('("a " & word)'))), /^a \[~mask: pbm-/);
  assert.equal(m('$uppercase("plain")'), 'PLAIN');
});

test('a typed value keeps what it is in another locale', () => {
  try {
    useLocale(() => ({ dateOrder: 'month-first' }));
    const due = convert('12/10/2026', 'date');
    useLocale(() => ({ dateOrder: 'day-first' }));
    assert.equal(resolve('{{due.month}}', { values: { due } }), 12);
    assert.equal(resolve('{{(due = "10/12/2026")}}', { values: { due } }), true);
    assert.equal(resolve('{{due}}!', { values: { due } }), '12/10/2026!');
  } finally {
    useLocale(() => ({}));
  }
});
