// What Playwright cuts before PlayBlocks sees it: in what it waited for it tells an element by the first
// letters of its text and of its attributes, in the locators it suggests by the first words of its name,
// in its reports a call's value by its first letters, an address it waits for too, and a failed request by
// the start of its reply; a locator leaves out the number a name begins with, and a line break is `↵`. A
// page shows a key across each such place, in plain code and in a line of PlayBlocks', a failure or one
// the test caught, and no file of the run holds how the key begins, or a word of it.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['playblocks/reporter'],
  ['json', { outputFile: 'own.json' }], ['junit', { outputFile: 'junit.xml' }], ['html', { open: 'never' }]] });
`;
/**
 * Known from the test's first line, at its end alone, of several words, a secret of the run's from its start,
 * and two that begin with a number, known at the end.
 */
const KEYS = {
  known: 'Quokka-99-wombat-77',
  late: 'Xumbat+31+dzyngo+58',
  words: 'Zebru qvilt 48 mqrbza',
  given: "Ibqx'41-hvronk-63",
  'late number': '7304-Fqrnok-58-wumbxt',
  'late words': '58 Pxlqcan dwnzs 41 hqrbor',
};
/** One of several lines, with a quote and a backslash in it. */
const LINES = 'Vqltz "9" xumbr\\\nmwqornz 31 drwzzk\nplqvenx';

test('no beginning of a secret is left where Playwright cuts a text', async (t) => {
  const server = createServer((req, res) => {
    res.statusCode = 500;
    // Cut at the 997th letter of the one, at the 1000th of the other.
    res.end('word '.repeat(196) + (req.url === '/known' ? KEYS.known : `word ${KEYS.words}`).padEnd(60, '.'));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `import { data, expect, pb, test } from 'playblocks';
