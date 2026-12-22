// A secret typed into a page that answers each letter from a server, some time after it: the page
// shows how the secret begins when its last letter is long typed, and may show that for good. And a
// secret with letters that a file writes in its own way (`&` in markup, `"` in JSON, a space in an
// address). Every file of the run is read, the library and the names of the files too.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, relative } from 'node:path';
import { type TestContext, test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n";

/** A server that serves `html`, and answers `/find/…` and each message on a socket after `after` ms. */
async function serve(
  t: TestContext,
  html: string,
  after: (letters: number, way: string) => number,
): Promise<string> {
  const server = createServer((req, res) => {
    const [, find, way, text] = req.url!.split('?')[0].split('/');
    if (find === 'find')
      return void setTimeout(() => res.end('ok'), after(decodeURIComponent(text).length, way));
    res.setHeader('content-type', 'text/html');
    res.end(html);
  });
  server.on('upgrade', (req, socket) => {
    const accept = `${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`;
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(accept).digest('base64')}\r\n\r\n`,
    );
    socket.on('error', () => {});
    let got = Buffer.alloc(0);
    socket.on('data', (d: Buffer) => {
      got = Buffer.concat([got, d]);
      // Short text frames, masked as a browser sends them, each sent back as it came.
      while (got.length >= 6 && got.length >= 6 + (got[1] & 127)) {
        const size = got[1] & 127;
        const body = got.subarray(6, 6 + size).map((b, i) => b ^ got[2 + (i % 4)]);
        if ((got[0] & 15) !== 1) return void socket.end();
        got = got.subarray(6 + size);
        setTimeout(() => socket.write(Buffer.from([0x81, size, ...body])), after(size, 'socket'));
      }
    });
  });
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

/** Every file a run left, by its path, with its text (a zipped one's too); a picture has only its name. */
function filesOf(dir: string, root = dir): [string, string][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e): [string, string][] => {
    const p = join(dir, e.name);
    if (e.name === 'node_modules' || e.name.endsWith('.spec.ts')) return [];
    if (e.isDirectory()) return filesOf(p, root);
    if (/\.(png|jpe?g|webm)$/.test(e.name)) return [[relative(root, p), '']];
    const bytes = readFileSync(p);
    return [[relative(root, p), (e.name.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString('utf8')]];
  });
}

const SECRET = 'ZQ7x-Vault9';
const ASKING = `<!doctype html><title>Shop</title><body>
<label>Card secret <input id="c"></label><button id="b">Pay</button>
<p id="found">nothing</p><ul id="list"></ul><div><b>as</b><i id="beside"></i></div>
<script>
const $ = (id) => document.getElementById(id);
const way = location.hash.slice(1);
const show = (v) => {
  $('found').textContent = 'found for ' + v;
  $('beside').textContent = v;
  $('list').innerHTML = [1, 2].map((n) => '<li title="about ' + v + '">hit ' + v + ' ' + n + '</li>').join('');
  console.log('got ' + v);
};
const socket = way === 'socket' ? new WebSocket('ws://' + location.host) : undefined;
if (socket) socket.onmessage = (e) => show(e.data);
$('c').addEventListener('input', () => {
  const v = $('c').value;
  if (socket) socket.send(v);
  else fetch('/find/' + way + '/' + encodeURIComponent(v)).then((r) => r.text()).then(() => show(v));
});
$('b').onclick = () => { $('b').textContent = 'Paid'; };
</script></body>`;

test('a page that answers late leaves no beginning of a secret in any file of the run', async (t) => {
  // The fifth letter's answer comes last of all there, so the page shows five letters for good.
  const url = await serve(t, ASKING, (letters, way) =>
    way === 'fifth' ? (letters === 5 ? 1300 : 60) : way === 'socket' ? 400 : Number(way),
  );
  const spec = (way: string, last: string) => `
test('${way}', async ({ page }) => {
  await page.goto('${url}/#${way}');
  await pb('enter "{{secret:CARD}}" into the "Card secret" Textbox');
  await pb('click the "Pay" Button');
  await page.waitForTimeout(${way === '600' ? 1500 : 1900});
  await pb('${last}', { timeout: 800 });
});`;
  const GONE = 'click the "Gone" Button';
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `import { pb, test } from 'playblocks';
${spec('5', 'ensure the "Paid" Button is visible')}
${spec('40', GONE)}
${spec('600', 'ensure the "Paid" Button is visible')}
${spec('socket', 'ensure the "Paid" Button is visible')}
${spec('fifth', GONE)}
`,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }), /Gone/);
  const files = filesOf(dir);
  // Three letters or more stand nowhere. Fewer tell next to nothing and are masked by no value, so a
  // page kept as it shows them keeps them; what the run notes of the page holds none of those either.
  const noted = /(?:log\.jsonl|record\.json|\.ndjson|perf-trace\.json\.gz)$/;
  const told = files.flatMap(([p, text]) => {
    const letters = noted.test(p)
      ? /(?:(?:for |got |hit |as|about |\/)ZQ?(?![\w])|ZQ7).{0,20}/g
      : /ZQ7.{0,20}/g;
    return [...`${p}\n${text}`.matchAll(letters)].map((m) => `${p}: ${m[0]}`);
  });
  assert.deepEqual([...new Set(told)].slice(0, 20), []);
  // What the page showed is there all the same: once whole, or as far as it stayed.
  const read = (name: RegExp) =>
    files
      .filter(([p]) => name.test(p))
      .map(([, text]) => text)
      .join('\n');
  assert.match(read(/log\.jsonl$/), /"found for \*{6}"/);
  assert.match(read(/^playblocks-results.*frames/), /found for \*{6}</);
  assert.match(read(/error-context\.md$/), /found for \*{6}/, "Playwright's own page of the failure");
  assert.match(read(/perf-trace\.json\.gz$/), /\/find\/40\/\[redacted\]/, 'an address says where it went');
});

const HARD = 'P&s"7<w 0rd';

test('a secret is masked in each way a file writes it', async (t) => {
  const url = await serve(
    t,
    `<!doctype html><title>Shop</title><body><label>Secret <input id="c"></label><button id="b">Pay</button>
<script>
document.getElementById('b').onclick = () => {
  const v = document.getElementById('c').value;
  // Over two lines at its space, and over several inside its words.
  for (const [width, how] of [['6em', 'normal'], ['2em', 'break-all']]) {
    const p = document.createElement('p');
    p.textContent = v;
    p.title = 'about ' + v;
    p.style.width = width;
    p.style.wordBreak = how;
    document.body.append(p);
  }
  console.log('whole', { v });
  fetch('/find/0/x?q=' + encodeURIComponent(v), { method: 'POST', body: JSON.stringify({ v }) });
  history.replaceState(null, '', '?' + new URLSearchParams({ q: v }));
};
</script></body>`,
    () => 0,
  );
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `import { pb, test } from 'playblocks';
test('written', async ({ page }) => {
  await page.goto('${url}/');
  await pb('enter "{{secret:CARD}}" into the "Secret" Textbox');
  await pb('click the "Pay" Button');
  await page.waitForTimeout(500);
  await pb('click the "Gone" Button', { timeout: 800 });
});
`,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: HARD }), /Gone/);
  // As it is, in markup, in JSON and in an address: each way starts with one of these, and a text over
  // two lines holds the first of them on its first line.
  const told = filesOf(dir).flatMap(([p, text]) =>
    [...text.matchAll(/P(?:&|&amp;|%26|\\u0026)s.{0,12}/g)].map((m) => `${p}: ${m[0]}`),
  );
  assert.deepEqual([...new Set(told)].slice(0, 20), []);
});
