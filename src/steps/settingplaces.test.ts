// Where a line's change of a setting goes, read off the steps as written: the hint on the line, and what
// a settings panel shows of the lines above a step.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settingNames } from '../settings/index.ts';
import { effectiveSignals } from '../records/index.ts';
import { hintsFor } from './hints.ts';
import { linesOfSettings, type PlacedStep, settingsBefore } from './settingplaces.ts';

const SLOW = 'set the "waitTime" setting to 10 seconds';
const CLICK = 'click the "Save" Button';
const IN = 'in the "Orders" Table:';

test('a line reaches the nearest block that sets its setting itself, else the test', () => {
  const at = (steps: PlacedStep[]) =>
    linesOfSettings(steps).map((l) => [l.key, l.value, l.block, l.sometimes]);
  assert.deepEqual(at([{ sentence: IN }, { sentence: SLOW, in: 0 }]), [
    ['waitTime', '10 seconds', undefined, undefined],
  ]);
  assert.deepEqual(
    at([
      { sentence: IN, settings: { waitTime: 5 } },
      { sentence: SLOW, in: 0 },
    ]),
    [['waitTime', '10 seconds', 0, undefined]],
  );
  assert.deepEqual(
    at([
      { sentence: IN, settings: { level: 'page' } },
      { sentence: 'clear the "level" setting', in: 0 },
    ]),
    [['level.steps', undefined, 0, undefined]],
  );
  assert.deepEqual(
    at([{ sentence: `if "{{x}}", ${SLOW}` }, { sentence: `whenever the page loads, ${SLOW}` }]),
    [
      ['waitTime', '10 seconds', undefined, true],
      ['waitTime', '10 seconds', undefined, true],
    ],
  );
  assert.deepEqual(at([{ sentence: 'no line at all' }]), []);
});

test('what the lines above a step have set there: the last that reaches it, and whether it may not have run', () => {
  const before = (steps: PlacedStep[], i = steps.length - 1) =>
    Object.values(settingsBefore(steps, i)).map((l) => [l.name, l.value, l.step, l.sometimes]);
  assert.deepEqual(before([{ sentence: SLOW }, { sentence: CLICK }]), [
    ['waitTime', '10 seconds', 0, undefined],
  ]);
  assert.deepEqual(before([{ sentence: SLOW }, { sentence: CLICK }], 0), [], 'from the line on');
  assert.deepEqual(
    before([{ sentence: SLOW }, { sentence: 'clear the "waitTime" setting' }, { sentence: CLICK }]),
    [],
  );
  // Out of a block that sets it itself, the line's change is over; inside one, a change further out is hidden.
  const own = { sentence: IN, settings: { waitTime: 5 } };
  assert.deepEqual(before([own, { sentence: SLOW, in: 0 }, { sentence: CLICK }]), []);
  assert.deepEqual(before([own, { sentence: SLOW, in: 0 }, { sentence: CLICK, in: 0 }]), [
    ['waitTime', '10 seconds', 1, undefined],
  ]);
  assert.deepEqual(before([{ sentence: SLOW }, own, { sentence: CLICK, in: 1 }]), []);
  // In a loop or a condition it may not have run; for a step beside it there, it has.
  const loop = { sentence: 'for every Row:' };
  assert.deepEqual(before([loop, { sentence: SLOW, in: 0 }, { sentence: CLICK }]), [
    ['waitTime', '10 seconds', 1, true],
  ]);
  assert.deepEqual(before([loop, { sentence: SLOW, in: 0 }, { sentence: CLICK, in: 0 }]), [
    ['waitTime', '10 seconds', 1, undefined],
  ]);
  assert.deepEqual(
    before([{ sentence: '', sometimes: true }, { sentence: SLOW, in: 0 }, { sentence: CLICK }]),
    [['waitTime', '10 seconds', 1, true]],
  );
  // What holds where such a line did not run is told with it.
  const { waitTime } = settingsBefore(
    [{ sentence: SLOW }, { sentence: 'if "{{x}}", clear the "waitTime" setting' }, { sentence: CLICK }],
    2,
  );
  assert.deepEqual([waitTime?.value, waitTime?.sometimes], [undefined, true]);
  assert.deepEqual([waitTime?.else?.value, waitTime?.else?.sometimes], ['10 seconds', undefined]);
});

test('the hint on a line that sets a setting says until when, and how to keep it to a stretch', () => {
  const says = (sentences: string[], around = {}) =>
    hintsFor(sentences, [], undefined, [], around)
      .filter((h) => h.id === 'setting-from-here')
      .map((h) => h.message);
  assert.deepEqual(says([SLOW]), [
    'From here on waitTime is 10 seconds, to the end of the test. For a stretch only, put a settings block around its steps.',
  ]);
  assert.match(says([SLOW], { flow: 'Pay' })[0]!, /to the end of the flow "Pay"/);
  const steps = [{ settings: { waitTime: 5 } }, { in: 0 }];
  assert.match(says([IN, SLOW], { steps })[0]!, /to the end of the block "in the "Orders" Table:"/);
  assert.deepEqual(says(['clear the "waitTime" setting', CLICK]), []);
});

test('the names a menu offers are those a line may set, or a step may read, each explained', () => {
  const names = settingNames(effectiveSignals({ mine: { about: 'Mine', on: { text: ['x'] } } }));
  const of = (key: string) => names.find((n) => n.key === key)!;
  for (const n of names)
    assert.ok(
      n.about && n.label && (n.set || n.read || n.key.startsWith('timeline') || n.key === 'localDashboard'),
      n.key,
    );
  assert.deepEqual(
    [of('waitTime').set, of('runOn').set, of('runOn').read, of('timeline').read],
    [true, false, true, false],
  );
  assert.deepEqual(
    [of('level').field, of('level').group],
    [['outside', 'isolated', 'page', 'anything'], 'Level and diagnosis'],
  );
  assert.deepEqual([of('whenever.screenshot').field, of('signals.mine').field], [['on', 'off'], ['off']]);
  assert.equal(
    names.filter((n) => n.set && ['reveal', 'names', 'focus'].includes(n.key)).length,
    0,
    'no whole map',
  );
});
