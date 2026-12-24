// The reader of CSS selectors over a kept page: each row is what Chrome's own `querySelectorAll` finds, and
// what it does not read stops, with nothing told as found on nothing. Selectors that hang on what the page
// wrote and the markup leaves out are in `written.test.ts`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoryList, getCategory, PACKS } from '../element-types/index.ts';
import { cssHovered, cssIn, cssIs, cssRead } from './framecss.ts';
import { parseMarkup } from './index.ts';

const doc = parseMarkup(`<html lang="en-GB"><body id="body">
  <ul id="list" class="menu wide"><li id="a" class="row on">A</li><li id="b" class="row">B<b id="b1">x</b></li><li id="c"
    class="row
 last" data-kind="two words" lang="de">C</li><li id="d"> </li><li id="e"></li></ul>
  <div id="box" class="wide"><p id="p1" title="it's" data-in="english">1</p><span id="s1" data-in="en-GB">2</span><p id="p2" class="row">3</p><span id="s2" class="on" data-in="en">4</span></div>
  <input id="mail" type="EMAIL" name="Mail"><label id="after" for="mail">Mail</label>
  <a id="go" href="#">Go</a><a id="gone">Gone</a>
  <svg id="svg" viewBox="0 0 24 24"><linearGradient id="shade"></linearGradient></svg>
  <i id="1st" class="md:w-[3px]">y</i>
</body></html>`);
const found = (css: string): string =>
  cssIn(doc, css)
    .map((e) => e.id)
    .join(' ');

test('a selector finds what a browser finds by it', () => {
  const rows: [string, string][] = [
    ['li.row', 'a b c'],
    ['.row.last, #a', 'a c'],
    ['UL > LI:first-child', 'a'],
    ['li:last-child', 'e'],
    ['li:nth-child(2)', 'b'],
    ['li:nth-child( odd )', 'a c e'],
    ['li:nth-child(2n + 1)', 'a c e'],
    ['li:nth-child(-n+2)', 'a b'],
    ['li:nth-child(n+4)', 'd e'],
    ['li:nth-last-child(2)', 'd'],
    ['#box > :nth-child(2 of .row, p)', 'p2'],
    ['#box > :nth-last-child(1 of p)', 'p2'],
    ['#box :nth-of-type(2)', 'p2 s2'],
    ['span:first-of-type, p:last-of-type', 's1 p2'],
    ['b:only-child, #svg > :only-of-type', 'b1 shade'],
    ['p + span', 's1 s2'],
    ['#p1 ~ .on', 's2'],
    ['ul b, ul>b', 'b1'],
    ['li:empty', 'e'],
    ['li:not(.row, :empty)', 'd'],
    ['.wide:has(> .on)', 'list box'],
    ['.wide:has(b)', 'list'],
    ['p:has(+ :is(.on, span))', 'p1 p2'],
    ['p:has(+ :not(.on))', 'p1'],
    ['p:has(~ p)', 'p1'],
    ['p:has(+ span + p)', 'p1'],
    ['li:has(~ li > b)', 'a'],
    [':is(ul, div):has(> :is(.wide b, .on))', 'list box'],
    ['[data-kind~="two"]', 'c'],
    ['[data-kind~="two words"], [data-kind^=""]', ''],
    ['[data-kind^="two"][data-kind$=words]', 'c'],
    ['[data-kind="TWO words" i]', 'c'],
    ['[data-kind="TWO words"]', ''],
    ['li[class^="row"][class$=" last"]', 'c'],
    ['[type=email]', 'mail'],
    ['[data-in|=en]', 's1 s2'],
    ['a:link, a:any-link', 'go'],
    ['svg[viewBox="0 0 24 24"]', 'svg'],
    ['[viewbox], [DATA-KIND]', 'c svg'],
    ['[type="email" s]', ''],
    ['[name=mail]', ''],
    ["[title='it\\'s']", 'p1'],
    ['p:lang(en)', 'p1 p2'],
    ['li:lang(de), b:lang("en-GB")', 'b1 c'],
    ['#\\31 st', '1st'],
    ['.md\\:w-\\[3px\\]', '1st'],
    ['lineargradient', 'shade'],
    ['*|p.row', 'p2'],
    [':root > body', 'body'],
  ];
  for (const [css, ids] of rows) assert.equal(found(css), ids, css);
  assert.equal(cssIs(doc.getElementById('b1')!, 'li b'), true);
  assert.deepEqual(
    cssIn(doc.getElementById('box')!, 'body span').map((e) => e.id),
    ['s1', 's2'],
    'in a part of the page, told by all that is round it',
  );
});

