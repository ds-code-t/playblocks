// A selector asked of a kept page finds what Chrome's own `querySelectorAll` and `document.evaluate` find in
// the page itself: the elements the markup leaves out are counted, what is given to a component counts where
// the page wrote it, and a state is asked of a neighbour as of what is inside. Both readers of a page are
// asked, on a page written for it and on pages and selectors made at random (the same ones each time).
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { chromium, type Frame, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { select } from '../select/index.ts';
import { RECIPES, Snapshot, snapshotBackend } from '../snapshot/index.ts';
import { BrowserDriver } from './index.ts';
// The grammar the queries read descriptions with is put together by the steps module.
import '../steps/index.ts';

const launch = (args: string[] = []) => {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined, args });
};
/** The two ways a page is read: from outside through DevTools, and in the page. */
const READERS = { outside: RECIPES.step, 'in the page': { ...RECIPES.step, base: 'walker' as const } };

/** Components with their slots in another order, in boxes of their own, one in another, one with a closed root, one with no slot, one with nothing. */
const COMPONENTS = `<script>
  const component = (name, mode, inner) => customElements.define(name, class extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode }).innerHTML = inner; }
  });
  component('x-list', 'open', '<style></style><h6 id="people">People</h6><h5 id="late"><slot name="late"></slot></h5><slot></slot>');
  component('x-card', 'closed', '<h6 id="card"><slot><h5 id="nothing"></h5></slot></h6><slot name="late"></slot>');
  component('x-mute', 'open', '<h6>Nobody</h6>');
  component('x-void', 'open', '');
  component('x-pay', 'open', '<button class="paying">Pay</button><slot></slot>');
  component('x-desk', 'open', '<fieldset disabled><x-key></x-key><x-soon></x-soon><x-pay></x-pay><x-plain><button class="plain">Plain</button></x-plain></fieldset>');
  component('x-inner', 'closed', '<h6><slot></slot></h6><slot name="late"></slot>');
  customElements.define('x-knob', class extends HTMLElement {
    static formAssociated = true;
    constructor() { super(); this.attachShadow({ mode: 'open', delegatesFocus: true }).innerHTML = '<u></u><x-dot></x-dot>'; }
  });
  customElements.define('x-key', class extends HTMLElement { static formAssociated = true; });
  component('x-dot', 'open', '<u tabindex="0"></u>');
  component('x-page', 'open', '<h4><x-inner><slot></slot><slot name="late" slot="late"></slot></x-inner></h4>');
</script>`;

