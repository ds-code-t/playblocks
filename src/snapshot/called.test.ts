// What a thing is called and where it sits, found in the frame: what belongs to what (`of`), the
// titles of a table, what sorts and filters a column, icons by their names, and what stands beside
// or above another thing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Category,
  getCategory,
  registerCategory,
  setProfileTypes,
  shippedType,
  unregisterCategory,
} from '../element-types/index.ts';
import { pageWords, query, severityOf, Snapshot } from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const page = (html: string) =>
  new Snapshot({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html });
/** The elements a description finds, each by its id (or its tag). */
const ids = (s: Snapshot, q: string) =>
  query(s, q).map((m) => s.node(m.ref).el.getAttribute('id') ?? s.node(m.ref).tag);

/** A table drawn in cells of 80 by 24, the borders shared: each row starts where the one above ends. */
const table = (rows: string[][], attrs = '') =>
  `<table ${attrs} data-pb-box="0,0,${rows[0].length * 80},${rows.length * 24}">${rows
    .map(
      (r, y) =>
        `<tr id="r${y}" data-pb-box="0,${y * 24},${r.length * 80},25">${r
          .map((c, x) => c.replace(/^<(t[dh])/, `<$1 data-pb-box="${x * 80},${y * 24},81,25"`))
          .join('')}</tr>`,
    )
    .join('')}</table>`;

test('a Parent, a Child, an Ancestor and a Descendant are told by where they sit', () => {
  const s = page(
    '<main id="m"><ul id="l" aria-label="Letters"><li id="a">A</li><li id="b"><b id="bb">B</b></li></ul></main>',
  );
  assert.deepEqual(ids(s, 'the Parent of the "B" Text'), ['b']);
  assert.deepEqual(ids(s, 'the Parent of the Parent of the "B" Text'), ['l']);
  assert.deepEqual(ids(s, 'every Child of the "Letters" List'), ['a', 'b']);
  assert.deepEqual(ids(s, 'the 2nd Child of the "Letters" List'), ['b']);
  assert.deepEqual(ids(s, 'every Descendant of the "Letters" List'), ['a', 'b', 'bb']);
  // The page itself holds what stands on it; nothing holds more.
  assert.deepEqual(ids(s, 'every Ancestor of the "B" Text'), ['body', 'm', 'l', 'b']);
  assert.deepEqual(ids(s, 'the Parent of the Main'), ids(s, 'the Default Context'));
  assert.deepEqual(ids(s, 'every Descendant of the "B" Text'), []);
});

test('a type may say its own way for a thing that is one of it', () => {
  const s = page('<div id="box" class="box"><p id="p"><i id="i">x</i></p></div>');
  registerCategory('Box', { css: '.box' });
  assert.deepEqual(ids(s, 'every Child of the Box'), ['p']);
  registerCategory('Box', { css: '.box', of: { child: 'builtin:descendant' } });
  try {
    assert.deepEqual(ids(s, 'every Child of the Box'), ['p', 'i']);
  } finally {
    unregisterCategory('Box');
  }
});

test('a header cell titles its row or its column, as its scope or its place says', () => {
  const role = (row: string, head = false) => {
    const t = `<table>${head ? `<thead>${row}</thead>` : row}<tr><td>x</td><td>y</td></tr></table>`;
    const s = page(t);
    return s.nodes.filter((n) => n.tag === 'th').map((n) => n.role);
  };
  assert.deepEqual(role('<tr><th scope="row">Q1</th><td>1</td></tr>'), ['rowheader']);
  assert.deepEqual(role('<tr><th scope="col">Q1</th><td>1</td></tr>'), ['columnheader']);
  assert.deepEqual(role('<tr><th>Q1</th><td>1</td></tr>'), ['rowheader']);
  assert.deepEqual(role('<tr><td></td><th>Q1</th><th>Q2</th></tr>'), ['columnheader', 'columnheader']);
  assert.deepEqual(role('<tr><th>Name</th><td>Actions</td></tr>', true), ['columnheader']);
});

test('a Column by its title, whatever draws it; every Cell of one; what sorts and filters it', () => {
  const s = page(
    table([
      [
        '<th id="h1">Quarter <input id="f" data-pb-box="50,4,20,16" aria-label="Only"></th>',
        '<th id="h2" aria-sort="none"><button id="s" data-pb-box="82,4,40,16">Price</button></th>',
        '<th id="h3"><span data-pb-box="162,4,40,16">Days</span> <button id="d" data-pb-box="210,4,20,16" aria-label="Sort by days">v</button></th>',
      ],
      ['<th id="q1">Q1</th>', '<td id="p1">10</td>', '<td id="d1">31</td>'],
      ['<th id="q2">Q2</th>', '<td id="p2">20</td>', '<td id="d2">30</td>'],
    ]),
  );
  assert.deepEqual(ids(s, 'every "Price" Column'), ['p1', 'p2']);
  assert.deepEqual(ids(s, 'every "Days" Column'), ['d1', 'd2']);
  assert.deepEqual(ids(s, 'every Cell of the "Price" Column'), ['p1', 'p2']);
  assert.deepEqual(ids(s, 'every Cell in the "Price" Column'), ['p1', 'p2']);
  assert.deepEqual(ids(s, 'the "Q1" Row Header'), ['q1']);
  assert.deepEqual(ids(s, 'the "Q1" Column Header'), []);
  // The one with a button of its own is that button, else the title's cell.
  assert.deepEqual(ids(s, 'the "Price" Sort Control'), ['h2']);
  assert.deepEqual(ids(s, 'the "Days" Sort Control'), ['d']);
  assert.deepEqual(ids(s, 'every "Quarter" Sort Control'), []);
  assert.deepEqual(ids(s, 'the "Quarter" Header Filter'), ['f']);
  assert.deepEqual(ids(s, 'every "Price" Header Filter'), []);
});

