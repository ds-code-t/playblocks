// The agent channel. One event inbox, questions and walkthroughs that return at once, placement batches
// that report back, and secrets that are never recorded.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { readFrame } from '../snapshot/index.ts';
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

test('a five-step guided flow takes 3 agent calls and under 1.5 KB of replies', async (t) => {
  const { agent, page, meter, used } = await setup(t);
  meter();
  const steps = [
    { target: 'the "Start" Button', text: 'Press Start' },
    { target: 'the "Name" Textbox', text: 'Type your name', action: 'type' },
    { target: 'the "Color" Dropdown', text: 'Pick a color', action: 'select' },
    { target: 'the "Agree" Checkbox', text: 'Agree to the terms', action: 'check' },
    { target: 'the "Submit" Button', text: 'Submit' },
  ];
  // The first call starts the walkthrough; it returns at once.
  const { id } = await agent('guide', 'walkthrough', '--steps', JSON.stringify(steps));
  assert.match(id, /^g\d+$/);
  // The person follows the guide (clicking elsewhere does not advance a typing step).
  await comment(page, 'Press Start');
  await page.click('#start');
  await comment(page, 'Type your name');
  await page.click('#name');
  await page.fill('#name', 'Ava');
  await page.locator('#name').blur();
  await comment(page, 'Pick a color');
  await page.selectOption('#color', 'Blue');
  await comment(page, 'Agree to the terms');
  await page.check('#agree');
  await comment(page, 'Submit');
  await page.click('#submit');
  // The second gives everything the person did, up to the end of the guide.
  const r = await agent('events', 'wait', '--until', 'guide.done', '--id', id, '--timeout', '20000');
  const types = r.events.map((e: { type: string }) => e.type);
  assert.deepEqual(types, [
    'guide.step',
    'guide.step',
    'guide.step',
    'guide.step',
    'guide.step',
    'guide.done',
  ]);
  assert.equal(r.events.at(-1).steps, 5);
  // The third thanks the person.
  await agent('chat', 'send', 'Thanks, all done.');
  const u = used();
  assert.equal(u.calls, 3);
  assert.ok(u.bytes < 1500, `${u.bytes} bytes`);
});

test('questions return an id at once; the answer and chat come through one cursor', async (t) => {
  const { agent, page } = await setup(t);
  const { id } = await agent('ask', 'Which plan?', '--choices', 'Free,Pro');
  assert.match(id, /^q\d+$/);
  const o = (sel: string) => page.locator(`[data-pb-overlay] ${sel}`);
  await o('[data-answer="Pro"]').click();
  await o('#pb-text').fill('Pro please');
  await o('#pb-send').click();
  const first = await agent('events', 'wait', '--after', '0', '--until', 'chat', '--timeout', '10000');
  const answer = first.events.find((e: { type: string }) => e.type === 'answer');
  assert.deepEqual([answer.id, answer.value], [id, 'Pro']);
  assert.equal(first.events.at(-1).text, 'Pro please');
  // Nothing new after the cursor: returns at the timeout with what it has.
  const none = await agent('events', 'wait', '--after', String(first.cursor), '--timeout', '200');
  assert.deepEqual([none.events, none.timedOut, none.cursor], [[], true, first.cursor]);
});

test('a placement batch reports missing targets, visibility, and overlaps instead of failing', async (t) => {
  const { agent, page } = await setup(t);
  const r = await agent(
    'guide',
    'place',
    '--items',
    JSON.stringify([
      { kind: 'highlight', target: 'the "Start" Button' },
      { kind: 'highlight', target: 'the "Nope" Button' },
      { kind: 'highlight', target: 'the "Under" Button' },
      { kind: 'label', target: 'the "Name" Textbox', text: 'one' },
      { kind: 'label', target: 'the "Name" Textbox', text: 'two' },
    ]),
  );
  assert.equal(r.placed.length, 4, JSON.stringify(r));
  assert.deepEqual(
    r.miss.map((m: { i: number; code: string }) => [m.i, m.code]),
    [[1, 'E_NOT_FOUND']],
  );
  const [start, under, one, two] = r.placed;
  assert.equal(start.visible, true);
  assert.deepEqual([under.visible, under.why, under.by], [false, 'covered', 'div#cover "cover"']);
  assert.deepEqual(one.overlaps, [two.id]);
  assert.deepEqual(two.overlaps, [one.id]);
  // A target far down the page is scrolled into view when placed; after scrolling
  // back up, guide.list says it is off screen.
  const far = await agent(
    'guide',
    'place',
    '--replace',
    '--items',
    '[{"kind":"highlight","target":"the \\"Far away\\" Button"}]',
  );
  assert.equal(far.placed[0].visible, true);
  await page.evaluate(() => scrollTo(0, 0));
  const list = await agent('guide', 'list');
  assert.deepEqual([list.visible, list.why], [false, 'offscreen']);
});

