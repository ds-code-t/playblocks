// What the code of a custom step or of a flow gives back, whatever it is: a press is the thing it was on, on a
// page and in the window of an app; a key keeps the thing too; what no record can hold is told in words, and
// goes to the test as it is; and what the code throws comes out with the line it failed in.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject, REPO } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const HEAD = `import { data, expect, flow, pb, resolve, test } from 'playblocks';
const NAMES = ['Ada', 'Bo', 'Cy'];
const ROWS = '<title>Rows</title><table>' + NAMES.map((n) =>
  '<tr aria-label="' + n + '"><td>' + n + '</td><td><button onclick="this.dataset.n = 1 + Number(this.dataset.n ?? 0)">Pick</button></td></tr>').join('') + '</table>';
const refused = (line: string, opts = {}) => pb(line, { timeout: 500, ...opts }).then(() => 'it ran', (e: Error) => e.message);
`;

const PRESSED = `${HEAD}
const pressed = (page) => page.locator('table button').evaluateAll((all) => all.map((b) => b.dataset.n ?? '0').join(''));
flow('Press Bo', () => pb('click the "Pick" Button in the "Bo" Row'));
flow('Two rows', () => pb('get the "Bo" Row and the "Cy" Row'));
flow('Seven', () => 7);
flow('Cy as buyer', () => pb('save the "Cy" Row as "buyer"'));

