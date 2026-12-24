// Masking in pictures: a masked value is painted over on the stored picture wherever the page
// draws it (its text, a field's typed value, shadow roots open and closed, a frame, a dropdown's
// chosen option), and the page itself is never written.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Frame, type Page, type TestInfo } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { EVERYWHERE, type PictureBox, shot } from '../driver-browser/index.ts';
import { decodePng } from '../select/index.ts';
import { feedOf } from '../watch/index.ts';
import { addSecret, dropMasks, maskMap, maskText, typed } from '../template/index.ts';
import { pageRead } from './capture.ts';
import { maskCover } from './maskshot.ts';
import { besidePage } from './pictured.ts';
import './watching.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('a masked value is painted over everywhere the page shows it, and the page is left alone', async () => {
  const page = await browser.newPage({ viewport: { width: 600, height: 500 } });
  const owner = {};
  addSecret('hunter2-secret', { owner });
  addSecret({ list: ['Zebra-Code'] }, { owner, anyCase: true });
  const at = (top: number) => `position:absolute;left:20px;top:${top}px;margin:0;font:16px monospace`;
  await page.setContent(`<body style="margin:0">
    <p id="t" style="${at(10)}">your code is hunter2-secret, keep it</p>
    <input id="f" value="hunter2-secret" style="${at(50)}">
    <div id="open" style="${at(90)}"></div>
    <div id="closed" style="${at(130)}"></div>
    <p id="c" style="${at(170)}">zebra-code</p>
    <select id="s" style="${at(210)}"><option>plain</option><option selected>hunter2-secret</option></select>
    <p id="plain" style="${at(250)}">nothing to hide here</p>
    <iframe style="position:absolute;left:20px;top:300px;width:300px;height:60px;border:0"
      srcdoc="<p id='inner' style='margin:0;font:16px monospace'>hunter2-secret</p>"></iframe>
    <script>
      document.getElementById('open').attachShadow({ mode: 'open' }).innerHTML = '<span>hunter2-secret</span>';
      document.getElementById('closed').attachShadow({ mode: 'closed' }).innerHTML = '<span>hunter2-secret</span>';
      window.changes = 0;
      new MutationObserver((list) => { window.changes += list.length; }).observe(document, {
        subtree: true, childList: true, attributes: true, characterData: true,
      });
    </script></body>`);
  await page.frameLocator('iframe').locator('#inner').waitFor();

  const masks = maskCover(page, true);
  const picture = decodePng(await shot(page, { cover: masks.cover }));
  assert.equal(
    masks.shown(),
    7,
    'the text, the field, both shadow roots, the other case, the dropdown, the frame',
  );
  const covered = (x: number, y: number) =>
    [...picture.data.subarray((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 3)].join() ===
    '38,38,38';
  // A point inside each: 8 pixels below its top, 30 to the right of its left edge.
  for (const [what, top] of Object.entries({
    text: 10,
    field: 50,
    open: 90,
    closed: 130,
    anyCase: 170,
    dropdown: 210,
    frame: 300,
  }))
    assert.ok(covered(50, top + 8), `${what} is painted over`);
  assert.ok(!covered(50, 258), 'a text that holds no masked value shows');

  // The page was not written, and still holds every value.
  assert.equal(await page.evaluate(() => (window as unknown as { changes: number }).changes), 0);
  assert.equal(await page.textContent('#t'), 'your code is hunter2-secret, keep it');
  assert.equal(await page.inputValue('#f'), 'hunter2-secret');

  // While the page stays as it is, each ask says the same; a change makes the next one say so.
  const still = await masks.cover();
  assert.deepEqual(await masks.cover(), still);
  await page.evaluate(() => {
    document.getElementById('plain')!.textContent = 'now hunter2-secret shows here too';
  });
  assert.equal((await masks.cover()).boxes.length, 8);
  // The setting off, or nothing masked: no box, so nothing is painted and nothing is read.
  assert.deepEqual(await maskCover(page, false).cover(), { boxes: [], passed: false });
  // The mask map: fixed ids, no values; the test's own values leave with it.
  assert.ok(maskMap().some((m) => m.length === 'hunter2-secret'.length && !m.run));
  assert.equal(maskText('HUNTER2-SECRET and ZEBRA-CODE'), 'HUNTER2-SECRET and ******');
  dropMasks(owner);
  assert.equal(maskText('hunter2-secret'), 'hunter2-secret');
  assert.deepEqual(await masks.cover(), { boxes: [], passed: false });
  await page.close();
});

