// Everything that reads a name asks one look-up: `data.get` and a reference give the same for every kind
// of name, and a name in the map of a step's name has a history as any other has.
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  data,
  defineValue,
  flow,
  getWorkerScope,
  resetCatalog,
  resetLayers,
  resetScopes,
  resetTree,
  saveToRun,
  setOverride,
  step,
  undefineValue,
  withScope,
} from '../data/index.ts';
import { LAYERS } from './reference.ts';
import { registerName, resolve } from './index.ts';

/** A project of its own, with a data file and a run map. */
function project(t: { after(fn: () => void): void }): void {
  const dir = tempDir(t, 'pb-lookup-');
  mkdirSync(join(dir, 'data', 'users'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{"name":"x"}');
  writeFileSync(
    join(dir, 'data', 'users', 'alice-smith.yaml'),
    'name: Alice\ngreeting: "Hi {{who}}"\nroles: [admin, buyer]\n',
  );
  const { cwd, results } = { cwd: process.cwd(), results: process.env.PLAYBLOCKS_RESULTS_DIR };
  const forget = () => {
    resetCatalog();
    resetTree();
    resetLayers();
    resetScopes();
  };
  process.chdir(dir);
  process.env.PLAYBLOCKS_RESULTS_DIR = join(dir, 'results');
  forget();
  t.after(() => {
    process.chdir(cwd);
    if (results === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = results;
    undefineValue('ticket');
    forget();
  });
}

test('data.get and a reference give the same for every kind of name', async (t) => {
  project(t);
  setOverride('forced', { a: 'over' });
  getWorkerScope().set('ofWorker', ['w1', 'w2']);
  saveToRun('token', 'T-1');
  saveToRun('token', 'T-2');
  saveToRun('shared', { id: 7 });
  defineValue('ticket', () => ({ no: 'T-9' }));
  await withScope('test', 'every kind', async () => {
    data.set('who', 'Ada');
    data.set('id', 'A');
    data.set('id', 'B');
    data.set('order', { items: [{ sku: 'x' }, { sku: 'y' }], note: 'for {{who}}' });
    data.set('empty', null);
    await step(
      'make an order',
      async () => {
        data.set('total', 5);
        data.set('total', 7);
        await step('pay', async () => data.set('card', 'visa'), { name: 'pay' });
      },
      { name: 'checkout' },
    );
    await flow('Give', async () => ({ gave: 'this' }))({}, { as: 'given' });
    await step(
      'inside',
      async () => {
        data.step.set('here', 'line');
        const names: [path: string, is: unknown][] = [
          ['forced.a', 'over'],
          ['here', 'line'],
          ['who', 'Ada'],
          // An index right after a name gives one of its saves, where there are several; else it is into the value.
          ['id', 'B'],
          ['id[0]', 'A'],
          ['id[-1]', 'B'],
          ['order.items[1].sku', 'y'],
          ['order.note', 'for Ada'],
          ['checkout.total', 7],
          ['checkout.total[0]', 5],
          ['checkout.pay.card', 'visa'],
          ['checkout.$status', 'passed'],
          ['checkout.pay.$runs', 1],
          ['given', { gave: 'this' }],
          ['given.$RETURN.gave', 'this'],
          ['ofWorker[1]', 'w2'],
          ['token', 'T-2'],
          ['token[0]', 'T-1'],
          ['shared.id', 7],
          ['ticket.no', 'T-9'],
          ['users.alice-smith.name', 'Alice'],
          ['users.Alice Smith.greeting', 'Hi Ada'],
          ['users.alice-smith.roles[-1]', 'buyer'],
        ];
        for (const [path, is] of names) {
          assert.deepEqual(resolve(`{{${path}}}`), is, `{{${path}}}`);
          assert.deepEqual(data.get(path), is, `data.get('${path}')`);
          assert.equal(data.has(path), true, path);
        }
        for (const path of ['nothing', 'order.nothing', 'checkout.nothing', 'checkout.total[5]', 'id[9]']) {
          assert.equal(resolve(`{{${path}}}`), null, `{{${path}}}`);
          assert.equal(data.get(path), undefined, `data.get('${path}')`);
          assert.equal(data.has(path), false, path);
        }
        // A null that is saved is a value.
        assert.equal(data.get('empty'), null);
        assert.equal(data.has('empty'), true);
      },
      {},
    );
  });
});

test('an index takes what is no list as a list of one, by either way of reading', () =>
  withScope('test', 'one', () => {
    data.set('id', 'Ada');
    data.set('no', 7);
    data.set('off', false);
    data.set('user', { name: 'Ada' });
    for (const [path, is] of [
      ['id[0]', 'Ada'],
      ['id[-1]', 'Ada'],
      ['no[0]', 7],
      ['off[0]', false],
      ['user[0]', { name: 'Ada' }],
      ['user.name[0]', 'Ada'],
      ['user[-1].name', 'Ada'],
    ] as const) {
      assert.deepEqual(resolve(`{{${path}}}`), is, `{{${path}}}`);
      assert.deepEqual(data.get(path), is, `data.get('${path}')`);
    }
    for (const path of ['id[1]', 'id[-2]', 'no[1]', 'user.name[1]']) {
      assert.equal(resolve(`{{${path}}}`), null, `{{${path}}}`);
      assert.equal(data.has(path), false, path);
    }
    // Saved again, the index picks among the saves, the first of which it was before.
    data.set('id', 'Bo');
    assert.equal(data.get('id[0]'), 'Ada');
  }));

test('a name asked of a list is asked of each item of it, by either way of reading', () =>
  withScope('test', 'lists', () => {
    data.set('x', {
      rows: [{ a: 1, b: [2, 3] }, { a: { c: 4 } }, 'text', { b: [5] }],
      one: [{ a: 6 }],
      none: [{ a: [] }],
      deep: [[{ a: true }, [{ a: 7 }]]],
    });
    for (const [path, is] of [
      ['x.rows.a', [1, { c: 4 }]],
      ['x.rows.b', [2, 3, 5]],
      ['x.rows.b[0]', [2, 5]],
      ['x.rows.a.c', 4],
      ['x.one.a', 6],
      ['x.rows[1].a.c', 4],
      ['x.rows.d', null],
      ['x.one.a.b', null],
      ['x.none.a', []],
      ['x.deep.a[0]', true],
    ] as const) {
      assert.deepEqual(resolve(`{{${path}}}`), is, `{{${path}}}`);
      assert.deepEqual(data.get(path) ?? null, is, `data.get('${path}')`);
    }
  }));

test("`{{it}}` in what was saved is none of the reader's", (t) =>
  withScope('test', 'it', async () => {
    data.set('note', 'total: {{it}}, {{who}}');
    data.set('who', 'Ada');
    const pay = flow('Pay', async () => data.set('note', 'paid {{it}}'));
    await pay({}, { as: 'pay' });
    registerName('it', () => '9');
    t.after(() => registerName('it', () => undefined));
    assert.equal(resolve('{{it}}'), '9');
    assert.equal(resolve('{{note}}'), 'total: {{it}}, Ada');
    assert.equal(resolve('{{$last(note)}}'), 'total: {{it}}, Ada');
    assert.equal(data.get('note'), 'total: {{it}}, Ada');
    assert.equal(resolve('{{pay.note}}'), 'paid {{it}}');
    assert.equal(data.get('pay.note'), 'paid {{it}}');
  }));

test('with no data folder, the names offered are those of what holds data', (t) => {
  project(t);
  const dir = process.cwd();
  rmSync(join(dir, 'data'), { recursive: true });
  for (const f of ['tests/a.spec.ts', 'playwright.config.ts', 'users/alice.yaml', 'prices.json']) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), f.endsWith('yaml') ? 'name: Alice\n' : f.endsWith('json') ? '{}' : '');
  }
  resetCatalog();
  resetTree();
  withScope('test', 'offered', () => {
    assert.throws(
      () => data.require('price'),
      ({ candidates }: { candidates: string[] }) => {
        assert.equal(candidates[0], 'prices');
        for (const name of ['alice', 'users']) assert.ok(candidates.includes(name), name);
        for (const name of ['tests', 'playwright.config']) assert.ok(!candidates.includes(name), name);
        return true;
      },
    );
  });
});

