// What is told of a run: of the latest of its name to begin, whichever ends first, with a key and without; and
// one that goes on in the background is one run with what it does.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flow, runOf, step, withScope } from '../data/index.ts';
import { inBackground, waitFor } from './background.ts';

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
