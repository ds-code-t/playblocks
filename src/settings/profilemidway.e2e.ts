// A profile switched on on the way, in a test, by a block's own options or in another profile's body, has its
// guards from there on as one the launch switches on has: each kind of whenever line is heard, by whatever runs
// inside, and none of it outlives its block or the profile that takes its place.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

/** A profile whose body is these lines of code. */
const body = (code: string, header = '{}') => `import { appendFileSync } from 'node:fs';
import { pb, profile } from 'playblocks';

export default profile(${header}, async () => {
${code}
});
`;
const guard = (name: string, line: string, header?: string) => ({
  [`profiles/${name}/profile.ts`]: body(`  await pb(${JSON.stringify(line)});`, header),
});

const PROJECT = {
  'package.json': '{ "type": "module" }\n',
  'playwright.config.ts':
    "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
  ...guard('Asks', 'whenever the page is blocked, accept the Dialog'),
  ...guard('Quick', 'whenever the test takes over 1 second, fail the test with "too slow for Quick"'),
  ...guard('Short', 'whenever a loop runs over 3 passes, save "yes" to the test as "cut"'),
  ...guard(
    'Guard',
    'whenever the "something-went-wrong" signal shows, fail the test with "the guard of Guard"',
    '{ phrasePause: 41 }',
  ),
  ...guard('Marks', 'whenever a step starts, save "yes" to the test as "marked"', '{ phrasePause: 21 }'),
};

const HEAD = `import { appendFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { data, flow, inBackground, log, pb, profile, repeat, resolve, settingsWithSources, test, waitFor } from 'playblocks';

const inForce = () => settingsWithSources().settings;
const at = (html) => 'data:text/html,' + encodeURIComponent(html);
const ASK = at('<p id="n">?</p><button onclick="n.textContent = confirm(\\'Sure?\\') ? \\'Yes\\' : \\'No\\'">Ask</button>');
const PAY = at('<button onclick="this.after(\\'Something went wrong\\')">Pay</button>');
/** How each test ended, told as its own clean-up has it. */
test.afterEach(async ({}, info) => {
  await pb('log "cleaned up"');
  const [first] = info.errors;
  appendFileSync('ended.jsonl', JSON.stringify([info.title, first ? /too slow for Quick|the guard of Guard|took too long|BAD/.exec(first.message)?.[0] ?? first.message.replace(/\\x1b\\[\\d+m/g, '').slice(0, 300) : 'passed', info.errors.length]) + '\\n');
});
`;

/** Run a spec, and tell how each of its tests ended, with how many failures it had. */
async function ends(
  t: Parameters<typeof freshProject>[0],
  spec: string,
  { env = {}, files = {} }: { env?: Record<string, string>; files?: Record<string, string> } = {},
): Promise<Record<string, string>> {
  const dir = freshProject(t, { ...PROJECT, ...files, 'tests/a.spec.ts': HEAD + spec });
  let why = '';
  await runTests(dir, {}, { ...process.env, ...env }).catch((e) => {
    why = (e as Error).message;
  });
  const told = join(dir, 'ended.jsonl');
  assert.ok(existsSync(told), why);
  const lines = readFileSync(told, 'utf8').trim().split('\n');
  return Object.fromEntries(
    lines.map((l) => {
      const [title, how, many] = JSON.parse(l) as [string, string, number];
      return [title, many > 1 ? `${how} (${many})` : how];
    }),
  );
}
const all = (titles: string[], how: string) => Object.fromEntries(titles.map((x) => [x, how]));

