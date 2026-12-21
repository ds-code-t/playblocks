import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maskText, reference, resolve } from '../template/index.ts';
import { styleDictionary } from './tables.ts';

// The page is served the style dictionary and loads the template module's reader as window.pbRef;
// here both are set before the page script runs.
Object.assign(globalThis, { pbStyleDictionary: styleDictionary(), pbRef: reference });
const PAGE_SCRIPT: string = './site/pills.js';
await import(PAGE_SCRIPT);

type Parts = Record<string, unknown>;
const P = (
  globalThis as unknown as {
    pbPills: {
      parse(t: string): Parts;
      write(p: Parts): string;
      changes(p: Parts): string[];
      look(t: string): { family: string; label: string; changed: boolean };
      switchOf(t: string): { on: boolean; flipped: string } | undefined;
      maskOf(t: string, quoted?: boolean): { on: boolean; text: string; quoted: boolean } | undefined;
      positionIndex(s: string): string;
      positionSpec(s: string): string | undefined;
      joinPath(s: string[]): string;
      listItems(s: string): string[];
    };
  }
).pbPills;

test('every pill form reads back as written', () => {
  for (const t of [
    'Save',
    '{{"hello"}}',
    '{{42}}',
    '{{true}}',
    '{{null}}',
    '{{[1, 2]}}',
    '{{users.alice.name}}',
    '{{run,test:users.alice.name}}',
    '{{$ifEmpty($default(nickname, "Guest"), "none")}}',
    '{{$all(orderId)}}',
    '{{run,test:$default(users.admin.role, "nobody")}}',
    '{{key:$default(appSettings.nickname, "Guest")}}',
    '{{(price * qty)}}',
    '{{($all(nums))[1]}}',
    '{{(users[role="admin"])[1]}}',
    '{{(users[role="admin"])[[0,2..6]].addr.city}}',
    '{{file:users/alice.yaml#name}}',
    '{{key:adminUser.name}}',
    '{{page: elements[checked].name}}',
    '{{$key($key(users, "Alice"), "name")}}',
    '{{$required(x)}}',
  ])
    assert.equal(P.write(P.parse(t)), t, t);
});

test('grey pills, values with types', () => {
  assert.equal(P.look('Save').family, 'grey');
  assert.equal(P.look('{{"Save"}}').family, 'text');
  assert.deepEqual(P.parse('{{42}}'), { kind: 'value', type: 'number', value: '42' });
  assert.deepEqual(P.parse("{{'a b'}}"), { kind: 'value', type: 'text', value: 'a b' });
  assert.equal(P.write({ kind: 'value', type: 'text', value: 'say "hi"' }), '{{"say \\"hi\\""}}');
  assert.equal(resolve(P.write({ kind: 'value', type: 'text', value: 'say "hi"' })), 'say "hi"');
});

test('a true-or-false value is a switch: which it is, and the other one as written', () => {
  assert.deepEqual(P.switchOf('{{true}}'), { on: true, flipped: '{{false}}' });
  assert.deepEqual(P.switchOf('{{false}}'), { on: false, flipped: '{{true}}' });
  // Flipping twice gives the value back.
  assert.equal(P.switchOf(P.switchOf('{{true}}')!.flipped)!.flipped, '{{true}}');
  // Words, a text that says true, a number, a reference and a true-or-false rule are not switches.
  for (const t of ['true', '{{"true"}}', '{{1}}', '{{done}}', '{{$truthy(done)}}', '{{run:true}}'])
    assert.equal(P.switchOf(t), undefined, t);
});

test('positions count from one and write the zero-based form around the whole query', () => {
  assert.equal(P.positionIndex('2'), '[1]');
  assert.equal(P.positionIndex('1,3-7'), '[[0,2..6]]');
  assert.equal(P.positionIndex('-1'), '[-1]');
  assert.equal(P.positionSpec('[[0,2..6]]'), '1,3-7');
  assert.throws(() => P.positionIndex('0'));
  const t = P.write({ kind: 'ref', layers: null, base: 'nums', wraps: [{ pos: '1,3-4' }] });
  assert.equal(t, '{{(nums)[[0,2..3]]}}');
  assert.deepEqual(resolve(t, { values: { nums: [10, 20, 30, 40, 50] } }), [10, 30, 40]);
  const reach = P.write({
    kind: 'ref',
    layers: null,
    base: 'users[role="admin"]',
    wraps: [{ pos: '1', reach: 'addr.city' }],
  });
  assert.equal(
    resolve(reach, {
      values: {
        users: [
          { role: 'admin', addr: { city: 'X' } },
          { role: 'admin', addr: { city: 'Y' } },
        ],
      },
    }),
    'X',
  );
});

