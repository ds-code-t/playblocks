import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  data,
  getWorkerScope,
  resetCatalog,
  resetLayers,
  resetTree,
  setOverride,
  step,
  withScope,
} from '../data/index.ts';
import { checkTemplate, resolve, takeHoles } from './index.ts';

test('the name after a source is read whole, and a | after it is refused with what to write', () => {
  process.env.PB_EXPR_NAME = 'home';
  process.env['PB,EXPR|(NAME)'] = 'odd';
  try {
    assert.equal(resolve('{{env:PB_EXPR_NAME}}'), 'home');
    assert.equal(resolve('{{env:PB,EXPR\\|(NAME)}}'), 'odd', 'a backslash makes the next character plain');
    assert.equal(resolve('{{env:$uppercase(PB_EXPR_NAME)}}'), 'HOME');
    for (const [text, says, write] of [
      [
        '{{env:PB_EXPR_NAME | upper}}',
        /"\|" in the name "PB_EXPR_NAME \| upper"/,
        '{{env:$uppercase(PB_EXPR_NAME)}}',
      ],
      ['{{secret:api-token | upper}}', /"\|" in the name/, '{{secret:$uppercase(`api-token`)}}'],
      ['{{run,test:user.name | upper}}', /"\|" in the name "name \| upper"/, '{{$uppercase(user.name)}}'],
      ['{{user.name | upper}}', /"\|" in the name "name \| upper"/, '{{$uppercase(user.name)}}'],
      ['{{file:apps/crm.yaml#url | upper}}', /nothing follows a file's path; save what the file holds/, ''],
    ] as const) {
      const [problem] = checkTemplate(text);
      assert.match(problem ?? '', says, text);
      assert.throws(() => resolve(text), { message: problem }, 'the same words when it runs');
      assert.ok(problem!.includes(write), problem);
      if (write) assert.deepEqual(checkTemplate(write), [], `what it says to write reads: ${write}`);
    }
    assert.throws(() => resolve('{{env:}}'), /a name is missing after "env:"/);
    assert.throws(() => resolve('{{nope,file:x}}'), /known layers/);
  } finally {
    delete process.env.PB_EXPR_NAME;
    delete process.env['PB,EXPR|(NAME)'];
  }
});

test('typed values: quoted numbers stay text, bare numbers are numbers', () => {
  assert.equal(resolve('{{"42"}}'), '42');
  assert.equal(resolve('{{42}}'), 42);
  assert.deepEqual(resolve('{{[1, "a"]}}'), [1, 'a']);
  assert.equal(resolve('{{$number("42")}}'), 42);
  assert.throws(() => resolve('{{$number("abc")}}'));
  assert.throws(() => resolve('{{$nope(x)}}'), /nope/);
});

test('a string of an expression is filled when it is reached, and what finds nothing stays as written', () => {
  const values = { who: 'Ada', n: 5, no: false, order: { lines: 3 }, part: 'lines' };
  const filled = (t: string) => [resolve(t, { values }), takeHoles()];
  assert.deepEqual(filled('{{$uppercase("Hi {{who}}, {{n}}")}}'), ['HI ADA, 5', []]);
  assert.deepEqual(filled('{{$trim(" a {{nope}} b ")}}'), ['a {{nope}} b', ['{{nope}}']]);
  assert.deepEqual(filled('x {{$trim(" {{nope}} b")}}'), ['x {{nope}} b', ['{{nope}}']]);
  // A string that is nothing but that reference has no value: a default stands in, else it is the hole.
  assert.deepEqual(filled('{{$default("{{nope}}", "Guest")}}'), ['Guest', []]);
  assert.deepEqual(filled('{{$trim("{{nope}}")}}'), [null, ['{{$trim("{{nope}}")}}']]);
  // A branch not taken is never looked up.
  assert.deepEqual(filled('{{(no ? "Hi {{nope}}" : "none")}}'), ['none', []]);
  // A string that names a step of a path is that name.
  assert.deepEqual(filled('{{$merge([order])."{{part}}"}}'), [3, []]);
});

test('history: saves keep every entry; reads give the latest; picks reach the rest', () => {
  withScope('step', 'loop', () => {
    const s = getWorkerScope().child('test', 't');
    void s;
  });
  const w = getWorkerScope();
  w.set('orderId', 'A1');
  w.set('orderId', '');
  w.set('orderId', 'C3');
  w.set('rows', [10, 20]);
  assert.equal(resolve('{{orderId}}'), 'C3');
  assert.deepEqual(resolve('{{$all(orderId)}}'), ['A1', '', 'C3']);
  assert.deepEqual(resolve('{{orderId[]}}'), ['A1', '', 'C3']);
  assert.equal(resolve('{{$at(orderId, 0)}}'), 'A1');
  assert.equal(resolve('{{$at(orderId, -2)}}'), '');
  assert.equal(resolve('{{$first(orderId)}}'), 'A1');
  assert.equal(resolve('{{$last(orderId)}}'), 'C3');
  assert.equal(resolve('{{$count(orderId)}}'), 3);
  assert.equal(resolve('{{$lastNonEmpty(orderId)}}'), 'C3');
  assert.deepEqual(resolve('{{rows}}'), [10, 20], 'a saved list is one entry');
  assert.equal(resolve('{{rows[1]}}'), 20, 'one entry: indexes go into the value');
  w.set('mixed', 'x');
  w.set('mixed', '7');
  assert.equal(resolve('{{$firstNumber(mixed)}}'), '7');
  assert.equal(resolve('{{$firstNonEmpty(nothing, "", "Guest")}}'), 'Guest');
  assert.equal(resolve('{{$default(nothing, "none")}}'), 'none');
  // A pick reads the history: rows was saved once, as one list.
  assert.deepEqual(resolve('{{$first(rows)}}'), [10, 20]);
});

test('layers: override first, step, test, run, the data tree; pinned and custom lists', async (t) => {
  const dir = tempDir(t, 'pb-layers-');
  mkdirSync(join(dir, 'data', 'deep'), { recursive: true });
  writeFileSync(join(dir, 'data', 'users.yaml'), 'admin:\n  name: Ada\n  role: owner\n');
  writeFileSync(join(dir, 'data', 'deep', 'more.yaml'), 'x: 1\n');
  writeFileSync(join(dir, 'package.json'), '{"name":"x"}');
  const cwd = process.cwd();
  process.chdir(dir);
  resetCatalog();
  resetTree();
  t.after(() => {
    process.chdir(cwd);
    resetCatalog();
    resetTree();
    resetLayers();
  });
  assert.equal(resolve('{{users.admin.name}}'), 'Ada', 'the data tree: data/users.yaml is users');
  assert.equal(resolve('{{deep.more.x}}'), 1, 'folders are part of the path');
  assert.equal(resolve('{{file:users.yaml#admin.role}}'), 'owner', 'file: is a path from the data root');
  assert.equal(resolve('{{package.name}}'), null, 'files outside the data root need file: or key:');
  const w = getWorkerScope();
  w.set('users', { admin: { name: 'RunAda' } });
  assert.equal(resolve('{{users.admin.name}}'), 'RunAda', 'run (worker) beats the data tree');
  assert.equal(resolve('{{data:users.admin.name}}'), 'Ada', 'pinned to the data tree');
  assert.equal(resolve('{{test,data:users.admin.name}}'), 'Ada', 'a custom list skips the run layer');
  setOverride('users', { admin: { name: 'Override' } });
  assert.equal(resolve('{{users.admin.name}}'), 'Override');
  assert.equal(resolve('{{run:users.admin.name}}'), 'RunAda');
  await step('order', async () => data.set('id', 'O-9'), { name: 'createOrder' });
  assert.equal(resolve('{{createOrder.id}}'), 'O-9');
  await assert.rejects(
    step('users', async () => {}, { name: 'users' }),
    /also a data key/,
  );
  // Two entries in one folder with one name (case and extension ignored) are an error naming both.
  writeFileSync(join(dir, 'data', 'Users.json'), '{"x":1}');
  resetTree();
  assert.throws(() => resolve('{{data:users.x}}'), /two entries share one name/);
});

test('JSONata inside {{ }}: filters, functions, positions, reaching into a result', () => {
  const values = {
    users: [
      { name: 'a', emails: ['a1', 'a2'], role: 'admin', addr: { city: 'X' } },
      { name: 'b', emails: ['b1'], role: 'admin', addr: { city: 'Y' } },
      { name: 'c', emails: ['c1'], role: 'x', addr: { city: 'Z' } },
    ],
    total: 120,
    s: 'Case 12-ab and Case 34-cd',
    patterns: { caseId: 'Case (\\d+)' },
  };
  const r = (q: string) => resolve(`{{${q}}}`, { values });
  assert.deepEqual(r('users[role="admin"].emails'), ['a1', 'a2', 'b1']);
  assert.deepEqual(r('users[role="admin"].[emails]'), [['a1', 'a2'], ['b1']]);
  assert.equal(r('(users[role="admin"])[0].addr.city'), 'X');
  assert.deepEqual(r('(users.name)[[0,2]]'), ['a', 'c']);
  assert.equal(r('$count(users[role="admin"])'), 2);
  assert.equal(r('(total > 100 ? "big" : "small")'), 'big', 'an expression at the top starts with (');
  assert.deepEqual(r('$match(s, $regex(patterns.caseId)).groups'), ['12', '34']);
  assert.equal(r('users[name="nobody"].email'), null, 'nothing found is null');
  assert.equal(r('$firstNonEmpty(users[name="nobody"].email, "x")'), 'x');
  assert.throws(() => r('firstNonEmpty(users.email, "x")'), /functions start with \$/);
  assert.equal(resolve('{{$default(users[name="nobody"], "none")}}', { values }), 'none');
  assert.throws(() => r('users['), /not closed/);
  assert.throws(() => resolve('{{$required(nothing)}}'), /nothing found for "nothing"/);
});

test('a value from a nested reference is used as a name, never as syntax', () => {
  const values = { users: { 'a-b': { email: 'x@y' }, 'o"r': { email: 'q' } }, who: 'a-b', odd: 'o"r' };
  assert.equal(resolve('{{users.{{who}}.email}}', { values }), 'x@y');
  assert.equal(resolve('{{users.{{odd}}.email}}', { values }), 'q');
});

test('an index picks among the saves of the map that has the name, whichever map that is', () => {
  const w = getWorkerScope();
  w.set('orders2', [{ id: 'A1' }]);
  w.set('orders2', [{ id: 'B2' }]);
  assert.equal(resolve('{{orders2[0].id}}'), 'A1');
  assert.equal(resolve('{{orders2.id}}'), 'B2');
  assert.equal(resolve('{{$count(orders2)}}'), 2);
  withScope('test', 't', () => {
    data.set('orders2', [{ id: 'C3' }]);
    assert.equal(resolve('{{orders2[0].id}}'), 'C3', 'the saves of a map further out are not counted');
  });
});

test('names a path reads as written: spaces, other alphabets, a leading digit, hyphens; Windows file paths', (t) => {
  const vals = { customer: { 'First Name': 'Ann', straße: 'Haupt' }, '2fa': { code: '123' } };
  assert.equal(resolve('{{customer.First Name}}', { values: vals }), 'Ann');
  assert.equal(resolve('{{customer.straße}}', { values: vals }), 'Haupt');
  assert.equal(resolve('{{2fa.code}}', { values: vals }), '123');
  assert.equal(resolve('{{order-items.first}}', { values: { 'order-items': { first: 2 } } }), 2);
  assert.equal(resolve('{{(a - b)}}', { values: { a: 5, b: 3 } }), 2, 'subtraction goes in parentheses');
  assert.equal(resolve("{{$default(nothing, 'x')}}"), 'x');
  assert.equal(
    resolve("{{$default(empty, 'x')}}", { values: { empty: '' } }),
    '',
    'an empty value is not missing',
  );
  const dir = tempDir(t, 'pb-fp-');
  mkdirSync(join(dir, 'sub'));
  writeFileSync(join(dir, 'sub', 'users.json'), '{"a":1}');
  writeFileSync(join(dir, 'queries.sql'), 'select 1');
  if (process.platform === 'win32') assert.equal(resolve('{{file:sub\\users.json#a}}', { cwd: dir }), 1);
  assert.equal(resolve('{{file:sub/users.json#a}}', { cwd: dir }), 1);
  assert.equal(resolve('{{file:queries.sql}}', { cwd: dir }), 'select 1');
  // Changing an object a template returned does not change the files layer.
  writeFileSync(join(dir, 'shared.json'), '{"x":{"n":1}}');
  const cwd0 = process.cwd();
  process.chdir(dir);
  resetCatalog();
  try {
    const x = resolve<{ n: number }>('{{shared.x}}');
    x.n = 99;
    assert.equal(resolve('{{shared.x.n}}'), 1);
  } finally {
    process.chdir(cwd0);
    resetCatalog();
  }
});

test('data files hold references that resolve when used; one written with a type keeps it; loops are errors', (t) => {
  const dir = tempDir(t, 'pb-refs-');
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(
    join(dir, 'data', 'order.yaml'),
    `total: 120
label: "Total {{order.total}}"
typed: { $type: data, $original: "{{order.total}}" }
asText: { $type: text, $original: "{{order.total}}" }
flag: { $type: boolean, $original: "yes" }
due: { $type: date, $original: "2026-12-24" }
later: { $type: date, $original: "{{order.due}}" }
reply: { $type: "Shop.Order", id: 7 }
`,
  );
  writeFileSync(join(dir, 'data', 'loop.yaml'), 'a: "{{loop.b}}"\nb: "{{loop.a}}"\n');
  writeFileSync(
    join(dir, 'data', 'bad.yaml'),
    'n: { $type: number, $original: "abc" }\nt: { $type: nmber, $original: "1" }\n',
  );
  const cwd = process.cwd();
  process.chdir(dir);
  resetTree();
  t.after(() => {
    process.chdir(cwd);
    resetTree();
  });
  assert.equal(resolve('{{order.label}}'), 'Total 120');
  assert.equal(resolve('{{order.typed}}'), 120);
  assert.equal(resolve('{{order.asText}}'), '120');
  assert.equal(resolve('{{order.flag}}'), true);
  assert.throws(() => resolve('{{loop.a}}'), /reference loop/);
  assert.equal(resolve('{{order.due.month}}'), 12);
  assert.equal(resolve('{{(order.later = order.due)}}'), true);
  assert.deepEqual(
    resolve('{{order.reply}}'),
    { $type: 'Shop.Order', id: 7 },
    'plain data, whatever its keys',
  );
  assert.throws(() => resolve('{{bad.n}}'), /"abc" cannot be read as number.*\(bad\.n\)/);
  assert.throws(() => resolve('{{bad.t}}'), /"nmber" is no value type \(bad\.t\)/);
});
