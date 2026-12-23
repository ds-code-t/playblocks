// What a line that leads to another browser, tab or app takes with it: the flow it runs looks there, a thing
// kept there is looked for there, a value read off one is read there, a tab it opens is of that browser, and
// what appears in a browser is told of the step that was in it.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { readLog } from '../records/index.ts';

const PLACES = `import { expect } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { data, flow, pb, profile, resolve, test } from 'playblocks';

const ROWS = {
  Main: ['Ada', 'Bo', 'Cy'],
  Tabby: ['Tia', 'Una', 'Vic'],
  Alice: ['Kim', 'Lee', 'Max'],
};
type Name = keyof typeof ROWS;
const html = (name: Name) =>
  \`<title>\${name}</title><a href="#">Over</a><table>\${ROWS[name].map((x) => \`<tr><td>\${x}</td><td><button onclick="this.textContent = 'Went'">Go</button></td></tr>\`).join('')}</table>
  <h2>More</h2><a href="#">Under</a><button onclick="setTimeout(() => (out.textContent = 'Sent by \${name}'), 60)">Send</button><div id="out" role="status" style="height:40px;font-size:30px"></div>\`;
const url = (name: Name) => \`data:text/html,\${encodeURIComponent(html(name))}\`;

/** The test's own browser in focus with two tabs, "Alice" beside it, the "Orders" App open behind. */
async function open(page: Page, context: BrowserContext): Promise<void> {
  await page.goto(url('Main'));
  await (await context.newPage()).goto(url('Tabby'));
  await pb('switch to the 1st Tab');
  await pb(\`open a new Browser as "Alice", then navigate to "\${url('Alice')}"\`);
  await pb('open the "Orders" App, then switch to the 1st Browser');
}
const first = async () => {
  await pb('save the 1st Cell as "cell"', { timeout: 1500 });
  return resolve('{{cell}}') as string;
};
/** What a line gives as "v", a flow it runs too. */
async function gives(line: string, nested?: string): Promise<unknown> {
  data.test.set('v', 'nothing');
  const under = nested ? async () => void (await pb(nested, { timeout: 1500 })) : undefined;
  await pb(line, { timeout: 1500 }, under);
  return resolve('{{test: v}}');
}
/** Whether a check holds, and what it fails with. */
const holds = (line: string) => pb(line, { timeout: 600 }).then(() => 'holds', (e: Error) => e.message);

const SAVE = 'save the 1st Cell to the test as "v"';
flow('Read', async () => void (await pb(SAVE, { timeout: 1500 })));
flow('Read below', async () => void (await pb('save the 1st Link to the test as "v"', { timeout: 1500 })));
flow('Pick', async () => void (await pb('click the 1st "Go" Button', { timeout: 1500 })));
flow('Go to Alice', async () => void (await pb('switch to the "Alice" Browser')));

test('a flow looks where the line that runs it has led to', async ({ page, context }) => {
  await open(page, context);
  for (const [place, there] of [
    ['in the "Orders" App', 'Bread'],
    ['in the 2nd Row in the "Orders" App', 'Milk'],
    ['in the "Alice" Browser', 'Kim'],
    ['in the "Alice" Browser, in the 2nd Row', 'Lee'],
    ['in the "Tabby" Tab', 'Tia'],
    ['in the 2nd Row', 'Bo'],
    ['not in the 1st Row', 'Bo'],
    ['for every Row in the "Orders" App', 'Eggs'],
    ['for every Row', 'Cy'],
    ['if "1" is "1"', 'Ada'],
  ]) {
    // On one line, and as a step under its colon.
    expect(await gives(\`\${place}, run "Read"\`), place).toBe(there);
    expect(await gives(\`\${place}:\`, 'run "Read"'), place).toBe(there);
    expect(await gives(\`\${place}:\`, SAVE), place).toBe(there);
    expect(await first()).toBe('Ada');
  }
  await pb('in the 2nd Row, run "Pick"');
  expect(await page.locator('td button').allTextContents()).toEqual(['Go', 'Went', 'Go']);
  // A place that is no element: what stands below something.
  expect(await gives('below the "More" Heading, run "Read below"')).toBe('Under');
  expect(await gives('below the "More" Heading:', 'save the 1st Link to the test as "v"')).toBe('Under');
});

test('a flow in the background keeps the place it was started in, and the line goes on where a flow went', async ({ page, context }) => {
  await open(page, context);
  data.test.set('v', 'nothing');
  await pb('in the 3rd Row in the "Orders" App, run "Read" in the background, then in the 1st Browser, ensure the 1st Cell is "Ada"');
  await pb('wait for the "Read" Step');
  expect(resolve('{{test: v}}')).toBe('Eggs');
  expect(await gives(\`in the "Orders" App, run "Read", then \${SAVE}\`)).toBe('Bread');
  expect(await gives(\`in the "Orders" App, run "Go to Alice", then \${SAVE}\`)).toBe('Kim');
  expect(await first()).toBe('Kim');
});

test('a thing kept in another browser, tab or app is a place there', async ({ page, context }) => {
  await open(page, context);
  await pb('save the 2nd Row in the "Alice" Browser as "alice"');
  await pb('save the 2nd Row in the "Orders" App as "order"');
  await pb('save the 3rd Row in the "Tabby" Tab as "tab"');
  await pb('save the 2nd Row as "own"');
  for (const [from, here] of [['the 1st Browser', 'Ada'], ['the "Orders" App', 'Bread']]) {
    await pb(\`switch to \${from}\`);
    for (const [name, there] of [['alice', 'Lee'], ['order', 'Milk'], ['tab', 'Vic'], ['own', 'Bo']]) {
      const at = \`in {{\${name}}}\`;
      expect(await gives(\`\${at}, \${SAVE}\`), at).toBe(there);
      expect(await gives(\`\${at}:\`, SAVE), at).toBe(there);
      expect(await gives(\`\${at}, run "Read"\`), at).toBe(there);
      expect(await gives(\`in the 1st Row, 2 times, \${at}, \${SAVE}\`), at).toBe(there);
      expect(await gives(\`if "1" is "2", log "a", else \${at}, \${SAVE}\`), at).toBe(there);
      let cells = 0;
      await pb(\`for every Cell \${at}:\`, async () => void cells++);
      expect(cells, at).toBeGreaterThan(1);
      expect(await first()).toBe(here);
    }
    // What it is near is looked for there too.
    expect(await gives(\`below {{alice}}, \${SAVE}\`)).toBe('Max');
    // Two of them in two places are no one place.
    expect(await holds('in {{alice}} and in {{order}}, click the 1st Cell')).toContain('kept in two browsers or apps');
    expect(await first()).toBe(here);
  }
});

test('a value held against one read off a thing kept elsewhere is read there', async ({ page, context }) => {
  await open(page, context);
  await pb('save the 1st Row in the "Alice" Browser as "alice"');
  await pb('save the 1st Row in the "Orders" App as "order"');
  await pb('save the 1st Row as "own"');
  expect(await holds('ensure the 1st Cell text equals the 1st Cell text in {{alice}}')).toContain('it is "Ada"');
  expect(await holds('ensure the 1st Cell text equals the 1st Cell text in {{order}}')).toContain('it is "Ada"');
  expect(await holds('ensure the 1st Cell text is not the 1st Cell text in {{alice}}')).toBe('holds');
  expect(await holds('ensure the 1st Cell text equals the 1st Cell text in {{own}}')).toBe('holds');
  expect(await holds('ensure "Kim" equals the 1st Cell text in {{alice}}')).toBe('holds');
  expect(await holds('ensure the 1st Cell text in {{alice}} equals the 1st Cell text in {{order}}')).toContain('it is "Kim"');
  expect(await holds('ensure the 1st Cell text in {{alice}} equals the 1st Cell text in {{alice}}')).toBe('holds');
  expect(await gives('if the 1st Cell text equals the 1st Cell text in {{alice}}, save "yes" to the test as "v", else save "no" to the test as "v"')).toBe('no');
  await pb('switch to the "Orders" App');
  expect(await holds('ensure the 1st Cell text equals the 1st Cell text in {{alice}}')).toContain('it is "Bread"');
  expect(await holds('ensure the 1st Cell text equals the 1st Cell text in {{order}}')).toBe('holds');
  await pb('switch to the 1st Browser');
  // A text to hold against, in a description and a loop's set too: a thing over there is inside nothing here.
  for (const kim of ['the 1st Cell text in {{alice}}', 'the 1st Cell text in the "Alice" Browser']) {
    expect(await holds(\`ensure the 1st Row contains \${kim}\`), kim).toContain('it holds for 0 of 1');
    expect(await holds(\`click the Row containing \${kim}\`), kim).not.toBe('holds');
    expect(await gives(\`for every Row not containing \${kim}, \${SAVE}\`), kim).toBe('Cy');
  }
  expect(await gives(\`for every Row containing the 1st Cell text in {{own}}, \${SAVE}\`)).toBe('Ada');
  // Where one page is to hold both, or one side says nothing of where it is, the line is refused.
  expect(await holds('ensure the 1st Cell is the 1st Cell in {{alice}}')).toContain('nothing says that both are in one place');
  expect(await holds('ensure the 1st Cell is the 1st Cell in {{own}}')).toBe('holds');
  expect(await holds('ensure the 1st Cell text in {{alice}} equals the 1st Cell text')).toContain('one side was kept in another browser or app');
  expect(await holds('in {{alice}}, ensure the 1st Cell is the 1st Cell in {{alice}}')).toBe('holds');
  expect(await first()).toBe('Ada');
});

test('a new tab is opened in the browser in focus, and the steps go on in it', async ({ page, context }) => {
  await open(page, context);
  await pb(\`open a new Tab, then navigate to "\${url('Alice')}"\`);
  expect(context.pages().length).toBe(3);
  expect(await first()).toBe('Kim');
  await pb('close the Tab');
  expect(await first()).toBe('Ada');
  // In another browser, for that line; and from an app, whose place it takes.
  await pb(\`in the "Alice" Browser, open a new Tab, navigate to "\${url('Tabby')}"\`);
  expect(context.pages().length).toBe(2);
  await pb('switch to the "Orders" App, then switch to the 1st Browser, then switch to the "Orders" App');
  await pb(\`open a new Tab, then navigate to "\${url('Tabby')}"\`);
  expect(await first()).toBe('Tia');
  expect(context.pages().length).toBe(3);
});

for (const bell of ['light', 'heavy'] as const)
  test(\`what appears in a browser is of the step that was in it, with the \${bell} bell\`, async ({ page, context }) => {
    profile({ timeline: { bell } });
    await open(page, context);
    for (let k = 0; k < 2; k++) {
      await pb('click the "Send" Button in the "Alice" Browser');
      // The test goes on in its own browser before Alice's bell has looked.
      await pb('click the 1st "Go" Button');
      await pb('wait for 700 milliseconds');
      await pb('in the "Alice" Browser, reload the page');
      await pb('click the "Send" Button');
      await pb('in the "Alice" Browser, ensure the 1st Cell is "Kim"');
      await pb('wait for 700 milliseconds');
      await page.reload();
    }
  });

for (const bell of ['light', 'heavy'] as const)
  test(\`what a press brings is of that press, however soon the next one comes, with the \${bell} bell\`, async ({ page }) => {
    profile({ timeline: { bell } });
    // Each button adds a line of its own as it is pressed.
    const presses = [...'ABCDEFGH'];
    const answers = presses.map((k) => \`<button onclick="out.insertAdjacentHTML('beforeend', '<p role=status>Said \${bell} \${k}</p>')">\${k}</button>\`).join(' ');
    await page.goto(\`data:text/html,\${encodeURIComponent(\`<title>Presses</title><style>p { margin: 0; font-size: 26px }</style>\${answers}<div id="out"></div>\`)}\`);
    for (const k of presses) await pb(\`click the "\${k}" Button\`);
    await pb('wait for 700 milliseconds');
  });
`;

