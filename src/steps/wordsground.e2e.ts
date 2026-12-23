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

async function open(t: TestContext): Promise<Page> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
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
  faded: ['background: #000; opacity: 0.4', '#fff', true],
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
