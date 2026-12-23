// Where a line's change of a setting goes, read off the steps as written: the hint on the line, and what
// a settings panel shows of the lines above a step.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from '../../scripts/testkit.ts';
import { withScope } from '../data/index.ts';
import {
  clearByLine,
  currentSettings,
  profile,
  setByLine,
  settingNames,
  type SettingsPatch,
} from '../settings/index.ts';
import { effectiveSignals } from '../records/index.ts';
import { hintsFor } from './hints.ts';
import { linesOfSettings, type PlacedStep, settingsAt } from './settingplaces.ts';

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

/** What gives a setting at a step (the last, unless said): the value, the line or the block, and the lines since that may have. */
const there = (steps: PlacedStep[], key = 'waitTime', i = steps.length - 1) => {
  const x = settingsAt(steps, i)[key];
  return x && [x.is, x.line ? `line ${x.line.step}` : x.step, (x.may ?? []).map((l) => [l.step, l.value])];
};

test('what a setting is at a step: by the last line that reaches it, by a block, and what may have changed it', () => {
  const tenSeconds = (step: number, may: unknown[] = []) => [10_000, `line ${step}`, may];
  assert.deepEqual(there([{ sentence: SLOW }, { sentence: CLICK }]), tenSeconds(0));
  assert.deepEqual(
    there([{ sentence: SLOW }, { sentence: CLICK }], 'waitTime', 0),
    undefined,
    'from the line on',
  );
  const CLEAR = 'clear the "waitTime" setting';
  assert.deepEqual(there([{ sentence: SLOW }, { sentence: CLEAR }, { sentence: CLICK }]), [
    undefined,
    undefined,
    [],
  ]);
  // Out of a block that sets it itself, the line's change is over; inside one, a change further out is hidden.
  const own = { sentence: IN, settings: { waitTime: 5 } };
  assert.deepEqual(there([own, { sentence: SLOW, in: 0 }, { sentence: CLICK }]), undefined);
  assert.deepEqual(there([own, { sentence: SLOW, in: 0 }, { sentence: CLICK, in: 0 }]), tenSeconds(1));
  assert.deepEqual(there([{ sentence: SLOW }, own, { sentence: CLICK, in: 1 }]), [5, 1, []]);
  // In a loop or a condition it may not have run; for a step beside it there, it has.
  const loop = { sentence: 'for every Row:' };
  assert.deepEqual(there([loop, { sentence: SLOW, in: 0 }, { sentence: CLICK }]), [
    undefined,
    undefined,
    [[1, '10 seconds']],
  ]);
  assert.deepEqual(there([loop, { sentence: SLOW, in: 0 }, { sentence: CLICK, in: 0 }]), tenSeconds(1));
  // What holds where such a line did not run is told with it.
  assert.deepEqual(
    there([{ sentence: SLOW }, { sentence: `if "{{x}}", ${CLEAR}` }, { sentence: CLICK }]),
    tenSeconds(0, [[1, undefined]]),
  );
  // Of an if and its else a test runs one.
  const branch = (name: string) => ({ in: 0, branch: name });
  assert.deepEqual(
    there([
      { sentence: '', sometimes: true },
      { sentence: SLOW, ...branch('DO') },
      { sentence: CLICK, ...branch('ELSE') },
    ]),
    undefined,
  );
});

test('a line further down a loop holds for the steps above it from the second pass on, while its block does', () => {
  const pass = (settings?: SettingsPatch, group?: SettingsPatch) => [
    { sentence: 'for every Row:', ...(settings ? { settings } : {}) },
    { sentence: IN, in: 0, ...(group ? { settings: group } : {}) },
    { sentence: CLICK, in: 1 },
    { sentence: SLOW, in: 1 },
  ];
  assert.deepEqual(there(pass(), 'waitTime', 2), [undefined, undefined, [[3, '10 seconds']]]);
  assert.deepEqual(there(pass({ waitTime: 7 }), 'waitTime', 2), [7, 0, [[3, '10 seconds']]]);
  assert.deepEqual(there(pass(undefined, { waitTime: 7 }), 'waitTime', 2), [7, 1, []], 'a group of the pass');
});

test('a pin holds against the lines and blocks in it, and a named profile sets what its block switches on', (t) => {
  slowProfile(t);
  const pinned = { sentence: IN, settings: { waitTime: 5, pin: 'waitTime' } };
  assert.deepEqual(there([pinned, { sentence: SLOW, in: 0 }, { sentence: CLICK, in: 0 }]), [5, 0, []]);
  assert.deepEqual(
    there([pinned, { sentence: IN, in: 0, settings: { waitTime: 9 } }, { sentence: CLICK, in: 1 }]),
    [5, 0, []],
  );
  const using = { sentence: '', settings: { profile: 'Slow' } };
  assert.deepEqual(there([using, { sentence: CLICK, in: 0 }]), [1900, 0, []]);
  assert.deepEqual(there([using, { sentence: SLOW, in: 0 }, { sentence: CLICK }]), undefined);
  assert.equal(linesOfSettings([using, { sentence: SLOW, in: 0 }])[0]!.block, 0);
  const says = (steps: PlacedStep[]) =>
    hintsFor(
      steps.map((s) => s.sentence),
      [],
      undefined,
      [],
      { steps },
    ).map((h) => h.message);
  assert.deepEqual(says([pinned, { sentence: SLOW, in: 0 }]), [
    'waitTime stays as it is: the block "in the "Orders" Table:" pins it.',
  ]);
  assert.match(says([using, { sentence: SLOW, in: 0 }]).at(-1)!, /to the end of the block around it/);
});