test('a line takes with it what it leads to', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/ledplace.spec.ts': PLACES,
  });
  // The app is a recorded window (a tree of UI Automation), so this runs on every machine.
  const window = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window });
  assert.deepEqual([s.passed, s.failed, s.flaky], [9, 0, 0], JSON.stringify(s.failures, null, 1));
  const logs = readdirSync(join(dir, 'playblocks-results'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('log.jsonl'))
    .map((f) => readLog(join(dir, 'playblocks-results', dirname(f))));
  // Each row of what appeared, its picture and the page kept as it did, with its step.
  const appeared = (said: RegExp) =>
    logs.flatMap((log) =>
      log.flatMap((e) => {
        const by = said.exec(`${e.msg} ${JSON.stringify(e.d ?? {})}`)?.[1];
        return by && e.k !== 'step'
          ? [{ by, k: e.k, step: log.find((x) => x.k === 'step' && x.st === e.st)?.msg ?? '' }]
          : [];
      }),
    );
  // In Alice's browser it is of the press there. In the test's own it may show as the wait begins, a step there too.
  const of: Record<string, string[]> = {
    Alice: ['click the "Send" Button in the "Alice" Browser'],
    Main: ['click the "Send" Button', 'wait for 700 milliseconds'],
  };
  const sent = appeared(/status "Sent by (\w+)/);
  for (const by of Object.keys(of))
    assert.ok(
      sent.some((e) => e.by === by && e.k === 'dom'),
      by,
    );
  assert.deepEqual(
    sent.filter((e) => !of[e.by].includes(e.step)),
    [],
  );
  // Never of a step before the press. The light bell looks at the page now and then, so it sees most of them
  // when the next press is under way: they are of the press that brought them all the same.
  const said = appeared(/status "Said (\w+ \w)/).map(({ by, step }) => {
    const [bell, press] = by.split(' ');
    return { bell, press, of: /"(\w)" Button/.exec(step)?.[1] ?? 'the wait' };
  });
  assert.deepEqual(
    said.filter((e) => e.of < e.press),
    [],
  );
  const light = said.filter((e) => e.bell === 'light');
  const own = light.filter((e) => e.of === e.press);
  assert.ok(own.length > light.length * 0.6, JSON.stringify(light));
});
