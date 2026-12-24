// A row of a page that marks none: which line of the page it is, and what stands in it, on each way a list
// is drawn (boxes of their own, one grid, columns), beside a header that says the same words and a menu.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { thingReader } from '../element-types/index.ts';
import { query, queryOne, Snapshot, thingQuery } from './index.ts';
import '../steps/index.ts';

let id = 0;
/** An element with its box, as a capture writes it. */
const at = (tag: string, box: string, inside: string, more = '') =>
  `<${tag} data-pb-id="n${++id}" data-pb-box="${box}" ${more}>${inside}</${tag}>`;
const button = (name: string, x: number, y: number) =>
  at('button', `${x},${y},60,20`, name, `data-pb-shown="${name}"`);
const page = (html: string) =>
  new Snapshot({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html });
/** The names of what a thing finds, in order. */
const found = (s: Snapshot, thing: string): string[] =>
  query(s, thingQuery(thingReader()(thing))).map((m) => m.name);

const NAMES = ['Ada', 'Di', 'Cy'];
const rows = (top = 100) =>
  NAMES.map((n, i) => {
    const y = top + i * 30;
    return at(
      'div',
      `0,${y},400,24`,
      at('span', `0,${y},80,20`, n) + button(`Pick ${n}`, 100, y) + button(`Delete ${n}`, 180, y),
    );
  }).join('');
const header = (tag: string) => at(tag, '0,0,800,24', `Signed in as Di ${button('Log out', 700, 2)}`);

test('the row is the line of the list, however the list is drawn', () => {
  const y = (i: number) => 100 + i * 30;
  const grid = NAMES.map(
    (n, i) =>
      at('div', `0,${y(i)},80,24`, n) +
      at('div', `100,${y(i)},70,24`, button(`Pick ${n}`, 100, y(i))) +
      at('div', `180,${y(i)},70,24`, button(`Delete ${n}`, 180, y(i))),
  ).join('');
  const columns = [
    (n: string, i: number) => at('div', `0,${y(i)},80,24`, n),
    (n: string, i: number) => at('div', `100,${y(i)},70,24`, button(`Pick ${n}`, 100, y(i))),
    (n: string, i: number) => at('div', `180,${y(i)},70,24`, button(`Delete ${n}`, 180, y(i))),
  ]
    .map((cell, k) => at('div', `${k * 90},100,80,90`, NAMES.map(cell).join('')))
    .join('');
  // Tall ones, with their buttons under the words.
  const cards = NAMES.map((n, i) => {
    const top = 100 + i * 90;
    return at(
      'div',
      `0,${top},400,80`,
      at('div', `0,${top},80,20`, n) +
        at('div', `0,${top + 20},80,20`, `${n}@x.org`) +
        at(
          'div',
          `0,${top + 50},400,24`,
          button(`Pick ${n}`, 0, top + 52) + button(`Delete ${n}`, 80, top + 52),
        ),
    );
  }).join('');
  for (const [how, list] of Object.entries({ rows: rows(), grid, columns, cards })) {
    const s = page(at('main', '0,60,800,400', list));
    assert.deepEqual(found(s, 'every Button in the Row containing "Di"'), ['Pick Di', 'Delete Di'], how);
    assert.deepEqual(found(s, 'the 1st Button in the "Cy" Row'), ['Pick Cy'], how);
    assert.deepEqual(found(s, 'the 1st Button in the 2nd Row containing "Di"'), [], how);
  }
});

test('a menu at the same height is in no row beside it', () => {
  const menu = at(
    'div',
    '0,100,120,90',
    ['Home', 'Inbox', 'Sent']
      .map((n, i) => at('div', `0,${100 + i * 30},120,24`, button(n, 0, 100 + i * 30)))
      .join(''),
  );
  const list = at('div', '200,100,400,90', rows());
  const s = page(at('div', '0,100,800,90', menu + list));
  assert.deepEqual(found(s, 'every Button in the Row containing "Di"'), ['Pick Di', 'Delete Di']);
});

test('a part of the page that begins as the one over it does is no line of a list', () => {
  const top = at('div', '0,0,800,24', at('div', '0,0,800,24', at('span', '0,0,80,20', 'Shop')));
  const line = at('div', '0,60,400,24', at('span', '0,60,80,20', 'Di') + button('Pick Di', 100, 60));
  const people = at(
    'div',
    '0,60,800,200',
    line + at('div', '0,120,400,24', at('b', '0,120,80,20', 'One of 9') + button('Add', 100, 120)),
  );
  assert.deepEqual(found(page(top + people), 'every Button in the Row containing "Di"'), ['Pick Di']);
});

