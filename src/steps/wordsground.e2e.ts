// What words stand on, on Chrome: a see-through colour laid over what is under it, a colour written in any way a
// browser writes one, a gradient, a sheet beside the words, the browser's own dark canvas, the box a frame is in.
// Words in the colour of all that together are not there for a person, and any others are, on a page and a session.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

async function open(t: TestContext, ...args: string[]): Promise<Page> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    args,
  });
  t.after(() => browser.close());
  return browser.newPage();
}

const quick = { timeout: 150 };
const holds = (run: Promise<unknown>): Promise<boolean> =>
  run.then(
    () => true,
    () => false,
  );

/** Each ground, the colour of the words on it, and whether a person sees them. The page is white. */
const GROUNDS: Record<string, [ground: string, words: string, seen: boolean]> = {
  half: ['background: rgba(0, 0, 0, 0.5)', '#fff', true],
  quarter: ['background: rgba(0, 0, 0, 0.25)', '#fff', true],
  light: ['background: rgba(255, 255, 255, 0.4)', '#fff', false],
  'next to none': ['background: rgba(0, 0, 0, 0.01)', '#fff', false],
  'come to one': ['background: rgba(200, 200, 200, 0.4)', 'rgb(233, 233, 233)', false],
  solid: ['background: oklch(0.55 0.24 263)', '#fff', true],
  white: ['background: oklch(1 0 0)', '#fff', false],
  mixed: ['background: color-mix(in srgb, #000 40%, transparent)', '#fff', true],
  unread: ['background: color(rec2020 0.1 0.1 0.1)', '#fff', true],
  gradient: ['background: linear-gradient(rgba(0, 0, 0, 0.4), oklch(0 0 0 / 0.3))', '#fff', true],
  'light gradient': ['background: linear-gradient(rgba(255, 255, 255, 0.4), #fff)', '#fff', false],
  // Solid all over, it shows nothing of what is under it; a line of it, or one that ends clear, does.
  'solid gradient': ['background: linear-gradient(#fff, #fafafa) #222', '#fff', false],
  'line of a gradient': [
    'background: linear-gradient(#fff, #fafafa) 0 0 / 100% 2px no-repeat #222',
    '#fff',
    true,
  ],
  'gradient that ends clear': [
    'background: linear-gradient(#fff, rgba(255, 255, 255, 0)) #222',
    '#fff',
    true,
  ],
  'gradient that ends dark': ['background: linear-gradient(#fff, #222)', '#fff', true],
  faded: ['background: #000; opacity: 0.4', '#fff', true],
  // Taken for a solid colour, or for none, the first two would be told the other way round.
  'weak dark': ['background: rgba(0, 0, 0, 0.1)', 'rgb(230, 230, 230)', false],
  'strong dark': ['background: rgba(0, 0, 0, 0.9)', 'rgb(26, 26, 26)', false],
};
const all = Object.entries(GROUNDS);
const PAGE = `<!doctype html><meta charset="utf-8"><style>
  p { margin: 4px; } b { font-weight: normal; } .in { position: relative; } .in i { position: absolute; inset: 0; } .in b { position: relative; }
  ${all
    .map(
      ([, [ground, words]], k) =>
        `.own${k} b { ${ground.replace(/; opacity.*/, '')}; color: ${words}; } .own${k} b::after { content: " told"; }
         .drawn${k} b::after { content: "drawn ${k}."; ${ground}; color: ${words}; }
         .in${k} i { ${ground}; } .in${k} b { color: ${words}; }`,
    )
    .join('\n')}
</style>${all
  .map(
    (_, k) =>
      `<p class="own${k}"><b>own ${k}.</b></p><p class="drawn${k}"><b></b></p><p class="in in${k}"><i></i><b>beside ${k}.</b></p>`,
  )
  .join('')}`;

test('words are held against all that shows under them, their own ground and a sheet beside them alike', async (t) => {
  const page = await open(t);
  await page.setContent(PAGE);
  const host = driverHost(new BrowserDriver(page), process.cwd());
  const wrong: string[] = [];
  for (const [k, [name, [, , seen]]] of all.entries())
    for (const way of ['own', 'drawn', 'beside']) {
      const said = `${way} ${k}.`;
      // Words that show on the page and not on the sheet over it are held against the page.
      if (way === 'beside' && /weak|strong/.test(name)) continue;
      const is = await holds(runSentence(page, `ensure the "${said}" Text is visible`, quick));
      const none = await holds(runOnDriver(host, `ensure no Text contains "${said}"`, quick));
      if (is !== seen || none === seen) wrong.push(`${way}, ${name}: ${is ? 'seen' : 'not seen'}, ${none}`);
    }
  assert.deepEqual(wrong, []);
});

