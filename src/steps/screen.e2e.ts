// A screen block's picture: recorded on the first run, compared on a later one, and taken without
// a style written onto the page's fields. The elements its steps act on: recorded and checked as the
// step found them, with nothing asked in the page's own world.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

test('a screen block records its picture, then compares how the page looks, writing no style onto its fields', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    's.spec.ts': `import { pb, screen, test } from 'playblocks';
const PAGE = \`<h1>Open account</h1><label>Account number <input id="acct"></label><button>Open</button>
<script>
  window.styled = 0;
  new MutationObserver((list) => { window.styled += list.length; })
    .observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
</script>\`;
const open = () => screen('Open account', async () => { await pb('click the "Open" Button'); }, { look: 'looks' });
test.describe.serial('a screen block', () => {
  for (const run of ['records', 'compares'])
    test(run, async ({ page }) => {
      await page.setContent(PAGE);
      await page.locator('#acct').focus();
      if (!(await open())) throw new Error('the screen block did not pass');
      const styled = await page.evaluate(() => (window as any).styled);
      if (styled) throw new Error(styled + ' style change(s) were made on the page');
    });
});
`,
  });
  await runTests(dir, {});
  assert.ok(existsSync(join(dir, 'screens', 'Open-account', 'screen.png')), 'the recorded picture');
  assert.ok(existsSync(join(dir, 'screens', 'Open-account', 'elements.json')), 'the recorded elements');
});

test('the elements of a screen block are the ones its steps found, in a frame and a closed shadow root too; the page runs nothing for them', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    's.spec.ts': `import { pb, screen, test } from 'playblocks';
// Each document counts what a script asks of it in the page's own world.
const WATCH = \`<script>
  const top_ = window.top;
  top_.asked ??= [];
  for (const [o, name] of [[Array.prototype, 'indexOf'], [Element.prototype, 'getBoundingClientRect'], [Element.prototype, 'matches'], [Node.prototype, 'getRootNode']]) {
    const own = o[name];
    o[name] = function (...a) { if (this instanceof Node || this instanceof HTMLCollection) top_.asked.push(name); return own.apply(this, a); };
  }
</scr\` + \`ipt>\`;
const PAGE = \`\${WATCH}<button>Open</button><div id="host"></div>
<iframe srcdoc="\${WATCH.replaceAll('"', '&quot;')}<button>Framed</button>"></iframe>
<script>
  document.getElementById('host').attachShadow({ mode: 'closed' }).innerHTML = '<button>Closed</button>';
</script>\`;
test('acts', async ({ page }) => {
  await page.setContent(PAGE);
  await page.frameLocator('iframe').locator('button').waitFor();
  await page.evaluate('asked.length = 0');
  const ok = await screen('Desk', async () => {
    for (const name of ['Open', 'Closed', 'Framed']) await pb('hover over the "' + name + '" Button');
  });
  if (!ok) throw new Error('the screen block did not pass');
  // Playwright itself asks the page around a frame whether the point is the frame's: nothing else is asked.
  const asked = (await page.evaluate('asked')) as string[];
  if (asked.length) throw new Error('asked in the page: ' + asked);
});
`,
  });
  await runTests(dir, {});
  const file = join(dir, 'screens', 'Desk', 'elements.json');
  const kept = JSON.parse(readFileSync(file, 'utf8')) as Record<string, { name: string }>;
  assert.deepEqual(
    Object.values(kept).map((e) => e.name),
    ['Open', 'Closed', 'Framed'],
  );
  // Checked on a later run: a description that now finds another element fails.
  const swapped = Object.fromEntries(
    Object.keys(kept).map((k, i, all) => [k, kept[all[(i + 1) % all.length]]]),
  );
  writeFileSync(file, JSON.stringify(swapped));
  await assert.rejects(
    runTests(dir, {}),
    /screen "Desk": .*now finds <button> "Open", not the <button> "Closed" the screen was written against/,
  );
});

test('what a screen block saves holds no secret of the page, and is checked on a page that shows another one', async (t) => {
  const KEYS = ['Quokka-99-wombat-77', 'Xumbat-31-dzyngo-58'];
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    's.spec.ts': `import { pb, screen, test } from 'playblocks';
const key = process.env.SHOWN.split('').reverse().join('');
// Another secret, in the place of the first in a line of the same words.
const next = key.toUpperCase() + '-2';
const swap = process.env.SWAP;
const row = (who, says) => '<tr><td>' + who + '</td><td>' + says + '</td><td><button>Copy</button></td></tr>';
const PAGE = '<table><tr><th>Who</th><th>Key</th><th></th></tr>' + row(swap === 'row' ? 'Ada Byron' : 'Ada', key) + row('Bob', 'none') + '</table>' +
  '<section aria-label="Token ' + key + '"><button title="copy ' + key + '">' + key + '</button><button>' + next + '</button><button>Drop</button></section>' +
  '<p><button id="use-' + key + '">Use it</button></p>' +
  '<div><button>Twin</button></div><div><button>' + (swap === 'called' ? 'Other' : 'Twin') + '</button></div>';
for (const way of ['known', 'late'])
  test(way, async ({ page }) => {
    await page.setContent(PAGE);
    const keep = () => pb('save "' + key + '" kept secret as "key", then save "' + next + '" kept secret as "next"');
    if (way === 'known') await keep();
    const ok = await screen(way, async () => {
      await pb('click the "Copy" Button in the Row containing "Ada"');
      for (const k of [key, next]) await pb('click the "' + k + '" Button');
      await pb('click the "Drop" Button');
      await pb('click the "Use it" Button');
      await pb('click the last Button');
    });
    if (!ok) throw new Error('the screen block did not pass');
    if (way === 'late') await keep();
  });
`,
  });
  const run = (key: string, env: Record<string, string> = {}) =>
    runTests(dir, {}, { ...process.env, SHOWN: [...key].reverse().join(''), ...env });
  await run(KEYS[0]);
  const saved = (way: string) =>
    Object.entries(
      JSON.parse(readFileSync(join(dir, 'screens', way, 'elements.json'), 'utf8')) as Record<
        string,
        { name: string; id?: string }
      >,
    ).map(([step, e]) => [step, e.name, ...(e.id ? [e.id] : [])]);
  assert.deepEqual(saved('known'), [
    ['Button "Copy", in Row ~"Ada"', 'Copy'],
    ['Button "******"', '******'],
    ['Button "******" (2)', '******'],
    ['Button "Drop"', 'Drop'],
    ['Button "Use it"', 'Use it', 'use-******'],
    ['Button #1 from last', 'Twin'],
  ]);
  assert.deepEqual(saved('late'), saved('known'), 'what turned out to be a secret after the block');
  const pieces = ['quok', 'okka', 'womb', 'mbat'];
  const told = filesLeft(join(dir, 'screens')).flatMap(([p, text]) =>
    pieces.filter((piece) => text.toLowerCase().includes(piece)).map((piece) => `${p}: ${piece}`),
  );
  assert.deepEqual(told, []);
  // Another value there is no other element, nor is one of two that nothing tells apart.
  await run(KEYS[1]);
  const swapped = (swap: string) => run(KEYS[1], { SWAP: swap });
  await assert.rejects(
    swapped('row'),
    /the <button> "Copy" the screen was written against is not on the page/,
  );
  await assert.rejects(swapped('called'), /now finds <button> "Other", not the <button> "Twin" the screen/);
});