test('a table says itself which column a cell is of, where a column and the titles stay as the rest scrolls', () => {
  // The table of the test above scrolled 80 to the right and 24 down: the titles and the first column stay.
  const box = (x: number, y: number) => `data-pb-box="${x},${y},81,25"`;
  const rows = [1, 2, 3].map((r) => {
    const y = r * 24 - 24;
    return `<tr ${box(-80, y)}><td id="n${r}" ${box(0, y)}>Ada ${r}</td><td id="t${r}" ${box(0, y)}>Rome ${r}</td><td id="a${r}" ${box(80, y)}>${r}</td></tr>`;
  });
  const head = `<th ${box(0, 0)}>Name</th><th id="town" ${box(0, 0)}>Town</th><th ${box(80, 0)}>Age</th>`;
  const s = page(
    `<table><thead><tr ${box(-80, 0)}>${head}</tr></thead><tbody>${rows.join('')}</tbody></table>`,
  );
  assert.deepEqual(ids(s, 'every "Name" Cell'), ['n1', 'n2', 'n3']);
  assert.deepEqual(ids(s, 'every "Town" Cell'), ['t1', 't2', 't3']);
  assert.deepEqual(ids(s, 'the 2nd "Town" Cell'), ['t2']);
  assert.deepEqual(ids(s, 'the "Town" Cell in the 3rd Row'), ['t2']);
  assert.deepEqual(ids(s, 'every "Age" Column'), ['a1', 'a2', 'a3']);
  assert.deepEqual(ids(s, 'the Column Header of the 2nd "Town" Cell'), ['town']);
});

test('cells over several columns and rows, and a grid that numbers its columns, are counted as the table has them', () => {
  // Nothing is drawn where its title is, so only the table's own count can tell.
  const at = (id: string, more = '', tag = 'td') =>
    `<${tag} id="${id}" ${more} data-pb-box="0,0,40,20">${id}</${tag}>`;
  const spans =
    page(`<table><tr>${at('Name', 'rowspan="2"', 'th')}${at('Place', 'colspan="2"', 'th')}${at('Age', 'rowspan="2"', 'th')}</tr>
    <tr>${at('Town', '', 'th')}${at('Street', '', 'th')}</tr>
    <tr>${at('n1', 'rowspan="2"')}${at('t1')}${at('s1')}${at('a1')}</tr><tr>${at('t2')}${at('s2')}${at('a2')}</tr>
    <tr>${at('n3')}${at('both', 'colspan="2"')}${at('a3')}</tr><tr>${at('opened', 'colspan="4"')}</tr><tr>${at('none', 'colspan="100"')}</tr></table>`);
  // The title of a cell is the one right over it, not that of the group its column is in.
  assert.deepEqual(ids(spans, 'the Column Header of the 2nd "Town" Cell'), ['Town']);
  assert.deepEqual(ids(spans, 'the Column Header of the 1st "Name" Cell'), ['Name']);
  assert.deepEqual(ids(spans, 'every Column Header of the Cell containing "both"'), ['Town', 'Street']);
  const under = (s: Snapshot, title: string) => ids(s, `every "${title}" Cell`);
  // A cell over all the columns is of none of them.
  assert.deepEqual(under(spans, 'Name'), ['n1', 'n3']);
  assert.deepEqual(under(spans, 'Town'), ['t1', 't2', 'both']);
  assert.deepEqual(under(spans, 'Street'), ['s1', 's2', 'both']);
  assert.deepEqual(under(spans, 'Place'), ['t1', 's1', 't2', 's2', 'both']);
  assert.deepEqual(under(spans, 'Age'), ['a1', 'a2', 'a3']);
  // The columns that stay stand in a part of their own, and those out of sight are left out.
  const cell = (id: string, k: number, role = 'gridcell') =>
    at(id, `role="${role}" aria-colindex="${k}"`, 'div');
  const row = (cells: string) => `<div role="row">${cells}</div>`;
  const grid =
    page(`<div role="grid"><div>${row(cell('Name', 1, 'columnheader'))}</div><div>${row(cell('Town', 4, 'columnheader') + cell('Age', 5, 'columnheader'))}</div>
    <div>${row(cell('n1', 1))}${row(cell('n2', 1))}</div><div>${row(cell('t1', 4) + cell('a1', 5))}${row(cell('t2', 4) + cell('a2', 5))}</div></div>`);
  assert.deepEqual(under(grid, 'Name'), ['n1', 'n2']);
  assert.deepEqual(under(grid, 'Town'), ['t1', 't2']);
  assert.deepEqual(under(grid, 'Age'), ['a1', 'a2']);
});

