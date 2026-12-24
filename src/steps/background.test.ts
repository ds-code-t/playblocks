// What is told of a run: of the latest of its name to begin, whichever ends first, with a key and without; and
// one that goes on in the background is one run with what it does.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flow, runOf, step, withScope } from '../data/index.ts';
import { inBackground, waitFor } from './background.ts';
import { attempt, hardFail, log, softFail, verify, walk } from './outcome.ts';

/** A run that goes on until it is told how to end. */
function held(): { run: () => Promise<string>; pass(v: string): void; fail(why: string): void } {
  let pass!: (v: string) => void;
  let fail!: (why: string) => void;
  const end = new Promise<string>((res, rej) => {
    pass = res;
    fail = (why) => rej(new Error(why));
  });
  return { run: () => end, pass, fail };
}
const told = (name: string): unknown[] => {
  const r = runOf(name) ?? {};
  return [r.$status, r.$passed, r.$RETURN, (r.$error as { message?: string } | undefined)?.message, r.$runs];
};
const soft = { ifItFails: 'ignore' } as const;

test('a run that ends after a later one of its name has begun tells nothing of that one', () =>
  withScope('test', 'two runs', async () => {
    for (const key of [undefined, 'pay']) {
      const name = key ?? 'Pay';
      const ends = [held(), held()];
      let nth = 0;
      const pay = flow('Pay', () => ends[nth++]!.run());
      inBackground(name, () => pay({}, { as: key }), { ...soft, noKey: !key });
      await new Promise((r) => setTimeout(r, 5));
      assert.deepEqual(told(name), ['running', undefined, undefined, undefined, 1], name);
      const second = pay({}, { as: key }).catch(() => undefined);
      ends[1]!.fail('no stock');
      await second;
      assert.deepEqual(told(name), ['failed', false, undefined, 'no stock', 2], name);
      ends[0]!.pass('paid');
      await waitFor(name);
      assert.deepEqual(
        told(name),
        ['failed', false, undefined, 'no stock', 2],
        `${name}: the first ends last`,
      );
    }
  }));

test('a run in the background is one run with the step or the flow it does', () =>
  withScope('test', 'one run', async () => {
    inBackground('Upload', () => step('Upload', async () => 'by the step', { name: 'Upload' }));
    await waitFor('Upload');
    assert.deepEqual(told('Upload'), ['passed', true, 'by the step', undefined, 1]);
    inBackground('Upload', async () => 'by plain code');
    await waitFor('Upload');
    assert.deepEqual(told('Upload'), ['passed', true, 'by plain code', undefined, 2]);
    inBackground('Upload', () => Promise.reject(new Error('gone')), soft);
    await waitFor('Upload');
    assert.deepEqual(told('Upload'), ['failed', false, undefined, 'gone', 3]);
  }));

test('a second run in the background is refused while the first goes on, whatever ran under its name since', () =>
  withScope('test', 'still running', async () => {
    const first = held();
    inBackground('Save', first.run);
    await step('Save', async () => 'done', { name: 'Save' });
    assert.throws(() => inBackground('Save', async () => 'x'), /already running in the background/);
    first.pass('ok');
    await new Promise((r) => setTimeout(r, 5));
    inBackground('Save', async () => 'x');
    assert.equal(await waitFor('Save'), 'x');
  }));

test('runs of one key inside two others are two, each with its own end', () =>
  withScope('test', 'two orders', async () => {
    const ends = { A: held(), B: held() };
    const got: string[] = [];
    const order = flow('Order', { inputs: { who: { kind: 'text' } } }, async (input) => {
      const { who } = input as { who: 'A' | 'B' };
      inBackground('pay', ends[who].run);
      got.push(
        await waitFor('pay').then(
          (v) => `${who} ${v}`,
          (e: Error) => `${who} ${e.message}`,
        ),
      );
    });
    const both = [order({ who: 'A' }, { as: 'first' }), order({ who: 'B' }, { as: 'second' })];
    await new Promise((r) => setTimeout(r, 5));
    ends.B.fail('no stock for B');
    await new Promise((r) => setTimeout(r, 5));
    ends.A.pass('paid');
    await Promise.all(both);
    assert.deepEqual(got, ['B "pay" failed in the background: no stock for B', 'A paid']);
    assert.deepEqual(
      ['first', 'second'].map((k) => (runOf(k)!.pay as { $status: string }).$status),
      ['passed', 'failed'],
    );
  }));

/** A check that fails softly: outside a test Playwright's own `expect.soft` throws what it would note. */
function failsSoftly(why: string): void {
  try {
    softFail(new Error(why));
  } catch (e) {
    if (!(e as Error).message.includes(why)) throw e;
  }
}
const later = () => new Promise((r) => setTimeout(r, 5));

test('a run is told of the soft failures in it, and of none that goes on beside it', () =>
  withScope('test', 'beside each other', async () => {
    const [ends, wait] = [held(), held()];
    // In the background, a flow with a key, a step with a name, and a block with one: each passes.
    inBackground('Export', ends.run);
    const pay = flow('Pay', () => ends.run());
    const beside: Promise<unknown>[] = [
      pay({}, { as: 'pay' }),
      step('a step', ends.run, { name: 'step' }),
      log('a block', ends.run, { name: 'block', type: 'container' }),
      attempt('a try', ends.run, { name: 'tried' }),
    ];
    // And one in which a check fails softly, two runs deep.
    const outer = flow('Outer', () =>
      step(
        'inner',
        async () => {
          failsSoftly('expected "$4" to be "$5"');
          await wait.run();
        },
        { name: 'inner' },
      ),
    );
    beside.push(outer({}, { as: 'outer' }));
    await later();
    failsSoftly('of the test itself');
    wait.pass('');
    ends.pass('done');
    await Promise.all(beside);
    assert.equal(await waitFor('Export'), 'done');
    for (const name of ['Export', 'pay', 'step', 'block', 'tried'])
      assert.deepEqual(told(name).slice(0, 2), ['passed', true], name);
    for (const name of ['outer', 'inner'])
      assert.deepEqual(told(name), ['soft-failed', false, undefined, 'expected "$4" to be "$5"', 1], name);
  }));

