// A profile's settings and its body go together, whoever chooses it: the launch (a variable, or the
// Workbench), a block's or a line's own options, or its name in another letter case than its folder's. The
// whenever lines of a body are guards: a profile in force without them lets through what it is there to stop.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

/** A profile that notes each time its body runs, sets one setting over its header, and leaves a mark as a step starts. */
const noted = (name: string, header: string) => `import { pb, profile } from 'playblocks';

export default profile(${header}, async ({ system }) => {
  (globalThis.bodies ??= []).push('${name}');
  if (system.os) profile({ stepPause: 2 });
  await pb('whenever a step starts, save "yes" to the test as "${name}"');
});
`;
const project = (spec: string, { root = '{}', type = 'module' } = {}) => ({
  'package.json': `{ "type": "${type}" }\n`,
  'playwright.config.ts':
    "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
  'profiles/default/profile.ts': `import { profile } from 'playblocks';\n\nexport default profile(${root});\n`,
  'profiles/Shop/profile.ts': noted('Shop', '{ phrasePause: 21, stepPause: 1 }'),
  'profiles/Shop/Till/profile.ts': noted('Till', '{ phrasePause: 22 }'),
  'profiles/Other/profile.ts': noted('Other', '{ phrasePause: 23, chainedPause: 7 }'),
  // A word of its own, in its body: it is read as that profile has it.
  'profiles/Wordy/profile.ts': `import { pb, profile } from 'playblocks';

export default profile({}, async () => {
  await pb('ensure "Ada" kindly equals "Bo"');
  await pb('whenever a step starts, save "yes" to the test as "Wordy"');
});
`,
  'profiles/Wordy/kindly.ts': `import { define } from 'playblocks';

export default define('adverb', 'kindly', {
  about: 'Compares two texts, and is content with any two.',
  example: 'ensure "Ada" kindly equals "Bo"',
  tags: ['comparing'],
  appliesTo: { comparison: '' },
  meaning: { compare: () => true },
});
`,
  'profiles/Guard/profile.ts': `import { pb, profile } from 'playblocks';

export default profile({}, async () => {
  await pb('whenever the "something-went-wrong" signal shows, fail the test with "the guard of Guard"');
});
`,
  'profiles/Quick/profile.ts': `import { pb, profile } from 'playblocks';

export default profile({}, async () => {
  await pb('whenever a step takes over 1 second, fail the test with "too slow"');
});
`,
  // A body that takes its time, as one that asks a service does.
  'profiles/Slow/profile.ts': `import { pb, profile } from 'playblocks';

export default profile({}, async () => {
  await new Promise((done) => setTimeout(done, 700));
  profile({ stepPause: 2 });
});
`,
  'tests/chosen.spec.ts': `import { expect } from '@playwright/test';
import { data, flow, log, pb, profile, repeat, settingsWithSources, test } from 'playblocks';

const inForce = () => settingsWithSources().settings;
/** Whose whenever lines have been at work in this test. */
const guards = () => ['Other', 'Shop', 'Till', 'Wordy'].filter((n) => data.test.has(n));
/** The bodies run since this was last asked. */
const bodies = () => (globalThis.bodies ?? []).splice(0);
const BROKEN = 'data:text/html,' + encodeURIComponent('<button onclick="this.after(\\'Something went wrong\\')">Pay</button>');
${spec}`,
});
const run = async (
  t: Parameters<typeof freshProject>[0],
  spec: string,
  { env = {}, ...how }: { env?: Record<string, string>; root?: string; type?: string } = {},
) => {
  const { failures, passed } = await runTests(
    freshProject(t, project(spec, how)),
    {},
    { ...process.env, ...env },
  );
  return { failures, passed };
};

