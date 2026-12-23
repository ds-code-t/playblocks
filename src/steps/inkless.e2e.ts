// Words in no colour are words nobody sees: a grey bar that stands for a text while it loads, a button that shows
// a spinner in place of its words. No check, wait or action counts them, on a page, on a live session and in a check
// of the past alike; what draws the letters another way (a gradient in their shape, their line) is seen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

/** What takes a text's colour away, and what leaves it seen. */
const NONE = {
  transparent: 'color: transparent',
  'by its fill': '-webkit-text-fill-color: transparent',
  'next to none': 'color: rgba(0, 0, 0, 0.03)',
  'written another way': 'color: oklch(0.5 0.1 200 / 0)',
  faded: 'opacity: 0.03',
  'a line in no colour': 'color: transparent; -webkit-text-stroke: 1px transparent',
  'a shadow thrown off the page': 'color: transparent; text-shadow: -9999px 0 #000',
  'a clear gradient':
    'background: linear-gradient(transparent, rgba(0, 0, 0, 0.02)); background-clip: text; color: transparent',
  'a gradient not rolled out':
    'background: linear-gradient(navy, teal) 0 0 / 0 100% no-repeat; background-clip: text; color: transparent',
};
const SEEN = {
  plain: '',
  'a gradient in their shape':
    'background: linear-gradient(90deg, navy, teal); background-clip: text; color: transparent',
  'a dark ground in their shape': 'background: #000; background-clip: text; color: transparent',
  'their line': 'color: transparent; -webkit-text-stroke: 1px #000',
  'their shadow': 'color: transparent; text-shadow: 0 0 2px #000',
  weak: 'color: rgba(0, 0, 0, 0.3)',
  'white with a dark line': 'color: #fff; -webkit-text-stroke: 1px #000',
  'white with a dark shadow': 'color: #fff; text-shadow: 0 0 2px #000',
};
const pageOf = (css: string) => `<!doctype html><script>const log = [];</script>
<p style="${css}">Clear words</p><h2><span style="${css}">Cart</span></h2>
<table aria-label="Orders"><tr><td><span style="${css}">Ada</span></td><td>Open</td></tr></table>
<button onclick="log.push('Save')"><svg width="10" height="10"><circle r="5" cx="5" cy="5" fill="blue"/></svg><span style="${css}">Save</span></button>
<label style="${css}" for="n">Name</label><input id="n"><p>All <span style="${css}">of</span> it</p>`;

/** Lines that hold where the words are seen, and their opposite where they are not. */
const THINGS = [
  'the "Clear words" Text',
  'the "Cart" Heading',
  'the "Ada" Cell',
  'the Row containing "Ada"',
  'the "Save" Button',
  'the "Name" Textbox',
  'the "All of it" Text',
];

