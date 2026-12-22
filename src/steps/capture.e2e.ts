// One capture of a page while nothing changed, whatever phrase asks; from outside alone, within a phrase.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { profile } from '../settings/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { newMoment, pageRead } from './capture.ts';
import { runSentence } from './run.ts';

test('a capture is reused until the page changes or it is asked for under other settings', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent('<input id="a"><button>Go</button>');
    const a = await pageRead(page);
    assert.equal(a.reused, false);
    const b = await pageRead(page);
    assert.equal(b.reused, true);
    assert.equal(b.read, a.read);
    await page.fill('#a', 'typed'); // input: no DOM mutation, but the counter hears it
    assert.equal((await pageRead(page)).reused, false);
    assert.equal((await pageRead(page)).reused, true);
    await page.evaluate(() => document.body.append('more'));
    assert.equal((await pageRead(page)).reused, false);
    newMoment();
    assert.equal((await pageRead(page)).reused, true, 'a new phrase finds the page as it was');
    await withScope('step', 'from outside', async () => {
      profile({ level: 'outside' });
      assert.equal((await pageRead(page)).reused, false, 'another level reads the page its own way');
    });
    await withScope('step', 'larger text only', async () => {
      profile({ visibility: { text: 9 } });
      assert.equal((await pageRead(page)).reused, false, 'other cut-offs give other levels');
      assert.equal((await pageRead(page)).reused, true);
    });
  } finally {
    await browser.close();
  }
});