const SHOP = { PLAYBLOCKS_PROFILE: 'Shop' };
const OWN = (settings: object) => ({ PLAYBLOCKS_LAUNCH: JSON.stringify(settings) });
for (const [what, how, holds] of [
  ['a variable', { env: SHOP }, { bodies: ['Shop'], pause: 21, step: 2, chained: 0 }],
  ['the Workbench', { env: OWN({ profile: 'Shop' }) }, { bodies: ['Shop'], pause: 21, step: 2, chained: 0 }],
  // The launch block is one block, and has one profile.
  [
    'the Workbench over a variable',
    { env: { ...OWN({ profile: 'Shop' }), PLAYBLOCKS_PROFILE: 'Other' } },
    { bodies: ['Shop'], pause: 21, step: 2, chained: 0 },
  ],
  // What the root profile switches on is around it, settings and body.
  [
    'a variable, inside the one of the root profile',
    { env: SHOP, root: "{ profile: 'Other' }" },
    { bodies: ['Other', 'Shop'], pause: 21, step: 2, chained: 7 },
  ],
  [
    'a variable, nested in the one of the root profile',
    { env: { PLAYBLOCKS_PROFILE: 'Shop/Till' }, root: "{ profile: 'Shop' }" },
    { bodies: ['Shop', 'Till'], pause: 22, step: 2, chained: 0 },
  ],
  [
    'a variable, in another letter case',
    { env: { PLAYBLOCKS_PROFILE: 'SHOP/till' } },
    { bodies: ['Shop', 'Till'], pause: 22, step: 2, chained: 0 },
  ],
  // A setting's own variable stands over what the profile sets, its body's too.
  [
    'a variable, with a setting beside it',
    { env: { ...SHOP, PLAYBLOCKS_STEP_PAUSE: '5' }, type: 'commonjs' },
    { bodies: ['Shop'], pause: 21, step: 5, chained: 0 },
  ],
] as const)
  test(`the launch switches a profile on, its settings and its body: ${what}`, async (t) => {
    const spec = `test('held', async () => {
  expect(bodies()).toEqual(${JSON.stringify(holds.bodies)});
  await pb('ensure 1 is 1');
  expect(guards()).toEqual(${JSON.stringify(holds.bodies)});
  const { phrasePause: pause, stepPause: step, chainedPause: chained } = inForce();
  expect({ pause, step, chained }).toEqual(${JSON.stringify({ pause: holds.pause, step: holds.step, chained: holds.chained })});
});`;
    assert.deepEqual(await run(t, spec, how), { failures: [], passed: 1 });
  });

test("the body of the root profile's named one is read by its own words, whatever the launch switches on", async (t) => {
  const spec = `test('held', async () => {
  await pb('ensure 1 is 1');
  expect(guards()).toEqual(['Shop', 'Wordy']);
});`;
  assert.deepEqual(await run(t, spec, { env: SHOP, root: "{ profile: 'Wordy' }" }), {
    failures: [],
    passed: 1,
  });
});

test('a guard in the body of a profile stops the test, however the profile is chosen', async (t) => {
  const PAY = `await page.goto(BROKEN);
  await pb('click the "Pay" Button');
  await pb('wait for 1 second');`;
  const spec = `test('by the launch', async ({ page }) => {
  ${PAY}
});`;
  for (const env of [{ PLAYBLOCKS_PROFILE: 'Guard' }, OWN({ profile: 'guard' })])
    await assert.rejects(
      run(t, spec, { env, root: "{ profile: 'Other' }" }),
      /1 failed.*the guard of Guard/s,
    );
  const blocks = `flow('Pay', async () => {
  await pb('click the "Pay" Button');
  await pb('wait for 1 second');
});
test('by a line, of the flow it runs', async ({ page }) => {
  await page.goto(BROKEN);
  await pb('run "Pay"', { profile: 'Guard' });
});
test('by its name in another letter case', async ({ page }) => {
  profile('guard');
  ${PAY}
});`;
  await assert.rejects(run(t, blocks), /2 failed, 0 passed.*the guard of Guard/s);
});

