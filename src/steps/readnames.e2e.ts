// What calls a thing is what a person reads of it, on a page and on a live session alike: a prompt that a style
// fades out or draws in no colour names no field, a label of a box names each field in it that has none of its own,
// words for a screen reader alone show on no button, and a list has the options it shows.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
});
after(async () => {
  clearLooseFlags();
  await browser?.close();
});

/** A line that holds, or passes; one that does not, by what it says. */
type Lines = [line: string, says?: RegExp][];

const both = (name: string, html: string, lines: Lines) => {
  for (const how of ['page', 'session'] as const)
    test(`${name} (${how})`, async () => {
      const wrong: string[] = [];
      for (const [line, says] of lines) {
        await page.goto('about:blank');
        await page.setContent(html);
        const host = driverHost(new BrowserDriver(page), process.cwd(), page);
        const said = await withScope('test', 'read names', async () => {
          let failed = '';
          for (const one of line.split(' ; '))
            await (how === 'page'
              ? runSentence(page, one, { timeout: 400 })
              : runOnDriver(host, one, { timeout: 400 })
            ).catch((e: Error) => (failed = e.message));
          return failed;
        });
        if (says ? !says.test(said) : said) wrong.push(`${line}: ${said || 'passes'}`);
      }
      assert.deepEqual(wrong, []);
    });
};

const UNSEEN = /not visible|is called|nothing matches/;
const TWO = /2 elements match/;

both(
  'a prompt that nobody sees names no field, and one a later rule shows again does',
  `<style>
    .none::placeholder { color: transparent } .shown.none::placeholder { color: gray }
    .fill::placeholder { -webkit-text-fill-color: rgba(0, 0, 0, 0) } .faded::placeholder { opacity: 0 }
    .hidden::placeholder { visibility: hidden } .part { &::placeholder { @media (width > 1px) { color: #0000 } } }
    .floats { position: relative } .floats label { position: absolute; left: 4px }
    .floats input:not(:focus)::placeholder { color: transparent } .floats input:focus + label { top: -1em }
    .all { opacity: 0 } input, textarea { display: block; margin: 6px }
  </style>
  <input class="none" placeholder="One"><input class="shown none" placeholder="Two">
  <input class="fill" placeholder="Three"><input class="faded" placeholder="Four">
  <input class="hidden" placeholder="Five"><textarea class="part" placeholder="Six"></textarea>
  <div class="floats"><input id="mail" placeholder="ada@shop.test"><label for="mail">Email</label></div>
  <iframe srcdoc="<style>.none::placeholder { color: transparent }</style><input class='none' placeholder='Eight'><input placeholder='Nine'>"></iframe>
  <div id="host"></div><script>
    document.getElementById('host').attachShadow({ mode: 'open' }).innerHTML =
      '<style>.none::placeholder { color: transparent }</style><input class="none" placeholder="Ten"><input placeholder="Eleven">';
  </script>`,
  [
    ...['One', 'Three', 'Four', 'Five', 'Eight', 'Ten', 'ada@shop.test'].map((name): [string, RegExp] => [
      `ensure the "${name}" Textbox is visible`,
      UNSEEN,
    ]),
    ['ensure the "Six" Textarea is visible', UNSEEN],
    ...['Two', 'Nine', 'Eleven', 'Email'].map((name): [string] => [
      `ensure the "${name}" Textbox is visible`,
    ]),
    ['enter "x" into the "One" Textbox', UNSEEN],
    // The label moves away as the field is pressed, and the prompt shows.
    ['click the "Email" Textbox ; ensure the "ada@shop.test" Textbox is visible'],
  ],
);

const BOX = (inner: string) => `<label for="b">Volume</label><div id="b" style="padding: 8px">${inner}</div>`;
both(
  'a label of a box is asked which field, where several in it have none of their own',
  BOX('<input placeholder="Min"> <input placeholder="Max"> <input type="range"><input type="range">'),
  [
    ['enter "x" into the "Volume" Textbox', TWO],
    ['set the "Volume" Slider to "20"', TWO],
    ['ensure exactly 2 "Volume" Textboxes are visible'],
    ['enter "x" into the 2nd "Volume" Textbox ; ensure the "Max" Textbox is "x"'],
  ],
);
both(
  'a field in it with a label of its own answers to that alone',
  BOX('<label>Own <input></label> <div role="slider" tabindex="0" style="width: 90px; height: 20px"></div>'),
  [
    ['enter "x" into the "Volume" Textbox', UNSEEN],
    ['enter "x" into the "Own" Textbox ; ensure the "Own" Textbox is "x"'],
    ['ensure the "Volume" Slider is visible'],
  ],
);

const HEAD = 'color: transparent; background: linear-gradient(navy, teal); background-clip: text';
both(
  'letters in the colour of the page in every way are not seen, nor is a part of a gradient that stands apart from it',
  `<style>b { font-size: 24px } h2 { ${HEAD} }</style>
    <p><b style="color: #fff; -webkit-text-stroke: 1px #fff; text-shadow: 0 0 3px #fff">White</b></p>
    <p><b style="color: transparent; background: linear-gradient(#fff, #fff); background-clip: text">Blank</b></p>
    <p style="background: navy"><b style="color: transparent; text-shadow: 0 0 1px #fff">Lit</b></p>
    <h2>Big <span style="position: relative">plain</span> <span style="display: inline-block; transform: rotate(4deg)">turned</span>
      <span style="position: absolute; left: 300px">aside</span></h2>
    <h2 style="position: absolute; transform: rotate(1deg)">Whole</h2>`,
  [
    ...['White', 'Blank', 'turned', 'aside'].map((name): [string, RegExp] => [
      `ensure the "${name}" Text is visible`,
      UNSEEN,
    ]),
    ...['Lit', 'plain', 'Whole'].map((name): [string] => [`ensure the "${name}" Text is visible`]),
  ],
);

