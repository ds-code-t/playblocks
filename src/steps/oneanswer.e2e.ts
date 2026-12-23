// One line gives one answer wherever it runs: on a web page, in a desktop app in focus while a page
// with other values is open, nested under `in the "Orders" App:`, and with no browser at all. The app
// is a recorded window (a tree of UI Automation), so this runs on every machine.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { readFrame } from '../snapshot/index.ts';

/** The app: a form named Orders, as Windows' accessibility tree has it. */
const WINDOW = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
const env = { ...process.env, PLAYBLOCKS_UIA_FIXTURE: WINDOW };

/** The same form as the app's window, as a page. */
const row = (n: number, what: string, count: string) =>
  `<tr id="r${n}" aria-label="Row ${n}" draggable="true"><td>${what}</td><td>${count}</td><td><button>Open</button></td></tr>`;
const SAME = `<title>Orders</title><h1>Orders</h1>
  <p><label>Name <input id="NameBox" value="Ada"></label></p>
  <p><label>Due <input id="DueBox" value="2026-03-01"></label></p>
  <p><label>Note <input id="NoteBox"></label></p>
  <p><label><input type="checkbox" checked>Paid</label> <label><input type="checkbox">Sent</label></p>
  <p><button>Save</button> <button>Cancel</button></p>
  <div role="group" aria-labelledby="g"><span id="g">Lines</span><button>Edit</button><button>Remove</button></div>
  <table>${row(1, 'Bread', '3')}${row(2, 'Milk', '5')}${row(3, 'Eggs', '12')}</table>`;
/** A page whose every answer differs from the app's. */
const OTHER = `<title>Web</title><h1>Web</h1>
  <label>Name <input value="Bo"></label><label>Due <input value="2020-01-01"></label>
  <label><input type="checkbox">Paid</label><label><input type="checkbox" checked>Sent</label>
  <button>Elsewhere</button><table><tr><td>Web</td></tr></table>`;

