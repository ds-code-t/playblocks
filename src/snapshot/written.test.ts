// A kept page asked as its page wrote it: what the markup leaves out has its place among the others, and what
// is given to a component counts where it was written. Each row is what Chrome finds in the page the markup is
// of (`src/driver-browser/written.e2e.ts` asks Chrome itself).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCategory } from '../element-types/index.ts';
import { select } from '../select/index.ts';
import { graftPage } from './graft.ts';
import { holdRead } from './held.ts';
import {
  isBody,
  leftName,
  parseMarkup,
  query,
  Snapshot,
  snapshotBackend,
  type SnapshotFile,
  thingQuery,
  withWords,
  wroteIn,
  type Writes,
} from './index.ts';
import { ATTR } from './model.ts';

const file = (html: string): SnapshotFile => ({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html,
});
const q = (s: unknown) => JSON.stringify(s).replaceAll('"', '&quot;');

// <x-list> has the shadow root <style/><h2/><div><slot name=late/></div><slot/>, and was given four rows and a <script>;
// no slot takes the last row, <x-row><p><b class=k/><i/></p></x-row>.
const LIST =
  file(`<html data-pb-id="n1"><body id="body" data-pb-id="n2" data-pb-wrote="2 -" data-pb-left="${q([['script', { src: null }]])}">
  <ul id="rows" data-pb-id="n3" data-pb-wrote="- 1 - 2" data-pb-left="${q([['template'], ['style', { class: 'theme', id: 'look' }]])}"><li id="ada" data-pb-id="n4">Ada</li><li id="bo" data-pb-id="n5">Bo</li><li id="cy" data-pb-id="n6">Cy</li></ul>
  <x-list id="list" data-pb-id="n7" data-pb-wrote="n8 - n9 n10 - ( - ( - - ) )" data-pb-root="- 2 - ( 1 )" data-pb-left="${q([['script'], ['x-row', { id: 'nowhere' }], ['p'], ['b', { class: 'k' }], ['i'], ['style'], ['slot']])}"><h2 id="title" data-pb-id="n11">People</h2><div id="late" data-pb-id="n12" data-pb-wrote="-" data-pb-left="${q([['slot', { name: 'late' }]])}"><x-row id="di" data-pb-id="n9"><button id="pick-di" data-pb-id="n13">Pick</button></x-row></div><x-row id="ed" data-pb-id="n8"><button id="pick-ed" data-pb-id="n14">Pick</button></x-row><x-row id="flo" data-pb-id="n10"><button id="pick-flo" data-pb-id="n15">Pick</button></x-row><em id="none" data-pb-id="n16">Nobody</em></x-list>
</body></html>`);
const finds = (page: Snapshot) => (query: string) =>
  select(snapshotBackend(page, { mode: 'full' }), query)
    .nodes.map((n) => (n as unknown as { el: Element }).el.id)
    .join(' ');
const found = finds(new Snapshot(LIST));