test('a picture that is kept is painted over whoever takes it, and one that is measured is not', async () => {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const owner = {};
  addSecret('hunter2-secret', { owner });
  const at = (top: number) => `position:absolute;left:20px;top:${top}px;margin:0;font:16px monospace`;
  await page.setContent(`<body style="margin:0;height:1500px">
    <p style="${at(210)}">hunter2-secret</p><p style="${at(900)}">hunter2-secret</p><p style="${at(260)}">plain</p></body>`);
  await page.evaluate(() => window.scrollTo(0, 200));
  const covered = (png: Buffer, y: number) => {
    const { data, width } = decodePng(png);
    return [...data.subarray((y * width + 50) * 4, (y * width + 50) * 4 + 3)].join() === '38,38,38';
  };
  const kept = await shot(page);
  assert.ok(covered(kept, 18) && !covered(kept, 68));
  assert.ok(!covered(await shot(page, { measured: true }), 18));
  // A secret typed as a picture is taken: the field shows how it begins, and is covered all the same.
  addSecret('Typed-W9x', { owner });
  await page.evaluate(() => {
    const field = document.createElement('input');
    field.style.cssText = 'position:absolute;left:20px;top:440px;font:16px monospace';
    document.body.append(field);
  });
  for (const type of ['png', 'jpeg'] as const) {
    let half: Buffer | undefined;
    await typed('Typed-W9x', async () => {
      await page.evaluate(() => {
        document.querySelector('input')!.value = 'Typ';
      });
      half = await shot(page, { type });
    });
    assert.ok(covered(half!, 250), type);
  }
  // Beyond the window the boxes stand in the page, not in the window.
  const whole = await shot(page, { fullPage: true });
  assert.ok(covered(whole, 218) && covered(whole, 908) && !covered(whole, 268));
  // Nothing masked any more: nothing is asked and nothing painted.
  dropMasks(owner);
  assert.ok(!covered(await shot(page), 18));
  await page.close();
});

/** The red pixels of a picture: the pages below draw their secret in red, and nothing else. */
const red = (png: Buffer) => {
  const { data } = decodePng(png);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 180 && data[i + 1] < 110 && data[i + 2] < 110) n++;
  return n;
};
const dark = (png: Buffer) => {
  const { data } = decodePng(png);
  let n = 0;
  for (let i = 0; i < data.length; i += 4)
    if (data[i] === 38 && data[i + 1] === 38 && data[i + 2] === 38) n++;
  return n / (data.length / 4);
};

const MOVING: Record<string, { body: string; most: number }> = {
  'a style that slides it': {
    body: '<style>@keyframes go { to { transform: translateX(500px) } } p { animation: go .7s linear infinite alternate }</style><p>Moving-W9x</p>',
    most: 0.3,
  },
  'a style that takes it round': {
    body: '<style>@keyframes go { 25% { transform: translate(400px, 0) } 50% { transform: translate(400px, 300px) } 75% { transform: translate(0, 300px) } } p { animation: go 1s linear infinite }</style><p>Moving-W9x</p>',
    most: 1,
  },
  'a script at every frame': {
    body: `<p style="position:absolute">Moving-W9x</p><script>
      const p = document.querySelector('p'); let t = 0;
      const go = () => { t += 9; p.style.left = Math.abs((t % 900) - 450) + 'px'; requestAnimationFrame(go); }; go();
    </script>`,
    most: 0.3,
  },
  'one that comes and goes, each time elsewhere': {
    body: `<div id="at"></div><script>
      const at = document.getElementById('at'); let k = 0;
      setInterval(() => {
        at.innerHTML = k++ % 2 ? '' : '<p style="position:absolute;left:' + ((k * 137) % 400) + 'px;top:' + ((k * 89) % 300) + 'px">Moving-W9x</p>';
      }, 60);
    </script>`,
    most: 1,
  },
  'cut by a tag, in a placeholder, with a shadow far from it': {
    body: `<p>Mov<b>ing</b>-W9x</p><p><i>Moving</i><span><u>-W9</u></span>x</p>
      <input placeholder="Moving-W9x"><p style="font-size:20px;text-shadow:200px 150px 0 #f00">Moving-W9x</p>`,
    most: 0.7,
  },
};

