// A selector of a definition, in a plain run, on a page that holds more than it draws: rows with a `<style>`
// between them, a component that shows its rows in slots, a switch told by the box beside it, a ring round
// what a key got to. Each finds what the page's own browser finds, so the line presses the row it names and
// a check says what is so, also of how the page stood a moment ago. An attribute that no kept page has is
// never told as missing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const said = (line: string) => pb(line, { timeout: 400 }).then(() => 'it held', (e: Error) => e.message);
const pick = (n: string) => \`<button onclick="document.title += '\${n}'">Pick</button>\`;

test('a row is the one at its place in the page', async ({ page }) => {
  await page.setContent(\`<ul><li>Ada \${pick('Ada')}</li><style>li { color: navy }</style><li>Bo \${pick('Bo')}</li><li>Cy \${pick('Cy')}</li></ul>\`);
  await pb('click the @third.pick, then click the @third.path');
  await expect(page).toHaveTitle('BoBo');
  await pb('ensure the 1st Marked Item contains "Bo", and ensure the 2nd Marked Item does not exist');
  await pb('ensure the 2nd Item is amid, and ensure the 3rd Item is not amid');
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('style')!.remove());
  await pb('ensure the 2nd Item is not amid');
  await pb('ensure the 2nd Item was amid in the last 20 seconds');
  expect(await said('ensure the 3rd Item was amid in the last 20 seconds')).not.toBe('it held');
});

test('what a component shows in its slots is where the page wrote it', async ({ page }) => {
  await page.setContent(\`<script>
    customElements.define('x-list', class extends HTMLElement {
      constructor() {
        super();
        this.attachShadow({ mode: 'open' }).innerHTML = '<div>People</div><section><slot name="first"></slot></section><slot></slot>';
      }
    });
  </script><x-list>\${['Ada', 'Bo', 'Cy'].map((n) => \`<x-item\${n === 'Cy' ? ' slot="first"' : ''}>\${n} \${pick(n)}</x-item>\`).join('')}</x-list>\`);
  await pb('click the @second.pick, then click the @second.path');
  await expect(page).toHaveTitle('BoBo');
  await pb('ensure the 3rd Listed Item exists');
  expect(await said('ensure no Listed Item exists')).not.toBe('it held');
  await pb('ensure the Listed Item that contains "Bo" is midmost, and ensure the Listed Item that contains "Cy" is not midmost');
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('x-list')!.prepend(document.querySelectorAll('x-item')[1]!));
  await pb('ensure the Listed Item that contains "Bo" is not midmost');
  await pb('ensure the Listed Item that contains "Bo" was midmost in the last 20 seconds');
  expect(await said('ensure the Listed Item that contains "Cy" was midmost in the last 20 seconds')).not.toBe('it held');
});

test('a fieldset that is off reaches into no component', async ({ page }) => {
  await page.setContent(\`<script>
    customElements.define('x-pay', class extends HTMLElement {
      constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<button>Pay</button>'; }
    });
  </script><fieldset disabled><legend><button>Help</button></legend><x-pay></x-pay><button>Send</button></fieldset>\`);
  await pb('ensure the "Send" Button is disabled, and ensure the "Pay" Button is enabled, and ensure the "Help" Button is enabled');
  expect(await said('ensure the "Pay" Button is disabled')).not.toBe('it held');
  await pb('ensure the "Pay" Button was enabled in the last 20 seconds');
});

test('a switch told by the box beside it, now and a moment ago', async ({ page }) => {
  await page.setContent(\`<label class="t" for="a">Mail</label><input id="a" type="checkbox" checked><style></style>
    <label class="t" for="b">Post</label><input id="b" type="checkbox">\`);
  await pb('ensure the "Mail" Toggle is lit, and ensure the "Post" Toggle is not lit');
  expect(await said('ensure the "Mail" Toggle is not lit')).not.toBe('it held');
  await pb('ensure no "Post" Lit Toggle exists, and ensure the "Mail" Lit Toggle exists');
  await page.waitForTimeout(300);
  await page.locator('#a').uncheck();
  await pb('ensure the "Mail" Toggle is not lit');
  await pb('ensure the "Mail" Toggle was lit in the last 20 seconds');
  expect(await said('ensure the "Mail" Toggle was not lit in the last 20 seconds')).not.toBe('it held');
  expect(await said('ensure the "Post" Toggle was lit in the last 20 seconds')).not.toBe('it held');
});

test('a ring is drawn round what a key got to, and not round what the mouse pressed', async ({ page }) => {
  await page.setContent('<button class="go">Save</button><button class="go">Send</button>');
  await pb('click the "Save" Button, then ensure the "Save" Button is not ringed');
  await pb('press "Tab", then ensure the "Send" Button is ringed, and ensure the "Save" Button is not ringed');
});

test('a frame has a page of its own, whose root and body a selector starts at too', async ({ page }) => {
  const inner = \`<ul><li>Ada \${pick('Ada')}</li></ul><script>document.querySelector('button').onclick = () => { top.document.title += 'Ada'; };<\\/script>\`;
  const frame = \`<iframe title="Orders" srcdoc="\${inner.replaceAll('"', '&quot;')}"></iframe>\`;
  await page.setContent(\`<p>Orders</p>\${frame}\`);
  await pb('ensure the "Pick" Button exists');
  expect(await said('ensure no Main List exists')).not.toBe('it held');
  await pb('ensure the 1st Item is on top, and ensure the Main List contains "Ada"');
  await pb('click the @root.pick, then click the @root.path, then click the @root.full');
  await expect(page).toHaveTitle('AdaAdaAda');
  await page.setContent(\`<ul><li>Bo \${pick('Bo')}</li></ul>\${frame}\`);
  await pb('ensure the "Orders" Frame contains "Ada"');
  expect(await said('click the @root.path')).not.toBe('it held');
  await pb('in the "Orders" Frame, click the @root.path');
  await pb('click the @tab.pick');
  expect(await page.title()).toMatch(/AdaBo$/);
  await pb('ensure exactly 2 Main Lists are visible, and ensure the Page contains "Bo"');
  await page.waitForTimeout(300);
  await page.locator('iframe').evaluate((f: HTMLIFrameElement) => f.contentDocument!.querySelector('ul')!.remove());
  await pb('ensure exactly 1 Main List is visible');
  await pb('ensure the Main List contained "Bo" in the last 20 seconds');
});

test('what no slot of a component takes is in it all the same, now and a moment ago', async ({ page }) => {
  await page.setContent(\`<script>
    customElements.define('x-order', class extends HTMLElement {
      connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<div>' + this.dataset.of + '</div>'; }
    });
  </script><x-order data-of="Ada"><p><b class="late">3 days</b></p></x-order><x-order data-of="Bo"><p><i></i></p></x-order><x-order data-of="Cy"><p><u></u></p></x-order>\`);
  await pb('ensure the "Ada" Order is overdue, and ensure the "Bo" Order is not overdue');
  expect(await said('ensure no Overdue Order exists')).not.toBe('it held');
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelector('.late')!.className = ''; document.querySelector('i')!.className = 'late'; });
  await pb('ensure the "Ada" Order is not overdue, and ensure the "Bo" Order is overdue');
  await pb('ensure the "Ada" Order was overdue in the last 20 seconds');
  await pb('ensure the "Bo" Order was overdue in the last 20 seconds');
  // For a moment alone, with no line to see it.
  const cy = (late: string) => page.evaluate((c) => { document.querySelector('u')!.className = c; }, late);
  await cy('late');
  await page.waitForTimeout(300);
  await cy('');
  await page.waitForTimeout(300);
  await pb('ensure the "Cy" Order is not overdue');
  await pb('ensure the "Cy" Order was overdue in the last 20 seconds');
});

test('one of a type that goes by its place was one while it stood there, though it has gone down since', async ({ page }) => {
  const list = '<ul><li>Ada</li><li>Di</li></ul>';
  for (const html of [list, \`<iframe srcdoc="\${list}"></iframe>\`]) {
    await page.setContent(html);
    await pb('ensure the "Ada" Lead Item is visible');
    await page.waitForTimeout(300);
    const li = page.frames().at(-1)!.locator('ul');
    await li.evaluate((ul) => ul.insertAdjacentHTML('afterbegin', '<li>Cy</li>'));
    await pb('ensure the "Cy" Lead Item is visible, and ensure no "Ada" Lead Item exists, and ensure the "Ada" Item is visible');
    for (const was of ['the Lead Item was "Ada"', 'the "Ada" Lead Item was visible', 'the "Ada" Lead Item existed'])
      await pb(\`ensure \${was} in the last 20 seconds\`);
    for (const never of ['no "Ada" Lead Item was visible', 'the "Di" Lead Item was visible'])
      expect(await said(\`ensure \${never} in the last 20 seconds\`), never).not.toBe('it held');
    await pb('ensure no "Di" Lead Item was visible in the last 20 seconds');
  }
});

test('an attribute for the scripts of a page is not told as missing', async ({ page }) => {
  await page.setContent(\`<ul><li>Ada \${pick('Ada')}</li></ul>\`);
  await pb('ensure the "Pick" Button exists');
  for (const line of ['ensure the "Pick" Button\\'s "onclick" attribute does not exist', 'ensure the "Pick" Button\\'s "onclick" attribute is "x"'])
    expect(await said(line), line).toMatch(/the "onclick" attribute cannot be asked of a page as it is kept/);
});
`;

