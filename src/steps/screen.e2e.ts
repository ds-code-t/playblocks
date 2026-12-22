// A screen block's picture: recorded on the first run, compared on a later one, and taken without
// a style written onto the page's fields. The elements its steps act on: recorded and checked as the
// step found them, with nothing asked in the page's own world.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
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
  const kept = JSON.parse(readFileSync(file, 'utf8')) as Record<string, { fingerprint: { name: string } }>;
  assert.deepEqual(
    Object.values(kept).map((e) => e.fingerprint.name),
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