test('an override that holds a template is given as it is written, by each way of reading it', (t) => {
  project(t);
  setOverride('forced', 'for {{who}}');
  return withScope('test', 'overridden', () => {
    data.set('who', 'Ada');
    for (const way of ['{{forced}}', '{{$last(forced)}}', '{{$first(forced)}}'])
      assert.equal(resolve(way), 'for {{who}}', way);
    assert.deepEqual(resolve('{{$all(forced)}}'), ['for {{who}}']);
    assert.equal(data.get('forced'), 'for {{who}}');
  });
});

test('all that is saved is in data.all, and a name that is not found is offered those nearest to it', (t) => {
  project(t);
  setOverride('forced', 'over');
  saveToRun('token', 'T-1');
  let made = 0;
  defineValue('ticket', () => `T-${++made}`);
  return withScope('test', 'every value', () => {
    data.set('total', 5);
    data.set('forced', 'saved');
    assert.deepEqual(Object.fromEntries(Object.entries(data.all()).filter(([k]) => !k.startsWith('$'))), {
      total: 5,
      forced: 'over',
      token: 'T-1',
    });
    const offered = (path: string): string[] => {
      try {
        data.require(path);
      } catch (e) {
        return (e as { candidates?: string[] }).candidates ?? [];
      }
      return [];
    };
    assert.equal(offered('tokn.id')[0], 'token');
    assert.equal(offered('tikcet')[0], 'ticket');
    assert.equal(offered('user.alice')[0], 'users');
    assert.equal(made, 0, 'a definition is worked out only where it is read');
  });
});

