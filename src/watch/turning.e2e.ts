// What a page's stamp says of the things its styles move by themselves, in a real Chrome: the compositor
// draws them with no counter moved, so the stamp alone would say that the page stood still.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { feedOf } from './index.ts';
// Hands the feed the masking it is made for.
import '../steps/index.ts';

async function pageOf(t: TestContext): Promise<(html: string) => Promise<Page>> {
  const browser = await chromium.launch({
    channel: detectBrowsers().find((b) => b.channel === 'chrome')?.channel,
  });
  t.after(() => browser.close());
  return async (html) => {
    const page = await browser.newPage();
    await feedOf(page).keep('count');
    await page.setContent(html);
    return page;
  };
}

const turns = async (page: Page) => (await feedOf(page).stamp())!.turns!;
/** What each thing that turns says first; `?` for one of which that is not told. */
const said = async (page: Page) => (await turns(page)).map((t) => t.says?.[0] ?? '?');

const GO = '@keyframes go { 0%, 49.9% { transform: none } 50%, 100% { transform: translateY(90px) } }';

const TOLD: Record<string, { html: string; says: string[] }> = {
  'nothing moves': { html: '<p>Hello</p>', says: [] },
  'a thing with words': {
    html: `<style>${GO} p { animation: go 9s infinite }</style><p>Your key</p><p hidden>None</p>`,
    says: ['Your key'],
  },
  'one with no words': {
    html: `<style>${GO} i { display: block; width: 9px; height: 9px; animation: go 9s infinite }</style><i></i><p>Key</p>`,
    says: [],
  },
  'a field in it': {
    html: `<style>${GO} div { animation: go 9s infinite }</style><div><input value="A-1" placeholder="Code"><img alt="Seal"></div>`,
    says: [''],
  },
  'one that moves what stands around it': {
    html: '<style>@keyframes w { to { height: 90px } } i { display: block; animation: w 9s infinite }</style><i></i><p>Key</p>',
    says: ['?'],
  },
  'one out of the flow, which moves nothing else': {
    html: '<style>@keyframes w { to { height: 90px } } p { position: absolute; animation: w 9s infinite }</style><p>Key</p>',
    says: ['Key'],
  },
  'what a style writes': {
    html: `<style>${GO} p::after { content: "New"; display: block; animation: go 9s infinite }</style><p>Key</p>`,
    says: ['New'],
  },
  'a frame in it': {
    html: `<style>${GO} iframe { animation: go 9s infinite }</style><iframe srcdoc="<p>Key</p>"></iframe>`,
    says: ['?'],
  },
  'one in a frame': {
    html: `<iframe srcdoc="<style>${GO} p { animation: go 9s infinite }</style><p>Key</p>"></iframe>`,
    says: ['Key'],
  },
  'one in an open shadow root': {
    html: `<div id="h"></div><script>h.attachShadow({ mode: 'open' }).innerHTML = '<style>${GO} p { animation: go 9s infinite }</style><p>Key</p>'</script>`,
    says: ['Key'],
  },
  'one a script starts': {
    html: `<p id="p">Key</p><script>p.animate([{ opacity: 0 }, { opacity: 1 }], 9000)</script>`,
    says: ['Key'],
  },
  'one that is over, and stays as it ended': {
    html: `<style>${GO} p { animation: go 1ms forwards }</style><p>Key</p>`,
    says: [],
  },
};

test('the stamp says what turns by itself on the page, in its frames and its open shadow roots', async (t) => {
  const open = await pageOf(t);
  for (const [what, { html, says }] of Object.entries(TOLD)) {
    const page = await open(html);
    await page.waitForTimeout(100);
    assert.deepEqual(await said(page), says, what);
    await page.close();
  }
  const field = await open(TOLD['a field in it']!.html);
  assert.deepEqual((await turns(field))[0]!.says, ['', 'Code', 'A-1', 'Seal']);
});

test('a leg lasts from one keyframe to the next, in one round', async (t) => {
  const open = await pageOf(t);
  const page = await open(`<style>${GO} p { animation: go 3s infinite }</style><p id="p">Key</p>`);
  /** The page's animation as it stands so far into its rounds. */
  const at = async (ms: number) => {
    await page.evaluate((ms) => {
      const a = document.getAnimations()[0]!;
      a.pause();
      a.currentTime = ms;
      a.play();
      return a.ready.then(() => {});
    }, ms);
    return (await turns(page)).map((x) => x.leg.split('.').slice(-3, -1).join('.'));
  };
  const [first, held, next, round] = [await at(100), await at(1000), await at(1600), await at(3100)];
  assert.deepEqual(first, ['0.1'], 'the first round, past the first keyframe');
  assert.deepEqual(held, first, 'the same leg');
  assert.deepEqual(next, ['0.3']);
  assert.deepEqual(round, ['1.1'], 'the next round');
  // Left to itself it goes on, and the stamp says so where Chrome's counters may not.
  const [before] = await turns(page);
  assert.deepEqual(await turns(page), [before]);
  await page.waitForTimeout(1600);
  assert.notEqual((await turns(page))[0]!.leg, before!.leg);
  // One a script stops stands where it is, and is at another place once the script has set it there.
  await page.evaluate(() => {
    const a = document.getAnimations()[0]!;
    a.pause();
    return a.ready.then(() => {});
  });
  const [stopped] = await turns(page);
  assert.deepEqual(await turns(page), [stopped]);
  await page.evaluate(() => {
    document.getAnimations()[0]!.currentTime = 200;
  });
  assert.notEqual((await turns(page))[0]!.leg, stopped!.leg);
});

test('one that goes round, or beyond its end and back, is on another leg at each moment', async (t) => {
  const open = await pageOf(t);
  const ONE_WAY: Record<string, [css: string, oneWay: boolean]> = {
    'along a line': [
      '@keyframes go { to { transform: translate(90px, 40px) scale(2) } } p { animation: go 60s }',
      true,
    ],
    'out of sight': ['@keyframes go { to { opacity: 0 } } p { animation: go 60s ease-in-out }', true],
    round: ['@keyframes go { to { transform: rotate(360deg) } } p { animation: go 60s }', false],
    'round by a property': ['@keyframes go { to { rotate: 360deg } } p { animation: go 60s }', false],
    'along a path': [
      '@keyframes go { to { offset-distance: 100% } } p { offset-path: circle(50px); animation: go 60s }',
      false,
    ],
    'beyond its end': [
      '@keyframes go { to { transform: translateY(90px) } } p { animation: go 60s cubic-bezier(.7, -.5, .3, 1.5) }',
      false,
    ],
    'in bounces': [
      '@keyframes go { to { transform: translateY(90px) } } p { animation: go 60s linear(0, 1.2 50%, 1) }',
      false,
    ],
  };
  for (const [what, [css, oneWay]] of Object.entries(ONE_WAY)) {
    const page = await open(`<style>${css}</style><p>Key</p>`);
    await page.evaluate(() => document.getAnimations()[0]!.ready.then(() => {}));
    const [before] = await turns(page);
    await page.waitForTimeout(100);
    const [after] = await turns(page);
    assert.deepEqual([after!.says, after!.leg === before!.leg], [['Key'], oneWay], what);
    await page.close();
  }
});