for (const [how, { body, most }] of Object.entries(MOVING))
  test(`no picture shows a masked value that moves or stands in pieces: ${how}`, async (t) => {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    t.after(() => page.close());
    const owner = {};
    addSecret('Moving-W9x', { owner });
    t.after(() => dropMasks(owner));
    await feedOf(page).keep('log');
    await page.setContent(
      `<body style="margin:0"><style>p, input { color: #f00; font: bold 40px sans-serif; margin: 0 } ::placeholder { color: #f00 }</style>${body}</body>`,
    );
    const shown: number[] = [];
    const covered: number[] = [];
    for (let i = 0; i < 25; i++) {
      const png = await shot(page, i % 2 ? {} : { scale: 'css' });
      shown.push(red(png));
      covered.push(dark(png));
    }
    assert.deepEqual(
      shown.filter((n) => n > 0),
      [],
    );
    assert.ok(Math.min(...covered) <= most, `${how}: ${covered.map((c) => c.toFixed(2)).join(' ')}`);
    assert.ok(
      red(await shot(page, { measured: true })) > 0 || how.startsWith('one that'),
      'the page does show it',
    );
  });

/** Pages whose style has the value elsewhere, or on show, only in the second half of each of its rounds. */
const HALF = (css: string) => `{ 0%, 49.9% { ${css.replace('|', '} 50%, 100% {')} } }`;
const LETTERS = [...'Moving-W9x'].map((l) => `<i>${l}</i>`).join('');
const JUMP = `@keyframes go ${HALF('transform: none | transform: translateY(300px)')}`;
const JUMPING: Record<string, string> = {
  'the value itself': `<style>${JUMP} p { animation: go 3s infinite }</style><p>Moving-W9x</p>`,
  'each letter of it': `<style>${JUMP} i { display: inline-block; animation: go 3s infinite }</style><p>${LETTERS}</p>`,
  'what stands above it, which opens': `<style>@keyframes go ${HALF('height: 0 | height: 300px')} div { animation: go 3s infinite }</style><div></div><p>Moving-W9x</p>`,
  'whether it shows': `<style>@keyframes go ${HALF('opacity: 0 | opacity: 1')} p { animation: go 3s infinite }</style><p>Moving-W9x</p>`,
  'whether it is there at all': `<style>@keyframes go ${HALF('display: none | display: block')} p { animation: go 3s infinite }</style><p>Moving-W9x</p>`,
  'fields it stands in, a part in each': `<style>${JUMP} div { animation: go 3s infinite } input { width: 200px }</style><div><input value="Moving"><input value="W9x"></div>`,
  "what reads a property of the page's own": `<style>@keyframes go ${HALF('--down: 0px | --down: 300px')} div { animation: go 3s infinite } i { display: block; height: var(--down) }</style><div><i></i></div><p>Moving-W9x</p>`,
  'the field it stands in': `<style>${JUMP} div { animation: go 3s infinite }</style><div><input value="Moving-W9x"></div>`,
  'something in an open shadow root': `<div id="h"></div><script>h.attachShadow({ mode: 'open' }).innerHTML =
    '<style>${JUMP} p { color: #f00; font: bold 40px sans-serif; animation: go 3s infinite }</style><p>Moving-W9x</p>'</script>`,
};

