// Words a style draws in capitals (`text-transform`, on most Material buttons): a person reads
// PAY NOW where the markup says `pay now`, so a step names, compares and saves PAY NOW.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PAGE = `<style>
  .up { text-transform: uppercase } .cap { text-transform: capitalize }
  .first::first-letter { text-transform: uppercase; font-size: 30px }
  .lead { width: 200px; font: 16px monospace } .lead::first-line { text-transform: uppercase }
  .town::placeholder { text-transform: uppercase } .low { text-transform: lowercase }
</style>
<button class="up" onclick="said.textContent = 'paid'">pay now</button>
<button class="cap">send the order</button>
<input type="submit" class="up" value="place order" onclick="said.textContent = 'placed'; return false">
<a href="#more" class="up">read more</a>
<h2 class="up">your basket</h2>
<label class="up">full name <input id="full"></label>
<input class="up" id="find" placeholder="find a shop"> <input class="town" placeholder="find a town">
<textarea class="low" placeholder="ANY NOTES"></textarea>
<p class="up">shipping address</p>
<p class="first">hello there</p>
<p class="lead">once upon a time there was a queen</p>
<label>Colour <select class="up"><option>red</option><option>navy blue</option></select></label>
<table><tr><th class="up">state</th><th>Amount</th></tr>
<tr><td class="up">new orders</td><td>12</td></tr><tr><td class="up">old orders</td><td>7</td></tr></table>
<button onclick="toast.hidden = false; setTimeout(() => { toast.hidden = true }, 300)">Tell</button>
<div id="toast" role="status" class="up" hidden>saved for later</div>
<p id="said"></p>`;

/** Lines that hold on the page, each run alone. */
const HOLD = [
  'click the "PAY NOW" Button, then ensure the "paid" Text is visible',
  'ensure the "Send The Order" Button is visible',
  'click the "PLACE ORDER" Button, then ensure the "placed" Text is visible',
  'ensure the "READ MORE" Link is visible',
  'ensure the "YOUR BASKET" Heading is visible',
  'enter "Ada" into the "FULL NAME" Textbox, then ensure the "FULL NAME" Textbox is "Ada"',
  'ensure the "PLACE ORDER" Button is "PLACE ORDER", then save the "PLACE ORDER" Button text as "t", then click the "{{t}}" Button',
  'enter "Oslo" into the "FIND A TOWN" Textbox, then enter "none" into the "any notes" Textarea',
  'enter "Oslo" into the "FIND A SHOP" Textbox, then ensure the "FIND A SHOP" Textbox is "Oslo"',
  'ensure the "SHIPPING ADDRESS" Text is visible',
  'ensure the "Hello there" Text is visible',
  'ensure the "ONCE UPON A TIME there was a queen" Text is visible',
  'click the Cell containing "NEW ORDERS"',
  'ensure the 1st "STATE" Cell is "NEW ORDERS"',
  'save the 1st Cell as "c", then ensure "{{c}}" is "NEW ORDERS", then ensure the 1st Cell is "{{c}}"',
  'save the 1st Cell text as "t", then ensure "{{t}}" is "NEW ORDERS"',
  'select "NAVY BLUE" from the "Colour" Dropdown, then ensure the "Colour" Dropdown is "NAVY BLUE"',
  'save the "Colour" Dropdown as "c", then ensure "{{c}}" is "RED", then ensure the "Colour" Dropdown is "{{c}}"',
  'click the "Tell" Button, then wait for 1 second, then ensure the "SAVED FOR LATER" Text was visible',
];
/** Lines that name what the markup says and no person sees. */
const REFUSED = [
  'click the "pay now" Button',
  'click the "place order" Button',
  'ensure the "shipping address" Text is visible',
  'ensure the "once upon a time there was a queen" Text is visible',
  'click the Cell containing "new orders"',
  'enter "Oslo" into the "find a town" Textbox',
  'select "navy blue" from the "Colour" Dropdown',
];

test('words a style draws in capitals are named, compared and saved as a person reads them', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'capitals.spec.ts': `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
const quick = { timeout: 1500 };
for (const line of ${JSON.stringify(HOLD)})
  test(line, async ({ page }) => {
    await page.setContent(${JSON.stringify(PAGE)});
    await pb(line, quick);
  });
for (const line of ${JSON.stringify(REFUSED)})
  test('refused: ' + line, async ({ page }) => {
    await page.setContent(${JSON.stringify(PAGE)});
    await expect(pb(line, quick)).rejects.toThrow();
  });
`,
  });
  await runTests(dir, {});
});

test('a masked value a style draws in capitals stands in no file of the run', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'secret.spec.ts': `import { pb, test } from 'playblocks';
test('echo', async ({ page }) => {
  await page.setContent(${JSON.stringify(`<style>.up { text-transform: uppercase }</style>
<label>Card <input oninput="echo.textContent = said.textContent = value; cut.innerHTML = value.replace('el', 'e<b>l</b>')"></label>
<p class="up" id="echo">nothing</p><table><tr><td class="up" id="said"></td><td>now</td></tr></table>
<p class="up" id="cut"></p><button class="up">pay</button>`)});
  await pb('enter "{{secret:CARD}}" into the "Card" Textbox');
  await pb('click the "PAY" Button');
  await pb('ensure the 1st Cell is "other"', { timeout: 500 });
});
`,
  });
  const run = runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: 'kestrel-moon' });
  await assert.rejects(run, (e: Error) => {
    assert.match(e.message, /\*{6}/);
    assert.doesNotMatch(e.message, /kestrel/i);
    return true;
  });
  const files = filesLeft(dir);
  assert.ok(
    files.some(([p, text]) => p.endsWith('.gz') && text.includes('PAY')),
    'the kept pages hold the text as drawn',
  );
  assert.deepEqual(
    files.filter(([, text]) => /kestrel/i.test(text)).map(([p]) => p),
    [],
  );
});