test("the browser's own canvas, what a frame stands in, and a sheet in a colour written another way", async (t) => {
  const page = await open(t);
  const seen = (text: string) => holds(runSentence(page, `ensure the "${text}" Text is visible`, quick));
  // A page that is dark and says no ground: its words are white by themselves.
  await page.setContent(
    `<style>:root { color-scheme: dark; }</style><p>plain</p><p style="color: #121212">as dark</p>`,
  );
  assert.deepEqual([await seen('plain'), await seen('as dark')], [true, false]);
  const frame = (word: string, colour = '#fff') =>
    `<iframe style="position: relative; border: 0; height: 50px" srcdoc="<style>body { color: ${colour} }</style><p>${word}</p>"></iframe>`;
  await page.setContent(
    `<style>body { background: oklch(0.2 0.05 260); } div { position: relative; background: #fff; } i { position: absolute; inset: 0; background: #024; }</style>
     ${frame('on dark')}${frame('lost on dark', 'rgb(1, 21, 40)')}<div>${frame('on white')}</div><div><i></i>${frame('on a sheet')}</div>`,
  );
  await page.frames().at(-1)!.waitForSelector('p');
  for (const [text, is] of Object.entries({
    'on dark': true,
    'lost on dark': false,
    'on white': false,
    'on a sheet': true,
  }))
    assert.equal(await seen(text), is, text);
  // A sheet beside the words is as strong as it is drawn, not as its colour is.
  await page.setContent(
    `<style>p { position: relative; color: #fff; } i { position: absolute; inset: 0; background: #000; } b { position: relative; }</style>
     <p><i style="opacity: 0.02"></i><b>on next to none</b></p><p><i style="opacity: 0.3"></i><b>on a scrim</b></p>`,
  );
  assert.deepEqual([await seen('on next to none'), await seen('on a scrim')], [false, true]);
  // What dims the page covers what is under it, whichever way its colour is written.
  await page.setContent(
    '<button>Under</button><div style="position: fixed; inset: 0; background: oklch(0.3 0 0 / 0.75)"></div>',
  );
  assert.equal(await holds(runSentence(page, 'ensure the "Under" Button is visible', quick)), false);
});

/** Pages of one word or more each (`<b>`), and whether a person sees them. */
const word = (says: string, css: string) => `<b style="color: ${css}">${says}</b> `;
const inFrame = (page: string, css = '') =>
  `<iframe style="border: 0; height: 60px; ${css}" srcdoc="${page.replace(/"/g, '&quot;')}"></iframe>`;
const scheme = (of: string) => `<style>:root { color-scheme: ${of}; }</style>`;
const DARK = '<i style="background: #102"></i>';
const SHEETS = `<style>div { position: relative; width: 300px; height: 60px; } i { position: absolute; inset: 0; } b { position: relative; font-weight: normal; }</style>`;
const backdrop = (ground: string, says: string) =>
  `<main style="position: absolute; inset: 0; background: #fff"><p>under</p></main><style>dialog { border: 0; padding: 4px; color: #fff; } ::backdrop { background: rgba(0, 0, 0, 0.85); }</style>
   <dialog style="background: ${ground}"><b>${says}</b></dialog><script>document.querySelector('dialog').showModal();</script>`;
