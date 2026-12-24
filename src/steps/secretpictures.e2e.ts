// Every picture a run keeps of a page that shows a secret: a step's, the page's own of a failure (in
// the viewer and in the composite), a kept page's of its frames, the recording's small ones and the
// screen's at full size, a screen block's in the project. The secret is drawn in red and nothing else
// is, so a picture with red in it shows it. And what a password field holds, in the record's copy of
// the runner's own page of the failure.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';

const SECRET = 'Sekret-W9x';
const RED = 'color:#f00;font:bold 90px sans-serif;margin:0';
const PAGE = `<!doctype html><title>Shop</title><body style="margin:0">
<div style="width:300px;height:60px;background:#00f"></div>
<label>Code <input id="c" style="color:#f00;caret-color:#000;font:bold 30px sans-serif"></label><button id="b">Pay</button>
<label>Pin <input type="password" id="p"></label>
<div id="out"></div>
<script>
document.getElementById('p').value = 'pin 44"' + 17 + '-held';
document.getElementById('b').onclick = () => {
  const v = document.getElementById('c').value;
  document.getElementById('out').innerHTML = '<p style="${RED}">' + v + '</p><iframe id="f" width="700" height="150"></iframe>';
  document.getElementById('f').srcdoc = '<body style="margin:0"><div style="width:90px;height:20px;background:#00f"></div><p style="${RED}">' + v + '</p>';
};
</script></body>`;

const SPEC = `import { pb, profile, screen, test } from 'playblocks';
test('pictured', async ({ page }) => {
  profile({ timeline: 'dense' });
  await page.setContent(${JSON.stringify(PAGE)});
  await pb('enter "{{secret:CARD}}" into the "Code" Textbox');
  await pb('click the "Pay" Button');
  await page.frameLocator('#f').locator('p').waitFor();
  await page.waitForTimeout(700);
  await screen('Shop', async () => { await pb('click the "Pay" Button'); });
  await page.waitForTimeout(700);
  await pb('click the "Gone" Button', { timeout: 500 });
});
`;

function filesOf(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules') return [];
    return e.isDirectory() ? filesOf(join(dir, e.name)) : [join(dir, e.name)];
  });
}

/** Each picture a run left, and how much red, blue and cover it shows. */
async function picturesOf(
  t: TestContext,
  dir: string,
): Promise<{ name: string; red: number; blue: number; cover: number }[]> {
  // Each picture, as a file or inside one, as an address a page can draw.
  const pictures = filesOf(dir).flatMap((p): [string, string][] => {
    const name = relative(dir, p).replaceAll('\\', '/');
    if (/\.(png|jpe?g)$/.test(p))
      return [[name, `data:image/${p.endsWith('png') ? 'png' : 'jpeg'};base64,${readFileSync(p, 'base64')}`]];
    if (!/\.(html|json)$/.test(p)) return [];
    return [...readFileSync(p, 'utf8').matchAll(/data:image\/(?:png|jpeg);base64,[\w+/=]+/g)].map((m) => [
      name,
      m[0],
    ]);
  });
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const seen: { name: string; red: number; blue: number; cover: number }[] = [];
  for (const [name, url] of pictures)
    seen.push({
      name,
      ...(await page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d')!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let red = 0;
        let blue = 0;
        let cover = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] > 180 && d[i + 1] < 110 && d[i + 2] < 110) red++;
          if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] > 180) blue++;
          if (d[i] === 38 && d[i + 1] === 38 && d[i + 2] === 38) cover++;
        }
        return { red, blue, cover };
      }, url)),
    });
  return seen;
}

test('no picture of a failed run shows a masked value, whoever took it', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }), /Gone/);
  const files = filesOf(dir);
  const seen = await picturesOf(t, dir);
  assert.deepEqual(
    seen.filter((s) => s.red),
    [],
  );
  // Each way of keeping a picture is there, showing the page, the secret's places painted over.
  for (const kind of [
    /shots\//,
    /diagnosis\/snapshot\.json$/,
    /diagnosis\/screen\//,
    /diagnosis\/pictures\//,
    /\/assets\//,
    /^screens\/Shop\/screen\.png$/,
  ]) {
    const mine = seen.filter((s) => kind.test(s.name));
    assert.ok(
      mine.some((s) => s.blue && s.cover),
      `${kind}: ${JSON.stringify(mine)}`,
    );
  }
  // The password: in no file of the record; the runner's own file is left as it wrote it.
  const pin = (p: string) => /17-held/.test(readFileSync(p, 'utf8'));
  const text = files.filter((p) => /\.(md|ya?ml|json|jsonl|ndjson|html)$/.test(p));
  const page2 = text.filter((p) => /error-context\.md$/.test(p));
  assert.equal(page2.filter((p) => p.includes('test-results') && pin(p)).length, 1);
  assert.match(
    readFileSync(page2.find((p) => p.includes('playblocks-results'))!, 'utf8'),
    /textbox "Pin" \[ref=\w+\]: \[redacted\]\n/,
  );
  assert.deepEqual(
    text.filter((p) => p.includes('playblocks-results') && !/spec\.ts$/.test(p) && pin(p)),
    [],
  );
});