test('what fails softly in a run in the background is told of that run, and of what answers for it alone', () =>
  withScope('test', 'its own', async () => {
    const run = held();
    const checks = async () => {
      failsSoftly('the total is "$4"');
      await run.run();
    };
    // Nothing answers for it: it fails where something waits on it, and the flow that began it is none of it.
    const start = flow('Start', async () => {
      inBackground('Totals', checks);
      await later();
    });
    await start({}, { as: 'start' });
    assert.deepEqual(told('start').slice(0, 2), ['passed', true]);
    // A `verify` around it answers for it.
    await verify(
      'the totals',
      async () => {
        inBackground('Soft totals', checks);
        await later();
        run.pass('');
        await waitFor('Soft totals');
      },
      { name: 'block' },
    );
    assert.deepEqual(told('Soft totals').slice(0, 2), ['soft-failed', false]);
    assert.deepEqual(told('block').slice(0, 2), ['soft-failed', false]);
    assert.equal((runOf('start')!.Totals as { $status: string }).$status, 'failed');
    // One that says itself what its failure is worth is its own too, whichever is over first.
    for (const ifItFails of ['ignore', 'soft'] as const)
      for (const first of ['the run', 'the flow'] as const) {
        const more = held();
        const begin = flow('Begin', async () => {
          inBackground('Own', first === 'the run' ? checks : () => more.run().then(checks), { ifItFails });
          await later();
        });
        const as = `${ifItFails}, ${first}`;
        await begin({}, { as });
        more.pass('');
        await later();
        assert.deepEqual(told(as).slice(0, 2), ['passed', true], as);
      }
  }));

test('a hard failure under walk is told of what it is in, and of none that goes on beside it', () =>
  withScope('test', 'walk', async () => {
    const [ends, wait] = [held(), held()];
    const fails = async () => {
      await wait.run();
      assert.equal(hardFail(new Error('no Save Button')), true);
    };
    const walked = walk(() =>
      Promise.all([
        log('a block', ends.run, { name: 'block', type: 'container' }),
        flow('Export', () => ends.run())({}, { as: 'export' }),
        log('the block', () => step('in it', fails, { name: 'in it' }), {
          name: 'its block',
          type: 'container',
        }),
      ]),
    );
    await later();
    wait.pass('');
    await later();
    ends.pass('done');
    await assert.rejects(walked, /no Save Button/);
    for (const name of ['block', 'export']) assert.deepEqual(told(name).slice(0, 2), ['passed', true], name);
    for (const name of ['in it', 'its block'])
      assert.deepEqual([...told(name).slice(0, 2), told(name)[3]], ['failed', false, 'no Save Button'], name);
  }));

test('a block that runs in the background under its own name is one run', () =>
  withScope('test', 'a block', async () => {
    const wrong = () => Promise.reject(new Error('no stock'));
    const blocks = { attempt, verify, log } as const;
    for (const [how, block] of Object.entries(blocks) as [string, typeof attempt][]) {
      const run = held();
      inBackground(how, () => block('ship it', run.run, { name: how }));
      let over = false;
      const waits = waitFor(how).then(() => (over = true));
      await later();
      assert.deepEqual([over, told(how)[0], told(how)[4]], [false, 'running', 1], how);
      run.pass('');
      await waits;
      assert.deepEqual(told(how), ['passed', true, true, undefined, 1], how);
    }
    inBackground('Up', () => attempt('ship it', wrong, { name: 'Up' }));
    assert.equal(await waitFor('Up'), false);
    assert.deepEqual([told('Up')[2], told('Up')[4]], [false, 1]);
  }));

test('a flow that runs itself, by itself or through another, is told of until the outer run is over', () =>
  withScope('test', 'itself', async () => {
    for (const [how, through] of [
      ['in front', false],
      ['in the background', false],
      ['in front', true],
      ['in the background', true],
    ] as const) {
      const [inner, outer] = [held(), held()];
      const pay: () => Promise<unknown> = flow('Pay', async () => {
        if (told('Pay')[4] === 2) return inner.run();
        await (through ? checkout() : pay());
        return outer.run();
      });
      const checkout = flow('Checkout', () => pay());
      await withScope('test', how, async () => {
        const run =
          how === 'in front' ? pay() : (inBackground('Pay', pay, { ...soft, noKey: true }), waitFor('Pay'));
        await later();
        assert.deepEqual(told('Pay').slice(0, 2), ['running', undefined], how);
        const waits = how === 'in front' ? run : waitFor('Pay');
        inner.pass('the inner one');
        await later();
        assert.deepEqual(told('Pay').slice(0, 3), ['running', undefined, undefined], how);
        outer.pass('the outer one');
        assert.deepEqual(await Promise.all([run, waits]), ['the outer one', 'the outer one'], how);
        assert.deepEqual(told('Pay'), ['passed', true, 'the outer one', undefined, 2], how);
      });
    }
  }));
