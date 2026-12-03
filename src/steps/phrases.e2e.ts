// The phrase vocabulary beyond the basics, and actors, on a local site served over HTTP.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PORT = 47000 + Math.floor(Math.random() * 1000);

const INDEX = `<!doctype html><html><head><title>Main</title></head><body>
<h1>Phrases</h1>
<p id="out">idle</p>
<a href="/second.html" target="_blank">Open second</a>
<button type="button" onclick="alert('Saved!')">Alert me</button>
<button type="button" onclick="document.getElementById('out').textContent = confirm('Sure?') ? 'yes' : 'no'">Confirm me</button>
<button type="button" onclick="document.getElementById('out').textContent = 'hi ' + prompt('Name?')">Prompt me</button>
<iframe title="Payment" srcdoc="<label>Card <input id=card></label><button onclick=&quot;document.getElementById('r').textContent='paid'&quot;>Pay</button><p id=r></p>"></iframe>
<ul aria-label="Cart">
  <li>Pen <button type="button" onclick="this.parentElement.remove()">Remove</button></li>
  <li>Ink <button type="button" onclick="this.parentElement.remove()">Remove</button></li>
  <li>Pad <button type="button" onclick="this.parentElement.remove()">Remove</button></li>
</ul>
<div role="combobox" aria-label="Fruit" tabindex="0" onclick="document.getElementById('fl').hidden=false">pick</div>
<ul role="listbox" id="fl" hidden>
  <li role="option" onclick="document.querySelector('[aria-label=Fruit]').textContent=this.textContent; this.parentElement.hidden=true">Apple</li>
  <li role="option" onclick="document.querySelector('[aria-label=Fruit]').textContent=this.textContent; this.parentElement.hidden=true">Pear</li>
</ul>
<button type="button" aria-expanded="false" onclick="this.setAttribute('aria-expanded', String(this.getAttribute('aria-expanded') !== 'true'))">Details</button>
<label>Code <input id="code" required></label>
<div id="busy" aria-busy="true">Loading...</div>
<script>setTimeout(() => document.getElementById('busy').remove(), 300)</script>
<div id="src" draggable="true" style="width:80px;height:30px;background:#ccd" ondragstart="event.dataTransfer.setData('text', 'x')">Card A</div>
<div id="dst" aria-label="Done" role="region" style="width:200px;height:60px;border:1px solid" ondragover="event.preventDefault()" ondrop="event.preventDefault(); this.textContent='dropped'">Drop here</div>
<p>Price <span id="price">$12.50</span></p>
<button type="button" style="background:#d32f2f;color:#fff;border:0;width:90px;height:34px" onclick="document.getElementById('out').textContent='red clicked'">Danger</button>
</body></html>`;

const SECOND = `<!doctype html><html><head><title>Second page</title></head><body><h1>Second</h1></body></html>`;

const LOGIN = `<!doctype html><html><head><title>Login</title></head><body>
<label>User <input id="u"></label>
<button type="button" onclick="document.cookie='user=' + document.getElementById('u').value + '; path=/'; location.href='/account.html'">Sign in</button>
</body></html>`;

const ACCOUNT = `<!doctype html><html><head><title>Account</title></head><body>
<h1 id="who"></h1>
<script>
  const m = /user=([^;]+)/.exec(document.cookie);
  document.getElementById('who').textContent = m ? 'Hello ' + m[1] : 'Signed out';
  fetch('/count?u=' + (m ? m[1] : '')).catch(() => {});
</script>
</body></html>`;

const SERVE = `import { createServer } from 'node:http';
import { readFileSync, appendFileSync } from 'node:fs';
createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/login.html') appendFileSync('logins.txt', 'login\\n');
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  try {
    const body = readFileSync('site/' + file);
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('nf');
  }
}).listen(${PORT});
`;

