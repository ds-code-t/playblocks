import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { compileQuery, rootNames } from '../template/index.ts';
import {
  keptTogether,
  onSecretValue,
  onSkip,
  runMap,
  Scope,
  saveToRun,
  saveValue,
  writeMatches,
} from './index.ts';

test('a saved top-level name is a flat history: lists add their items, one entry keeps them whole', () => {
  const s = new Scope('test', 't');
  saveValue(s, 'rows', ['a', 'b']);
  saveValue(s, 'rows', 'c');
  assert.deepEqual(s.map.all('rows'), ['a', 'b', 'c']);
  assert.equal(s.map.read('rows'), 'c', 'a plain read gives the latest');
  saveValue(s, 'pair', ['x', 'y'], { oneEntry: true });
  assert.deepEqual(s.map.all('pair'), [['x', 'y']]);
  saveValue(s, 'empty', []);
  assert.equal(s.map.has('empty'), false, 'an empty list saves nothing');
});

test('what the last save of a name kept together is told, and what it kept by itself is not', () => {
  const s = new Scope('test', 't');
  const kept = () => keptTogether('rows', s);
  assert.equal(kept(), undefined, 'nothing is saved');
  saveValue(s, 'rows', 'a');
  assert.equal(kept(), undefined);
  saveValue(s, 'rows', ['b', 'c']);
  assert.deepEqual(kept(), { values: ['b', 'c'], from: 1 });
  // One of a set of one is a set; one saved by itself after it is not.
  saveValue(s, 'rows', ['d']);
  assert.deepEqual(kept(), { values: ['d'], from: 3 });
  saveValue(s, 'rows', 'e');
  assert.equal(kept(), undefined);
  // What is put to things kept together is kept with them.
  saveValue(s, 'both', ['a', 'b']);
  saveValue(s, 'both', 'c', { how: 'insert' });
  assert.deepEqual(keptTogether('both', s), { values: ['a', 'b', 'c'], from: 0 });
  // A list that is one value is its items.
  saveValue(s, 'rows', ['f', 'g'], { oneEntry: true });
  assert.deepEqual(kept(), { values: ['f', 'g'], from: 0 });
  // A name that keeps the last few has those of them that are left.
  saveValue(s, 'few', ['a', 'b', 'c'], { mark: { keep: 2 } });
  assert.deepEqual(keptTogether('few', s), { values: ['b', 'c'], from: 0 });
  // Of a writer's several the last stays, beside what others wrote.
  saveValue(s, 'by', 'x', { mark: { linked: true }, as: 'Ann' });
  saveValue(s, 'by', ['y', 'z'], { as: 'Bob' });
  assert.equal(keptTogether('by', s), undefined);
});

test('nested paths replace one value; insert adds to a list; overwrite keeps one entry', () => {
  const s = new Scope('test', 't');
  saveValue(s, 'order', { status: 'new', names: [] });
  saveValue(s, 'order.status', 'paid');
  assert.deepEqual(s.map.read('order'), { status: 'paid', names: [] });
  assert.equal(s.map.all('order').length, 1, 'a nested save adds no entry');
  saveValue(s, 'order.names', 'Ada', { how: 'insert' });
  saveValue(s, 'order.names', 'Bo', { how: 'insert' });
  assert.deepEqual((s.map.read('order') as { names: string[] }).names, ['Ada', 'Bo']);
  saveValue(s, 'orderId', 'A');
  saveValue(s, 'orderId', 'B');
  saveValue(s, 'orderId', 'C', { how: 'overwrite' });
  assert.deepEqual(s.map.all('orderId'), ['C']);
});

test('an item goes into the list a name holds as one value, and else is one more of what it held', () => {
  const s = new Scope('test', 't');
  saveValue(s, 'pair', ['x', 'y'], { oneEntry: true });
  saveValue(s, 'pair', 'z', { how: 'insert' });
  assert.deepEqual(s.map.all('pair'), [['x', 'y', 'z']]);
  // One saved behind it is the latest: from then on an item is one more.
  saveValue(s, 'pair', 'w');
  saveValue(s, 'pair', 'v', { how: 'insert' });
  assert.deepEqual(s.map.all('pair'), [['x', 'y', 'z'], 'w', 'v']);
  saveValue(s, 'rows', ['a', 'b']);
  saveValue(s, 'rows', 'c', { how: 'insert' });
  assert.deepEqual(s.map.all('rows'), ['a', 'b', 'c']);
  // A list that is inserted is an item itself, and so is the next one.
  saveValue(s, 'grid', [1, 2], { how: 'insert' });
  saveValue(s, 'grid', [3], { how: 'insert' });
  assert.deepEqual(s.map.all('grid'), [[1, 2], [3]]);
});

