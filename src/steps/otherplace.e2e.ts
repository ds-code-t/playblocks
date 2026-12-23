// A line that names a browser, a tab or an app other than the one it is in: what its thing says of where it
// is leads there from wherever it stands, what it is compared with is read where that says it is, and the
// test's own browser stays the test's own, whichever page a trigger or a call was given.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { readLog } from '../records/index.ts';

const PLACES = `import { appendFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { data, pb, resolve, test } from 'playblocks';

const ROWS = {
  Main: ['Ada', 'Bo', 'Cy'],
  Tabby: ['Tia', 'Una', 'Vic'],
  Alice: ['Kim', 'Lee', 'Max'],
  Own: ['Pat', 'Quin', 'Ray'],
};
type Name = keyof typeof ROWS;
const html = (name: Name) =>
  \`<title>\${name}</title><h1>Same</h1><table>\${ROWS[name].map((x) => \`<tr><td>\${x}</td><td>x</td></tr>\`).join('')}</table>
  <button onclick="document.title = confirm('Sure?') ? 'Yes' : 'No'">Ask</button>
  <button onclick="this.textContent = 'Went'">Go</button><a href="data:text/plain,hi" download="\${name}.txt">Get</a>
  <div role="tablist"><div role="tab">Details <button onclick="this.remove()">Close</button></div></div>\`;
const url = (name: Name) => \`data:text/html,\${encodeURIComponent(html(name))}\`;

/** The test's own browser in focus with two tabs, "Alice" beside it, the "Orders" App open behind. */
async function open(page: Page, context: BrowserContext): Promise<void> {
  await page.goto(url('Main'));
  await (await context.newPage()).goto(url('Tabby'));
  await pb('switch to the 1st Tab');
  await pb(\`open a new Browser as "Alice", then navigate to "\${url('Alice')}"\`);
  await pb('open the "Orders" App, then switch to the 1st Browser');
}
const first = async (opts = {}) => {
  await pb('save the 1st Cell as "cell"', { timeout: 1500, ...opts });
  return resolve('{{cell}}') as string;
};
/** What a line gives as "v". */
async function gives(line: string): Promise<unknown> {
  data.set('v', 'nothing');
  await pb(line, { timeout: 1500 });
  return resolve('{{v}}');
}
/** Whether a line does its work, and what it fails with. */
const fails = (line: string) => pb(line, { timeout: 600 }).then(() => 'holds', (e: Error) => e.message);

test('a trigger that fires in another browser leaves the test in its own', async ({ page, context }) => {
  await open(page, context);
  for (const on of ['a step ends', 'the page loads', 'a phrase ends'])
    await pb(\`whenever \${on}, log "x"\`, async () => {
      await pb('in the "Alice" Browser:', async () => {
        await pb('reload the page');
        expect(await first()).toBe('Kim');
      });
      expect(await first()).toBe('Ada');
      await pb('switch to the "Alice" Browser');
      expect(await first()).toBe('Kim');
      await pb('switch to the 1st Browser');
      expect(await first()).toBe('Ada');
    });
  // A trigger's own step is done in the browser it fired in, and going there is no load of its page.
  await pb('whenever the page loads, click the "Go" Button', async () => {
    await pb('in the "Alice" Browser:', async () => void (await pb('log "there"')));
    await pb('in the "Tabby" Tab, log "there"');
    await pb('ensure the "Go" Button in the "Alice" Browser is visible, then ensure the "Go" Button in the "Tabby" Tab is visible');
    await pb('in the "Alice" Browser, reload the page');
  });
  await pb('ensure the "Went" Button in the "Alice" Browser is visible, then ensure the "Go" Button is visible');
  await pb('ensure "{{$BROWSERS[1].name}}" is "Alice"');
  await pb('ensure {{$BROWSERS[2]}} is not resolved');
});

test('a page a call is given is beside the test\\'s own', async ({ page, context, browser }) => {
  await open(page, context);
  const other = await browser.newContext();
  const own = await other.newPage();
  await own.goto(url('Own'));
  // It is watched from its first step on: what this click writes to the console is in the log.
  await own.evaluate(() => addEventListener('click', () => console.log('from the page given')));
  await pb('click the "Go" Button', { page: own });
  expect(await first({ page: own })).toBe('Pat');
  expect(await first()).toBe('Ada');
  expect(await gives('in the 1st Browser, save the 1st Cell as "v"')).toBe('Ada');
  await pb('switch to the 1st Browser');
  expect(await first()).toBe('Ada');
  // It is a browser of the test while it is open, and closing it is the test's.
  expect(await gives('save the 1st Cell in the 3rd Browser as "v"')).toBe('Pat');
  await other.close();
  expect(await fails('in the 3rd Browser, log "x"')).toMatch(/no such Browser/);
  expect(await first()).toBe('Ada');
  // One the test has open already is that one.
  const [, tab] = context.pages();
  expect(await first({ page: tab })).toBe('Tia');
  expect(await first()).toBe('Ada');
});

test('what a check compares with is read where it says it is', async ({ page, context }) => {
  await open(page, context);
  const HOLD = [
    'ensure the 1st Cell in the "Alice" Browser is the 1st Cell in the "Alice" Browser',
    'ensure the 1st Cell in the "Alice" Browser is the "Kim" Cell in the "Alice" Browser',
    'ensure the 2nd Cell text equals the 2nd Cell text in the "Alice" Browser',
    'ensure the 1st Cell text does not equal the 1st Cell text in the "Alice" Browser',
    'ensure the "Same" Heading text equals the "Same" Heading text in the "Tabby" Tab',
    'ensure the "Same" Heading text contains the "Same" Heading text in the 2nd Browser',
    \`ensure the Rows' count equals the Rows' count in the "Alice" Browser\`,
    'ensure the title does not equal the title in the "Alice" Browser',
    'ensure "Bread" equals the 1st Cell text in the "Orders" App',
    'ensure the 1st Cell text in the "Alice" Browser equals "Kim"',
    'ensure the 1st Cell text in the "Alice" Browser does not equal the 1st Cell text in the Default Context',
    'ensure the 2nd Cell text in the "Alice" Browser equals the 2nd Cell text in the Default Context',
    'in the "Alice" Browser, ensure the 2nd Cell text equals the 2nd Cell text in the "Tabby" Tab in the 1st Browser',
    'ensure the 1st Cell in the "Alice" Browser is above the 3rd Cell',
    'ensure the 1st Cell is above the 3rd Cell in the "Alice" Browser',
    'ensure the "Nope" Cell or the "Kim" Cell in the "Alice" Browser is visible',
    'ensure the "Kim" Cell is in the "Alice" Browser',
    'ensure the "Kim" Cell is not in the 1st Browser',
    'ensure the "Kim" Cell is visible in the "Alice" Browser',
    'ensure the "Kim" Cell that is in the "Alice" Browser is visible',
    'ensure the "Bread" Text is in the "Orders" App',
    'ensure the title in the "Alice" Browser is "Alice"',
    'in the 1st Row, ensure the 1st Cell in the Default Context is the 1st Cell',
    'in the 1st Row, ensure the 1st Cell is the 1st Cell in the Default Context',
    'in the 3rd Row, ensure the 1st Cell in the Default Context is above the 1st Cell',
    'in the 3rd Row, ensure the 1st Cell is below the 1st Cell in the Default Context',
    'ensure the 1st Row contains the 1st Cell in the Default Context',
    'in the "Alice" Browser, ensure the 1st Row in the Default Context contains the "Ada" Cell',
  ];
  const FAIL = [
    'ensure the 1st Cell in the "Alice" Browser is not the 1st Cell in the "Alice" Browser',
    'ensure the 2nd Cell text does not equal the 2nd Cell text in the "Alice" Browser',
    'ensure the 1st Cell text equals the 1st Cell text in the "Alice" Browser',
    'ensure the "Same" Heading text does not equal the "Same" Heading text in the "Tabby" Tab',
    'ensure "Bread" does not equal the 1st Cell text in the "Orders" App',
    'ensure the "Kim" Cell is not in the "Alice" Browser',
    'ensure the "Bread" Text is not in the "Orders" App',
    'ensure the title in the "Alice" Browser is "Main"',
    'ensure the title equals the title in the 2nd Tab',
    // Beside a side in the Default Context, one that says no place is where the line is.
    'in the "Alice" Browser, ensure the title in the Default Context equals the title',
    'for every Row, ensure the 1st Cell text in the Default Context equals the 1st Cell text',
    'in the "Orders" App, ensure the 1st Cell text in the Default Context equals the 1st Cell text',
    'for every Row, ensure the 1st Cell in the Default Context is the 1st Cell',
    'for every Row, ensure the 1st Cell is the 1st Cell in the Default Context',
    'ensure the 2nd Row contains the 1st Cell in the Default Context',
  ];
  const wrong: string[] = [];
  for (const line of HOLD) {
    const got = await fails(line);
    if (got !== 'holds') wrong.push(\`\${line}: \${got}\`);
  }
  for (const line of FAIL) if ((await fails(line)) === 'holds') wrong.push(\`\${line}: it holds\`);
  expect(wrong).toEqual([]);
  expect(await gives('if the 1st Cell in the "Alice" Browser is the "Kim" Cell in the "Alice" Browser, save "yes" as "v", else save "no" as "v"')).toBe('yes');
  expect(await gives('if the 1st Cell text equals the 1st Cell text in the "Alice" Browser, save "yes" as "v", else save "no" as "v"')).toBe('no');
  // It is waited for there, as a check waits, and the steps stay where they were.
  await pb.test('the "Went" Button in the "Alice" Browser is visible');
  const late = context.browser()!.contexts().flatMap((c) => c.pages());
  for (const p of late)
    if ((await p.title()) === 'Alice') await p.evaluate(() => setTimeout(() => (document.querySelector('td')!.textContent = 'Ada'), 700));
  await pb('ensure the 1st Cell text equals the 1st Cell text in the "Alice" Browser', { timeout: 4000 });
  expect(await first()).toBe('Ada');
  // The other way round, with the app in focus.
  await pb('switch to the "Orders" App');
  await pb('ensure the 1st Cell text does not equal the 1st Cell text in the 1st Browser');
  expect(await first()).toBe('Bread');
});

test('a check that no page can answer is refused as it is read', async ({ page }) => {
  await page.goto(url('Main'));
  for (const line of [
    'ensure the 1st Cell is the 1st Cell in the "Alice" Browser',
    'ensure the 1st Cell is not the 1st Cell in the "Orders" App',
    'if the 1st Cell is the 1st Cell in the 2nd Tab, log "x"',
    'ensure the 1st Cell in the "Alice" Browser is the 1st Cell',
  ])
    expect(await fails(line)).toMatch(/both are in one place/);
  expect(await fails('ensure the 1st Cell text in the "Alice" Browser equals the 1st Cell text')).toMatch(/one side says where it is/);
  expect(await fails('ensure the 1st Cell in the "Alice" Browser is above the 1st Cell in the "Bob" Browser')).toMatch(/names two places/);
  expect(await fails('click the "Go" Button not in the "Alice" Browser')).toMatch(/only \`in\` goes with it/);
  expect(await fails('close the 2nd Tab in the "Alice" Browser')).toMatch(/by its name or its place alone/);
  expect(await fails('in every Tab, click the "Go" Button')).toMatch(/one Tab, not several/);
});

test('each side of a check is told from where the line is, whichever says its place first', async ({ page, context }) => {
  await open(page, context);
  // A second tab of the other browser, which leaves the first in front there.
  const alice = context.browser()!.contexts().find((c) => c !== context)!;
  await (await alice.newPage()).goto(url('Own'));
  const PLACES = [
    '',
    ' in the Default Context',
    ' in the "Alice" Browser',
    ' in the 2nd Tab',
    ' in the "Own" Tab in the "Alice" Browser',
  ];
  const away = (place: string) => !!place && !place.includes('Default');
  const wrong: string[] = [];
  let same = 0;
  for (const opener of ['', 'in the "Alice" Browser, ', 'in the "Tabby" Tab, ']) {
    const shown: string[] = [];
    for (const place of PLACES) shown.push(String(await gives(\`\${opener}save the 1st Cell text\${place} as "v"\`)));
    for (const [i, a] of PLACES.entries())
      for (const [j, b] of PLACES.entries()) {
        // Refused as it is read: nothing says which of the two places the other side is in.
        if (away(a) && !b) continue;
        const got = await gives(
          \`\${opener}if the 1st Cell text\${a} equals the 1st Cell text\${b}, save "yes" as "v", else save "no" as "v"\`,
        );
        const want = shown[i] === shown[j] ? 'yes' : 'no';
        if (want === 'yes') same++;
        if (got !== want) wrong.push(\`\${opener}\${a} | \${b}: \${got}, \${shown[i]} and \${shown[j]}\`);
      }
  }
  expect(wrong).toEqual([]);
  expect(same).toBeGreaterThan(14);
  // What comes late there is waited for.
  const [front] = alice.pages();
  await front!.evaluate(() => setTimeout(() => (document.querySelector('td')!.textContent = 'Pat'), 700));
  await pb('ensure the 1st Cell text in the "Own" Tab in the "Alice" Browser equals the 1st Cell text in the "Alice" Browser', { timeout: 4000 });
  // Two things are held against each other on one page: the line is on another one here than it started in.
  for (const line of [
    'in the "Alice" Browser, ensure the 1st Cell is the 1st Cell in the Default Context',
    'in the "Alice" Browser, ensure the 1st Cell in the Default Context is the 1st Cell',
    'in the "Orders" App, ensure the 1st Cell in the Default Context is above the 3rd Cell',
    'switch to the "Tabby" Tab, then ensure the 1st Cell is the 1st Cell in the Default Context',
  ])
    expect(await fails(line), line).toMatch(/both are in one place/);
  await pb('switch to the 1st Tab');
  // The page is looked back at in one place.
  await pb('in the last 5 seconds, ensure the 1st Cell text was the 1st Cell text in the Default Context');
  for (const line of [
    'in the 2nd Row, in the last 5 seconds, ensure the 1st Cell text in the Default Context was the 1st Cell text',
    'in the "Alice" Browser, in the last 5 seconds, ensure the 1st Cell text in the Default Context was the 1st Cell text',
    'in the last 5 seconds, ensure the 1st Cell text was the 1st Cell text in the "Alice" Browser',
  ])
    expect(await fails(line), line).toMatch(/looks back at one place/);
  expect(await first()).toBe('Ada');
});

test('under a colon the Default Context is the row it led into, for a value as for a thing', async ({ page, context }) => {
  await open(page, context);
  const wrong: string[] = [];
  for (const [row, name] of [
    ['in the 2nd Row:', 'Bo'],
    ['for the 2nd Row:', 'Bo'],
    ['in the 2nd Row in the "Alice" Browser:', 'Lee'],
    ['in the 2nd Row in the "Orders" App:', 'Milk'],
  ])
    await pb(row!, async () => {
      for (const line of [
        \`ensure the 1st Cell text in the Default Context equals "\${name}"\`,
        \`in the Default Context, ensure the 1st Cell text equals "\${name}"\`,
        'ensure the 1st Cell text equals the 1st Cell text in the Default Context',
        'ensure the 1st Cell in the Default Context is visible',
        'in the 1st Cell, ensure the 2nd Cell text in the Default Context does not equal "nothing"',
      ]) {
        const got = await fails(line);
        if (got !== 'holds') wrong.push(\`\${row} \${line}: \${got}\`);
      }
      for (const line of [
        'ensure the 1st Cell text does not equal the 1st Cell text in the Default Context',
        'ensure the 1st Cell text does not contain the 1st Cell text in the Default Context',
        'ensure no Cell in the Default Context exists',
      ])
        if ((await fails(line)) === 'holds') wrong.push(\`\${row} \${line}: it holds\`);
      const saved = await gives('save the 1st Cell text in the Default Context as "v"');
      if (saved !== name) wrong.push(\`\${row} saves \${saved}\`);
    });
  expect(wrong).toEqual([]);
});

test('what else is said of a thing goes before the browser it is in', async ({ page, context }) => {
  await open(page, context);
  expect(await gives('save the 1st Cell in the 2nd Row in the "Alice" Browser as "v"')).toBe('Lee');
  expect(await gives('save the 1st Cell in the "Alice" Browser and in the 2nd Row as "v"')).toBe('Lee');
  expect(await fails('save the 1st Cell in the "Alice" Browser in the 2nd Row as "v"')).toMatch(/goes before the Browser/);
  expect(await fails('click the Row in the "Orders" App containing "Milk"')).toMatch(/goes before the App/);
  expect(await gives('in the "Tabby" Tab, save the 1st Cell in the Default Context as "v"')).toBe('Ada');
});

test('a browser by its place, and a tab, wherever they stand', async ({ page, context }) => {
  await open(page, context);
  await pb(\`in the "Alice" Browser, click the "Get" Link\`);
  for (const [where, cell] of [
    ['the 2nd Browser', 'Kim'],
    ['the other Browser', 'Kim'],
    ['the last Browser', 'Kim'],
    ['the "Tabby" Tab', 'Tia'],
    ['the 2nd Tab', 'Tia'],
    ['the last Tab', 'Tia'],
    ['the other Tab', 'Tia'],
    ['the "Alice" Tab in the 2nd Browser', 'Kim'],
    ['the "Orders" App', 'Bread'],
  ]) {
    expect(await gives(\`in \${where}, save the 1st Cell as "v"\`), where).toBe(cell);
    expect(await gives(\`save the 1st Cell in \${where} as "v"\`), where).toBe(cell);
    expect(await gives(\`in the 1st Row in \${where}, save the 1st Cell as "v"\`), where).toBe(cell);
    expect(await gives(\`for the 1st Row in \${where}, save the 1st Cell as "v"\`), where).toBe(cell);
    expect(await gives(\`if the 1st Cell in \${where} is "\${cell}", save "yes" as "v", else save "no" as "v"\`), where).toBe('yes');
    expect(await gives(\`if the 1st Cell in \${where} is "Nobody", save "yes" as "v", else save "no" as "v"\`), where).toBe('no');
    expect(await pb.test(\`the 1st Cell in \${where} is "\${cell}"\`), where).toBe(true);
    expect(await first(), where).toBe('Ada');
  }
  // It acts there, and what it opens there is that page's.
  await pb('click the "Go" Button in the 2nd Tab');
  await pb('ensure the "Went" Button in the "Tabby" Tab is visible');
  await pb('click the "Ask" Button in the "Tabby" Tab, then accept the Dialog');
  await pb('ensure the title in the 2nd Tab is "Yes"');
  await pb('click the "Get" Link in the 2nd Tab, then wait for the Download');
  await pb('ensure the "Go" Button is visible');
  expect(await fails('click the "Go" Button in the "Nope" Tab')).toMatch(/no tab titled/);
  expect(await fails('click the "Go" Button in the "Bob" Browser')).toMatch(/no such Browser/);
  // What stands on a tab the page draws itself is of it.
  await pb('click the "Close" Button of the "Details" Tab');
  expect(await pb.test('the "Close" Button is visible', { timeout: 200 })).toBe(false);
  // Where the place is the one the line is in, \`it\` goes on.
  await pb('click the "Go" Button in the 1st Browser, then ensure it is "Went"');
  await expect(pb('click the "Ask" Button in the 2nd Browser, then click it', { timeout: 300 })).rejects.toThrow(/nothing to refer to/);
});

test('the Default Context is where the line started, in a loop too', async ({ page, context }) => {
  await open(page, context);
  expect(await gives('for every Row, in the Default Context, save the 1st Cell as "v"')).toBe('Ada');
  expect(await gives('for every Row, click the "Ask" Button in the Default Context, then accept the Dialog, then save the 1st Cell as "v"')).toBe('Cy');
  expect(await gives('in every Row, in the Default Context, save the 1st Cell as "v"')).toBe('Ada');
  expect(await gives('for every Row in the "Orders" App, in the Default Context, save the 1st Cell as "v"')).toBe('Ada');
  expect(await gives('for every Row in the "Alice" Browser, in the Default Context, save the 1st Cell as "v"')).toBe('Ada');
  expect(await gives('in the "Alice" Browser, for every Row, in the Default Context, save the 1st Cell as "v"')).toBe('Ada');
  expect(await gives('for every Row, switch to the "Alice" Browser, then in the Default Context, save the 1st Cell as "v"')).toBe('Ada');
  await pb('switch to the 1st Browser');
  // A line under a colon starts in what the colon scoped.
  const seen: unknown[] = [];
  await pb('for every Row:', async () => {
    seen.push(await gives('in the 1st Cell, in the Default Context, save the 1st Cell as "v"'));
    seen.push(await gives('for every Cell, in the Default Context, save the 1st Cell as "v"'));
  });
  expect(seen).toEqual(['Ada', 'Ada', 'Bo', 'Bo', 'Cy', 'Cy']);
  await pb('switch to the "Orders" App');
  expect(await gives('for every Row, in the Default Context, save the 1st Cell as "v"')).toBe('Bread');
  expect(await gives('in the 1st Browser, for every Row, in the Default Context, save the 1st Cell as "v"')).toBe('Bread');
  expect(await first()).toBe('Bread');
});

test('a place behind \`of\` and behind a group leads there, and \`it\` takes none', async ({ page, context }) => {
  await open(page, context);
  await pb('click all of the "Go" Buttons in the "Alice" Browser');
  await pb('click (the "Go" Button) in the "Tabby" Tab');
  await pb('ensure the "Went" Button in the "Alice" Browser is visible, then ensure the "Went" Button in the "Tabby" Tab is visible');
  // Nothing was pressed on the test's own page.
  await pb('ensure the "Go" Button is visible, then ensure the "Went" Button does not exist');
  for (const line of [
    'ensure exactly 1 of the Rows in the "Alice" Browser contain "Kim"',
    'ensure all of the Rows in the "Tabby" Tab contain "x"',
    'ensure none of the Rows in the "Alice" Browser contain "Ada"',
    'ensure (the 1st Row) in the "Alice" Browser contains "Kim"',
    'ensure (the 1st Row in the "Alice" Browser) containing "Kim" is visible',
  ])
    expect(await fails(line), line).toBe('holds');
  for (const line of [
    'ensure none of the Rows in the "Alice" Browser are visible',
    'ensure exactly 1 of the Rows in the "Alice" Browser contain "Ada"',
    'ensure (the 1st Row in the "Alice" Browser) containing "Ada" is visible',
    'click 2 of the "Went" Buttons in the "Alice" Browser',
  ])
    expect(await fails(line), line).not.toBe('holds');
  expect(await gives('for all of the Rows in the "Alice" Browser, save the 1st Cell as "v"')).toBe('Max');
  expect(String(await gives('save all of the Rows in the "Tabby" Tab as "v"'))).toMatch(/Vic/);
  expect(await fails('click the "Go" Button, then click it in the "Alice" Browser')).toMatch(/is where it was found/);
  expect(await first()).toBe('Ada');
});

test('a line that closes the browser behind an app leaves the app in focus', async ({ page, context }) => {
  await open(page, context);
  await pb('switch to the "Alice" Browser, then switch to the "Orders" App');
  await pb('in the "Alice" Browser, close the Browser');
  expect(await first()).toBe('Bread');
});

const PHRASES = [
  'in the 2nd Row, MODE click the "Nope" Button',
  'for every Row, MODE click the "Nope" Button',
  '2 times, MODE click the "Nope" Button',
  'if "1" is "1", MODE click the "Nope" Button',
  'if "1" is "2", log "a", else MODE click the "Nope" Button',
  'in the "Alice" Browser, MODE click the "Nope" Button',
  'try: MODE click the "Nope" Button',
  'log "a". in the 2nd Row, MODE click the "Nope" Button. log "b"',
];
test('a mode word on the only phrase after an opener is heeded: try', async ({ page, context }) => {
  await open(page, context);
  for (const line of PHRASES) expect(await fails(line.replace('MODE', 'try')), line).toBe('holds');
  expect(await fails('in the 2nd Row, click the "Nope" Button')).not.toBe('holds');
  expect(await first()).toBe('Ada');
});
for (const line of PHRASES.slice(0, 6))
  test(\`verify fails softly: \${line}\`, async ({ page, context }) => {
    test.fail();
    await open(page, context);
    await pb(line.replace('MODE', 'verify'), { timeout: 300 });
    appendFileSync('went-on.txt', \`\${line}\\n\`);
  });
`;

test('a line reaches another browser, tab or app from wherever it says so, and only then', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2, fullyParallel: true, timeout: 120_000 });\n",
    'tests/otherplace.spec.ts': PLACES,
  });
  // The app is a recorded window (a tree of UI Automation), so this runs on every machine.
  const window = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window });
  assert.deepEqual([s.passed, s.failed, s.flaky], [18, 0, 0], JSON.stringify(s.failures, null, 1));
  // Each step after a `verify` that failed softly ran.
  assert.equal(readFileSync(join(dir, 'went-on.txt'), 'utf8').trim().split('\n').length, 6);
  const logs = readdirSync(join(dir, 'playblocks-results'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('log.jsonl'))
    .map((f) => readLog(join(dir, 'playblocks-results', dirname(f))));
  const said = logs.flat().filter((e) => e.k === 'console' && e.msg.includes('from the page given'));
  assert.equal(said.length, 1);
});
