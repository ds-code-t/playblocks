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
  setOverride,
  withScope,
} from '../data/index.ts';
import { formatExpr, parseExpr, resolve } from './index.ts';

test('the expression grammar: values, lists, objects, functions, pipes, escapes', () => {
  const round = (s: string) => formatExpr(parseExpr(s));
  assert.equal(round('orderId | all'), 'orderId | all');
  assert.equal(round('firstNonEmpty(user.name, "Guest")'), 'firstNonEmpty(user.name, "Guest")');
  assert.equal(round('run,file:users.admin.name'), 'run,file:users.admin.name');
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
  assert.equal(resolve('{{orderId[0]}}'), 'A1');
  assert.equal(resolve('{{orderId[-2]}}'), '');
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

test('layers: override first, step, test, run, finished steps, files; pinned and custom lists', (t) => {
  const dir = tempDir(t, 'pb-layers-');
  mkdirSync(join(dir, 'data', 'deep'), { recursive: true });
  writeFileSync(join(dir, 'data', 'deep', 'users.yaml'), 'admin:\n  name: Ada\n  role: owner\n');
  writeFileSync(join(dir, 'package.json'), '{"name":"x"}');
  const cwd = process.cwd();
  process.chdir(dir);
  resetCatalog();
  t.after(() => {
    process.chdir(cwd);
    resetCatalog();
    resetLayers();
  });
  assert.equal(resolve('{{users.admin.name}}'), 'Ada', 'files layer, folders are not part of the key');
  assert.equal(resolve('{{file:users.admin.role}}'), 'owner');
  assert.throws(() => resolve('{{package.name}}'), /missing reference/, 'project files are not data');
  const w = getWorkerScope();
  w.set('users', { admin: { name: 'RunAda' } });
  assert.equal(resolve('{{users.admin.name}}'), 'RunAda', 'run (worker) beats files');
  assert.equal(resolve('{{file:users.admin.name}}'), 'Ada', 'pinned to files');
  assert.equal(resolve('{{test,file:users.admin.name}}'), 'Ada', 'a custom list skips the run layer');
  withScope('step', 's', () => {
    getWorkerScope();
    (globalThis as { __s?: unknown }).__s = 1;
  });
  setOverride('users', { admin: { name: 'Override' } });
  assert.equal(resolve('{{users.admin.name}}'), 'Override');
  assert.equal(resolve('{{run:users.admin.name}}'), 'RunAda');
  finishStep('createOrder', { id: 'O-9' });
  assert.equal(resolve('{{createOrder.id}}'), 'O-9');
  assert.equal(resolve('{{steps:createOrder.id}}'), 'O-9');
  assert.throws(() => finishStep('users', { x: 1 }), /also a data key/);
  writeFileSync(join(dir, 'users.json'), '{"x":1}');
  resetCatalog();
  assert.throws(() => resolve('{{file:users.x}}'), /two files claim the key "users"/);
});