// Put together from its letters, so that no piece of it stands in a file of the project.
const KEYS = ${JSON.stringify(Object.fromEntries(Object.entries(KEYS).map(([way, key]) => [way, [...key]])))};
const LINES = ${JSON.stringify([...LINES])};
const pad = (n) => 'word '.repeat(n).slice(0, n);
const T = { timeout: 200 };
const open = async (page, body) => {
  await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html',
    body: '<!doctype html><title>Shop</title><body style="font:16px sans-serif">' + body }));
  await page.goto('https://shop.test/');
};
const caught = async (act) => {
  const failed = await act().then(() => false, () => true);
  if (!failed) throw new Error('nothing failed');
};
const each = (name, act) => {
  for (const [way, letters] of Object.entries(KEYS))
    test(way + ' ' + name, async ({ page }) => {
      const key = letters.join('');
      const keep = () => way === 'given' ? undefined : pb('save "' + key + '" kept secret as "key"');
      const late = way.startsWith('late');
      if (!late) await keep();
      try {
        await act(page, key);
      } finally {
        if (late) await keep();
      }
    });
};
each('waited for', async (page, key) => {
  await open(page, '<input id=t><button id=a disabled>' + pad(35) + key + ' end</button>' +
    '<button id=b disabled data-note="' + pad(465) + key + ' end">Go</button>' +
    ['Ada', 'Bob'].map((n) => '<button class=c>' + n + ' ' + pad(15) + key + ' end</button>').join('') +
    ['Cy', 'Di'].map((n) => '<label>' + n + ' ' + pad(15) + key + ' end <input type=number></label>').join('') +
    // It begins with the key, which the markup breaks over lines.
    ['Ed', 'Flo'].map((n) => '<button class=d>' + key.replaceAll(' ', '\\n   ') + ' for ' + n + '</button>').join(''));
  await page.locator('#t').fill(pad(190) + key);
  await caught(() => page.getByText(pad(180) + key).click(T));
  await caught(() => page.locator('#b').click(T));
  await caught(() => page.locator('.c').click(T));
  await caught(() => page.getByRole('spinbutton').click(T));
  await caught(() => page.locator('.d').click(T));
  for (const to of ['https://shop.test/' + 'x'.repeat(20) + key, new RegExp('shop.*' + 'x'.repeat(30) + key.replace(/[+]/g, '\\\\+'))])
    await caught(() => page.waitForResponse(to, T));
  await caught(() => page.waitForRequest('https://shop.test/?q=' + 'x'.repeat(14) + encodeURIComponent(key), T));
  for (const to of ['https://shop.test/' + 'x'.repeat(22) + key, '/nowhere']) await caught(() => page.waitForURL(to, T));
  await page.locator('#a').click(T);
});
each('covered', async (page, key) => {
  await open(page, '<button id=a>Go</button><div style="position:fixed;inset:0;background:#eee">' + pad(35) + key + ' end</div>');
  await caught(() => page.locator('#a').click(T));
  await pb('click the "Go" Button', T);
});
// Of several lines, with a quote and a backslash in it: a check of the runner's own compares it line by line,
// in colours, and its page of the failure writes it as JSON does.
test('compared', async ({ page }) => {
  const key = LINES.join('');
  await open(page, '<button>for' + key.replaceAll('<', '&lt;') + 'end</button><pre>' + key + '</pre>');
  expect.soft('one\\n' + key + '\\ntwo').toBe('one\\nother\\ntwo');
  expect.soft('for' + key + 'end').toBe('x');
  await expect.soft(page.locator('pre')).toHaveText('x', T);
  data.set('raw', key);
  await pb('save {{raw}} kept secret as "key"');
});
test('a reply', async ({ page }) => {
  await pb('save "' + KEYS.known.join('') + '" kept secret as "key"');
  await pb('save "' + KEYS.words.join('') + '" kept secret as "words"');
  const url = 'http://127.0.0.1:${(server.address() as AddressInfo).port}/';
  expect.soft(await page.request.get(url + 'words')).toBeOK();
  // A long text of one word, in a run that knows a secret: told whole, and in a time that goes by its length.
  expect.soft('[' + '{"id":41,"at":"x/y"},'.repeat(15_000) + KEYS.known.join('')).toBe('x');
  await page.request.get(url + 'known', { failOnStatusCode: true });
});
`,
  });
  const said = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_GIVEN: KEYS.given }).then(
    () => 'passed',
    (e: Error) => e.message,
  );
  assert.match(said, /^14 failed, 0 passed/);
  // Playwright's trace is its own, and holds what the test did as it was done.
  const files = filesLeft(dir)
    .filter(([p]) => !p.includes('trace.zip!'))
    // Any four letters stand somewhere in bytes written as text.
    .map(([p, text]) => [p, text.replace(/[\w+/=]{200,}/g, '')]);
  // Four letters of any of a key's words, wherever they stand.
  const pieces = [...Object.values(KEYS), LINES].flatMap((key) =>
    (key.match(/[a-z]{4,}/gi) ?? []).flatMap((word) =>
      Array.from({ length: word.length - 3 }, (_, i) => word.slice(i, i + 4)),
    ),
  );
  const told = files.flatMap(([p, text]) =>
    pieces.flatMap((piece) => {
      const at = text.indexOf(piece);
      return at < 0 ? [] : [`${piece} in ${p}: …${text.slice(Math.max(0, at - 90), at + 30)}…`];
    }),
  );
  assert.deepEqual(told.slice(0, 40), []);
  // Nor is anything left that was told of them from one process to the other.
  const left = files.filter(([p]) => p.includes('.playblocks-events/')).map(([, text]) => text);
  assert.ok(left.length === 14 && left.every((text) => !text.includes('"type":"secrets"')));
  // What stood in front of the key is told as Playwright tells it.
  const page = files.find(([p]) => /t-known-waited-for\/error-context\.md$/.test(p))?.[1];
  assert.match(page ?? '', /locator resolved to <button id="a" disabled>(?:word ){7}\*{6}…<\/button>/);
});
