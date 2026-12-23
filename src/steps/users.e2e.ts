// Users in a run: what code works out of one is worked out when a step reads it, once for as long as its
// caching says; who acts goes by the blocks, flows included; and no name of the project's is taken.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineIn, filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { codeText } from '../registry/index.ts';

const SPEC = `import { existsSync, readFileSync, rmSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { data, flow, inBackground, log, pb, profile, resolve, resolveAsync, step, test, usePage, waitFor } from 'playblocks';

const html = (name: string) => \`<title>\${name}</title><label>Name <input></label>
  <button onclick="document.querySelector('output').textContent += 'x'">Save</button><output></output>\`;
const open = (page: Page, name = 'Main') => page.goto('data:text/html,' + encodeURIComponent(html(name)));
const named = (page: Page) => page.getByLabel('Name').inputValue();
const pressed = (page: Page) => page.locator('output').textContent();
/** How often the code of the buyer ran, in this test. */
const calls = () => (existsSync('calls') ? readFileSync('calls', 'utf8').length : 0);
test.beforeEach(() => rmSync('calls', { force: true }));

test('code works a user out when a step first reads it, once in a test', async ({ page }) => {
  await open(page);
  await pb('User "New buyer" clicks the "Save" Button');
  expect(calls()).toBe(0);
  await pb('set the "Name" Textbox to "{{$USER.email}}"');
  expect(await named(page)).toBe('buyer1@example.com');
  await pb('ensure the "Name" Textbox is "{{$USER.email}}", then ensure "{{$USER.address.town}}" is "Oslo"');
  await pb('if "{{$USER.email}}" contains "buyer1", set the "Name" Textbox to "{{$USER.address.town}}"');
  expect(await named(page)).toBe('Oslo');
  expect(await pb.test('"{{$USER.address.town}}" is "Oslo"')).toBe(true);
  // It comes through what is stored, too.
  data.set('greeting', 'Dear {{$USER.email}}');
  data.set('letter', { head: { line: '{{greeting}}!' } });
  await pb('set the "Name" Textbox to "{{letter.head.line}}"');
  expect(await named(page)).toBe('Dear buyer1@example.com!');
  await pb('for every Button: ensure "{{$USER.address.town}} {{$USER.email}}" is "Oslo buyer1@example.com"');
  expect(await resolveAsync('{{$USER.email}}')).toBe('buyer1@example.com');
  expect(calls()).toBe(1);
});

test('the next test has a buyer of its own, and another user reads this one', async ({ page }) => {
  await open(page);
  await pb('set the "Name" Textbox to "{{$USERS.\`New buyer\`.email}}"');
  expect(await named(page)).toMatch(/^buyer1@/);
  expect(calls()).toBe(1);
});

test('one value of a user may be code, with the others beside it', async ({ page }) => {
  await open(page);
  await pb('User "Half" sets the "Name" Textbox to "{{$USER.role}} {{$USER.code}}"');
  expect(await named(page)).toBe('admin 7');
  // Once its file is here, code that waits for nothing is read as any value is.
  expect(resolve('{{$USER.code}}')).toBe(7);
  await expect(pb('set the "Name" Textbox to "{{$USER.broken}}"')).rejects.toThrow('the shop is closed');
  await pb('User "Dear Alice" sets the "Name" Textbox to "{{$USER.role}} of {{$USER.town}}"');
  expect(await named(page)).toBe('admin of Bergen');
});

test('an address of an app, its login and a setting read who acts', async ({ page }) => {
  await open(page);
  await pb('User "New buyer" logs in to the "Shop" App');
  await expect(page).toHaveTitle('shop of Oslo');
  expect(await named(page)).toBe('buyer1@example.com');
  await log('waits as the user says', async () => {
    expect(resolve('{{settings: waitTime}}')).toBe(1234);
  }, { type: 'container', profile: { waitTime: '{{$USER.wait}}' } });
  expect(calls()).toBe(1);
});

test('a name a reference gives is looked up as the step runs', async ({ page }) => {
  await open(page);
  data.set('who', 'Alice');
  await pb('User "{{who}}" clicks the "Save" Button, then set the "Name" Textbox to "{{$USER.role}}"');
  expect(await named(page)).toBe('admin');
  data.set('who', 'Alicia');
  await expect(pb('User "{{who}}" clicks the "Save" Button')).rejects.toThrow('there is no user "Alicia"; did you mean "Alice"?');
  expect(await pressed(page)).toBe('x');
});

const type = flow('Type', { inputs: { user: { kind: 'data' }, page: { kind: 'text', default: 'none' } } }, async () => {
  await pb('set the "Name" Textbox to "{{user.name}} {{page}} {{$USER.name}}"');
});
flow('As Bob', { profile: { user: 'Bob' } }, async () => pb('set the "Name" Textbox to "{{$USER.name}}"'));

test('a value called user is the project\\'s, in a step, in a loop and in a flow', async ({ page }) => {
  await open(page);
  await pb('User "Alice" clicks the "Save" Button');
  data.set('user', { name: 'Zoe' });
  await pb('set the "Name" Textbox to "{{user.name}}"');
  expect(await named(page)).toBe('Zoe');
  for (const user of [{ name: 'Ada' }, { name: 'Bo' }]) {
    await pb('set the "Name" Textbox to "{{user.name}}"', { with: { user } });
    expect(await named(page)).toBe(user.name);
  }
  // An input of a flow has no meaning of its own, whatever it is called: Alice still acts.
  await type({ user: { name: 'Cy' }, page: 'two' });
  expect(await named(page)).toBe('Cy two Alice');
  await expect(type({ user: { name: 'Cy' }, who: 'Bob' })).rejects.toThrow('takes no input "who"');
});

test('a flow acts as its caller, or as the user its own block says; the group around keeps its own', async ({ page }) => {
  await open(page);
  await log('as Alice', async () => {
    await pb('set the "Name" Textbox to "{{$USER.role}}"');
    expect(await named(page)).toBe('admin');
    await pb('run "Type" passing "user" set to {{people.dee}}');
    expect(await named(page)).toBe('Dee none Alice');
    await pb('run "As Bob"');
    expect(await named(page)).toBe('Bob');
    expect(resolve('{{$USER.name}}')).toBe('Alice');
    await step('inside', async () => {
      await pb('User "Bob" clicks the "Save" Button');
      expect(resolve('{{$USER.name}}')).toBe('Bob');
    });
    expect(resolve('{{$USER.name}}')).toBe('Alice');
    await pb('I click the "Save" Button');
    expect(resolve('{{$USER.name}}')).toBe(null);
  }, { type: 'container', profile: { user: 'Alice' } });
  expect(resolve('{{$USER.name}}')).toBe(null);
  const refused = (line: string) => pb(line, { profile: { unresolved: 'error' } }).then(() => '', (e: Error) => e.message);
  expect(await refused('set the "Name" Textbox to "{{$USER.role}}"')).toContain('because no user acts here');
  expect(await refused('User "Bob" sets the "Name" Textbox to "{{$USER.rule}}"')).toContain('nothing of that name is known of the user "Bob" (profiles/default/users/bob.ts)');
});

test('a line sets who acts from there on, as it sets any setting', async ({ page }) => {
  await open(page);
  await pb('set the "user" setting to "Alice", then set the "Name" Textbox to "{{$USER.role}}"');
  expect(await named(page)).toBe('admin');
  await step('inside', async () => {
    await pb('User "Bob" clicks the "Save" Button');
    // A line that names a user says who acts in its group, and a line here changes it there alone.
    await pb('set the "user" setting to "I"');
    expect(resolve('{{$USER.name}}')).toBe(null);
    await pb('User "Bob" clicks the "Save" Button');
    expect(resolve('{{$USER.name}}')).toBe('Bob');
  });
  await pb('ensure the "user" setting is "Alice"');
  await expect(pb('set the "user" setting to "Alicia"')).rejects.toThrow('there is no user "Alicia"; did you mean "Alice"?');
  expect(resolve('{{$USER.name}}')).toBe('Alice');
  await pb('clear the "user" setting');
  expect(resolve('{{$USER.name}}')).toBe(null);
});

test('a block that names nobody there is stops its steps', async ({ page }) => {
  await open(page);
  profile({ user: 'Alicia' });
  await expect(pb('click the "Save" Button')).rejects.toThrow('there is no user "Alicia"; did you mean "Alice"?');
  expect(await pressed(page)).toBe('');
});

const three = flow('Three', async () => { for (let i = 0; i < 3; i++) await pb('click the "Save" Button'); });
test('code says which page the steps go on in, each strand for itself', async ({ page, context, browser }) => {
  await open(page);
  const tab = await context.newPage();
  await open(tab, 'Tab');
  const other = await browser.newPage();
  await open(other, 'Other');
  usePage(tab);
  await three();
  expect(await pressed(tab)).toBe('xxx');
  usePage(page);
  await pb('click the "Save" Button');
  expect(await pressed(page)).toBe('x');
  await Promise.all([
    step('there', async () => { usePage(other); await three(); usePage(page); }),
    step('here', () => three()),
  ]);
  inBackground('behind', async () => { usePage(tab); await three(); });
  await pb('click the "Save" Button');
  await waitFor('behind');
  await pb('click the "Save" Button');
  expect([await pressed(page), await pressed(tab), await pressed(other)]).toEqual(['x'.repeat(6), 'x'.repeat(6), 'xxx']);
  await pb('ensure "{{$count($BROWSERS)}}" is "2"');
  usePage(other);
  await other.close();
  await expect(pb('click the "Save" Button')).rejects.toThrow('the page this step was given is closed');
  usePage(page);
  await pb('click the "Save" Button');
});

test('a browser remembers who opened it', async ({ page }) => {
  await open(page);
  await pb('User "Alice" opens a new Browser as "First", then User "Bob" opens a new Browser');
  await pb('ensure "{{$BROWSERS[0].owner}}" is "I", then ensure "{{$BROWSERS[1].owner}}" is "Alice"');
  await pb('switch to the "Alice" Browser, then ensure "{{$BROWSER.name}}" is "First"');
  await pb('in the "Bob" Browser, ensure "{{$BROWSER.owner}}" is "Bob"');
});

test('a secret of a user is one wherever it is read', async ({ page }) => {
  await open(page);
  await pb('User "Bob" sets the "Name" Textbox to "{{$USER.login.password}}"');
  expect(await named(page)).toBe(process.env.PLAYBLOCKS_SECRET_BOB_PASSWORD);
  await pb('save "{{$USERS.Bob}}" as "bob", then log "{{bob}} {{$USER.login.password}}"');
  await pb('ensure the "Name" Textbox is "{{$USERS.Bob.login.password}}"');
});

for (const n of [1, 2])
  test(\`a step reused within the run names the user again (\${n})\`, async ({ page }) => {
    await open(page);
    await pb('User "Alice" clicks the "Save" Button', { name: 'signedIn', reuse: 'run' });
    expect(await pressed(page)).toBe(n === 1 ? 'x' : '');
    expect(resolve('{{$USER.name}}')).toBe('Alice');
  });
`;

