// A flow's inputs, the key its caller gives a run, and isolation: what each run reads, where what it saves
// goes, and what is told of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve, rootNames, runQuery } from '../template/index.ts';
import {
  asItStands,
  cache,
  changeValue,
  currentScope,
  data,
  defines,
  defineValue,
  type Flow,
  type FlowCall,
  flow,
  flowAround,
  getWorkerScope,
  matching,
  onSave,
  onStepRecord,
  resetScopes,
  runInScope,
  runNames,
  runOf,
  savePlain,
  saveValue,
  Scope,
  loopIn,
  setValue,
  step,
  undefineValue,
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

test('a value a line gives by name fills an input as one that is saved does, worked out as the run begins', async () => {
  const read = flow('Read', { inputs: { id: { kind: 'text', default: 'none' } } }, async ({ id }) => id);
  await inTest(async () => {
    await step('a group', async () => {
      let made = 0;
      data.step.set('n', 7);
      // Through a plain function too, and with one more to wait for in what it gives.
      const load = async () => `${++made}-{{more}}`;
      defines({ id: () => load(), more: async () => '{{n}}' });
      assert.equal(await read(), 'none');
      assert.equal(await read({ id: 'said' }, { context: true }), 'said');
      assert.equal(made, 0);
      assert.equal(await read({}, { context: true }), '1-7');
      // The nearest has it: a value saved in a group inside is in front.
      await step('inside', async () => {
        data.step.set('id', 'near');
        assert.equal(await read({}, { context: true }), 'near');
      });
      assert.equal(made, 1);
    });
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

test('the context as it stands: a name first saved after the line is not in it, a value further out is', async () => {
  const see = flow('See', { inputs: { id: { kind: 'text', default: 'none' } } }, async ({ id }) => [
    id,
    data.get('near'),
    data.get('mine'),
  ]);
  await inTest(async () => {
    data.set('near', 'the test');
    await step('outer', async () => {
      data.step.set('id', 'outer');
      await step('inner', async () => {
        const inner = currentScope();
        const now = asItStands(inner.child('step', 'a line'));
        for (const name of ['id', 'near', 'mine']) inner.set(name, 'later');
        assert.deepEqual(await runInScope(now, () => see({}, { context: true })), [
          'outer',
          'the test',
          undefined,
        ]);
        // A line in the group reads what it holds by now, and one of the test is read as it is by then.
        assert.deepEqual(await see({}, { context: true }), ['later', 'later', 'later']);
        inner.find('test')!.set('mine', 'at last');
        assert.equal((await runInScope(now, () => see({}, { context: true })))[2], 'at last');
      });
    });
  });
});

/** What reads a query into stored data, as `set` has it. */
const QUERY = { run: runQuery, roots: (q: string): string[] => rootNames(q).map((r) => r.name) };

let saves = 0;
onSave(() => saves++);

/** What a run may do to what the group around its line holds, and what the group has then. */
const CHANGES: Record<string, { does: (from: Scope) => unknown; has: Record<string, unknown> }> = {
  'a value': { does: (from) => changeValue(from, 'id', 'new', { how: 'overwrite' }), has: { id: 'new' } },
  'a value more': { does: (from) => changeValue(from, 'id', 'new'), has: { '$all(id)': ['old', 'new'] } },
  'an item into a list': {
    does: (from) => changeValue(from, 'order.items', 'pen', { how: 'insert' }),
    has: { 'order.items': ['cap', 'pen'], 'order.status': 'open' },
  },
  'a part, by a plain save': {
    does: (from) => savePlain(from, 'order.status', 'paid'),
    has: { 'order.items': ['cap'], 'order.status': 'paid' },
  },
  'what a query finds': {
    does: (from) => setValue(from, "users[role='admin'].on", false, QUERY),
    has: { 'users.on': [false, true] },
  },
  'a name let go': { does: () => data.forget('id'), has: { id: null } },
  'a name a line gives': {
    does: (from) => changeValue(from, 'who', 'Bo', { how: 'overwrite' }),
    has: { who: 'Bo' },
  },
  'an item into a list a line gives': {
    does: (from) => changeValue(from, 'many', 'b', { how: 'insert' }),
    has: { many: ['a', 'b'] },
  },
  'a name a line gives, let go': { does: () => data.forget('who'), has: { who: null } },
};

test('what a run changes in the context it is passed as it stood is changed where it stands too', async () => {
  for (const [what, { does, has }] of Object.entries(CHANGES))
    await inTest(async () => {
      const group = currentScope().child('step', 'a group');
      group.set('id', 'old');
      defines({ who: 'Ada', many: () => ['a'] }, group);
      group.set('order', { status: 'open', items: ['cap'] });
      saveValue(group, 'users', [{ role: 'admin', on: true }, { on: true }], { oneEntry: true });
      // Left by a run that was handed them so itself.
      const run = asItStands(group.child('step', 'a line'));
      const now = asItStands(run.child('step', 'a line of the run'));
      const before = saves;
      await runInScope(now, () => flow('Does', async () => void does(currentScope()))({}, { context: true }));
      assert.equal(saves - before, what.endsWith('let go') ? 0 : 1, `${what}: told of once`);
      for (const [ref, want] of Object.entries(has))
        for (const [where, scope] of Object.entries({ 'the group': group, 'the run': run, 'its own': now }))
          assert.deepEqual(
            runInScope(scope, () => resolve(`{{${ref}}}`)),
            want,
            `${what}: ${ref} in ${where}`,
          );
    });
});

test('runs that change one value of the group: each adds to what is there by then, and none brings back what the group let go', async () => {
  await inTest(async () => {
    const group = currentScope().child('step', 'a group');
    group.set('order', { items: ['a'] });
    group.set('gone', 1);
    savePlain(currentScope(), 'mine', 1);
    const [one, two] = [1, 2].map(() => asItStands(group.child('step', 'a line')));
    changeValue(one, 'order.items', 'b', { how: 'insert' });
    changeValue(two, 'order.items', 'c', { how: 'insert' });
    assert.deepEqual(group.get('order.items'), ['a', 'b', 'c']);
    assert.deepEqual(
      [one.get('order.items'), two.get('order.items')],
      [
        ['a', 'b'],
        ['a', 'c'],
      ],
    );
    // Each has a value of its own: what is changed in one of them later is changed once in the other.
    changeValue(one, 'order', { items: [] }, { how: 'overwrite' });
    changeValue(one, 'order.items', 'd', { how: 'insert' });
    assert.deepEqual([one.get('order.items'), group.get('order.items')], [['d'], ['d']]);
    group.map.forget('gone');
    changeValue(one, 'gone', 2);
    assert.deepEqual([one.get('gone'), group.has('gone')], [2, false]);
    // What the group said of a name holds in the run: how many it keeps, and that it is a constant.
    saveValue(group, 'last', 'a', { mark: { keep: 1 } });
    const keeps = asItStands(group);
    changeValue(keeps, 'last', 'b');
    assert.deepEqual([keeps.map.all('last'), group.map.all('last')], [['b'], ['b']]);
    saveValue(group, 'fixed', { n: 1 }, { mark: { constant: true } });
    const run = asItStands(group);
    assert.throws(() => changeValue(run, 'fixed.n', 2), /"fixed\.n" is a constant/);
    assert.deepEqual([run.get('fixed.n'), group.get('fixed.n')], [1, 1]);
  });
});

test('a line of a flow is still one of that flow where it goes on as it stood', async () => {
  const whose = flow(
    'Outer',
    async () => flowAround(asItStands(currentScope().child('step', 'a line')))?.name,
  );
  await inTest(async () => {
    assert.equal(await whose(), 'Outer');
  });
});

test('a value kept for a pass of a loop is, in the context a pass hands over, the one of that pass', async () => {
  let n = 0;
  const made = cache.oncePerPass(() => ++n);
  defineValue('ticket', made);
  const see = flow('See', async () => [data.get('ticket'), data.get('own')]);
  await inTest(async () => {
    const loop = currentScope().child('step', 'a loop');
    const begin = loopIn(loop);
    const passes: { now: Scope; ticket?: unknown }[] = [];
    for (const pass of [1, 2, 3]) {
      begin(pass);
      const at = loop.child('step', `pass ${pass}`);
      defines({ own: made }, at);
      const now = asItStands(at.child('step', 'a line'));
      // The line may come before the first use of the value.
      passes.push({ now, ticket: at.get('ticket') });
      at.get('own');
    }
    const seen = await Promise.all(
      passes.map(({ now }) => runInScope(now, () => see({}, { context: true }))),
    );
    assert.deepEqual(seen, [
      [1, 2],
      [3, 4],
      [5, 6],
    ]);
    assert.equal(loop.get('ticket'), 5, 'what a run of an earlier pass reads changes nothing for this one');
    assert.equal(n, 6);
  });
  undefineValue('ticket');
});

test('one that waits is kept for its pass too, while the next pass makes its own', async () => {
  let n = 0;
  const slow = cache.oncePerPass(async () => {
    const mine = ++n;
    await new Promise((r) => setTimeout(r, 10));
    return mine;
  });
  const see = flow('See', { inputs: { ticket: { kind: 'number' } } }, async ({ ticket }) => ticket);
  await inTest(async () => {
    const loop = currentScope().child('step', 'a loop');
    const begin = loopIn(loop);
    defines({ ticket: slow }, loop);
    const run = (from: Scope) => runInScope(from, () => see({}, { context: true }));
    begin(1);
    const first = asItStands(loop.child('step', 'pass 1'));
    assert.deepEqual(await Promise.all([run(first), run(first)]), [1, 1]);
    begin(2);
    const second = asItStands(loop.child('step', 'pass 2'));
    assert.deepEqual(await Promise.all([run(second), run(first), run(second)]), [2, 1, 2]);
    assert.equal(n, 2);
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

test('an input and a set may be called as every object has something', async () => {
  const inputs = { constructor: { kind: 'text', default: 'usual' }, valueOf: { kind: 'text' } };
  const odd = flow('Odd', { inputs, sets: { toString: { valueOf: 'of the set' } } }, async (given) => [
    given.constructor,
    data.get('constructor'),
    given.valueOf,
  ]);
  const plain = flow('Plain', { inputs }, async (given) => given.valueOf);
  await inTest(async () => {
    assert.deepEqual(await odd(), ['usual', 'usual', 'of the set']);
    assert.deepEqual(await odd({ constructor: 'x' }, { set: 'toString' }), ['x', 'x', 'of the set']);
    await assert.rejects(plain(), /"Plain" needs its input "valueOf" \(text\)/);
    await assert.rejects(plain({ toString: 'x', valueOf: 'y' }), /"Plain" takes no input "toString"/);
    await assert.rejects(odd({}, { set: 'constructor' }), /no set of values named "constructor"/);
    assert.deepEqual(matching(inputs, { valueOf: 1, toString: 2 }), {
      given: { valueOf: 1 },
      left: [{ name: 'toString', meant: undefined }],
    });
  });
  assert.throws(
    () => flow('Bad', { inputs: { a: { kind: 'text' } }, sets: { one: { toString: 1 } } }, async () => {}),
    /the set "one" fills "toString", which it does not take/,
  );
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
