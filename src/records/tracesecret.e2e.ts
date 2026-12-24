// Playwright's own trace of tests that use secrets: it holds the page itself at every call, what its fields
// hold, its console, its requests and pictures of it. None of a secret is in it once the run is over, however
// the page writes one, whichever test told that it is one; and it opens in Playwright's viewer as before.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { unzipEntries } from './zip.ts';

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1, use: { trace: 'on', screenshot: 'on' }, reporter: [['playblocks/reporter'],
  ['html', { open: 'never', outputFolder: 'html' }], ['blob', { outputDir: 'blob' }]] });
`;

/** What a page here draws in magenta is a secret, or how far one was typed. The code asks for six digits and goes. */
const PAGE = String.raw`<!doctype html><style>.hot { background: #f0f; font-size: 30px } #tip::before { content: attr(data-tip); background: #f0f }</style>
<label>Note <input id="note"></label><label>Phone <input id="phone"></label>
<div id="boxes"><label>Code <input maxlength="1"></label><input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"></div>
<label>Once <input id="once"></label><p id="out"></p><p id="cut"></p><p id="tip"></p><button id="send">Send</button><button id="flash">Flash</button>
<script>
const hot = (el) => el.classList.toggle('hot', !!(el.value ?? el.textContent));
const part = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
note.oninput = () => hot(note);
send.onclick = async () => {
  const v = note.value;
  out.textContent = 'You typed ' + v; out.classList.toggle('hot', !!v);
  cut.replaceChildren(v.slice(0, 5), part('b', v.slice(5, 8)), part('i', v.slice(8))); hot(cut);
  tip.dataset.tip = v;
  console.log('saw ' + v, { v });
  await fetch('/api?token=' + encodeURIComponent(v), { method: 'POST', headers: { 'x-key': v }, body: JSON.stringify({ v }) });
};
flash.onclick = () => setTimeout(() => { out.textContent = note.dataset.key; hot(out); setTimeout(() => { out.textContent = ''; hot(out); }, 300); }, 200);
const boxes = [...document.querySelectorAll('#boxes input')];
boxes.forEach((b, i) => b.addEventListener('input', () => { hot(b); boxes[i + 1]?.focus(); }));
once.oninput = () => { hot(once); if (once.value.length === 9) { once.value = ''; hot(once); } };
// A mask that puts the caret by a timer after each key: keys that come fast stand in another order.
phone.addEventListener('beforeinput', (e) => {
  if (!e.data) return;
  e.preventDefault();
  const at = phone.selectionStart;
  const n = (phone.value.slice(0, at) + e.data + phone.value.slice(phone.selectionEnd)).replace(/\D/g, '').slice(0, 10);
  phone.value = n.length > 6 ? '(' + n.slice(0, 3) + ') ' + n.slice(3, 6) + '-' + n.slice(6) : n.length > 3 ? '(' + n.slice(0, 3) + ') ' + n.slice(3) : n;
  hot(phone);
  phone.setSelectionRange(at + 1, at + 1);
  setTimeout(() => phone.setSelectionRange(phone.value.length, phone.value.length), 10);
});
</script>`;

/** Its keys in two parts, so the code that a trace shows holds none. */
const HEAD = `import { chromium } from '@playwright/test';
import { pb, test } from 'playblocks';
const URL = process.env.PAGE_URL;
const keyOf = (name) => ['Kv7', name, 'qZ9x'].join('-');
const enter = (key, field) => pb('enter "' + key + '" mask into the "' + field + '" Textbox');
`;

const SPEC = `${HEAD}
// Only the last test tells that this is a secret.
test('early', async ({ page }) => {
  await page.goto(URL);
  await page.fill('#note', keyOf('late'));
  await page.click('#send');
  await page.waitForTimeout(200);
});
test('note', async ({ page }) => {
  await page.goto(URL);
  await enter(keyOf('note'), 'Note');
  await pb('click the "Send" Button');
  await page.evaluate((v) => ({ v }), keyOf('note'));
  await page.waitForTimeout(200);
});
test('digits', async ({ page }) => {
  await page.goto(URL);
  await enter(['555', '123', '4567'].join(''), 'Phone');
  await enter(['739', '146'].join(''), 'Code');
  await page.evaluate((n) => Number(n), ['555', '123', '4567'].join(''));
});
test('unseen', async ({ page }) => {
  await page.goto(URL);
  await enter(['Kv7', 'soon', ''].join('-'), 'Once');
  await page.evaluate((v) => { document.querySelector('#note').dataset.key = v; }, keyOf('soon'));
  await pb('save "' + keyOf('soon') + '" kept secret as "key"');
  await page.click('#flash');
  await page.waitForTimeout(800);
  await page.click('#send');
});
test('late', async () => {
  await pb('save "' + keyOf('late') + '" kept secret as "key"');
});
`;

/** A test that writes a trace itself, and attaches it. */
const OWN = `${HEAD}
test.use({ trace: 'off' });
test('own', async ({}, info) => {
  const browser = await chromium.launch(info.project.use);
  const context = await browser.newContext();
  await context.tracing.start({ screenshots: true, snapshots: true });
  const page = await context.newPage();
  await page.goto(URL);
  await page.fill('#note', keyOf('own'));
  const path = info.outputPath('mine.zip');
  await context.tracing.stop({ path });
  await info.attach('mine', { path });
  await browser.close();
  await pb('save "' + keyOf('own') + '" kept secret as "key"');
});
`;

let browser: Browser;
let url = '';
let server: ReturnType<typeof createServer>;
/** The folder of a run, served beside the page. */
let run = '';
before(async () => {
  const [ch] = detectBrowsers();
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://a').pathname;
    if (path.startsWith('/run/')) {
      const types: Record<string, string> = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
      };
      res.setHeader('content-type', types[extname(path)] ?? 'application/octet-stream');
      return void res.end(readFileSync(join(run, path.slice(5))));
    }
    if (path !== '/api') return void res.setHeader('content-type', 'text/html').end(PAGE);
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () =>
      res.setHeader('x-got', req.headers['x-key'] ?? '').end(JSON.stringify({ got: body })),
    );
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
after(async () => {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
});

/** The pictures of a page in a trace, and those that show magenta, by their place. */
async function picturesIn(trace: string): Promise<{ all: number; grey: number; hot: number[] }> {
  const pictures = [...unzipEntries(readFileSync(trace), (n) => n.endsWith('.jpeg')).values()];
  const page = await browser.newPage();
  const seen = await page.evaluate(
    (all) =>
      Promise.all(
        all.map(async (of) => {
          const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${of}`)).blob());
          const { width, height } = picture;
          const drawn = new OffscreenCanvas(width, height).getContext('2d')!;
          drawn.drawImage(picture, 0, 0);
          const { data } = drawn.getImageData(0, 0, width, height);
          let hot = 0;
          for (let i = 0; i < data.length; i += 4)
            if (data[i] > 200 && data[i + 1] < 90 && data[i + 2] > 200) hot++;
          return { hot: hot > 20, grey: width === 1 };
        }),
      ),
    pictures.map((p) => p.toString('base64')),
  );
  await page.close();
  return {
    all: seen.length,
    grey: seen.filter((s) => s.grey).length,
    hot: seen.flatMap((s, i) => (s.hot ? [i] : [])),
  };
}