test('a place counts what the page wrote, and what is given to a component where it was written', () => {
  const rows: [string, string][] = [
    ['css=li:nth-child(2)', 'ada'],
    ['css=li:nth-child(3)', ''],
    ['css=li:nth-child(4)', 'bo'],
    ['css=li:first-child', ''],
    ['css=li:nth-of-type(2)', 'bo'],
    ['css=style + li', 'bo'],
    ['css=#look ~ li', 'bo cy'],
    ['css=.theme + li, template + li', 'ada bo'],
    ['css=ul:has(> style.theme)', 'rows'],
    ['css=:has(:root), ul:has(:scope)', ''],
    ['css=x-list:last-child', ''],
    ['css=x-list:has(x-row > p > b.k + i)', 'list'],
    ['//x-list[x-row/p/*[2]]', 'list'],
    ['css=x-list:has(> b)', ''],
    ['css=x-row:nth-child(1) button', 'pick-ed'],
    ['css=x-row:nth-child(3) > button', 'pick-di'],
    ['css=x-list > x-row:nth-last-child(2)', 'flo'],
    ['css=x-row + x-row', 'flo'],
    ['css=x-list > x-row > button', 'pick-di pick-ed pick-flo'],
    // Its shadow root is a list of its own, and a slot is an element of it.
    ['css=h2:nth-child(2)', 'title'],
    ['css=h2 + div', 'late'],
    ['css=slot > em', 'none'],
    // What a slot shows stands in what draws it, too; what stands in one by itself does not.
    ['css=#late button', 'pick-di'],
    ['css=#late > x-row', 'di'],
    ['css=x-list > em, x-list:has(> em)', ''],
    ['css=x-list em, x-list:has(em):has(> slot > em)', 'list none'],
    ['//li[2]', 'bo'],
    ['//ul/*[2]', 'ada'],
    ['//ul/*[4]', 'bo'],
    ['//ul/style/..', 'rows'],
    ['//x-list/*[1]/button', 'pick-ed'],
    ['//x-list/x-row[2]/button', 'pick-di'],
    ['//x-row[1]', 'ed'],
    ['//x-row[3]', 'flo'],
    ['(//x-row)[1]', 'ed'],
    ['//button/../..', 'list'],
    ['//div[@id="late"]//button', 'pick-di'],
  ];
  for (const [query, ids] of rows) assert.equal(found(query), ids, query);
  const three: [string, string][] = [
    ['//ul/*[4]', 'bo'],
    ['//x-list/*[1]/button', 'pick-ed'],
    ['//x-row[button][last()]', 'flo'],
    ['//x-row[last()]', ''],
    ['//x-row[button]/following-sibling::x-row', 'di flo'],
    ['//h2/following-sibling::div', 'late'],
    ['//em/ancestor::x-list', 'list'],
    ['//x-row[1]/parent::x-list', 'list'],
    ['//ul[string-join(li, "-") = "Ada-Bo-Cy"]', 'rows'],
  ];
  for (const [query, ids] of three) assert.equal(found(`xpath3=${query}`), ids, query);
});

// A <link> and a <script> in the head, an <input> no slot of its component takes, and a link of the page.
const HEAD = finds(
  new Snapshot(
    file(`<html id="html" data-pb-id="n1"><head id="head" data-pb-id="n2" data-pb-wrote="- - -" data-pb-left="${q(
      [
        ['link', { rel: 'icon', href: '/icon' }],
        ['script', { src: true }],
        ['meta', { content: null }],
      ],
    )}"></head><body id="body" data-pb-id="n3">
      <nav id="nav" data-pb-id="n4"><a id="orders" data-pb-id="n5" href="/orders">Orders</a><img id="logo" data-pb-id="n6" src="/logo.png"></nav>
      <x-mute id="mute" data-pb-id="n7" data-pb-wrote="- - ( ~ )" data-pb-root="1" data-pb-left="${q([
        ['input', { value: null }],
        ['p', { id: true }],
      ])}"><h6 data-pb-id="n8">Nobody</h6></x-mute>
      <button id="save" data-pb-id="n9" value="3">Save</button>
    </body></html>`),
  ),
);

test('what the markup leaves out is asked nothing where it could only be the answer, which it never is', () => {
  const rows: [string, string][] = [
    ['//*[@href="/orders"]', 'orders'],
    ['//*[@href]', 'orders'],
    ['//*[contains(@src, "logo")]', 'logo'],
    ['//*[starts-with(@src, "/logo")] | //*[@value="3"]', 'logo save'],
    ['//*[@value="3"]', 'save'],
    ['(//*[contains(@src, "logo")])/.', 'logo'],
    ['//*[contains(@src, "logo")]/../a', 'STOPS'],
    // From one that is left out there is no way down to what is not.
    ['//*[not(contains(@src, "x"))]/a', 'orders'],
    // A place counts them all, so there it matters.
    ['(//*[@href="/orders"])[1]', 'orders'],
    ['(//*[contains(@src, "logo")])[1]', 'STOPS'],
    ['//*[contains(@src, "logo")][1]', 'STOPS'],
    ['//*[2][contains(@src, "logo")]', 'logo'],
    // One that is found is enough, whatever the others are.
    ['//html[.//*[contains(@src, "logo")]]', 'html'],
    ['//html[not(.//*[contains(@src, "logo")])]', ''],
    ['//html[.//*[contains(@src, "none")]]', 'STOPS'],
    ['//html[.//*[@src="/none"]]', ''],
    ['css=html:has([src*="logo"])', 'html'],
    ['css=html:has([href="/orders"])', 'html'],
    ['css=html:has([src="/none"])', ''],
    ['css=html:has([src*="none"])', 'STOPS'],
    ['css=head:has([href="/icon"])', 'head'],
    ['css=head:has([content="x"])', 'STOPS'],
  ];
  const asked = (query: string): string => {
    try {
      return HEAD(query);
    } catch (e) {
      assert.match(
        (e as Error).message,
        /^\[(?:src|content|value)\] of a <(?:script|meta|input)> cannot be asked of a page as it is kept: .* keeps no (?:long value|content|value)$/,
      );
      return 'STOPS';
    }
  };
  for (const [query, ids] of rows) assert.equal(asked(query), ids, query);
});

