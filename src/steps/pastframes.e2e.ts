// A check of the past looks in every document the test's page showed: in a frame of the page's own site
// or of another, in one that is on another site for the second time (a payment that goes to the bank,
// back to the shop and to the bank again), and in a page or a frame that has gone since. What a frame
// held while it was out of sight was not seen. The run's log tells the same.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type TestContext, test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n";

/** What a frame shows: its Pay button tells "Declined" for half a second, and may go on right then. */
const inside = (name: string) => `<!doctype html><title>${name}</title><p>${name}</p>
<label>Voucher <input id="v" oninput="v2.textContent = 'for ' + this.value"></label><p id="v2"></p>
<button onclick="tell('Declined', 500)">Pay</button>
<button onclick="tell('Moved on'); setTimeout(() => location = '/gone', 60)">Leave</button>
<button onclick="v.value = v.value.toUpperCase(); tell('Paid with ' + v.value); location = '/gone'">Use it</button>
<button onclick="tell('Shut'); setTimeout(() => parent.postMessage('shut', '*'), 60)">Shut it</button>
<div style="height:900px"></div>
<button onclick="setTimeout(() => tell('Confirmed ${name}', 500), 600)">Confirm</button>
<script>
function tell(text, ms) {
  const d = document.createElement('div');
  d.setAttribute('role', 'alert');
  d.textContent = text;
  d.style = 'position:fixed;top:0;right:0;background:#fcc';
  document.body.prepend(d);
  if (ms) setTimeout(() => d.remove(), ms);
}
addEventListener('message', (e) => tell(e.data, 300));
</script>`;

/** The shop: a frame, one that waits out of sight, and buttons that change them. */
const SHOP = `<!doctype html><title>Shop</title><style>
.popup { opacity: 0; visibility: hidden; transition: opacity .15s; } .popup.open { opacity: 1; visibility: visible; }
</style><h1>Shop</h1>
<iframe id="pay" title="Payment" width="400" height="200"></iframe>
<div id="popup" class="popup"><iframe id="chat" title="Chat" width="300" height="150"></iframe></div>
<button onclick="whisper('Nobody home')">Whisper</button>
<button onclick="popup.classList.add('open'); setTimeout(() => whisper('We are open'), 200); setTimeout(() => popup.classList.remove('open'), 900)">Chat</button>
<button onclick="toast.hidden = false; setTimeout(() => location = '/gone', 60)">Leave the shop</button>
<p id="toast" hidden>Goodbye</p>
<script>
const whisper = (text) => chat.contentWindow.postMessage(text, '*');
addEventListener('message', (e) => { if (e.data === 'shut') pay.remove(); });
</script>`;

async function serve(t: TestContext): Promise<number> {
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    const [, page, name] = req.url!.split('/');
    if (page === 'in') return res.end(inside(decodeURIComponent(name)));
    res.end(page === 'gone' ? '<p>Somewhere else</p>' : SHOP);
  });
  t.after(() => server.close());
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return (server.address() as AddressInfo).port;
}

/** The project's helpers: the shop on 127.0.0.1, another site on localhost, a third on other.localhost. */
const head = (port: number) => `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const at = (host, name) => 'http://' + host + ':${port}/in/' + encodeURIComponent(name);
/** The shop with its frames on these pages. */
async function open(page, pay, chat = at('127.0.0.1', 'Chat')) {
  await page.goto('http://127.0.0.1:${port}/');
  await go(page, pay);
  await page.evaluate((src) => { document.getElementById('chat').src = src; }, chat);
  await page.waitForTimeout(400);
}
/** The payment's frame goes to a page, as a payment does by itself. */
async function go(page, src) {
  await page.evaluate((to) => { document.getElementById('pay').src = to; }, src);
  await page.frameLocator('#pay').getByText('Voucher').waitFor();
}
const past = 'in the last 5 seconds, ensure the ';
const no = (line) => expect(pb(line)).rejects.toThrow(/no, it did/);
`;

const passedAll = (s: Awaited<ReturnType<typeof runTests>>) =>
  assert.equal(s.failed + s.flaky, 0, JSON.stringify(s.failures, null, 1));