test("a frame's page has a root, a head and a body of its own", () => {
  const page =
    parseMarkup(`<html id="top"><body id="tab"><ul id="own"></ul><iframe id="frame"><pb-frame id="root" class="dark">
    <pb-head id="head"></pb-head><pb-body id="in"><ul id="its"></ul></pb-body></pb-frame></iframe></body></html>`);
  const rows: [string, string][] = [
    ['body > ul', 'own its'],
    [':root > body', 'tab in'],
    ['html.dark > body > ul, head', 'head its'],
    ['body:only-of-type, html:first-child', 'top tab root in'],
    ['iframe body > ul', 'its'],
    ['body > ul:not(iframe *)', 'own'],
    [':root:not(:scope)', ''],
  ];
  for (const [css, ids] of rows) {
    const found = cssIn(page, css).map((e) => e.id);
    assert.equal(found.join(' '), ids, css);
  }
  // The page a tab shows is one, whatever stands in it.
  for (const type of ['page', 'default context'])
    assert.deepEqual(
      cssIn(page, getCategory(type)!.css!).map((e) => e.id),
      ['tab'],
    );
});

test('a drawing, or data, that a tab shows by itself is its page', () => {
  const page = parseMarkup('<html id="all"><svg id="plan"><text>Hall</text></svg></html>');
  const found = (css: string, of = page) => cssIn(of, css).map((e) => e.id);
  for (const type of ['page', 'default context'])
    assert.deepEqual(found(getCategory(type)!.css!), ['all'], type);
  // One that is still on its way is none yet.
  for (const html of ['<html id="all"></html>', '<html id="all"><head></head></html>'])
    assert.deepEqual(found(getCategory('page')!.css!, parseMarkup(html)), [], html);
});

test('what a selector finds while the mouse is over something, with what that is', () => {
  const page = parseMarkup(
    `<html><body id="body"><ul id="list" class="g"><li id="a" class="row g"><b id="ax" class="x"></b></li><li id="b" class="row"><i id="b1"><b id="bx" class="x"></b></i></li></ul><p id="tip" class="x"></p></body></html>`,
  );
  const rows: [string, string][] = [
    ['.row:hover .x', 'ax<a bx<b'],
    // The nearest of two, one in the other.
    ['.g:hover .x', 'ax<a bx<list'],
    [':is(.none, .row):hover > .x', 'ax<a'],
    ['.row:is(:hover, :active) .x', 'ax<a bx<b'],
    [':is(.x):is(:where(.row):hover *)', 'ax<a bx<b'],
    // The mouse is over all that what it is over stands in.
    ['.g:hover .row:hover .x', 'ax<a bx<b'],
    ['.g:hover + .x', 'tip<list'],
    ['ul:has(.row:hover) + .x', 'tip<a'],
    // It shows without the mouse too, or never by it, or only while the mouse is over itself.
    ['.row .x, .row:hover .x', ''],
    ['.row:is(:hover, .g) .x', 'bx<b'],
    ['.row:not(:hover) .x', ''],
    ['.none:hover .x', ''],
    ['.x:hover', ''],
  ];
  for (const [css, says] of rows)
    assert.equal(
      cssHovered(page, css)
        .map(([el, over]) => `${el.id}<${over.id}`)
        .join(' '),
      says,
      css,
    );
  // A line's own selector is asked it no more than before.
  assert.throws(() => cssIn(page, '.row:hover'), /:hover cannot be asked of a page as it is kept/);
});

test('what is no selector stops, and so does a word nobody reads', () => {
  const rows: [string, RegExp][] = [
    ['', /it ends too early/],
    ['li >', /it ends too early/],
    ['li,,p', /",p" says nothing/],
    ['li:nth-child(x)', /"x" is no place/],
    ['li:not(.a', /\) is missing at "its end"/],
    ['[data-x', /"" after \[data-x/],
    ['[data-x="a]', /no name after "data-x="/],
    ['li)', /"\)" says nothing/],
    ['.5', /no name after "\."/],
    ['li 5', /"5" is no element's name/],
    ['li!', /"!" says nothing/],
    ['p::before', /::before is no element of the page/],
    ['p:contains("x")', /:contains\(\) is no word a page as it is kept is asked by/],
    ['input:valid', /:valid is no word a page as it is kept is asked by/],
  ];
  for (const [css, why] of rows)
    assert.throws(
      () => cssIn(doc, css),
      { code: 'E_INPUT', message: new RegExp(`^bad CSS selector: .*${why.source}`) },
      css,
    );
});

test('every selector PlayBlocks ships is read', () => {
  const types = categoryList().flatMap(({ name }) => {
    const { css, round } = getCategory(name)!;
    // `$tag` stands for the name a line types (`Custom *`).
    return [css, round].map((s) => s?.replaceAll('$tag', 'order-card'));
  });
  const packs = Object.values(PACKS).flatMap(({ marks, boxes, mainArea }) => [
    ...Object.values(marks ?? {}),
    ...Object.values(boxes ?? {}),
    mainArea?.replace(/^css=/, ''),
  ]);
  const all = [...types, ...packs].filter((s) => s !== undefined);
  assert.ok(all.length > 60, `${all.length} selectors`);
  for (const css of all) assert.doesNotThrow(() => cssRead(css), css);
});