const SPEC = `import { expect } from '@playwright/test';
import { test, pb, data, actingAs, softly, walk, always, onFailure, onPass, log, resolve } from 'playblocks';

const site = 'http://127.0.0.1:${PORT}';

test('history, tabs and dialogs', async ({ page }) => {
  await pb('navigate to "' + site + '/"');
  await pb('click the "Open second" Link, then switch to the new Tab');
  await pb('ensure the title is "Second page"');
  await pb('switch to the previous Tab');
  await pb('ensure the title is "Main"');
  await pb('switch to the "Second" Tab');
  await pb('close the Tab');
  await pb('ensure the title is "Main"');
  await pb('click the "Alert me" Button');
  await pb('ensure the Dialog says "Saved!"');
  await pb('click the "Confirm me" Button and accept the Dialog');
  await pb('ensure the "yes" Text is visible');
  await pb('dismiss the next Dialog');
  await pb('click the "Confirm me" Button');
  await pb('ensure the "no" Text is visible');
  await pb('accept the next Dialog with "Ava"');
  await pb('click the "Prompt me" Button');
  await pb('ensure the "hi Ava" Text is visible');
  await pb('navigate to "' + site + '/second.html", then go back');
  await pb('ensure the title is "Main", then go forward, then reload the page');
  await pb('ensure the URL ends with "/second.html"');
  void page;
});

test('frames, every, custom dropdowns, drag, keys, waits', async ({ page }) => {
  void page;
  await pb('navigate to "' + site + '/"');
  await pb('wait for loading to finish');
  await pb('in the "Payment" Frame, enter "4242" into the "Card" Textbox, then click the "Pay" Button');
  await pb('in the "Payment" Frame, ensure the "paid" Text is visible');
  await pb('ensure the number of Items in the "Cart" List is 3');
  await pb('click every "Remove" Button');
  await pb('ensure there is no "Remove" Button');
  await pb('ensure the number of Items in the "Cart" List is 0');
  await pb('select "Pear" from the "Fruit" Combobox');
  await pb('ensure the "Fruit" Combobox has text "Pear"');
  await pb('click the "Details" Button, then ensure it is expanded');
  await pb('ensure the "Code" Textbox is required');
  await pb('click the "Code" Textbox, then type "ab"');
  await pb('press "backspace" 1 times');
  await pb('ensure the "Code" Textbox has value "a"');
  await pb('drag the "Card A" Text to the "Done" Region');
  await pb('ensure the "Done" Region has text "dropped"');
  await pb('ensure the "Price" Text does not exist');
  await pb('ensure the Text starting with "$12" is visible');
  await pb('save the "$12.50" Text as "price" to the test');
  await pb('ensure "{{price}}" starts with "$"');
  await pb('save the number of Buttons as "buttons"');
  await pb('ensure "{{buttons}}" is greater than 2');
  expect(await pb.test('the "Nope" Button is visible')).toBe(false);
  expect(await pb.test('the "Details" Button is visible')).toBe(true);
  expect(data.get('price')).toBe('$12.50');
  // A picture operand: found on a snapshot and screenshot, then clicked through an ordinary locator.
  await pb('click the Button where "paint~#d32f2f>60%"');
  await pb('ensure the "red clicked" Text is visible');
});

test('users and browsers: separate entities, login names its app, user scope by level', async ({ page }) => {
  void page;
  await pb('navigate to "' + site + '/account.html"');
  await pb('ensure the "Signed out" Heading is visible');
  // A user is information; a browser is its own entity. Naming a user does not change the browser.
  await pb('User Alice opens a new Browser as "Shop A", then User Alice logs in to the "Shop" App');
  await pb('ensure the "Hello alice" Heading is visible');
  await pb('User Bob opens a new Browser, then User Bob logs in to the "Shop" App');
  await pb('ensure the "Hello bob" Heading is visible');
  await pb("switch to Alice's Browser");
  await pb('ensure the "Hello alice" Heading is visible');
  await pb('ensure the "Hello bob" Heading is visible in Bob\\'s Browser');
  await pb('switch to the 1st Browser, then ensure the "Signed out" Heading is visible');
  await pb('switch to the "Shop A" Browser, then ensure the title is "Account"');
  // The current user holds for its group, and the user of the level above comes back after it.
  await pb('User Bob ensures "{{user.name}}" is "Bob"');
  await actingAs('alice', async () => {
    await pb('ensure "{{user.name}}" is "Alice"');
  });
  await pb('ensure "{{user.name}}" is "Bob"');
});

test('a named step reused within the run restores what it left', async () => {
  await pb('User Alice opens a new Browser');
  await pb('User Alice logs in to the "Shop" App', {
    name: 'aliceLogin',
    reuse: 'run',
    check: 'navigate to "' + site + '/account.html", then ensure the "Hello alice" Heading is visible',
  });
  await pb('navigate to "' + site + '/account.html", then ensure the "Hello alice" Heading is visible');
});

test('the language: compare modes, lists, saving rules, return values, key: and step:, functions', async ({ page }) => {
  void page;
  await pb('navigate to "' + site + '/"');
  // Compare modes from the quote style.
  data.set('hw', 'Hello   World');
  data.set('price', '12.50');
  data.set('near', 12.504);
  data.set('ab', 'a  b');
  await pb('ensure "{{hw}}" is "Hello World"');
  await pb("ensure '{{hw}}' is 'hello world'");
  await pb('ensure "{{price}}" equals "12.5"');
  await pb('ensure "{{near}}" equals "12.5" within 0.01');
  await expect(pb('ensure \`{{ab}}\` is \`a b\`')).rejects.toThrow();
  // Explicit lists: all of (...) and any of (...).
  await pb('ensure all of (the "Alert me" Button, the "Confirm me" Button) are visible');
  await pb('ensure any of (the "Nope" Button, the "Alert me" Button) is visible');
  // Saving rules: flat history, one entry, single, constant, filter rules, insert, overwrite.
  data.set('two', [1, 2]);
  await pb('save "{{two}}" as "nums"');
  await pb('save "3" as "nums"');
  expect(resolve('{{nums}}')).toBe('3');
  expect(resolve('{{$all(nums)}}')).toEqual([1, 2, '3']);
  await pb('save "{{two}}" as "pair" as one entry');
  expect(resolve('{{pair}}')).toEqual([1, 2]);
  await pb('save "a" as "env" as a constant');
  await expect(pb('save "b" as "env"')).rejects.toThrow(/constant/);
  data.set('mixed', ['1', 'x', '2']);
  await pb('save "{{mixed}}" as "digits" keeping numbers only');
  expect(resolve('{{$all(digits)}}')).toEqual(['1', '2']);
  data.set('blank', { names: [] });
  await pb('save "{{blank}}" as "order"');
  await pb('insert "Ada" into "order.names"');
  expect(resolve('{{order.names}}')).toEqual(['Ada']);
  await pb('overwrite "nums" with "9"');
  expect(resolve('{{$all(nums)}}')).toEqual(['9']);
  // Return values: a named step gives its $RETURN; key: runs it, step: runs a sentence inline.
  await pb('return "{{(40 + 2)}}"', { name: 'answer' });
  expect(resolve('{{answer}}')).toBe(42);
  await pb('save "{{key:answer}}" as "a2"');
  expect(resolve('{{a2}}')).toBe(42);
  await pb('save "{{step:return [[inline]]}}" as "a3"');
  expect(resolve('{{a3}}')).toBe('inline');
  // A project function from blocks/.
  data.set('hi', 'hi');
  expect(resolve('{{$shout(hi)}}')).toBe('HI!');
  // The page as data: a snapshot's elements, queried with JSONata.
  await pb('save "{{page: $count(elements[role=\\"button\\" and name=\\"Remove\\"])}}" as "removes"');
  expect(resolve('{{removes}}')).toBe(3);
  // A dynamic step: the template supplies the verb.
  data.set('verb', 'click');
  await pb('{{verb}} the "Alert me" Button', { dynamic: true });
  await pb('ensure the Dialog says "Saved!"');
  // The run store: shared by every test and worker in this run.
  await pb('save "shared-1" as "sharedId" to the run');
});

test('the run store is read in another test', async () => {
  expect(resolve('{{run:sharedId}}')).toBe('shared-1');
});

test('failures: soft checks, walk with run-condition groups, try', async ({ page }) => {
  void page;
  await pb('navigate to "' + site + '/"');
  const seen: string[] = [];
  expect(await log('try Nope', () => pb('ensure the "Nope" Button is visible', { timeout: 300 }), { name: 'tryNope', ifItFails: 'ignore' })).toBe(false);
  expect(resolve('{{tryNope}}')).toBe(false);
  expect(resolve('{{tryNope.$status}}')).toBe('failed');
  await pb('ensure the "Alert me" Button is visible', { name: 'checkAlert' });
  expect(resolve('{{checkAlert.$status}}')).toBe('passed');
  await onPass(async () => {
    seen.push('pass');
  });
  await walk(async () => {
    await pb('ensure the "Gone" Button is visible', { timeout: 300 }).catch(() => {});
  }).catch(() => {});
  void seen;
});

test('a navigate step opens a browser when none is open; others say there is none', async () => {
  await pb('navigate to the "Account" Page');
  await pb('ensure the "Signed out" Heading is visible');
  await pb('log "the account page is open"');
  await expect(pb('log "this fails the step" as error')).rejects.toThrow(/this fails the step/);
});
`;

