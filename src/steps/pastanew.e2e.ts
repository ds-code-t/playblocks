// A check of the past asks of a thing that is held which element it was then: a page that draws its list anew
// has another in its place by now, and where nothing tells which it was the check says so. What a rule shows
// that a script writes was seen, and what is said after `it` is asked of the page as it stood.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2 });\n";

/** A team whose table and notes are drawn anew with each change, and a list that is written in place. */
const TEAM = `<!doctype html><title>Team</title>
<table aria-label="Team"><tbody id="team"></tbody></table><ul id="notes" aria-label="Notes"></ul>
<ul aria-label="Kept"><li>Ann: Idle</li><li id="kept">Bob: Idle</li></ul><div id="bar"><button>Save</button></div>
<script>
let rows = [['Ann', 'Idle'], ['Bob', 'Idle'], ['Cid', 'Idle']];
function draw() {
  team.innerHTML = rows.map(([a, b, id]) => '<tr' + (id ? ' data-id="' + id + '"' : '') + '><td>' + a + '</td><td>' + b + '</td></tr>').join('');
  notes.innerHTML = rows.map(([a, b]) => '<li>' + a + ': ' + b + '</li>').join('');
}
draw();
</script>`;

/** Texts that only a rule shows, which a script writes, gives to the page or switches on. */
const RULES = `<!doctype html><title>Rules</title><style id="own">.ruled, .given, .rewritten, .switched { display: none }</style>
<style id="off">.switched { display: block !important }</style>
<p class="ruled">By a rule</p><p class="given">By a sheet</p><p class="rewritten">By one rewritten</p><p class="switched">By one switched on</p>
<div id="host"></div><p class="ruled never">Never shown</p>
<script>
off.sheet.disabled = true;
const sheet = (text) => { const s = new CSSStyleSheet(); s.replaceSync(text); return s; };
const spare = sheet('.none { color: red }');
document.adoptedStyleSheets = [spare];
host.attachShadow({ mode: 'open' }).innerHTML = '<style>p { display: none }</style><p>In a root</p>';
const FOR = 600;
const ways = {
  Rule() { const i = own.sheet.insertRule('.ruled:not(.never) { display: block }', own.sheet.cssRules.length); setTimeout(() => own.sheet.deleteRule(i), FOR); },
  Sheet() { document.adoptedStyleSheets = [spare, sheet('.given { display: block !important }')]; setTimeout(() => { document.adoptedStyleSheets = [spare]; }, FOR); },
  Rewrite() { spare.replaceSync('.rewritten { display: block !important }'); setTimeout(() => spare.replaceSync('.none { color: red }'), FOR); },
  Switch() { off.sheet.disabled = false; setTimeout(() => { off.sheet.disabled = true; }, FOR); },
  Root() { host.shadowRoot.adoptedStyleSheets = [sheet('p { display: block !important }')]; setTimeout(() => { host.shadowRoot.adoptedStyleSheets = []; }, FOR); },
};
</script>`;

/** The team in a frame of the page's own site, by an address and by its markup. */
const FRAMED =
  '<!doctype html><h1>Office</h1><iframe src="/" title="Team" width="600" height="400"></iframe>';
const SRCDOC = `<!doctype html><h1>Office</h1><iframe title="Team" width="600" height="400" srcdoc="${TEAM.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"></iframe>`;

