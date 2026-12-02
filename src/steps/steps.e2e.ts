import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SITE = `<!doctype html><html><head><title>PB Test Site</title>
<style>body { font: 16px sans-serif; } #spacer { height: 2200px; }</style></head><body>
<h1>Shop</h1>
<form onsubmit="return false" aria-label="Profile">
  <label>Name <input id="name"></label>
  <input placeholder="Email address" id="email">
  <label>Color <select id="color"><option>Red</option><option>Blue</option></select></label>
  <label><input type="checkbox" id="terms"> Terms</label>
  <label><input type="checkbox" id="news" checked> News</label>
  <label>Upload <input type="file" id="upload" onchange="document.getElementById('out').textContent='file: ' + this.files[0].name"></label>
  <label>Search <input id="search" onkeydown="if (event.key === 'Enter') document.getElementById('out').textContent = 'searched: ' + this.value"></label>
  <button type="button" disabled>Locked</button>
  <button type="button" onclick="document.getElementById('out').textContent='saved'">Save</button>
</form>
<p id="out">idle</p>
<p>Total <span id="total" style="color:#c62828">$12.50</span></p>
<table aria-label="Orders">
  <tr><td>A1</td><td><button type="button" onclick="document.getElementById('out').textContent='view A1'">View</button></td></tr>
  <tr><td>B2</td><td><button type="button" onclick="document.getElementById('out').textContent='view B2'">View</button></td></tr>
</table>
<div role="button" tabindex="0" ondblclick="document.getElementById('out').textContent='twice done'">Twice</div>
<button type="button" oncontextmenu="event.preventDefault(); document.getElementById('out').textContent='context menu'">Context</button>
<button type="button" onmouseenter="document.getElementById('tip').hidden=false">Hover me</button>
<span id="tip" hidden>Tooltip shown</span>
<details><summary>More</summary><button type="button" onclick="document.getElementById('out').textContent='gem found'">Hidden gem</button></details>
<button type="button" aria-expanded="false" aria-controls="panel" onclick="this.setAttribute('aria-expanded','true'); document.getElementById('panel').hidden=false">Show panel</button>
<div id="panel" hidden><button type="button" onclick="document.getElementById('out').textContent='panel done'">Panel action</button></div>
<button type="button" onclick="setTimeout(() => document.getElementById('done').remove(), 200)">Finish</button>
<span id="done">Done</span>
<div id="spacer"></div>
<button type="button" onclick="document.getElementById('out').textContent='bottom reached'">Bottom</button>
</body></html>`;

const SPEC = `import { expect } from '@playwright/test';
import { test, pb, data, defineStep, locateQuery, registerCategory } from 'playblocks';

registerCategory('Row Action', { query: 'the "Orders" Table >> role=button AND NOT text=Delete' });

defineStep(/greet "(.+)"/, async ({ page }, who) => {
  await page.evaluate((w) => { document.getElementById('out').textContent = 'hello ' + w; }, who);
});

// pb() acts on the test's page; requesting it in a hook is enough for the whole test.
test.beforeEach(async ({ page }) => {
  void page;
  await pb('navigate to "{{site}}"');
});

test('navigation and page checks', async () => {
  await pb('ensure the title is "PB Test Site"');
  await pb('ensure the title contains "Test"');
  await pb('ensure the URL contains "site.html"');
  await pb('ensure the "Shop" Heading is visible');
  await pb('verify the "Tooltip shown" Text is hidden');
});

test('typing: enter, overwrite, clear, values, keys', async () => {
  await pb('enter "Ava" into the "Name" Textbox');
  await pb('enter " Lee" into the "Name" Textbox');
  await pb('ensure the "Name" Textbox has value "Ava Lee"');
  await pb('overwrite the "Name" Textbox with "Bo"');
  await pb('ensure the "Name" Textbox has value "Bo"');
  await pb('clear the "Name" Textbox');
  await pb('ensure the "Name" Textbox has value ""');
  await pb('enter "a@b.c" into the "Email address" Textbox');
  await pb('ensure the "Email address" Textbox has value "a@b.c"');
  await pb('enter "pens" into the "Search" Textbox');
  await pb('press "Enter" on the "Search" Textbox');
  await pb('ensure the "searched: pens" Text is visible');
  await pb('click the "Name" Textbox');
  await pb('ensure the "Name" Textbox is focused');
  await pb('press "Tab"');
  await pb('ensure the "Email address" Textbox is focused');
});

test('select, check, uncheck', async () => {
  await pb('select "Blue" from the "Color" Dropdown');
  await pb('ensure the "Color" Dropdown has value "Blue"');
  await pb('check the "Terms" Checkbox');
  await pb('uncheck the "News" Checkbox');
  await pb('ensure the "Terms" Checkbox is checked');
  await pb('ensure the "News" Checkbox is unchecked');
  await pb('ensure the checked "Terms" Checkbox is visible');
});

test('ordinals, context, and states', async () => {
  await pb('click the 2nd "View" Button');
  await pb('ensure the "view B2" Text is visible');
  await pb('click the "View" Button near "A1"');
  await pb('ensure the "view A1" Text is visible');
  await pb('click the "View" Button after "B2"');
  await pb('ensure the "view B2" Text is visible');
  await pb('click the last "View" Button in the "Orders" Table');
  await pb('click the "Save" Button in the "Profile" Form');
  await pb('ensure the "saved" Text is visible');
  await pb('ensure the "Locked" Button is disabled');
  await pb('ensure the "Save" Button is enabled');
  await pb('click the Button containing "Sav"');
});

test('queries: AND, OR, NOT, >>, colour, query categories', async ({ page }) => {
  await expect(locateQuery('role=button[name="View"] AND NOT the "Orders" Table >> role=button')).toHaveCount(0);
  await expect(locateQuery('the "Orders" Table >> role=button[name="View"]')).toHaveCount(2);
  await expect(locateQuery('role=button[name="Save"] OR role=button[name="Locked"]')).toHaveCount(2);
  await expect(locateQuery('role=button AND NOT css=[disabled] AND text=Locked')).toHaveCount(0);
  await expect(locateQuery('css=p >> css=span AND fg~#c62828<5')).toHaveCount(1);
  await expect(locateQuery('css=#total AND fg~blue<5')).toHaveCount(0);
  await pb('click the 2nd "View" Row Action');
  await pb('ensure the "view B2" Text is visible');
  void page;
});

test('mouse: double click, right click, hover', async () => {
  await pb('double click the "Twice" Button');
  await pb('ensure the "twice done" Text is visible');
  await pb('right click the "Context" Button');
  await pb('ensure the "context menu" Text is visible');
  await pb('hover over the "Hover me" Button');
  await pb('ensure the "Tooltip shown" Text is visible');
});

test('collapsed content is revealed before acting', async () => {
  await pb('click the "Hidden gem" Button');
  await pb('ensure the "gem found" Text is visible');
  await pb('click the "Panel action" Button');
  await pb('ensure the "panel done" Text is visible');
});

test('scrolling', async ({ page }) => {
  await pb('scroll to the "Bottom" Button');
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  await pb('click the "Bottom" Button');
  await pb('scroll up by 5000');
  await pb('scroll down by 200');
  await pb('ensure the "bottom reached" Text is visible');
});

test('attach and wait', async () => {
  await pb('attach "{{upload}}" to the "Upload" Button');
  await pb('ensure the "file: note.txt" Text is visible');
  await pb('click the "Finish" Button');
  await pb('wait for the "Done" Text to disappear');
  await pb('wait 0.1 seconds');
  await pb('wait for the "Shop" Heading');
});

test('save, templates, chains, it, and custom steps', async () => {
  const total = await pb('save the "$12.50" Text as "total"');
  expect(total).toBe('$12.50');
  expect(data.get('total')).toBe('$12.50');
  await pb('enter "{{total}}" into the "Name" Textbox');
  await pb('ensure the "Name" Textbox has value "$12.50"');
  await pb('save "Ada" as "who"');
  await pb('click the "Name" Textbox, then clear it and enter "{{who}}" into it');
  await pb('ensure the "Name" Textbox has value "Ada"');
  await pb('greet "{{who}}"');
  await pb('ensure the "hello Ada" Text is visible');
});
`;