test('a changed lookup carries a marker with the difference', () => {
  assert.deepEqual(P.changes(P.parse('{{users.alice}}')), []);
  assert.match(P.changes(P.parse('{{run,test:x}}')).join(), /custom order/);
  assert.match(P.changes(P.parse('{{test,run:x}}')).join(), /skips/);
  assert.match(P.changes(P.parse('{{data:x}}')).join(), /pinned/);
  assert.match(P.changes(P.parse('{{$default(x, "a")}}')).join(), /default/);
  assert.ok(P.look('{{run,test:x}}').changed);
  assert.ok(P.look('{{run,test:x}}').label.startsWith('•'));
});

test('defaults, picks and required are $ wrappers that resolve', () => {
  const p = P.parse('{{$required($ifEmpty($default($all(n), "d"), "e"))}}');
  assert.equal(p.pick, 'all');
  assert.equal(p.def, 'd');
  assert.equal(p.ifEmpty, 'e');
  assert.equal(p.required, true);
  assert.equal(p.base, 'n');
  assert.equal(P.parse('{{(price * qty)}}').kind, 'expr');
  assert.equal(P.write({ kind: 'expr', base: 'price * qty' }), '{{(price * qty)}}');
  assert.equal(P.write({ kind: 'expr', base: '$sum(rows.total)' }), '{{$sum(rows.total)}}');
  assert.equal(P.look('{{(price * qty)}}').family, 'function');
  const t = P.write({ kind: 'ref', layers: null, base: 'nick', wraps: [], def: 'Guest', ifEmpty: 'none' });
  assert.equal(resolve(t, { values: {} }), 'Guest');
  assert.equal(resolve(t, { values: { nick: '' } }), 'none');
});

test('ignore case writes $key and reads back', () => {
  const t = P.write({ kind: 'ref', layers: null, base: 'users.Alice.name', wraps: [], ignoreCase: true });
  assert.equal(t, '{{$key($key(users, "Alice"), "name")}}');
  assert.equal(resolve(t, { values: { users: { alice: { name: 'A' } } } }), 'A');
  assert.equal(P.parse(t).ignoreCase, true);
});

test('tree paths backtick awkward names; list pills split items', () => {
  assert.equal(P.joinPath(['order-items', '0', 'name']), '`order-items`[0].name');
  assert.equal(P.joinPath(['users', 'i']), 'users.`i`');
  assert.deepEqual(P.listItems('["a", "b,c", 3]'), ['"a"', '"b,c"', '3']);
});

test('a true-or-false pill carries its own rule', () => {
  for (const [t, truth] of [
    ['{{$truthy(loggedIn)}}', 'truthy'],
    ['{{$hasValue($default(note, "x"))}}', 'hasValue'],
    ['{{$hasNoValue(note)}}', 'hasNoValue'],
    ['{{$asWritten(n)}}', 'asWritten'],
  ] as const) {
    const p = P.parse(t);
    assert.equal(p.truth, truth, t);
    assert.equal(P.write(p), t);
    assert.ok(P.changes(p).some((c) => c.startsWith('read as true or false')));
  }
  assert.equal(resolve('{{$truthy("0.0")}}', { values: {} }), false);
  assert.equal(resolve('{{$asWritten("0")}}', { values: {} }), true);
  assert.equal(resolve('{{$hasNoValue(" ")}}', { values: {} }), true);
});

test('"as JSON text" is the outermost wrapper of a pill', () => {
  const t = '{{$jsonText($default(order, "x"))}}';
  const p = P.parse(t);
  assert.equal(p.asJson, true);
  assert.equal(P.write(p), t);
  assert.ok(P.changes(p).includes('sent as JSON text'));
  assert.equal(resolve('{{$jsonText({"a": [1, 2]})}}', { values: {} }), '{"a":[1,2]}');
});

test('reserved objects are their own pills, written back unchanged', () => {
  for (const [text, label] of [
    ['{{$INITIATOR.os.version}}', 'INITIATOR › os.version'],
    ['{{$BROWSERS[owner = "alice"].tab.title}}', 'BROWSERS › [owner = "alice"].t…'],
    ['{{$BUILD}}', 'BUILD'],
  ]) {
    const p = P.parse(text);
    assert.equal(p.kind, 'reserved');
    assert.equal(P.write(p), text);
    assert.equal(P.look(text).family, 'reserved');
    assert.equal(P.look(text).label, label);
  }
  // Lowercase $ names stay record fields and functions.
  assert.notEqual(P.parse('{{$status}}').kind, 'reserved');
});