const SECRET = ['quiet', 'harbour', '77'].join('-');
const BUYER = `cache.oncePerTest(async () => {
    appendFileSync('calls', 'x');
    await new Promise((r) => setTimeout(r, 20));
    return { email: \`buyer\${readFileSync('calls', 'utf8').length}@example.com\`, address: { town: 'Oslo' }, wait: 1234 };
  })`;
const HALF = `{
    role: 'admin',
    code: () => 7,
    broken: async () => {
      throw new Error('the shop is closed');
    },
  }`;

test('users, who acts and what is known of them, in a run', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'data/people.yaml': 'alice: { role: admin, town: Oslo }\ndee: { name: Dee }\n',
    'data/apps/shop.yaml': `url: 'data:text/html,<title>shop of {{$USER.address.town}}</title><label>Name <input></label>'
login:
  steps:
    - 'enter "{{$USER.email}}" into the "Name" Textbox'
`,
    'profiles/default/users/new-buyer.ts': `import { appendFileSync, readFileSync } from 'node:fs';
import { cache, define } from 'playblocks';

export default define('user', 'New buyer', {
  about: 'Somebody who was never here before.',
  values: ${BUYER},
});
`,
    'profiles/default/users/half.ts': `import { define } from 'playblocks';

export default define('user', 'Half', { values: ${HALF} });
`,
    'tests/users.spec.ts': SPEC,
  });
  defineIn(dir, 'user', 'Alice', { values: '{{people.alice}}' });
  defineIn(dir, 'user', 'Bob', {
    values: { role: 'viewer', login: { user: 'bob', password: '{{secret: bobPassword}}' } },
  });
  defineIn(dir, 'user', 'Dear Alice', { values: codeText("(() => ({ role: 'admin', town: 'Bergen' }))()") });
  const { failures, passed } = await runTests(
    dir,
    {},
    { ...process.env, PLAYBLOCKS_SECRET_BOB_PASSWORD: SECRET },
  );
  assert.deepEqual({ failures, passed }, { failures: [], passed: 14 });
  const told = filesLeft(dir).filter(([, text]) => text.includes(SECRET));
  assert.deepEqual(
    told.map(([file]) => file),
    [],
  );
});