for (const how of ['page', 'session'] as const)
  test(`words in no colour are seen by no step, and those drawn another way are (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const holds = async (line: string): Promise<boolean> => {
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      return withScope('test', 'inkless', async () =>
        (how === 'page'
          ? runSentence(page, line, { timeout: 150 })
          : runOnDriver(host, line, { timeout: 150 })
        ).then(
          () => true,
          () => false,
        ),
      );
    };
    const wrong: string[] = [];
    const must = async (on: string, line: string, want: boolean) => {
      if ((await holds(line)) !== want) wrong.push(`${on}: ${line} ${want ? 'fails' : 'holds'}`);
    };
    for (const [seen, ways] of [
      [true, SEEN],
      [false, NONE],
    ] as const)
      for (const [name, css] of Object.entries(ways)) {
        await page.goto('about:blank');
        await page.setContent(pageOf(css));
        for (const thing of THINGS) {
          await must(name, `ensure ${thing} is visible`, seen);
          await must(name, `ensure ${thing} is not visible`, !seen);
        }
        await must(name, 'ensure the 1st Row contains "Ada"', seen);
        await must(name, 'ensure the 1st Row contains "Open"', true);
        await must(name, 'ensure the 1st Heading text is "Cart"', seen);
        await must(name, 'click the "Save" Button', seen);
        // The button is there all the same, by what else it shows.
        await must(name, 'ensure the Button is visible', true);
        assert.deepEqual(await page.evaluate('log'), seen ? ['Save'] : [], name);
      }
    // What waits for a name waits until it is there to read.
    await page.goto('about:blank');
    await page.setContent(`${pageOf(NONE.transparent)}<script>
      setTimeout(() => { for (const e of document.querySelectorAll('[style]')) e.removeAttribute('style'); }, 600);</script>`);
    const t0 = Date.now();
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    await withScope('test', 'inkless', () =>
      how === 'page'
        ? runSentence(page, 'click the "Save" Button', { timeout: 5000 })
        : runOnDriver(host, 'click the "Save" Button', { timeout: 5000 }),
    );
    assert.ok(Date.now() - t0 > 300, 'it was pressed while nothing said Save');
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });

test('a check of the past counts no words in no colour, and those that took one', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'shop.spec.ts': `import { pb, test, expect } from 'playblocks';
const html = \`<style>.bar { color: transparent; background: #ddd } .head { background: linear-gradient(navy, teal); background-clip: text; color: transparent }</style>
<p class="bar" id="who">Ada Lane</p><p class="bar" id="never">Nobody read it</p><h2 class="head" id="orders">Orders</h2><button onclick="setTimeout(() => { who.className = ''; }, 50); setTimeout(() => { who.className = 'bar'; orders.remove(); }, 700)">Show</button>\`;
test('then', async ({ page }) => {
  await page.setContent(html);
  await pb('click the "Show" Button, then wait for 1 second');
  await pb('ensure the "Ada Lane" Text is not visible');
  await pb('ensure the "Ada Lane" Text was visible in the last 20 seconds');
  await pb('ensure the "Orders" Text was visible in the last 20 seconds');
  await pb('ensure the "Nobody read it" Text was not visible in the last 20 seconds');
  await expect(pb('ensure the "Nobody read it" Text was visible in the last 20 seconds', { timeout: 500 })).rejects.toThrow();
});
// What is pressed is named by the words a person reads on it, whether they stand right on it or in something in it.
const controls = (words) => \`<style>.bar, .bar * { color: transparent }</style>
<button class="bar">\${words('Save')}</button> <a href="#x" class="bar">\${words('Terms')}</a>
<div role="tablist"><div role="tab" class="bar">\${words('Details')}</div></div>
<input type="submit" class="bar" value="Pay"> <label class="bar" for="n">\${words('Name')}</label><input id="n">
<label class="bar"><input type="checkbox"> \${words('Agree')}</label>
<button onclick="const all = document.querySelectorAll('.bar'); for (const e of all) e.className = ''; setTimeout(() => { for (const e of all) e.className = 'bar'; }, 600)">Show</button>
<button>Other</button>\`;
const THINGS = ['"Save" Button', '"Pay" Button', '"Save" Text', '"Terms" Link', '"Details" Tab', '"Name" Textbox', '"Agree" Checkbox'];
for (const [how, words] of Object.entries({ right: (w) => w, inside: (w) => '<span>' + w + '</span>' }))
  for (const press of ['Other', 'Show'])
    test(press + ' ' + how, async ({ page }) => {
      await page.setContent(controls(words));
      await pb('click the "' + press + '" Button, then wait for 1 second');
      const wrong = [];
      const holds = (line) => pb(line, { timeout: 300 }).then(() => true, () => false);
      for (const thing of THINGS)
        for (const [was, want] of [['was', press === 'Show'], ['was not', press === 'Other']]) {
          const line = 'ensure the ' + thing + ' ' + was + ' visible in the last 20 seconds';
          if ((await holds(line)) !== want) wrong.push(line);
        }
      expect(wrong).toEqual([]);
    });
`,
  });
  const r = await runTests(dir, {}, process.env);
  assert.equal(r.passed, 5, JSON.stringify(r));
});
