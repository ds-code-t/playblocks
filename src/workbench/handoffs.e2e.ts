// Responsiveness (Dan, 2026-12-03, voice: "it's kind of sluggish"): a role-play of an agent and a
// person, timing each hand-off between them: a walkthrough, typing (with the blinking caret),
// chat and a question.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

const PAGE = `<!doctype html><html><head><title>Form</title></head><body>
<h1>Sign up</h1>
<button id="start">Start</button>
<label>Name <input id="name"></label>
<label>Color <select id="color"><option>Red</option><option>Blue</option></select></label>
<label><input type="checkbox" id="agree"> Agree</label>
<label>Password <input type="password" id="pw"></label>
<label>Card number <input id="card" autocomplete="cc-number"></label>
<button id="submit">Submit</button>
<form action="/" method="get"><input type="search" id="search" name="q" aria-label="Search"></form>
<div style="height:3000px"></div>
<button id="far">Far away</button>
<button id="under" style="position:absolute;top:60px;left:720px">Under</button>
<div id="cover" style="position:absolute;top:50px;left:710px;width:200px;height:60px;background:#eee">cover</div>
</body></html>`;

async function setup(t: { after(fn: () => void | Promise<void>): void }) {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.close();
  });
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), overlay: 'open' });
  t.after(() => wb.stop());
  let bytes = 0;
  let calls = 0;
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, {
      out: (text: string) => {
        bytes += text.length;
      },
      cwd: dir,
      env: {},
    });
    calls++;
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as any;
  };
  const all = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items ?? [];
  };
  await agent('session', 'start', url);
  const page = wb.sessions.get().page as Page;
  const meter = () => {
    bytes = 0;
    calls = 0;
  };
  return { agent, all, page, meter, used: () => ({ bytes, calls }), wb };
}

const comment = (page: Page, text: string) =>
  page.waitForFunction(
    // The card's own text (a "Do it for me" button may follow it).
    (t) =>
      (window as any).__pbOverlay?.host.shadowRoot.querySelector('.comment')?.firstChild?.textContent === t,
    text,
  );

test('each hand-off between the person and the agent lands quickly (Dan, 2026-12-03: responsiveness)', async (t) => {
  const t00 = Date.now();
  const { agent, page } = await setup(t);
  const laps: Record<string, number> = {};
  const lap = (() => {
    let t0 = Date.now();
    return (what: string) => {
      const n = Date.now();
      laps[what] = n - t0;
      t0 = n;
    };
  })();
  laps.start = Date.now() - t00;
  lap('-');
  const steps = [
    { target: 'the "Start" Button', text: 'Press Start' },
    { target: 'the "Name" Textbox', text: 'Type your name', action: 'type' },
    { target: 'the "Submit" Button', text: 'Submit' },
  ];
  const { id } = await agent('guide', 'walkthrough', '--steps', JSON.stringify(steps));
  lap('walkthrough call returns');
  await comment(page, 'Press Start');
  lap('first step shown on the page');
  await page.click('#start');
  await comment(page, 'Type your name');
  lap('click -> next step shown');
  await page.waitForFunction(
    () => !!(window as any).__pbOverlay?.host.shadowRoot.querySelector('.place.caret'),
  );
  await page.click('#name');
  await page.fill('#name', 'Ava');
  await page.locator('#name').blur();
  await comment(page, 'Submit');
  lap('typed + blur -> next step shown');
  await page.click('#submit');
  await agent('events', 'wait', '--until', 'guide.done', '--id', id, '--timeout', '20000');
  lap('last click -> agent told it is done');
  await agent('chat', 'send', 'Thanks, all done.');
  await page.waitForFunction(() =>
    /Thanks, all done/.test((window as any).__pbOverlay?.host.shadowRoot.textContent ?? ''),
  );
  lap('chat send -> shown on the page');
  const asked = await agent('ask', 'Which color?', '--choices', JSON.stringify(['Red', 'Blue']));
  lap('ask call returns');
  await page.waitForFunction(() =>
    /Which color/.test((window as any).__pbOverlay?.host.shadowRoot.textContent ?? ''),
  );
  lap('question shown on the page');
  assert.match(asked.id, /^q\d+$/);
  // Generous bounds (slow CI machines); the point is to catch a hand-off that starts waiting on a timer.
  console.log(`hand-offs (ms): ${JSON.stringify(laps)}`);
  // Start-up on a cold Windows CI machine has taken 15 s; the hand-offs themselves stay well under 2 s.
  for (const [k, ms] of Object.entries(laps))
    assert.ok(ms < (k === 'start' ? 60_000 : 2_000), `${k}: ${ms} ms`);
});