test('a check of the past looks in frames, in those that are gone and in the page before', async (t) => {
  const port = await serve(t);
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    'past.spec.ts': `${head(port)}
for (const [site, host] of [['its own site', '127.0.0.1'], ['another site', 'localhost']]) {
  test('a frame of ' + site, async ({ page }) => {
    await open(page, at(host, 'Bank'));
    await pb('click the "Pay" Button');
    await pb('wait for 1 second');
    await pb('ensure the "Declined" Text is not visible');
    await pb(past + '"Declined" Text was visible');
    await no(past + '"Declined" Text was not visible');
    await pb(past + '"Refused" Text was not visible');
    await pb('enter "A17" into the "Voucher" Textbox');
    await pb('enter "B20" into the "Voucher" Textbox');
    await pb(past + '"Voucher" Textbox was "A17"');
    await pb(past + '"Voucher" Textbox was not "C99"');
  });

  test('a frame of ' + site + ' that is gone', async ({ page }) => {
    await open(page, at(host, 'Bank'));
    await pb('click the "Leave" Button');
    await pb('wait for 1 second');
    await pb(past + '"Moved on" Text was visible');
    await no(past + '"Moved on" Text was not visible');
    await go(page, at(host, 'Bank'));
    await pb('click the "Shut it" Button');
    await pb('wait for 1 second');
    await pb(past + '"Shut" Text was visible');
    await no(past + '"Shut" Text was not visible');
  });

  test('a frame of ' + site + ' out of sight', async ({ page }) => {
    await open(page, at(host, 'Bank'), at(host, 'Chat words'));
    await pb('click the "Whisper" Button');
    await pb('wait for 1 second');
    await pb('in the last 10 seconds, ensure the "Nobody home" Text was not visible');
    await pb('in the last 10 seconds, ensure the "Chat words" Text was not visible');
    // It fades in with what stood in it, tells something and closes.
    await pb('click the "Chat" Button');
    await pb('wait for 2 seconds');
    await pb(past + '"We are open" Text was visible');
    await pb(past + '"Chat words" Text was visible');
    await pb('in the last 10 seconds, ensure the "Nobody home" Text was not visible');
  });
}

test('the page before', async ({ page }) => {
  await open(page, at('localhost', 'Bank'));
  await pb('click the "Leave the shop" Button');
  await pb('ensure the "Somewhere else" Text is visible');
  await pb(past + '"Goodbye" Text was visible');
  await no(past + '"Goodbye" Text was not visible');
});
`,
  });
  passedAll(await runTests(dir, {}));
});

test('a frame that comes to another site again is listened to, whatever way it came', async (t) => {
  const port = await serve(t);
  const ways = [
    ['localhost', '127.0.0.1', 'localhost'],
    ['localhost', '127.0.0.1', 'other.localhost'],
    ['localhost', 'other.localhost', 'localhost'],
    ['127.0.0.1', 'localhost', '127.0.0.1', 'localhost', '127.0.0.1'],
  ];
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    'ways.spec.ts': `${head(port)}
for (const way of ${JSON.stringify(ways)}) {
  test(way.join(' '), async ({ page }) => {
    await open(page, at(way[0], 'Step 1'));
    for (const [i, host] of way.entries()) {
      if (i) await go(page, at(host, 'Step ' + (i + 1)));
      // It stands below the frame's edge: the step sees the frame scroll.
      await pb('click the "Confirm" Button');
      await pb('wait for 2 seconds');
      await pb(past + '"Confirmed Step ' + (i + 1) + '" Text was visible');
    }
  });
}
`,
  });
  passedAll(await runTests(dir, {}));
  const logs = filesLeft(dir).filter(([p]) => p.endsWith('/log.jsonl'));
  for (const way of ways) {
    const log = logs.find(([, text]) => text.includes(`"msg":"${way.join(' ')}"`))![1];
    for (const i of way.keys())
      assert.ok(log.includes(`appeared: alert \\"Confirmed Step ${i + 1}\\"`), `${way.join(' ')}: ${i + 1}`);
  }
});

test('a secret typed into a frame that writes it another way, tells it and goes stands in no file of the run', async (t) => {
  const port = await serve(t);
  const dir = freshProject(t, {
    'playwright.config.ts': CONFIG,
    'secret.spec.ts': `${head(port)}
for (const host of ['127.0.0.1', 'localhost'])
  test('typed on ' + host, async ({ page }) => {
    await open(page, at(host, 'Bank'));
    await pb('enter "{{secret:CARD}}" into the "Voucher" Textbox');
    await pb('wait for 2 seconds');
    await pb('click the "Use it" Button');
    await pb('wait for 1 second');
    await pb(past + 'Text containing "Paid with" was visible');
  });
`,
  });
  passedAll(await runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_CARD: 'ZQ7x-Vault9' }));
  const files = filesLeft(dir);
  assert.deepEqual(
    files.flatMap(([p, text]) =>
      [...`${p}\n${text}`.matchAll(/.{0,30}ZQ7x-.{0,20}/gi)].map((m) => `${p}: ${m[0]}`),
    ),
    [],
  );
  assert.ok(files.some(([p, text]) => p.endsWith('/log.jsonl') && text.includes('Paid with ******')));
});