const PLACES: Record<string, [page: string, seen: string[], lost?: string[]]> = {
  'a frame of another scheme has a canvas of its own': [
    `${scheme('dark')}<style>body { background: #000; }</style>${inFrame(word('black in light', '#000') + word('white in light', '#fff'))}
     ${inFrame(`${scheme('dark')}${word('white in dark', '#fff')}${word('black in dark', '#000')}`)}
     ${inFrame(word('black in none', '#000') + word('white in none', '#fff'), 'color-scheme: light')}`,
    ['black in light', 'white in dark'],
    ['white in light', 'black in dark', 'black in none'],
  ],
  'a dark page in a light one': [
    inFrame(`${scheme('dark')}${word('white', '#fff')}${word('as dark', '#121212')}`),
    ['white'],
    ['as dark'],
  ],
  'a dark page whose words are not quite white': [
    `<meta name="color-scheme" content="dark"><style>html { color: #fafafa; }</style><p>by itself</p>${word('as dark', '#121212')}`,
    ['by itself'],
    ['as dark'],
  ],
  'a page of both schemes, drawn light': [
    `${scheme('light dark')}<p>by itself</p>${word('white', '#fff')}`,
    ['by itself'],
    ['white'],
  ],
  'a page of both schemes, drawn dark': [
    `${scheme('light dark')}<p>by itself</p>${word('as dark', '#121212')}${inFrame(`${scheme('light dark')}${word('in both', '#fff')}`)}`,
    ['by itself', 'in both'],
    ['as dark'],
  ],
  'a light page whose root has white words': [
    `<style>html { color: #fff; } body { color: #111; }</style><p>by itself</p>${word('white', '#fff')}`,
    ['by itself'],
    ['white'],
  ],
  'over the backdrop of a dialog': [backdrop('none', 'caption'), ['caption']],
  'on a dialog in the colour of the words': [backdrop('#fff', 'on white'), [], ['on white']],
  'blended with a sheet beside them': [
    `<style>body { background: #fff; }</style>${SHEETS}<div>${DARK}<b style="color: #fff; mix-blend-mode: screen">screen</b></div>
     <div>${DARK}<b style="color: #fff; mix-blend-mode: multiply">multiply</b></div><b style="color: #fff; mix-blend-mode: difference">difference</b>
     <div>${DARK}<div style="mix-blend-mode: multiply; background: #fff"><b style="color: #fff">cut out</b></div></div>`,
    ['screen', 'difference'],
    ['multiply', 'cut out'],
  ],
  'blended with nothing but the canvas': [
    word('as white', '#fff; mix-blend-mode: difference') +
      word('as black', '#000; mix-blend-mode: difference'),
    ['as black'],
    ['as white'],
  ],
  'on a gradient of a box round them': [
    `<style>div { background-color: #222; color: #fff; }</style><div style="background-image: linear-gradient(#fff, #fafafa)"><p>${word('lost', '#fff')}</p></div>
     <div style="background-image: linear-gradient(#fff, #fafafa); background-size: 100% 100%">${word('lost at full size', '#fff')}<b style="background: #024">on their own</b></div>
     <div style="background-image: linear-gradient(#fff, #fafafa); background-size: 40px 100%; background-repeat: no-repeat; padding-left: 60px">${word('beside it', '#fff')}</div>`,
    ['on their own', 'beside it'],
    ['lost', 'lost at full size'],
  ],
  'under a sheet that ends beside them': [
    `${SHEETS}<div>${DARK}<div style="position: absolute; left: -300px; top: 0; overflow: hidden"><i style="width: 600px; background: #fff"></i></div><b style="color: #fff">cut off</b></div>
     <div>${DARK}<i style="background: #fff; clip-path: polygon(0 60%, 100% 60%, 100% 100%, 0 100%)"></i><b style="color: #fff">a shape</b></div>
     <div>${DARK}<i style="background: #fff; clip-path: inset(0 0 0 50%)"></i><b style="color: #fff">half</b></div>
     <div style="overflow: hidden">${DARK}<i style="background: #fff; top: 40px; transform: rotate(-9deg)"></i><b style="color: #fff; top: 14px">aslant</b></div>
     <div>${DARK}<i style="background: #fff; transform: rotate(180deg)"></i><b style="color: #fff">covered</b></div>`,
    ['cut off', 'a shape', 'half', 'aslant'],
    ['covered'],
  ],
};