const HEAD = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const PAGES = ${JSON.stringify({ '/': TEAM, '/rules': RULES, '/framed': FRAMED, '/srcdoc': SRCDOC })};
test.beforeEach(async ({ page }) => {
  await page.route('https://team.test/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: PAGES[new URL(r.request().url()).pathname] }));
  await page.goto('https://team.test/');
  await page.waitForTimeout(100);
});
const LAST = 'in the last minute, ensure ';
const holds = (line) => pb(LAST + line);
const no = (line) => expect(pb(LAST + line), line).rejects.toThrow(/: no(?:, it did)? \\(looked/);
const cannotTell = (line, front = '') => expect(pb(front + LAST + line), line).rejects.toThrow(/cannot tell which was/);
const keepBob = () => pb('save the Row containing "Bob" as "bob"');
/** Each state of the team for a moment, drawn anew: on the page, or in the frame it stands in. */
const drawn = async (page, ...states) => {
  for (const rows of states) {
    await page.frames().at(-1).evaluate((r) => { rows = r; draw(); }, rows);
    await page.waitForTimeout(80);
  }
};
const team = (bob, ann = 'Idle') => [['Ann', ann], ['Bob', bob], ['Cid', 'Idle']];
`;

const run = async (t: TestContext, spec: string) => {
  const s = await runTests(
    freshProject(t, { 'playwright.config.ts': CONFIG, 'anew.spec.ts': HEAD + spec }),
    {},
  );
  assert.equal(s.failed + s.flaky, 0, JSON.stringify(s.failures, null, 1));
  assert.ok(s.passed > 0);
};

test('a thing that is held was the element drawn for it then', async (t) => {
  await run(
    t,
    `
test('a row by its words, sorted and emptied meanwhile', async ({ page }) => {
  await keepBob();
  await drawn(page, team('Saving'), [], team('Idle', 'Failed').reverse(), team('Idle'));
  await no('the "Saving" Cell in {{bob}} was not visible');
  await holds('the 2nd Cell in {{bob}} was "Saving"');
  await holds('exactly 1 Cell in {{bob}} was "Saving"');
  await holds('the "Failed" Cell in {{bob}} was not visible');
  await no('the 2nd Cell in {{bob}} was "Failed"');
  await pb('in {{bob}}, ' + LAST + 'the "Saving" Cell was visible');
  await expect(pb('in {{bob}}, ' + LAST + 'the "Failed" Cell was visible')).rejects.toThrow(/: no \\(/);
});
test('a row by its key, and an element used for another row before', async ({ page }) => {
  await drawn(page, [['Ann', 'Failed', 1], ['Bobby', 'Saving', 2]]);
  await page.evaluate(() => {
    const [ann, bob] = team.rows;
    [ann.dataset.id, bob.dataset.id] = [2, 1];
    [ann.cells[0].textContent, bob.cells[0].textContent] = ['Bob', 'Ann'];
    ann.cells[1].textContent = bob.cells[1].textContent = 'Idle';
  });
  await keepBob();
  await holds('the 1st Cell in {{bob}} was "Bobby"');
  await no('the "Saving" Cell in {{bob}} was not visible');
  await holds('the "Failed" Cell in {{bob}} was not visible');
});
test('what it said then is not what it says now', async ({ page }) => {
  await pb('save the 2nd List Item in the "Kept" List as "item"');
  await page.evaluate(() => { kept.textContent = 'Bob: Saving'; });
  await page.waitForTimeout(80);
  await page.evaluate(() => { kept.textContent = 'Bob: Off'; kept.hidden = true; });
  await holds('{{item}} was "Bob: Saving"');
  await holds('{{item}} was visible');
  await no('{{item}} was "Bob: Gone"');
});
`,
  );
});

test('a thing held in a frame of the same site is asked about as one on the page', async (t) => {
  await run(
    t,
    `
for (const at of ['framed', 'srcdoc'])
  test('in a frame: ' + at, async ({ page }) => {
    await page.goto('https://team.test/' + at);
    await page.frameLocator('iframe').getByText('Save').waitFor();
    await keepBob();
    await drawn(page, team('Saving'), team('Idle', 'Failed').reverse(), team('Idle'));
    await holds('the "Saving" Cell in {{bob}} was visible');
    await no('the "Saving" Cell in {{bob}} was not visible');
    await holds('the "Failed" Cell in {{bob}} was not visible');
    await holds('the 2nd Cell in {{bob}} was "Saving"');
    await pb('ensure the Row containing "Bob" is visible, then ' + LAST + 'it containing "Saving" was visible');
  });
`,
  );
});

test('one of the same name that went before it is another where both stood side by side', async (t) => {
  await run(
    t,
    `
const [open, paid] = [['Acme', 'Open 101'], ['Acme', 'Paid 103']];
test('two orders of one customer', async ({ page }) => {
  await drawn(page, [open], [paid, open], [paid]);
  await pb('save the 1st Row as "order"');
  for (const one of ['{{order}}', 'the Row containing "103"']) {
    await holds('the "Open 101" Cell in ' + one + ' was not visible');
    await no('the "Open 101" Cell in ' + one + ' was visible');
  }
  await holds('the "Paid 103" Cell in {{order}} was visible');
});
test('one in the place of the other at once, kept by what only it says', async ({ page }) => {
  await drawn(page, [open], [paid]);
  await pb('save the Row containing "103" as "order"');
  for (const was of ['was', 'was not']) await cannotTell('the "Open 101" Cell in {{order}} ' + was + ' visible');
});
test('one with a key of its own', async ({ page }) => {
  await drawn(page, [[...open, 101]], [[...paid, 103]]);
  await pb('save the 1st Row as "order"');
  await holds('the "Open 101" Cell in {{order}} was not visible');
});
`,
  );
});

test('where nothing tells which element it was, a check of the past says so', async (t) => {
  await run(
    t,
    `
test('two rows alike, drawn anew', async ({ page }) => {
  await drawn(page, [['Bob', 'Idle'], ['Bob', 'Saving']], [['Bob', 'Idle'], ['Bob', 'Idle']]);
  await pb('save the 2nd Row as "bob"');
  for (const was of ['was', 'was not']) await cannotTell('the "Saving" Cell in {{bob}} ' + was + ' visible');
  await cannotTell('the 2nd Cell in {{bob}} was "Saving"');
  await cannotTell('the "Saving" Cell was not visible', 'in {{bob}}, ');
  // Of none it could have been: no.
  await holds('the "Failed" Cell in {{bob}} was not visible');
  await no('the 2nd Cell in {{bob}} was "Failed"');
});
test('one text that says all of it', async ({ page }) => {
  await pb('save the 2nd List Item in the "Notes" List as "note"');
  await drawn(page, team('Saving'), team('Idle'));
  await cannotTell('{{note}} was not "Bob: Saving"');
  await holds('{{note}} was not "Bob: Failed"');
});
test('another that is there still, or gone, is none of it', async ({ page }) => {
  await drawn(page, [['Ann', 'Saving']], [['Ann', 'Idle'], ['Zed', 'Failed']], team('Idle'));
  await keepBob();
  for (const said of ['Saving', 'Failed']) await holds('the "' + said + '" Cell in {{bob}} was not visible');
});
`,
  );
});

test('what is said after it is asked of the page as it stood', async (t) => {
  await run(
    t,
    `
const LINE = 'ensure the 2nd Row is visible, then ';
test('it and them', async ({ page }) => {
  await drawn(page, [['Ann', 'Idle'], ['Bob', 'Saving'], ['Cid', 'Saving']], [['Ann', 'Idle'], ['Bob', 'Idle'], ['Cid', 'Saving']]);
  await pb(LINE + LAST + 'it containing "Saving" was visible');
  await expect(pb(LINE + LAST + 'it containing "Saving" was not visible')).rejects.toThrow(/no, it did/);
  await pb(LINE + LAST + 'it containing "Failed" was not visible');
  await expect(pb(LINE + LAST + 'it containing "Failed" was visible')).rejects.toThrow(/: no \\(/);
  await pb(LINE + LAST + 'the "Saving" Cell in it was visible');
  const all = 'ensure every Row is visible, then ' + LAST;
  for (const n of ['exactly 1 of them containing "Saving" was', 'exactly 2 of them containing "Saving" were'])
    await pb(all + n + ' visible');
  await expect(pb(all + 'exactly 3 of them containing "Saving" were visible')).rejects.toThrow(/: no \\(/);
});
test('it that is a value, which is no place to look in', async ({ page }) => {
  await keepBob();
  await drawn(page, team('Saving'), team('Idle'));
  for (const was of ['was', 'was not'])
    await expect(pb('get {{bob.text}}, then ' + LAST + 'the "Saving" Cell in it ' + was + ' visible'))
      .rejects.toThrow(/"it" has nothing to refer to/);
});
`,
  );
});

test('what a rule shows that a script writes was seen', async (t) => {
  await run(
    t,
    `
test('a rule, a sheet given, written anew or switched on, one in a root', async ({ page }) => {
  await page.goto('https://team.test/rules');
  await page.waitForTimeout(400);
  const TEXTS = { Rule: 'By a rule', Sheet: 'By a sheet', Rewrite: 'By one rewritten', Switch: 'By one switched on', Root: 'In a root' };
  for (const text of Object.values(TEXTS)) await holds('the "' + text + '" Text was not visible');
  // One at a time: a look for the one would see the other too.
  for (const way of Object.keys(TEXTS)) {
    await page.evaluate((w) => ways[w](), way);
    await page.waitForTimeout(1000);
  }
  for (const text of Object.values(TEXTS)) {
    await pb('ensure the "' + text + '" Text is not visible');
    await holds('the "' + text + '" Text was visible');
    await no('the "' + text + '" Text was not visible');
  }
  await holds('the "Never shown" Text was not visible');
});
`,
  );
});