test('a selector finds what the page wrote, in a plain run', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/written.spec.ts': SPEC,
  });
  const selector = (name: string, query: string) => defineIn(dir, 'named selector', name, { query });
  selector('third.pick', 'css=li:nth-child(3) button');
  selector('third.path', '//ul/*[3]/button');
  selector('second.pick', 'css=x-item:nth-child(2) button');
  selector('second.path', '//x-list/*[2]/button');
  const type = (name: string, css: string) =>
    defineIn(dir, 'element type', name, { css, routes: ['on it'], formsConfirmed: true });
  selector('root.pick', 'css=body > ul:first-child button');
  selector('root.path', '/html/body/ul/li[1]/button');
  selector('root.full', 'xpath3=/html/body/ul/li[1]/button');
  selector('tab.pick', 'css=body > ul:not(iframe *) button');
  type('Main List', 'body > ul');
  type('Lead Item', 'li:first-child');
  type('Order', 'x-order');
  type('Overdue Order', 'x-order:has(p > .late)');
  type('Marked Item', 'style + li');
  type('Listed Item', 'x-list > x-item');
  type('Toggle', '.t');
  type('Lit Toggle', '.t:has(+ input:checked)');
  const state = (name: string, shows: string) =>
    defineIn(dir, 'state', name, { about: 'It is so.', meaning: { shows } });
  state('lit', '.t:has(+ input:checked)');
  state('ringed', '.go:focus-visible');
  state('amid', 'style + li');
  state('on top', 'body > ul > li:first-child');
  state('overdue', 'x-order:has(> p > .late)');
  state('midmost', 'x-list > x-item:nth-child(2)');
  const { passed } = await runTests(dir, {});
  assert.equal(passed, 9);

  defineIn(dir, 'element type', 'Knob', {
    css: '.knob',
    formsConfirmed: true,
    value: 'attribute:onchange',
    members: { act: { read: 'attribute:onclick', about: 'What it does.' } },
  });
  const out = JSON.stringify(await main(['check'], { out: () => {}, cwd: dir, env: {} }));
  assert.match(
    out,
    /its member `act` is read by [^,]*attribute:onclick[^,]*, which is for the page's scripts alone/,
  );
  assert.match(out, /its value is read by [^,]*attribute:onchange/);
});
