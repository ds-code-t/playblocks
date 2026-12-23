import assert from 'node:assert/strict';
import { test } from 'node:test';
import { data, flow, getWorkerScope, resetScopes, runInScope, Scope, step } from '../data/index.ts';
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
    await pay({ size: 'L' }, { isolated: true });
    assert.equal(place('test', seen).unread, true);
    assert.deepEqual(names(seen[1]), ['total'], 'what it saves stays with it');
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
