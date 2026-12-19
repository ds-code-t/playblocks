// The whenever rows' triggers: merged by name, watchdogs, and every as a timer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scope } from '../data/index.ts';
import {
  fireTriggersAt,
  stopIfTold,
  triggerTestEnd,
  triggerTestStart,
  unwatchStep,
  watchStep,
} from './triggers.ts';
import { mergeTriggers, SETTINGS_DEFAULTS } from '../settings/index.ts';

test('triggers merge by name: add, merge into an inherited one, switch off', () => {
  const m = mergeTriggers(SETTINGS_DEFAULTS.triggers, {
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

test('every is a timer: due on time, acted on at the next safe point, and stopped when the test ends', async () => {
  const ti = {} as never;
  triggerTestStart(ti);
  const fired: string[] = [];
  const kit = { ti, fire: async (name: string) => void fired.push(name) };
  const list = [{ name: 'tick', item: { on: 'every' as const, seconds: 0.05, step: 'log "tick"' } }];
  await fireTriggersAt('step', list, kit);
  assert.deepEqual(fired, [], 'not due yet at the first look');
  await new Promise((r) => setTimeout(r, 120));
  await fireTriggersAt('step', list, kit);
  assert.deepEqual(fired, ['tick'], 'the timer made it due; the safe point acted on it');
  await fireTriggersAt('step', list, kit);
  assert.deepEqual(fired, ['tick'], 'acted on once until the timer is due again');
  triggerTestEnd(ti);
});
