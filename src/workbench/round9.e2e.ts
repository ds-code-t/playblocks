// The overlay and the Workbench after round 9's findings (R9-1 to R9-8): secret fields by whole
// words, the shield in frames and under an input method, recording in frames (agent actions left
// out, keys kept), placements kept across same-document navigation, comment cover reports after
// placement, the panel brought back on screen after a reload, names taken when the person acted,
// and the agent's own typing left out of a recording.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';
import { installOverlay } from './overlay.ts';

const FLOATING = join(import.meta.dirname, 'site', 'vendor', 'floating.js');

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

// A page with two frames: one from the same origin (127.0.0.1) and one from another (localhost).
const inner = (name: string) => `<!doctype html><title>${name}</title>
  <p><input id="f" aria-label="${name} field" placeholder="${name} field"></p>
  <p><button id="b" onclick="document.getElementById('n').textContent = +document.getElementById('n').textContent + 1; this.textContent = '${name} saved'">${name} save</button> <span id="n">0</span></p>`;
const framed = (port: number) => `<!doctype html><title>Framed</title>
  <p><input id="q" aria-label="Search" placeholder="Search"> <button id="go" onclick="document.getElementById('went').textContent='Went'">Go</button></p>
  <p id="went">idle</p>
  <p><button id="ren" onclick="this.textContent='Renamed'">Rename me</button></p>
  <iframe id="same" src="/inner?name=Same" style="width:400px;height:120px"></iframe>
  <iframe id="cross" src="http://localhost:${port}/inner?name=Cross" style="width:400px;height:120px"></iframe>`;

const PAGES: Record<string, string> = {
  '/form': `<!doctype html><title>Form</title>
    <p><label>Zip code <input id="zip" name="zip" aria-label="Zip code" inputmode="numeric"></label></p>
    <p><label>Code from the app <input id="otp" name="otp_code" inputmode="numeric"></label></p>
    <p><label>Promo <input id="promo" name="promo_code" placeholder="Promo code" inputmode="numeric"></label></p>
    <p><label>Assistant <input id="sec" name="secretary"></label></p>`,
};

async function serve(t: { after(fn: () => void): void }, pages = PAGES): Promise<string> {
  const server = createServer((q, r) => {
    const u = new URL(q.url ?? '/', 'http://x');
    const port = (server.address() as { port: number }).port;
    const body =
      u.pathname === '/inner'
        ? inner(u.searchParams.get('name') ?? 'Inner')
        : u.pathname === '/framed' || u.pathname.startsWith('/framed/')
          ? framed(port)
          : (pages[u.pathname] ?? '<p>none</p>');
    r.writeHead(200, { 'content-type': 'text/html' }).end(body);
  });
  // Both names reach it: 127.0.0.1 for the page, localhost for the frame from another origin.
  await new Promise<void>((r) => server.listen(0, r));
  t.after(() => server.close());
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

async function overlayPage(
  url: string,
  o: { floating?: boolean } = {},
): Promise<{ page: Page; sent: Record<string, unknown>[] }> {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  const sent: Record<string, unknown>[] = [];
  await page.exposeBinding('__pbToHost', (_s, m: Record<string, unknown>) => void sent.push(m));
  await page.addInitScript(() => {
    (window as any).__pbOverlayOpen = true;
  });
  // The Workbench loads Floating UI before the overlay; tests of placement do too (R9-5).
  if (o.floating) await page.addInitScript({ path: FLOATING });
  await page.addInitScript(installOverlay);
  await page.goto(url);
  await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
  return { page, sent };
}

const fromHost = (page: Page, msg: Record<string, unknown>) =>
  page.evaluate((m) => (window as any).__pbFromHost(m), msg);

test('the recorder keeps a numeric zip code and hides a one-time code, by whole words (R9-1)', async (t) => {
  const base = await serve(t);
  const { page, sent } = await overlayPage(`${base}/form`);
  try {
    await fromHost(page, { type: 'state', messages: [], control: '', recording: true, palette: [] });
    for (const [sel, text] of [
      ['#zip', '94107'],
      ['#otp', '123456'],
      ['#promo', '4242'],
      ['#sec', 'Ada'],
    ]) {
      await page.fill(sel, text);
      await page.press(sel, 'Tab');
    }
    const fills = sent.filter((m) => m.type === 'rec' && m.action === 'fill').map((m) => m.value);
    assert.deepEqual(fills, ['94107', '{{secret:value}}', '4242', 'Ada']);
  } finally {
    await page.close();
  }
});

/** A Workbench on a fresh project, with the agent's CLI. */
async function workbench(t: { after(fn: () => void | Promise<void>): void }, url: string) {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), overlay: 'open' });
  t.after(() => wb.stop());
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const ok = async (...argv: string[]) => {
    const e = await agent(...argv);
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return (e.items ?? []) as any[];
  };
  await ok('session', 'start', url);
  await ok('overlay', 'inject');
  const page = wb.sessions.get().page as Page;
  await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
  return { wb, agent, ok, page };
}

