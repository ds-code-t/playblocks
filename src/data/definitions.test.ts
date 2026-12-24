// Caching in definitions, generators, and a step's own definitions (written in a spec as given lines).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve, resolveAsync, settling } from '../template/index.ts';
import {
  attemptRead,
  cache,
  type Definition,
  type DefinitionContext,
  type DefinitionUsed,
  data,
  defineValue,
  generate,
  inPhrases,
  keptTogether,
  loopIn,
  namedElement,
  onDefinitionUse,
  phraseBegins,
  undefineValue,
  useCall,
  defines,
  withDefinitionsReady,
  withScope,
} from './index.ts';

test('a definition runs each time its name is used, and decides to keep or make', async () => {
  let n = 0;
  defineValue('pbDefCounter', () => ++n);
  try {
    assert.equal(resolve('{{pbDefCounter}}'), 1);
    assert.equal(resolve('{{pbDefCounter}}'), 2);
    // It sees its last value and when it was made.
    defineValue('pbDefSees', (c: DefinitionContext) => ({ last: c.last ?? null, made: c.made }));
    assert.deepEqual(resolve('{{pbDefSees}}'), { last: null, made: 0 });
    assert.deepEqual(resolve('{{pbDefSees.made}}'), 1);
    // Lazy: a branch never reached never runs it.
    assert.equal(resolve('{{(true ? "x" : pbDefCounter)}}'), 'x');
    assert.equal(n, 2);
  } finally {
    undefineValue('pbDefCounter');
    undefineValue('pbDefSees');
  }
});