test('a named profile the project or the launch has switched on comes in there, and not again in a block', (t) => {
  slowProfile(t, { default: "{ profile: 'Slow' }", Fast: '{ waitTime: 50 }' });
  process.env.PLAYBLOCKS_PROFILE = 'Fast';
  t.after(() => delete process.env.PLAYBLOCKS_PROFILE);
  const using = (name: string) => [
    { sentence: '', settings: { profile: name } },
    { sentence: CLICK, in: 0 },
  ];
  for (const name of ['Slow', 'slow', 'Fast']) {
    withScope('test', name, () => {
      profile(name);
      assert.equal(currentSettings().waitTime, 50, name);
    });
    assert.deepEqual(there(using(name)), undefined, name);
  }
});

/** A project whose profile Slow sets `waitTime`, and others by their settings, gone into. */
function slowProfile(t: { after(fn: () => unknown): void }, more: Record<string, string> = {}): void {
  const dir = tempDir(t, 'pb-places-');
  for (const [name, settings] of Object.entries({ Slow: '{ waitTime: 1900 }', ...more })) {
    mkdirSync(join(dir, 'profiles', name), { recursive: true });
    writeFileSync(
      join(dir, 'profiles', name, 'profile.ts'),
      `import { profile } from 'playblocks';\nexport default profile(${settings});\n`,
    );
  }
  const home = process.cwd();
  process.chdir(dir);
  t.after(() => process.chdir(home));
}

/** Numbers that are the same in each run of this file. */
function numbers(seed: number): (below: number) => number {
  let x = seed;
  return (below) => {
    x = (x * 48_271) % 2_147_483_647;
    return x % below;
  };
}

/** A step of a program made at random, and how it runs. */
interface Made extends PlacedStep {
  run?: { set?: [key: string, value: number]; clear?: string; passes?: number; under: Made[] };
}

test('in 60 programs made at random, what is said of a step is what it runs with', (t) => {
  slowProfile(t);
  const KEYS = ['waitTime', 'stepPause'];
  let asked = 0;
  let certain = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const roll = numbers(seed * 7919);
    const steps: Made[] = [];
    const add = (s: Made): Made => {
      steps.push(s);
      return s;
    };
    const make = (into: number | undefined, depth: number, branch?: string): Made[] =>
      Array.from({ length: 1 + roll(4) }, () => {
        const at = steps.length;
        const place = { ...(into === undefined ? {} : { in: into }), ...(branch ? { branch } : {}) };
        const key = KEYS[roll(2)]!;
        const kind = roll(depth ? 8 : 4);
        if (kind < 2) {
          const value = 1 + roll(40);
          return add({
            sentence: `set the "${key}" setting to ${value}`,
            ...place,
            run: { set: [key, value], under: [] },
          });
        }
        if (kind === 2)
          return add({ sentence: `clear the "${key}" setting`, ...place, run: { clear: key, under: [] } });
        if (kind === 3) return add({ sentence: CLICK, ...place });
        const own = roll(5);
        const settings: SettingsPatch | undefined = [
          undefined,
          { [key]: 100 + roll(9000) },
          { pin: key },
          { [key]: 100 + roll(9000), pin: key },
          { profile: 'Slow' },
        ][own];
        const block = add({ sentence: '', ...place, ...(settings ? { settings } : {}) });
        const run = { under: [] as Made[] };
        block.run = run;
        if (kind === 4)
          Object.assign(
            block,
            { sometimes: true, again: true },
            { run: { passes: roll(4), under: run.under } },
          );
        if (kind === 5) block.sometimes = true;
        for (const b of kind === 5 ? ['DO', 'ELSE'] : [undefined])
          block.run.under.push(...make(at, depth - 1, b));
        return block;
      });
    const program = make(undefined, 3);
    const seen = new Map<Made, SettingsPatch[]>();
    const go = (list: Made[]): void => {
      for (const s of list) {
        const { waitTime, stepPause } = currentSettings();
        seen.set(s, [...(seen.get(s) ?? []), { waitTime, stepPause }]);
        withScope('step', 'a step', () => {
          const { settings, run } = s;
          if (typeof settings?.profile === 'string') profile(settings.profile);
          else if (settings) profile(settings);
          if (run?.set) setByLine(run.set[0], { given: run.set[1], written: String(run.set[1]), from: 'x' });
          if (run?.clear) clearByLine(run.clear);
          const taken = roll(2) ? 'DO' : 'ELSE';
          for (let k = 0; k < (run?.passes ?? 1); k++)
            withScope('step', 'a pass', () =>
              go(run?.under.filter((u) => !u.branch || u.branch === taken) ?? []),
            );
        });
      }
    };
    withScope('test', `t${seed}`, () => go(program));
    const blocksAlone = steps.map((s) => ({
      ...s,
      sentence: s.run?.set || s.run?.clear ? CLICK : s.sentence,
    }));
    for (const [s, came] of seen) {
      const at = steps.indexOf(s);
      const says = settingsAt(steps, at);
      for (const key of KEYS) {
        const usual = { waitTime: undefined, stepPause: 0 }[key];
        const by = (all: PlacedStep[]) => settingsAt(all, at)[key]?.is ?? usual;
        const may = says[key]?.may ?? [];
        const could = [
          says[key]?.is ?? usual,
          ...may.map((l) => (l.value === undefined ? by(blocksAlone) : l.is)),
        ];
        if (!may.length) certain++;
        for (const now of came) {
          asked++;
          assert.ok(
            could.includes((now as Record<string, unknown>)[key]),
            `seed ${seed}, step ${at}, ${key}: ${JSON.stringify(now)} is none of ${JSON.stringify(could)} in\n${JSON.stringify(steps.map(({ run: _r, ...x }) => x))}`,
          );
        }
      }
    }
  }
  assert.ok(asked > 600 && certain > asked / 4, `${asked} asked, ${certain} certain`);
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
