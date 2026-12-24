// Playwright's own trace of tests that use secrets: it holds the page itself at every call, what its fields
// hold, its console, its requests and pictures of it. None of a secret is in it once the run is over, however
// the page writes one, whichever test told that it is one; and it opens in Playwright's viewer as before.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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
  for (const name of ['late', 'lone']) await pb('save "' + keyOf(name) + '" kept secret as "key"');
});
`;

/** Tests that write a trace themselves, and attach it: the one tells of its secret, the other leaves that to a later test. */
const OWN = `${HEAD}
test.use({ trace: 'off' });
for (const name of ['own', 'lone']) test(name, async ({}, info) => {
  const browser = await chromium.launch(info.project.use);
  const context = await browser.newContext();
  await context.tracing.start({ screenshots: true, snapshots: true });
  const page = await context.newPage();
  await page.goto(URL);
  await page.fill('#note', keyOf(name));
  const path = info.outputPath('mine.zip');
  await context.tracing.stop({ path });
  await info.attach('mine', { path });
  await browser.close();
  if (name === 'own') await pb('save "' + keyOf(name) + '" kept secret as "key"');
});
`;

/** What a page writes its own way here, in magenta: a card in groups, a key a sign in a cell each, one no script outside sees. */
const OWN_WAY = String.raw`<!doctype html><style>.hot { background: #f0f; font-size: 30px }</style>
<label>Note <input id="note"></label><div id="boxes"><input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"></div>
<p id="out"></p><table><tr id="row"></tr></table><div id="host"></div>
<script>
const part = (tag, text) => Object.assign(document.createElement(tag), { textContent: text, className: 'hot' });
const root = host.attachShadow({ mode: 'closed' });
const say = (text) => out.replaceChildren(part('b', text));
// One that no call of a test names.
const mine = () => say([...'xGkQ3zMvT7yP'].reverse().join(''));
const cells = (text) => row.replaceChildren(...[...text].map((c) => part('td', c)));
const inside = (text) => { root.innerHTML = '<style>.hot { background: #f0f; font-size: 30px }</style>'; if (text) root.append(part('p', text)); };
const boxes = [...document.querySelectorAll('#boxes input')];
for (const b of boxes) b.oninput = () => b.classList.toggle('hot', !!b.value);
// The last of them sends the code and empties them all.
boxes[5].addEventListener('input', () => setTimeout(() => boxes.forEach((b) => { b.value = ''; b.className = ''; }), 60));
</script>`;

/** Its keys from their ends, so that no code in a trace holds one: none of their letters stand in a row by chance. */
const KEYS = `import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { pb, test } from 'playblocks';
const URL = process.env.PAGE_URL + 'ownway';
const key = (from) => [...from].reverse().join('');
const tell = (value) => pb('save "' + value + '" kept secret as "key"');
const b64 = (text) => Buffer.from(text).toString('base64');
`;
const WAYS = `${KEYS}
test('apart', async ({ page }) => {
  await page.goto(URL);
  await page.evaluate((v) => say(v), key('qPmW4rTzQ9xK').match(/.{4}/g).join(' ').toUpperCase());
  await tell(key('qPmW4rTzQ9xK'));
  // A secret of the run's environment, which no worker tells of.
  console.log(key('mZwR8tKxQ5bN').match(/.{4}/g).join('-').toUpperCase());
});
test('cells', async ({ page, request }) => {
  await tell(key('zNkR7wYtV2jH'));
  // Only a later test tells of it, and nothing but the request's own log has it.
  await request.get(URL, { headers: { authorization: 'Basic ' + b64('me:' + key('wJ6fRz9TsHmG')) } });
  await page.goto(URL);
  await page.evaluate((v) => cells(v), key('zNkR7wYtV2jH'));
  await page.waitForTimeout(100);
});
test('boxes', async ({ page }) => {
  await page.goto(URL);
  await tell(key('KZ4X7Q'));
  for (const [i, c] of [...key('KZ4X7Q')].entries()) await page.locator('#boxes input').nth(i).fill(c);
  await page.waitForTimeout(200);
  await page.fill('#note', 'sent');
});
// A key each, and the next test alone tells what they are.
test('ahead', async ({ page }) => {
  await page.goto(URL);
  await page.click('#boxes input');
  for (const c of key('HL6V9W')) {
    await page.keyboard.press(c);
    await page.keyboard.press('Tab');
  }
  await page.waitForTimeout(200);
});
test('login', async ({ page, request }, info) => {
  await tell(key('HL6V9W'));
  await tell(key('wJ6fRz9TsHmG'));
  // A trace in a trace.
  await info.attach('kept', { body: readFileSync('bytes.zip'), contentType: 'application/zip' });
  const secret = key('rXmT8vLpK5zW');
  await request.get(URL, { headers: { authorization: 'Basic ' + b64('me:' + secret) } });
  await page.goto(URL);
  await page.route('**/made', (route) => route.fulfill({ body: Buffer.from(JSON.stringify({ secret })) }));
  await page.evaluate(() => fetch('/made').then((r) => r.text()));
  process.stdout.write('half ' + secret.slice(0, 6));
  process.stdout.write(secret.slice(6) + ' of it');
  await tell(secret);
});
test('closed', async ({ page }) => {
  await tell(key('yLtZ2nKwR8pX'));
  await page.goto(URL);
  await page.evaluate((v) => inside(v), key('yLtZ2nKwR8pX'));
  await pb('enter "one" into the "Note" Textbox');
  for (const text of ['two', 'three']) {
    await page.fill('#note', text);
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => inside(''));
  await page.waitForTimeout(150);
  await pb('enter "four" into the "Note" Textbox');
  await page.fill('#note', 'five');
  await page.waitForTimeout(150);
});
test('stops', async ({ page }) => {
  await page.goto(URL);
  await page.evaluate((v) => console.log('my ' + v), key('vRpX5kGzN6wT'));
  await page.waitForTimeout(300);
  await tell(key('vRpX5kGzN6wT'));
  process.exit(1);
});
`;
/** Tests that write a trace themselves, one with no page in it, and attach its bytes. */
const OWN_BYTES = `${KEYS}
test.use({ trace: 'off' });
for (const [name, from, snapshots] of [['bytes', 'qHmK8tWxL2rZ', true], ['nopages', 'xGkQ3zMvT7yP', false]])
  test(name, async ({}, info) => {
    const browser = await chromium.launch(info.project.use);
    const context = await browser.newContext();
    await context.tracing.start({ screenshots: true, snapshots });
    const page = await context.newPage();
    await page.goto(URL);
    await (snapshots ? page.evaluate((v) => say(v), key(from)) : page.evaluate(() => mine()));
    await page.waitForTimeout(150);
    const path = name + '.zip';
    await context.tracing.stop({ path });
    await info.attach(name, { body: readFileSync(path), contentType: 'application/zip' });
    await browser.close();
    await tell(key(from));
  });
`;
/** One whose trace has pictures and no page: PlayBlocks saw when the secret came. */
const NO_PAGES = `${KEYS}
test.use({ trace: { mode: 'on', snapshots: false, screenshots: true } });
test('watched', async ({ page }) => {
  await page.goto(URL);
  await tell(key('jYnW6sBqD3gV'));
  await page.fill('#note', 'one');
  await page.waitForTimeout(300);
  await page.evaluate((v) => say(v), key('jYnW6sBqD3gV'));
  await page.waitForTimeout(200);
});
`;
/** Those keys, and the one of a code, by their letters alone. */
const WAY_KEYS =
  'kx9qztr4wmpq hj2vtyw7rknz q7x4zk w9v6lh wz5kplv8tmxr xp8rwkn2ztly tw6nzgk5xprv zr2lxwt8kmhq py7tvmz3qkgx vg3dqbs6wnyj nb5qxkt8rwzm gmhst9zrf6jw'.split(
    ' ',
  );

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
    if (path !== '/api')
      return void res.setHeader('content-type', 'text/html').end(path === '/ownway' ? OWN_WAY : PAGE);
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
  // The code of the test is in a trace too. A trace the test wrote stands beside the copy it attached.
  const files = filesLeft(dir).filter(([p]) => /^(?!\.)(?!.*!src\/)/.test(p));
  assert.equal(files.filter(([p]) => /\/mine\.zip!trace\.trace$/.test(p)).length, 2);
  const traces = files.filter(([p]) => /trace\.zip!.*\.trace$/.test(p));
  assert.ok(traces.length >= 12, `${traces.length} traces`);
  assert.ok(traces.some(([, text]) => text.includes('__playwright_value_":"******"')));
  assert.deepEqual(
    standsIn(files, /Kv7-?(?:late|lone|note|own|soon)|(?:late|lone|note|own|soon)-qZ|e-qZ9x/g),
    [],
  );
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

test('a secret that a page or a test writes its own way is in no trace and in no record, a trace attached as bytes too', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    'n.spec.ts': NO_PAGES,
    'o.spec.ts': OWN_BYTES,
    'w.spec.ts': WAYS,
  });
  await assert.rejects(
    runTests(dir, {}, { ...process.env, PAGE_URL: url, PLAYBLOCKS_SECRET_PAGE: 'Nb5QxKt8RwZm' }),
    /1 failed, 9 passed: .* stops: Error: worker process exited/,
  );
  // The traces that tests wrote themselves stand in the project as they were.
  const files = filesLeft(dir).filter(
    ([p]) => !/^\.|!src\/|^(?:bytes|nopages)\.zip|\.(?:js|css|woff2|ttf)$/.test(p),
  );
  // The shards' report has what was attached as bytes in a row of its own.
  for (const [p, text] of files.filter(([p]) => p.endsWith('report.jsonl')))
    for (const [, zip] of text.matchAll(/"base64":"(UEsDB[^"]+)"/g))
      for (const [name, data] of unzipEntries(Buffer.from(zip, 'base64'), () => true))
        files.push([`${p}!${name}`, data.toString()]);
  assert.equal(files.filter(([p]) => /report\.jsonl!.*\.trace$/.test(p)).length > 1, true);
  const login = readFileSync(join(dir, 'test-results', 'w-login', 'trace.zip'));
  const inside = [...unzipEntries(login, () => true)].filter(([, data]) =>
    data.subarray(0, 2).equals(Buffer.from('PK')),
  );
  assert.equal(inside.length, 1);
  for (const [name, data] of unzipEntries(inside[0][1], () => true))
    files.push([`w-login/trace.zip!zip!${name}`, data.toString()]);
  const bare = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
  /** Bytes that say of themselves what they are, and the texts of each page in a row. */
  const unpacked = (text: string) =>
    Array.from(text.matchAll(/[\w+/]{12,}={0,2}/g), ([m]) => Buffer.from(m, 'base64').toString('latin1'));
  const pageOf = (line: string) => {
    const { html } = JSON.parse(line).snapshot;
    const texts = (n: any): string[] =>
      typeof n === 'string'
        ? [n]
        : Array.isArray(n[0])
          ? []
          : [n[1]?.__playwright_value_ ?? '', ...n.slice(2).flatMap(texts)];
    return texts(html).join('');
  };
  const left = files.flatMap(([p, text]) => {
    const pages = p.endsWith('.trace')
      ? text
          .split('\n')
          .filter((l) => l.startsWith('{"type":"frame-snapshot"'))
          .map(pageOf)
      : [];
    const said = [text, ...unpacked(text), ...pages].map(bare);
    return WAY_KEYS.flatMap((key) =>
      Array.from({ length: key.length - 5 }, (_, i) => key.slice(i, i + 6)).some((part) =>
        said.some((x) => x.includes(part)),
      )
        ? [`${key}: ${p}`]
        : [],
    );
  });
  assert.deepEqual(left, []);
  // Nor a sign of the code by itself, in a call, in what a field held meanwhile, or in a row that tells of it.
  const calls = files.filter(([p]) => /boxes|ahead|playblocks-events/.test(p)).map(([, text]) => text);
  assert.ok(calls.length > 20);
  for (const said of [/(?:Fill|Press|fill\() ?\\"[Q7X4ZKW9V6LH]\\"/g, /"value": ?"[Q7X4ZKW9V6LH]"/g])
    assert.deepEqual(
      calls.flatMap((text) => text.match(said) ?? []),
      [],
    );
  const titles = files.find(([p]) => /^blob\/.*report\.jsonl$/.test(p))![1];
  assert.match(titles, /Fill \\"\*{6}\\"/);
  assert.doesNotMatch(titles, /Fill \\"[Q7X4ZKW9V6LH]\\"/);
  assert.ok(
    files.some(([p]) => p.includes('w-stops') && p.endsWith('watch.ndjson')),
    'its rows are left',
  );
  for (const name of ['w-apart', 'w-cells', 'w-boxes', 'w-ahead', 'w-closed', 'n-watched']) {
    const { all, grey, hot } = await picturesIn(join(dir, 'test-results', name, 'trace.zip'));
    assert.deepEqual(hot, [], `${name}: ${all} pictures, ${grey} grey`);
    assert.ok(grey > 0 && grey < all, `${name}: ${all} pictures, ${grey} grey`);
  }
  const [results] = readdirSync(join(dir, 'playblocks-results')).filter((n) => /^\d/.test(n));
  for (const name of ['bytes', 'nopages']) {
    const at = join(dir, 'playblocks-results', results);
    const run = readdirSync(at).find((n) => n.startsWith(name))!;
    const [copy] = readdirSync(join(at, run, 'attachments'));
    const { all, hot } = await picturesIn(join(at, run, 'attachments', copy));
    assert.ok(all > 0);
    assert.deepEqual(hot, [], name);
  }
});