/** Lines that hold or work on the form; each fails or answers otherwise on the other page. */
const GOOD = [
  // Checks the evaluator reads, and checks it does not.
  'ensure the "Name" Textbox value is "Ada"',
  'ensure the "Name" Textbox is "Ada"',
  'ensure the "Name" Textbox is "Zed" or "Ada"',
  'ensure the "Due" Textbox date is "2026-03-01"',
  'ensure the "Name" Textbox contains any of ("Ada" or "Zed")',
  `ensure the Rows' count is 3`,
  // Members: of a thing, of what a line is about, of every one of a group, and as what finds a thing.
  `ensure the "Name" Textbox's label is "Name"`,
  `ensure the "Name" Textbox's error is empty`,
  `ensure the title is "Orders"`,
  `click the "Save" Button as "k", then ensure {{k}}'s label is "Save"`,
  `click the "Save" Button, then ensure its label is "Save"`,
  `ensure the Rows are visible, then ensure their count is 3`,
  `enter "x" into the Textbox whose label is "Note"`,
  `save the "Paid" Checkbox as "g", then ensure "{{g}}" is "true"`,
  'ensure the "Save" Button is before the "Cancel" Button',
  'ensure the "Edit" Button is in the "Lines" Group',
  'ensure the "Name" Textbox is above the "Save" Button',
  // A kind of value with something said of it, and what a thing holds.
  'ensure exactly 1 Cell with a number that is greater than 9 exists',
  'ensure the "Name" Textbox contains no number',
  'click the "Open" Button in the Row with a Cell with a number that is less than 4',
  // A word that says when.
  'immediately click the "Save" Button, then ensure the "Name" Textbox immediately contains "Ada"',
  // Lists of things.
  'ensure any of (the "Nope" Button or the "Save" Button) is visible',
  'ensure none of (the "Nope" Button and the "Elsewhere" Button) are visible',
  'click the "Nope" Button or the "Save" Button',
  'click the "Cancel" Button and the "Save" Button',
  'wait for the "Nope" Button or the "Save" Button, then click it',
  'wait for the "Elsewhere" Button or 1 second',
  // Values read, kept and said.
  'save the "Name" Textbox value as "a", then ensure "{{a}}" is "Ada"',
  'save the "Due" Textbox date as "b", then ensure "{{b}}" starts with "2026-03-01"',
  'save "2026-03-01" date as "c", then ensure "{{c}}" starts with "2026-03-01"',
  `save the Rows' count as "d", then ensure "{{d}}" is "3"`,
  `save the Button whose name contains "Sav" as "e", then ensure "{{e}}" is "Save"`,
  'get the Rows as "f", then ensure "{{$count(f)}}" is "3"',
  // Slots: a thing by its name, a value of a type, a word that may be left out.
  `save "Save" as "h", then click 'Button/Link: {{h}}'`,
  `save "Name" as "i", then ensure '@typeable: {{i}}' is "Ada"`,
  `save "3" as "j", then ensure the Rows' count is 'number: {{j}}'`,
  `save "Note" as "l", then enter 'text: {{l}}' into the 'text: {{l}}' Textbox`,
  `ensure the "Name" Textbox '~adverb/~none: {{nobody}}' contains "Ada"`,
  // What a saved value, a pattern and a written list are held against, a slot's own thing, the Page.
  'save "3.0" number as "n", then ensure the "3" Cell is {{n}}',
  'ensure "Ada" is the "Name" Textbox',
  'save "an error" as "m", then ensure {{m}} contains /err/',
  'ensure none of ("Zed" and "Bo") is "Ada"',
  `save "Name" as "t", then save 'Textbox: {{t}}' value as "u", then ensure "{{u}}" is "Ada"`,
  `save "Note" as "t", then set 'Textbox: {{t}}' to "x"`,
  'save the "Note" Textbox as "box", then set {{box}} to "x"',
  'ensure the Page contains "Bread"',
  'ensure exactly 1 "Milk" Match in the Page',
  // Actions on what the evaluator finds, and `it` after them.
  `click the Button whose name contains "Sav", then ensure it is visible`,
  'click the "Save" Button, then click the next Button',
  'click the 2nd "Open" Button, then click it',
  'ensure every "Open" Button is visible, then click them',
  `enter "x" into the Textbox whose name contains "Not"`,
  `drag the Row whose name contains "Row 1" to the "Row 2" Row`,
  // Conditions.
  'if the "Name" Textbox is "Ada" then log "y", else fail the test with "the page"',
  'if the "Name" Textbox value is "Ada" then log "y", else fail the test with "the page"',
  'if the "Nope" Button or the "Save" Button is visible then click it, else fail the test with "neither"',
  'if the "Elsewhere" Button is visible then fail the test with "the page"',
  'if able to click the "Save" Button then log "y", else fail the test with "the page"',
  'until the "Name" Textbox value is "Ada": fail the test with "the page"',
  // Contexts and loops.
  `in the "Lines" Group, ensure the Buttons' count is 2`,
  'in the "Lines" Group and below the "Save" Button, click the "Edit" Button',
  'in (the "Nope" Group or the "Lines" Group), click the "Edit" Button',
  'in the 2nd Row, ensure the "Open" Button is visible, then ensure the "Milk" Cell is visible',
  `in the 1st Row whose name contains "Row 2", ensure the "Milk" Cell is visible`,
  'in the "Lines" Group, click the "Edit" Button. click the "Save" Button.',
  'in every Row, click the "Open" Button',
  'in every Row containing "Milk", ensure the "5" Cell is visible',
  `for every Row whose name contains "Row", click the "Open" Button`,
  'for every Row as "r", click the "Open" Button in {{r}}',
  // Told by where they sit, and back to where the line started.
  'ensure the Parent of the "Edit" Button is a Group',
  'ensure an Ancestor of the 1st "Open" Button is a Table',
  'ensure the 1st Child of the "Row 2" Row contains "Milk"',
  'click the last Descendant of the "Lines" Group',
  'in the "Lines" Group, click the "Edit" Button, then in the Default Context, click the "Save" Button',
  'in the "Lines" Group and below the "Save" Button, ensure the "Edit" Button is visible, then in the Default Context, ensure the "Name" Textbox is "Ada"',
  // Names.
  'click the "Save" Button as "s", then click the "Cancel" Button, then click {{s}}',
  'click the "Open" Button in the Row containing "Milk" as "m", then ensure "{{m}}" contains "Milk"',
];

/** Lines that must fail on the form; each holds or works on the other page. */
const BAD = [
  'ensure the "Name" Textbox value is "Bo"',
  'ensure the "Name" Textbox is "Bo"',
  'ensure the "Name" Textbox is not "Zed" or "Ada"',
  `ensure the "Name" Textbox's label is "Due"`,
  `ensure the title is "Web"`,
  `ensure the Rows are visible, then ensure they contain "Milk"`,
  'ensure the "Sent" Checkbox is checked',
  'save "3.0" number as "n", then ensure the "3" Cell is not {{n}}',
  'ensure "Ada" is not the "Name" Textbox',
  'save "an error" as "m", then ensure {{m}} does not contain /err/',
  'ensure all of ("Ada" and "Bo") are "Ada"',
  `save "Nope" as "t", then set 'Textbox: {{t}}' to "x"`,
  'ensure no "Bread" Match in the Page',
  'ensure any of (the "Nope" Button or the "Elsewhere" Button) is visible',
  `click the Button whose name contains "Else"`,
  'click the "Elsewhere" Button',
  'ensure the Cells contain no number',
  'immediately click the "Elsewhere" Button',
  'save the "Nope" Textbox value as "x"',
  'log the "Nope" Textbox value',
  'not in the "Lines" Group, click the "Edit" Button',
  'in the "Nope" Group, ensure no Button is visible',
  'in every "Nope" Row, click the "Open" Button',
  'ensure the Parent of the "Edit" Button is a Row',
  'ensure no Descendant of the "Lines" Group is visible',
  'in the "Lines" Group, click the "Edit" Button, then click the "Save" Button',
];

