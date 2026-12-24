// A secret typed into a page that repeats it at each key: on the page as text, as new elements, late
// and now and then, in its console, its requests, its address and its title. What a run keeps holds
// none of its beginnings, and still says what the page showed in the end and what came after. And a
// secret a line marks itself, or an error names: no file a run leaves holds it, Playwright's included.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SECRET = 'ZQ7x-Vault9';
const PAGE = `<!doctype html><title>Shop</title><body>
<label>Card secret <input id="c"></label><button id="b">Pay</button>
<p id="echo">nothing</p><div id="glued"><span>as</span><b></b></div><div id="made"></div><p id="now-and-then">-</p>
<p id="late">-</p><p id="slow">-</p><p id="hint"></p><ul id="list"></ul>
<div role="status" id="status" style="display:none;position:fixed;right:10px;top:10px;width:300px;padding:9px;background:#222;color:#fff"></div>
<script>
const $ = (id) => document.getElementById(id);
const c = $('c');
let waiting, slow;
c.addEventListener('input', () => {
  const v = c.value;
  $('echo').textContent = 'typed ' + v;
  $('glued').lastChild.textContent = v;
  $('made').innerHTML = '<i>made</i><em>' + v + '</em>';
  if (!waiting) {
    $('now-and-then').textContent = 'then ' + v;
    waiting = setTimeout(() => { waiting = 0; $('now-and-then').textContent = 'then ' + c.value; }, 150);
  }
  if (!slow) $('slow').textContent = 'slow ' + v;
  clearTimeout(slow);
  slow = setTimeout(() => { $('slow').textContent = 'slow ' + c.value; }, 120);
  requestAnimationFrame(() => { $('late').textContent = 'late ' + v; });
  $('status').style.display = 'block';
  $('status').textContent = 'Looking for ' + v;
  $('hint').textContent = v.length < 5 ? 'Too short' : 'Long enough';
  $('list').innerHTML = [1, 2, 3].map((n) => '<li>' + v + n + '</li>').join('');
  console.log('typed ' + v);
  console.log('find', { q: v });
  fetch('/find?q=' + v, { method: 'POST', body: JSON.stringify({ q: v }) }).catch(() => {});
  history.replaceState(null, '', '#q=' + v);
  document.title = 'Find ' + v;
});
$('b').onclick = () => {
  $('hint').textContent = 'Paying';
  setTimeout(() => { $('hint').textContent = 'Paid'; }, 200);
};
</script></body>`;

const SPEC = `import { pb, test } from 'playblocks';
test('typed', async ({ page }) => {
  await page.route('https://shop.test/**', (r) =>
    r.request().resourceType() === 'document'
      ? r.fulfill({ contentType: 'text/html', body: ${JSON.stringify(PAGE)} })
      : r.fulfill({ status: 200, body: '{}' }));
  await page.goto('https://shop.test/');
  await pb('enter "{{secret:CARD}}" into the "Card secret" Textbox');
  await pb('click the "Pay" Button');
  await page.waitForTimeout(400);
  await pb('in the last 10 seconds, ensure the "Paying" Text was visible');
  await page.waitForTimeout(1000);
  await pb('click the "Gone" Button', { timeout: 500 });
});
`;

test('a run keeps no beginning of a secret the page repeats as it is typed', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  // It fails at its end, so what a failure keeps is there too.
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }), /Gone/);
  const files = filesLeft(dir);
  const record = files.find(([p]) => p.endsWith('record.json'))![1];
  const log = files.find(([p]) => p.endsWith('log.jsonl'))![1];
  const rows = files.find(([p]) => /watch.*\.ndjson$/.test(p) && p.includes('playblocks-results'))![1];
  const told: string[] = [];
  for (const [p, text] of files) {
    // A database holds bytes that are no text: one letter in them says nothing.
    const begins = p.endsWith('.db')
      ? /(typed |then |late |slow |for |Find |q=)ZQ?(?![\w])|ZQ7/g
      : /(typed |then |late |slow |for |Find |q=|"|as|made|>)ZQ?(?![\w])|ZQ7/g;
    for (const m of text.matchAll(begins))
      told.push(`${p}: ${text.slice(Math.max(0, m.index - 40), m.index + 30)}`);
  }
  assert.deepEqual(told, []);
  // What the page showed once the secret was whole is there, masked, and what it showed after.
  const changes = log
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
    .flatMap((e) => (e.d?.changes ?? []) as { text: string }[])
    .map((c) => c.text);
  for (const seen of [
    'typed ******',
    'as******',
    'made******',
    'then ******',
    'late ******',
    'slow ******',
    'Long enough',
    'Paying',
    'Paid',
  ])
    assert.ok(changes.includes(seen), `${seen}: ${JSON.stringify(changes)}`);
  assert.ok(!changes.includes('Too short'), 'what came and went between two letters is not looked at');
  assert.match(rows, /"text":"typed \*{6}"/, 'the last line of the console, whole');
  assert.match(rows, /shop\.test\/find\?\[redacted\]/, 'a request says where it went');
  assert.match(record, /\*{6}/);
});