test('a list of presses is each of the things pressed', async ({ page }) => {
  await page.setContent(ROWS);
  await pb(\`get the "Ada" Row, then '(press two)', then click them\`);
  expect(await pressed(page)).toBe('022');
  await pb(\`get the "Ada" Row, then '(press two and count)', then ensure "{{it[1]}}" is "2"\`);
  expect(await pressed(page)).toBe('033');
});

test('the key of a run is what the run gave: a thing is that thing', async ({ page }) => {
  await page.setContent(ROWS);
  await pb('run "Press Bo" as "p"');
  await pb('click {{p}}, then ensure {{p}} contains "Pick"');
  expect(await pressed(page)).toBe('020');
  await pb('run "Two rows" as "t"');
  await pb('for every Row in {{t}}, click the "Pick" Button in it');
  await pb('click the "Pick" Button in {{t[1]}}');
  expect(await pressed(page)).toBe('032');
  await pb('save the "Bo" Row and the "Cy" Row as "saved"');
  expect(await refused('click {{t}}')).toBe(await refused('click {{saved}}'));
  await pb('run "Seven" as "s"');
  await pb('ensure "{{s}}" is "7"');
  // What it saved is under the key as before.
  await pb('run "Cy as buyer" as "c"');
  await pb('click the "Pick" Button in {{c.buyer}}');
  expect(await pressed(page)).toBe('033');
});

test('a press in the window of an app is the thing it was on', async ({ page }) => {
  await page.setContent(ROWS);
  await pb('open the "Orders" App');
  const label = async (line: string) => {
    await pb(line + ', then save its label as "w"');
    return String(resolve('{{w}}'));
  };
  const got = await pb('click the "Save" Button');
  expect(got).toMatchObject({ element: 'the "Save" Button', app: 'Orders' });
  expect(got).not.toHaveProperty('locator');
  for (const line of ["'(press save)'", 'run "Press save"', "'(press save in the app)'"])
    expect(await label('get the "Cancel" Button, then ' + line), line).toBe('Save');
  // So is a kept thing that a line gets, for a press too.
  await pb('save the "Save" Button as "s"');
  expect(await label('get the "Cancel" Button, then get {{s}}')).toBe('Save');
  expect(await label('get the "Cancel" Button, then get {{s}}, then click it')).toBe('Save');
  // Asked from a page, it is the app's still.
  await pb('switch to the 1st Browser');
  expect(await pb(\`'(press save in the app)' as "p", then click {{p}}\`)).toMatchObject({ app: 'Orders' });
});
flow('Press save', () => pb('click the "Save" Button'));
`;

const GIVEN = `${HEAD}
const page0 = 'http://shop.test/';
test.beforeEach(async ({ page }) => {
  await page.route(page0, (r) => r.fulfill({ contentType: 'text/html', body: ROWS }));
  await page.goto(page0);
});

test('what Playwright gives goes to the test as it is', async ({ page }) => {
  flow('Go', () => page.goto(page0));
  expect((await pb(\`'(go there)'\`)).status()).toBe(200);
  expect((await pb('run "Go"')).status()).toBe(200);
  expect(await (await pb(\`'(find the rows)'\`)).count()).toBe(3);
  expect(await pb(\`'(give the page)'\`)).toBe(page);
  // Under the name of its step it is that object still, and it is no data to save.
  await pb(\`'(give the page)'\`, { name: 'Page' });
  expect(await pb('get {{Page}}')).toBe(page);
  expect(await refused(\`'(give the page)', then save it as "at"\`)).toContain('"at" cannot be kept');
  await pb('run "Go" as "gone"');
  expect(resolve('{{gone.$status}}')).toBe('passed');
});

test('what holds itself does too', async () => {
  const ring = await pb(\`'(give a ring)'\`);
  expect(ring.me).toBe(ring);
  await pb(\`'(give a ring)', then ensure "{{it.a}}" is "1"\`);
  expect(await pb(\`'(give a big number)'\`)).toBe(12n);
});

test('what the code throws comes out with its line', async () => {
  const aborted = await pb(\`'(abort)'\`).catch((e) => e);
  expect(aborted.name).toBe('AbortError');
  expect(await refused(\`'(abort)'\`)).toContain('aborted');
  const shape = await pb(\`'(say it in JSON)'\`).catch((e) => e);
  expect(JSON.parse(shape.message.slice(shape.message.indexOf('[')))).toEqual([{ path: ['a'] }]);
  expect(shape.message).toContain('In the custom step "say it in JSON"');
});
`;

const step = (words: string, run: string): string =>
  `import { define, pb } from 'playblocks';\n\nexport default define('custom step', ${JSON.stringify(words)}, { run: ${run} });\n`;
const STEPS: [words: string, run: string][] = [
  [
    'press two',
    `async () => [await pb('click the "Pick" Button in the "Bo" Row'), await pb('click the "Pick" Button in the "Cy" Row')]`,
  ],
  [
    'press two and count',
    `async () => [await pb('click the "Pick" Button in the "Bo" Row and the "Pick" Button in the "Cy" Row'), 2]`,
  ],
  ['press save', `() => pb('click the "Save" Button')`],
  ['press save in the app', `() => pb('in the "Orders" App, click the "Save" Button')`],
  ['go there', `(_none, { page }) => page.goto('http://shop.test/')`],
  ['find the rows', `(_none, { page }) => page.getByRole('row')`],
  ['give the page', `(_none, { page }) => page`],
  ['give a ring', `() => { const ring: Record<string, unknown> = { a: 1 }; ring.me = ring; return ring; }`],
  ['give a big number', `() => 12n`],
  ['abort', `() => fetch('http://127.0.0.1:9/', { signal: AbortSignal.abort() })`],
  [
    'say it in JSON',
    `() => { throw Object.defineProperty(new Error(), 'message', { get: () => JSON.stringify([{ path: ['a'] }], null, 2) }); }`,
  ],
];

test('what the code of a step gives back and throws', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'profiles/default/profile.ts': "import { profile } from 'playblocks';\n\nexport default profile({});\n",
    ...Object.fromEntries(
      STEPS.map(([words, run]) => [`profiles/default/${words.replaceAll(' ', '-')}.ts`, step(words, run)]),
    ),
    'tests/pressed.spec.ts': PRESSED,
    'tests/given.spec.ts': GIVEN,
  });
  // The app is a recorded window, so this runs on every machine.
  const window = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window });
  assert.deepEqual([s.passed, s.failed, s.flaky], [6, 0, 0], JSON.stringify(s.failures, null, 1));
  // The record tells in words what no JSON holds.
  const records = filesLeft(dir)
    .filter(([path]) => path.endsWith('record.json'))
    .map(([, text]) => text)
    .join('');
  assert.match(records, /"value": "<ref \*1> \{ a: 1, me: \[Circular \*1\] \}"/);
  assert.match(records, /"value": "12n"/);
});