test('a still page is read once while the stamp holds, and every change a check can depend on reads it again', async (t) => {
  const { createServer } = await import('node:http');
  const serve = (html: string) =>
    new Promise<{ close: () => void; port: number }>((resolve) => {
      const server = createServer((_q, r) => {
        r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        r.end(html);
      });
      server.listen(0, '127.0.0.1', () =>
        resolve({ close: () => server.close(), port: (server.address() as { port: number }).port }),
      );
    });
  const child = await serve('<!doctype html><p id="t">first</p>');
  // 127.0.0.1 and localhost are different sites, so the frame runs in a process of its own.
  const parent = await serve(`<!doctype html>
    <input id="a"><input id="c" type="checkbox">
    <select id="s"><option>One</option><option>Two</option></select>
    <p id="p" aria-describedby="x">text</p>
    <div id="open"></div><div id="closed"></div>
    <iframe src="http://localhost:${child.port}/"></iframe>
    <div style="height:3000px"></div>
    <script>
      const o = document.getElementById('open').attachShadow({ mode: 'open' });
      o.innerHTML = '<p id="in">inside</p>';
    </script>`);
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    await browser.close();
    child.close();
    parent.close();
  });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${parent.port}/`);
  const frame = page.frames().find((f) => f.url().includes(`localhost:${child.port}`));
  assert.ok(frame, 'the cross-site frame loaded');
  newMoment();
  await pageRead(page);
  // Nothing changes: the read is kept past the moment a stamp from outside alone would allow.
  await page.waitForTimeout(1200);
  assert.equal((await pageRead(page)).reused, true, 'a still page is read once');
  type P = import('@playwright/test').Page;
  const changes: [string, (p: P) => Promise<unknown>][] = [
    ['typing', (p) => p.locator('#a').pressSequentially('ab')],
    ['ticking', (p) => p.locator('#c').click()],
    ['choosing', (p) => p.locator('#s').selectOption('Two')],
    ['scrolling', (p) => p.mouse.wheel(0, 300)],
    [
      'a change inside an open shadow root',
      (p) => p.evaluate(() => (document.getElementById('open')!.shadowRoot!.firstChild!.textContent = 'new')),
    ],
    [
      'a change inside a cross-site frame',
      () => frame.evaluate(() => (document.getElementById('t')!.textContent = 'second, and longer')),
    ],
    [
      'an attribute nothing draws',
      (p) => p.evaluate(() => document.getElementById('p')!.setAttribute('aria-describedby', 'y')),
    ],
    [
      'an attribute nothing draws inside an open shadow root',
      (p) =>
        p.evaluate(() =>
          (document.getElementById('open')!.shadowRoot!.firstChild as Element).setAttribute(
            'aria-describedby',
            'y',
          ),
        ),
    ],
  ];
  for (const [name, change] of changes) {
    await change(page);
    await page.waitForTimeout(150);
    assert.equal((await pageRead(page)).reused, false, `${name} reads the page again`);
    assert.equal((await pageRead(page)).reused, true, `after ${name}, the still page is kept`);
  }
  // The cap is a safety net: past it the page is read again, changed or not.
  await page.waitForTimeout(3200);
  assert.equal((await pageRead(page)).reused, false, 'past the cap the page is read again');
  // Nothing counts what changes in a closed shadow root: a page with one is kept as from outside alone.
  type Shut = { __closed: ShadowRoot };
  await page.evaluate(() => {
    const root = document.getElementById('closed')!.attachShadow({ mode: 'closed' });
    root.innerHTML = '<p aria-describedby="x">inside</p>';
    (window as unknown as Shut).__closed = root;
  });
  await page.waitForTimeout(150);
  await pageRead(page);
  assert.equal((await pageRead(page)).reused, true, 'with a closed root the page is kept in its phrase');
  await page.evaluate(
    () => ((window as unknown as Shut).__closed.firstChild!.textContent = 'new, and longer'),
  );
  await page.waitForTimeout(150);
  assert.equal((await pageRead(page)).reused, false, 'what is drawn in a closed root reads the page again');
  await page.evaluate(() =>
    ((window as unknown as Shut).__closed.firstChild as Element).setAttribute('aria-describedby', 'y'),
  );
  await page.waitForTimeout(800);
  assert.equal((await pageRead(page)).reused, false, 'what nothing draws there is read a moment later');
  newMoment();
  assert.equal((await pageRead(page)).reused, false, 'and the next phrase reads the page for itself');
});

test('a change in an open shadow root made after its element is seen whenever it comes', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<late-menu></late-menu><div id="plain"></div>');
  await page.evaluate(() => {
    const w = window as unknown as {
      fill: (n: string, r: ShadowRoot) => void;
      made: Record<string, Element>;
    };
    w.made = {};
    w.fill = (name, root) => {
      root.innerHTML = `<button aria-expanded="false">${name}</button>`;
      w.made[name] = root.firstElementChild!;
    };
  });
  newMoment();
  await pageRead(page);
  type Fill = { fill: (n: string, r: ShadowRoot) => void };
  const late: [string, string, () => unknown][] = [
    [
      'late',
      'a component defined after its element',
      () =>
        customElements.define(
          'late-menu',
          class extends HTMLElement {
            constructor() {
              super();
              (window as unknown as Fill).fill('late', this.attachShadow({ mode: 'open' }));
            }
          },
        ),
    ],
    [
      'plain',
      'a root given to an element that stands there',
      () =>
        (window as unknown as Fill).fill(
          'plain',
          document.getElementById('plain')!.attachShadow({ mode: 'open' }),
        ),
    ],
  ];
  const expanded = async (name: string) =>
    (await pageRead(page)).read
      .file()
      .html.match(new RegExp(`<button[^>]*aria-expanded="(\\w+)"[^>]*>${name}<`))?.[1];
  for (const [name, what, make] of late) {
    await page.evaluate(make);
    // Chrome counts what a new root draws once it has drawn it.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r))));
    assert.equal(await expanded(name), 'false', `${what} is read`);
    for (const now of ['true', 'false', 'true']) {
      await page.evaluate(
        ([n, v]) =>
          (window as unknown as { made: Record<string, Element> }).made[n].setAttribute('aria-expanded', v),
        [name, now],
      );
      assert.equal(await expanded(name), now, `${what}: what nothing draws is read when it changes`);
    }
    newMoment();
    assert.equal((await pageRead(page)).reused, true, `${what}: the still page is read once`);
  }
});

test('a change that comes while the page is being read is in the next read', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    `<p id="n">0</p>${Array.from({ length: 300 }, (_, i) => `<div><button>B${i}</button></div>`).join('')}`,
  );
  newMoment();
  const { read } = await pageRead(page);
  const missed: number[] = [];
  for (let i = 1; i <= 40; i++) {
    newMoment();
    // Something moves, so the page is read; the change comes at another moment of that read each time.
    await page.evaluate(() => document.body.setAttribute('data-turn', String(Math.random())));
    const under = pageRead(page);
    await new Promise((r) => setTimeout(r, (i * read.ms) / 40));
    await page.evaluate((k) => (document.getElementById('n')!.textContent = String(k)), i);
    await under;
    if (!(await pageRead(page)).read.file().html.includes(`>${i}</p>`)) missed.push(i);
  }
  assert.deepEqual(missed, []);
});

test('what fades in while the page is being read is there in the next read', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const filler = Array.from({ length: 300 }, (_, i) => `<div><button>B${i}</button></div>`).join('');
  await page.setContent(
    `<style>@keyframes in { from { opacity: 0 } } .in { animation: in 1s steps(1) }</style><div id="at"></div>${filler}`,
  );
  newMoment();
  const { read } = await pageRead(page);
  const missed: number[] = [];
  for (let i = 1; i <= 20; i++) {
    newMoment();
    // Its last frame, the one that shows it, comes at another moment of the read each time.
    await page.evaluate(
      (ms) => {
        document.getElementById('at')!.innerHTML =
          `<p class="in" style="animation-duration: ${ms}ms">Saved</p>`;
      },
      20 + (i * read.ms) / 20,
    );
    await pageRead(page);
    await page.waitForTimeout(40 + read.ms);
    const shows = /<p[^>]*class="in"[^>]*>/.exec((await pageRead(page)).read.file().html)?.[0] ?? '';
    if (!shows || shows.includes('data-pb-opacity="0"')) missed.push(i);
  }
  assert.deepEqual(missed, []);
});

test('a value that comes while the page is being read, typed or set by a script, is in the next read', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    `<input id="f"><input id="b" type="checkbox">${Array.from({ length: 300 }, (_, i) => `<div><button>B${i}</button></div>`).join('')}`,
  );
  newMoment();
  const { read } = await pageRead(page);
  const ways: Record<string, (k: number) => Promise<unknown>> = {
    typed: () => page.keyboard.press('a'),
    set: (k) => page.evaluate((v) => ((document.getElementById('f') as HTMLInputElement).value = v), `v${k}`),
    ticked: (k) =>
      page.evaluate((on) => ((document.getElementById('b') as HTMLInputElement).checked = on), k % 2 === 1),
  };
  for (const [how, change] of Object.entries(ways)) {
    const missed: number[] = [];
    await page.locator('#f').focus();
    for (let i = 1; i <= 30; i++) {
      newMoment();
      await page.evaluate(() => document.body.setAttribute('data-turn', String(Math.random())));
      const under = pageRead(page);
      await new Promise((r) => setTimeout(r, (i * read.ms) / 30));
      await change(i);
      await under;
      const held = await page.evaluate(() => {
        const [f, b] = ['f', 'b'].map((id) => document.getElementById(id) as HTMLInputElement);
        return { value: f.value, checked: b.checked };
      });
      const { html } = (await pageRead(page)).read.file();
      const f = /<input[^>]*id="f"[^>]*>/.exec(html)![0];
      const b = /<input[^>]*id="b"[^>]*>/.exec(html)![0];
      if (!f.includes(`value="${held.value}"`) || / data-pb-checked="true"/.test(b) !== held.checked)
        missed.push(i);
    }
    assert.deepEqual(missed, [], how);
  }
});

test('a click that scrolls to its element reads the page once, unless the scroll put something over it', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<button onclick="document.title += 'here;'">Here</button>
<p style="height:3000px">Long</p><button id="far" onclick="document.title += 'far;'">Far</button>
<p style="height:3000px">Longer</p><button onclick="document.title += 'last;'">Last</button>
<p style="height:2000px"></p>`);
  // Each read of the page before the click arrives.
  const real = BrowserDriver.prototype.read;
  let reads = 0;
  BrowserDriver.prototype.read = function (...a) {
    reads++;
    return real.apply(this, a);
  };
  t.after(() => {
    BrowserDriver.prototype.read = real;
  });
  let before = 0;
  await page.exposeFunction('clicked', () => {
    before = reads;
  });
  await page.evaluate(() =>
    addEventListener('click', () => (window as unknown as { clicked(): void }).clicked(), true),
  );
  const readsFor = async (line: string) => {
    await page.evaluate(() => scrollTo(0, 0));
    reads = 0;
    await runSentence(page, line, { timeout: 3000 });
    return before;
  };
  assert.equal(await readsFor('click the "Here" Button'), 1);
  assert.equal(await readsFor('click the "Far" Button'), 1, 'the scroll is no reason to read it again');
  assert.equal(await page.title(), 'here;far;');
  // What a scroll brings over the element is looked at.
  await page.evaluate(() =>
    addEventListener('scroll', () => {
      if (document.querySelector('#over')) return;
      const over = document.body.appendChild(document.createElement('div'));
      over.id = 'over';
      over.style.cssText = 'position:fixed;inset:0;background:white';
    }),
  );
  await assert.rejects(readsFor('click the "Last" Button'), /a person would first close/);
  assert.ok(reads > 1);
  assert.equal(await page.title(), 'here;far;');
});