const PLAIN = `import { test, expect } from '@playwright/test';
import { pb, usePage } from 'playblocks';

test('plain Playwright test using pb with an explicit page', async ({ page }) => {
  await page.goto(process.env.PB_SITE!);
  await pb('click the "Save" Button', { page });
  usePage(page);
  await pb('ensure the "saved" Text is visible');
});
`;

test('the built-in vocabulary passes in human mode and full mode', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'site.html': SITE,
    'note.txt': 'hello',
    'setup.ts': `import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { runData } from 'playblocks';
export default async () => {
  runData.set('site', pathToFileURL(join(import.meta.dirname, 'site.html')).href);
  runData.set('upload', join(import.meta.dirname, 'note.txt'));
  process.env.PB_SITE = pathToFileURL(join(import.meta.dirname, 'site.html')).href;
};
`,
    'playwright.config.ts': `import { defineConfig } from 'playblocks';
export default defineConfig({
  globalSetup: './setup.ts',
  projects: [
    { name: 'human', use: { playblocksMode: 'human' } },
    { name: 'full', use: { playblocksMode: 'full' } },
  ],
});
`,
    'steps.spec.ts': SPEC,
    'plain.spec.ts': PLAIN,
  });
  const s = await runTests(dir, {});
  assert.equal(s.failed, 0);
  assert.equal(s.passed, 22);
  // Reports show the sentence as the step title, and records keep each plan.
  const results = join(dir, 'playblocks-results');
  const launch = readdirSync(results)[0];
  const rec = readdirSync(join(results, launch)).find((d) => d.startsWith('save-templates'))!;
  const r = JSON.parse(readFileSync(join(results, launch, rec, 'record.json'), 'utf8'));
  assert.ok(r.steps.some((st: { title: string }) => st.title === 'save the "$12.50" Text as "total"'));
  // Steps carry stable keys, and a project step names the definition that ran it.
  type St = { title: string; id?: string; def?: string; file?: string };
  const greet = r.steps.find((st: St) => st.title === 'greet "{{who}}"') as St;
  assert.match(greet.id!, /^steps\.spec\.ts:\d+:[0-9a-f]{12}$/);
  assert.match(greet.def!, /^[0-9a-f]{12}$/);
  assert.ok(r.steps.every((st: St) => st.title === 'greet "{{who}}"' || !st.def));
  assert.ok(
    r.events.some(
      (e: { type: string; sentence: string }) =>
        e.type === 'plan' && e.sentence.startsWith('click the "Name" Textbox, then'),
    ),
  );
});