test('a component that no slot takes is not told to be anything, unless another one answers', () => {
  const page = (rest: string) =>
    finds(
      new Snapshot(
        file(
          `<html data-pb-id="n1"><body id="body" data-pb-id="n2"><x-mute id="mute" data-pb-id="n3" data-pb-wrote="-" data-pb-root="1" data-pb-left="${q([['x-knob', { disabled: '' }]])}"><b data-pb-id="n4"></b></x-mute>${rest}</body></html>`,
        ),
      ),
    );
  for (const word of [':defined', ':disabled', ':enabled'])
    assert.throws(() => page('')(`css=body:has(x-knob${word})`), {
      message: `${word} of a <x-knob> cannot be asked of a page as it is kept: it stands where no slot shows it`,
    });
  const off = '<x-knob id="off" data-pb-id="n5" data-pb-field="1" disabled></x-knob>';
  assert.equal(page(off)('css=body:has(x-knob:disabled)'), 'body');
  assert.equal(page(off)('css=:disabled'), 'off');
  assert.equal(page('<x-knob id="none" data-pb-id="n5" disabled></x-knob>')('css=:disabled, :enabled'), '');
});

test('a read answers in full for what is left out, also once it stands in an app', () => {
  const long = `/${'a'.repeat(120)}/logo`;
  const html = `<html data-pb-id="n1"><body id="body" data-pb-id="n2" data-pb-wrote="- - 1" data-pb-left="${q([['style'], ['script', { src: true }]])}"><p id="p" data-pb-id="n3">P</p></body></html>`;
  const read = holdRead(file(html), {
    values: new Map(),
    drawn: new Map(),
    attributes: new Map([['n2', new Map([[leftName(1, 'src'), long]])]]),
  });
  const queries: [string, string][] = [
    ['css=script[src$="logo"] + p', 'p'],
    ['css=script[src*="menu"] + p', ''],
    ['//script[contains(@src, "logo")]/../p', 'p'],
  ];
  for (const [query, ids] of queries) assert.equal(finds(new Snapshot(read))(query), ids, query);
  assert.throws(() => finds(new Snapshot(file(html)))(queries[0]![0]), { message: /keeps no long value$/ });
  const app: SnapshotFile = {
    ...file('<window data-pb-id="n1"><document data-pb-id="n2"></document></window>'),
    kind: 'desktop',
  };
  for (const host of [undefined, 'n2']) {
    const both = new Snapshot(graftPage(app, read, 'w0', { host, x: 0, y: 0, scale: 1 }));
    assert.equal(finds(both)('css=script[src$="logo"] + p'), 'p', `at ${host}`);
  }
  const nested = file('<html><body><button id="b"><input id="i"> One</button></body></html>');
  const laid = new Snapshot(graftPage(app, nested, 'w0', { x: 0, y: 0, scale: 1 }));
  assert.equal(finds(laid)('css=button > input'), 'i');
});

