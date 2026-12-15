// Triggers: checked like hooks, merged by name, and reach decides where they apply.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scope } from '../data/index.ts';
import {
  checkTriggers,
  DEFAULT_TRIGGERS,
  mergeTriggers,
  stopIfTold,
  triggersHere,
  unwatchStep,
  watchStep,
} from './triggers.ts';

test('a trigger names its condition and its limits; unknown fields and conditions are errors', () => {
  checkTriggers({ a: { on: 'url change', step: 'log "moved"', once: true, gap: 500, delay: 100 } }, 'x');
  checkTriggers({ b: 'off', c: { on: 'every', seconds: 5, run: 'Note it' } }, 'x');
  assert.throws(() => checkTriggers({ a: { on: 'sometimes' } }, 'x'), /on is one of/);
  assert.throws(() => checkTriggers({ a: { on: 'every' } }, 'x'), /every needs seconds/);
  assert.throws(() => checkTriggers({ a: { on: 'step time', onLimit: 'fail' } }, 'x'), /needs over/);
  assert.throws(() => checkTriggers({ a: { on: 'each step', when: 1 } }, 'x'), /unknown field "when"/);
  assert.throws(
    () => checkTriggers({ a: { on: 'each step', reach: 'everywhere' } }, 'x'),
    /reach is this, nested or after/,
  );
});

test('triggers merge by name like hooks: add, merge into an inherited one, switch off', () => {
  const m = mergeTriggers(DEFAULT_TRIGGERS, {
    'loop limit': { on: 'loop', passes: 5 },
    mine: { on: 'each step', step: 'x' },
  });
  const { about, example, ...rest } = m['loop limit'] as unknown as Record<string, unknown>;
  assert.deepEqual(rest, { on: 'loop', passes: 5, over: 600_000, onLimit: 'fail' });
  assert.ok(about && example, 'the shipped trigger keeps its explanation');
  assert.equal(mergeTriggers(m, { mine: 'off' }).mine, 'off');
});

test('reach "this" applies only on the step that defines it; a watchdog stops at the next boundary', async () => {
  const step = new Scope('step', 's');
  const inner = step.child('step', 'inner');
  const list = {
    here: { on: 'each step' as const, reach: 'this' as const },
    all: { on: 'each step' as const },
  };
  const at = { here: step, all: step };
  assert.deepEqual(
    triggersHere(list, at, step).map((x) => x.name),
    ['here', 'all'],
  );
  assert.deepEqual(
    triggersHere(list, at, inner).map((x) => x.name),
    ['all'],
  );
  watchStep(step, [{ name: 'dog', item: { on: 'step time', over: 20, onLimit: 'fail' } }]);
  stopIfTold(inner);
  await new Promise((r) => setTimeout(r, 60));
  assert.throws(() => stopIfTold(inner), /took too long: the "dog" trigger/);
  unwatchStep(step);
  stopIfTold(inner);
});
