// A secret that a page, a file or a message writes in its own way: a form's address writes a space as `+`,
// markup an `&` as `&amp;`, a locator in quotes a `'` as `\'`, JSON a `"` as `\"`, and one of these stands
// in another (JSON in an attribute, in an address, in JSON a page shows). A test meets its secret in each,
// one it knows from its first line and one that only its last line says is a secret, and no file of the run
// holds a word of it. Nor does one where boxes of a page hold a group of it each, or where the watch cuts it.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';

const KEYS = {
  words: 'Hjelqvist mandolinz 4471 zephyrwick',
  amp: 'Fjordkelp&Vexquill99',
  quote: "Mjolqrit'Vexbrand77",
  'double quote': 'Grzwolfin"Quvpstqj55',
  backslash: 'Ptarmqan\\Wyzgrel66',
  lines: 'Vqltzarn\nxumbrmwq 31',
};

const SPEC = `import { data, expect, pb, profile, test } from 'playblocks';
// Put together from its letters, so that no piece of it stands in a file of the project.
const KEYS = ${JSON.stringify(Object.fromEntries(Object.entries(KEYS).map(([way, key]) => [way, [...key]])))};
const T = { timeout: 200 };
const caught = (act) => act().then(() => { throw new Error('nothing failed'); }, () => undefined);
const markup = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const form = (key) => new URLSearchParams({ q: key }).toString();
for (const [way, letters] of Object.entries(KEYS))
  for (const known of ['words', 'double quote', 'lines'].includes(way) ? [true, false] : [false])
    test(way + (known ? ' known' : ' late'), async ({ page }) => {
      profile({ timeline: 'dense' });
      const key = letters.join('');
      const keep = async () => {
        data.set('raw', key);
        await pb('save {{raw}} kept secret as "key"');
      };
      if (known) await keep();
      const json = JSON.stringify({ key });
      await page.context().route('https://shop.test/**', (r) => r.request().url().includes('/gone') ? r.abort() :
        r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Shop</title><form action=/find><input name=q aria-label=Find>' +
          '<button>Go</button></form><p>for ' + markup(key) + ' end</p><i data-props="' + markup(json) + '" title="' + markup(key) + '">i</i>' +
          '<iframe srcdoc="' + markup('<p title="' + markup(key) + '">in ' + markup(key) + '</p>') + '"></iframe>' +
          '<pre>' + markup(json) + '</pre><pre>' + markup(JSON.stringify(json)) + '</pre>' }));
      await page.goto('https://shop.test/');
      // A form writes it into the address the browser goes to.
      await page.evaluate((v) => { document.querySelector('input').value = v; document.querySelector('form').submit(); }, key);
      await page.waitForURL('**/find?q=*');
      await page.evaluate((v) => { document.cookie = 'told=' + encodeURIComponent(v); console.log(document.cookie, location.href); }, json);
      const other = await page.context().newPage();
      await caught(() => other.goto('https://shop.test/gone?' + form(key) + '&page=2'));
      await other.close();
      await page.goto('https://shop.test/find?' + form(key));
      await caught(() => page.waitForRequest('https://shop.test/never?' + form('x'.repeat(5) + key), T));
      await caught(() => page.getByText(key).nth(7).click(T));
      await pb('click the "Go" Button');
      await test.info().attach('page', { body: await page.content(), contentType: 'text/html' });
      await test.info().attach('told', { body: 'as ' + JSON.stringify(json) + ' and ' + JSON.stringify(JSON.stringify(json)), contentType: 'text/plain' });
      test.info().annotations.push({ type: key, description: 'for ' + key });
      expect.soft('pre' + key + 'end').toBe('x');
      await expect.soft(page.getByText(key).nth(7)).toBeVisible(T);
      if (!known) await keep();
      await pb('verify the "Nope" Button is visible', T);
      throw new Error('over at https://shop.test/find?' + form(key));
    });
`;

test('no file of a run holds a secret that is written another way there', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 2, reporter: [['playblocks/reporter'],
  ['json', { outputFile: 'own.json' }], ['junit', { outputFile: 'junit.xml' }], ['html', { open: 'never' }]] });