/** What the page's own browser finds, by id, less what the kept page has not. */
const inChrome = (page: Page | Frame, query: string): Promise<string[]> =>
  page.evaluate((q) => {
    if (!/^[(/]/.test(q)) return [...document.querySelectorAll(q)].map((e) => e.id);
    const r = document.evaluate(q, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    return Array.from({ length: r.snapshotLength }, (_, i) => (r.snapshotItem(i) as Element).id);
  }, query);

const ids = (all: Iterable<string>): string => [...new Set(all)].filter(Boolean).sort().join(' ');

test('a selector finds on a page of components what Chrome finds, whichever way the page is read', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<head><meta name="theme" content="x"></head><body>${COMPONENTS}
    <ul id="rows"><li id="ada"><button id="pay-ada">Pay</button></li><style id="look" class="theme"></style><li id="bo"><button id="pay-bo">Pay</button></li><li id="cy"> </li><li id="di"></li></ul>
    <x-list id="list"><template></template><x-row id="ed"><button id="pick-ed">Pick</button></x-row><x-row id="flo" slot="late"><button id="pick-flo">Pick</button></x-row><script></script><x-row id="gus" slot="nowhere"><b><u id="deep"></u></b><i></i></x-row><x-row id="hal"><button id="pick-hal">Pick</button></x-row></x-list>
    <x-page id="page"><p id="one">1</p><p id="two" slot="late">2</p><p id="three">3</p></x-page>
    <fieldset id="shut" disabled><legend><button id="help">Help</button></legend><legend><button id="more">More</button></legend><x-pay id="pay"></x-pay><x-pay id="given"><input id="card"></x-pay><button id="send">Send</button></fieldset>
    <x-desk id="desk"></x-desk>
    <x-mute id="mute"><x-list><p class="lost"><s></s></p><em></em></x-list></x-mute><x-mute id="empty"></x-mute>
    <x-void id="void"><p><s class="lost"></s></p></x-void>
    <button id="one-of"><input type="radio" id="tick"> One</button><button id="other"><input type="radio" id="tack" checked> Two<select><option>A</option></select></button>
    <x-knob id="knob"></x-knob><x-knob id="off" disabled></x-knob><fieldset disabled><x-knob id="shut-knob"></x-knob></fieldset><x-list id="blank"> </x-list>
    <x-late id="late-one"></x-late><x-mute id="said">words</x-mute><svg id="icon" viewBox="0 0 24 24"></svg><a id="orders" href="/orders">Orders</a>
    <link href="/${'x'.repeat(120)}/logo"><link id="linked" href="/orders"><script src="/logo-app.js"></script><img id="logo" src="/logo.png" alt="Logo">
    <label id="mail" class="t">Mail</label><input id="mailed" type="checkbox" checked><label id="post" class="t">Post</label><input id="posted" type="checkbox" disabled>
  </body>`);
  await page.locator('#mailed').click();
  // As a script nests them, which no markup can: each stands in the other.
  await page.evaluate(() => {
    const put = (into: string, html: string, id: string) => {
      const el = document.querySelector(into)!.appendChild(document.createElement(html));
      el.id = id;
      return el;
    };
    put('#three', 'div', 'in-p').append(put('#three', 'p', 'p-in-p'));
    put('#ada', 'li', 'li-in-li').append('Ada too');
    put('#pay-bo', 'button', 'in-button').append('Pay now');
  });
  await page.locator('#knob').evaluate((e) => (e as HTMLElement).focus());
  await page.locator('#posted').evaluate((e) => ((e as HTMLInputElement).checked = true));
  const queries = [
    'li:nth-child(2)',
    'li:nth-child(3) button',
    'li:first-child, li:last-child',
    'style + li',
    '#look ~ li',
    'ul:has(> .theme)',
    'li:empty',
    'html:has(meta[name="theme"]) ul',
    'body > ul:nth-child(2)',
    'x-row:nth-child(2) button',
    'x-list > x-row:nth-child(3) > button',
    'x-list > x-row:last-child',
    'x-row + x-row',
    'x-page > p:nth-child(2)',
    'x-list:has(x-row > b > u)',
    'x-list:has(b + i), x-list:has(> b)',
    'x-mute:has(.lost > s)',
    'x-mute:has(p + em)',
    'x-mute:not(:has(p))',
    'body > x-mute + x-mute',
    'x-void:has(> p > .lost)',
    'p + p',
    'p:last-of-type',
    ':disabled',
    'button:enabled, input:enabled',
    '.t:has(+ input:checked)',
    '.t:has(+ :disabled)',
    '.t:has(~ :disabled)',
    '.t:has(+ :not(:checked))',
    '.t:not(:has(+ input:checked))',
    'button:has(input:checked)',
    'button > select, button > button',
    'li li, li > li:first-of-type, p div > p, p > div',
    'x-knob:disabled',
    ':enabled',
    'x-knob:not(:disabled), x-mute:enabled',
    ':not(:defined)',
    'x-knob:defined, x-late:defined',
    ':focus',
    ':empty',
    'x-knob:empty, x-mute:not(:empty)',
    'svg[viewBox="0 0 24 24"], [viewbox]',
    'body:has([href="/orders"], [src*="logo"])',
    '//ul/*[3]/button',
    '//x-list/*[2]/button',
    '//x-list/x-row[4]/button',
    '//x-page/p[2]',
    '//x-page/*[last()]',
    '//ul[style]/li[2]',
    '//x-list[x-row/b/u]',
    '//x-mute[x-list/*[2]]',
    '//button[input[@checked]]',
    '//li/li | //p/div/p',
    '//*[@href="/orders"]',
    '(//*[@href="/orders"])[1]',
    '//*[contains(@src, "logo")]',
    '//*[@viewBox] | //*[@viewbox]',
    '(//*[contains(@src, "logo")])[2]',
    '//link[contains(@href, "logo")]/../ul',
  ];
  // On a page that holds much more, the components are asked one by one.
  const large = async () => {
    await page.evaluate(() => {
      const rest = document.createElement('section');
      rest.innerHTML = '<div><u></u></div>'.repeat(600);
      document.body.append(rest);
    });
    return new BrowserDriver(page).snapshot(READERS.outside);
  };
  const reads = [
    ...Object.entries(READERS).map(([how, r]) => [how, () => new BrowserDriver(page).snapshot(r)] as const),
    ['outside, one by one', large] as const,
  ];
  for (const [how, read] of reads) {
    const snap = new Snapshot(await read());
    const kept = new Set(snap.nodes.map((n) => n.el.id));
    const backend = snapshotBackend(snap, { mode: 'full' });
    const found = (q: string) => ids(select(backend, q).nodes.map((n) => snap.node(n.ref).el.id));
    const count = (q: string) => select(backend, q).nodes.length;
    for (const query of queries) {
      const theirs = ids((await inChrome(page, query)).filter((id) => kept.has(id)));
      const ours = /^[(/]/.test(query) ? [query, `xpath3=${query}`] : [`css=${query}`];
      for (const q of ours) assert.equal(found(q), theirs, `${q}, read ${how}`);
    }
    // What stands in a shadow root is found too, where Chrome finds nothing: each root counts its own.
    assert.equal(found('css=h6:nth-child(2)'), 'people', how);
    assert.equal(found('css=#late button'), 'pick-flo', how);
    assert.equal(found('//x-list/h5'), 'late', how);
    assert.equal(found('xpath3=//x-list//h5'), 'late', how);
    // In XPath 3 a root is a page in its component, which holds it and no element of it.
    assert.deepEqual([count('xpath3=//x-knob//x-dot//u'), count('xpath3=//x-knob//x-dot/u')], [3, 0], how);
    // A fieldset that is off reaches into no component, and the state of a thing says what the selector does.
    const offOf = (css: string) =>
      select(backend, `css=${css}`).nodes.map((n) => n.states.includes('disabled'));
    assert.deepEqual(offOf('.paying'), [false, false, false], how);
    assert.deepEqual(offOf('.plain'), [true], how);
    // A component that stands in a shadow root alone is asked there whether it is a field, and defined yet.
    assert.deepEqual([count('css=x-key:disabled'), count('css=x-soon:not(:defined)')], [1, 1], how);
    for (const n of select(backend, 'css=button, input').nodes) {
      const off = select(backend, 'css=:disabled').nodes.includes(n);
      assert.equal(n.states.includes('disabled'), off, `${n.ref} ${n.name}, read ${how}`);
    }
  }
  // A ring is drawn round what a key got to, and a closed root that the read leaves out is none of the page.
  await page.locator('#card').focus();
  await page.keyboard.press('Shift+Tab');
  const ringed = ids(await inChrome(page, ':focus-visible'));
  assert.ok(ringed);
  for (const [how, r] of Object.entries(READERS)) {
    const snap = new Snapshot(await new BrowserDriver(page).snapshot(r));
    const found = select(snapshotBackend(snap, { mode: 'full' }), 'css=:focus-visible').nodes;
    assert.equal(ids(found.map((n) => snap.node(n.ref).el.id)), ringed, how);
  }
  const shut = new Snapshot(
    await new BrowserDriver(page).snapshot({ ...READERS.outside, closedRoots: false }),
  );
  const held = (q: string) => select(snapshotBackend(shut, { mode: 'full' }), q).nodes.length;
  assert.deepEqual([held('css=x-page:has(h4)'), held('css=x-inner:has(h6)')], [1, 0]);
});

test("what stands in a frame of another site is asked as in the page, and what is PlayBlocks' own counts nowhere", async (t) => {
  const inner = `<body>${COMPONENTS}<x-list id="list"><style></style><p id="ada">Ada</p><p id="bo" slot="late">Bo</p></x-list>
    <x-knob id="off" disabled></x-knob><x-late id="late-one"></x-late><button id="one"><input id="tick" type="checkbox" checked></button>
    <section id="layer"><i data-pb-overlay="1"></i><b id="after">B</b><style></style></section></body>`;
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    const { port } = server.address() as AddressInfo;
    res.end(
      req.url === '/in'
        ? inner
        : `<iframe src="http://localhost:${port}/in" width="600" height="400"></iframe>`,
    );
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const browser = await launch(['--site-per-process']);
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  const frame = page.frames()[1]!;
  await frame.locator('#tick').waitFor();
  const queries = [
    ...['style + p', 'x-list > p:nth-child(3)', 'x-list > p:last-child', 'button:has(input:checked)'],
    ...['x-knob:disabled', ':not(:defined)', 'x-list:not(:empty)', '//x-list/p[2]', '//button[input]'],
  ];
  for (const [how, recipe] of Object.entries(READERS)) {
    const snap = new Snapshot(await new BrowserDriver(page).snapshot(recipe));
    const backend = snapshotBackend(snap, { mode: 'full' });
    const found = (q: string) => ids(select(backend, q).nodes.map((n) => snap.node(n.ref).el.id));
    for (const query of queries) {
      const theirs = ids(await inChrome(frame, query));
      assert.ok(theirs, query);
      assert.equal(found(query.startsWith('/') ? query : `css=${query}`), theirs, `${query}, ${how}`);
    }
    assert.equal(found('css=#layer > b:first-child'), 'after', how);
    assert.equal(found('css=#layer:has(i)'), '', how);
  }
});

test('a selector from the root starts at the page of the tab and at that of each frame', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const inner = (id: string, rest = '') =>
    `<html class='dark'><head><meta name='m'></head><body><p></p><ul id='${id}'><li id='${id}-1'>1</li><li id='${id}-2'>2</li></ul>${rest}</body></html>`;
  await page.setContent(
    `<html class="light"><body><p></p><ul id="own"><li id="own-1">1</li><li id="own-2">2</li></ul>
    <iframe srcdoc="${inner('in', '<iframe></iframe>')}"></iframe></body></html>`,
  );
  const frame = page.frames()[1]!;
  await frame.locator('iframe').evaluate((f, html) => {
    (f as HTMLIFrameElement).srcdoc = html;
  }, inner('deep'));
  await page.frameLocator('iframe').frameLocator('iframe').locator('#deep').waitFor();
  const queries = [
    'body > ul',
    'html > body > ul:nth-child(2) > li:last-child',
    ':root > body > ul',
    'html:not(.light) > body > ul',
    ':root:has(> head > meta) > body > ul > li',
    'body:nth-child(2) > ul',
    'body > ul:not(iframe *)',
    '/html/body/ul',
    '/html[1]/body/ul/li[2]',
    '/*/body/*[2]',
    '/html[@class="dark"]/body/ul',
    '//body/ul/li[1]',
    '/html/body/ul/li[1] | //li[2]',
  ];
  for (const [how, recipe] of Object.entries(READERS)) {
    const snap = new Snapshot(await new BrowserDriver(page).snapshot(recipe));
    const backend = snapshotBackend(snap, { mode: 'full' });
    for (const query of queries) {
      const each = await Promise.all(page.frames().map((f) => inChrome(f, query)));
      // What stands in a frame's element is in it here, so a line can say that it means the tab's page.
      const theirs = ids(each.flat().filter((id) => !query.includes(':not(iframe') || id.startsWith('own')));
      assert.ok(theirs, query);
      for (const q of query.startsWith('/') ? [query, `xpath3=${query}`] : [`css=${query}`])
        assert.equal(
          ids(select(backend, q).nodes.map((n) => snap.node(n.ref).el.id)),
          theirs,
          `${q}, ${how}`,
        );
    }
    const one = (q: string) => select(backend, q).nodes.map((n) => snap.node(n.ref).el.id);
    // In parentheses a place is counted over all of them, in their order; a text is no path.
    for (const q of ['(/html/body/ul)[1]', 'xpath3=(/html/body/ul)[1]', 'xpath3=//ul["/html"][@id="own"]'])
      assert.deepEqual(one(q), ['own'], q);
    assert.deepEqual(one('the Page').length, 1, how);
  }
});

test('a page of frames holds the page of each frame in its frame, of another site too', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const inner = (id: string) =>
    `<html id="${id}-html"><head><meta name="m"></head><body id="${id}-body"><p></p><ul id="${id}"><li id="${id}-1">1</li><li id="${id}-2">2</li></ul></body></html>`;
  const frame = (id: string, site = 'shop') => `<frame id="${id}-frame" src="http://${site}.test/${id}">`;
  const PAGES: Record<string, string> = {
    '/': `<html id="top"><head></head><frameset id="all" cols="*,*,*">${frame('menu')}<frameset id="rows" rows="*,*">${frame('list')}${frame('bank', 'bank')}</frameset>${frame('more', 'bank')}<noframes id="none"><body><ul id="lost"></ul></body></noframes></frameset></html>`,
    '/more': `<html id="more-html"><head></head><frameset id="deep" rows="*,*">${frame('one')}${frame('two', 'bank')}</frameset></html>`,
  };
  await page.route('**/*', (r) => {
    const { pathname } = new URL(r.request().url());
    return r.fulfill({ contentType: 'text/html', body: PAGES[pathname] ?? inner(pathname.slice(1)) });
  });
  await page.goto('http://shop.test/', { waitUntil: 'networkidle' });
  assert.equal(page.frames().length, 7);
  const queries = [
    ...['body > ul', 'html > body > ul:nth-child(2) > li:last-child', ':root > body', 'frame + frame'],
    ...['html > frameset', 'frameset > frame', 'frameset > frameset', 'html:has(> frameset)', 'ul, frame'],
    ...[
      'frame:nth-child(2)',
      'frame:last-of-type',
      'frameset:has(> frame + frameset)',
      'frameset:not(:has(ul))',
    ],
    ...['/html/body/ul', '/html/frameset/frame[1]', '//frameset/frame[last()]', '//frame[2]', '/*/*[2]'],
  ];
  for (const [how, recipe] of Object.entries(READERS)) {
    const snap = new Snapshot(await new BrowserDriver(page).snapshot(recipe));
    const kept = new Set(snap.nodes.map((n) => n.el.id));
    const backend = snapshotBackend(snap, { mode: 'full' });
    const found = (q: string) => ids(select(backend, q).nodes.map((n) => snap.node(n.ref).el.id));
    for (const query of queries) {
      const each = await Promise.all(page.frames().map((f) => inChrome(f, query)));
      // What stands in a frame is in the set round it here, as a person sees it.
      const theirs = ids(query.includes('not(:has(ul))') ? [] : each.flat().filter((id) => kept.has(id)));
      for (const q of query.startsWith('/') ? [query, `xpath3=${query}`] : [`css=${query}`])
        assert.equal(found(q), theirs, `${q}, ${how}`);
    }
    for (const id of ['menu', 'list', 'bank'])
      assert.equal(found(`css=#${id}-frame ul`), id, `${id}, ${how}`);
    assert.equal(found('css=#more-frame ul'), 'one two', how);
    assert.equal(found('the Page'), 'all', how);
    assert.equal(found('the "2" Item in the Page'), 'bank-2 list-2 menu-2 one-2 two-2', how);
  }
});