for (const [what, html] of Object.entries(JUMPING))
  test(`a style that moves a masked value there and back between two looks shows it in no picture: ${what}`, async (t) => {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    t.after(() => page.close());
    const owner = {};
    addSecret('Moving-W9x', { owner });
    t.after(() => dropMasks(owner));
    await feedOf(page).keep('count');
    await page.setContent(
      `<body style="margin:0"><style>p, input { color: #f00; font: bold 40px sans-serif; margin: 0 }</style>${html}`,
    );
    /** The page as its style has it so many of its rounds on. */
    const round = (n: number) =>
      page.evaluate((ms) => {
        const all = [document, document.getElementById('h')?.shadowRoot].flatMap(
          (r) => r?.getAnimations() ?? [],
        );
        for (const a of all) a.currentTime = ms;
        return Promise.all(all.map((a) => a.ready)).then(
          () => new Promise<void>((done) => requestAnimationFrame(() => done())),
        );
      }, n * 3000);
    await round(0.6);
    assert.ok(red(await shot(page, { measured: true })) > 0, 'the page does show it');
    // At each look it is where the first half of a round has it; at each picture, where the second does.
    const masks = maskCover(page, true);
    let looks = 0;
    const png = await shot(page, {
      cover: async () => {
        await round(++looks + 0.1);
        const said = await masks.cover();
        await round(looks + 0.6);
        return said;
      },
    });
    assert.equal(looks, 4, 'taken again each time');
    assert.equal(red(png), 0);
  });

/** Pages that show the value at the top, and what takes it 300 pixels down, where a script of theirs does so. */
const AWAY = (on: boolean) => (on ? 'translateY(300px)' : 'none');
const TAKEN: Record<string, { html: string; most: number; at?: (page: Page) => Frame }> = {
  itself: { html: '<p id="p">Moving-W9x</p>', most: 0.4 },
  'what it stands in, a letter of it by itself': {
    html: `<div id="p"><p>${LETTERS}</p></div>`,
    most: 0.4,
  },
  'something in a closed shadow root': {
    html: `<div id="h"></div><script>{ const r = h.attachShadow({ mode: 'closed' });
      r.innerHTML = '<p style="color: #f00; font: bold 40px sans-serif; margin: 0">Moving-W9x</p>'; window.p = r.querySelector('p') }</script>`,
    most: 0.4,
  },
  'the frame it stands in': {
    html: `<iframe id="p" style="border:0;height:80px" srcdoc="<b style='color:red;font:bold 40px sans-serif'>Moving-W9x</b>"></iframe>`,
    most: 0.5,
  },
  'a frame of another site it stands in': {
    html: `<iframe id="p" style="border:0;height:80px" src="https://pay.test/frame"></iframe>`,
    most: 0.5,
  },
  'something in a frame of another site': {
    html: `<iframe style="border:0;height:450px" src="https://pay.test/frame"></iframe>`,
    most: 1,
    at: (page) => page.frames()[1]!,
  },
  'something in a frame': {
    html: `<iframe style="border:0;height:450px" srcdoc="<b id='p' style='display:block;color:red;font:bold 40px sans-serif'>Moving-W9x</b>"></iframe>`,
    most: 1,
    at: (page) => page.frames()[1]!,
  },
};

for (const [what, { html, most, at = (page: Page) => page.mainFrame() }] of Object.entries(TAKEN))
  test(`a script that takes a masked value away and back between two looks shows it in no picture: ${what}`, async (t) => {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    t.after(() => page.close());
    const owner = {};
    addSecret('Moving-W9x', { owner });
    t.after(() => dropMasks(owner));
    await feedOf(page).keep('log');
    const framed = '<b id="p" style="display:block;color:red;font:bold 40px sans-serif">Moving-W9x</b>';
    await page.route('https://*.test/**', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: r.request().url().includes('pay')
          ? framed
          : `<!doctype html><body style="margin:0"><style>p { color: #f00; font: bold 40px sans-serif; margin: 0 }</style>${html}`,
      }),
    );
    await page.goto('https://shop.test/');
    /** The page once it has drawn it there. */
    const take = (on: boolean) =>
      at(page).evaluate(
        (to: string) =>
          new Promise<void>((done) => {
            (window as unknown as { p: HTMLElement }).p.style.transform = to;
            requestAnimationFrame(() => requestAnimationFrame(() => done()));
          }),
        AWAY(on),
      );
    await take(true);
    assert.ok(red(await shot(page, { measured: true })) > 0, 'the page does show it');
    const masks = maskCover(page, true);
    let looks = 0;
    const png = await shot(page, {
      cover: async () => {
        looks++;
        await take(false);
        const said = await masks.cover();
        await take(true);
        return said;
      },
    });
    assert.equal(looks, 4, 'taken again each time');
    assert.equal(red(png), 0);
    assert.ok(dark(png) <= most, dark(png).toFixed(2));
    // Once it stands still, it is covered where it stands, at the first go.
    await take(false);
    await page.waitForTimeout(50);
    const still = await shot(page);
    assert.deepEqual([red(still), dark(still) < 0.15], [0, true], dark(still).toFixed(2));
  });

