// The wait for a value by itself, with no browser: when it ends, what it gives, and that its looking is
// told to nobody. In real runs, with workers and background runs: `waitvalue.e2e.ts`; with a run's map
// another machine holds: `remote.e2e.ts`.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { data, defineValue, NamedElement, saveToRun, withScope } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { onResolve } from '../template/index.ts';
import { bindLine } from './bind.ts';
import { stepEngine } from './core.ts';
import { inItsTime, lengthSaid, refuseUnsaved, waitForValue } from './valuewait.ts';

const phrase = (line: string) => bindLine(line, stepEngine()).actions[0];
const waits = (line: string, timeout: number) => {
  const a = phrase(line);
  return inItsTime(a, (x) => waitForValue(x, timeout));
};
const later = (ms: number, fn: () => unknown) => setTimeout(fn, ms);

const told: { ref: string; missing?: boolean }[] = [];
onResolve((e) => told.push({ ref: e.ref, ...(e.missing ? { missing: true } : {}) }));

function ownRun(t: { after(fn: () => void): void }): void {
  const before = process.env.PLAYBLOCKS_RESULTS_DIR;
  process.env.PLAYBLOCKS_RESULTS_DIR = join(tempDir(t, 'pb-wait-'), 'results');
  t.after(() => {
    if (before === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = before;
  });
}

test('it ends as the value comes, gives it, and tells of the look that found it alone', async (t) => {
  ownRun(t);
  await withScope('test', 'a test', async () => {
    const scope = data.scope;
    later(250, () => saveToRun('token', 'T-1'));
    told.length = 0;
    assert.equal(await waits('wait for "{{run: token}}"', 5000), 'T-1');
    assert.deepEqual(told, [{ ref: 'run: token' }]);
    // With a time beside it, what came is given all the same.
    assert.equal(await waits('wait for "{{run: token}}" or 1 second', 5000), 'T-1');
    // Any other value is waited for alike, an empty one too, and one a definition makes is made once.
    later(150, () => scope.set('empty', ''));
    assert.equal(await waits('wait for "{{empty}}"', 5000), '');
    let made = 0;
    later(150, () => defineValue('ticket', () => `V-${++made}`));
    assert.equal(await waits('wait for "{{ticket}}"', 5000), 'V-1');
    assert.equal(made, 1);
    later(150, () => saveToRun('due', '2026-03-07'));
    const due = (await waits('wait for "{{run: due}}" date', 5000)) as { month: number };
    assert.equal(due.month, 3);
  });
});

test('nothing, saved, is a value that came: as a condition it is no', async (t) => {
  ownRun(t);
  await withScope('test', 'a test', async () => {
    data.scope.set('reply', null);
    assert.equal(await waits('wait for "{{reply}}" or 1 second', 5000), null);
    // A wait that has nothing to give back says that it ended.
    assert.equal(
      await inItsTime(phrase('wait for the "Done" Text or 1 second'), async () => undefined),
      true,
    );
  });
});

test('its time running out fails, or with a time beside it says that nothing came', async (t) => {
  ownRun(t);
  await withScope('test', 'a test', async () => {
    told.length = 0;
    await assert.rejects(waits('wait for "{{run: never}}"', 300), {
      code: 'E_TIMEOUT',
      message: '{{run: never}} has no value yet: timed out after 300 ms',
    });
    const from = Date.now();
    assert.equal(await waits('wait for "{{run: never}}" or 300 milliseconds', 5000), false);
    assert.ok(Date.now() - from < 2000);
    assert.deepEqual(told, []);
    // A reference that cannot be read is no matter of time.
    await assert.rejects(waits('wait for "{{a | b}}"', 5000), /a function goes around the name/);
  });
});

test('a saved time beside a wait is read each time the wait begins', async (t) => {
  ownRun(t);
  await withScope('test', 'a test', async () => {
    const line = 'wait for "{{run: never}}" or {{pause}} duration';
    for (const [pause, least] of [
      ['200 milliseconds', 190],
      ['0.6 seconds', 590],
    ] as const) {
      data.scope.set('pause', pause);
      const from = Date.now();
      assert.equal(await waits(line, 5000), false);
      const took = Date.now() - from;
      assert.ok(took >= least && took < least + 1500, `${pause}: ${took} ms`);
    }
    data.scope.set('pause', '5');
    await assert.rejects(waits(line, 5000), /holds "5", which is no length of time/);
  });
});

test('a length of time a value holds, and a bare name that holds nothing', async () => {
  await withScope('test', 'a test', async () => {
    const long = (v: unknown) => {
      data.scope.set('pause', v);
      return lengthSaid(phrase('wait for {{pause}} duration'));
    };
    assert.equal(long('1.5 minutes'), 90_000);
    assert.throws(() => long('5'), /no length of time/);
    assert.throws(() => long(5), /no length of time/);
    assert.throws(() => long('soon'), /holds "soon", which is no length of time/);
    data.scope.set('n', 5);
    assert.equal(lengthSaid(phrase('wait for "{{n}} seconds" duration')), 5000);
    assert.equal(lengthSaid(phrase('wait for 2 seconds')), 2000);
    assert.throws(() => lengthSaid(phrase('wait for {{nothing}} duration')), /found nothing/);
    await assert.rejects(refuseUnsaved(phrase('wait for {{nothing}}')), /names no thing to wait for/);
    await refuseUnsaved(phrase('wait for {{n}}'));
    await refuseUnsaved(phrase('wait for the "{{nothing}}" Text'));
  });
});

test('a saved length of time that is not said to be one: among things it is refused, alone the time running out tells', async () => {
  await withScope('test', 'a test', async () => {
    data.scope.set('pause', '2 seconds');
    data.scope.set('word', 'Done');
    data.scope.set(
      'row',
      new NamedElement({ type: 'Row', description: 'the 1st Row', value: 'Ada', parts: {} }),
    );
    const beside = (ref: string) => refuseUnsaved(phrase(`wait for the "Done" Text or {{${ref}}}`));
    await assert.rejects(beside('pause'), {
      message: '{{pause}} holds "2 seconds", which is no thing to wait for',
      possibleCause: /said to be one \(\{\{pause\}\} duration\)/,
    });
    await assert.rejects(beside('word'), { possibleCause: /the "\{\{word\}\}" Text/ });
    await assert.rejects(beside('nothing'), /names no thing to wait for/);
    await beside('row');
    const late = async () => {
      throw new PbError('E_TIMEOUT', 'it did not appear');
    };
    await assert.rejects(inItsTime(phrase('wait for {{pause}}'), late), {
      message: 'it did not appear',
      possibleCause: /said to be one \(\{\{pause\}\} duration\)/,
    });
    await assert.rejects(inItsTime(phrase('wait for {{word}}'), late), { possibleCause: undefined });
  });
});