test('an element is empty where the page wrote nothing in it, whatever its shadow root holds', () => {
  const page = finds(
    new Snapshot(
      file(`<html id="html" data-pb-id="n1"><body id="body" data-pb-id="n2">
      <x-a id="none" data-pb-id="n3" data-pb-wrote="" data-pb-root="1"><b data-pb-id="n4">B</b></x-a>
      <x-a id="words" data-pb-id="n5" data-pb-wrote="~" data-pb-root="1"><b data-pb-id="n6">Mine</b></x-a>
      <x-a id="row" data-pb-id="n7" data-pb-wrote="n8" data-pb-root="1"><b data-pb-id="n9"><i id="i" data-pb-id="n8"></i></b></x-a>
      <p id="p" data-pb-id="n10" data-pb-wrote="-" data-pb-left="${q([['style']])}"></p>
      <p id="q" data-pb-id="n11" data-pb-wrote="- ( ~ )" data-pb-left="${q([['style']])}"></p>
      </body></html>`),
    ),
  );
  assert.equal(page('css=:empty'), 'none i');
  assert.equal(page('css=p:has(> :empty)'), 'p');
  assert.equal(page('css=x-a:not(:empty)'), 'words row');
});

test('a component is in focus where what has it stands in its shadow root, and not where it was given it', () => {
  const page = finds(
    new Snapshot(
      file(`<html data-pb-id="n1"><body id="body" data-pb-id="n2">
      <x-a id="outer" data-pb-id="n3" data-pb-wrote="" data-pb-root="1"><x-b id="inner" data-pb-id="n4" data-pb-wrote="n6" data-pb-root="2"><input id="field" data-pb-id="n5" data-pb-focused="1"><i id="i" data-pb-id="n6"></i></x-b></x-a>
      <x-a id="other" data-pb-id="n7" data-pb-wrote="" data-pb-root="1"><input data-pb-id="n8"></x-a></body></html>`),
    ),
  );
  assert.equal(page('css=:focus'), 'outer inner field');
  assert.equal(page(`css=${getCategory('active element')!.css}`), 'field');
  const given = finds(
    new Snapshot(
      file(
        `<html data-pb-id="n1"><body id="body" data-pb-id="n2"><x-a id="a" data-pb-id="n3" data-pb-wrote="n5" data-pb-root="1"><p data-pb-id="n4"><input id="field" data-pb-id="n5" data-pb-focused="1"></p></x-a></body></html>`,
      ),
    ),
  );
  assert.equal(given('css=:focus'), 'field');
});

test('a mark that is damaged, or whose element is gone, leaves the page to be asked as it stands', () => {
  const asked = (html: string, query: string) => finds(new Snapshot(file(html)))(query);
  const list = (marks: string) =>
    `<ul data-pb-id="n1" ${marks}><li id="a" data-pb-id="n2">A</li><li id="b" data-pb-id="n3">B</li></ul>`;
  assert.equal(asked(list(`data-pb-wrote="1 - 1" data-pb-left="[["`), 'css=li:nth-child(3)'), 'b');
  assert.equal(asked(list(`data-pb-wrote="- 1"`), 'css=ul > li'), 'a b');
  assert.equal(asked(list(`data-pb-wrote="5"`), 'css=li:nth-child(2)'), 'b');
  assert.equal(asked(list(`data-pb-wrote="n9 n3" data-pb-root="1"`), 'css=li:nth-child(2)'), 'b');
});

test('a page laid into an app keeps what its marks say', () => {
  const app: SnapshotFile = {
    ...file('<window data-pb-id="n1"><document data-pb-id="n2"></document></window>'),
    kind: 'desktop',
  };
  const both = finds(new Snapshot(graftPage(app, LIST, 'w0', { host: 'n2', x: 0, y: 0, scale: 1 })));
  assert.equal(both('css=x-row:nth-child(3) button'), 'pick-di');
  assert.equal(both('css=x-list:nth-last-child(2)'), 'list');
});

test('a mask changes the words of what is left out, and no place', () => {
  const digits = (s: string) => s.replace(/[0-9]+|look/g, '***');
  const masked = finds(new Snapshot({ ...LIST, html: withWords(LIST.html, digits) }));
  assert.equal(masked('css=li:nth-child(4)'), 'bo');
  assert.equal(masked('css=x-row:nth-child(3) button'), 'pick-di');
  assert.equal(masked('css=style:not(#look) + li'), 'bo');
});