test('ready-made caching: once per test, per step, per pass, for a time; the trace says cached or fresh', async () => {
  const uses: boolean[] = [];
  onDefinitionUse((e) => {
    if (e.name === 'pbPerTest') uses.push(e.cached);
  });
  defineValue('pbPerTest', cache.oncePerTest(generate.guid()));
  defineValue('pbPerStep', cache.oncePerStep(generate.guid()));
  defineValue('pbPerPass', cache.oncePerPass(generate.guid()));
  try {
    await withScope('test', 't1', async () => {
      const a = resolve('{{pbPerTest}}');
      assert.match(String(a), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      assert.equal(resolve('{{pbPerTest}}'), a);
      // In a nested step: still the same test.
      await withScope('step', 's1', () => assert.equal(resolve('{{pbPerTest}}'), a));
      // Per step: the same inside one step, new in another.
      const s1 = await withScope('step', 'a', () => [resolve('{{pbPerStep}}'), resolve('{{pbPerStep}}')]);
      assert.equal(s1[0], s1[1]);
      const s2 = await withScope('step', 'b', () => resolve('{{pbPerStep}}'));
      assert.notEqual(s2, s1[0]);
      // Per pass of the nearest loop.
      await withScope('step', 'loop', () => {
        const pass = loopIn();
        pass(1);
        const p1 = resolve('{{pbPerPass}}');
        assert.equal(resolve('{{pbPerPass}}'), p1);
        // A loop inside has values of its own, and leaves this pass its one.
        withScope('step', 'inner loop', () => {
          loopIn()(1);
          assert.notEqual(resolve('{{pbPerPass}}'), p1);
        });
        assert.equal(resolve('{{pbPerPass}}'), p1);
        pass(2);
        assert.notEqual(resolve('{{pbPerPass}}'), p1);
      });
    });
    const other = await withScope('test', 't2', () => resolve('{{pbPerTest}}'));
    assert.ok(other);
    assert.deepEqual(uses.slice(0, 3), [false, true, true]);
    assert.equal(uses.at(-1), false, 'a new test makes a new one');
  } finally {
    for (const n of ['pbPerTest', 'pbPerStep', 'pbPerPass']) undefineValue(n);
  }
  // For a time.
  let t = 0;
  defineValue(
    'pbForTime',
    cache.forTime(5, () => ++t),
  );
  try {
    assert.equal(resolve('{{pbForTime}}'), 1);
    assert.equal(resolve('{{pbForTime}}'), 1);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(resolve('{{pbForTime}}'), 2);
  } finally {
    undefineValue('pbForTime');
  }
});

test('a loop inside another in one scope is a loop of its own each time it runs', () => {
  let n = 0;
  defineValue(
    'pbShared',
    cache.oncePerPass(() => ++n),
  );
  const seen: unknown[] = [];
  try {
    withScope('test', 'shared', () => {
      const outer = loopIn();
      for (const k of [1, 2]) {
        outer(k);
        // Of one pass alone, so nothing but which loop it is tells the two apart.
        const inner = loopIn();
        inner(1);
        seen.push(resolve('{{pbShared}}'), resolve('{{pbShared}}'), resolve('{{$loop}}'));
      }
    });
    assert.deepEqual(seen, [1, 1, 1, 2, 2, 1]);
  } finally {
    undefineValue('pbShared');
  }
});

test('saving the value again under another key freezes it', async () => {
  let n = 0;
  defineValue('pbFreeze', () => ++n);
  try {
    await withScope('test', 'freeze', () => {
      data.set('frozen', resolve('{{pbFreeze}}'));
      resolve('{{pbFreeze}}');
      assert.equal(resolve('{{frozen}}'), 1);
    });
  } finally {
    undefineValue('pbFreeze');
  }
});

test('generators take options', () => {
  const c = { name: 'x', last: undefined, made: 0, keys: { step: 1 }, now: 0, keep: () => undefined };
  assert.match(String(generate.guid({ dashes: false })(c)), /^[0-9a-f]{32}$/);
  assert.match(String(generate.guid({ letters: false, length: 12 })(c)), /^\d{12}$/);
  assert.match(String(generate.guid({ upper: true })(c)), /^[0-9A-F-]{36}$/);
  assert.match(String(generate.text({ length: 5, digits: false })(c)), /^[a-z]{5}$/);
  const num = Number(generate.number({ min: 3, max: 4 })(c));
  assert.ok(num === 3 || num === 4);
  assert.equal(generate.timestamp({ as: 'ms' })({ ...c, now: 42 }), 42);
});

test("a step's own definitions (given lines in a spec): names for the step and its nested steps only, worked out when used", async () => {
  let ran = 0;
  await withScope('test', 'w', async () => {
    await withScope('step', 'outer', async () => {
      defines({ A: () => ++ran, greeting: 'Hi {{who}}', who: 'Ada' });
      assert.equal(ran, 0, 'never runs on its own');
      assert.equal(resolve('{{greeting}}'), 'Hi Ada');
      await withScope('step', 'inner', () => assert.equal(resolve('{{A}}'), 1));
      // A value saved under the name in a nested step wins there.
      await withScope('step', 'inner2', () => {
        data.step.set('who', 'Bo');
        assert.equal(resolve('{{greeting}}'), 'Hi Bo');
      });
    });
    // Gone when the step finishes.
    assert.equal(resolve('{{greeting}}'), null);
  });
});

test('an async definition (a subflow) is worked out when reached, nothing runs twice', async () => {
  let calls = 0;
  let sync = 0;
  await withScope('test', 'async', async () => {
    defines({
      order: async () => {
        calls++;
        return { id: 'O-1' };
      },
      stamp: () => ++sync,
      never: async () => {
        throw new Error('not reached');
      },
    });
    assert.equal(await resolveAsync('{{stamp}} {{order.id}} {{(false ? never : "ok")}}'), '1 O-1 ok');
    assert.equal(calls, 1);
    assert.equal(sync, 1, 'the value made before the retry is handed back, not made again');
    assert.throws(() => resolve('{{order}}'), /async definition/);
  });
});

test('an async definition held for a phrase is read synchronously, once made', async () => {
  await withScope('step', 'held', async () => {
    let calls = 0;
    defines({
      order: async () => {
        calls++;
        return { id: `O-${calls}` };
      },
    });
    assert.throws(() => resolve('{{order.id}}'), /async definition/);
    // A phrase beside it has one of its own.
    await Promise.all(
      ['O-1', 'O-2'].map((id) =>
        withDefinitionsReady(async (ready) => {
          await ready.settle(['order', 'nothing']);
          assert.equal(resolve('{{order.id}}'), id);
          await new Promise((r) => setTimeout(r, id === 'O-1' ? 20 : 5));
          assert.equal(resolve('{{order.id}} again'), `${id} again`, 'held for the whole phrase');
        }),
      ),
    );
    assert.equal(calls, 2);
    assert.throws(() => resolve('{{order.id}}'), /async definition/, 'released after the phrase');
    await withDefinitionsReady(async (ready) => {
      await ready.settle(['order']);
      assert.equal(resolve('{{order.id}}'), 'O-3', 'the next phrase asks the definition again');
    });
  });
});

test('only asked, a definition is worked out for whoever reads it first, and once for a phrase', async () => {
  let n = 0;
  await withScope('step', 'asked', async () => {
    defines({ next: () => ++n, late: async () => ++n, all: () => ({ next: data.step.get('next') }) });
    // On its own a question works it out, as a read does.
    assert.equal(data.step.has('next'), true);
    assert.equal(resolve('{{next}}'), 2);
    await inPhrases(async () => {
      phraseBegins();
      assert.equal(data.step.has('next'), true);
      assert.equal(namedElement('next'), undefined);
      assert.equal(n, 3);
      assert.equal(resolve('{{next}} {{next}}'), '3 4');
      assert.equal(keptTogether('next'), undefined);
      assert.equal(n, 4, 'what it gave last says it');
      assert.equal(resolve('{{next}}'), 5);
      // What one phrase asked and did not read is nothing to the next, and what a definition reads is read.
      phraseBegins();
      assert.equal(data.step.has('next'), true);
      phraseBegins();
      assert.equal(data.step.has('all.next'), true);
      assert.equal(n, 7);
      assert.equal(resolve('{{next}}'), 8);
      assert.equal(namedElement('late'), undefined, 'one that has to be waited for keeps nothing before');
      assert.equal(n, 8);
    });
  });
});

test('a call of a function is worked out as a definition is, told from others by what it is given', async () => {
  const seen: string[] = [];
  const call = (of: number) =>
    useCall(
      '$f()',
      () => `f ${of}`,
      () => {
        seen.push(`f ${of}`);
        return Promise.resolve(of * 10);
      },
    );
  let plain = 0;
  const count = () =>
    useCall(
      '$n()',
      () => 'n',
      () => ++plain,
    );
  assert.throws(() => call(1), /\$f\(\)\}\} is worked out by an async definition/);
  assert.equal(
    await settling(() => `${count()} ${call(1)} ${call(2)} ${call(1)} ${count()}`),
    '1 10 20 10 2',
  );
  assert.deepEqual(seen, ['f 1', 'f 1', 'f 2', 'f 1']);
  assert.equal(
    await settling(() => `${count()} ${count()} ${call(3)}`),
    '3 4 30',
    'two alike in front of one that waits',
  );
  await withDefinitionsReady(async (ready) => {
    const read = () => attemptRead([], () => `${count()} ${call(1)}`);
    const { uses, needs } = read() as { uses: DefinitionUsed[]; needs: Definition };
    ready.ahead(uses);
    await ready.settle([needs]);
    assert.equal(call(1), 10);
    assert.equal(call(1), 10, 'one value for all of a phrase');
    assert.equal(count(), 5, 'what it gave ahead is handed back');
    assert.equal(count(), 6);
  });
  assert.equal(seen.length, 6);
});