test('marks: single replaces, a constant never changes, ignored rules skip and say so', () => {
  const s = new Scope('test', 't');
  saveValue(s, 'last', 'a', { mark: { single: true } });
  saveValue(s, 'last', 'b');
  assert.deepEqual(s.map.all('last'), ['b']);
  saveValue(s, 'env', { url: 'x' }, { mark: { constant: true } });
  assert.throws(() => saveValue(s, 'env', 'y'), /constant/);
  assert.throws(() => saveValue(s, 'env.url', 'y'), /constant/);
  const skipped: string[] = [];
  onSkip((e) => skipped.push(`${e.key}:${String(e.value)}:${e.rule}`));
  saveValue(s, 'totals', ['12', 'n/a', 3], { mark: { ignore: ['numbers'] } });
  assert.deepEqual(s.map.all('totals'), ['12', 3]);
  assert.deepEqual(skipped, ['totals:n/a:numbers']);
});

test('saving rules: rules throw, keep N rolls, ignores or errors, secrets are told', () => {
  const s = new Scope('test', 't');
  saveValue(s, 'name', 'Ada', { mark: { rules: ['non-blank'] } });
  assert.throws(() => saveValue(s, 'name', '  '), /non-blank values only/);
  assert.deepEqual(s.map.all('name'), ['Ada']);
  saveValue(s, 'recent', [1, 2, 3, 4], { mark: { keep: 3 } });
  assert.deepEqual(s.map.all('recent'), [2, 3, 4]);
  saveValue(s, 'first', [1, 2, 3], { mark: { keep: 2, whenFull: 'ignore' } });
  assert.deepEqual(s.map.all('first'), [1, 2]);
  saveValue(s, 'locked', [1, 2], { mark: { keep: 2, whenFull: 'error' } });
  assert.throws(() => saveValue(s, 'locked', 3), /keeps 2 values and is full/);
  const told: unknown[] = [];
  onSecretValue((v) => told.push(v));
  saveValue(s, 'pw', 's3cret!', { mark: { secret: true } });
  saveValue(s, 'pw', 'again!');
  assert.deepEqual(told, ['s3cret!', 'again!']);
  assert.equal(s.map.read('pw'), 'again!');
});

test('writing into every match is all or nothing, and only into stored data', () => {
  const s = new Scope('test', 't');
  saveValue(
    s,
    'users',
    [
      { name: 'a', role: 'admin' },
      { name: 'b', role: 'admin' },
      { name: 'c', role: 'x' },
    ],
    {
      oneEntry: true,
    },
  );
  const run = (q: string, input: Record<string, unknown>) => compileQuery(q).evaluate(input);
  const roots = (q: string) => rootNames(q).map((r) => r.name);
  assert.equal(writeMatches(s, 'users[role="admin"]', 'status', 'active', run, roots), 2);
  assert.deepEqual(
    (s.map.read('users') as { status?: string }[]).map((u) => u.status),
    ['active', 'active', undefined],
  );
  assert.equal(writeMatches(s, 'users[role="nobody"]', 'status', 'x', run, roots), 0);
  assert.throws(() => writeMatches(s, 'users.{"n": name}', 'status', 'x', run, roots), /not stored data/);
  assert.deepEqual(
    (s.map.read('users') as { status?: string }[]).map((u) => u.status),
    ['active', 'active', undefined],
    'nothing changed',
  );
});

test('the run map is shared through a file and keeps the saving rules', (t) => {
  const dir = tempDir(t, 'pb-runstore-');
  const before = process.env.PLAYBLOCKS_RESULTS_DIR;
  process.env.PLAYBLOCKS_RESULTS_DIR = dir;
  t.after(() => {
    if (before === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = before;
  });
  saveToRun('ids', ['a', 'b']);
  saveToRun('ids', 'c');
  assert.deepEqual(runMap().all('ids'), ['a', 'b', 'c']);
  saveToRun('base', 'x', { mark: { constant: true } });
  assert.throws(() => saveToRun('base', 'y'), /constant/);
  const s = new Scope('test', 't');
  assert.equal(s.get('ids'), 'c', 'any scope reads the run map');
});

test('keys are trimmed when saved', () => {
  const s = new Scope('test', 't');
  saveValue(s, '  total ', 5);
  s.set(' city', 'Lima');
  assert.equal(s.map.read('total'), 5);
  assert.equal(s.map.read('city'), 'Lima');
  assert.deepEqual(s.map.names(), ['total', 'city']);
});