const MOVING = `<!doctype html><title>Shop</title><body style="margin:0;height:500px">
<style>
  p { position: absolute; margin: 0; color: #f00; font: bold 60px sans-serif }
  @keyframes go { to { transform: translate(500px, 200px) } }
  #slides { animation: go 0.9s linear infinite alternate }
</style>
<div style="width:300px;height:60px;background:#00f"></div>
<p id="slides"></p><p id="runs"></p><div id="blinks"></div><div style="color:#f00;font:bold 40px sans-serif;margin-top:300px" id="cut"></div>
<button id="b">Go</button>
<script>
document.getElementById('b').onclick = () => {
  const v = ['Sekret', 'W9x'].join('-');
  const [slides, runs, blinks, cut] = ['slides', 'runs', 'blinks', 'cut'].map((id) => document.getElementById(id));
  slides.textContent = runs.textContent = v;
  cut.innerHTML = 'Sek<b>ret</b>-W9x';
  let k = 0;
  setInterval(() => { k++; runs.style.left = (k * 37) % 600 + 'px'; }, 40);
  setInterval(() => {
    blinks.innerHTML = k % 3 ? '' : '<p style="left:' + (k * 53) % 500 + 'px;top:' + (k * 31) % 400 + 'px">' + v + '</p>';
  }, 110);
};
</script></body>`;

test('no picture of a failed run shows a masked value that moves, or comes and goes', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { pb, profile, test } from 'playblocks';
test('moving', async ({ page }) => {
  profile({ timeline: 'dense' });
  await page.setContent(${JSON.stringify(MOVING)});
  await pb('log {{secret:CARD}}');
  await pb('click the "Go" Button');
  await page.waitForTimeout(1500);
  await pb('ensure the "Go" Button is visible');
  await pb('click the "Gone" Button', { timeout: 800 });
});
`,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }), /Gone/);
  const seen = await picturesOf(t, dir);
  assert.ok(seen.filter((s) => s.cover).length > 5, JSON.stringify(seen));
  assert.deepEqual(
    seen.filter((s) => s.red),
    [],
  );
});

/** A page as it shows the code typed into it, in red, beside a blue box; the code stands below the window too. */
const TOLD = `<!doctype html><title>Told</title><body style="margin:0"><div style="width:300px;height:60px;background:#00f"></div>
<label>Code <input style="color:#f00;font:bold 30px sans-serif" oninput="for (const p of document.querySelectorAll('p')) p.textContent = this.value"></label>
<p style="${RED}">-</p><div style="height:900px"></div><p style="${RED}">-</p></body>`;

test("Playwright's own pictures of a test's end are painted over too, before any report is told of them", async (t) => {
  const type = `await pb('enter "{{secret:CARD}}" into the "Code" Textbox');`;
  const dir = freshProject(t, {
    'playwright.config.ts': `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['html', { open: 'never' }], ['playblocks/reporter'], ['json', { outputFile: 'own.json' }]], use: { screenshot: 'on' } });
`,
    't.spec.ts': `import { expect, pb, test } from 'playblocks';
import { test as plain } from '@playwright/test';
const page1 = ${JSON.stringify(TOLD)};
test('one page', async ({ page }) => {
  await page.setContent(page1);
  ${type}
  await pb('click the "Gone" Button', { timeout: 300 });
});
test('one that passes', async ({ page }) => {
  await page.setContent(page1);
  ${type}
});
test('two pages', async ({ page, browser }) => {
  await page.setContent('<div style="width:300px;height:60px;background:#00f"></div>');
  const other = await browser.newPage({ viewport: { width: 700, height: 500 }, deviceScaleFactor: 2 });
  await other.setContent(page1);
  await pb('enter "{{secret:CARD}}" into the "Code" Textbox', { page: other });
  expect(1).toBe(2);
});
test('a context alone', async ({ context }) => {
  const page = await context.newPage();
  await page.setContent(page1);
  await pb('enter "{{secret:CARD}}" into the "Code" Textbox', { page });
});
test('a browser the test closed', async ({ page, browser }) => {
  await page.setContent('<div style="width:300px;height:60px;background:#00f"></div>');
  const context = await browser.newContext();
  const other = await context.newPage();
  await other.setContent(page1);
  await pb('enter "{{secret:CARD}}" into the "Code" Textbox', { page: other });
  await context.close();
  expect(1).toBe(2);
});
test.describe('left by a hook', () => {
  test.afterEach(({ page }) => page.goto('about:blank'));
  test('gone after', async ({ page }) => {
    await page.setContent(page1);
    ${type}
    expect(1).toBe(2);
  });
});
test('nothing masked', async ({ page }) => {
  await page.setContent(page1.replace('>-<', '>Red<'));
  expect(1).toBe(2);
});
plain('a plain test', async ({ page }) => {
  await page.setContent(page1.replace('>-<', '>Red<'));
  expect(1).toBe(2);
});
`,
    'whole.spec.ts': `import { pb, test } from 'playblocks';