test("a table in another's cell keeps its own columns, and titles in a table of their own are over the one with the rows", () => {
  const at = (tag: string, id: string, x: number, y: number, holds = id) =>
    `<${tag} id="${id}" data-pb-box="${x},${y},80,20">${holds}</${tag}>`;
  const inner = `<table><tr>${at('th', 'Item', 80, 20)}${at('th', 'Qty', 160, 20)}</tr><tr>${at('td', 'i0', 80, 40)}${at('td', 'q0', 160, 40)}</tr></table>`;
  const nested = page(
    `<table><tr>${at('th', 'Order', 0, 0)}${at('th', 'Lines', 80, 0)}</tr><tr>${at('td', 'o0', 0, 20)}${at('td', 'l0', 80, 20, inner)}</tr></table>`,
  );
  assert.deepEqual(ids(nested, 'every "Order" Cell'), ['o0']);
  assert.deepEqual(ids(nested, 'every "Lines" Cell'), ['l0']);
  assert.deepEqual(ids(nested, 'every "Item" Cell'), ['i0']);
  assert.deepEqual(ids(nested, 'every "Qty" Cell'), ['q0']);
  // The rows scrolled down under the titles, which stay: the first is behind them now.
  const row = (tag: string, ids: string[], y: number) =>
    `<tr data-pb-box="0,${y},160,20">${ids.map((id, i) => at(tag, id, i * 80, y)).join('')}</tr>`;
  const rows = (more = '') =>
    `<div><table><tbody>${row('td', ['i1', 'q1'], 0)}${row('td', ['i2', 'q2'], 20)}${row('td', ['i3', 'q3'], 40)}</tbody></table></div>${more}`;
  const head = `<div><table><thead>${row('th', ['Item', 'Qty'], 20)}</thead></table></div>`;
  const apart = page(`<div>${head}${rows()}</div>`);
  assert.deepEqual(ids(apart, 'every "Item" Cell'), ['i1', 'i2', 'i3']);
  assert.deepEqual(ids(apart, 'the 1st "Qty" Cell'), ['q1']);
  assert.deepEqual(ids(apart, 'every "i2" Cell'), [], 'called by its title, as any cell under one');
  // So where the table of the rows holds the titles once more at no height, or in the details of a row, and
  // where a table of totals follows.
  const flat = `<thead><tr>${['Item', 'Qty'].map((t, i) => `<th data-pb-box="${i * 80},20,80,0">${t}</th>`).join('')}</tr></thead>`;
  const details = `<tr><td colspan="4" data-pb-box="0,60,160,40"><table><tr>${at('th', 'Lot', 0, 60)}</tr><tr>${at('td', 'l1', 0, 80)}</tr></table></td></tr>`;
  const totals = `<div><table><tfoot>${row('td', ['i9', 'q9'], 60)}</tfoot></table></div>`;
  // The details' own cell is over all the columns, and of none.
  for (const [what, html] of [
    ['its titles at no height', rows().replace('<table>', `<table>${flat}`)],
    ['details', rows().replace('</tbody>', `${details}</tbody>`)],
    ['totals', rows(totals)],
  ])
    assert.deepEqual(ids(page(`<div>${head}${html}</div>`), 'every "Qty" Cell'), ['q1', 'q2', 'q3'], what);
  // Whatever else stands there; not where the columns are not as many.
  const other = '<table><tr><td>x</td><td>y</td></tr></table>';
  assert.deepEqual(ids(page(`<div>${head}${rows(other.repeat(3))}</div>`), 'the 1st "Qty" Cell'), ['q1']);
  assert.deepEqual(
    ids(page(`<div>${head}${rows()}</div>`.replaceAll(/<td id="q.*?<\/td>/g, '')), 'every "Item" Cell'),
    [],
  );
});

test('a head in a table of its own may hold more than its titles, and the rows more than their cells', () => {
  const cell = (tag: string, id: string, i: number, y: number, holds = id) =>
    `<${tag} id="${id}" data-pb-box="${i * 80},${y},80,20">${holds}</${tag}>`;
  const row = (tag: string, cells: string[], y: number) =>
    `<tr data-pb-box="0,${y},160,20">${cells.map((c, i) => cell(tag, c, i, y)).join('')}</tr>`;
  const titles = row('th', ['Item', 'Qty'], 0);
  const undrawn = '<tr data-pb-display="none"><td></td><td></td><td></td><td></td></tr>';
  // The rows begin right under the head, whose last line is at 40.
  const fields = `<tr>${[0, 1].map((i) => cell('td', `f${i}`, i, 20, `<input id="by${i}" data-pb-box="${i * 80},20,60,20">`)).join('')}</tr>`;
  const body = (y: number) =>
    [0, 1, 2].map((n) => row('td', [`i${n + 1}`, `q${n + 1}`], y + n * 20)).join('');
  const grid = (
    head: string,
    rows = `<table><tbody>${body(head === titles + fields ? 40 : 20)}</tbody></table>`,
  ) =>
    page(
      `<div data-pb-box="0,0,200,120"><div><table><thead>${head}</thead></table></div><div>${rows}</div></div>`,
    );
  // The titles once more, behind the head: all but a line of a pixel of them is over the box of the rows.
  const again = ['Item', 'Qty']
    .map((t, i) => `<th id="again${i}" data-pb-box="${i * 80},1,80,20">${t}</th>`)
    .join('');
  const behind = `<div data-pb-box="0,20,200,60" data-pb-ov="auto" data-pb-scroll="0,0,160,80,160,60"><table><thead><tr>${again}</tr></thead><tbody>${body(21)}</tbody></table></div>`;
  const grids: Record<string, Snapshot> = {
    'one more title with no words, over the scrollbar': grid(
      titles.replace('</tr>', `${cell('th', 'bar', 2, 0, '')}</tr>`),
    ),
    'fields to filter by': grid(titles + fields),
    'a row that is not drawn': grid(titles + undrawn, `<table><tbody>${body(20)}${undrawn}</tbody></table>`),
    'the table of the rows in an element that says it is a grid': grid(
      titles,
      `<div role="grid"><table role="presentation"><tbody>${body(20)}</tbody></table></div>`,
    ),
    'its titles once more behind it': grid(titles, behind),
  };
  for (const [what, s] of Object.entries(grids)) {
    assert.deepEqual(ids(s, 'every "Qty" Cell'), ['q1', 'q2', 'q3'], what);
    assert.deepEqual(ids(s, 'every "q2" Cell'), [], `${what}: called by its title`);
    assert.deepEqual(ids(s, 'every Column Header of the Cell containing "q2"'), ['Qty'], what);
    assert.deepEqual(ids(s, 'every "Qty" Column Header'), ['Qty'], what);
  }
  // What a column is filtered by is under its title.
  assert.deepEqual(ids(grids['fields to filter by']!, 'the "Qty" Header Filter'), ['by1']);
  assert.deepEqual(ids(grids['fields to filter by']!, 'the "Qty" Textbox'), ['by1']);
  // One more title that says something is one of another table's, and so are other titles in the rows'.
  assert.deepEqual(
    ids(grid(titles.replace('</tr>', `${cell('th', 'More', 2, 0)}</tr>`)), 'every "Qty" Cell'),
    [],
  );
  assert.deepEqual(ids(grid(titles, behind.replace('>Item<', '>Lot<')), 'every "Item" Cell'), []);
  // Outside a `thead`, one row of fields that stands with the titles filters by them (DevExtreme).
  const inOne = (more = '') => {
    const s = grid('', `<table><tbody>${body(40)}</tbody></table>`);
    const html = s.file.html.replace('<thead></thead>', `<tbody>${titles}${fields}${more}</tbody>`);
    return ids(page(html), 'every "Qty" Cell');
  };
  assert.deepEqual(inOne(), ['q1', 'q2', 'q3']);
  assert.deepEqual(inOne(fields.replaceAll('"f', '"g')), ['f1', 'g1'], 'two rows of them are typed into');
});

test('a table whose cells hold only fields has rows of its own, and one further down or beside it is another', () => {
  /** A table with titles, drawn from `y`: its rows by their names, a field in each other cell. */
  const table = (name: string, y: number, { part = true, rows = 2, x = 0, who = '' } = {}) => {
    const at = (i: number, r: number) => `data-pb-box="${x + i * 80},${y + r * 20},80,20"`;
    const field = (id: string) => `<input id="${id}">`;
    const first = (r: number) =>
      who ? `<th scope="row" ${at(0, r)}>Ada</th>` : `<td ${at(0, r)}>${field(`w${name}${r}`)}</td>`;
    const [head, body] = part ? ['thead', 'tbody'] : ['tbody', ''];
    const row = (r: number) =>
      `<tr>${first(r)}<td id="${name}${r}" ${at(1, r)}>${field(`f${name}${r}`)}</td></tr>`;
    const typed = Array.from({ length: rows }, (_, r) => row(r + 1)).join('');
    return `<table aria-label="${name}"><${head}><tr><th ${at(0, 0)}>Who</th><th ${at(1, 0)}>Read</th></tr>${body ? `</${head}><${body}>${typed}</${body}>` : `${typed}</${head}>`}</table>`;
  };
  const sums = (y: number, x = 0) =>
    `<table><tr><td data-pb-box="${x},${y},80,20">Sum</td><td id="sum" data-pb-box="${x + 80},${y},80,20">3</td></tr></table>`;
  const read = (html: string) => ids(page(`<div>${html}</div>`), 'every "Read" Cell');
  // Two of them, one under the other: with a heading between, and with nothing.
  for (const y of [100, 60])
    for (const who of ['', 'names'])
      assert.deepEqual(
        read(table('A', 0, { who }) + table('B', y, { who })),
        ['A1', 'A2', 'B1', 'B2'],
        `${y} ${who}`,
      );
  // One whose lines are typed over a table of sums with no titles, right under it.
  assert.deepEqual(read(table('A', 0) + sums(60)), ['A1', 'A2']);
  assert.deepEqual(read(table('A', 0, { part: false }) + sums(60)), ['A1', 'A2']);
  assert.deepEqual(read(table('A', 0, { part: false, rows: 1 }) + sums(40)), ['A1']);
  const boxed = `<div>${table('A', 0, { rows: 1 })}</div><div>${sums(40)}</div>`;
  assert.deepEqual(read(boxed), ['A1'], 'in a box of its own, but typed in a part of their own too');
  // Titles with no rows are over none of a table further down, nor of one beside them.
  const none = table('A', 0, { rows: 0 });
  assert.deepEqual(read(none + sums(60)), []);
  assert.deepEqual(read(none + sums(0, 200)), []);
  assert.deepEqual(read(table('A', 0, { rows: 0, x: 200 }) + sums(0)), []);
  assert.deepEqual(read(none + sums(22)), ['sum'], 'right under them, their rows');
  // Ten pixels are room enough to be another.
  assert.deepEqual(read(none + sums(30)), []);
  assert.deepEqual(read('<table><tr><th></th></tr></table><table></table>'), [], 'one with nothing in it');
});

test('what is typed or left empty in the one line of a table is a row of it, and a head may be filtered from and to', () => {
  const at = (tag: string, id: string, i: number, y: number, holds: string) =>
    `<${tag} id="${id}" data-pb-box="${i * 80},${y},80,20">${holds}</${tag}>`;
  const titles = `<tr>${at('th', 'Item', 0, 0, 'Item')}${at('th', 'Qty', 1, 0, 'Qty')}</tr>`;
  const field = (id: string) => `<input id="${id}">`;
  const sums = (y: number) =>
    `<table><tr>${at('td', 's0', 0, y, 'Sum')}${at('td', 'sum', 1, y, '3')}</tr></table>`;
  const read = (table: string) => ids(page(`<div>${table}</div>`), 'every "Qty" Cell');
  const order = (line: string) =>
    `<div><table><tbody>${titles}<tr>${line}</tr></tbody></table></div>${sums(40)}`;
  assert.deepEqual(
    read(order(at('td', 'i0', 0, 20, field('item')) + at('td', 'q0', 1, 20, `${field('qty')} pcs`))),
    ['q0'],
    'with words beside the field',
  );
  assert.deepEqual(
    read(order(at('td', 'i0', 0, 20, '') + at('td', 'q0', 1, 20, ''))),
    ['q0'],
    'a line left empty',
  );
  const filters = [20, 40]
    .map((y) => `<tr>${[0, 1].map((i) => at('td', `f${i}${y}`, i, y, field(`by${i}${y}`))).join('')}</tr>`)
    .join('');
  assert.deepEqual(
    read(`<div><table><thead>${titles}${filters}</thead></table></div><div>${sums(60)}</div>`),
    ['sum'],
    'two rows of fields in the head',
  );
});

test('the tables of a page are looked through once, however many there are', () => {
  const at = (y: number) => `data-pb-box="0,${y},80,20"`;
  const one = `<div><table><tr><th ${at(0)}>Who</th></tr></table></div>`;
  const last = `<table><tr><th id="who" ${at(40)}>Who</th></tr><tr><td ${at(60)}>Ada</td></tr></table>`;
  const s = page(`<main>${one.repeat(50)}${last}</main>`);
  const main = s.doc.querySelector('main')!;
  const all = main.querySelectorAll.bind(main);
  let looked = 0;
  main.querySelectorAll = ((q: string) => {
    if (q.startsWith('table')) looked++;
    return all(q);
  }) as typeof main.querySelectorAll;
  assert.deepEqual(ids(s, 'every Column Header of the Cell containing "Ada"'), ['who']);
  assert.ok(looked < 10, `looked through ${looked} times`);
});

test('the Column Header of a cell is one of its own table', () => {
  const at = (tag: string, id: string, x: number, y: number) =>
    `<${tag} id="${id}" data-pb-box="${x},${y},80,20">${id}</${tag}>`;
  const table = (cells: string[][], y: number) =>
    `<table>${cells.map((r, i) => `<tr>${r.map((c, k) => at(i ? 'td' : 'th', c, k * 80, y + i * 20)).join('')}</tr>`).join('')}</table>`;
  const prices = table(
    [
      ['Item', 'Price'],
      ['Tea', '3'],
    ],
    0,
  );
  const towns = table(
    [
      ['Who', 'Town'],
      ['Ada', 'Rome'],
    ],
    60,
  );
  const s = page(prices + towns);
  assert.deepEqual(ids(s, 'every Column Header of the Cell containing "Rome"'), ['Town']);
  assert.deepEqual(ids(s, 'every Column Header of the Cell containing "Tea"'), ['Item']);
});

test('a title that its box cuts off comes with its rows as they scroll, and a row that only measures holds none', () => {
  const at = (tag: string, id: string, x: number, y: number) =>
    `<${tag} id="${id}" data-pb-box="${x},${y},80,20">${id}</${tag}>`;
  /** Four columns of 80 in a box of 160, scrolled by `x`; the head stands at `head`. */
  const grid = (x: number, head = x, rowsBox = `data-pb-ov="auto" data-pb-scroll="${x},0,320,60,160,40"`) => {
    const row = (tag: string, cells: string[], y: number, by: number) =>
      `<tr>${cells.map((c, i) => at(tag, c, i * 80 - by, y)).join('')}</tr>`;
    const measure = `<tr aria-hidden="true">${'<th><div>&nbsp;</div></th>'.repeat(4)}</tr>`;
    return page(`<div data-pb-box="0,0,160,60">
      <div data-pb-box="0,0,160,20" data-pb-ov="hidden"><table id="head" data-pb-box="${-head},0,320,20"><thead>${row('th', ['A', 'B', 'C', 'D'], 0, head)}</thead></table></div>
      <div id="body" data-pb-box="0,20,160,40" ${rowsBox}><table data-pb-box="${-x},20,320,60"><tbody>${measure}${[
        1, 2, 3,
      ]
        .map((n) =>
          row(
            'td',
            ['a', 'b', 'c', 'd'].map((c) => c + n),
            n * 20,
            x,
          ),
        )
        .join('')}</tbody></table></div></div>`);
  };
  for (const x of [0, 80, 160])
    for (const c of ['A', 'B', 'C', 'D'])
      assert.deepEqual(
        ids(grid(x), `every "${c}" Cell`),
        [1, 2, 3].map((n) => c.toLowerCase() + n),
        `${c}, scrolled by ${x}`,
      );
  // What brings it into sight is the wheel over its rows.
  const s = grid(0);
  const title = s.byEl.get(s.doc.querySelector('#D')!)!;
  const { ref } = s.byEl.get(s.doc.querySelector('#body')!)!;
  assert.equal(title.level, 'reachable');
  assert.deepEqual(title.reveal, [{ action: 'scroll', target: ref, dx: 160, dy: 0 }]);
  // Not where the head stands elsewhere than its rows, nor where these go no way either.
  const level = (g: Snapshot, id: string) => g.byEl.get(g.doc.querySelector(`#${id}`)!)!.level;
  assert.equal(level(grid(80), 'C'), 'visible');
  // At the end of their way the last title may be cut at its edge: a head is a little wider than its rows.
  assert.equal(level(grid(0, -2), 'D'), 'reachable');
  assert.equal(level(grid(80, 0), 'C'), 'hidden');
  assert.equal(level(grid(0, 0, 'data-pb-ov="hidden"'), 'D'), 'hidden');
  // A press goes to the middle of a title that is cut at the edge, where it stands; where that is cut off its
  // rows are scrolled for it first, and for a field wherever it is cut.
  const cut = (x: number, id: string, field = false) => {
    const { file } = grid(x);
    const html = field
      ? file.html.replace(
          `>${id}<`,
          `><input id="by" ${`data-pb-box="${'ABCD'.indexOf(id) * 80 - x},0,80,20"`}><`,
        )
      : file.html;
    const s = page(html);
    const n = s.byEl.get(s.doc.querySelector(field ? '#by' : `#${id}`)!)!;
    return [n.level, n.spot ?? n.reveal?.map((r) => r.dx)];
  };
  assert.deepEqual(cut(20, 'A'), ['visible', { x: 40, y: 10 }]);
  assert.deepEqual(cut(60, 'A'), ['reachable', [-60]]);
  assert.deepEqual(cut(60, 'C'), ['visible', { x: 40, y: 10 }]);
  assert.deepEqual(cut(20, 'C'), ['reachable', [100]]);
  assert.deepEqual(cut(0, 'A'), ['visible', undefined]);
  assert.equal(level(grid(160), 'head'), 'visible', 'all of the head, which is wider than its box');
  assert.deepEqual(cut(20, 'A', true), ['reachable', [-20]]);
  // With something else in the title a press goes to its words, and these are what has to show; one wider than
  // its box is pressed where it shows.
  const pressed = (x: number, id: string, more: string, wider = 0) => {
    const html = grid(x).file.html;
    const box = `${'ABCD'.indexOf(id) * 80 - x},0,80,20`;
    const own = `<th id="${id}" data-pb-box="${box}"`;
    assert.ok(html.includes(own));
    const wide = `<th id="${id}" data-pb-box="${box.replace(',80,20', `,${80 + wider},20`)}"`;
    const n = ((s) => s.byEl.get(s.doc.querySelector(`#${id}`)!)!)(
      page(html.replace(own, `${wide} ${more}`)),
    );
    return [n.level, n.spot, n.reveal?.map((r) => r.dx)];
  };
  const words = 'data-pb-spot="10,10"';
  assert.deepEqual(pressed(20, 'A', words), ['reachable', { x: 10, y: 10 }, [-20]]);
  assert.deepEqual(pressed(5, 'A', words), ['visible', { x: 10, y: 10 }, undefined]);
  assert.deepEqual(pressed(60, 'C', words), ['visible', { x: 10, y: 10 }, undefined]);
  assert.deepEqual(pressed(20, 'A', '', 120), ['visible', { x: 100, y: 10 }, undefined]);
  assert.deepEqual(pressed(120, 'A', '', 120), ['visible', { x: 160, y: 10 }, undefined]);
  assert.deepEqual(pressed(120, 'A', words, 120), ['reachable', { x: 10, y: 10 }, [-120]]);
});

test('a Header Row is one that holds a title of a column, not one whose title is its own', () => {
  const rows = (html: string) => ids(page(`<table>${html}</table>`), 'every Header Row');
  const body = '<tr id="b"><th>North</th><td>1</td><td>2</td></tr>';
  assert.deepEqual(rows(`<tr id="h"><td>&nbsp;</td><th>Q1</th><th>Q2</th></tr>${body}`), ['h']);
  assert.deepEqual(rows(`<thead><tr id="h"><th>Name</th><td>Q1</td></tr></thead>${body}`), ['h']);
  assert.deepEqual(
    ids(
      page('<div role="row" id="h"><span role="columnheader">A</span></div><div role="row" id="r">x</div>'),
      'every Header Row',
    ),
    ['h'],
  );
});

test('beside a thing is on its row, over or under it in its column, where cells share a border', () => {
  const s = page(
    table([
      ['<td id="a1">Ada</td>', '<td id="a2">1</td>', '<td id="a3">x</td>'],
      ['<td id="b1">Bo</td>', '<td id="b2">2</td>', '<td id="b3">y</td>'],
      ['<td id="c1">Cy</td>', '<td id="c2">3</td>', '<td id="c3">z</td>'],
    ]),
  );
  assert.deepEqual(ids(s, 'every Cell left of the "2" Text'), ['b1']);
  assert.deepEqual(ids(s, 'every Cell right of the "2" Text'), ['b3']);
  assert.deepEqual(ids(s, 'every Cell above the "2" Text'), ['a2']);
  assert.deepEqual(ids(s, 'every Cell below the "2" Text'), ['c2']);
});

test('a Dropdown Selection is called by its Dropdown, and reads as what is chosen', () => {
  const s = page(
    '<label for="s1">Speed</label><select id="s1"><option>Slow</option><option id="fast" selected>Fast</option></select>' +
      '<label for="s2">Colour</label><select id="s2"><option>Red</option><option id="blue" selected>Blue</option></select>',
  );
  assert.deepEqual(ids(s, 'the "Speed" Dropdown Selection'), ['fast']);
  assert.deepEqual(ids(s, 'the "Colour" Dropdown Selection'), ['blue']);
  assert.deepEqual(ids(s, 'the Dropdown Selection containing "Fas"'), ['fast']);
  assert.throws(
    () => registerCategory('Pick', { css: '.p', namedBy: 'Gizmo' }),
    /"Gizmo" is no element type/,
  );
  registerCategory('Pick', { css: '.p', namedBy: 'Dropdown' });
  try {
    assert.equal(getCategory('Pick')?.namedBy, 'Dropdown');
    assert.throws(() => registerCategory('Pick', { css: '.p', namedBy: 'Pick' }), /is called by this one/);
  } finally {
    unregisterCategory('Pick');
  }
});

test('an icon is called by the name its library gives it, and an icon font by its word', () => {
  const s = page(
    '<button id="t"><i class="bi bi-truck-fill"></i></button><button id="r"><span class="material-icons">rocket</span></button>' +
      '<button id="w">Truck</button><i id="i" class="fa-solid fa-truck"></i>',
  );
  assert.deepEqual(ids(s, 'the "truck" Icon Button'), ['t']);
  assert.deepEqual(ids(s, 'the "rocket" Icon Button'), ['r']);
  assert.deepEqual(ids(s, 'every "lorry" Icon Button'), []);
  assert.deepEqual(ids(s, 'every Icon Button'), ['t', 'r']);
  assert.ok(ids(s, 'every "truck" Icon').includes('i'));
});

test('an icon shows the severity its library names, on it and in a message', () => {
  const s = page(
    '<i id="w" class="bi bi-exclamation-triangle"></i><i id="e" class="mdi mdi-alert-circle"></i>' +
      '<i id="o" class="fa-solid fa-circle-check"></i><i id="n" class="bi bi-info-circle"></i><i id="t" class="bi bi-truck"></i>' +
      '<span id="f" class="material-icons">report_problem</span><div id="m"><i class="bi bi-exclamation-triangle"></i> Late</div>',
  );
  const of = (id: string) => severityOf(s.doc.getElementById(id)!);
  assert.deepEqual(['w', 'e', 'o', 'n', 't', 'f', 'm'].map(of), [
    'warning',
    'error',
    'success',
    'info',
    undefined,
    'warning',
    'warning',
  ]);
  assert.deepEqual(ids(s, 'every Success Icon'), ['o']);
});

test('a message is as severe as its letters say, else as its ground does', () => {
  const says = (fg: string, bg: string) =>
    severityOf(
      page(
        `<div id="m" role="status" data-pb-fg="${fg}" data-pb-bg="${bg}">Payment</div>`,
      ).doc.getElementById('m')!,
    );
  const card = '23,37,84';
  assert.deepEqual(
    [says('248,113,113', card), says('251,191,36', card), says('74,222,128', card)],
    ['error', 'warning', 'success'],
  );
  assert.deepEqual([says('255,255,255', '185,28,28'), says('255,255,255', card)], ['error', 'info']);
});

test('the words right in a place are a Text in it, and no other thing is in itself', () => {
  const s = page(
    '<div id="a" role="alert">Card declined</div><ul id="l"><li id="i1">Apples</li><li id="i2">Pears <b id="b">ripe</b></li></ul>' +
      '<table><tr id="r"><td id="c">Ada</td><td>Paid</td></tr></table>',
  );
  assert.deepEqual(ids(s, 'the "Card declined" Text in the Alert'), ['a']);
  assert.deepEqual(ids(s, 'the Alert >> the "Card declined" Text'), ['a']);
  assert.deepEqual(ids(s, 'the Alert >> (the "Card declined" Text AND NOT the "Paid" Text)'), ['a']);
  assert.deepEqual(ids(s, 'the Text of the 1st Item'), ['i1']);
  assert.deepEqual(ids(s, 'the "Ada" Text in the "Ada" Cell'), ['c']);
  // Each with words right in it, where nothing is asked of them; the item itself says what no part of it says alone.
  assert.deepEqual(ids(s, 'every Text in the 2nd Item'), ['i2', 'b']);
  assert.deepEqual(ids(s, 'the "Pears ripe" Text in the 2nd Item'), ['i2']);
  assert.deepEqual(ids(s, 'the Item containing the "Apples" Text'), ['i1']);
  assert.deepEqual(ids(s, 'the Row containing the "Ada" Text'), ['r']);
  // Only words are in what says them.
  assert.deepEqual(ids(s, 'every Item in the 1st Item'), []);
  assert.deepEqual(ids(s, 'the Alert >> every Alert'), []);
  assert.deepEqual(ids(s, 'the Alert >> NOT the "Paid" Text'), []);
  assert.deepEqual(ids(s, 'the Alert >> NOT the "Paid" Text OR the "Lost" Text'), []);
  assert.deepEqual(ids(s, 'the Text containing the "ripe" Text'), ['i2']);
});

test("what a project's own rule finds is of its type, the page itself too; no shipped type's rule finds the page", () => {
  const holds = '<h2 id="h">Two</h2><button id="b">Go</button>';
  const on = 'id="it" class="dark loading toast-open"';
  const places = [
    `<html ${on}><body>${holds}</body></html>`,
    `<html><body ${on}>${holds}</body></html>`,
    `<html><body><div ${on}>${holds}</div></body></html>`,
  ];
  const pages = places.map(page);
  const asked = ['every Night', 'the Night containing "Two"', 'the Button in the Night', 'the 2nd Night'];
  const found: [rule: Partial<Category>, thePage: boolean][] = [
    [{ css: '.dark' }, true],
    [{ query: 'css=.dark' }, true],
    [{ css: '.dark', innermost: true }, true],
    [{ css: '.loading' }, true],
    [{ variants: [{ usual: 'Toast' }, { css: '.dark' }] }, true],
    [{ variants: [{ name: 'by its class', variants: [{ css: '.dark', keep: 'css=.loading' }] }] }, true],
    // What PlayBlocks ships it finds as PlayBlocks does, by a reference, or by the rule of a copy.
    [{ variants: [{ usual: 'Toast' }, { css: '.light' }] }, false],
    [{ variants: [{ ref: 'toast' }] }, false],
    [{ variants: [{ usual: 'Toast' }, { variants: [{ css: '.dark' }], keep: 'css=.light' }] }, false],
    [{ ...(shippedType('Toast') as Partial<Category>), aliases: ['Message'] }, false],
  ];
  for (const [rule, thePage] of found) {
    const said = JSON.stringify(rule).slice(0, 80);
    const inBoth: [string, () => void, () => void][] = [
      ['project', () => registerCategory('Night', rule), () => unregisterCategory('Night')],
      [
        'profile',
        () => setProfileTypes([{ name: 'Night', def: rule, from: 'it' }]),
        () => setProfileTypes([]),
      ],
    ];
    for (const [whose, give, take] of inBoth) {
      give();
      try {
        const [root, body, box] = pages.map((s) => asked.map((q) => ids(s, q)));
        assert.deepEqual(box, [['it'], ['it'], ['b'], []], `${whose}: ${said}`);
        assert.deepEqual(
          [root, body],
          thePage
            ? [box, box]
            : [
                [[], [], [], []],
                [[], [], [], []],
              ],
          `${whose}: ${said}`,
        );
      } finally {
        take();
      }
    }
  }
  // Built on the Page, or on another type of the project's own, it is the page where that one is.
  registerCategory('Dusk', { css: '.dark' });
  try {
    for (const [on, at] of [
      [{ usual: 'Page' }, [[], ['it'], []]],
      [{ ref: 'page' }, [[], ['it'], []]],
      [{ ref: 'dusk' }, [['it'], ['it'], ['it']]],
    ] as const) {
      registerCategory('Night', { variants: [{ ...on, keep: 'css=.dark' }] });
      const got = pages.map((s) => ids(s, 'every Night'));
      assert.deepEqual(got, at, JSON.stringify(on));
    }
  } finally {
    for (const type of ['Night', 'Dusk']) unregisterCategory(type);
  }
  // Words lead to it no more than its class does.
  for (const asked of ['every Toast', 'every Loading', 'the "Two" Toast', 'every Toast containing "Two"'])
    assert.deepEqual(
      pages.map((s) => ids(s, asked)),
      [[], [], ['it']],
      asked,
    );
});

test('words right on the page are a Text, and a page with none is no Text', () => {
  assert.deepEqual(ids(page('Database error <a href="#">Back</a>'), 'the "Database error Back" Text'), [
    'body',
  ]);
  assert.deepEqual(ids(page('<p>Two</p><p>parts</p>'), 'the "Two parts" Text'), []);
});

test('of a box and the one section that fills it, the section is the one found', () => {
  const section = '<section id="s"><h2>Pears</h2><p>One</p><button>OK</button></section>';
  const card = '<div id="c"><h2>Pears</h2><button>OK</button></div>';
  const cases: [html: string, named: string[], holding: string[], all?: string[]][] = [
    [`<main id="m">${section}</main>`, ['s'], ['s'], ['s']],
    [`<main id="m"><div id="d">${section}</div></main>`, ['s'], ['s'], ['s']],
    [`<div id="d">${section}</div>`, ['s'], ['s']],
    [`<main id="m">${card}</main>`, ['c'], ['c'], ['c']],
    [`<div id="d">${card}</div>`, ['c'], ['c']],
    ['<form id="f"><fieldset id="s"><legend>Pears</legend><input></fieldset></form>', ['s'], ['s'], ['s']],
    // With more than one thing in it the box is a section of its own, and the main part is meant last.
    [`<main id="m"><p>Hello</p>${section}</main>`, ['s'], ['s'], ['m']],
    [`<main id="m"><p>Hello</p><form id="f"><h2>Pears</h2><input></form></main>`, ['f'], ['f'], ['f']],
    ['<main id="m"><h2>Pears</h2><p>One</p><button>OK</button></main>', ['m'], ['m'], ['m']],
    // One with a label of its own is what the label says.
    ['<section id="a" aria-label="Pears"><form id="f"><p>One</p><input></form></section>', ['a'], ['a']],
    // As they stand on the page, whichever way each is told.
    [`${card}<section id="s" aria-label="Pears"><p>Pears</p></section>`, ['c', 's'], ['c', 's']],
    // What nobody sees is nothing in it.
    [`<main id="m">${section}<div hidden>More</div></main>`, ['s'], ['s'], ['s']],
  ];
  for (const [html, named, holding, all] of cases) {
    const s = page(html);
    assert.deepEqual(ids(s, 'every "Pears" Section'), named, html);
    assert.deepEqual(ids(s, 'every Section containing "Pears"'), holding, html);
    if (all) assert.deepEqual(ids(s, 'every Section'), all, html);
  }
});

test('a menu is not called by its first link', () => {
  const links = (tag: string, ...names: string[]) =>
    names.map((n) => `<${tag}>${n}</${tag.split(' ')[0]}>`).join('');
  const shop = (menu: string) =>
    page(`${menu}<main><section id="s"><h2>Pears</h2><p>One</p></section></main>`);
  for (const nav of ['nav id="n"', 'nav id="n" aria-label="Pages"'])
    for (const link of ['a href="#"', 'button', 'span role="link"'])
      assert.deepEqual(
        ids(shop(`<${nav}>${links(link, 'Pears', 'Plums')}</nav>`), 'every "Pears" Section'),
        ['s'],
        `${nav} ${link}`,
      );
  // A text or a heading in front of its links calls it, a heading that is a link too.
  for (const head of ['<p>Fruit</p>', '<h3><a href="#">Fruit</a></h3>'])
    assert.deepEqual(ids(shop(`<nav id="n">${head}${links('a', 'Pears')}</nav>`), 'every "Fruit" Section'), [
      'n',
    ]);
});

test('of a box and a section with a heading in it, the words mean the section they head or stand in', () => {
  const section = (id: string, head: string, more = 'One') =>
    `<section id="${id}"><h2>${head}</h2><p>${more}</p><button>OK</button></section>`;
  const boxes = {
    main: (x: string) => `<main id="b">${x}</main>`,
    section: (x: string) => `<section id="b">${x}</section>`,
    region: (x: string) => `<section id="b" aria-label="Work">${x}</section>`,
    form: (x: string) => `<form id="b">${x}</form>`,
    aside: (x: string) => `<aside id="b">${x}</aside>`,
    fieldset: (x: string) => `<fieldset id="b"><legend>Work</legend>${x}</fieldset>`,
  };
  for (const [name, box] of Object.entries(boxes)) {
    const holding = (inside: string) =>
      ids(page(box(`<p>Hello</p>${inside}`)), 'every Section containing "Pears"');
    assert.deepEqual(holding(section('s', 'Pears')), ['s'], name);
    assert.deepEqual(holding(section('r', 'Figs') + section('s', 'Fresh Pears')), ['s'], name);
    assert.deepEqual(holding(section('r', 'Figs') + section('s', 'Fruit', 'Pears')), ['s'], name);
    assert.deepEqual(holding(section('r', 'Pears') + section('s', 'Pears')), ['r', 's'], name);
    assert.deepEqual(holding(`<section id="r"><h2>Figs</h2>${section('s', 'Pears')}</section>`), ['s'], name);
    assert.deepEqual(
      holding(`${section('r', 'Figs', 'Pears')}<div>${section('s', 'Pears')}</div>`),
      ['s'],
      name,
    );
  }
  assert.deepEqual(ids(page(section('s', 'Fruit', 'Pears')), 'every Section containing "Pears"'), ['s']);
  // Words of the box's own, beside those of a section in it, are the box's.
  const { form, aside } = boxes;
  for (const box of [form, aside])
    assert.deepEqual(
      ids(
        page(box(`<h2>Pears</h2>${section('s', 'More', 'Pears soon')}`)),
        'every Section containing "Pears"',
      ),
      ['b'],
    );
  assert.deepEqual(ids(page(form(section('s', 'Figs'))), 'every Section containing "Hello"'), []);
});

test('a drop-down whose text box says nothing of it is open as the one arrow in it says', () => {
  const box = (arrow: string, says = '') =>
    page(`<div data-pb-box="0,0,200,30"><div style="opacity: 0" data-pb-box="0,0,1,1"><input id="x" role="combobox" readonly ${says} aria-label="Fruit" data-pb-box="0,0,0,0"></div>
      <span data-pb-box="10,5,60,20">Kiwi</span><div role="button" ${arrow} data-pb-box="170,5,20,20"></div></div>`);
  const states = (s: Snapshot) => {
    const n = s.nodes.find((x) => x.el.id === 'x')!;
    assert.equal(n.list?.chosen, 'Kiwi');
    return n.states.filter((x) => /expanded|collapsed/.test(x));
  };
  const arrow = (open: boolean) => `aria-haspopup="listbox" aria-expanded="${open}"`;
  assert.deepEqual(states(box(arrow(true))), ['expanded']);
  assert.deepEqual(states(box(arrow(false))), ['collapsed']);
  assert.deepEqual(states(box('')), [], 'nothing says');
  assert.deepEqual(states(box(arrow(true), 'aria-expanded="false"')), ['collapsed'], 'the box says itself');
});

test('what a drop-down the page draws shows is one Text, where it is drawn, and is read once', () => {
  const drawn = (words: string, value: string) =>
    page(`<div data-pb-box="0,0,200,30"><div style="opacity: 0" data-pb-box="0,0,1,1"><input id="x" role="combobox" readonly value="${value}" aria-label="Fruit" data-pb-box="0,0,0,0"></div>
      ${words}</div>`);
  const kiwi = drawn('<span id="s" data-pb-box="10,5,60,20">Kiwi</span>', '');
  for (const line of ['every Text containing "Kiwi"', 'every "Kiwi" Text'])
    assert.deepEqual(ids(kiwi, line), ['s'], line);
  assert.equal(pageWords(kiwi).text, 'Kiwi');
  const asks = drawn('<span id="s" class="placeholder" data-pb-box="10,5,60,20">Pick a fruit</span>', '');
  assert.deepEqual(ids(asks, 'every Text containing "Pick a fruit"'), ['s']);
  // One with no text box says itself that it only asks, with a mark or with the very words (Radix, React Aria).
  const alone = (mark: string, words = 'Pick a fruit') =>
    page(
      `<button id="x" role="combobox" ${mark} data-pb-box="0,0,200,30"><span id="s" data-pb-box="10,5,60,20">${words}</span></button>`,
    ).nodes.find((x) => x.el.id === 'x')!.list;
  for (const mark of ['data-placeholder=""', 'data-placeholder="true"', 'data-placeholder="Pick a fruit"'])
    assert.deepEqual([alone(mark)?.chosen, alone(mark)?.prompt], ['', 'Pick a fruit'], mark);
  assert.equal(alone('data-placeholder="Pick a fruit"', 'Kiwi'), undefined);
  assert.equal(alone(''), undefined);
  // Of several, each is a Text, and all of them together are what the drop-down says.
  const chip = (id: string, x: number, words: string) =>
    `<span data-pb-box="${x},5,60,20"><span id="${id}" data-pb-box="${x},5,40,20">${words}</span><i class="remove" data-pb-box="${x + 45},5,10,20"></i></span>`;
  const two = drawn(chip('a', 10, 'Kiwi') + chip('b', 80, 'Plum'), '');
  assert.deepEqual(ids(two, 'every Text containing "Kiwi"'), ['a']);
  assert.deepEqual(ids(two, 'every Text containing "Kiwi, Plum"'), ['x']);
});

test('what a plain list shut shows as chosen is a Text of the list, in every mode', () => {
  const s = page(
    '<select id="s" data-pb-box="0,0,90,20" data-pb-value="Large"><option id="a">Small</option><option id="b" selected>Large</option></select>',
  );
  assert.deepEqual(ids(s, 'the "Large" Text'), ['s']);
  assert.deepEqual(ids(s, 'every Text containing "Large"'), ['s']);
  const full = query(s, 'every Text containing "Large"', { mode: 'full' });
  assert.deepEqual(
    full.map((m) => s.node(m.ref).tag),
    ['select'],
  );
});

test('a place counted from the end is found by every way that counts', () => {
  const s = page(
    `<ul id="l"><li id="a">A <b>1</b></li><li id="b">B <b>1</b> <b>2</b></li><li id="c">C</li></ul>
     <p><button id="x">Go</button><button id="y">Go</button></p><p><button id="z">Go</button><button id="w">Go</button></p>
     <section id="out" aria-label="Out"><input><section id="in" aria-label="In"><input></section></section>`,
  );
  assert.deepEqual(ids(s, 'the last Item'), ['c']);
  assert.deepEqual(ids(s, 'the 2nd from last Item'), ['b']);
  assert.deepEqual(ids(s, 'Item #3 from last'), ['a']);
  assert.deepEqual(ids(s, 'the 4th from last Item'), []);
  assert.deepEqual(ids(s, 'the "Go" Button in the 2nd from last Group'), ['x', 'y']);
  assert.deepEqual(ids(s, 'the "Go" Button in the 3rd from last Group'), []);
  // Of one in another, the innermost that holds as many.
  assert.deepEqual(ids(s, 'the Element with the last Textbox'), ['in']);
  assert.deepEqual(ids(s, 'the Element with the 2nd from last Textbox'), ['out']);
});
