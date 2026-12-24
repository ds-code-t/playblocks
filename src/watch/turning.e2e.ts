// What a page's stamp says of the things its styles move by themselves, in a real Chrome: the compositor
// draws them with no counter moved, so the stamp alone would say that the page stood still.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { boxesShowing } from '../driver-browser/index.ts';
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

const GROW =
  '@keyframes w { to { width: 90px; height: 90px } } i { display: inline-block; width: 1px; height: 1px; animation: w 9s infinite }';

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
  'one that grows in something of a height of its own, which moves nothing beside that': {
    html: `<style>${GROW} div { height: 9px }</style><div><b><i></i> Wait</b></div><p>Key</p>`,
    says: [' Wait'],
  },
  'one in a part that is out of the flow': {
    html: `<style>${GROW} div { position: absolute }</style><div><i></i><b>Wait</b></div><p>Key</p>`,
    says: ['Wait'],
  },
  'one in a component of such a height': {
    html: `<div id="h" style="height: 9px"></div><p>Key</p><script>h.attachShadow({ mode: 'open' }).innerHTML = '<style>${GROW}</style><i></i>Wait'</script>`,
    says: ['Wait'],
  },
  ...Object.fromEntries(
    Object.entries({
      'one whose line takes its height from it': 'div { min-height: 9px }',
      'one whose line takes its width from it': 'div { height: 9px; width: fit-content }',
      'one whose line stands in a line of others': 'div { height: 9px; display: inline-block }',
      'one whose line stands beside others': 'div { height: 9px } main { display: flex }',
      'one that other words flow round': 'div { height: 9px } i { float: left }',
      'one that pushes by its margin': 'div { height: 9px } @keyframes w { to { margin-top: 90px } }',
    }).map(([what, css]) => [
      what,
      { html: `<style>${GROW} ${css}</style><main><div><i></i></div><p>Key</p></main>`, says: ['?'] },
    ]),
  ),
  'one out of the flow, which moves nothing else': {
    html: '<style>@keyframes w { to { height: 90px } } p { position: absolute; animation: w 9s infinite }</style><p>Key</p>',
    says: ['Key'],
  },
  'what a style writes': {
    html: `<style>${GO} p::after { content: "New"; display: block; animation: go 9s infinite }</style><p>Key</p>`,
    says: ['New'],
  },
  'what a style writes in it, of an attribute': {
    html: `<style>${GO} div { animation: go 9s infinite } p::before { content: "Key " attr(data-key) ": " } p::after { content: "!" }</style><div><p data-key="A-1">Yes</p></div>`,
    says: ['Key A-1: Yes!'],
  },
  'what is drawn in capitals': {
    html: `<style>${GO} div { animation: go 9s infinite } p { text-transform: uppercase }</style><div><p>Your key</p></div>`,
    says: ['Your key'],
  },
  'a component with something in its slot': {
    html: `<div id="h"><p>Key</p></div><script>h.attachShadow({ mode: 'open' }).innerHTML = '<style>${GO} div { animation: go 9s infinite }</style><div>Your <slot>none</slot>.</div>'</script>`,
    says: ['Your Key.'],
  },
  'a component in it': {
    html: `<style>${GO} div { animation: go 9s infinite }</style><div>Your <span id="h">none</span></div><script>h.attachShadow({ mode: 'open' }).innerHTML = '<i>Key</i>'</script>`,
    says: ['Your Key'],
  },
  "one that sets a property of the page's own": {
    html: '<style>@keyframes w { to { --high: 90px } } i { display: block; animation: w 9s infinite }</style><i>-</i><p>Key</p>',
    says: ['?'],
  },
  'one that sets such a property beside another, in a part of a sheet': {
    html: '<style>@media all { @keyframes w { to { opacity: .5; --high: 90px } } } i { display: block; animation: w 9s infinite }</style><i>-</i><p>Key</p>',
    says: ['?'],
  },
  'a drawing that moves a part of itself': {
    html: '<svg><g><text y="20">Key</text><animateTransform attributeName="transform" type="translate" values="0 0;0 90;0 0" dur="9s" repeatCount="indefinite"/></g><text y="50">None</text></svg>',
    says: ['Key'],
  },
  'a drawing that grows': {
    html: '<svg id="s" height="20"><animate attributeName="height" to="90" dur="9s"/></svg><p>Key</p>',
    says: ['?'],
  },
  'a drawing whose move is over, and one whose has not begun': {
    html: '<svg><text y="20">Key<animate attributeName="y" to="90" dur="1ms" fill="freeze"/></text><text y="50">Key<set attributeName="y" to="90" begin="9s"/></text></svg>',
    says: [],
  },
  'a marquee': { html: '<marquee>Your <b>key</b></marquee>', says: ['Your key'] },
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

