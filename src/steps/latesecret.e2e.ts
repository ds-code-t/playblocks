// A secret typed into a page that answers each letter from a server, some time after it: the page
// shows how the secret begins when its last letter is long typed, and may show that for good. And a
// secret with letters that a file writes in its own way (`&` in markup, `"` in JSON, a space in an
// address). Every file of the run is read, the library and the names of the files too.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type TestContext, test } from 'node:test';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n";

/** A script of the page's own, which the watch asks for again to name the place an error came from. */
const APP = "function fail(v) { throw new Error('no plan for ' + v); }";

/** A server that serves `html` (and `APP`, slowly the second time), and answers `/find/…` and each message on a socket after `after` ms. */
async function serve(
  t: TestContext,
  html: string,
  after: (letters: number, way: string) => number,
): Promise<string> {
  let asked = 0;
  const server = createServer((req, res) => {
    if (req.url === '/app.js') return void setTimeout(() => res.end(APP), asked++ ? 700 : 0);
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

const SECRET = 'ZQ7x-Vault9';
const ASKING = `<!doctype html><title>Shop</title><body>
<label>Card secret <input id="c"></label><button id="b">Pay</button>
<p id="found">nothing</p><ul id="list"></ul><div><b>as</b><i id="beside"></i></div>
<script src="/app.js"></script>
<script>
const $ = (id) => document.getElementById(id);
const way = location.hash.slice(1);
const show = (v) => {
  $('found').textContent = 'found for ' + v;
  $('beside').textContent = v;
  $('list').innerHTML = [1, 2].map((n) => '<li title="about ' + v + '">hit ' + v + ' ' + n + '</li>').join('');
  console.log('got ' + v);
};
// Nothing asks a server there: an error at each letter, thrown or a promise's, and a timer of its own
// that shows it, or says it in the console and in an error.
const late = Number((way.match(/^(?:shows|says)-(\\d+)/) || [])[1] || 0);
const socket = way === 'socket' ? new WebSocket('ws://' + location.host) : undefined;
if (socket) socket.onmessage = (e) => show(e.data);
$('c').addEventListener('input', () => {
  const v = $('c').value;
  if (way === 'throws') { Promise.reject(new Error('no promise for ' + v)); fail(v); }
  if (way.startsWith('shows')) setTimeout(() => { $('found').textContent = 'found for ' + v; }, late);
  else if (way.startsWith('says')) setTimeout(() => { console.log('got ' + v); fail(v); }, late);
  else if (socket) socket.send(v);
  else fetch('/find/' + way + '/' + encodeURIComponent(v)).then((r) => r.text()).then(() => show(v));
});
$('b').onclick = () => { $('b').textContent = 'Paid'; };
</script></body>`;

test('a page that answers late leaves no beginning of a secret in any file of the run', async (t) => {
  // The fifth letter's answer comes last of all there, so the page shows five letters for good.
  const url = await serve(t, ASKING, (letters, way) =>
    way === 'fifth' ? (letters === 5 ? 1300 : 60) : way === 'socket' ? 400 : Number(way),
  );
  const late = /shows|says/;
  const spec = (way: string, last: string) => `
test('${way}', async ({ page }) => {
  await page.goto('${url}/#${way}');
  await pb('enter "{{secret:CARD}}" into the "Card secret" Textbox');
  await pb('click the "Pay" Button');
  await page.waitForTimeout(${way === '600' ? 1500 : late.test(way) ? 3600 : 1900});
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
${spec('throws', 'ensure the "Paid" Button is visible')}
${spec('shows-1600', 'ensure the "Paid" Button is visible')}
${spec('says-1600', 'ensure the "Paid" Button is visible')}
${spec('says-2500', GONE)}
`,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }), /Gone/);
  const files = filesLeft(dir);
  // Three letters or more stand nowhere. Fewer tell next to nothing and are masked by no value, so a
  // page kept as it shows them keeps them; what the run notes of the page holds none of those either.
  const noted = /(?:log\.jsonl|record\.json|\.ndjson|perf-trace\.json\.gz)$/;
  const told = files.flatMap(([p, text]) => {
    // A timer long after the last letter may leave one or two letters in what is noted.
    const letters =
      noted.test(p) && !late.test(p)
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

/** A secret of words, as a page wraps it: each line holds one of them. */
const WORDS = 'correct horse battery';

test("a secret over several lines stands in no part in the browser's own tree of the page", async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `import { pb, test } from 'playblocks';
test('lines', async ({ page }) => {
  await page.setContent(\`<label>Secret <input id="c"></label><button onclick="said.textContent = c.value">Pay</button>
    <p id="said" style="width:60px;font:16px monospace"></p>\`);
  await pb('enter "{{secret:CARD}}" into the "Secret" Textbox');
  await pb('click the "Pay" Button');
  // The page draws it over three lines, which is what this test is about.
  const lines = await page.locator('#said').evaluate((p) => {
    const text = document.createRange();
    text.selectNodeContents(p);
    return text.getClientRects().length;
  });
  if (lines !== 3) throw new Error('not three lines: ' + lines);
  await pb('click the "Gone" Button', { timeout: 800 });
});
`,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: WORDS }), /Gone/);
  const files = filesLeft(dir);
  assert.ok(
    files.some(([p]) => p.endsWith('ax.json')),
    'the tree is kept',
  );
  const told = files.flatMap(([p, text]) =>
    [...text.matchAll(/.{0,30}(?:correct|horse|battery).{0,10}/g)].map((m) => `${p}: ${m[0]}`),
  );
  assert.deepEqual([...new Set(told)].slice(0, 20), []);
});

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
  const told = filesLeft(dir).flatMap(([p, text]) =>
    [...text.matchAll(/P(?:&|&amp;|%26|\\u0026)s.{0,12}/g)].map((m) => `${p}: ${m[0]}`),
  );
  assert.deepEqual([...new Set(told)].slice(0, 20), []);
});