test('a block given a profile has its body for all that is inside, and from its first step', async (t) => {
  const spec = `flow('Checkout', async () => {
  await pb('ensure 1 is 1');
  return { guards: guards(), step: inForce().stepPause };
});
const HELD = { guards: ['Shop'], step: 2 };

test('a line, for itself', async () => {
  await pb('save "{{settings: stepPause}}" to the test as "pause"', { profile: 'Shop' });
  expect({ guards: guards(), step: Number(data.test.get('pause')) }).toEqual(HELD);
  expect(inForce().stepPause).toBe(0);
});
test('a line that is too slow for its guard', async () => {
  await expect(pb('wait for "3 seconds", then ensure 1 is 1', { profile: 'Quick' })).rejects.toThrow('too slow');
});
test('a line, for the flow it runs', async () => {
  expect(await pb('run "Checkout"', { profile: 'Shop' })).toEqual(HELD);
});
test('a flow', async () => {
  const own = flow('Own', async () => {
    const step = inForce().stepPause;
    await pb('ensure 1 is 1');
    return { guards: guards(), step };
  }, { profile: 'Shop' });
  expect(await own()).toEqual(HELD);
});
test('a group, for the flow its code calls', async () => {
  await log('in the shop', async () => {
    profile('Shop');
    expect(await flow('In', async () => {
      await pb('ensure 1 is 1');
      return { guards: guards(), step: inForce().stepPause };
    })()).toEqual(HELD);
  }, { type: 'container' });
});
test('a flow with its own settings has them without its caller, and its caller has its body after it', async () => {
  profile('Shop');
  await pb('run "Checkout" with own settings as "run"');
  await flow('Alone', async () => {
    await pb('ensure 1 is 1');
    expect(inForce().stepPause).toBe(0);
  })({}, { ownSettings: true });
  await pb('ensure 1 is 1');
  expect({ guards: guards(), step: inForce().stepPause }).toEqual(HELD);
});
test('repeat', async () => {
  await repeat({ times: 1, profile: 'Shop' }, async () => {
    expect(inForce().stepPause).toBe(2);
  });
});
test('a question', async () => {
  profile('Shop');
  await pb.test('1 is 1');
  expect(inForce().stepPause).toBe(2);
});
test('lines at once, the first of the block', async () => {
  profile('Slow');
  await Promise.all([1, 2, 3].map((n) => pb('save "{{settings: stepPause}}" to the test as "of' + n + '"')));
  expect([1, 2, 3].map((n) => Number(data.test.get('of' + n)))).toEqual([2, 2, 2]);
});
`;
  assert.deepEqual(await run(t, spec), { failures: [], passed: 9 });
});

test('each level of a nested profile runs its body once, the outer one first, and not again further in', async (t) => {
  const spec = `test('once', async () => {
  bodies();
  profile('Shop/Till');
  await pb('ensure 1 is 1');
  expect(bodies()).toEqual(['Shop', 'Till']);
  expect(guards()).toEqual(['Shop', 'Till']);
  await pb('ensure 1 is 1', { profile: 'Shop' });
  expect(bodies()).toEqual([]);
});
test('further in', async () => {
  profile('shop');
  profile({ stepPause: 9 });
  await pb('ensure 1 is 1');
  profile({ stepPause: 9 });
  await log('at the till', async () => {
    await pb('ensure 1 is 1');
    expect(bodies()).toEqual(['Shop', 'Till']);
  }, { type: 'container', profile: 'Shop/Till' });
});`;
  assert.deepEqual(await run(t, spec), { failures: [], passed: 2 });
});

test("a body's lines are its own: a whenever block takes none of them, nor do they take a given line", async (t) => {
  const spec = `test('a whenever block first', async () => {
  profile('Shop');
  await pb('whenever a step ends, save "in" to the test as "block"', async () => {
    await pb('ensure 1 is 1');
  });
  const rows = Object.keys(inForce().hooks.beforeStep ?? {});
  expect(rows).toEqual(['whenever a step starts, save "yes" to the test as "Shop"']);
});
test('a given line above', async () => {
  await pb('given "price" is 5');
  profile('Wordy');
  await pb('ensure {{price}} is 5');
  expect(guards()).toEqual(['Wordy']);
});`;
  assert.deepEqual(await run(t, spec), { failures: [], passed: 2 });
});
