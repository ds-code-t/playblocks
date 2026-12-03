// Phase 20: the browser as the interface. Steps on any driver, generated pages that can
// only reach registry ops, and the chat window's notifications, floating, and screen sharing.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const APP = `<!doctype html><title>Form</title><h1>Form</h1>
<label>Name <input id="name"></label><button id="save">Save</button><p id="out"></p>
<script>document.getElementById('save').onclick = () => {
  setTimeout(() => { document.getElementById('out').textContent = 'Saved ' + document.getElementById('name').value; }, 300);
};</script>`;

async function setup(t: { after(fn: () => void | Promise<void>): void }) {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(APP));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.close();
  });
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as any;
  };
  return { url, wb, agent, dir };
}

test('step sentences run through the driver (the way desktop steps run)', async (t) => {
  const { url, wb, agent, dir } = await setup(t);
  await agent('session', 'start', url);
  const r = await agent(
    'step',
    'enter "Ava" into the "Name" Textbox, then click the "Save" Button, then ensure the "Saved Ava" Text is visible, then save the "Saved Ava" Text as "msg"',
  );
  assert.deepEqual(r.done, ['enter', 'click', 'assert', 'save']);
  assert.deepEqual(r.saved, { msg: 'Saved Ava' });
  assert.equal(await (wb.sessions.get().page as Page).inputValue('#name'), 'Ava');
  await agent('step', 'ensure the title is "Form"');
  const e: Envelope = await main(['step', 'ensure the "Nope" Text is visible', '--timeout', '300'], {
    out: () => {},
    cwd: dir,
    env: {},
  });
  assert.equal(e.err?.code, 'E_ASSERT');
});

test('a generated page reaches registry ops and the stream, and nothing else', async (t) => {
  const { wb, agent } = await setup(t);
  await agent('chat', 'send', 'hello from the agent');
  const port = new URL(wb.url).port;
  const html = `<!doctype html><html><head><title>Report</title></head><body><h1>Report</h1><script>
(async () => {
  const out = {};
  const r = await pb.call('chat.read');
  out.invoke = r.ok && r.items[0].text;
  for (const [k, u] of [['dashboard', PB.base + '/dashboard/'], ['outside', 'https://example.com/'], ['stop', PB.base + '/stop']]) {
    try { await fetch(u, { method: k === 'stop' ? 'POST' : 'GET' }); out[k] = 'reached'; } catch { out[k] = 'blocked'; }
  }
  const denied = await pb.call('chat.send', { text: 'x', file: '/etc/hosts' });
  out.undeclared = denied.err && denied.err.code;
  // The Workbench's state (topic gui) is never streamed to a page; its own topics are.
  out.gui = await new Promise((res) => { const e = pb.events((m) => { e.close(); res(m.type); }, 'gui'); setTimeout(() => { e.close(); res('none'); }, 1500); });
  document.body.dataset.result = JSON.stringify(out);
})();
</script></body></html>`;
  const pub = await agent('page', 'publish', 'report', '--html', html, '--ops', 'chat.read');
  assert.match(pub.url, new RegExp(`^http://127\\.0\\.0\\.1:${port}/pages/report\\?pt=[0-9a-f]{32}$`));
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(pub.url);
  await page.waitForFunction(() => !!document.body.dataset.result, null, { timeout: 15_000 });
  const out = JSON.parse((await page.evaluate(() => document.body.dataset.result))!);
  assert.deepEqual(out, {
    invoke: 'hello from the agent',
    dashboard: 'blocked',
    outside: 'blocked',
    stop: 'blocked',
    undeclared: 'E_TIER',
    gui: 'none',
  });
  // An op a page may call can still not reach files outside the project.
  const pt0 = new URL(pub.url).searchParams.get('pt')!;
  await agent('page', 'publish', 'report', '--html', html, '--ops', 'chat.read,chat.send');
  const outside = await fetch(`http://127.0.0.1:${port}/invoke`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-pb-token': pt0 },
    body: JSON.stringify({ op: 'chat.send', input: { text: 'x', file: '/etc/hosts' }, opts: {} }),
  }).then((r) => r.json());
  assert.equal(outside.err?.code, 'E_INPUT');
  // Pages may not ask for the Workbench's topic or control-tier ops.
  await assert.rejects(agent('page', 'publish', 'x', '--html', 'x', '--topics', 'gui'), /gui/);
  await assert.rejects(agent('page', 'publish', 'x', '--html', 'x', '--ops', 'eval'), /human-mode/);
  // The page token opens nothing but the page, /invoke, and /events.
  const pt = new URL(pub.url).searchParams.get('pt')!;
  assert.equal((await fetch(`http://127.0.0.1:${port}/dashboard/?t=${pt}`)).status, 403);
  assert.equal(
    (await fetch(`http://127.0.0.1:${port}/stop`, { method: 'POST', headers: { 'x-pb-token': pt } })).status,
    403,
  );
  // A page acts in human mode whatever it asks for.
  const full = await fetch(`http://127.0.0.1:${port}/invoke`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-pb-token': pt },
    body: JSON.stringify({ op: 'eval', input: { js: '1' }, opts: { surface: 'agent' } }),
  }).then((r) => r.json());
  assert.equal(full.ok, false);
  await agent('page', 'remove', 'report');
  assert.equal((await fetch(pub.url)).status, 403);
});