test('a secret with white space at its ends or inside is masked as a page shows it', async (t) => {
  const url = await serve(
    t,
    `<!doctype html><title>Shop</title><body><label>Secret <input id="c"></label><button id="b">Pay</button>
<p id="p"></p><script>
document.getElementById('b').onclick = () => {
  const v = document.getElementById('c').value;
  document.getElementById('p').textContent = v;
  document.getElementById('p').title = v;
  console.log('whole ' + v);
  history.replaceState(null, '', '?' + new URLSearchParams({ q: v }));
};
</script></body>`,
    () => 0,
  );
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `import { pb, test } from 'playblocks';
for (const name of ['LINE', 'INSIDE'])
  test(name, async ({ page }) => {
    await page.goto('${url}/');
    await pb('enter "{{secret:' + name + '}}" into the "Secret" Textbox');
    await pb('click the "Pay" Button');
    await pb('ensure the "Secret" Textbox is "other"', { timeout: 300 });
  });
`,
  });
  // As `echo` writes one, with a line break after it; and with two spaces and a tab inside.
  const env = { PLAYBLOCKS_SECRET_LINE: 'Kv4-tail-x\n', PLAYBLOCKS_SECRET_INSIDE: ' Kv4  spaced\tword ' };
  await assert.rejects(runTests(dir, {}, { ...process.env, ...env }), (e: Error) => {
    assert.doesNotMatch(e.message, /Kv4/);
    return true;
  });
  const told = filesLeft(dir).flatMap(([p, text]) =>
    // Any three letters stand somewhere in bytes written as text.
    [...text.replace(/[\w+/=]{200,}/g, '').matchAll(/Kv4.{0,12}/g)].map((m) => `${p}: ${m[0]}`),
  );
  assert.deepEqual([...new Set(told)].slice(0, 20), []);
});

