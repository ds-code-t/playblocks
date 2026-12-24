// A value that leaves the process and comes back as what it was: its type, its original and its plain
// form, whatever the locale there; a kept element with what it held.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { tempDir } from '../../scripts/testkit.ts';
import { convert, readAsOf, textOf, TypedValue, typeOf, useLocale } from '../lexicon/index.ts';
// The readers of JSON, YAML and XML, and what seals a masked text.
import '../steps/index.ts';
import { NamedElement, thingKept } from './element.ts';
import { isLargeRef, keepLarge, openLarge, useLargeLimit } from './large.ts';
import { runMap, saveToRun } from './runstore.ts';
import { saveValue } from './save.ts';
import { Scope } from './scope.ts';
import { cameAs, copyKept, fromJson, isWrittenValue, toJson, writeKept } from './written.ts';

const results = tempDir({ after }, 'pb-written-');
const before = process.env.PLAYBLOCKS_RESULTS_DIR;
process.env.PLAYBLOCKS_RESULTS_DIR = results;
after(() => {
  useLocale(() => ({}));
  if (before === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
  else process.env.PLAYBLOCKS_RESULTS_DIR = before;
});

const there = (v: unknown): unknown => fromJson(toJson(v)!);

test('a typed value is written with its type, its original and its plain form', () => {
  const due = convert('2026-12-24', 'date');
  assert.deepEqual(Object.keys(writeKept(due) as object), ['$type', '$original', '$plain']);
  const back = there({ order: { due, lines: [convert('$40', 'money'), 2, 'x', null] } }) as {
    order: { due: TypedValue & { month: number }; lines: unknown[] };
  };
  assert.ok(back.order.due instanceof TypedValue);
  assert.equal(`${back.order.due}`, '2026-12-24');
  assert.equal(back.order.due.month, 12);
  assert.equal(typeOf(back.order.lines[0]), 'money');
  assert.deepEqual(back.order.lines.slice(1), [2, 'x', null]);
  // Plain data is written as it is, whatever its keys.
  const plain = { $type: 'Shop.Order', id: 7, $schema: 'x', $original: undefined };
  assert.equal(toJson(plain), JSON.stringify(plain));
  assert.equal(isWrittenValue({ $type: 'date', $original: 'x', more: 1 }), false);
});

test('a pattern is one again, with its flags, wherever it stands', () => {
  const back = there({ of: [/a+/gi, /b/] }) as { of: RegExp[] };
  assert.deepEqual(back.of, [/a+/gi, /b/]);
  assert.deepEqual(writeKept(/a+/i), { $type: 'regex', $original: 'a+', $plain: 'i' });
  assert.deepEqual(copyKept(back), back);
});

test('one written in one locale means the same in another', () => {
  useLocale(() => ({ dateOrder: 'month-first', decimal: 'point' }));
  const sent = toJson([convert('12/10/2026', 'date'), convert('$1,234.50', 'money')])!;
  useLocale(() => ({ dateOrder: 'day-first', decimal: 'comma' }));
  const [due, price] = fromJson(sent) as [{ month: number }, { amount: number }];
  assert.equal(due.month, 12);
  assert.equal(price.amount, 1234.5);
  useLocale(() => ({}));
});

test('keys and lists read as JSON, YAML or XML keep the text they came as, until they hold something else', () => {
  const yaml = 'who: Ada\nwhat: [1, 2]\n';
  const back = there(convert(yaml, 'yaml')) as { who: string };
  assert.equal(textOf(back), yaml);
  assert.deepEqual(cameAs(back), { type: 'yaml', original: yaml });
  back.who = 'Bo';
  assert.match(textOf(back), /^who: Bo\n/);
});

test('a kept element is written with what it held, and is itself again in the process that wrote it alone', () => {
  let read = 0;
  const itself = { where: {} };
  const row = new NamedElement({
    type: 'Row',
    description: 'the 2nd Row',
    key: itself,
    value: 'Ada $40',
    parts: {
      text: () => (read++, 'Ada $40'),
      label: () => undefined,
      cells: () => ['Ada', convert('$40', 'money')],
    },
  });
  assert.equal(read, 0, 'its parts are read when they are asked for');
  assert.deepEqual(cameAs(row), { type: 'Row', original: 'the 2nd Row' });
  assert.equal(copyKept({ row }).row, row, 'it never changes, so a copy holds the same one');
  const back = there({ row }) as { row: NamedElement & { text: string; cells: unknown[] } };
  assert.ok(back.row instanceof NamedElement);
  assert.equal(`${back.row}`, 'Ada $40');
  assert.equal(back.row.text, 'Ada $40');
  assert.equal('label' in back.row, false);
  assert.equal(typeOf(back.row.cells[1]), 'money');
  const { key, ...kept } = thingKept(back.row);
  assert.equal(key, itself);
  // Another worker knows nothing of what that names.
  const far = fromJson(toJson(row)!.replace(/("\$held":)"[^"]+"/, '$1"of another"')) as NamedElement;
  assert.equal(thingKept(far).key, undefined);
  assert.equal(`${far}`, 'Ada $40');
  assert.equal(kept.description, 'the 2nd Row');
});

test('a written element is itself for as long as its page is, though nothing else keeps what it is found by', async () => {
  setFlagsFromString('--expose-gc');
  const clear = runInNewContext('gc') as () => void;
  const pages: object[] = [{}];
  const write = (where: object) =>
    toJson(new NamedElement({ type: 'Row', description: 'the Row', value: '', parts: {}, key: { where } }))!;
  const written = write(pages[0]!);
  const lost = write({});
  const itself = (text: string) => thingKept(fromJson(text) as NamedElement).key?.where;
  // What this turn made is let go in one after it.
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r, 1));
    clear();
  }
  assert.equal(itself(written), pages[0]);
  assert.equal(itself(lost), undefined, 'its page has gone');
});