for (const [what, comes, goes] of [
  ['an element', "at.innerHTML = '<p>Moving-W9x</p>'", "at.innerHTML = ''"],
  ['the words of one', "at.firstChild.textContent = 'Moving-W9x'", "at.firstChild.textContent = '-'"],
  ['one that is hidden again', 'at.hidden = false', 'at.hidden = true'],
  ['what a script writes into a field', "at.lastChild.value = 'Moving-W9x'", "at.lastChild.value = ''"],
] as const)
  test(`no picture shows a masked value that comes and goes between two looks, beside one that stands still: ${what}`, async (t) => {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    t.after(() => page.close());
    const owner = {};
    addSecret('Moving-W9x', { owner });
    t.after(() => dropMasks(owner));
    await feedOf(page).keep('log');
    const hides = comes.includes('hidden');
    await page.setContent(
      `<body style="margin:0"><style>p { color: #f00; font: bold 40px sans-serif; margin: 0 }</style><p>Moving-W9x</p>
       <div id="at" style="position:absolute;top:300px;left:200px" ${hides ? 'hidden' : ''}><p>${hides ? 'Moving-W9x' : '-'}</p>${comes.includes('value') ? '<input style="color: #f00; font: bold 40px sans-serif">' : ''}</div>`,
    );
    const now = async (does: string) => {
      await page.evaluate(does);
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
    };
    if (!hides) await now(goes);
    const masks = maskCover(page, true);
    let looks = 0;
    const png = await shot(page, {
      cover: async () => {
        if (looks++) await now(goes);
        const said = await masks.cover();
        await now(comes);
        return said;
      },
    });
    assert.deepEqual([looks, red(png)], [4, 0]);
    // What comes and stays is covered where it is, and so is what has gone for good.
    assert.ok(dark(await shot(page)) < 0.2, 'come');
    await now(goes);
    assert.ok(dark(await shot(page)) < 0.1, 'gone');
  });

test('a read under the very stamp of a picture does not say where what a style moves stood in it', async (t) => {
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  t.after(() => page.close());
  const text = { holds: (said: string) => said.includes('Moving-W9x') };
  /** Where each of so many moments beside a read is told to show it. */
  const told = async (css: string) => {
    await page.setContent(`<style>${css}</style><p>Moving-W9x</p>`);
    const ti = {} as TestInfo;
    const out: PictureBox[][] = [];
    for (let i = 0; i < 25; i++) {
      await pageRead(page);
      const beside = await besidePage(ti, page);
      await beside.taken(false);
      out.push(beside.shown.boxes(text));
    }
    return out;
  };
  const still = await told('p { color: #f00 }');
  assert.ok(
    still.every((boxes) => boxes.length === 1 && boxes[0]!.width <= 800),
    JSON.stringify(still),
  );
  // One in a closed shadow root is told as any other, once a read has listed that root.
  await page.setContent(
    `<div id="h"></div><script>h.attachShadow({ mode: 'closed' }).innerHTML = '<p>Moving-W9x</p>'</script>`,
  );
  await pageRead(page);
  await pageRead(page);
  const closed = await besidePage({} as TestInfo, page);
  await closed.taken(false);
  assert.deepEqual(
    closed.shown.boxes(text).map(({ width }) => width < 800),
    [true],
  );
  const turning = await told(
    '@keyframes go { to { transform: translateY(300px) } } p { animation: go 1s linear infinite alternate }',
  );
  assert.ok(
    turning.every((boxes) => boxes[0] === EVERYWHERE),
    JSON.stringify(turning),
  );
});

