import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  finishStep,
  getWorkerScope,
  resetCatalog,
  resetLayers,
  resetTree,
  setOverride,
  withScope,
} from '../data/index.ts';
import { formatExpr, parseExpr, resolve } from './index.ts';

test('the expression grammar: values, lists, objects, functions, pipes, escapes', () => {
  const round = (s: string) => formatExpr(parseExpr(s));
  assert.equal(round('orderId | all'), 'orderId | all');
  assert.equal(round('firstNonEmpty(user.name, "Guest")'), 'firstNonEmpty(user.name, "Guest")');
  assert.equal(round('run,data:users.admin.name'), 'run,data:users.admin.name');
  assert.equal(round('[1, "two", true, null, {a: 1}]'), '[1, "two", true, null, {a: 1}]');
  assert.equal(round('orderId | default("none")'), 'orderId | default("none")');
  assert.equal(round('a\\|b'), 'a\\|b', 'an escaped pipe stays in the key');
  assert.equal(round('"say \\"hi\\""'), '"say \\"hi\\""');
  assert.deepEqual(parseExpr('\'say "hi"\''), { t: 'lit', v: 'say "hi"' });
  assert.throws(() => parseExpr('a |'), /a function name/);
  assert.throws(() => parseExpr('"open'), /closing/);
  assert.throws(() => parseExpr('a\\'), /after the backslash/);
  assert.throws(() => parseExpr('nope,file:x'), /known layers/);
});

test('typed values: quoted numbers stay text, bare numbers are numbers', () => {
  assert.equal(resolve('{{"42"}}'), '42');
  assert.equal(resolve('{{42}}'), 42);
  assert.deepEqual(resolve('{{[1, "a"]}}'), [1, 'a']);
  assert.equal(resolve('{{"42" | number}}'), 42);
  assert.throws(() => resolve('{{"abc" | number}}'), /not a number/);
  assert.throws(() => resolve('{{x | nope}}'), /unknown function "nope"/);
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
  assert.deepEqual(resolve('{{orderId | all}}'), ['A1', '', 'C3']);
  assert.deepEqual(resolve('{{orderId[]}}'), ['A1', '', 'C3']);
  assert.equal(resolve('{{orderId | at(0)}}'), 'A1');
  assert.equal(resolve('{{orderId | at(-2)}}'), '');
  assert.equal(resolve('{{orderId | first}}'), 'A1');
  assert.equal(resolve('{{orderId | count}}'), 3);
  assert.deepEqual(resolve('{{rows}}'), [10, 20], 'a saved list is one entry');
  assert.equal(resolve('{{rows[1]}}'), 20, 'one entry: indexes go into the value');
  w.set('mixed', 'x');
  w.set('mixed', '7');
  assert.equal(resolve('{{mixed | firstNumber}}'), '7');
  assert.equal(resolve('{{firstNonEmpty(nothing, "", "Guest")}}'), 'Guest');
  assert.equal(resolve('{{nothing | default("none")}}'), 'none');
});

test('layers: override first, step, test, run, finished steps, the data tree; pinned and custom lists', (t) => {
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
  finishStep('createOrder', { id: 'O-9' });
  assert.equal(resolve('{{createOrder.id}}'), 'O-9');
  assert.equal(resolve('{{steps:createOrder.id}}'), 'O-9');
  assert.throws(() => finishStep('users', { x: 1 }), /also a data key/);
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
  assert.equal(r('total > 100 ? "big" : "small"'), 'big');
  assert.deepEqual(r('$match(s, $regex(patterns.caseId)).groups'), ['12', '34']);
  assert.equal(r('users[name="nobody"].email'), null, 'nothing found is null');
  assert.equal(r('firstNonEmpty(users[name="nobody"].email, "x")'), 'x', 'old calls work without $');
  assert.equal(resolve('{{users[name="nobody"] | default("none")}}', { values }), 'none');
  assert.throws(() => r('users['), /bad query/);
  assert.throws(() => resolve('{{nothing | required}}'), /nothing found/);
});

test('a value from a nested reference is used as a name, never as syntax', () => {
  const values = { users: { 'a-b': { email: 'x@y' }, 'o"r': { email: 'q' } }, who: 'a-b', odd: 'o"r' };
  assert.equal(resolve('{{users.{{who}}.email}}', { values }), 'x@y');
  assert.equal(resolve('{{users.{{odd}}.email}}', { values }), 'q');
});

test('history indexes stay within a test; worker values index into the value', () => {
  const w = getWorkerScope();
  w.set('orders2', [{ id: 'A1' }]);
  w.set('orders2', [{ id: 'B2' }]);
  assert.equal(
    resolve('{{orders2[0].id}}'),
    'B2',
    'another test saving the same worker key does not shift indexes',
  );
  assert.equal(resolve('{{orders2 | count}}'), 2);
  withScope('step', 's', () => {
    const s = getWorkerScope().child('test', 't').child('step', 'x');
    void s;
  });
});

test('older keys keep working: spaces, other alphabets, a leading digit, Windows file paths', (t) => {
  const vals = { customer: { 'First Name': 'Ann', straße: 'Haupt' }, '2fa': { code: '123' } };
  assert.equal(resolve('{{customer.First Name}}', { values: vals }), 'Ann');
  assert.equal(resolve('{{customer.straße}}', { values: vals }), 'Haupt');
  assert.equal(resolve('{{2fa.code}}', { values: vals }), '123');
  assert.equal(resolve("{{nothing | default('x')}}"), 'x');
  assert.equal(
    resolve("{{empty | default('x')}}", { values: { empty: '' } }),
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

test('data files hold references that resolve when used; $VALUE keeps the type; loops are errors', (t) => {
  const dir = tempDir(t, 'pb-refs-');
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(
    join(dir, 'data', 'order.yaml'),
    'total: 120\nlabel: "Total {{order.total}}"\ntyped:\n  $VALUE: "{{order.total}}"\nasText:\n  $TEXT: "{{order.total}}"\nflag:\n  $BOOLEAN: "true"\n',
  );
  writeFileSync(join(dir, 'data', 'loop.yaml'), 'a: "{{loop.b}}"\nb: "{{loop.a}}"\n');
  writeFileSync(join(dir, 'data', 'bad.yaml'), 'n:\n  $NUMBER: "abc"\n');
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
  assert.throws(() => resolve('{{bad.n}}'), /not a number/);
});