test('values in password, card, and one-time-code fields are never recorded or captured', async (t) => {
  const { agent, all, page, wb } = await setup(t);
  await agent('record', 'start');
  await page.fill('#pw', 'hunter22');
  await page.locator('#pw').blur();
  await page.fill('#card', '4111111111111111');
  await page.locator('#card').blur();
  await page.fill('#name', 'Ava');
  await page.locator('#name').blur();
  // Each recorded action is turned into a step from a fresh capture; wait for all three.
  for (let i = 0; i < 50 && (await all('record', 'list')).length < 3; i++) await page.waitForTimeout(100);
  const steps = JSON.stringify(await all('record', 'stop'));
  assert.ok(!steps.includes('hunter22') && !steps.includes('4111111111111111'), steps);
  assert.ok(steps.includes('Ava'), steps);
  const snap = JSON.stringify(await agent('snap'));
  assert.ok(!snap.includes('hunter22') && !snap.includes('4111111111111111'));
  // The session's latest snapshot, a frame of its store.
  const file = readFrame(wb.sessions.get().lastFile!).html;
  assert.ok(file.includes('Ava'), 'the capture keeps ordinary values');
  assert.ok(!file.includes('hunter22') && !file.includes('4111111111111111'));
});

test("the agent's own input is not recorded and does not advance a walkthrough", async (t) => {
  const { agent, all, page } = await setup(t);
  await agent('record', 'start');
  await agent('act', 'click', 'the "Start" Button');
  await page.waitForTimeout(400);
  assert.equal((await all('record', 'list')).length, 0, 'an agent click is not a recorded step');
  await page.click('#name');
  await page.fill('#name', 'Bo');
  await page.locator('#name').blur();
  for (let i = 0; i < 50 && (await all('record', 'list')).length < 1; i++) await page.waitForTimeout(100);
  const steps = JSON.stringify(await all('record', 'stop'));
  assert.ok(steps.includes('Bo'), steps);
  assert.ok(!steps.includes('Start'), `the agent's click stays out: ${steps}`);
});

test('recording keeps one step per action: no click for a checkbox, a field or plain text', async (t) => {
  const { agent, all, page } = await setup(t);
  await agent('record', 'start');
  await page.click('h1'); // plain text: not an action
  await page.click('#agree'); // recorded by its change: check
  await page.click('#start');
  await page.click('#name');
  await page.keyboard.type('Zed');
  await page.keyboard.press('Tab');
  for (let i = 0; i < 50 && (await all('record', 'list')).length < 4; i++) await page.waitForTimeout(100);
  await page.waitForTimeout(300);
  const steps = JSON.stringify(await all('record', 'stop'));
  assert.equal((steps.match(/Agree/g) ?? []).length, 1, steps);
  // A box is clicked (check and uncheck are not verbs).
  assert.ok(steps.includes('click the \\"Agree\\" Checkbox') && steps.includes('Start'), steps);
  assert.ok(!steps.includes('Sign up'), `a click on the heading is not recorded: ${steps}`);
  // The field's text comes before the Tab that left it, once.
  assert.ok(steps.indexOf('Zed') < steps.indexOf('Tab'), steps);
  assert.equal((steps.match(/Zed/g) ?? []).length, 1, steps);
});

test('text typed into a search field is recorded even when Enter submits the page', async (t) => {
  const { agent, all, page } = await setup(t);
  await agent('record', 'start');
  await page.click('#search');
  await page.keyboard.type('find me');
  await Promise.all([page.waitForNavigation().catch(() => {}), page.keyboard.press('Enter')]);
  for (let i = 0; i < 50 && (await all('record', 'list')).length < 2; i++) await page.waitForTimeout(100);
  const steps = JSON.stringify(await all('record', 'stop'));
  assert.ok(steps.includes('enter \\"find me\\" into the \\"Search\\"'), steps);
  assert.ok(steps.indexOf('find me') < steps.indexOf('Enter'), steps);
});