test('the value-style dictionary: where a value comes from and whether it can change', () => {
  const S = P as unknown as {
    styleOf(t: string): string;
    known: {
      reserved: Record<string, string>;
      constants: Set<string>;
      secrets: Set<string>;
      dataKeys: Set<string>;
    };
    STYLES: Record<string, { label: string; help: string }>;
  };
  S.known.reserved.BUILD = 'constant';
  S.known.reserved.CART = 'live';
  S.known.constants.add('baseEnv');
  S.known.secrets.add('pw');
  S.known.dataKeys.add('users');
  const cases: [string, string][] = [
    ['{{$INITIATOR.os.name}}', 'run-constant'],
    ['{{$BUILD.version}}', 'run-constant'],
    ['{{$BROWSER.tab.title}}', 'live'],
    ['{{$CART}}', 'live'],
    ['{{file: data/users.yaml#ada}}', 'external'],
    ['{{users.ada.email}}', 'external'],
    ['{{baseEnv}}', 'constant'],
    ['{{pw}}', 'secret'],
    ['{{$mask(total)}}', 'secret'],
    ['{{$mask("hunter2")}}', 'secret'],
    ['{{total}}', 'normal'],
    ['plain words', 'normal'],
  ];
  for (const [t, want] of cases) assert.equal(S.styleOf(t), want, t);
  for (const id of ['normal', 'external', 'run-constant', 'constant', 'fixed', 'live', 'secret'])
    assert.ok(S.STYLES[id]?.help, id);
});

test('a value is masked where it is used, and shown again as it was', () => {
  // The value's words, whether they stood in quotes, and the value masked (with its quotes).
  const cases: [string, boolean, string, boolean][] = [
    ['hunter2', true, '{{$mask("hunter2")}}', false],
    ['the "Save" Button', true, '{{$mask("the \\"Save\\" Button")}}', false],
    ["it's }} here", true, '{{$mask("it\'s }} here")}}', false],
    ['5', true, '{{$mask("5")}}', false],
    ['5', false, '{{$mask(5)}}', false],
    ['{{pw}}', true, '{{$mask(pw)}}', true],
    ['{{pw}}', false, '{{$mask(pw)}}', false],
    ['{{$default(users.alice.pw, "x")}}', false, '{{$mask($default(users.alice.pw, "x"))}}', false],
    ['Order {{id}}', true, '{{$mask("Order {{id}}")}}', false],
    // A reference that names its layers or its source goes in as text: a function takes a query.
    ['{{run,test:pw}}', true, '{{$mask("{{run,test:pw}}")}}', false],
    ['{{env:TOKEN}}', true, '{{$mask("{{env:TOKEN}}")}}', false],
  ];
  for (const [text, quoted, masked, inQuotes] of cases) {
    assert.equal(P.maskOf(text, quoted)?.on, false, text);
    assert.deepEqual(P.maskOf(text, quoted), { on: false, text: masked, quoted: inQuotes }, text);
    assert.deepEqual(P.maskOf(masked, inQuotes), { on: true, text, quoted }, masked);
  }
  // Nothing to mask in: no words, a word that is no value, and true, false and null, whose words stand
  // everywhere in a log.
  for (const [text, quoted] of [
    ['', true],
    [' ', true],
    ['visible', false],
    ['{{true}}', true],
    ['{{false}}', false],
    ['{{null}}', false],
  ] as const)
    assert.equal(P.maskOf(text, quoted), undefined, text);
  // Only a value masked as a whole is masked: a query that masks a part of it goes in whole.
  assert.equal(P.maskOf('{{$mask(a) & $mask(b)}}')?.on, false);
});

test('a masked value is used as it is and shows as stars', () => {
  const values = { pw: 'hunter2-pw', id: 'A-4711', n: 123456 };
  for (const [text, quoted, used] of [
    ['s3cret-word', true, 's3cret-word'],
    ['{{pw}}', true, 'hunter2-pw'],
    ['Order {{id}}', true, 'Order A-4711'],
    ['{{n}}', false, 123456],
    ['a "b" c\'d', true, 'a "b" c\'d'],
  ] as const) {
    const masked = P.maskOf(text, quoted)!.text;
    assert.equal(resolve(masked, { values }), used, masked);
    assert.equal(maskText(`typed ${used}.`), 'typed ******.', masked);
  }
});

test('only a real template is a pill: whitespace just inside a brace or a line break is plain text', () => {
  assert.equal(P.parse('{{price}}').kind, 'ref');
  assert.equal(P.parse('{{price * 2}}').kind !== 'plain' && P.parse('{{price * 2}}').kind !== 'mixed', true);
  for (const t of ['{{ price }}', '{{price }}', '{{ price}}', '{{pri\nce}}'])
    assert.notEqual(P.parse(t).kind, 'ref', t);
});

test('tagged literals show as pills labelled with their tag; a mask never shows its text', () => {
  const L = (globalThis as unknown as { pbPills: { look(t: string): { family: string; label: string } } })
    .pbPills;
  assert.deepEqual([L.look('[~raw: {{x}}~]').family, L.look('[~raw: {{x}}~]').label], ['raw', 'raw: {{x}}']);
  assert.equal(L.look('[~mask: pbm-lq3x9k-4f8a2c1d~]').label, 'mask: pbm-lq3x9k-4f8a2c1d');
  assert.equal(L.look('[~mask: hunter2~]').label, 'mask: ••••••');
  assert.equal(L.look('[~~raw: a~]b~~]').label, 'raw: a~]b');
  assert.equal(L.look('C:\\[~raw: {{dir}}~]').family, 'tagged');
});
