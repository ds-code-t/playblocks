// A line a definition holds runs as a line of a test does: from its openers to its end, with its
// conditions, its loops, its mode words and the dialogs it answers. The login steps of an app and their
// check, the check of a step that is reused, `pb.test`, and the way of a type's own verb.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

/** A sign-in page with two forms alike, a notice over it, and a question before it lets anyone in. */
const LOGIN = `<!doctype html><title>Sign in</title>
<dialog id="cookies" open aria-label="Cookies"><button onclick="cookies.close()">Accept</button></dialog>
<form aria-label="Search" onsubmit="return false"><label>Name <input name="q"></label><button>Go</button></form>
<form aria-label="Sign in" onsubmit="if (confirm('Sign in here?')) location = '/account?' + user.value + '&' + codes.textContent; return false">
<label>Name <input id="user"></label>
<ul id="codes"><li><button type="button" onclick="this.textContent = 'x'">1</button></li><li><button type="button" onclick="this.textContent = 'x'">2</button></li></ul>
<button>Go</button></form>`;
const account = (who: string) => `<!doctype html><title>Account</title>
<section aria-label="Header"><h2>Hello ${who}</h2></section><section aria-label="Orders"><h2>None yet</h2></section>
<button onclick="this.textContent = 'Seen'">Show</button>`;

const SHOP = (check: string) => `url: '{{env:PAGES}}/login'
login:
  steps:
    - 'if the "Cookies" Dialog is visible, click the "Accept" Button'
    - 'try click the "Later" Button'
    - 'in the "Sign in" Form, enter "ada" into the "Name" Textbox'
    - 'for every Item, click the Button in it'
    - 'in the "Sign in" Form, click the "Go" Button, then accept the Dialog'
  check: '${check}'
`;

const SPEC = `import { expect } from '@playwright/test';
import { log, pb, profile, resolve, test } from 'playblocks';

test.beforeEach(() => profile({ waitTime: 700 }));
const asAda = (fn: () => Promise<unknown>) => log('as Ada', async () => void (await fn()), { type: 'container', profile: { user: 'Ada' } });

test('login steps with openers, a condition, a loop, a try and a dialog', async ({ page }) => {
  await pb('log in to the "Shop" App');
  expect(page.url()).toContain('/account?ada&xx');
});
test('a login whose check does not hold says so', async ({ page }) => {
  void page;
  await expect(pb('log in to the "Wrong" App')).rejects.toThrow(/logged in to "Wrong", but the check .* is still false/);
});
test('a login under a place starts on the page it opens', async ({ page }) => {
  await page.goto(resolve('{{env:PAGES}}/account?bo') as string);
  await pb('in the "Header" Region, log in to the "Shop" App');
  expect(page.url()).toContain('/account?ada&xx');
});
for (const n of [1, 2])
  test('a reused step whose check has an opener and a condition: ' + n, async ({ page }) => {
    void page;
    await asAda(() =>
      pb('log in to the "Shop" App', {
        name: 'in',
        reuse: 'run',
        check:
          'navigate to "{{env:PAGES}}/account?ada", if the "Show" Button is visible, click it, in the "Header" Region, ensure the Heading is "Hello {{$USER.login}}"',
      }),
    );
    if (n === 2) {
      // Kept from the test before: the check alone ran, to its end.
      await pb('ensure the "Seen" Button is visible');
    }
  });
test('a claim asked with an opener, a condition, a loop and a mode word', async ({ page }) => {
  await page.goto(resolve('{{env:PAGES}}/account?ada') as string);
  const asked = async (...lines: string[]) => {
    const out: boolean[] = [];
    for (const l of lines) out.push(await pb.test(l, { timeout: 100 }));
    return out;
  };
  expect(
    await asked(
      'in the "Header" Region, ensure the Heading is "Hello ada"',
      'in the "Orders" Region, ensure the Heading is "None yet"',
      'if the "Show" Button is visible, ensure the title is "Account"',
      'for every Region, ensure the Heading in it is visible',
      'in the "Header" Region, verify the "Hello ada" Heading is visible',
      'if the "Nope" Button is visible, ensure "a" is "b", else ensure "b" is "b"',
      'try the "Nope" Button is visible',
      'in the "Header" Region, try the Heading is "None yet"',
      'ensure "b" is "b", then try "a" is "b"',
    ),
  ).toEqual([true, true, true, true, true, true, true, true, true]);
  expect(
    await asked(
      'in the "Orders" Region, ensure the Heading is "Hello ada"',
      'if the "Show" Button is visible, ensure the title is "Other"',
      'for every Region, ensure the Heading in it is "None yet"',
      'in the "Header" Region, verify the "None yet" Heading is visible',
      'in the "Nope" Region, ensure the Heading is visible',
    ),
  ).toEqual([false, false, false, false, false]);
  await expect(pb.test('in the "Header" Region, click the Heading')).rejects.toThrow(/takes check sentences only/);
  await expect(pb.test('if click the "Show" Button, ensure "a" is "a"')).rejects.toThrow(/takes check sentences only/);
  await expect(pb.test('in the "Header" Region, the Heading is visible')).rejects.toThrow(/"the" cannot stand here/);
  await pb('ensure the "Show" Button is visible');
});
test('a claim asked reads the user of the moment', async () => {
  await asAda(async () => {
    expect(await pb.test('"{{$USER.login}}" is "ada"')).toBe(true);
  });
  expect(await pb.test('"{{$USER.login}}" is "ada"')).toBe(false);
});
test('a verb of a type: each line of its way as a line of a test', async ({ page }) => {
  await page.goto(resolve('{{env:PAGES}}/account?ada') as string);
  await pb('click the Peek');
  await pb('ensure the "Seen" Button is visible');
});
`;

test('a line a definition holds runs as a line of a test does', async (t) => {
  const pages = createServer((req, res) => {
    const { pathname, search } = new URL(req.url ?? '/', 'http://x');
    res.setHeader('content-type', 'text/html');
    res.end(pathname === '/login' ? LOGIN : account(search.slice(1).split('&')[0]));
  });
  await new Promise<void>((done) => pages.listen(0, '127.0.0.1', done));
  t.after(() => pages.close());
  const { port } = pages.address() as AddressInfo;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'data/apps/shop.yaml': SHOP('in the "Header" Region, ensure the Heading is "Hello ada"'),
    'data/apps/wrong.yaml': SHOP('in the "Orders" Region, ensure the Heading is "Hello ada"'),
    't.spec.ts': SPEC,
  });
  defineIn(dir, 'user', 'Ada', { values: { login: 'ada' } });
  defineIn(dir, 'element type', 'Peek', {
    query: 'role=button',
    verbs: { click: 'try click the "Nope" Button\nif it is visible, click it' },
  });
  const r = await runTests(dir, {}, { ...process.env, PAGES: `http://127.0.0.1:${port}` });
  assert.equal(r.passed, SPEC.match(/^ *test\('/gm)!.length + 1);
});