test("record stop collects what arrives late: the last click and the focused field's text", async (t) => {
  const { agent, all, page } = await setup(t);
  await agent('record', 'start');
  await page.click('#start');
  await page.click('#name');
  await page.keyboard.type('Late');
  // No wait and no blur: the click is still being turned into a step, and the field's change
  // event has not fired.
  const steps = (await all('record', 'stop')) as string[];
  const text = JSON.stringify(steps);
  assert.ok(steps.includes('click the "Start" Button'), text);
  assert.ok(steps.includes('enter "Late" into the "Name" Textbox'), text);
  assert.ok(text.indexOf('Start') < text.indexOf('Late'), text);
  // Leaving the field afterwards records nothing more.
  await page.locator('#name').blur();
  await page.waitForTimeout(300);
  assert.equal((await all('record', 'list')).length, steps.length);
});

test('a new question card is scrolled into view below a long chat', async (t) => {
  const { agent, page } = await setup(t);
  for (let i = 0; i < 12; i++) await agent('chat', 'send', `message number ${i} with some words in it`);
  await agent('ask', 'Which one?', '--choices', 'A,B');
  const at = async () =>
    page.evaluate(() => {
      const log = document.querySelector('[data-pb-overlay]')!.shadowRoot!.getElementById('pb-log')!;
      const card = log.querySelector('.card')!.getBoundingClientRect();
      const box = log.getBoundingClientRect();
      return {
        overflow: log.scrollHeight > log.clientHeight,
        inside: card.bottom <= box.bottom + 1,
        d: [log.scrollTop, log.scrollHeight, log.clientHeight, card.top, card.bottom, box.top, box.bottom],
      };
    });
  for (let i = 0; i < 20 && !(await at().catch(() => undefined))?.inside; i++) await page.waitForTimeout(100);
  const r = await at();
  assert.ok(r.overflow, 'the chat is longer than the panel');
  assert.ok(r.inside, `the card is in view: ${JSON.stringify(r)}`);
});

test('after a reload the panel comes back with its chat, and placements are found again', async (t) => {
  const { agent, page } = await setup(t);
  await agent('chat', 'send', 'before the reload');
  await agent('guide', 'place', '--items', '[{"kind":"highlight","target":"the \\"Start\\" Button"}]');
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__pbOverlay?.host.shadowRoot);
  const chat = await page.waitForFunction(() =>
    (window as any).__pbOverlay.host.shadowRoot.textContent.includes('before the reload'),
  );
  assert.ok(chat);
  const list = await agent('guide', 'list');
  assert.deepEqual([list.kind, list.visible], ['highlight', true], JSON.stringify(list));
});

test("the agent's find does not see text that is only in PlayBlocks' own panel", async (t) => {
  const { agent, all, page } = await setup(t);
  await agent('chat', 'send', 'zebra only in the panel');
  await page.waitForFunction(() =>
    (window as any).__pbOverlay?.host.shadowRoot.textContent.includes('zebra only in the panel'),
  );
  const found = await all('find', 'text=zebra');
  assert.equal(found.length, 0, 'panel text is not part of the page');
});

test("record stop holds only the person's input after record start, never the agent's typing before it", async (t) => {
  const { agent, all, page } = await setup(t);
  // The agent types into the field three ways before the recording and before the recorder is on
  // the page: a step, a batch and a human-mode step; the field keeps focus.
  await agent('step', 'enter "ada@x.io" into the "Name" Textbox');
  await agent('batch', JSON.stringify([['step', 'enter "bob@x.io" into the "Name" Textbox']]));
  await agent('step', 'enter "cy@x.io" into the "Name" Textbox', '--surface', 'agent-human');
  // In human mode `enter` types where its click left the caret, as a person does.
  const typed = await page.inputValue('#name');
  assert.ok(typed.includes('cy@x.io'), typed);
  await agent('overlay', 'inject');
  await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
  await agent('record', 'start');
  const steps = (await all('record', 'stop')) as string[];
  assert.deepEqual(steps, [], JSON.stringify(steps));
  // The person's own typing after the start is still recorded, with the field's real value.
  await agent('record', 'start');
  await page.click('#name');
  await page.keyboard.press('End');
  await page.keyboard.type('.uk');
  const mine = (await all('record', 'stop')) as string[];
  assert.deepEqual(mine, [`enter "${typed}.uk" into the "Name" Textbox`], JSON.stringify(mine));
});
