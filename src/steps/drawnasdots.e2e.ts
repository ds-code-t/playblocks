// What a style draws as dots (`-webkit-text-security`), as card, PIN and code fields do in place of a password
// box: nobody reads what stands there, so it is the words of no Text, on a page, on a session and in the past, and
// what a field so drawn holds is a secret, whatever its page calls it. The line that asks what it holds is answered.
// And what a text area began with, which shows as its value alone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { RECIPES } from '../snapshot/index.ts';
import { addSecret } from '../template/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const DOTS = `<!doctype html><meta charset="utf-8"><title>Kiosk</title><style>
  .dots { -webkit-text-security: disc; } .round { -webkit-text-security: circle; } .square { -webkit-text-security: square; }
  .told::after { content: "kestrel"; -webkit-text-security: disc; } i { font-style: normal; }
</style>
<label>Member <input id="member" class="dots" value="kestrel 71" placeholder="As on your card"></label>
<label>Reason <textarea class="round">kestrel nest</textarea></label>
<label>Name <input value="Ada"></label>
<p id="number" class="square">kestrel <i style="-webkit-text-security: none">ends in 4242</i></p>
<p class="dots">finch</p><p class="told">Told </p>
<label>Empty <input class="dots" placeholder="Four digits"></label>
<label>Notes <textarea>plover egg</textarea></label>`;

test('what stands as dots is read by nobody, and a line that asks what the field holds is answered', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  // A secret known by then stands there as dots too: nothing of it is left to mask.
  addSecret('finch');
  const wrong: string[] = [];
  for (const [holds, fails] of [
    ['ensure no Text contains "kestrel"', 'ensure any Text contains "kestrel"'],
    ['ensure every Text does not contain "kestrel"', 'click the "kestrel 71" Text'],
    ['ensure no Text contains "finch"', 'ensure any Text contains "finch"'],
    ['ensure no "kestrel" Match in the Page exists', 'ensure the Page contains "kestrel"'],
    ['ensure any Text contains "ends in 4242"', 'ensure no Text contains "4242"'],
    // What it holds, and what it asks for while it is empty.
    ['ensure the "Member" Textbox is "kestrel 71"', 'ensure the "Member" Textbox is ""'],
    ['ensure the Textbox containing "nest" is visible', 'ensure no Textbox contains "nest"'],
    ['ensure the "Four digits" Text is visible', 'ensure the "As on your card" Text is visible'],
    [
      'enter "wren 9" into the "Empty" Textbox, then ensure it is "wren 9", then ensure no Text contains "wren"',
      'enter "wren 9" into the "Empty" Textbox, then ensure any Text contains "wren"',
    ],
    // A text area shows what is typed in it, and what it began with no more.
    ['ensure any Text is "plover egg"', 'ensure the "Notes plover egg" Text is visible'],
    [
      'set the "Notes" Textbox to "dunlin", then ensure no Text contains "plover"',
      'set the "Notes" Textbox to "dunlin", then ensure any Text contains "plover"',
    ],
  ] as const)
    for (const way of ['page', 'session'])
      await withScope('test', way, async () => {
        const run = async (line: string) => {
          await page.setContent(DOTS);
          if (way === 'page') return runSentence(page, line, { timeout: 300 });
          return runOnDriver(driverHost(new BrowserDriver(page), process.cwd()), line, { timeout: 300 });
        };
        await run(holds).catch((e) => wrong.push(`${way}, ${holds} failed: ${(e as Error).message}`));
        await run(fails).then(
          () => wrong.push(`${way}, ${fails} did not fail`),
          () => {},
        );
      });
  assert.deepEqual(wrong, []);
  // The reader in the page, where nothing outside it can read, says the same.
  await page.setContent(DOTS);
  const dots = async (base?: 'walker') => {
    const { html } = await new BrowserDriver(page).snapshot({ ...RECIPES.step, ...(base ? { base } : {}) });
    return html.match(/[•◦■]{3,}|data-pb-dots="1"|kestrel/g);
  };
  assert.deepEqual(await dots(), [
    'data-pb-dots="1"',
    'data-pb-dots="1"',
    '■■■■■■■■',
    '•••••',
    '•••••••',
    'data-pb-dots="1"',
  ]);
  assert.deepEqual(await dots('walker'), await dots());
});

test('in the past too, by the style of that moment, and no file of the run holds what stood as dots in a field', async (t) => {
  const kiosk = `${DOTS}
<button onclick="const { classList: of } = document.body; of.add('off'); setTimeout(() => of.remove('off'), 400)">Peek</button><style>.off #number { -webkit-text-security: none; }</style>
<button onclick="late.className = 'dots'">Cover</button><p id="late">sparrow 5</p>
<button onclick="gone.remove()">Leave</button><p id="gone" class="dots">bittern 8</p>
<label>API key <textarea>avocet-4 nest</textarea></label>
<button onclick="more.innerHTML = '<label>Auth token <textarea>grebe' + '-4 nest</textarea></label>'">More</button><div id="more"></div>`;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { expect, pb, profile, test } from 'playblocks';
const LAST = ' in the last 20 seconds';
test('past', async ({ page }) => {
  profile({ timeline: 'dense' });
  await page.route('https://kiosk.test/**', (r) => r.fulfill({ contentType: 'text/html', body: ${JSON.stringify(kiosk)} }));
  await page.goto('https://kiosk.test/');
  await pb('click the "Leave" Button');
  await pb('ensure no Text contained "bittern"' + LAST);
  await pb('ensure no Text contained "kestrel"' + LAST);
  await expect(pb('ensure any Text contained "bittern"' + LAST, { timeout: 300 })).rejects.toThrow(/looked back/);
  // A class of what is round it shows the words for a moment, and one of its own covers others.
  await pb('click the "Peek" Button');
  await pb('ensure any Text contained "kestrel ends in 4242"' + LAST);
  await pb('click the "Cover" Button');
  await pb('ensure no Text contains "sparrow"');
  await pb('ensure any Text contained "sparrow 5"' + LAST);
  await pb('ensure the "Member" Textbox is "kestrel 71"');
  await pb('click the "More" Button');
  await pb('ensure the "Auth token" Textbox is visible');
  await pb('click the "Gone" Button', { timeout: 300 });
});
`,
  });
  await assert.rejects(runTests(dir, {}), /Gone/);
  const files = filesLeft(dir).filter(([p]) => !p.endsWith('spec.ts'));
  // What the log says went is told as it stood there.
  const logs = files.filter(([p]) => p.endsWith('log.jsonl'));
  assert.deepEqual(standsIn(logs, /bittern 8/g), []);
  assert.ok(logs.some(([, text]) => /"k":"delta".*"text":"•{9}"/.test(text)));
  assert.deepEqual(
    standsIn(
      files.filter(([p]) => !/^test-results.*error-context\.md$/.test(p)),
      /kestrel (?:71|nest)|avocet|grebe-/g,
    ),
    [],
  );
});
