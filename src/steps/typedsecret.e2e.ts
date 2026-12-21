// A secret typed into a page that repeats it at each key: on the page as text, as new elements, late
// and now and then, in its console, its requests, its address and its title. What a run keeps holds
// none of its beginnings, and still says what the page showed in the end and what came after.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SECRET = 'ZQ7x-Vault9';
const PAGE = `<!doctype html><title>Shop</title><body>
<label>Card secret <input id="c"></label><button id="b">Pay</button>
<p id="echo">nothing</p><div id="glued"><span>as</span><b></b></div><div id="made"></div><p id="now-and-then">-</p>
<p id="late">-</p><p id="hint"></p><ul id="list"></ul>
<div role="status" id="status" style="display:none;position:fixed;right:10px;top:10px;width:300px;padding:9px;background:#222;color:#fff"></div>
<script>
const $ = (id) => document.getElementById(id);
const c = $('c');
let waiting;
c.addEventListener('input', () => {
  const v = c.value;
  $('echo').textContent = 'typed ' + v;
  $('glued').lastChild.textContent = v;
  $('made').innerHTML = '<i>made</i><em>' + v + '</em>';
  if (!waiting) {
    $('now-and-then').textContent = 'then ' + v;
    waiting = setTimeout(() => { waiting = 0; $('now-and-then').textContent = 'then ' + c.value; }, 150);
  }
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

/** Every file a run left, its text (a zipped page's too). */
function filesOf(dir: string): [string, string][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e): [string, string][] => {
    const p = join(dir, e.name);
    if (e.name === 'node_modules' || e.name.endsWith('spec.ts')) return [];
    if (e.isDirectory()) return filesOf(p);
    if (/\.(png|jpe?g|webm)$/.test(e.name)) return [];
    const bytes = readFileSync(p);
    return [[p, (e.name.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString('utf8')]];
  });
}

test('a run keeps no beginning of a secret the page repeats as it is typed', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  // It fails at its end, so what a failure keeps is there too.
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: SECRET }), /Gone/);
  const files = filesOf(dir);
  const record = files.find(([p]) => p.endsWith('record.json'))![1];
  const log = files.find(([p]) => p.endsWith('log.jsonl'))![1];
  const rows = files.find(([p]) => /watch.*\.ndjson$/.test(p) && p.includes('playblocks-results'))![1];
  const told: string[] = [];
  for (const [p, text] of files) {
    if (p.endsWith('last-run.json')) continue; // Playwright's own report
    for (const m of text.matchAll(/(typed |then |late |for |Find |q=|"|as|made|>)ZQ?(?![\w])|ZQ7/g))
      told.push(`${relative(dir, p)}: ${text.slice(Math.max(0, m.index - 40), m.index + 30)}`);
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

test('a value a step itself marks as a secret is masked in its own row too, and in its error', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { group, pb, test } from 'playblocks';
test('marked', async ({ page }) => {
  await page.setContent('<label>Note <input></label>');
  await pb('enter {{$mask("hunter2")}} into the "Note" Textbox');
  await group('refused', async () => { throw new Error('card hunter2 refused'); });
});
`,
  });
  await assert.rejects(runTests(dir, {}));
  const kept = filesOf(dir).filter(([p]) => /playblocks-results|playblocks-events/.test(p));
  assert.deepEqual(
    kept
      .filter(([p, text]) => !/spec\.ts|\.md$/.test(p) && text.includes('hunter2'))
      .map(([p]) => relative(dir, p)),
    [],
  );
});