test('a secret cut into elements one inside another, or on lines of their own, is in no file, told before the page shows it, after or by a later test', async (t) => {
  const words = ['Qzkvw', 'Xjbqp', 'Vfgxz'];
  const code = ['Wqj', 'zkxv9', 'Jwq'];
  const pass = Array.from(
    { length: 48 },
    (_, i) => `${'QXJZ'[i % 4]}${'vkwzxjq'[i % 7]}${'bfghmp'[i % 6]}k${i % 10}`,
  ).join('');
  const long = 'and so on '.repeat(24);
  const [a, b, c] = words;
  const shows = [
    `Your ${a!.slice(0, 3)}<b>${a!.slice(3)} <i>${b} <u>${c!.slice(0, 3)}</u></i>${c!.slice(3, 4)}</b>${c!.slice(4)} key`,
    `<b><i>${a} <u>${b!.slice(0, 1)}<s>${b!.slice(1)} ${c!.slice(0, 2)}</s></u></i></b>${c!.slice(2)}`,
    `<div>${a}</div><div>${b!.slice(0, 1)}<b>${b!.slice(1)}</b></div><div>${c}</div>`,
    `<p>${words.join('<br>')}</p>`,
    `<a>${code[0]}<b>${code[1]!.slice(0, 1)}<i>${code[1]!.slice(1)}</i></b></a>${code[2]}`,
    // In a text longer than a row of the log says, with nothing round the parts but that, and in capitals.
    `${long}${code[0]}<b>${code[1]}</b>${code[2]} ${long}`,
    `${long}<b style="text-transform: uppercase">${code[0]}${code[1]!.slice(0, 2)}</b>${code[1]!.slice(2)}${code[2]} ${long}`,
    // One longer than what is kept of the words round a part, in two and in lines of its own.
    `${long}<b>${pass.slice(0, 9)}</b>${pass.slice(9)} ${long}`,
    `${long}${pass
      .match(/.{1,20}/g)!
      .map((line) => `<div>${line}</div>`)
      .join('')}${long}`,
  ];
  const url = await serve(
    t,
    `<!doctype html><title>Shop</title><body><button>Show</button><div id="out"></div><script>
const shows = ${JSON.stringify(shows.map((html) => btoa(html)))}.map((html) => atob(html));
document.querySelector('button').onclick = () => {
  // All of them stand some way from each other, so that none is in the words round another.
  const all = shows.join('<p>' + 'and so on '.repeat(12) + '</p>');
  document.getElementById('out').innerHTML = location.hash ? shows[Number(location.hash.slice(1))] : all;
};
</script></body>`,
    () => 0,
  );
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `import { pb, profile, test } from 'playblocks';
const tell = async () => {
  await pb('save "' + ${JSON.stringify(words)}.join(' ') + '" kept secret as "key"');
  await pb('save "' + ${JSON.stringify(code)}.join('') + '" kept secret as "code"');
  await pb('save "' + ${JSON.stringify(pass.match(/.{1,3}/g))}.join('') + '" kept secret as "pass"');
};
const each = (when) => ['', ...${JSON.stringify(shows.map((_, i) => `#${i}`))}].map((which) => [when, which]);
// The first of them tell of none.
for (const [when, which] of [...each('later'), ...each('lightly').slice(1), ['before', ''], ...each('after')]) test(when + which, async ({ page }) => {
  if (when !== 'lightly') profile({ timeline: 'dense' });
  await page.goto('${url}/' + which);
  if (when === 'before') await tell();
  await pb('click the "Show" Button');
  await pb('ensure the "Show" Button is visible');
  if (when === 'after') await tell();
});
`,
  });
  await runTests(dir, {});
  const files = filesLeft(dir)
    .filter(([p]) => !p.endsWith('/spec.ts'))
    // Any three letters stand somewhere in bytes written as text, or read as it.
    .map(([p, text]): [string, string] => [
      p,
      text.replace(/[\w+/=]{200,}/g, '').replace(/\uFFFD[^\uFFFD]{0,40}(?=\uFFFD)/g, ''),
    ]);
  // The page's own script has it written another way. No three letters of any word of it stand anywhere.
  const lettersOf = (word: string, many: number) =>
    Array.from({ length: word.length - many + 1 }, (_, i) => word.slice(i, i + many));
  // Of the long one six letters are asked for: so many threes stand somewhere in the bytes of a picture.
  const parts = [...[...words, code.join('')].flatMap((word) => lettersOf(word, 3)), ...lettersOf(pass, 6)];
  assert.deepEqual(standsIn(files, new RegExp([...parts, 'WQJZK'].join('|'), 'g')).slice(0, 20), []);
  // What changed on the page is told all the same.
  const logs = files.filter(([p]) => p.endsWith('/log.jsonl')).map(([, text]) => text);
  assert.equal(logs.filter((text) => /"k":"delta".*"text":"\*{6}/.test(text)).length, 30);
});

test('a secret the page cuts in pieces with a tag is in no file, whole or in pieces', async (t) => {
  const page = `<!doctype html><title>Shop</title><body><p>for Kv4<b class="hit">Cut</b>-9xYz!</p>
<ul><li><mark>Kv4Cut-</mark>9xYz</li></ul><button>Buy <i>Kv4</i><i>Cut-9xYz</i></button>
<div><span>K</span><span>v4Cut-9xY</span><span>z</span></div><input placeholder="Kv4Cut-9xYz"></body>`;
  const url = await serve(t, page, () => 0);
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    't.spec.ts': `import { pb, profile, screen, test } from 'playblocks';
for (const ends of ['well', 'badly']) test(ends, async ({ page }) => {
  profile({ timeline: 'dense' });
  await page.goto('${url}/');
  await pb('log {{secret:CARD}}');
  await screen('Shop', async () => { await pb('ensure the "Kv4Cut-9xYz" Text is visible', { timeout: 300, ifItFails: 'ignore' }); });
  if (ends === 'badly') await pb('click the "Gone" Button', { timeout: 800 });
});
`,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: 'Kv4Cut-9xYz' }), /Gone/);
  const files = filesLeft(dir);
  const told = files.flatMap(([p, text]) =>
    [...text.matchAll(/.{0,20}(?:Kv4|v4Cut|Cut-9|9xY).{0,12}/g)].map((m) => `${p}: ${m[0]}`),
  );
  assert.deepEqual([...new Set(told)].slice(0, 20), []);
  // The tags it was cut by stay, and so do the words beside it.
  const kept = files.filter(([p]) => /snapshot\.json$/.test(p)).map(([, text]) => text);
  assert.ok(kept.length && kept.every((text) => /for \*{6}<b [^>]*><\/b>!/.test(text)));
});
