// Every picture a run keeps of a page that shows a secret: a step's, the page's own of a failure (in
// the viewer and in the composite), a kept page's of its frames, the recording's small ones and the
// screen's at full size, a screen block's in the project. The secret is drawn in red and nothing else
// is, so a picture with red in it shows it. And what a password field holds, in the record's copy of
// the runner's own page of the failure.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';

const SECRET = 'Sekret-W9x';
const RED = 'color:#f00;font:bold 90px sans-serif;margin:0';
const PAGE = `<!doctype html><title>Shop</title><body style="margin:0">
<div style="width:300px;height:60px;background:#00f"></div>
<label>Code <input id="c" style="color:#f00;font:bold 30px sans-serif"></label><button id="b">Pay</button>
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

test('no picture of a failed run shows a masked value, whoever took it', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }), /Gone/);
  const files = filesOf(dir);
  // Each picture, as a file or inside one, as an address a page can draw.
  const pictures = files.flatMap((p): [string, string][] => {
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
  assert.deepEqual(
    seen.filter((s) => s.red),
    [],
  );
  // Each way of keeping a picture is there, showing the page, the secret's places painted over.
  for (const kind of [
    /shots\//,
    /diagnosis\/viewer\.html$/,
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