test('the run map and a large value keep them so', () => {
  saveToRun('due', convert('12/24/2026', 'date'));
  assert.equal((runMap().read('due') as { day: number }).day, 24);
  const s = new Scope('test', 't');
  assert.equal(typeOf(s.get('due')), 'date', 'any scope reads the run map');
  useLargeLimit(() => 500);
  const all = Array.from({ length: 40 }, (_, i) => ({ id: i, due: convert('2026-12-24', 'date') }));
  const ref = keepLarge(all);
  assert.ok(isLargeRef(ref));
  assert.equal(typeOf((openLarge(ref) as typeof all)[39].due), 'date');
  useLargeLimit(() => undefined);
});

test('a save tells its listeners what a number came as; a part of one value is not changed by itself', () => {
  const s = new Scope('test', 't');
  saveValue(s, 'due', convert('2026-12-24', 'date'));
  assert.throws(() => saveValue(s, 'due.month', 3), /"due\.month" is a part of a date, which is not changed/);
  saveValue(s, 'order', { due: convert('2026-12-24', 'date') });
  assert.throws(() => saveValue(s, 'order.due.month', 3), /"order\.due\.month" is a part of a date/);
  saveValue(s, 'order.due', convert('2027-01-02', 'date'));
  assert.equal(readAsOf((s.get('order') as { due: unknown }).due)?.original, '2027-01-02');
});

test('a copy of what holds a function or a live object has those very ones, and data of its own', () => {
  class Live {
    go = () => 1;
  }
  const was = { list: ['a'], go: () => 1, live: new Live() };
  const copy = copyKept(was);
  copy.list.push('b');
  assert.deepEqual([was.list, copy.go === was.go, copy.live === was.live], [['a'], true, true]);
});

test('what holds itself is refused by name, never walked for ever', () => {
  const s = new Scope('test', 't');
  const ring: Record<string, unknown> = { n: 1 };
  ring.of = { ring };
  assert.throws(() => s.set('a', ring), /"a" cannot be kept: a\.of\.ring holds the value it is in/);
  assert.throws(() => saveValue(s, 'a', { ring }), /"a" cannot be kept/);
  const twice = { n: 1 };
  s.set('b', { x: twice, y: twice });
  assert.deepEqual(s.get('b'), { x: { n: 1 }, y: { n: 1 } });
});