const SPEC = `import { writeFileSync } from 'node:fs';
import { pb, test } from 'playblocks';
const GOOD = ${JSON.stringify(GOOD)};
const BAD = ${JSON.stringify(BAD)};
test.setTimeout(240_000);
async function all(where, run) {
  const wrong = [];
  for (const line of GOOD)
    await run(line).catch((e) => wrong.push(line + ' failed: ' + e.message.split('\\n')[0]));
  for (const line of BAD) {
    const ok = await run(line).then(() => true, () => false);
    if (ok) wrong.push(line + ' did not fail');
  }
  writeFileSync(where + '.json', JSON.stringify(wrong));
}
const say = (line) => pb(line, { timeout: 700 });
test('a page', async ({ page }) => {
  await page.setContent(${JSON.stringify(SAME)});
  await all('page', say);
});
test('an app in focus', async ({ page }) => {
  await page.setContent(${JSON.stringify(OTHER)});
  await pb('open the "Orders" App');
  await all('app', say);
});
test('steps nested under an app', async ({ page }) => {
  await page.setContent(${JSON.stringify(OTHER)});
  await pb('open the "Orders" App');
  await pb('switch to the 1st Browser');
  await all('nested', (line) => pb('in the "Orders" App:', {}, () => say(line)));
  // The browser is still the one in focus after them.
  await pb('ensure the "Name" Textbox value is "Bo"');
});
test('no browser at all', async () => {
  await pb('open the "Orders" App');
  await all('alone', say);
});
`;

function filesOf(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) filesOf(p, out);
    else out.push(p);
  }
  return out;
}

/** One row of a run's log, as far as these tests read it. */
interface Row {
  k: string;
  msg?: string;
  ref?: string[];
  d?: { desktop?: boolean; sub?: string; x?: number; y?: number };
}

/** A test's run: the folder of its record, and the rows of its log. */
function runOf(dir: string, title: string): { folder: string; rows: Row[] } {
  const record = filesOf(join(dir, 'playblocks-results'))
    .filter((p) => p.endsWith('record.json'))
    .find((p) => readFileSync(p, 'utf8').includes(`"title": "${title}`));
  assert.ok(record, `no record for ${title}`);
  const folder = dirname(record);
  const lines = readFileSync(join(folder, 'log.jsonl'), 'utf8').split('\n').filter(Boolean);
  return { folder, rows: lines.map((l) => JSON.parse(l) as Row) };
}

/** Where a test pressed in the app's window, in order, from its run's log. */
const pressed = (dir: string, title: string): string[] =>
  runOf(dir, title)
    .rows.filter((e) => e.k === 'input' && e.d?.desktop && e.d.sub === 'press')
    .map((e) => `${e.d!.x},${e.d!.y}`);

const CONFIG = {
  'playwright.config.ts':
    "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
};

test('a line gives the same answer on a page, in an app in focus, nested under one, and with no browser', async (t) => {
  const dir = freshProject(t, { ...CONFIG, 't.spec.ts': SPEC });
  const s = await runTests(dir, {}, env);
  assert.equal(s.failed, 0);
  for (const where of ['page', 'app', 'nested', 'alone'])
    assert.deepEqual(JSON.parse(readFileSync(join(dir, `${where}.json`), 'utf8')), [], where);
});