test('a dialog of the page is answered by the rows in force where the steps are, as it opens', async (t) => {
  const spec = `
const ask = () => pb('click the "Ask" Button');
const said = async (page) => (await page.locator('#n').textContent());
flow('Ask', async () => { await ask(); });
const Own = flow('Own', async () => { await ask(); }, { profile: 'Asks' });
for (const [title, go] of [
  ['the test', async () => { profile('Asks'); await ask(); }],
  ['a line', () => pb('click the "Ask" Button', { profile: 'Asks' })],
  ['a line, for its flow', () => pb('run "Ask"', { profile: 'Asks' })],
  ['a flow', () => Own()],
  ['a group', () => log('in', ask, { type: 'container', profile: 'Asks' })],
  ['a group, for code', (page) => log('in', () => page.getByRole('button').click(), { type: 'container', profile: 'Asks' })],
  ['repeat', () => repeat({ times: 1, profile: 'Asks' }, ask)],
  ['a whenever block', () => pb('whenever the page is blocked, accept the Dialog', ask)],
  ['a whenever line of the test', async () => { await pb('whenever the page is blocked, accept the Dialog'); await ask(); }],
])
  test(title, async ({ page }) => {
    await page.goto(ASK);
    await ask();
    expect(await said(page)).toBe('No');
    await go(page);
    expect(await said(page)).toBe('Yes');
    // Past its block it is dismissed again.
    if (title.includes('test')) return;
    await page.getByRole('button').click();
    expect(await said(page)).toBe('No');
  });
test('two lines at once, each on its page', async ({ page, context }) => {
  const other = await context.newPage();
  await page.goto(ASK);
  await other.goto(ASK);
  const line = 'wait for "0.3 seconds", then click the "Ask" Button, then wait for "0.3 seconds"';
  await Promise.all([pb(line, { page, profile: 'Asks' }), pb(line, { page: other })]);
  expect([await said(page), await said(other)]).toEqual(['Yes', 'No']);
});
`;
  const titles = [
    'the test',
    'a line',
    'a line, for its flow',
    'a flow',
    'a group',
    'a group, for code',
    'repeat',
    'a whenever block',
    'a whenever line of the test',
    'two lines at once, each on its page',
  ];
  assert.deepEqual(await ends(t, spec), all(titles, 'passed'));
});

test("a limit on the test's time stops the test wherever it came in force, once, and its clean-up runs", async (t) => {
  const spec = `
const slow = async () => { for (let i = 0; i < 8; i++) await pb('wait for "0.3 seconds"'); appendFileSync('late.txt', 'x'); };
flow('Slow', slow);
const Own = flow('Own', slow, { profile: 'Quick' });
for (const [title, go] of [
  ['the test', async () => { profile('Quick'); await slow(); }],
  ['a line', () => pb('run "Slow"', { profile: 'Quick' })],
  ['a flow', () => Own()],
  ['a group', () => log('in', slow, { type: 'container', profile: 'Quick' })],
  ['repeat', () => repeat({ times: 9, profile: 'Quick' }, () => new Promise((ok) => setTimeout(ok, 300)))],
  ['a line that is tried', async () => { profile('Quick'); await pb('wait for "1.2 seconds"'); await pb('try click the "None" Button', { timeout: 100 }); await slow(); }],
  ['a whenever line of the test', async () => { await pb('whenever the test takes over 1 second, fail the test with "too slow for Quick"'); await slow(); }],
])
  test(title, async () => { await go(); });
test('its step runs, then the test has failed', async () => {
  await pb('whenever the test takes over 1 second, save "yes" to the test as "told"');
  await slow();
});
test.afterEach(() => { if (data.test.has('told')) appendFileSync('told.txt', data.test.get('told')); });
test('a whenever block, after which the test goes on', async () => {
  await pb('whenever the test takes over 1 second, save "yes" to the test as "cut"', slow);
  expect(data.test.get('cut')).toBe('yes');
  await pb('wait for "0.1 seconds"');
});
`;
  const dir = freshProject(t, { ...PROJECT, 'tests/a.spec.ts': HEAD + spec });
  await runTests(dir, {}).catch(() => undefined);
  const lines = readFileSync(join(dir, 'ended.jsonl'), 'utf8').trim().split('\n');
  assert.deepEqual(
    Object.fromEntries(
      lines.map((l) => (JSON.parse(l) as string[]).slice(0, 3)).map(([a, ...b]) => [a, b.join(' ')]),
    ),
    {
      ...all(
        [
          'the test',
          'a line',
          'a flow',
          'a group',
          'repeat',
          'a line that is tried',
          'a whenever line of the test',
        ],
        'too slow for Quick 1',
      ),
      'its step runs, then the test has failed': 'took too long 1',
      'a whenever block, after which the test goes on': 'passed 0',
    },
  );
  assert.equal(readFileSync(join(dir, 'told.txt'), 'utf8'), 'yes');
  assert.ok(!existsSync(join(dir, 'late.txt')));
});

test('a loop hears the limit of a profile of its own, and of one switched on in front of it', async (t) => {
  const spec = `
const cut = () => [data.test.get('cut')];
test('its own', async () => {
  expect(await repeat({ times: 6, profile: 'Short' }, async () => {})).toBe(3);
  expect(cut()).toEqual(['yes']);
});
test('in front of it', async () => {
  profile('Short');
  expect(await repeat(6, async () => {})).toBe(3);
});
test('switched on in it', async () => {
  expect(await repeat(6, async ({ pass }) => { if (pass === 1) await pb('log "x"'); })).toBe(6);
  await log('in', async () => {
    profile('Short');
    expect(await repeat({ times: 6, until: undefined }, async () => {})).toBe(3);
  }, { type: 'container' });
  expect(await repeat(5, async () => {})).toBe(5);
});
`;
  assert.deepEqual(await ends(t, spec), all(['its own', 'in front of it', 'switched on in it'], 'passed'));
});