test('what turns in a closed shadow root is told once a read of the page has named that root', async (t) => {
  const open = await pageOf(t);
  const page = await open(
    `<x-card></x-card><script>{
      const r = document.querySelector('x-card').attachShadow({ mode: 'closed' });
      r.innerHTML = '<style>${GO} p { animation: go 9s infinite }</style><p>Key</p><x-in></x-in>';
      r.querySelector('x-in').attachShadow({ mode: 'closed' }).innerHTML = '<style>${GO} b { display: block; animation: go 9s infinite }</style><b>Inner</b>';
    }</script>`,
  );
  assert.deepEqual(await said(page), []);
  const { closed } = await boxesShowing(page, { holds: () => false });
  assert.equal(closed.length, 2);
  const names = () => feedOf(page).newRoots({ open: false, closed });
  assert.deepEqual([await names(), await names()], [true, false], 'new once');
  assert.deepEqual((await said(page)).sort(), ['Inner', 'Key']);
});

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
  // A sheet of another site says nothing of its rules, so one whose animation says nothing either may move anything.
  const page = await open('');
  await page.route('https://*.test/**', (r) =>
    r.request().url().endsWith('.css')
      ? r.fulfill({ contentType: 'text/css', body: '@keyframes w { to { --high: 90px } }' })
      : r.fulfill({
          contentType: 'text/html',
          body: '<link rel="stylesheet" href="https://cdn.test/a.css"><i style="display: block; animation: w 9s infinite">-</i>',
        }),
  );
  await page.goto('https://shop.test/');
  assert.deepEqual(await said(page), ['?']);
  // Of one that says something else it draws, that is told once it was seen on all of its way.
  const OTHER = `@property --far { syntax: '<length>'; inherits: true; initial-value: 0px }
    @keyframes own { from { opacity: 1; --near: 0px } to { opacity: .9; --near: 90px } }
    @keyframes typed { from { opacity: 1; --far: 0px } to { opacity: .9; --far: 90px } }
    @keyframes plain { from { opacity: 1 } 50% { opacity: .5 } to { opacity: .9 } }`;
  await page.context().route('https://*.test/**', (r) =>
    r.request().url().endsWith('.css')
      ? r.fulfill({ contentType: 'text/css', body: OTHER })
      : r.fulfill({
          contentType: 'text/html',
          body: `<link rel="stylesheet" href="https://cdn.test/a.css"><style>p { --size: 3px; animation-duration: .4s; animation-iteration-count: infinite }</style>
            ${['own', 'typed', 'plain', 'plain'].map((name, i) => `<p style="--size: ${i}px; animation-name: ${name}">${name}</p>`).join('')}`,
        }),
  );
  await page.unroute('https://*.test/**');
  await page.goto('https://shop.test/');
  assert.deepEqual(await said(page), ['?', '?', '?', '?'], 'nothing is known of it yet');
  for (let i = 0; i < 60 && (await said(page)).includes('plain') === false; i++)
    await page.waitForTimeout(23);
  assert.deepEqual(await said(page), ['?', '?', 'plain', 'plain']);
  // In the letters a style draws too, whatever says them.
  const capitals = await open(
    `<style>${GO} div { animation: go 9s infinite; text-transform: uppercase } input { text-transform: inherit }</style><div>Your <b>key</b><input value="a-1"></div>`,
  );
  assert.deepEqual((await turns(capitals))[0]!.says, [
    'Your key',
    'Your  key',
    'YOUR KEY',
    'YOUR  KEY',
    'a-1',
    'A-1',
  ]);
  // What fields hold is told with those beside them, but for one whose letters nobody sees.
  const boxes = await open(
    `<style>${GO} i { display: block; animation: go 9s infinite }</style><input value="A"><input type="password" value="B"><i><input value="C"><input value="D"></i><input value="E">`,
  );
  assert.deepEqual((await turns(boxes))[0]!.fields, { texts: ['A', '', 'C', 'D', 'E'], from: 2, to: 4 });
});

test('while a view transition runs, waiting for its page too, anything may have moved at each moment', async (t) => {
  const open = await pageOf(t);
  const page = await open('<p id="p">Key</p><div id="d" style="contain: layout"><b>Key</b></div>');
  assert.deepEqual(await said(page), []);
  for (const what of ['document', 'd']) {
    await page.evaluate(
      `{ const { promise, resolve } = Promise.withResolvers(); const t = ${what}.startViewTransition(() => promise);
        Object.assign(window, { go: resolve, over: t.finished, ready: t.ready }); undefined }`,
    );
    const waits = await turns(page);
    assert.deepEqual([waits.length, waits[0]!.says], [1, undefined], what);
    assert.notEqual((await turns(page))[0]!.leg, waits[0]!.leg);
    await page.evaluate('go(); ready.then(() => {})');
    assert.ok((await said(page)).includes('?'), what);
    await page.evaluate('over.then(() => {})');
    assert.deepEqual(await said(page), [], what);
  }
});