test('where two lines say the words and both hold what is asked for, which is the row is asked', () => {
  const s = page(header('div') + at('div', '0,60,800,400', rows()));
  for (const thing of [
    'the 1st Button in the Row containing "Di"',
    'every Button in the Row containing "Di"',
  ])
    assert.throws(
      () => found(s, thing),
      (e: { code?: string; message: string; candidates?: string[] }) =>
        e.code === 'E_AMBIGUOUS' &&
        /could be any of 2 lines/.test(e.message) &&
        e.candidates?.join() === '"Signed in as Di Log out","Di Pick Di Delete Di"',
      thing,
    );
  // One of them alone holds it, or the line says which it is.
  assert.deepEqual(found(s, 'the "Delete Di" Button in the Row containing "Di"'), ['Delete Di']);
  assert.deepEqual(found(s, 'the 1st Button in the 2nd Row containing "Di"'), ['Pick Di']);
  assert.deepEqual(found(s, 'the 1st Button in the last Row containing "Di"'), ['Pick Di']);
  assert.deepEqual(found(s, 'every Button in the Row containing "Di" with a "Delete Di" Button'), [
    'Pick Di',
    'Delete Di',
  ]);
});

test('a line by itself is no row in the header of a page, nor on a page that marks its rows', () => {
  const thing = 'the 1st Button in the Row containing "Di"';
  assert.deepEqual(found(page(header('header') + at('main', '0,60,800,400', rows())), thing), ['Pick Di']);
  // The list is not there yet, or the row is gone.
  assert.deepEqual(found(page(header('header') + at('main', '0,60,800,400', 'No people')), thing), []);
  const table = at(
    'table',
    '0,60,400,40',
    at(
      'tr',
      '0,60,400,20',
      at('td', '0,60,80,20', 'Ada') + at('td', '100,60,80,20', button('Pick Ada', 100, 60)),
    ),
  );
  assert.deepEqual(found(page(header('div') + table), thing), []);
  // On any other page it is one: a list may have one line.
  assert.deepEqual(found(page(at('main', '0,60,800,400', header('div'))), thing), ['Log out']);
});

test('one line under its titles is a list, on a page that marks its rows elsewhere', () => {
  const cells = (tag: string, y: number, parts: string[]) =>
    parts.map((p, i) => at(tag, `${i * 100},${y},90,20`, p)).join('');
  const grid = at(
    'mat-table',
    '0,100,400,60',
    at('mat-header-row', '0,100,400,24', cells('mat-header-cell', 100, ['Name', 'Go'])) +
      at('mat-row', '0,130,400,24', cells('mat-cell', 130, ['Di', button('Pick Di', 100, 130)])),
  );
  const table = at('table', '0,300,400,20', at('tr', '0,300,400,20', at('td', '0,300,80,20', 'Ada')));
  const s = page(header('div') + grid + table);
  assert.deepEqual(found(s, 'every Button in the Row containing "Di"'), ['Pick Di']);
});

test('a row nothing marks is told as that where it is asked for by itself', () => {
  const s = page(at('main', '0,60,800,400', rows()));
  assert.throws(
    () => queryOne(s, thingQuery(thingReader()('the Row containing "Di"'))),
    (e: { possibleCause?: string }) => /draws its rows with no markup/.test(e.possibleCause ?? ''),
  );
  assert.throws(
    () => queryOne(s, thingQuery(thingReader()('the Row containing "Zed"'))),
    (e: { possibleCause?: string }) => !/no markup/.test(e.possibleCause ?? ''),
  );
});

test('what stands beside a list, or is drawn otherwise, is no line of it, on a page that marks its rows elsewhere', () => {
  const thing = 'every Button in the Row containing "Di"';
  const line = at('div', '0,60,400,24', at('span', '0,60,80,20', 'Di') + button('Pick Di', 100, 60));
  const table = at('table', '0,500,400,20', at('tr', '0,500,400,20', at('td', '0,500,80,20', 'Ada')));
  const other = (y: number, h: number, x: number, w: number) =>
    at('div', `0,${y},400,${h}`, at('span', `${x},${y},${w},20`, 'About') + button('More', 100, y));
  // The next line of a list, by its left edge, its middle or its right edge.
  for (const [x, w] of [
    [0, 50],
    [20, 40],
    [50, 30],
  ] as const)
    assert.deepEqual(found(page(line + other(90, 24, x, w) + table), thing), ['Pick Di'], `${x}`);
  // One whose words stand elsewhere, and a tall part of the page.
  assert.deepEqual(found(page(line + other(90, 24, 7, 50) + table), thing), []);
  assert.deepEqual(found(page(line + other(90, 300, 0, 50) + table), thing), []);
});

test('a line by itself is asked its state, its place and what goes round the page', () => {
  const line = at('div', '0,60,400,24', at('span', '0,60,80,20', 'Di') + button('Pick Di', 100, 60));
  const table = at('table', '0,300,400,20', at('tr', '0,300,400,20', at('td', '0,300,80,20', 'Ada')));
  assert.deepEqual(found(page(line), 'every Button in the selected Row containing "Di"'), []);
  const section = at('section', '0,40,400,60', line, 'aria-label="People"');
  assert.deepEqual(
    found(page(section + table), 'every Button in the Row containing "Di" in the "People" Section'),
    ['Pick Di'],
  );
  const menu = at('nav', '300,60,100,24', button('Home', 300, 60));
  const beside = at('span', '0,60,80,20', 'Di') + button('Pick Di', 100, 60) + menu;
  assert.deepEqual(found(page(at('div', '0,60,400,24', beside)), 'every Button in the Row containing "Di"'), [
    'Pick Di',
  ]);
});