const frameText = (page: Page, frame: string, sel: string) =>
  page.frameLocator(`#${frame}`).locator(sel).textContent();

test('the shield holds the person back inside frames, same origin and another (R9-2)', async (t) => {
  const base = await serve(t);
  const { ok, page } = await workbench(t, `${base.replace('localhost', '127.0.0.1')}/framed`);
  for (const f of ['same', 'cross']) await page.frameLocator(`#${f}`).locator('#b').waitFor();
  await ok('control', 'take');
  for (const f of ['same', 'cross']) {
    await page.frameLocator(`#${f}`).locator('#b').click();
    await page.frameLocator(`#${f}`).locator('#f').pressSequentially('abc');
    assert.equal(await frameText(page, f, '#n'), '0', `${f}: the click was held back`);
    assert.equal(
      await page.frameLocator(`#${f}`).locator('#f').inputValue(),
      '',
      `${f}: the typing was held back`,
    );
  }
  // A frame that loads while the agent drives learns it too.
  await page.evaluate(() => {
    (document.getElementById('cross') as HTMLIFrameElement).src += '&again=1';
  });
  await page.waitForTimeout(300);
  await page.frameLocator('#cross').locator('#b').click();
  assert.equal(await frameText(page, 'cross', '#n'), '0', 'the reloaded frame holds back too');
  await ok('control', 'release');
  await page.waitForTimeout(200);
  for (const f of ['same', 'cross']) {
    await page.frameLocator(`#${f}`).locator('#b').click();
    assert.equal(await frameText(page, f, '#n'), '1', `${f}: the person acts again`);
  }
});

test('the shield takes back what an input method composes (R9-2)', async (t) => {
  const base = await serve(t);
  const { page } = await overlayPage(`${base}/form`);
  try {
    await page.focus('#zip');
    await fromHost(page, { type: 'state', messages: [], control: 'agent', recording: false, palette: [] });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 });
    await cdp.send('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 });
    await cdp.send('Input.insertText', { text: '日本' });
    await page.waitForTimeout(100);
    assert.equal(await page.inputValue('#zip'), '');
    // When nobody drives, an input method types again.
    await fromHost(page, { type: 'state', messages: [], control: '', recording: false, palette: [] });
    await page.focus('#zip');
    await cdp.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
    await cdp.send('Input.insertText', { text: '日' });
    assert.equal(await page.inputValue('#zip'), '日');
  } finally {
    await page.close();
  }
});

test('recording in frames: the agent left out, keys kept, names as clicked (R9-3, R9-7, R9-8)', async (t) => {
  const base = await serve(t);
  const { ok, page } = await workbench(t, `${base.replace('localhost', '127.0.0.1')}/framed`);
  for (const f of ['same', 'cross']) await page.frameLocator(`#${f}`).locator('#b').waitFor();
  await ok('record', 'start');
  // The agent acts in the frame from another origin, and types into the top page's field.
  await ok('step', 'click the "Cross save" Button');
  await ok('step', 'enter "agent text" into the "Search" Textbox');
  // The person: clicks away (the agent's field loses focus), types in the other-origin frame and
  // presses Enter, clicks a button that renames itself (in the top page and in a frame).
  await page.click('#went');
  await page.frameLocator('#cross').locator('#f').pressSequentially('hello');
  await page.frameLocator('#cross').locator('#f').press('Enter');
  await page.click('#ren');
  await page.frameLocator('#same').locator('#b').click();
  await page.waitForTimeout(600);
  const steps = (await ok('record', 'stop')) as string[];
  const text = JSON.stringify(steps);
  assert.ok(!steps.some((x) => /Cross save/.test(x)), `the agent's frame click is not recorded: ${text}`);
  assert.ok(!steps.some((x) => /agent text/.test(x)), `the agent's typing is not recorded: ${text}`);
  const enter = steps.findIndex((x) => /^enter "hello" into the "Cross field" Textbox$/.test(x));
  const press = steps.findIndex((x) => /^press "Enter"$/.test(x));
  assert.ok(enter >= 0 && press === enter + 1, `the frame's text, then its key: ${text}`);
  assert.ok(steps.includes('click the "Rename me" Button'), `the name as clicked, top page: ${text}`);
  assert.ok(steps.includes('click the "Same save" Button'), `the name as clicked, in a frame: ${text}`);
});

