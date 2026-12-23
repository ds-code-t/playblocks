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
  type('Marked Item', 'style + li');
  type('Listed Item', 'x-list > x-item');
  type('Toggle', '.t');
  type('Lit Toggle', '.t:has(+ input:checked)');
  const state = (name: string, shows: string) =>
    defineIn(dir, 'state', name, { about: 'It is so.', meaning: { shows } });
  state('lit', '.t:has(+ input:checked)');
  state('ringed', '.go:focus-visible');
  state('amid', 'style + li');
  state('midmost', 'x-list > x-item:nth-child(2)');
  const { passed } = await runTests(dir, {});
  assert.equal(passed, 6);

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