test('a body that switches another profile on has the guards of both for the very next line', async (t) => {
  const files = {
    'profiles/Case/profile.ts': body(
      "  if (process.platform) profile('Guard');",
      '{ phrasePause: 11, stepPause: 3 }',
    ),
    'profiles/Twice/profile.ts': body(
      '  profile(\'Case\');\n  await pb(\'save "in" to the test as "twice"\');',
    ),
    'profiles/Round/profile.ts': body(
      '  profile(\'About\');\n  await pb(\'whenever a step starts, save "yes" to the test as "round"\');',
    ),
    'profiles/About/profile.ts': body(
      '  profile(\'Round\');\n  await pb(\'whenever a step starts, save "yes" to the test as "about"\');',
    ),
  };
  const spec = `
test('a line', async ({ page }) => {
  await page.goto(PAY);
  await pb('click the "Pay" Button, then wait for "0.2 seconds"', { profile: 'Case' });
});
test('the first line after it', async ({ page }) => {
  await page.goto(PAY);
  profile('Case');
  await pb('click the "Pay" Button');
});
test('many at once', async ({ page }) => {
  await page.goto(PAY);
  await page.getByRole('button').click();
  profile('Twice');
  const all = await Promise.allSettled([1, 2, 3, 4].map((n) => pb('click the "Pay" Button')));
  expect(all.map((x) => x.status)).toEqual(['rejected', 'rejected', 'rejected', 'rejected']);
});
test('both hold, the one in the body over the header', async () => {
  profile('Case');
  await pb('ensure 1 is 1');
  expect([inForce().phrasePause, inForce().stepPause]).toEqual([41, 3]);
});
test('two that switch each other on', async () => {
  profile('Round');
  await pb('ensure 1 is 1');
  expect([data.test.get('round'), data.test.get('about')]).toEqual(['yes', 'yes']);
});
`;
  assert.deepEqual(await ends(t, spec, { files }), {
    'a line': 'the guard of Guard',
    'the first line after it': 'the guard of Guard',
    'many at once': 'passed',
    'both hold, the one in the body over the header': 'passed',
    'two that switch each other on': 'passed',
  });
});

test('a line kept for the run, and code run in the background, have the profile whole', async (t) => {
  const files = {
    'profiles/Body/profile.ts': body('  profile({ stepPause: 2 });', '{ phrasePause: 31 }'),
  };
  const spec = `
flow('Read', async () => ({ pause: inForce().phrasePause, step: inForce().stepPause }));
test('a guard of a kept line', async ({ page }) => {
  await page.goto(PAY);
  await expect(pb('click the "Pay" Button', { name: 'paid', profile: 'Guard', reuse: 'run' })).rejects.toThrow('the guard of Guard');
  // What failed is not kept: it is done again.
  await page.goto(PAY);
  await pb('click the "Pay" Button', { name: 'paid', reuse: 'run' });
  expect(await page.textContent('body')).toContain('went wrong');
  await page.goto(PAY);
  await pb('click the "Pay" Button', { name: 'paid', reuse: 'run' });
  expect(await page.textContent('body')).not.toContain('went wrong');
});
test('what a kept line is given', async () => {
  expect(await pb('run "Read" as "r"', { profile: 'Body', reuse: 'run' })).toEqual({ pause: 31, step: 2 });
  expect(await pb('run "Read" as "s"', { profile: { phrasePause: 3 }, reuse: 'run' })).toEqual({ pause: 3, step: 0 });
  await pb('given "z" is 7');
  await pb('ensure {{x}} is 5, then ensure {{a}} is "b", then ensure {{z}} is 7', { with: { x: 5 }, table: [{ a: 'b' }], name: 'n', reuse: 'run' });
});
test('a guard of a background run', async ({ page }) => {
  await page.goto(PAY);
  profile('Guard');
  inBackground('pay', async () => { await pb('click the "Pay" Button'); });
  await expect(waitFor('pay')).rejects.toThrow('the guard of Guard');
  await page.goto('about:blank');
});
test('a background run holds what stood as it began, with the body', async () => {
  profile('Body');
  inBackground('look', async () => [inForce().phrasePause, inForce().stepPause]);
  profile({ phrasePause: 5 });
  expect(await waitFor('look')).toEqual([31, 2]);
  expect([inForce().phrasePause, inForce().stepPause]).toEqual([5, 2]);
});
`;
  assert.deepEqual(
    await ends(t, spec, { files }),
    all(
      [
        'a guard of a kept line',
        'what a kept line is given',
        'a guard of a background run',
        'a background run holds what stood as it began, with the body',
      ],
      'passed',
    ),
  );
});

