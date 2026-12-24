import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  data,
  defines,
  flow,
  getWorkerScope,
  resetLayers,
  resetScopes,
  runInScope,
  Scope,
  setOverride,
  step,
} from '../data/index.ts';
import { addSecret } from '../template/index.ts';
import { type ValuePlace, valueMap } from './index.ts';
import { editValue } from './valuemap.ts';

const inTest = <T>(fn: () => Promise<T>): Promise<T> => {
  resetScopes();
  return runInScope(new Scope('test', 'a test', getWorkerScope()), fn);
};
const place = (at: string, places = valueMap()): ValuePlace => places.find((p) => p.in === at)!;
const names = (p: ValuePlace) => p.values.map((n) => n.key);

let seen: ValuePlace[] = [];
const pay = flow('Pay', { inputs: { size: { kind: 'text' } } }, async ({ size }) => {
  data.set('total', size);
  seen = valueMap();
  return size;
});

test('a key of a run is a branch with what it saved and how it went; a value has each of its saves', async () => {
  await inTest(async () => {
    data.set('note', 'one');
    data.set('note', 'two');
    await pay({ size: 'S' }, { as: 'first' });
    await pay({ size: 'L' }, { as: 'first' });
    const [note, first] = place('test').values;
    assert.equal(note.value, 'two');
    assert.deepEqual(
      note.saves.map((s) => s.value),
      ['one', 'two'],
    );
    assert.ok(Date.parse(note.saves[0].at) > 0);
    assert.deepEqual([first.name, first.key, first.value, first.saves], ['first', 'first', undefined, []]);
    assert.deepEqual([first.told?.$status, first.told?.$runs, first.told?.$RETURN], ['passed', 2, 'L']);
    assert.deepEqual(
      first.values?.map((n) => [n.name, n.key, n.saves.map((s) => s.value)]),
      [['total', 'first.total', ['S', 'L']]],
    );
  });
});

test('what stands around a step comes first, the nearest at the front; a flow in isolation does not read its test', async () => {
  await inTest(async () => {
    data.set('size', 'of the test');
    await step('a group', async () => {
      data.step.set('row', 3);
      await pay({ size: 'L' });
    });
    assert.deepEqual(
      seen.map((p) => [p.in, p.title, names(p)]),
      [
        ['1', 'Pay', ['size']],
        ['test', 'the test', ['size', 'total']],
      ],
    );
    assert.equal(place('test', seen).unread, undefined);
    // The step reads the nearest of two of one name.
    const [size, total] = place('test', seen).values;
    assert.deepEqual([size.covered, total.covered, seen[0].values[0].covered], ['Pay', undefined, undefined]);
    await pay({ size: 'L' }, { isolated: true });
    assert.equal(place('test', seen).unread, true);
    assert.deepEqual([seen[1].title, names(seen[1])], ['what "Pay" saved', ['total']]);
    assert.equal(place('test', seen).values[0].covered, undefined, 'nothing of it is read');
  });
});

test('in a run with a key, what it saved is a place of its own, by the names its steps read', async () => {
  const told = () => seen.map((p) => [p.title, names(p)]);
  await inTest(async () => {
    data.set('total', 'of the test');
    await pay({ size: 'S' }, { as: 'first' });
    assert.deepEqual(told(), [
      ['Pay', ['size']],
      ['what "Pay" saved as "first"', ['total']],
      ['the test', ['total', 'first']],
    ]);
    const [, mine, test] = seen;
    assert.deepEqual([mine.values[0].value, mine.values[0].covered], ['S', undefined]);
    assert.deepEqual([test.values[0].covered, test.values[1].values?.[0].key], [mine.title, 'first.total']);
    // In isolation too, where the test is not read at all; and in one run from another in isolation.
    await pay({ size: 'M' }, { as: 'second', isolated: true });
    assert.deepEqual(told().slice(0, 2), [
      ['Pay', ['size']],
      ['what "Pay" saved as "second"', ['total']],
    ]);
    const outer = flow('Outer', async () => pay({ size: 'L' }, { as: 'in it', isolated: true }));
    await outer({}, { isolated: true });
    assert.deepEqual(told()[1], ['what "Pay" saved as "in it"', ['total']]);
    // What each name of a place the step reads says is what the step reads by it.
    const change = flow('Change', async () => {
      data.set('total', 1);
      const [at] = valueMap();
      assert.deepEqual([at.title, at.values[0].key], ['what "Change" saved as "mine"', 'total']);
      editValue({ key: 'total', value: 2, in: at.in });
      return data.get('total');
    });
    assert.equal(await change({}, { as: 'mine' }), 2);
    assert.deepEqual([data.get('mine.total'), data.get('total')], [2, 'of the test']);
  });
});