async function ran(t: TestContext): Promise<string> {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 'own.spec.ts': OWN, 't.spec.ts': SPEC });
  await runTests(dir, {}, { ...process.env, PAGE_URL: url });
  return dir;
}

test("no secret is in Playwright's trace, whichever test told of it, nor in a report's copy or a picture", async (t) => {
  const dir = await ran(t);
  // The code of the test is in a trace too, and a trace the test wrote stands beside the one it attached.
  const files = filesLeft(dir).filter(([p]) => /^(?!\.)(?!.*(?:!src\/|\/mine\.zip))/.test(p));
  const traces = files.filter(([p]) => /trace\.zip!.*\.trace$/.test(p));
  assert.ok(traces.length >= 12, `${traces.length} traces`);
  assert.ok(traces.some(([, text]) => text.includes('__playwright_value_":"******"')));
  assert.deepEqual(standsIn(files, /Kv7-?(?:late|note|own|soon)|(?:late|note|own|soon)-qZ|e-qZ9x/g), []);
  // The digits as they are, in groups, and in the order a mask first put them.
  const digits = /555\)? ?-?[123]{3}|[^\d.]5551234|[123]{3}-[4-7]{4}/g;
  assert.deepEqual(
    standsIn(
      files.filter(([p]) => /\.zip!/.test(p)),
      digits,
    ),
    [],
  );
  const fields = (of: string) =>
    traces
      .filter(([p]) => p.includes(`t-${of}/`))
      .map(([, text]) => text)
      .join('');
  assert.deepEqual(
    new Set([...fields('digits').matchAll(/__playwright_value_":"([^"]*)"/g)].map((m) => m[1])),
    new Set(['', '******']),
  );
  for (const name of ['early', 'note', 'digits', 'unseen']) {
    const { all, grey, hot } = await picturesIn(join(dir, 'test-results', `t-${name}`, 'trace.zip'));
    assert.deepEqual(hot, [], `${name}: ${all} pictures, ${grey} grey`);
    assert.ok(grey > 0 && grey < all, `${name}: ${all} pictures, ${grey} grey`);
  }

  // The viewer opens it: its steps, and the page as it was at one.
  run = dir;
  const page = await browser.newPage();
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(e.message));
  await page.goto(`${url}run/html/trace/index.html?trace=${url}run/test-results/t-note/trace.zip`);
  await page.getByText('click the "Send" Button').first().click();
  const shown = () =>
    Promise.all(
      page.frames().map((f) =>
        f
          .locator('#out')
          .textContent({ timeout: 200 })
          .catch(() => ''),
      ),
    );
  for (const until = Date.now() + 15_000; !(await shown()).includes('You typed ******'); )
    assert.ok(Date.now() < until, `the viewer shows ${JSON.stringify(await shown())}`);
  assert.deepEqual(wrong, []);
  await page.close();
});
