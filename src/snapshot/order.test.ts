import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { parseHTML } from 'linkedom';
import { inSight, pageOrder } from './order.ts';

test('the page order of two elements goes by the tree, whatever their depth', () => {
  const { document } = parseHTML(
    '<html><body><div><p><b id="deep">1</b></p></div><i id="flat">2</i><div id="row"><b id="in">3</b></div></body></html>',
  );
  const all = [...document.querySelectorAll('body *')] as unknown as Element[];
  for (const [i, a] of all.entries())
    for (const [j, b] of all.entries())
      assert.equal(Math.sign(pageOrder(a, b)), Math.sign(i - j), `${a.outerHTML} and ${b.outerHTML}`);
  const other = parseHTML('<html><body><p>4</p></body></html>').document.querySelector('p');
  assert.equal(pageOrder(all[0], other as unknown as Element), 0);
});

test('nothing asks the stored page for the order of two elements but by the tree', () => {
  const src = resolve(import.meta.dirname, '..');
  const asks = (readdirSync(src, { recursive: true }) as string[]).filter(
    (f) =>
      f.endsWith('.ts') &&
      !/\.(test|e2e)\.ts$/.test(f) &&
      /\.compareDocumentPosition\(/.test(readFileSync(join(src, f), 'utf8')),
  );
  assert.deepEqual(asks, []);
});

test('what a style places comes as it is drawn, and rows on their way and cells by their number', () => {
  const ids = (html: string) => {
    const { document } = parseHTML(`<html><body><div id="all">${html}</div></body></html>`);
    return inSight(document.querySelector('#all') as unknown as Element)
      .map((e) => e.id)
      .join('');
  };
  const row = (id: string, number: string, style: string, more = '') =>
    `<div role="row" id="${id}" ${number && `aria-rowindex="${number}"`} style="${style}" ${more}></div>`;
  const down = (y: number) => `transform: translateY(${y}px); height: 20px`;
  assert.equal(ids(row('a', '2', down(40)) + row('b', '4', down(0)) + row('c', '3', down(20))), 'acb');
  assert.equal(ids(row('a', '12', 'top: 20px') + row('b', '2', 'top: 0px')), 'ba', 'numbers, not letters');
  // One that stands in the page as it is written is where it stands, whatever number it says.
  assert.equal(ids(row('a', '3', '') + row('b', '2', '')), 'ab');
  assert.equal(ids(row('a', '3', down(0)) + row('b', '', down(20))), 'ab', 'one says no number');
  // Drawn at rest, they are where they are drawn, whatever a page wrote as their number.
  const at = (y: number) => `data-pb-box="0,${100 + y},80,20"`;
  assert.equal(ids(row('a', '2', down(20), at(20)) + row('b', '3', down(0), at(0))), 'ba');
  assert.equal(ids(row('a', '3', down(20), at(4)) + row('b', '2', down(0), at(16))), 'ba', 'on their way');
  const cells = ['3', '1', '2'].map(
    (n) =>
      `<div role="gridcell" id="${n}" aria-colindex="${n}" style="left: ${Number(n) * 80}px; width: 80px"></div>`,
  );
  assert.equal(ids(cells.join('')), '123');
  // With no numbers, by where their style puts them, where that is where they are drawn.
  const item = (id: string, style: string, box: string) =>
    `<p id="${id}" style="${style}" data-pb-box="${box}"></p>`;
  assert.equal(
    ids(
      item('a', 'top: 40px', '0,140,80,20') +
        item('b', 'top: 0', '0,100,80,20') +
        item('c', 'inset: 20px auto auto 0px', '0,120,80,20'),
    ),
    'bca',
  );
  assert.equal(
    ids(
      item('a', 'transform: translate3d(0px, 20px, 0px)', '0,120,80,20') +
        item('b', 'transform: translate(0px, 0px)', '0,100,80,20'),
    ),
    'ba',
  );
  const flow = item('a', down(20), '0,120,80,20') + item('b', down(-20), '0,100,80,20');
  assert.equal(ids(flow), 'ab', 'in the flow of the page, and only shifted');
  const beside = item('a', 'top: 10px', '0,110,80,20') + item('b', 'top: 0px', '80,100,80,20');
  assert.equal(ids(beside), 'ab', 'one beside the other');
  assert.equal(ids(`${item('a', 'top: 20px', '0,120,80,20')}<p id="b" data-pb-box="0,100,80,20"></p>`), 'ab');
});