test('selectors made at random find on pages made at random what Chrome finds', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  let seed = 20;
  const chance = (p: number): boolean => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff < p;
  };
  const pick = <T>(all: readonly T[]): T => all.find((_, i) => chance(1 / (all.length - i))) ?? all[0]!;
  const TAGS = [
    ...['div', 'p', 'b', 'i', 'input', 'style', 'template', 'fieldset', 'button'],
    ...['x-list', 'x-card', 'x-page', 'x-mute', 'x-knob', 'x-late'],
  ];
  const CLASSES = ['k', 'm', 'n'];
  let made = 0;
  const element = (depth: number): string => {
    const tag = pick(depth > 3 ? ['p', 'b', 'i', 'input', 'style'] : TAGS);
    const own = CLASSES.filter(() => chance(0.35)).join(' ');
    const at = ` id="e${++made}" class="${own}"${chance(0.3) ? ' slot="late"' : ''}`;
    if (tag === 'input')
      return `<input${at} type="checkbox"${chance(0.5) ? ' checked' : ''}${chance(0.3) ? ' disabled' : ''}>`;
    if (/^(?:p|b|i)$/.test(tag)) return `<${tag}${at}>${pick(['', ' ', 'words'])}</${tag}>`;
    const holds = !/^(?:style|template)$/.test(tag);
    const inner = holds ? Array.from({ length: pick([0, 2, 3, 5]) }, () => element(depth + 1)) : [];
    return `<${tag}${at}${tag === 'fieldset' && chance(0.4) ? ' disabled' : ''}>${inner.join('')}</${tag}>`;
  };
  const named = () => pick([pick(TAGS), pick(TAGS), `.${pick(CLASSES)}`]);
  const place = () => pick(['1', '2', '3', 'odd', '2n', '-n+2', 'n+2', '3n - 1']);
  const asked = () =>
    pick([
      '',
      '',
      `.${pick(CLASSES)}`,
      `:not(.${pick(CLASSES)})`,
      `:nth-${pick(['', 'last-'])}child(${place()})`,
      `:nth-${pick(['', 'last-'])}of-type(${place()})`,
      `:nth-child(${place()} of .${pick(CLASSES)})`,
      `:${pick(['first-child', 'last-child', 'only-of-type', 'checked', 'disabled', 'enabled', 'defined'])}`,
    ]);
  const JOINS = [' ', ' > ', ' + ', ' ~ '];
  const one = () => named() + asked();
  const chain = (): string => (chance(0.5) ? one() : `${one()}${pick(JOINS)}${one()}`);
  const holding = () => `:has(${pick(['', '> ', '+ ', '~ '])}${chain()})`;
  const css = () =>
    pick([chain(), `${one()}${pick(JOINS)}${chain()}`, `${one()}${holding()}`, `${one()}:not(${holding()})`]);
  const step = () =>
    pick(TAGS) + pick(['', `[${pick([1, 2, 3])}]`, '[last()]', `[contains(@class, "k")][1]`]);
  const xpath = () => `//${step()}${chance(0.6) ? `${pick(['/', '//'])}${step()}` : ''}`;

  let met = 0;
  for (let round = 0; round < 6; round++) {
    made = 0;
    await page.goto('about:blank');
    await page.setContent(
      `<body>${COMPONENTS}${Array.from({ length: 6 }, () => element(0)).join('')}</body>`,
    );
    // A script puts any in any other, where a parser would end the one at the other.
    const all = Array.from({ length: made }, (_, i) => `e${i + 1}`);
    await page.evaluate(
      (moves) => {
        for (const [what, into] of moves) {
          const [a, b] = [document.getElementById(what!), document.getElementById(into!)];
          if (a && b && !a.contains(b) && !/^(?:INPUT|STYLE|TEMPLATE)$/.test(b.nodeName)) b.append(a);
        }
      },
      Array.from({ length: 12 }, () => [pick(all), pick(all)]),
    );
    const snap = new Snapshot(await new BrowserDriver(page).snapshot(Object.values(READERS)[round % 2]));
    const kept = new Set(snap.nodes.map((n) => n.el.id));
    const backend = snapshotBackend(snap, { mode: 'full' });
    for (let k = 0; k < 150; k++) {
      const query = k % 5 ? css() : xpath();
      const theirs = ids((await inChrome(page, query)).filter((id) => kept.has(id)));
      if (theirs) met++;
      const found = select(backend, query.startsWith('/') ? query : `css=${query}`).nodes;
      const ours = ids(found.map((n) => snap.node(n.ref).el.id).filter((id) => /^e\d/.test(id)));
      assert.equal(ours, theirs, `round ${round}: ${query}`);
    }
  }
  assert.ok(met > 100, `${met} of the selectors found something`);
});