/** Each way a line itself says a value is a secret, and an error that names one, wherever it is thrown. */
const MARKED = `import { data, flow, inBackground, pb, step, test } from 'playblocks';
// Put together here, so the test's own source, which a report quotes, holds none of them.
const secret = (n) => ['hun', 'ter2-', n].join('');
const HTML = '<label>Note <input></label><button onclick="prompt(1)">Ask</button>';
const refuse = flow('Refuse', async () => { throw new Error('card ' + secret('flow') + ' refused'); });
test('marked', async ({ page }) => {
  await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
  await page.goto('https://shop.test/');
  await pb('enter {{$mask("' + secret('function') + '")}} into the "Note" Textbox');
  await pb('enter "[~mask: ' + secret('tag') + '~]" into the "Note" Textbox');
  await pb('enter "' + secret('typed') + '" mask into the "Note" Textbox');
  await pb('set the "Note" Textbox to "' + secret('set') + '" mask');
  await pb('log "' + secret('log') + '" mask');
  await pb('given "pin" is "' + secret('given') + '" mask');
  await pb('set the "Note" Textbox to "{{pin}}"');
  await pb('save "' + secret('kept') + '" kept secret as "k"');
  await pb('click the "Ask" Button, then answer "' + secret('dialog') + '" mask to the Dialog');
  await pb('set the Browser\\'s "token" cookie to "' + secret('cookie') + '" mask');
  await pb('verify the "Note" Textbox is "' + secret('check') + '" mask', { timeout: 200 });
  await pb('if the "Gone" Button exists, enter "' + secret('unreached') + '" mask into the "Note" Textbox');
  await pb('log {{$mask(' + [4815, 162342].join('') + ')}}');
  await pb('fail the test with "' + secret('fail') + '" mask');
});
test('in a step', async () => {
  await pb('save "' + secret('step') + '" kept secret as "k"');
  await step('refused', async () => { throw new Error('card ' + data.get('k') + ' refused'); });
});
test('in a flow', async () => {
  await pb('log "' + secret('flow') + '" mask');
  await refuse({});
});
test('in the background', async () => {
  await pb('log "' + secret('behind') + '" mask');
  inBackground('Upload', async () => { throw new Error('card ' + secret('behind') + ' refused'); });
});
test('outside every step', async () => {
  await pb('save "' + secret('bare') + '" kept secret as "k"');
  throw new Error('card ' + data.get('k') + ' refused');
});
test('a variable', async () => {
  throw new Error('card ' + process.env.PLAYBLOCKS_SECRET_CARD + ' refused');
});
`;

test("what a run leaves, Playwright's own report too, holds no secret a line marks and no error's", async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': MARKED,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }), /6 failed/);
  const files = filesLeft(dir);
  assert.deepEqual(
    files.flatMap(([p, text]) =>
      [...new Set(text.match(/hunter2-\w*|ZQ7x\S*|4815162342/g))].map((s) => `${p}: ${s}`),
    ),
    [],
  );
  // A picture is named after its step, so its file's name tells the step too.
  assert.deepEqual(
    (readdirSync(dir, { recursive: true }) as string[]).filter((p) => /hunter2/.test(p)),
    [],
  );
  const report = files.find(([p]) => p.endsWith('last-run.json'))![1];
  assert.match(report, /enter \\"\*{6}\\" mask into the \\"Note\\" Textbox/);
  assert.ok((report.match(/"message": "Error: card \*{6} refused/g) ?? []).length >= 4);
});

test('nor how a page says a card in groups to its console, at each key and later', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { pb, test } from 'playblocks';
const PAGE = \`<label>Card <input id="c"></label><p id="said">-</p><script>
const c = document.getElementById('c');
c.oninput = () => {
  const groups = c.value.replace(/(.{4})(?=.)/g, '$1 ');
  console.log('Card ' + groups);
  console.log('order', { card: groups });
  console.log('Split ' + groups.replaceAll(' ', ' | '));
  setTimeout(() => console.log('Checked ' + groups), 700);
};
</script>\`;
test('groups', async ({ page }) => {
  await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await page.goto('https://shop.test/');
  await pb('enter "{{secret:CARD}}" into the "Card" Textbox');
  await page.waitForTimeout(1200);
  throw new Error('over');
});
`,
  });
  const env = { ...process.env, PLAYBLOCKS_SECRET_CARD: '4539148803436467' };
  await assert.rejects(runTests(dir, {}, env), /1 failed/);
  const files = filesLeft(dir);
  // The digits of a time in Chrome's own trace are none of the card's.
  const card = /4539 \d|1488 0|0343 6|\*{6} \d|\| \d|(?<!"(?:ts|tts|dur|tdur)":\d*)4539148/g;
  assert.deepEqual(standsIn(files, card), []);
  const watched = files.find(([p]) => p.endsWith('watch.ndjson'))![1];
  assert.match(watched, /"text":"Checked \*{6}"/);
});