test('while an accordion opens or shuts, anything may have moved, and once it is over something has changed', async (t) => {
  const open = await pageOf(t);
  const page = await open(`<style>
      details::details-content { height: 0; overflow: clip; transition: height .4s, content-visibility .4s allow-discrete }
      details[open]::details-content { height: 90px }
    </style><details id="d"><summary>More</summary>Words</details><details id="e" style="display: contents"><summary>Plain</summary>Words</details><p>Key</p>`);
  assert.deepEqual(await said(page), []);
  for (const does of ['d.open = true', 'd.open = false']) {
    await page.evaluate(does);
    const [first, then] = [await turns(page), await turns(page)];
    assert.deepEqual([first.length, first[0]!.says], [1, undefined], does);
    assert.notEqual(first[0]!.leg, then[0]!.leg);
    const before = (await feedOf(page).stamp())!;
    const at = Date.now();
    await page.waitForTimeout(700);
    assert.ok(await feedOf(page).changedSince(at), 'its end is a change');
    const after = (await feedOf(page).stamp())!;
    assert.deepEqual(after.turns, [], does);
    assert.notEqual(after.content, before.content);
  }
  // One whose style takes no time moves nothing by itself.
  await page.addStyleTag({ content: '#e::details-content { transition: none }' });
  await page.evaluate('e.open = true');
  assert.deepEqual(await said(page), []);
});

test('a page where many rows fade costs as much as its rows, not as their square', async (t) => {
  const open = await pageOf(t);
  const cost = async (rows: number): Promise<number> => {
    const page = await open(
      `<style>@keyframes f { to { opacity: .4 } } p { margin: 0; font-size: 2px; animation: f .4s infinite alternate }</style>${'<p>Row</p>'.repeat(rows)}`,
    );
    await feedOf(page).keep('log');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const spent = async () =>
      (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'ScriptDuration')!.value;
    await page.waitForTimeout(500);
    const from = await spent();
    await page.waitForTimeout(1500);
    const took = (await spent()) - from;
    await page.close();
    return took;
  };
  const [few, many] = [await cost(100), await cost(1000)];
  assert.ok(many < 25 * few, `${few} s for 100 rows, ${many} s for 1000`);
});

test('of a page where more turns than is told of, anything may have moved', async (t) => {
  const open = await pageOf(t);
  const rows = (n: number) =>
    `<style>${GO} p { animation: go 9s infinite }</style>${'<p>Row</p>'.repeat(n)}<p>Key</p>`;
  assert.equal((await said(await open(rows(299)))).at(-1), 'Key');
  assert.equal((await said(await open(rows(300)))).at(-1), '?');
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

test('one that goes by a scroll stands where that has it, and a drawing goes on by its own clock', async (t) => {
  const open = await pageOf(t);
  const scrolled = await open(
    '<style>@keyframes go { to { transform: translateX(90px) } } p { animation: go linear; animation-timeline: scroll() } body { height: 5000px }</style><p>Key</p>',
  );
  const at = async (y: number) => {
    await scrolled.evaluate(
      (y) =>
        new Promise((done) => (scrollTo(0, y), requestAnimationFrame(() => requestAnimationFrame(done)))),
      y,
    );
    return (await turns(scrolled))[0]!.leg;
  };
  const first = await at(500);
  assert.equal(await at(500), first);
  assert.notEqual(await at(900), first, 'further on the same way');
  const drawn = async (move: string) => {
    const page = await open(`<svg id="s"><text y="20">Key${move}</text></svg>`);
    const leg = async (s: number) => {
      await page.evaluate(
        (s) => (
          document.querySelector('svg')!.pauseAnimations(), document.querySelector('svg')!.setCurrentTime(s)
        ),
        s,
      );
      return (await turns(page))[0]!.leg;
    };
    return [await leg(1), await leg(1), await leg(2), await leg(11)];
  };
  const [a, still, on, next] = await drawn(
    '<animate attributeName="y" to="90" dur="9s" repeatCount="indefinite"/>',
  );
  assert.deepEqual([still === a, on === a, next === a], [true, true, false], 'one leg each time round');
  const [b, same, further] = await drawn(
    '<animate attributeName="y" values="0;90;0" dur="9s" repeatCount="indefinite"/>',
  );
  assert.deepEqual([same === b, further === b], [true, false], 'there and back');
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