`,
    't.spec.ts': SPEC,
  });
  const said = await runTests(dir, {}).then(
    () => 'passed',
    (e: Error) => e.message,
  );
  assert.match(said, /^9 failed, 0 passed/);
  const files = filesLeft(dir)
    // Playwright's trace is its own, and holds what the test did as it was done.
    .filter(([p]) => !p.includes('trace.zip!'))
    // Any four letters stand somewhere in bytes written as text.
    .map(([p, text]) => [p, text.replace(/[\w+/=]{200,}/g, '')]);
  const told = files.flatMap(([p, text]) =>
    Object.values(KEYS).flatMap((key) =>
      (key.match(/[a-z]{5,}/gi) ?? [])
        .flatMap((word) => Array.from({ length: word.length - 4 }, (_, i) => word.slice(i, i + 5)))
        .map((piece) => text.indexOf(piece))
        .filter((at) => at >= 0)
        // The first of its pieces that stands there tells enough.
        .slice(0, 1)
        .map((at) => `${p}: …${text.slice(Math.max(0, at - 90), at + 40)}…`),
    ),
  );
  assert.deepEqual(told.slice(0, 40), []);
  // Each came to its last line, and what stands round the secret in an address stays.
  const records = files.filter(([p]) => /record\.json$/.test(p)).map(([, text]) => JSON.parse(text));
  assert.equal(records.length, 9);
  for (const r of records) {
    assert.match(r.errors.at(-1).msg, /^Error: over at https:\/\/shop\.test\/find\?q=\*{6}$/m, r.test.title);
    assert.ok(JSON.stringify(r).includes('https://shop.test/gone?q=******&page=2'), r.test.title);
  }
});

test('nor one the page shows in boxes, in parts or in capitals that the test did not type, or cut between two of its words by the watch', async (t) => {
  const words = 'Zebru qvilt 48 mqrbza';
  const boxes = ['LIC-TR4V', 'Q9ZK', '2MW7'].map(
    (part, i) => `<label>P${i + 1} <input value="${part}"></label>`,
  );
  // Shown to whoever it was made for: in capitals, a group in each of some parts one may write in, and in
  // fields that a style shows from the right.
  const made = `<p>Key WD7K-Q3XP-9RB2 is yours</p><p id="parts">${['WD7K', 'Q3XP', '9RB2']
    .map((part) => `<span contenteditable>${part}</span>`)
    .join('')}</p><div style="display:flex;flex-direction:row-reverse">${['5FJ8', 'VN6T', 'MZ4P']
    .map((part, i) => `<input aria-label="T${i}" value="${part}">`)
    .join('')}</div>`;
  const nine = `${'word '.repeat(9)}${words} and more`;
  const dir = freshProject(t, {
    'playwright.config.ts': `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['playblocks/reporter'], ['json', { outputFile: 'own.json' }]] });
`,
    't.spec.ts': `import { maskText, pb, profile, test } from 'playblocks';
test('boxes', async ({ page }) => {
  profile({ timeline: 'dense' });
  await page.setContent(process.env.PAGE);
  await pb('log "{{secret:KEY}} {{secret:WORDS}} {{secret:MADE}} {{secret:TURNED}}"');
  await pb('click the 1st Button');
  await page.locator('textarea').fill('word '.repeat(37) + process.env.PLAYBLOCKS_SECRET_WORDS + ' and more');
  await page.locator('textarea').press('Tab');
  await page.waitForTimeout(400);
  await pb('save the "P1" Textbox value as "p", then log "{{p}}"');
  await pb('verify the "P2" Textbox is "wrong"', { timeout: 200 });
  throw new Error('over');
});
// A group that boxes held is a word like any other to the next test, in the same process too.
test('after', async () => {
  const group = ['Q9', 'ZK'].join('');
  if (maskText('of ' + group) !== 'of ' + group) throw new Error('still masked');
});
`,
  });
  const env = {
    ...process.env,
    PLAYBLOCKS_SECRET_KEY: 'tr4v-q9zk-2mw7',
    PLAYBLOCKS_SECRET_WORDS: words,
    PLAYBLOCKS_SECRET_MADE: 'wd7k-q3xp-9rb2',
    PLAYBLOCKS_SECRET_TURNED: 'mz4p-vn6t-5fj8',
    // No piece of them stands in a file of the project.
    PAGE: `<div>${boxes.join('')}</div>${made}<button onclick="said.className = 'on'">${nine}</button>
      <label>Note <textarea></textarea></label><pre id="said">${nine}</pre>`,
  };
  await assert.rejects(runTests(dir, {}, env), /1 failed, 1 passed/);
  const files = filesLeft(dir);
  assert.deepEqual(standsIn(files, /TR4V|Q9ZK|2MW7|Zebru|qvilt|mqrbza|WD7K|Q3XP|9RB2|MZ4P|VN6T|5FJ8/gi), []);
  const watched = files.find(([p]) => p.endsWith('watch.ndjson'))?.[1] ?? '';
  assert.match(watched, /"where":\["pre \\"(?:word ){9}\*{6}…\\" #said"/);
  assert.match(watched, /"value":"(?:word ){37}\*{6}…"/);
});

test('a rerun of changes that held a secret, and are kept without it, says so and runs nothing', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    't.spec.ts': "import { test } from 'playblocks';\ntest('a', () => {});\n",
    '.gitignore': 'node_modules\n.playblocks\nplayblocks-results\ntest-results\n',
  });
  const git = (...args: string[]) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@x', ...args], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'base');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const rerun = async (env: Record<string, string>) => {
    await runTests(dir, {}, { ...process.env, ...env });
    const [newest] = (await cli('records', 'list')).items as { id: string }[];
    return cli('records', 'rerun', newest.id);
  };
  writeFileSync(
    join(dir, 't.spec.ts'),
    "import { test } from 'playblocks';\ntest('a', () => { 'Vqltzarn'; });\n",
  );
  const said = await rerun({ PLAYBLOCKS_SECRET_KEY: 'Vqltzarn' });
  assert.ok(!said.ok && /hold a secret and are kept without it/.test(said.err!.msg), JSON.stringify(said));
  assert.equal(git('worktree', 'list').trim().split('\n').length, 1);
  const again = await rerun({ PLAYBLOCKS_SECRET_KEY: 'Wyzgrel66' });
  assert.ok(again.ok, JSON.stringify(again.err));
});
