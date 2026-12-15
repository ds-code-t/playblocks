// The whenever rows' triggers: merged by name, and reach decides where they apply.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scope } from '../data/index.ts';
import { DEFAULT_TRIGGERS, mergeTriggers, stopIfTold, unwatchStep, watchStep } from './triggers.ts';

test('triggers merge by name: add, merge into an inherited one, switch off', () => {
  const m = mergeTriggers(DEFAULT_TRIGGERS, {
    'loop limit': { on: 'loop', passes: 5 },
    mine: { on: 'url change', step: 'x' },
  });
  assert.deepEqual(m['loop limit'], { on: 'loop', passes: 5, over: 600_000, onLimit: 'fail' });
  assert.equal(mergeTriggers(m, { mine: 'off' }).mine, 'off');
});

test('a watchdog stops at the next boundary', async () => {
  const step = new Scope('step', 's');
  const inner = step.child('step', 'inner');
  watchStep(step, [{ name: 'dog', item: { on: 'step time', over: 20, onLimit: 'fail' } }]);
  stopIfTold(inner);
  await new Promise((r) => setTimeout(r, 60));
  assert.throws(() => stopIfTold(inner), /took too long: the "dog" trigger/);
  unwatchStep(step);
  stopIfTold(inner);
});
