// A flow's inputs, the key its caller gives a run, and isolation: what each run reads, where what it saves
// goes, and what is told of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  asItStands,
  currentScope,
  data,
  type Flow,
  type FlowCall,
  flow,
  getWorkerScope,
  onStepRecord,
  resetScopes,
  runInScope,
  runNames,
  runOf,
  Scope,
  step,
} from './index.ts';

/** Run in a test of its own. */
const inTest = <T>(fn: () => Promise<T>): Promise<T> => {
  resetScopes();
  return runInScope(new Scope('test', 'a test', getWorkerScope()), fn);
};

/** A flow that saves what it is given, and gives back what it read before. */
const add = flow('Add', { inputs: { item: { kind: 'text' } } }, async ({ item }) => {
  const had = data.get('note');
  data.set('note', item);
  return had;
});

test('a run with no key saves where its caller does; a question about it is asked by the name of the flow', async () => {
  await inTest(async () => {
    assert.equal(await add({ item: 'pen' }), undefined);
    assert.equal(await add({ item: 'ink' }), 'pen', 'it reads what the test holds');
    assert.deepEqual(currentScope().map.all('note'), ['pen', 'ink']);
    assert.equal(data.has('Add'), false, 'its name is no key');
    assert.equal(runOf('Add')!.$status, 'passed');
    assert.equal(runOf('Add')!.$runs, 2);
    assert.equal(runOf('Add')!.$RETURN, 'pen');
    assert.deepEqual(runNames(), ['Add']);
    // So a value of that name, before it or after it, is nothing to it.
    data.set('Add', 'mine');
    await add({ item: 'cap' });
    assert.equal(data.get('Add'), 'mine');
    assert.equal(runOf('Add')!.$runs, 3);
  });
});

test('a key gives a run a map of its own; the same key twice is the same map, with its history', async () => {
  await inTest(async () => {
    data.set('note', 'the test');
    assert.equal(await add({ item: 'pen' }, { as: 'first' }), 'the test');
    assert.equal(await add({ item: 'ink' }, { as: 'first' }), 'pen', 'its own map comes before the test');
    await add({ item: 'cap' }, { as: 'second' });
    assert.equal(data.get('note'), 'the test');
    assert.equal(data.get('first.note'), 'ink');
    assert.equal(data.get('first.note[0]'), 'pen');
    assert.equal(data.get('second.note'), 'cap');
    assert.equal(data.get('first.$runs'), 2);
    assert.equal(data.get('first.$status'), 'passed');
    assert.equal(data.get('first'), 'pen', 'read on its own it is what the run gave back');
    assert.equal(data.has('first.item'), false, 'what it was given is no part of what it left');
    assert.deepEqual(runNames(), ['first', 'second']);
    data.set('taken', 1);
    await assert.rejects(add({ item: 'x' }, { as: 'taken' }), /"taken" is a value saved in/);
  });
});

test('a key inside a key: two runs of one flow never mix what the flows in it save', async () => {
  const pay = flow('Pay', { inputs: { id: { kind: 'text' } } }, async ({ id }) => data.set('id', id));
  const order = flow('Order', { inputs: { id: { kind: 'text' } } }, async ({ id }) => {
    await pay({ id: `${id}-paid` }, { as: 'pay' });
    await pay({ id });
    return data.get('pay.id');
  });
  await inTest(async () => {
    assert.equal(await order({ id: 'A' }, { as: 'first' }), 'A-paid');
    assert.equal(await order({ id: 'B' }, { as: 'second' }), 'B-paid');
    assert.equal(data.get('first.pay.id'), 'A-paid');
    assert.equal(data.get('second.pay.id'), 'B-paid');
    assert.equal(data.get('first.id'), 'A', 'a run with no key inside it saves where its caller does');
    assert.equal(data.has('pay'), false);
    assert.equal(runOf('Pay')!.$status, 'passed', 'asked about, it is found inside');
  });
});

test('in isolation a flow reads only what it is passed, and what it saves ends with it', async () => {
  const seen = flow('Seen', { inputs: { mine: { kind: 'data', default: 1 } } }, async () => {
    data.set('kept', 'inside');
    await add({ item: 'pen' });
    return ['mine', 'theirs', 'shared', 'done', 'kept', 'note', 'worker'].filter((n) => data.has(n));
  });
  await inTest(async () => {
    data.set('theirs', 1);
    getWorkerScope().set('shared', 1);
    await step('a group with a name', async () => data.set('x', 1), { name: 'done' });
    assert.deepEqual(await seen(), ['mine', 'theirs', 'shared', 'done', 'kept', 'note']);
    assert.equal(data.forget('kept') && data.forget('note'), true);
    assert.deepEqual(await seen({}, { isolated: true }), ['mine', 'shared', 'kept', 'note']);
    assert.equal(data.has('kept') || data.has('note'), false);
    // What ran inside it is still asked about by its name.
    assert.equal(runOf('Add')!.$status, 'passed');
    assert.deepEqual(await seen({}, { isolated: true, as: 'alone' }), ['mine', 'shared', 'kept', 'note']);
    assert.equal(data.get('alone.kept'), 'inside');
    assert.equal(data.get('alone.note'), 'pen');
  });
});

test('the current context, passed: the flow reads what the groups around its call hold, and fills its inputs with it', async () => {
  const read = flow(
    'Read',
    { inputs: { who: { kind: 'text', default: 'nobody' } }, sets: { usual: { who: 'Ada' } } },
    async ({ who }) => {
      data.set('left', 'here');
      return [who, data.get('near')];
    },
  );
  await inTest(async () => {
    await step('a group', async () => {
      data.step.set('near', 'by');
      data.step.set('who', 'Bo');
      assert.deepEqual(await read(), ['Ada', undefined]);
      assert.deepEqual(await read({}, { context: true }), ['Bo', 'by']);
      assert.deepEqual(await read({ who: 'Cy' }, { context: true }), ['Cy', 'by']);
      assert.deepEqual(await read({}, { context: true, isolated: true }), ['Bo', 'by']);
    });
    assert.deepEqual(currentScope().map.all('left'), ['here', 'here', 'here']);
  });
});