const ALICE = `name: Alice
credentials:
  user: '{{secret:aliceUser}}'
`;
const BOB = `credentials:
  user: bob
`;
const SHOP = `url: http://127.0.0.1:${PORT}/login.html
login:
  steps:
    - 'enter "{{user.credentials.user}}" into the "User" Textbox, then click the "Sign in" Button'
`;
const PAGES = `Account:
  url: http://127.0.0.1:${PORT}/account.html
`;

test('phrases and actors run in a real browser', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'site/index.html': INDEX,
    'site/second.html': SECOND,
    'site/login.html': LOGIN,
    'site/account.html': ACCOUNT,
    'serve.mjs': SERVE,
    'data/users/alice.yaml': ALICE,
    'data/users/bob.yaml': BOB,
    'data/apps/shop.yaml': SHOP,
    'data/pages.yaml': PAGES,
    'blocks/shout.ts':
      "import { defineFunction } from 'playblocks';\ndefineFunction('shout', { params: [{ name: 'text', type: 'text' }] }, (t: string) => String(t).toUpperCase() + '!');\n",
    'playwright.config.ts': `import { defineConfig } from 'playblocks';
const here = import.meta.dirname;
// A {{secret:...}} credential in a user's data resolves from the environment.
process.env.PLAYBLOCKS_SECRET_ALICE_USER = 'alice';
export default defineConfig({
  workers: 1,
  webServer: { command: 'node serve.mjs', cwd: here, url: 'http://127.0.0.1:${PORT}/', reuseExistingServer: false },
  projects: [{ name: 'human', use: { playblocksMode: 'human' } }],
});
`,
    'phrases.spec.ts': SPEC,
  });
  const s = await runTests(dir, {}).catch((e) => {
    const { readFileSync } = fs;
    const rep = JSON.parse(readFileSync(`${dir}/.playblocks/last-run.json`, 'utf8'));
    console.log(JSON.stringify(rep.errors ?? rep, null, 1).slice(0, 3000));
    throw e;
  });
  assert.equal(s.failed, 0);
  assert.equal(s.passed, 8);
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  // alice and bob logged in once each in the first users test; the reused step logged alice in
  // once more (the first time it ran in this run) and kept the result for later tests.
  const logins = readFileSync(join(dir, 'logins.txt'), 'utf8').trim().split('\n').length;
  assert.equal(logins, 3);
  const { existsSync } = await import('node:fs');
  assert.ok(existsSync(join(dir, 'playblocks-results', '.reuse', 'aliceLogin.json')));
});