test('a name in the map of a step keeps its history, read as any name is', async () => {
  await withScope('test', 'history', async () => {
    for (const total of [1, 2])
      await step('checkout', async () => data.set('total', total), { name: 'checkout' });
    assert.equal(resolve('{{checkout.total}}'), 2, 'the same name twice is the same map');
    assert.equal(resolve('{{checkout.total[0]}}'), 1);
    assert.deepEqual(resolve('{{$all(checkout.total)}}'), [1, 2]);
    assert.equal(resolve('{{$first(checkout.total)}}'), 1);
    assert.equal(resolve('{{checkout.$runs}}'), 2);
    assert.equal(resolve('{{(checkout.total + 1)}}'), 3);
    // On its own it is what the run gave back; one that gave nothing is all that is in it.
    assert.equal((resolve('{{checkout}}') as { total: number }).total, 2);
    assert.equal((resolve('{{$last(checkout)}}') as { total: number }).total, 2);
    await step('sum', async () => [3, 4], { name: 'sum' });
    assert.deepEqual(resolve('{{sum}}'), [3, 4]);
    assert.deepEqual(resolve('{{$all(sum)}}'), [3, 4]);
    data.set('order', { items: [1, 2] });
    assert.deepEqual(resolve('{{$all(order.items)}}'), [1, 2], 'a path into a value is that value');
    assert.deepEqual(resolve('{{$all(checkout.nothing)}}'), []);
  });
});

test("the layers a reference is pinned to are the look-up's", async (t) => {
  project(t);
  setOverride('x', 'override');
  saveToRun('x', 'run');
  await withScope('test', 'pinned', async () => {
    data.set('x', 'test');
    await step('a step', async () => {
      data.step.set('x', 'step');
      assert.deepEqual(
        // `step:` on its own is a sentence to run; in a list it is a layer.
        LAYERS.map((l) => resolve(`{{${l === 'step' ? 'step,step' : l}:x}}`)),
        ['override', 'step', 'test', 'run', null],
      );
    });
  });
});