test('the context as it stands: what goes on past its line reads what the groups around it held then', async () => {
  const see = flow('See', async () => ['id', 'list', 'mine', 'given'].map((n) => data.get(n)));
  await inTest(async () => {
    const its = currentScope();
    data.set('mine', 'the test');
    await step(
      'a loop',
      async () => {
        const group = currentScope();
        group.set('id', 1);
        group.set('list', ['a']);
        const passes = [1, 2].map((n) => {
          group.set('id', n);
          const now = asItStands(group.child('step', 'a line'));
          // What the pass changes in place is another list there.
          (group.map.held('list') as string[]).push(`b${n}`);
          return now;
        });
        group.set('id', 3);
        its.set('mine', 'later');
        const [first, second] = await Promise.all(
          passes.map((now) => runInScope(now, () => see({}, { context: true }))),
        );
        // The test is the test: only the groups in it go on to hold something else.
        assert.deepEqual(first, [1, ['a'], 'later', 'its own']);
        assert.deepEqual(second, [2, ['a', 'b1'], 'later', 'its own']);
        // What it saves goes where it would have gone.
        await runInScope(passes[0], async () => add({ item: 'pen' }));
        assert.equal(its.get('note'), 'pen');
      },
      { defines: { given: () => 'its own' } },
    );
  });
});

test('an input whose default is null may be left out, or given nothing', async () => {
  const note = flow('Note', { inputs: { note: { kind: 'text', default: null } } }, async ({ note }) => [
    note,
    data.get('note'),
  ]);
  await inTest(async () => {
    data.set('note', 'of the test');
    assert.deepEqual(await note(), [null, null]);
    assert.deepEqual(await note({ note: null }), [null, null]);
    assert.deepEqual(await note({ note: 'hi' }), ['hi', 'hi']);
  });
});

test('two runs at once each keep to their own', async () => {
  const slow = flow(
    'Slow',
    { inputs: { id: { kind: 'text' }, ms: { kind: 'number' } } },
    async ({ id, ms }) => {
      data.set('id', id);
      await new Promise((r) => setTimeout(r, Number(ms)));
      return data.get('id');
    },
  );
  await inTest(async () => {
    const runs = [slow({ id: 'a', ms: 20 }, { as: 'a' }), slow({ id: 'b', ms: 1 }, { as: 'b' })];
    assert.deepEqual(await Promise.all(runs), ['a', 'b']);
    assert.deepEqual([data.get('a.id'), data.get('b.id')], ['a', 'b']);
  });
});

test('what a call gives is checked before the first step: a name it does not take, one it leaves out, a set', async () => {
  let ran = 0;
  const greet: Flow<unknown> = flow(
    'Greet',
    {
      inputs: { name: { kind: 'text' }, mark: { kind: 'text', default: '!' } },
      sets: { admin: { name: 'Alice' }, guest: { name: 'Guest', mark: '?' } },
    },
    async ({ name, mark }) => {
      ran++;
      return `${name}${mark}`;
    },
  );
  const plain = flow('Hail', { inputs: { name: { kind: 'text' } } }, async ({ name }) => name);
  await inTest(async () => {
    assert.equal(await greet(), 'Alice!', 'the first set, where none is named');
    assert.equal(await greet({}, { set: 'guest' }), 'Guest?');
    assert.equal(await greet({ name: 'Bo' }, { set: 'guest' }), 'Bo?');
    ran = 0;
    const refused = async (run: Promise<unknown>, message: RegExp, cause?: RegExp) =>
      assert.rejects(run, (e: Error & { possibleCause?: string }) => {
        assert.match(e.message, message);
        if (cause) assert.match(e.possibleCause ?? '', cause);
        return true;
      });
    await refused(greet({ nmae: 'Ada' }), /"Greet" takes no input "nmae"/, /takes "name"/);
    await refused(plain({ colour: 'red' }), /"Hail" takes no input "colour"/, /it takes "name" alone/);
    await refused(plain(), /"Hail" needs its input "name" \(text\)/, /has no default/);
    await refused(greet({}, { set: 'nobody' }), /no set of values named "nobody"/, /admin, guest/);
    assert.equal(ran, 0);
    assert.equal(runOf('Hail')!.$status, 'failed', 'the run is told of as one that failed');
  });
});

test('a declaration that says no kind, or a set that fills what is no input, is refused where it is written', () => {
  const none = async () => {};
  assert.throws(() => flow('Bad', { inputs: { size: {} as never } }, none), /its input "size" says no kind/);
  assert.throws(
    () => flow('Bad', { inputs: { 'a.b': { kind: 'text' } } }, none),
    /"a\.b" is no name of an input/,
  );
  assert.throws(
    () => flow('Bad', { inputs: { a: { kind: 'text' } }, sets: { one: { b: 1 } } }, none),
    /the set "one" fills "b", which it does not take/,
  );
});

test('only a run with a key keeps a record for the run, and an end step names a flow by its name or its key', async () => {
  const told: string[] = [];
  onStepRecord((name) => told.push(name));
  const { enclosingBlocks } = await import('./index.ts');
  const around = flow('Around', async () => enclosingBlocks().names);
  await inTest(async () => {
    const call: FlowCall = { as: 'it' };
    assert.deepEqual(await around(), ['Around']);
    assert.deepEqual(await around({}, call), ['it', 'Around']);
  });
  assert.deepEqual(told, ['it']);
});