test('an app named in a line, moving between an app and a browser, and what a failure in an app says', async (t) => {
  const dir = freshProject(t, {
    ...CONFIG,
    't.spec.ts': `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
const say = (line) => pb(line, { timeout: 700 });
test.beforeEach(async ({ page }) => {
  await page.setContent(${JSON.stringify(OTHER)});
  await pb('open the "Orders" App');
});
test('the app a line names, with the browser in focus', async () => {
  await pb('switch to the 1st Browser');
  await say('ensure the "Name" Textbox in the "Orders" App is "Ada"');
  await say('ensure the "Name" Textbox value in the "Orders" App is "Ada"');
  await say('save the "Name" Textbox value in the "Orders" App as "x", then ensure "{{x}}" is "Ada"');
  await say('if the "Name" Textbox in the "Orders" App is "Bo" then fail the test with "the page"');
  await say('for every Row in the "Orders" App, click the "Open" Button');
  await say('in the "Lines" Group in the "Orders" App, click the "Edit" Button');
  await say('click the "Open" Button in the 2nd Row in the "Orders" App');
  await say('ensure the "Name" Textbox is "Bo"');
});
test('a context that names an app ends with its line, and with a move to a browser', async () => {
  await pb('switch to the 1st Browser');
  await say('in the "Orders" App, click the "Save" Button. click the "Elsewhere" Button.');
  await pb('in the "Orders" App:', {}, async () => {
    await say('click the "Save" Button');
    await pb('switch to the 1st Browser');
    await say('click the "Elsewhere" Button');
  });
});
test('an element is acted on where it was named', async () => {
  await pb('click the "Save" Button as "s":', {}, async () => {
    await pb('switch to the 1st Browser');
    await pb('click the "Elsewhere" Button as "w":', {}, async () => {
      await say('click {{s}}');
      await pb('switch to the "Orders" App');
      await say('click {{w}}');
      await say('click {{s}}, then ensure it is visible');
    });
  });
});
test('pb.test asks the app', async () => {
  expect(await pb.test('the "Name" Textbox value is "Ada"')).toBe(true);
  expect(await pb.test('the "Name" Textbox is "Bo"')).toBe(false);
});
test('a picture is of the app', async ({}, info) => {
  await say('take a screenshot of the "Lines" Group');
  await say('take a screenshot as "window"');
  expect(info.attachments.map((a) => a.name)).toEqual(
    expect.arrayContaining(['screenshot: Group "Lines"', 'screenshot: window']),
  );
});
test('a failure in an app names what the app has, never the page', async ({}, info) => {
  const e = await say('click the "Sve" Button').catch((x) => x);
  expect(e.message).toContain('Nothing in the "Orders" App is named "Sve".');
  const kept = () => info.attachments.filter((a) => a.name === 'failed: Orders: the window at the failure').length;
  expect(kept()).toBe(1);
  // A phrase that never looks at the app keeps nothing of it.
  await expect(pb('fail the step "over"')).rejects.toThrow('over');
  expect(kept()).toBe(1);
});
test('a value read in the app for a step on the page keeps the window as well', async ({}, info) => {
  await pb('switch to the 1st Browser');
  const kept = () => info.attachments.filter((a) => a.name === 'failed: Orders: the window at the failure').length;
  for (const [n, line] of [
    'enter the "Nope" Textbox value in the "Orders" App into the "Name" Textbox',
    'ensure the "Name" Textbox is the "Name" Textbox value in the "Orders" App',
  ].entries()) {
    await expect(say(line)).rejects.toThrow();
    expect(kept()).toBe(n + 1);
  }
  // One that reads nothing there keeps nothing of it.
  await expect(say('ensure the "Name" Textbox is "Ada"')).rejects.toThrow();
  expect(kept()).toBe(2);
});
test('a value keeps what it is while an app is in focus', async () => {
  await say('save "{{[1, 2]}}" as "m", then ensure "{{$count(m)}}" is "2"');
});
`,
  });
  const s = await runTests(dir, {}, env);
  assert.equal(s.failed, 0);
  assert.equal(s.passed, 8);
  // What was pressed in the window, by its place in it: what the line named, and nothing else.
  const SAVE = '60,172';
  const OPEN = ['270,372', '270,402', '270,432'];
  const EDIT = '60,262';
  assert.deepEqual(pressed(dir, 'the app a line names'), [...OPEN, EDIT, OPEN[1]]);
  assert.deepEqual(pressed(dir, 'a context that names an app'), [SAVE, SAVE]);
  assert.deepEqual(pressed(dir, 'an element is acted on where'), [SAVE, SAVE, SAVE]);
  // The window at the failure stands in the run record once, as a frame beside its picture: a page
  // leaves a test only at its end, once every secret is known, so no test finds one among its attachments.
  const { folder, rows } = runOf(dir, 'a failure in an app names');
  const kept = rows.filter((e) => e.msg?.endsWith('the window at the failure'));
  assert.deepEqual(kept.map((e) => `${e.k} ${e.msg}`).sort(), [
    'frame Orders: the window at the failure',
    'shot failed: Orders: the window at the failure',
  ]);
  const id = kept.find((e) => e.k === 'frame')!.ref![0]!.replace('frame:', '');
  const frame = readFrame(join(dirname(folder), 'frames', `${id}.json.gz`));
  assert.equal(frame.kind, 'desktop');
  assert.match(frame.html, /<pb-window[^>]* aria-label="Orders"/);
  assert.match(frame.html, /<button[^>]* aria-label="Save"/);
});