test('no picture shows a masked value that a list draws by its label, or that wraps where nobody sees why', async (t) => {
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  t.after(() => page.close());
  const owner = {};
  addSecret('Moving-W9x', { owner });
  t.after(() => dropMasks(owner));
  const drawn: Record<string, string> = {
    'the chosen option of a dropdown': '<select class="red"><option label="Moving-W9x">one</option></select>',
    "a list's options": '<select size="3"><option>-</option><option label="Moving-W9x">one</option></select>',
    "a group's name":
      '<select size="4" multiple><optgroup label="Moving-W9x"><option>one</option></optgroup></select>',
    'a soft hyphen': '<p>Mov&shy;ing-W9x</p>',
    'broken at a soft hyphen': '<p style="width: 60px">Mov&shy;ing-W9x</p>',
    'a space of no width': '<p style="width: 60px">Mov&#8203;<b>ing</b>-W&#8203;9x</p>',
  };
  for (const [what, html] of Object.entries(drawn)) {
    await page.setContent(
      `<body style="margin:0"><style>* { color: #000; font: bold 24px sans-serif; background: #fff } p, .red, [label] { color: #f00; margin: 20px }</style>${html}<i>plain</i></body>`,
    );
    assert.ok(red(await shot(page, { measured: true })) > 0, `${what}: the page does show it`);
    const png = await shot(page);
    assert.equal(red(png), 0, what);
    assert.ok(dark(png) < 0.15, `${what}: ${dark(png).toFixed(2)}`);
  }
});

/** Frames whose element a style makes smaller, turns, tilts or zooms, or that stand in something that is. */
const TURNED: Record<string, { style?: string; round?: string; most: number }> = {
  'as it is': { most: 0.1 },
  'made smaller': { style: 'transform: scale(.6)', most: 0.1 },
  'made larger from its corner': { style: 'transform: scale(1.4); transform-origin: 0 0', most: 0.15 },
  turned: { style: 'transform: rotate(30deg)', most: 0.3 },
  'turned upside down, with a border and room inside': {
    style: 'transform: rotate(180deg); border: 9px solid #ccc; padding: 11px 5px 0 17px',
    most: 0.1,
  },
  'tilted out of the page': { style: 'transform: perspective(300px) rotateY(50deg)', most: 0.5 },
  zoomed: { style: 'zoom: .5', most: 0.1 },
  'in something made smaller and turned': { round: 'transform: scale(.7) rotate(-15deg)', most: 0.2 },
  'by the scale property': { style: 'scale: .5; rotate: 10deg', most: 0.15 },
};
const TELLS = `<style>body { margin: 0 } p { color: #f00; font: bold 24px sans-serif; margin: 40px 0 0 120px } </style><p>Moving-W9x</p>`;

for (const [site, address, deviceScaleFactor] of [
  ['of the same site', 'https://shop.test/frame', 1],
  ['of another site', 'https://pay.test/frame', 2],
] as const)
  test(`no picture shows a masked value in a frame ${site} that a style makes smaller or turns`, async (t) => {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 }, deviceScaleFactor });
    t.after(() => page.close());
    const owner = {};
    addSecret('Moving-W9x', { owner });
    t.after(() => dropMasks(owner));
    let body = '';
    await page.route(/\.test\//, (r) => {
      const { pathname } = new URL(r.request().url());
      const html =
        pathname === '/frame'
          ? TELLS
          : pathname === '/nest'
            ? `<body style="margin:0"><iframe src="${address}" style="transform: scale(.8); border: 0; width: 380px; height: 160px"></iframe>`
            : body;
      return r.fulfill({ contentType: 'text/html', body: `<!doctype html>${html}` });
    });
    for (const [how, { style = '', round = '', most }] of Object.entries(TURNED))
      for (const at of [address, 'https://shop.test/nest']) {
        body = `<body style="margin:60px"><div style="${round}"><iframe src="${at}" style="width: 400px; height: 180px; ${style}"></iframe></div>`;
        await page.goto('https://shop.test/');
        await page.frames().at(-1)!.locator('p').waitFor();
        const name = `${how}${at === address ? '' : ', in a frame made smaller itself'}`;
        const png = await shot(page);
        assert.ok(red(await shot(page, { measured: true })) > 0, `${name}: the page does show it`);
        assert.equal(red(png), 0, `${name}: no red`);
        assert.ok(dark(png) <= most, `${name}: ${dark(png).toFixed(2)}`);
      }
  });