const AWAY = {
  clipped: 'position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)',
  'cut by a path': 'position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%)',
  'of one pixel': 'position: absolute; width: 1px; height: 1px; overflow: hidden',
};
const ICON = '<svg width="16" height="16"><rect width="16" height="16"/></svg>';
for (const [how, css] of Object.entries(AWAY))
  both(
    `a button with words for a screen reader alone shows none (${how})`,
    `<style>.away { ${css} }</style><button>${ICON}<span class="away">Open menu</span></button>
      <button>Delete<span class="away"> order 5</span></button><p>Read <span class="away">aloud</span></p>`,
    [
      ['ensure the "Open menu" Text is visible', UNSEEN],
      ['ensure the "aloud" Text is visible', UNSEEN],
      ['click the "Open menu" Button', UNSEEN],
      ['click the "Open menu" Icon Button'],
      ['click the "Delete" Button'],
      ['click the "Delete" Icon Button', UNSEEN],
    ],
  );

both(
  'what a person reads of a name finds its thing, whatever stands in it for a screen reader',
  `<style>.away { ${AWAY.clipped} }</style>
    <button>Mail <span class="badge">4<span class="away">unread messages</span></span></button>
    <input type="checkbox" id="t"><label for="t">I agree to the <a href="#">terms<span class="away"> of use</span></a></label>
    <label for="e">Email <span aria-hidden="true">*</span><span class="away"> (required)</span></label><input id="e">
    <table><tr><td id="row">Bread</td><td id="qty">Qty</td><td><input aria-labelledby="row qty"></td></tr></table>`,
  [
    ['click the "Mail 4" Button'],
    ['ensure the "Mail 4" Button\'s label is "Mail 4"'],
    ['click the Button whose name is "Mail 4"'],
    ['click the "I agree to the terms" Checkbox'],
    ['ensure the "Email *" Textbox\'s label is "Email *"'],
    ['enter "2" into the "Bread Qty" Textbox'],
    ['click the "unread messages" Button', UNSEEN],
  ],
);

both(
  'a list has the options it shows',
  `<p id="at"></p><label>Size <select onchange="at.textContent = 'option ' + this.selectedIndex"><option>S</option><option hidden>XS</option><option style="display: none">XXS</option>
    <option hidden>L</option><optgroup label="Old" hidden><option>M</option></optgroup><option>L</option></select></label>`,
  [
    ['select "XS" from the "Size" Dropdown', /no option "XS"/],
    ['set the "Size" Dropdown to "XXS"', /no option "XXS"/],
    ['select "M" from the "Size" Dropdown', /no option "M"/],
    // The one that shows, not the hidden one in front of it.
    ['select "L" from the "Size" Dropdown ; ensure the "option 5" Text is visible'],
  ],
);

both(
  'what a drop-down shows as chips are several things chosen',
  `<label id="a">Ports</label><div role="combobox" aria-labelledby="a" tabindex="0">
      <div class="chips"><div class="chip"><span>Cork</span></div><div class="chip"><span>Bari</span></div></div></div>
    <label id="c">City</label><div role="combobox" aria-labelledby="c" tabindex="0"><b class="of">Cork</b> <i>Ireland</i></div>`,
  [['ensure the "Ports" Dropdown is "Cork, Bari"'], ['ensure the "City" Dropdown is "Cork Ireland"']],
);

test('under the hood an option the page hides is chosen', async () => {
  await page.setContent('<label>Size <select><option>S</option><option hidden>XS</option></select></label>');
  await withScope('test', 'read names', () =>
    runSentence(page, 'under the hood, select "XS" from the "Size" Dropdown', { timeout: 400 }),
  );
  assert.equal(await page.locator('select').inputValue(), 'XS');
});

test('a check of the past asks for a prompt that was seen', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'shop.spec.ts': `import { pb, test, expect } from 'playblocks';
const html = \`<style>.wait::placeholder { color: transparent } .off::placeholder { opacity: 0 }</style>
<input id="a" class="wait" placeholder="Ada"><input class="off" placeholder="Bo">
<b style="color: transparent; -webkit-text-stroke: 1px transparent">Lined</b>
<button onclick="setTimeout(() => { a.className = ''; }, 50); setTimeout(() => { a.className = 'wait'; }, 700)">Show</button>\`;
test('then', async ({ page }) => {
  await page.setContent(html);
  await pb('click the "Show" Button, then wait for 1 second');
  await pb('ensure the "Ada" Textbox is not visible');
  await pb('ensure the "Ada" Textbox was visible in the last 20 seconds');
  for (const never of ['the "Bo" Textbox', 'the "Lined" Text'])
    await expect(pb('ensure ' + never + ' was visible in the last 20 seconds', { timeout: 500 })).rejects.toThrow();
});
`,
  });
  const r = await runTests(dir, {}, process.env);
  assert.equal(r.passed, 1, JSON.stringify(r));
});
