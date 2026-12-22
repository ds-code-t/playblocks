// Where a line leads: a browser, a tab or an app named in front of it holds the rest of the line, its
// conditions and loops and the steps nested under its colon, and then the test is back where it was. The
// lines are made of every pair of an opener, a loop, a condition and a mode word, written on one line and
// one under the other, and each is held against the place it says.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PLACES = `import { expect } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { data, pb, resolve, test } from 'playblocks';

const ROWS = {
  Main: ['Ada', 'Bo', 'Cy'],
  Tabby: ['Tia', 'Una', 'Vic'],
  Alice: ['Kim', 'Lee', 'Max'],
  Orders: ['Bread', 'Milk', 'Eggs'],
};
type Name = keyof typeof ROWS;
const html = (name: Name) =>
  \`<title>\${name}</title><table>\${ROWS[name].map((x) => \`<tr><td>\${x}</td><td>x</td></tr>\`).join('')}</table>
  <button onclick="document.title = confirm('Sure?') ? 'Yes' : 'No'">Ask</button>
  <button onclick="this.textContent = 'Went'">Go</button><a href="data:text/plain,hi" download="\${name}.txt">Get</a>\`;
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
/** What the steps nested under these lines, one under the other, read, pass by pass. */
async function under(...lines: string[]): Promise<string> {
  const seen: string[] = [];
  const go = async (i: number): Promise<void> =>
    i === lines.length ? void seen.push(await first()) : void (await pb(lines[i], { timeout: 1500 }, () => go(i + 1)));
  await go(0);
  return seen.join(' ');
}
/** What a line gives as "v". */
async function gives(line: string): Promise<unknown> {
  data.set('v', 'nothing');
  await pb(line, { timeout: 1500 });
  return resolve('{{v}}');
}
/** A line whose mode word takes a colon after it, the others a comma. */
const line = (words: string[]) =>
  words.map((w, i) => (i === words.length - 1 ? \`\${w}:\` : \`\${w}\${w === 'try' ? ':' : ','} \`)).join('');

/** A place, and the rows of it a word goes through. */
interface At {
  in: Name;
  row?: number;
}
const cell = (at: At) => ROWS[at.in][at.row ?? 0];
/** Each word: what it says in a place, and the places the rest of its line runs in. */
const WORDS: ((at: At) => { say: string; to: At[] })[] = [
  () => ({ say: 'in the "Alice" Browser', to: [{ in: 'Alice' }] }),
  () => ({ say: 'in the "Orders" App', to: [{ in: 'Orders' }] }),
  () => ({ say: 'in the 2nd Row in the "Alice" Browser', to: [{ in: 'Alice', row: 1 }] }),
  () => ({ say: 'for every Row in the "Orders" App', to: [0, 1, 2].map((row) => ({ in: 'Orders', row })) }),
  (at) => (at.row === undefined ? { say: 'in the 3rd Row', to: [{ ...at, row: 2 }] } : { say: '1 times', to: [at] }),
  (at) => ({ say: '2 times', to: [at, at] }),
  (at) => ({ say: 'for all of {{twice}}', to: [at, at] }),
  (at) => ({ say: \`if the 1st Cell is "\${cell(at)}"\`, to: [at] }),
  () => ({ say: 'if the 1st Cell is "Nobody"', to: [] }),
  (at) => ({ say: 'try', to: [at] }),
];

for (const from of ['Main', 'Orders'] as Name[])
  test(\`every pair of words, from \${from}\`, async ({ page, context }) => {
    test.setTimeout(240_000);
    await open(page, context);
    if (from === 'Orders') await pb('switch to the "Orders" App');
    data.set('twice', ['a', 'b']);
    const wrong: string[] = [];
    for (const [i, a] of WORDS.entries())
      for (const [j, b] of WORDS.entries()) {
        const one = a({ in: from });
        const at = one.to[0] ?? { in: from };
        const two = b(at);
        // A condition names one cell: over several rows only the first has it.
        const to = one.to.flatMap((x) => {
          if (two.say.startsWith('if') && cell(x) !== cell(at)) return [];
          return b(x).to;
        });
        const want = to.map(cell).join(' ');
        // Written on one line from the one place, one under the other from the other.
        const whole = (i + j) % 2 === (from === 'Main' ? 0 : 1);
        const lines = whole ? [line([one.say, two.say])] : [line([one.say]), line([two.say])];
        const got = await under(...lines).catch((e: Error) => e.message.split('\\n')[0]);
        const back = await first().catch((e: Error) => e.message.split('\\n')[0]);
        if (got !== want || back !== ROWS[from][0])
          wrong.push(\`\${lines.join(' / ')} gave \${got}, not \${want}; then \${back}\`);
      }
    expect(wrong).toEqual([]);
  });

test('a tab in front of a line, and another browser by its place', async ({ page, context }) => {
  await open(page, context);
  expect(await under('in the "Tabby" Tab:')).toBe('Tia');
  expect(await under('in the "Tabby" Tab, in the 2nd Row, 2 times:')).toBe('Una Una');
  expect(await under('in the 2nd Row:', 'in the "Tabby" Tab, if the 1st Cell is "Tia":')).toBe('Tia');
  expect(await under('in the 2nd Browser, in the 2nd Row:')).toBe('Lee');
  expect(await under('in the other Browser:')).toBe('Kim');
  expect(await first()).toBe('Ada');
  // A line that fails there, and one that finds no such place, is back too.
  await pb('try: in the "Tabby" Tab, click the "Nope" Button', { timeout: 300 });
  await expect(pb('in the "Nope" Tab:', { timeout: 300 }, async () => {})).rejects.toThrow(/no tab titled/);
  expect(await first()).toBe('Ada');
});

test('on one line: its condition, a second browser in it, and back to where it started', async ({ page, context }) => {
  await open(page, context);
  await pb(\`open a new Browser as "Bob", then navigate to "\${url('Tabby')}", then switch to the 1st Browser\`);
  expect(await gives('in the "Alice" Browser, if the 1st Cell is "Kim" then save the 1st Cell as "v"')).toBe('Kim');
  expect(await gives('in the "Alice" Browser, click the "Go" Button, then in the "Bob" Browser, save the 1st Cell as "v"')).toBe('Tia');
  expect(await gives('in the 2nd Row, in the "Alice" Browser, click the "Went" Button, then in the Default Context, save the 1st Cell as "v"')).toBe('Ada');
  // A phrase with a place of its own is there alone: the row in front still holds after it.
  expect(await gives('in the 2nd Row, click the "Ask" Button in the "Alice" Browser, then accept the Dialog, then save the 1st Cell as "v"')).toBe('Bo');
  await pb('in the "Alice" Browser, ensure the title is "Yes"');
  await pb('in the "Bob" Browser, click the "Get" Link, then wait for the Download');
  await pb('click the "Get" Link in the "Alice" Browser, then wait for the Download');
  await pb('click the "Go" Button in the "Bob" Browser as "b", then track "{{b}}" under "named"');
  expect(await pb.test('the "Went" Button in the "Bob" Browser is visible')).toBe(true);
  expect(await first()).toBe('Ada');
});

test('a step that goes on from there stays where it went', async ({ page, context }) => {
  await open(page, context);
  await pb('in the "Alice" Browser:', async () => void (await pb('switch to the "Orders" App')));
  expect(await first()).toBe('Bread');
  // With the app in focus, a line in a browser is back in the app after it.
  expect(await under('in the "Alice" Browser:')).toBe('Kim');
  expect(await first()).toBe('Bread');
  await pb('in the 1st Browser, close the "Orders" App');
  expect(await first()).toBe('Ada');
  await pb('in the "Alice" Browser, close the Browser');
  expect(await first()).toBe('Ada');
  await pb('open a new Browser as "Bob", then switch to the 1st Browser');
  await pb(\`in the "Tabby" Tab, switch to the "Bob" Browser, navigate to "\${url('Alice')}"\`);
  expect(await first()).toBe('Kim');
});

test('each pass of a loop looks in its own row, wherever the pass before went', async ({ page, context }) => {
  await open(page, context);
  for (const [to, there] of [['"Tabby" Tab', 'Tia'], ['"Alice" Browser', 'Kim'], ['"Orders" App', 'Bread']]) {
    for (const every of ['for every Row', 'in every Row']) {
      const seen: string[] = [];
      await pb(\`\${every}:\`, async () => {
        seen.push(await first());
        await pb(\`switch to the \${to}\`);
        seen.push(await first());
      });
      // The last pass's steps went on from there, so the test is there.
      seen.push(await first());
      expect(seen).toEqual(['Ada', there, 'Bo', there, 'Cy', there, there]);
      await pb('switch to the 1st Browser, then switch to the 1st Tab');
    }
    expect(await gives(\`for every Row, save the 1st Cell as "v", then switch to the \${to}\`)).toBe('Cy');
    await pb('switch to the 1st Browser, then switch to the 1st Tab');
  }
  // A loop in an app goes back into it.
  await pb('switch to the "Orders" App');
  const seen: string[] = [];
  await pb('for every Row:', async () => {
    seen.push(await first());
    await pb('switch to the "Alice" Browser');
  });
  expect(seen).toEqual(['Bread', 'Milk', 'Eggs']);
  expect(await first()).toBe('Kim');
});

test('an else answers its if, whatever stood in between', async ({ page }) => {
  await page.goto(url('Main'));
  expect(await gives('if "1" is "2", in the 3rd Row, save the 1st Cell as "v", else save the 1st Cell as "v"')).toBe('Ada');
  expect(await gives('if "1" is "1", for every Row, save the 1st Cell as "v", else save "no" as "v"')).toBe('Cy');
  expect(await gives('if "1" is "2", try: save "a" as "v", else if "1" is "1", in the 2nd Row, save the 1st Cell as "v", else save "c" as "v"')).toBe('Bo');
  expect(await gives('if "1" is "2", if "1" is "1", save "a" as "v", else save "b" as "v", else save "c" as "v"')).toBe('c');
  // On lines of their own: a taken branch that ends in a loop or in a place is taken.
  const ran: string[] = [];
  for (const one of ['for every Row', 'in every Row', '2 times', 'in the 2nd Row']) {
    await pb('if "1" is "2":', async () => void ran.push('no'));
    await pb(\`if "1" is "1", \${one}:\`, async () => {});
    await pb('else:', async () => void ran.push(one));
  }
  expect(ran).toEqual([]);
});
`;

test('a line runs where it leads, and the test is back after it', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/colonplace.spec.ts': PLACES,
  });
  // The app is a recorded window (a tree of UI Automation), so this runs on every machine.
  const window = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window });
  assert.deepEqual([s.passed, s.failed, s.flaky], [7, 0, 0], JSON.stringify(s.failures, null, 1));
});