test('the lines of beforeAll have the bodies every test has, and each test begins with its own', async (t) => {
  const files = {
    'profiles/default/profile.ts': body(
      `  (globalThis.ran ??= []).push('root');
  await pb('save "' + globalThis.ran.length + '" as "nth"');
  await pb('whenever a step starts, save "yes" to the test as "root"');`,
      '{ stepPause: 1 }',
    ),
  };
  const spec = `
const seen = () => [data.test.has('root'), data.test.has('marked'), inForce().phrasePause, inForce().stepPause];
let before;
test.beforeAll(async () => {
  await pb('ensure {{nth}} is 1');
  before = [seen(), globalThis.ran.length];
  const why = (fn) => Promise.resolve().then(fn).then(() => 'taken', (e) => e.message);
  before.push(await why(() => profile('Guard')), await why(() => profile({ stepPause: 9 })));
  before.push((await why(() => pb('whenever a step starts, log "x"'))).endsWith(' in beforeAll has no test to hold for'));
  await log('in', async () => { profile({ stepPause: 9 }); before.push(inForce().stepPause); }, { type: 'container' });
});
test('one', async () => {
  expect(before).toEqual([
    [true, true, 21, 1], 1, 'profile(\\'Guard\\') in beforeAll has no test to hold for',
    'profile({ … }) in beforeAll has no test to hold for', true, 9,
  ]);
  await pb('ensure {{nth}} is 2');
  expect(globalThis.ran.length).toBe(2);
});
test('two', async () => {
  await pb('ensure {{nth}} is 3');
  expect(seen()).toEqual([true, true, 21, 1]);
});
test('a guard there', async () => {});
`;
  assert.deepEqual(await ends(t, spec, { files, env: { PLAYBLOCKS_PROFILE: 'Marks' } }), {
    one: 'passed',
    two: 'passed',
    'a guard there': 'passed',
  });
  // At a file's top, and right in a describe, it would hold for whatever the worker runs from then on.
  for (const at of [
    "profile('Guard');",
    "test.describe('x', () => { profile('Guard'); test('y', async () => {}); });",
  ])
    await assert.rejects(
      runTests(
        freshProject(t, { ...PROJECT, 'tests/a.spec.ts': `${HEAD}${at}\ntest('z', async () => {});` }),
        {},
      ),
      /profile\('Guard'\) outside a test has no test to hold for/,
    );
});

test('a guard of the launch stops a beforeAll', async (t) => {
  const spec = `${HEAD}
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto(PAY);
  await pb('click the "Pay" Button', { page });
});
test('x', async () => {});
`;
  await assert.rejects(
    runTests(
      freshProject(t, { ...PROJECT, 'tests/a.spec.ts': spec }),
      {},
      { ...process.env, PLAYBLOCKS_PROFILE: 'Guard' },
    ),
    /the guard of Guard/,
  );
});

