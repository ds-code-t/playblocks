// Who acts, and by which profile a line is read, is the line's own to its end: beside another line, in a flow
// it leaves running, after a flow of another profile, and in code between lines. A line that is asked leaves
// nobody acting, and a step kept for the run says who acts whoever did before it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { listRecords, readLog, resultsDir } from '../records/index.ts';
import { codeText } from '../registry/index.ts';

const SPEC = `import { appendFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { data, flow, inBackground, log, pb, profile, resolve, test, waitFor } from 'playblocks';

const html = \`<title>Main</title><label>Name <input></label><button>Save</button>
  <button onclick="document.title += 'm'">mine</button><button onclick="document.title += 'y'">yours</button>
  <ul><li class="ours">Ours</li><li class="theirs">Theirs</li></ul>\`;
const open = (page: Page) => page.goto('data:text/html,' + encodeURIComponent(html));
const role = () => resolve('{{$USER.role}}');
const as = (user: string, fn: () => Promise<unknown>) =>
  log('as ' + user, async () => void (await fn()), { type: 'container', profile: { user } });

const LATER = 'then wait for 200 milliseconds, then save "{{$USER.role}}" as';
flow('One line', async () => pb(\`wait for 1 millisecond, \${LATER} "one"\`));
const someLines = flow('Some lines', async () => {
  await pb('wait for 150 milliseconds');
  await pb('save "{{$USER.role}}" as "some"');
});
flow('Clean', async () => appendFileSync('cleaned', String(role())));

test('a line acts as its user to its end, whoever a line beside it names', async () => {
  await Promise.all([
    pb(\`User "Alice" saves "{{$USER.role}}" as "a1", \${LATER} "a2"\`),
    pb('User "Bob" saves "{{$USER.role}}" as "b1"'),
  ]);
  expect([data.get('a1'), data.get('a2'), data.get('b1')]).toEqual(['admin', 'admin', 'viewer']);
  await as('Carol', () => Promise.all([
    pb(\`wait for 1 millisecond, \${LATER} "c"\`),
    pb('User "Bob" saves "{{$USER.role}}" as "b2"'),
  ]));
  expect([data.get('c'), data.get('b2')]).toEqual(['owner', 'viewer']);
  await Promise.all([
    pb(\`User "Alice" saves "{{$USER.role}}" as "a3", \${LATER} "a4"\`),
    pb('I save "{{$USER.role}}" as "i"'),
  ]);
  expect([data.get('a4'), data.get('i')]).toEqual(['admin', null]);
});

test('what a line leaves running acts as its user', async () => {
  await pb('User "Alice" runs "One line" in the background');
  await pb('User "Alice" runs "Some lines" in the background');
  await pb('User "Alice" runs "Clean" when the test ends');
  await pb('User "Bob" saves "{{$USER.role}}" as "bob"');
  await waitFor('One line');
  await waitFor('Some lines');
  expect([data.get('one'), data.get('some'), data.get('bob')]).toEqual(['admin', 'admin', 'viewer']);
  expect(role()).toBe('viewer');
});

test('code in the background is a group of its own', async () => {
  await pb('User "Alice" saves "1" as "x"');
  const seen: unknown[] = [];
  inBackground('b', async () => {
    seen.push(role());
    await pb('User "Bob" waits for 150 milliseconds, then set the "waitTime" setting to 1234');
    seen.push(role(), resolve('{{settings: waitTime}}'));
  });
  await pb('User "Carol" saves "2" as "x"');
  await waitFor('b');
  expect(seen).toEqual(['admin', 'viewer', 1234]);
  expect([role(), resolve('{{settings: $default(waitTime, 0)}}')]).toEqual(['owner', 0]);
});

test('a flow the code of a test leaves running goes on as it began', async () => {
  await pb('User "Alice" saves "1" as "x"');
  const running = someLines();
  await pb('User "Bob" saves "1" as "x"');
  await running;
  expect([data.get('some'), role()]).toEqual(['admin', 'viewer']);
});

test('code a run in the background has reads who acted as it began', async () => {
  await pb('User "Alice" saves "1" as "x"');
  const seen: unknown[] = [];
  inBackground('b', async () => {
    seen.push(role());
    await new Promise((r) => setTimeout(r, 300));
    seen.push(role());
  });
  await pb('User "Bob" saves "1" as "x"');
  await waitFor('b');
  expect(seen).toEqual(['admin', 'admin']);
});

test('a step kept for the run goes on as it began', async () => {
  await pb('User "Alice" waits for 1 millisecond');
  await Promise.all([
    pb('wait for 300 milliseconds, then save "{{$USER.role}}" as "whoKept"', { name: 'waited', reuse: 'run' }),
    pb('User "Bob" saves "1" as "b"'),
  ]);
  expect(data.get('whoKept')).toBe('admin');
});

for (const front of ['', 'try ', 'verify '])
  test(\`a line whose app takes a while goes on as it began (\${front || 'plain'})\`, async () => {
    await pb('User "Alice" waits for 1 millisecond');
    await Promise.all([
      pb(\`\${front}save "{{Slow.mode}} {{$USER.role}}" as "mine"\`),
      pb('User "Bob" saves "1" as "b"'),
    ]);
    expect(data.get('mine')).toBe('slow admin');
  });

test('so does the reading of its words', async ({ page }) => {
  await open(page);
  await pb('User "Bob" waits for 1 millisecond');
  await Promise.all([
    pb('save "{{Slow.mode}}" as "mode", then click the "mine" Button {{$USER.num}} times'),
    pb('User "Carol" saves "1" as "c"'),
  ]);
  expect(await page.title()).toBe('Mainmm');
});

test('what stands among the words of a line is that of the user it names, stored or not', async ({ page }) => {
  await open(page);
  data.set('n', '{{$USER.num}}');
  data.set('two', '2');
  const pressed = async (line: string) => {
    await pb('User "Bob" waits for 1 millisecond');
    await page.evaluate(() => void (document.title = ''));
    await pb(line);
    return (await page.title()).length;
  };
  expect(await pressed('User "Carol" clicks the "mine" Button {{n}} times')).toBe(3);
  expect(await pressed('set the "user" setting to "Carol", then click the "mine" Button {{$USER.num}} times')).toBe(3);
  expect(await pressed('User "Carol" clicks the "mine" Button {{two}} times, then User "Bob" clicks it')).toBe(3);
  await expect(pressed('User "Carol" clicks the "mine" Button {{n}} times, then User "Bob" clicks it')).rejects.toThrow('Carol and Bob act');
  await pb('User "Bob" waits for 1 millisecond');
  await pb('User "Carol" ensures exactly {{n}} Buttons are visible');
});

test('a line that is filled before it is read is filled as the user it names acts', async () => {
  await pb('User "Alice" saves "1" as "x"');
  await pb('User "Bob" saves "{{$USER.role}}" as "d"', { dynamic: true });
  expect(data.get('d')).toBe('viewer');
});

test('a setting a line sets is its own too', async () => {
  const line = (ms: number) =>
    pb(\`set the "waitTime" setting to \${ms}, then wait for 200 milliseconds, then save "{{settings: waitTime}}" as "w\${ms}"\`);
  await Promise.all([line(1111), line(2222), pb('wait for 100 milliseconds, then save "{{settings: $default(waitTime, 0)}}" as "w"')]);
  expect([data.get('w1111'), data.get('w2222'), data.get('w')].map(String)).toEqual(['1111', '2222', '0']);
  // From here on the last one set holds, for the lines after.
  expect([1111, 2222]).toContain(Number(resolve('{{settings: waitTime}}')));
});

flow('Shop flow', { profile: 'Shop' }, async () => pb('save the Buy Mark text as "theirs"'));

test('after a flow of another profile the line goes on in its own', async ({ page }) => {
  await open(page);
  await pb('User "Alice" runs "Shop flow", then save "{{$USER.role}}" as "role", then save the Buy Mark text as "ours"');
  expect([data.get('role'), data.get('ours'), data.get('theirs')]).toEqual(['admin', 'Ours', 'Theirs']);
  for (const k of ['ours', 'theirs']) data.set(k, '');
  await pb('2 times: run "Shop flow", then save the Buy Mark text as "ours", then save "{{$fee()}}" as "fee"');
  expect([data.get('ours'), data.get('theirs'), data.get('fee')]).toEqual(['Ours', 'Theirs', 1]);
});

test('code reads by the profile of the block it stands in', async () => {
  await pb('User "Alice" saves "1" as "x"');
  await log('in Shop', async () => {
    expect(role()).toBe('shopper');
    await pb('save "{{$USER.role}}" as "x"');
    expect(resolve('{{$fee()}}')).toBe(2);
  }, { type: 'container', profile: 'Shop' });
  // Each asks for itself: nothing reads before it.
  expect(resolve('{{$fee()}}')).toBe(1);
  expect([data.get('x'), role()]).toEqual(['shopper', 'admin']);
});

test('two blocks at once, each in its own profile', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const list = document.querySelector('ul')!;
    list.replaceChildren();
    setTimeout(() => list.insertAdjacentHTML('beforeend', '<li class="theirs">Theirs</li>'), 300);
    setTimeout(() => list.insertAdjacentHTML('beforeend', '<li class="ours">Ours</li>'), 900);
  });
  const wait = (k: string, who: string) => async () => {
    await pb(\`User "\${who}" waits for the Buy Mark, then save the Buy Mark text as "\${k}"\`);
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(7);
      await pb(\`save "{{$USER.role}} {{$fee()}}" as "\${k} \${i}"\`);
      expect(role() + ' ' + resolve('{{$fee()}}')).toBe(data.get(\`\${k} \${i}\`));
      await pb(\`User "\${who}" clicks the "\${k}" Button\`);
    }
  };
  await Promise.all([
    log('ours', wait('mine', 'Alice'), { type: 'container' }),
    log('theirs', wait('yours', 'Sam'), { type: 'container', profile: 'Shop' }),
  ]);
  expect([data.get('mine'), data.get('mine 4')]).toEqual(['Ours', 'admin 1']);
  expect([data.get('yours'), data.get('yours 4')]).toEqual(['Theirs', 'clerk 2']);
  // A click has a way of its own in each: once here, twice in Shop.
  const pressed = (await page.title()).slice('Main'.length);
  expect([...pressed].sort().join('')).toBe('m'.repeat(5) + 'y'.repeat(10));
});

test('a user that is pinned stays, and the log says so', async () => {
  await log('pinned', async () => {
    await pb('User "Bob" saves "{{$USER.role}}" as "pinned"');
  }, { type: 'container', profile: { user: 'Alice', pin: ['user'] } });
  expect(data.get('pinned')).toBe('admin');
});

flow('Whose', async () => pb(\`save "{{$default($USER.role, 'nobody')}}" as "whose"\`));

test('a flow with settings of its own is run by the user its phrase names, and by nobody else', async () => {
  await pb('User "Alice" runs "Whose" with own settings');
  expect(data.get('whose')).toBe('admin');
  await pb('run "Whose" with own settings');
  expect(data.get('whose')).toBe('nobody');
});

test('a line that is asked leaves nobody acting', async () => {
  await as('Alice', async () => {
    expect(await pb.test('User "Bob" ensures "{{$USER.role}}" is "viewer"')).toBe(true);
    expect(role()).toBe('admin');
    await pb('ensure "{{$USER.role}}" is "admin"');
  });
});

for (const n of [1, 2])
  test(\`a step kept for the run says who acts, whoever did before it (\${n})\`, async ({ page }) => {
    await open(page);
    if (n === 1) await pb('User "Bob" clicks the "Save" Button');
    else await pb('User "Alice" clicks the "Save" Button');
    await pb('User "Bob" clicks the "Save" Button', { name: 'signedIn', reuse: 'run' });
    expect(role()).toBe('viewer');
    // One that names nobody changes nobody.
    await pb('User "Alice" clicks the "Save" Button');
    await pb(\`if "\${n}" is "0", User "Bob" clicks the "Save" Button\`, { name: 'nobody', reuse: 'run' });
    expect(role()).toBe('admin');
  });
`;