test('the chat window notifies in the background, floats, and shares a picture of the screen', async (t) => {
  const { wb, agent } = await setup(t);
  const { url } = await agent('chat', 'open', '--window', 'none');
  assert.match(url, /\/chat\?t=/);
  const ctx = await browser.newContext();
  t.after(() => ctx.close());
  await ctx.addInitScript(() => {
    const w = window as any;
    // The window is in the background; notifications are allowed and recorded.
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' });
    w.__notes = [];
    w.Notification = class {
      static permission = 'granted';
      constructor(title: string, o: { body: string }) {
        w.__notes.push([title, o.body]);
      }
    };
    // A floating window, stood in for by an iframe's window.
    Object.defineProperty(w, 'documentPictureInPicture', {
      configurable: true,
      value: {
        requestWindow: async () => {
          const f = document.createElement('iframe');
          f.id = 'pip';
          f.srcdoc = '<!doctype html><html><head></head><body></body></html>';
          const loaded = new Promise((r) => {
            f.onload = r;
          });
          document.body.append(f);
          await loaded;
          return f.contentWindow;
        },
      },
    });
    // Screen sharing, stood in for by a canvas stream.
    navigator.mediaDevices.getDisplayMedia = async () => {
      const c = document.createElement('canvas');
      c.width = 40;
      c.height = 30;
      const g = c.getContext('2d')!;
      g.fillStyle = '#2f5bd3';
      g.fillRect(0, 0, 40, 30);
      const s = c.captureStream(5);
      setInterval(() => g.fillRect(0, 0, 40, 30), 50);
      return s;
    };
  });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForSelector('body[data-ready]');
  // A question while the window is in the background raises a notification.
  await agent('ask', 'Ready to start?', '--choices', 'Yes,No');
  await page.waitForFunction(() => (window as any).__notes.length > 0);
  assert.deepEqual(await page.evaluate(() => (window as any).__notes[0]), [
    'The agent has a question',
    'Ready to start?',
  ]);
  // Float: the panel moves into the floating window and keeps working there.
  assert.equal(await page.isVisible('#chat-float'), true);
  await page.click('#chat-float');
  await page.waitForFunction(() => document.body.dataset.floating === '1');
  const pip = page.frameLocator('#pip');
  await pip.locator('#chat-text').fill('typed in the floating window');
  await pip.locator('#chat-send').click();
  const ev = await agent('events', 'wait', '--types', 'chat', '--timeout', '5000');
  assert.equal(ev.events.at(-1).text, 'typed in the floating window');
  // Share screen: one frame goes to the agent as a picture.
  await page.click('#chat-screen');
  const shot = await agent(
    'events',
    'wait',
    '--after',
    String(ev.cursor),
    '--until',
    'screen',
    '--timeout',
    '10000',
  );
  const file = shot.events.at(-1).file as string;
  assert.match(file, /^\.playblocks\/uploads\/\d+-screen\.png$/);
  void wb;
});