test('a person editing the field the agent typed in is recorded (R9-8)', async (t) => {
  const base = await serve(t);
  const { ok, page } = await workbench(t, `${base.replace('localhost', '127.0.0.1')}/framed`);
  await ok('record', 'start');
  await ok('step', 'enter "agent" into the "Search" Textbox');
  await page.click('#q');
  await page.keyboard.press('End');
  await page.keyboard.type(' and me');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(400);
  const steps = (await ok('record', 'stop')) as string[];
  assert.ok(steps.includes('enter "agent and me" into the "Search" Textbox'), JSON.stringify(steps));
});

test('placements stay through pushState and a new query, and leave on a new page (R9-4)', async (t) => {
  const base = await serve(t);
  const { ok, page } = await workbench(t, `${base.replace('localhost', '127.0.0.1')}/framed`);
  await ok(
    'guide',
    'place',
    '--items',
    JSON.stringify([{ kind: 'label', target: 'the "Go" Button', text: 'then Go' }]),
  );
  const labels = () =>
    page.evaluate(() => (window as any).__pbOverlay.host.shadowRoot.querySelectorAll('.place.label').length);
  await page.waitForFunction(
    () => (window as any).__pbOverlay.host.shadowRoot.querySelectorAll('.place.label').length === 1,
  );
  // A single-page app moves to another view: same document.
  await page.evaluate(() => history.pushState({}, '', '/framed?tab=2'));
  await page.evaluate(() => history.pushState({}, '', '/framed/deeper#x'));
  await ok('chat', 'send', 'still here?');
  await page.waitForTimeout(300);
  assert.equal(await labels(), 1, 'the label is still drawn');
  let list = await ok('guide', 'list');
  assert.ok(!list[0].away && list[0].visible === true, JSON.stringify(list));
  // A real navigation to another page: the label is away, kept but not drawn.
  await page.goto(`${base.replace('localhost', '127.0.0.1')}/form`);
  await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
  await page.waitForTimeout(300);
  assert.equal(await labels(), 0);
  list = await ok('guide', 'list');
  assert.equal(list[0].away, true, JSON.stringify(list));
});

test('comment covers are measured where Floating UI puts the card (R9-5)', async (t) => {
  const base = await serve(t, {
    '/edge': `<!doctype html><title>Edge</title>
      <button id="corner" style="position:absolute;left:0;top:0;width:260px;height:120px">Corner</button>
      <button id="left" style="position:absolute;right:224px;top:200px;width:250px;height:80px">Left</button>
      <input id="edge" aria-label="Edge" style="position:absolute;right:10px;top:200px;width:200px">`,
  });
  const { page } = await overlayPage(`${base}/edge`, { floating: true });
  try {
    await page.waitForFunction(() => !!(window as any).pbFloating);
    const report = await page.evaluate(async () => {
      const w = window as any;
      w[Symbol.for('playblocks.refs')] = { byRef: new Map([['n1', document.getElementById('edge')]]) };
      w.__pbFromHost({
        type: 'place',
        placements: [{ id: 'c1', kind: 'comment', ref: 'n1', text: 'A note that has no room on the right' }],
      });
      return w.__pbOverlay.report();
    });
    const card = await page.evaluate(() => {
      const c = (window as any).__pbOverlay.host.shadowRoot.querySelector('.comment') as HTMLElement;
      const r = c.getBoundingClientRect();
      return { left: r.left, right: r.right };
    });
    assert.ok(card.right <= 1000, `the card flipped on screen: ${JSON.stringify(card)}`);
    assert.deepEqual(report[0].covers, ['button#left "Left"'], JSON.stringify(report));
  } finally {
    await page.close();
  }
});

test('an open panel comes back on screen after a reload and after a drag (R9-6)', async (t) => {
  const base = await serve(t);
  const { page } = await overlayPage(`${base}/form`);
  const inside = async () => {
    const r = await page.evaluate(() => {
      const b = ((window as any).__pbOverlay.panel() as HTMLElement).getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    });
    assert.ok(r.left >= 0 && r.top >= 0 && r.right <= 1000 && r.bottom <= 700, JSON.stringify(r));
  };
  try {
    // A position saved while the panel was closed, near the corner, then a reload.
    await page.evaluate(() =>
      sessionStorage.setItem('__pb_panel', JSON.stringify({ x: 960, y: 680, h: 420 })),
    );
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
    // An open question comes back and opens the panel.
    await fromHost(page, {
      type: 'question',
      question: { id: 'q1', text: 'Ready?', choices: ['Yes', 'No'] },
    });
    await page.waitForTimeout(100);
    await inside();
    // Dragged by its bar far to the bottom right while open: it ends whole on screen.
    const bar = await page.locator('[data-pb-overlay] #pb-bar').boundingBox();
    await page.mouse.move(bar!.x + 20, bar!.y + 10);
    await page.mouse.down();
    await page.mouse.move(995, 695, { steps: 5 });
    await page.mouse.up();
    await inside();
  } finally {
    await page.close();
  }
});
