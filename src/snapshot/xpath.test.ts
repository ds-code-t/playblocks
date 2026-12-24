// An XPath means here what it means in a browser: each row is what Chrome's own `document.evaluate` gives.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Snapshot, xpath } from './index.ts';
import { xpath3 } from './xpathfull.ts';

const page = new Snapshot({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<html id="html"><body id="body"><table id="orders"><thead id="head"><tr id="titles"><th>Name</th></tr></thead>
    <tbody id="rows"><tr id="ada"><td id="a1">Ada</td><td id="a2"><button id="pay-ada" type="submit">Pay</button></td></tr>
    <tr id="bo"><td id="b1">Bo<b id="new">new</b>gone</td><td id="b2"><button id="pay-bo">Pay</button></td></tr></tbody></table>
    <ul id="one"><li id="x1">1</li><li id="x2">2</li></ul>
    <div id="box"><i id="late-in"><b id="b-in">in</b></i><b id="b-after">after</b></div><svg id="icon" viewBox="0 0 24 24"></svg>
    <ul id="two"><li id="y1" class="on">1</li><li id="y2"><ul id="three"><li id="z1">1</li></ul></li></ul></body></html>`,
});
const found = (path: string, on = page): string =>
  xpath(on.doc, path)
    .map((e) => e.id)
    .join(' ');

test('a path finds what a browser finds by it', () => {
  const rows: [string, string][] = [
    // A place after `//` is counted in each parent.
    ['//table//tr[2]', 'bo'],
    ['//table//tr[2]//button', 'pay-bo'],
    ['//table//tr[1]', 'titles ada'],
    ['//li[1]', 'x1 y1 z1'],
    ['//li[last()]', 'x2 y2 z1'],
    ['//ul/li[position()=2]', 'x2 y2'],
    ['//li[@class][1]', 'y1'],
    ['//li[1][@class]', 'y1'],
    // In parentheses it is counted over the page, in its order.
    ['(//li)[2]', 'x2'],
    ['(//b)[2]', 'b-in'],
    ['(//div//b)[last()]', 'b-after'],
    ['(//tr)[3]//button', 'pay-bo'],
    ['(//ul)[2]/li', 'y1 y2'],
    // One that says nothing of an attribute is neither the same nor another.
    ['//button[@type!="submit"]', ''],
    ['//button[not(@type="submit")]', 'pay-bo'],
    ['//button[@type]', 'pay-ada'],
    ['//li[@*]', 'x1 x2 y1 y2 z1'],
    // A set compares by any of its members: here, the pieces of text beside an element.
    ['//td[text()="gone"]', 'b1'],
    ['//td[text()="Bogone"]', ''],
    ['//td[contains(text(), "gone")]', ''],
    ['//tr[td="Ada"]', 'ada'],
    ['//ul[li!="1"]', 'one'],
    ['//td[string-length(@id)=2]', 'a1 a2 b1 b2'],
    ['//td[string-length(@class)=0][1]', 'a1 b1'],
    // Up, itself, and from inside.
    ['//button[@type]/../..', 'ada'],
    ['//ul[@id="three"]//..', 'y2 three z1'],
    ['//ul[@id="three"]//.', 'three z1'],
    ['//tr[.//button[@type]]', 'ada'],
    ['//ul[./li[@class]]', 'two'],
    // The names of a drawing's attributes keep their capitals, any other's are read in either.
    ['//*[@viewBox="0 0 24 24"]', 'icon'],
    ['//*[@viewbox]', ''],
    ['//button[@TYPE="submit"]', 'pay-ada'],
    ['//li[@class]|//td[1]', 'a1 b1 y1'],
    ['/html/body/ul[2]/li[2]/ul/li', 'z1'],
  ];
  for (const [path, ids] of rows) assert.equal(found(path), ids, path);
});

test('an XPath written with more than is read by itself says what reads it, with nothing on the page too', () => {
  for (const path of ['//td/following-sibling::td', '//ul[count(li)=2]', '//none[name()="x"]'])
    assert.throws(
      () => xpath(page.doc, path),
      (e: { possibleCause?: string }) => e.possibleCause?.includes(`xpath3=${path}`) === true,
      path,
    );
});

test("a path from the root starts at the page of the tab and at each frame's", () => {
  const framed = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<html id="top"><body id="tab"><iframe id="frame"><pb-frame id="root"><pb-head></pb-head><pb-body id="in"><ul id="its"><li id="i1"></li><li id="i2"></li></ul></pb-body></pb-frame></iframe>
      <ul id="own"><li id="o1"></li><li id="o2"></li></ul></body></html>`,
  });
  const rows: [string, string][] = [
    ['/html/body/ul', 'its own'],
    ['/html[1]/body[1]/ul/li[2]', 'i2 o2'],
    ['/html[2]', ''],
    ['/*', 'top root'],
    ['//body/ul/li[1]', 'i1 o1'],
    ['//iframe/html/body/ul', 'its'],
    ['(/html/body/ul)[last()]', 'own'],
    ['//ul[/html/body/iframe]', 'its own'],
  ];
  for (const [path, ids] of rows) {
    assert.equal(found(path, framed), ids, path);
    assert.equal(
      xpath3(framed.doc, path)
        .map((e) => e.id)
        .join(' '),
      ids,
      `xpath3 ${path}`,
    );
  }
  // A path behind an operator is one from the root, and a text is none.
  for (const path of [
    '//ul[@id="its" and /html/body/iframe]',
    'let $u := /html/body/ul return $u[1]',
    "//ul[@id='its'][concat('(', '/html') = '(/html']",
    'for $l in //li, $u in /html/body/ul where $u/li[1] is $l and $u/@id = "its" return $u',
  ])
    assert.deepEqual(
      xpath3(framed.doc, path).map((e) => e.id),
      ['its'],
      path,
    );
});