test('words on a canvas, a backdrop, a blend and a sheet that ends beside them are seen where a person sees them', async (t) => {
  const page = await open(t);
  const wrong: string[] = [];
  for (const [where, [html, seen, lost = []]] of Object.entries(PLACES)) {
    await page.emulateMedia({ colorScheme: where.endsWith('drawn dark') ? 'dark' : 'light' });
    await page.goto('about:blank');
    await page.setContent(`<!doctype html>${html}`);
    for (const f of page.frames().slice(1)) await f.waitForSelector('b');
    for (const text of [...seen, ...lost]) {
      const is = await holds(runSentence(page, `ensure the "${text}" Text is visible`, quick));
      const none = await holds(runSentence(page, `ensure no Text contains "${text}"`, quick));
      if (is !== seen.includes(text) || none === is)
        wrong.push(`${where}: "${text}" ${is ? 'seen' : 'not seen'}, ${none}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('a message on a dark blue card is as severe as its words are coloured', async (t) => {
  const page = await open(t);
  const alert = (says: string, colour: string) =>
    `<div style="background: #172554; padding: 8px"><div role="alert" style="color: ${colour}; width: 300px">${says}</div></div>`;
  await page.setContent(
    `${alert('Payment failed', 'oklch(0.704 0.191 22.216)')}${alert('Trial ends', '#fbbf24')}`,
  );
  await runSentence(page, 'ensure the "Payment failed" Error Banner is visible', quick);
  await runSentence(page, 'ensure the "Trial ends" Warning Banner is visible', quick);
  await runSentence(page, 'ensure no Info Banner exists', quick);
});

test('a frame of another site, a picture under words, and a ground with none on it', async (t) => {
  const page = await open(t, '--site-per-process');
  const seen = (what: string) => holds(runSentence(page, `ensure ${what} is visible`, quick));
  // Nobody knows there what the frame stands on, so its words are never said to be lost.
  await page.route('http://**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: r.request().url().includes('other.test')
        ? '<p style="color: #fff">from elsewhere</p>'
        : '<style>body { background: #024; }</style><iframe src="http://other.test/"></iframe>',
    }),
  );
  await page.goto('http://shop.test/');
  await page.frames()[1]!.waitForSelector('p');
  assert.equal(await seen('the "from elsewhere" Text'), true);
  await page.goto('about:blank');
  await page.setContent(
    `<style>body { background: #000; } p { color: #fff; background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='9' height='9'><rect width='9' height='9' fill='%23ffffff'/></svg>"); }
       button { border: 0; color: transparent; width: 90px; }</style><p>on a photo</p>
     <div style="background: #fff"><button aria-label="Shade" style="background: rgba(0, 0, 0, 0.5)">x</button><button aria-label="Ghost" style="background: rgba(253, 253, 253, 0.15)">x</button></div>`,
  );
  await assert.rejects(
    runSentence(page, 'ensure the "on a photo" Text is visible', quick),
    /colour as the image behind it/,
  );
  // A ground shows by what it comes to on the one under it, not by its colour: the second is not there at all.
  const why = (what: string) =>
    runSentence(page, `ensure ${what} is visible`, quick).then(
      () => '',
      (e: Error) => e.message,
    );
  assert.doesNotMatch(await why('the "Shade" Button'), /no ink/);
  assert.match(await why('the "Ghost" Button'), /no ink/);
});

test('words that show on the boxes round them are lost on a sheet of their colour drawn between the two', async (t) => {
  const page = await open(t);
  const host = driverHost(new BrowserDriver(page), process.cwd());
  /** Each sheet by its style, on a white page: whether black words over it are in sight. */
  const sheets: Record<string, [style: string, seen: boolean]> = {
    'the colour of the words': ['inset: 0; background: #000', false],
    'nearly it': ['inset: 0; background: rgba(0, 0, 0, 0.98)', false],
    'another colour': ['inset: 0; background: #9cf', true],
    'a tint of it': ['inset: 0; background: rgba(0, 0, 0, 0.1)', true],
    'under the first half of the words and the middle': [
      'inset: 0 auto 0 0; width: 100px; background: #000',
      true,
    ],
    'beside them': ['inset: 0 0 0 200px; background: #000', true],
    'cut off by a box round it': ['inset: 0; margin-left: 300px; width: 90px; background: #000', true],
    'in a shape a style cuts': ['inset: 0; clip-path: inset(0 90% 0 0); background: #000', true],
    'faded out': ['inset: 0; opacity: 0.02; background: #000', true],
  };
  const row = ([style]: [string, boolean], k: number) =>
    `<div><i style="${style}"></i><b>row ${k} of words.</b></div>`;
  await page.setContent(`<style>
      body { margin: 0; background: #fff; color: #000; font: 16px monospace; }
      div { position: relative; height: 24px; } i { position: absolute; } b { position: relative; }
    </style>${Object.values(sheets).map(row).join('')}
    <div style="width: 390px; overflow: hidden"><i style="left: 390px; width: 300px; height: 24px; background: #000"></i></div>
    <div style="width: 390px; margin-top: -24px; left: 400px"><b>past a shut box.</b></div>`);
  const wrong: string[] = [];
  const said: [string, string, boolean][] = Object.entries(sheets).map(([name, [, seen]], k) => [
    name,
    `row ${k} of words.`,
    seen,
  ]);
  for (const [name, words, seen] of [
    ...said,
    ['a box that cuts its sheet off', 'past a shut box.', true],
  ] as const) {
    const is = await holds(runSentence(page, `ensure the "${words}" Text is visible`, quick));
    const none = await holds(runOnDriver(host, `ensure no Text contains "${words}"`, quick));
    if (is !== seen || none === seen) wrong.push(`${name}: ${is ? 'seen' : 'not seen'}, ${none}`);
  }
  assert.deepEqual(wrong, []);
});
