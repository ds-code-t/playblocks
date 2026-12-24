// A kept page asked as its page wrote it: what the markup leaves out has its place among the others, and what
// is given to a component counts where it was written. Each row is what Chrome finds in the page the markup is
// of (`src/driver-browser/written.e2e.ts` asks Chrome itself).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { select } from '../select/index.ts';
import { graftPage } from './graft.ts';
import {
  isBody,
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
    // What a slot shows stands in what draws it, too.
    ['css=#late button', 'pick-di'],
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

test('an element left out is asked what is kept of it, and refused what is not', () => {
  const why = /^\[src\] of a <script> cannot be asked of a page as it is kept: .*keeps no address/;
  for (const query of ['css=ul:has(~ script[src="app.js"])', '//script[@src="app.js"]/..'])
    assert.throws(() => found(query), { message: why }, query);
  assert.equal(found('css=ul:has(~ script[src])'), 'rows');
  assert.equal(found('css=[class="theme"] + li'), 'bo');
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
    '<html><body><div id="d"><b></b><i></i><style type="text/css" media="a" onload="x">q</style><b></b><script src="a.js" class="c"></script></div><p id="p"><b></b></p></body></html>',
  );
  const page: Writes<Element> = {
    inner: (el) => el.children,
    given: () => undefined,
    kind: (el) => (/^(?:script|style)$/i.test(el.localName) ? 'out' : 'kept'),
    ref: (el) => el.id,
    said: (el) => [el.localName, [...el.attributes].map((a): [string, string] => [a.name, a.value])],
  };
  const marks = (id: string) => wroteIn(doc.getElementById(id)!, page, ATTR, /^on/);
  assert.deepEqual(marks('d'), [
    [ATTR.wrote, '2 - 1 -'],
    [ATTR.left, '[["style",{"type":"text/css","media":"a"}],["script",{"src":null,"class":"c"}]]'],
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
  assert.deepEqual(wroteIn(given.getElementById('a')!, unseen, ATTR, /^on/).slice(0, 1), [
    [ATTR.wrote, '- ( - ( - ) ) -'],
  ]);
  // PlayBlocks' own in it is nothing the page wrote.
  const ours = parseMarkup('<x-a id="a"><x-b><b class="ours"></b><p></p></x-b></x-a>');
  const kind = (el: Element) => (el.className === 'ours' ? 'none' : 'out');
  const told = wroteIn(ours.getElementById('a')!, { ...unseen, kind }, ATTR, /^on/);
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