test.use({ screenshot: { mode: 'on', fullPage: true } });
test('the whole page', async ({ page }) => {
  await page.setContent(${JSON.stringify(TOLD)});
  ${type}
});
`,
  });
  await assert.rejects(
    runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }),
    /6 failed, 3 passed/,
  );
  const pictures = (await picturesOf(t, dir)).filter((p) =>
    /test-(failed|finished)-|playwright-report/.test(p.name),
  );
  const of = (test: RegExp) =>
    pictures.filter((p) => test.test(p.name) && p.name.startsWith('test-results/'));
  const tell = JSON.stringify(pictures, null, 1);
  // A page with nothing masked in it, and a plain test's, are as they were taken.
  for (const test of [/nothing-masked/, /plain-test/])
    assert.ok(
      of(test).every((p) => p.red > 100),
      tell,
    );
  const red = pictures.filter((p) => p.red && !/nothing-masked|plain-test|playwright-report/.test(p.name));
  assert.deepEqual(red, [], 'none shows it');
  assert.equal(of(/./).length, 11, tell);
  // Where the page stood as it was, the rest of it is seen.
  for (const test of [/one-page/, /one-that-passes/, /whole/, /two-pages/, /context-alone/])
    assert.ok(
      of(test).every((p) => p.blue > 100 && p.cover < 300_000),
      tell,
    );
});

test("Playwright's own picture does not show a masked value that something moved between it and the looks", async (t) => {
  // Each is away for a part of each round, with nothing written at that moment for the most.
  const every = (does: string, ms: number) => `<script>setInterval(() => { ${does} }, ${ms})</script>`;
  const PAGES = {
    classed: `<style>#m { transition: transform 40ms } .on { transform: translateY(200px) }</style>${every('m.classList.toggle("on")', 130)}`,
    placed: every('m.style.top = "200px"; setTimeout(() => { m.style.top = "" }, 60)', 170),
    animated: every(
      "m.animate([{ transform: 'translateY(200px)' }, { transform: 'translateY(200px)' }], 70)",
      190,
    ),
    turning:
      '<style>@keyframes go { 0%, 49.9% { transform: none } 50%, 100% { transform: translateY(200px) } } #m { animation: go 260ms infinite }</style>',
  };
  const dir = freshProject(t, {
    'playwright.config.ts': `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, reporter: [['playblocks/reporter']], use: { screenshot: 'on' } });
`,
    't.spec.ts': `import { expect, pb, profile, test } from 'playblocks';
const pages = ${JSON.stringify(PAGES)};
const open = async (page, more = '') => {
  await pb('save "{{secret:CARD}}" kept secret as "card"');
  await page.setContent('<!doctype html><body style="margin:0"><button>Go</button>' +
    '<div id="m" style="position:relative"><p style="${RED}">' + process.env.PLAYBLOCKS_SECRET_CARD + '</p></div>' + more);
};
for (const [name, moves] of Object.entries(pages))
  for (const wait of [0, 45, 90, 1500])
    test(name + ' ' + wait, async ({ page }) => {
      await open(page, moves);
      await pb('click the "Go" Button');
      await page.waitForTimeout(wait);
    });
// Of a failure it is taken before a hook moves the value, which stands still by the time anyone looks, with nobody
// looking at it for a while before.
const light = async (page, more) => {
  profile({ timeline: 'light' });
  await open(page, more);
  await page.waitForTimeout(1700);
  expect(1).toBe(2);
};
test.describe('moved since', () => {
  test.afterEach(({ page }) => page.evaluate('m.style.top = "200px"'));
  test('by a script', ({ page }) => light(page));
});
// One that is gone by then stood in it all the same.
test.describe('gone since', () => {
  test.afterEach(({ page }) => page.evaluate('m.remove()'));
  test('taken out', ({ page }) => light(page));
});
test.describe('cleared since', () => {
  test.afterEach(({ page }) => page.evaluate('f.value = ""'));
  test('in a field', async ({ page }) => {
    await open(page, '<label>Code <input id="f" style="${RED};margin-top:200px"></label>');
    await pb('enter "{{secret:CARD}}" into the "Code" Textbox');
    expect(1).toBe(2);
  });
});
// So does one that a script moves by an animation of its own, again and again, and that stands still by then.
test.describe('stopped since', () => {
  test.afterEach(({ page }) => page.evaluate('clearInterval(window.go); document.getAnimations().forEach((a) => a.cancel())'));
  test('by a script of animations', ({ page }) => light(page, pages.animated.replace('setInterval', 'window.go = setInterval').replace('], 70)', '], 180)')));
});
test.describe('turned since', () => {
  test.afterEach(({ page }) => page.evaluate('document.getAnimations()[0].currentTime = 16000'));
  test('by a style', ({ page }) => light(page, pages.turning.replace('260ms', '20s')));
});
`,
  });
  await assert.rejects(
    runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }),
    /5 failed, 16 passed/,
  );
  const pictures = (await picturesOf(t, dir)).filter((p) =>
    /^test-results\/.*test-(finished|failed)-/.test(p.name),
  );
  assert.equal(pictures.length, 21);
  assert.deepEqual(
    pictures.filter((p) => p.red),
    [],
  );
});