test('what is given over a value covers it: by a step around, by the step itself, by an override of the run', async (t) => {
  t.after(resetLayers);
  const covered = (own: string[] = []) => {
    const all = valueMap(undefined, own);
    return Object.fromEntries(all.flatMap((p) => p.values.map((n) => [`${p.in} ${n.key}`, n.covered])));
  };
  await inTest(async () => {
    for (const name of ['a', 'b', 'c']) data.set(name, 'of the test');
    await step('a group', async () => {
      data.step.set('b', 'of the group');
      defines({ a: 'given', b: 'given' });
      // What the group saved under a name it is given is what is read there.
      assert.deepEqual([data.get('a'), data.get('b')], ['given', 'of the group']);
      assert.deepEqual(covered(), {
        '1 b': undefined,
        'test a': 'what is given in a group',
        'test b': 'a group',
        'test c': undefined,
      });
      assert.deepEqual(covered(['b', 'c']), {
        '1 b': 'what the step is given',
        'test a': 'what is given in a group',
        'test b': 'what the step is given',
        'test c': 'what the step is given',
      });
      // A flow in isolation reads none of it: what is given there covers nothing here.
      await flow('Alone', async () => assert.equal(covered()['test a'], undefined))({}, { isolated: true });
      setOverride('a', 'of the run');
      assert.equal(covered()['test a'], 'an override of the run');
      assert.equal(data.get('a'), 'of the run');
    });
  });
});

test('a key inside the same key is read as the nearest', async () => {
  await inTest(async () => {
    let read: unknown;
    const inner = flow('Inner', async () => {
      data.set('x', 'inner');
      seen = valueMap();
      read = data.get('j.x');
    });
    const outer = flow('Outer', async () => {
      data.set('x', 'outer');
      await flow('Middle', () => inner({}, { as: 'j' }))({}, { as: 'k' });
    });
    await outer({}, { as: 'j' });
    const j = seen.filter((p) => p.values.some((n) => n.name === 'j'));
    assert.deepEqual(
      j.map((p) => [p.in === 'test', !!p.values.find((n) => n.name === 'j')?.covered]),
      [
        [false, false],
        [true, true],
      ],
    );
    assert.equal(read, 'inner');
    assert.equal(j[0].values[0].values?.[0].value, 'inner');
  });
});

test('what JSON does not write is told in words, and never edited; a place there is none of changes nothing', async () => {
  await inTest(async () => {
    data.set('odd', { of: [/a+/g, new Map([['a', 1]])] });
    data.set('day', new Date(0));
    data.set('plain', { a: 1 });
    data.set('big', 10n);
    const [odd, day, plain, big] = place('test').values;
    assert.deepEqual([big.value, big.masked], ['10n', true]);
    assert.deepEqual([odd.value, odd.masked], [{ of: ['/a+/g', "Map(1) { 'a' => 1 }"] }, true]);
    assert.deepEqual([day.value, day.masked], ['1970-01-01T00:00:00.000Z', true]);
    assert.deepEqual([plain.value, plain.masked], [{ a: 1 }, undefined]);
    assert.throws(() => editValue({ key: 'day', value: 'x', in: '9' }), /"9" is no place/);
  });
  // One number JSON refuses takes nothing else away.
  await inTest(async () => {
    const big = flow('Big', { inputs: { n: { kind: 'data' }, m: { kind: 'text' } } }, async () => valueMap());
    const [given] = await big({ n: { id: 10n }, m: 'M' });
    assert.deepEqual(
      given.values.map((n) => [n.value, n.masked]),
      [
        [{ id: '10n' }, true],
        ['M', undefined],
      ],
    );
  });
});

test('an edit changes the value of the place it names, else the one the step reads', async () => {
  const edit = flow('Edit', { inputs: { size: { kind: 'text' } } }, async () => {
    editValue({ key: 'size', value: 'mine' });
    editValue({ key: 'size', value: 'theirs', in: 'test' });
    editValue({ key: 'pay.total', value: 7, in: 'test' });
    return data.get('size');
  });
  await inTest(async () => {
    data.set('size', 'S');
    await pay({ size: 'L' }, { as: 'pay' });
    assert.equal(await edit({ size: 'M' }), 'mine');
    assert.equal(data.get('size'), 'theirs');
    assert.equal(data.get('pay.total'), 7);
  });
});

test('a key with a dot in it is told by the path a reference reads, and changed there', async () => {
  await inTest(async () => {
    await pay({ size: 'L' }, { as: 'v1.2' });
    const [run] = place('test').values;
    const at = run.values?.[0].key ?? '';
    assert.deepEqual([run.name, at], ['v1.2', '`v1.2`.total']);
    assert.equal(data.get(at), 'L');
    editValue({ key: at, value: 'XL', in: 'test' });
    assert.equal(data.get(at), 'XL');
    assert.deepEqual(names(place('test')), ['`v1.2`'], 'no other name is made');
  });
});

test('a masked value stays masked in every save, a long history tells its last ones, a long value its size', async () => {
  await inTest(async () => {
    addSecret('s3cr3t');
    data.set('pin', 'pin s3cr3t');
    for (let i = 0; i < 30; i++) data.set('n', i);
    data.set('page', 'x'.repeat(200_000));
    const [pin, n, page] = place('test').values;
    assert.deepEqual([page.value, page.masked], ['(200002 characters)', true]);
    assert.deepEqual([pin.masked, pin.saves[0].masked], [true, true]);
    assert.ok(!JSON.stringify(pin).includes('s3cr3t'));
    assert.deepEqual([n.value, n.saves.length, n.earlier], [29, 20, 10]);
  });
});