test('who acts and in which profile, for each line by itself', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/whoacts.spec.ts': SPEC,
    'apps/Slow/flows.ts': `import { flow } from 'playblocks';
export const values = flow('values', async () => {
  await new Promise((r) => setTimeout(r, 250));
  return { mode: 'slow' };
});
`,
  });
  for (const [name, role, num] of [
    ['Alice', 'admin', 1],
    ['Bob', 'viewer', 2],
    ['Carol', 'owner', 3],
  ] as const)
    defineIn(dir, 'user', name, { values: { role, num } });
  defineIn(dir, 'type', 'Buy Mark', { css: '.ours' });
  defineIn(dir, 'template function', 'fee', { about: 'A fee.', run: codeText('() => 1') });
  const shop = 'Shop';
  defineIn(dir, 'user', 'Alice', { values: { role: 'shopper' } }, shop);
  defineIn(dir, 'user', 'Sam', { values: { role: 'clerk' } }, shop);
  defineIn(dir, 'type', 'Buy Mark', { css: '.theirs' }, shop);
  defineIn(dir, 'template function', 'fee', { about: 'A fee.', run: codeText('() => 2') }, shop);
  defineIn(dir, 'verb way', 'click', { way: 'hover over it, then click it' });
  defineIn(dir, 'verb way', 'click', { way: 'click it, then click it' }, shop);
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 21 });
  assert.equal(readFileSync(join(dir, 'cleaned'), 'utf8'), 'admin');
  const runs = listRecords(resultsDir(dir));
  const run = (title: string) => runs.find((r) => r.test.title.includes(title))!;
  const said = (title: string, words: RegExp) =>
    readLog(join(resultsDir(dir), run(title).id)).filter((e) => words.test(JSON.stringify(e)));
  assert.equal(said('a user that is pinned', /user stays \\"Alice\\": it is pinned here/).length, 1);
  // A line's record says who acted as it began.
  const acting = run('a user that is pinned').events.filter((e) => e.type === 'plan');
  assert.deepEqual(
    acting.map((e) => e.user),
    ['Alice'],
  );
  // What each profile brings is told once in a test, however often they take turns.
  const told = said('two blocks at once', / in force: /);
  assert.equal(told.length, 2, JSON.stringify(told));
});