test('a profile takes the place of the one before it with all that its body set, and one body waits for another', async (t) => {
  const slow = (name: string) =>
    body(
      `  (globalThis.ran ??= []).push('${name} begins');
  await new Promise((ok) => setTimeout(ok, 400));
  await pb('whenever a step starts, save "yes" to the test as "${name}"');
  globalThis.ran.push('${name} ends');`,
    );
  const files = {
    'profiles/Till/profile.ts': body(
      `  (globalThis.ran ??= []).push('Till');
  profile({ stepPause: 4 });
  await pb('whenever a step starts, save "yes" to the test as "till"');`,
      '{ phrasePause: 22, chainedPause: 6 }',
    ),
    'profiles/Slow/profile.ts': slow('Slow'),
    'profiles/Later/profile.ts': slow('Later'),
    'profiles/Bad/profile.ts': body(
      "  await pb('whenever a step starts, log \"x\"');\n  throw new Error('BAD');",
    ),
  };
  const spec = `
const now = () => { const s = inForce(); return [s.phrasePause, s.stepPause, s.chainedPause, Object.keys(s.hooks.beforeStep ?? {}).length]; };
const ran = () => (globalThis.ran ?? []).splice(0);
test('there and back', async () => {
  profile('Till');
  await pb('ensure 1 is 1');
  expect(now()).toEqual([22, 4, 6, 1]);
  profile('Marks');
  expect(now()).toEqual([21, 0, 0, 0]);
  await pb('ensure 1 is 1');
  expect(now()).toEqual([21, 0, 0, 1]);
  profile('TILL');
  await pb('ensure 1 is 1');
  expect(now()).toEqual([22, 4, 6, 1]);
  profile('Till');
  await pb('ensure 1 is 1');
  expect(ran()).toEqual(['Till', 'Till']);
  // What the block itself says stands over all of it, before and after.
  profile({ stepPause: 9 });
  expect(now()).toEqual([22, 9, 6, 1]);
});
test('one switched on while the body of another runs', async () => {
  profile('Slow');
  const first = pb('ensure 1 is 1');
  await new Promise((ok) => setTimeout(ok, 100));
  profile('Later');
  const second = pb('ensure 1 is 1');
  await first;
  await pb('ensure 1 is 1');
  await second;
  expect(ran()).toEqual(['Slow begins', 'Slow ends', 'Later begins', 'Later ends']);
  expect(data.test.has('Later')).toBe(true);
  expect(Object.keys(inForce().hooks.beforeStep ?? {}).length).toBe(1);
});
test('a body that failed', async () => {
  profile('Bad');
  const works = await pb('ensure 1 is 1').then(() => true, () => false);
  expect(works).toBe(false);
  await pb('ensure 1 is 1');
});
test('the bodies of blocks inside each other, the outer one first', async () => {
  profile('Till');
  await log('in', async () => {}, { type: 'container', profile: 'Later' });
  expect(ran()).toEqual(['Till', 'Later begins', 'Later ends']);
});
test('a group given a profile there is none of', async () => {
  await expect(log('in', async () => {}, { type: 'container', profile: 'Tyll' })).rejects.toThrow('no profile "Tyll"');
});
`;
  assert.deepEqual(await ends(t, spec, { files }), {
    'there and back': 'passed',
    'one switched on while the body of another runs': 'passed',
    'a body that failed': 'BAD',
    'the bodies of blocks inside each other, the outer one first': 'passed',
    'a group given a profile there is none of': 'passed',
  });
});

test('a trigger tells nothing of what happened where its profile was not in force', async (t) => {
  const files = {
    ...guard('Loads', 'whenever the page loads, track "x" under "loads"'),
    ...guard('Moves', 'whenever the address changes, track "x" under "moves"'),
    ...guard('Changes', 'whenever the page changes, track "x" under "changes"'),
  };
  const spec = `
import { trackedValues } from 'playblocks';
const go = (n) => pb('navigate to "' + at('<p>' + n + '</p>') + '"');
const still = () => pb('ensure 1 is 1');
for (const [name, key] of [['Loads', 'loads'], ['Moves', 'moves'], ['Changes', 'changes']])
  test(name, async ({ page }) => {
    const told = () => trackedValues(key).length;
    await page.goto(at('<p>0</p>'));
    const block = (fn) => log('in', fn, { type: 'container', profile: name });
    await block(async () => { await still(); await go(1); });
    expect(told()).toBe(1);
    await go(2);
    await block(still);
    expect(told()).toBe(1);
    await block(async () => { await still(); await go(3); });
    expect(told()).toBe(2);
    // In one block, switched away from and back.
    profile(name);
    await still();
    profile('Marks');
    await go(4);
    profile(name);
    await still();
    expect(told()).toBe(2);
  });
`;
  assert.deepEqual(await ends(t, spec, { files }), all(['Loads', 'Moves', 'Changes'], 'passed'));
});

test("the launch block's profile: a line of its body holds for the test, its saves stay there, its answer reads the test", async (t) => {
  const files = {
    'profiles/default/profile.ts': body('  await pb(\'save "a" as "mine"\');'),
    'profiles/Launch/profile.ts': body(
      `  await pb('set the "stepPause" setting to 4');
  await pb('save "b" as "mine"');
  await pb('whenever the page is blocked, answer "{{code}}" to the Dialog');`,
    ),
  };
  const spec = `
test('held', async ({ page }) => {
  await page.goto(at('<button onclick="this.textContent = prompt(\\'Code?\\')">Ask</button>'));
  expect(inForce().stepPause).toBe(4);
  await pb('save "K-7" as "code"');
  await pb('ensure {{mine}} is "b"');
  // Beside what the root profile's body saved under that name, not on top of it.
  expect(resolve('{{$all(mine)}}')).toEqual(['b']);
  await pb('click the Button');
  expect(await page.textContent('button')).toBe('K-7');
});
`;
  assert.deepEqual(await ends(t, spec, { files, env: { PLAYBLOCKS_PROFILE: 'Launch' } }), { held: 'passed' });
});