test('one writer says what was written in an element, whatever the page is read from', () => {
  const doc = parseMarkup(
    `<html><body><div id="d"><b></b><i></i><style type="text/css" media="a" onload="x">q</style><b></b><script src="a.js" class="c"></script><meta content="a key"><script src="${'a'.repeat(101)}"></script></div><p id="p"><b></b></p></body></html>`,
  );
  const page: Writes<Element> = {
    inner: (el) => el.children,
    given: () => undefined,
    words: (el) => [...el.childNodes].some((n) => n.nodeType === 3),
    kind: (el) => (/^(?:script|style|meta)$/i.test(el.localName) ? 'out' : 'kept'),
    ref: (el) => el.id,
    said: (el) => [el.localName, [...el.attributes].map((a): [string, string] => [a.name, a.value])],
  };
  const marks = (id: string) => wroteIn(doc.getElementById(id)!, page, ATTR, /^on/, 100);
  // An address is kept as a class is, of a longer value that it is long, and of a page's data nothing.
  assert.deepEqual(marks('d'), [
    [ATTR.wrote, '2 - ( ~ ) 1 - - -'],
    [
      ATTR.left,
      '[["style",{"type":"text/css","media":"a"}],["script",{"src":"a.js","class":"c"}],["meta",{"content":null}],["script",{"src":true}]]',
    ],
  ]);
  assert.deepEqual(marks('p'), []);

  // What a component is given and no slot takes is left out with all in it, a component there by what it was given.
  const given = parseMarkup('<x-a id="a"><x-b><p><i class="late"></i></p></x-b><b></b></x-a>');
  const unseen: Writes<Element> = {
    ...page,
    inner: (el) => (el.localName === 'x-b' ? [] : el.children),
    given: (el) => (el.localName.startsWith('x-') ? el.children : undefined),
    kind: () => 'out',
  };
  assert.deepEqual(wroteIn(given.getElementById('a')!, unseen, ATTR, /^on/, 100).slice(0, 1), [
    [ATTR.wrote, '- ( - ( - ) ) -'],
  ]);
  // PlayBlocks' own in it is nothing the page wrote.
  const ours = parseMarkup('<x-a id="a"><x-b><b class="ours"></b><p></p></x-b></x-a>');
  const kind = (el: Element) => (el.className === 'ours' ? 'none' : 'out');
  const told = wroteIn(ours.getElementById('a')!, { ...unseen, kind }, ATTR, /^on/, 100);
  assert.deepEqual(told[0], [ATTR.wrote, '- ( - )']);
});

test('a page of frames is read as one that holds the page of each in its frame', () => {
  const inner = (id: string, words: string) =>
    `<pb-frame data-pb-id="${id}n1"><pb-body data-pb-id="${id}n2"><p id="${id}">${words}</p></pb-body></pb-frame>`;
  const html = `<html data-pb-id="n1"><head></head><frameset id="all" data-pb-id="n2"><frame id="menu" data-pb-id="n3">${inner('f3', 'Shop')}<frameset data-pb-id="n4"><frame id="list" data-pb-id="n5">${inner('f5', 'Late')}<frame id="bare" data-pb-id="n6"></frameset></frameset></html>`;
  const page = new Snapshot(file(html));
  const asked = finds(page);
  assert.equal(asked('css=#menu p'), 'f3');
  assert.equal(asked('css=#list > html > body > p'), 'f5');
  assert.equal(asked('css=#bare *'), '');
  assert.equal(asked('css=frame + frame'), 'bare');
  // Looked through by words, it is given no body of its own.
  const field = thingQuery({ category: 'Textbox', text: 'Late', exact: true, states: [], context: [] });
  assert.deepEqual(query(page, field, { mode: 'full' }), []);
  assert.equal(page.doc.querySelector('body'), null);
  // Written out and read once more, it is the same page.
  assert.equal(finds(new Snapshot(file(page.doc.documentElement.outerHTML)))('css=#list p'), 'f5');
  assert.deepEqual(
    page.nodes.filter((n) => isBody(n.el)).map((n) => n.ref),
    ['n2'],
  );
});
