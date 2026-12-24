// The parts of a grid that are no cell of a column, whatever they are marked up as: its totals in a table of
// their own, the fields its columns are filtered by, and one line over all of it (`No data`, a row's details).
// A grid with no rows yet has the same titles, and they are reached as they are over its rows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { query, Snapshot } from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const page = (html: string) =>
  new Snapshot({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html });
const ids = (s: Snapshot, q: string) =>
  query(s, q).map((m) => s.node(m.ref).el.getAttribute('id') ?? s.node(m.ref).tag);

/** A cell 80 wide in the column `i`, `more` columns wider, with what it holds (its id where that is not said). */
const cell = (tag: string, id: string, i: number, y: number, holds = id, attrs = '', more = 0) =>
  `<${tag} id="${id}" ${attrs} data-pb-box="${i * 80},${y},${80 * (more + 1)},20">${holds}</${tag}>`;
const row = (tag: string, cells: string[], y: number) =>
  `<tr>${cells.map((c, i) => cell(tag, c, i, y)).join('')}</tr>`;
const TITLES = ['Who', 'Town', 'Age'];
const titles = row('th', TITLES, 0);
/** Three rows, the first of them at `y`. */
const rowsAt = (y: number) =>
  [1, 2, 3]
    .map((n) =>
      row(
        'td',
        ['w', 't', 'a'].map((c) => c + n),
        y + (n - 1) * 20,
      ),
    )
    .join('');
const rows = rowsAt(40);
const field = (id: string, i: number) => `<input id="${id}" data-pb-box="${i * 80},20,60,20">`;

test('totals marked up as titles stand in a table of their own after the rows', () => {
  const totals = (words: string[]) => `<div><table><thead>${row('th', words, 200)}</thead></table></div>`;
  const grid = (after: string) =>
    page(
      `<div><div><table><thead>${titles}</thead></table></div><div><table><tbody>${rowsAt(20)}</tbody></table></div>${after}</div>`,
    );
  const s = grid(totals(['3', 'sum', '99']));
  assert.deepEqual(ids(s, 'every "Town" Cell'), ['t1', 't2', 't3']);
  assert.deepEqual(ids(s, 'the Column Header of the Cell containing "t2"'), ['Town']);
  // So whatever they say, or what else stands there: the rows are what is drawn right under the titles.
  for (const after of [TITLES, ['3']].map(totals))
    assert.deepEqual(ids(grid(after), 'every "Town" Cell'), ['t1', 't2', 't3']);
  const values = totals(['3', 'sum', '99']).replaceAll('th', 'td');
  assert.deepEqual(ids(grid(values), 'every "Town" Cell'), ['t1', 't2', 't3']);
  // A foot that stands in front of the rows in the page is drawn after them (DataTables).
  const foot = `<tfoot>${row('td', ['x', 'y', 'z'], 80)}</tfoot>`;
  const footed = grid(totals(['3', 'sum', '99'])).file.html.replace('<tbody>', `${foot}<tbody>`);
  assert.deepEqual(ids(page(footed), 'every "Town" Cell'), ['y', 't1', 't2', 't3']);
  // Rows that scroll go on behind the totals, which are no titles of theirs.
  const behind = grid(totals(['3', 'sum', '99']).replaceAll(',200,', ',40,'));
  assert.deepEqual(ids(behind, 'every "Town" Cell'), ['t1', 't2', 't3']);
  assert.deepEqual(ids(behind, 'every "sum" Cell'), []);
  assert.deepEqual(ids(behind, 'every Column Header of the Cell containing "t3"'), ['Town']);
});

test('what a column is filtered by is under its title and no cell or title of it', () => {
  const asRole = (role: string, id: string, i: number, y: number, holds = id) =>
    cell('div', id, i, y, holds, `role="${role}" aria-colindex="${i + 1}"`);
  const line = (cells: string) => `<div role="row">${cells}</div>`;
  const div = page(
    `<div role="grid"><div role="rowgroup"><div>${line(TITLES.map((t, i) => asRole('columnheader', t, i, 0)).join(''))}${line(
      TITLES.map((t, i) => asRole('gridcell', `f${i}`, i, 20, field(`by${t}`, i))).join(''),
    )}</div><div>${[1, 2, 3].map((n) => line(['w', 't', 'a'].map((c, i) => asRole('gridcell', c + n, i, 40 + n * 20)).join(''))).join('')}</div></div></div>`,
  );
  const inTitles = (holds: (t: string, i: number) => string) =>
    page(
      `<table><thead>${titles}<tr>${TITLES.map((t, i) => cell('th', `f${i}`, i, 20, holds(t, i))).join('')}</tr></thead><tbody>${rows}</tbody></table>`,
    );
  const select = (t: string, i: number) =>
    `<select id="by${t}" data-pb-box="${i * 80},20,60,20"><option>All</option><option>Some</option></select>`;
  for (const [what, s] of Object.entries({
    'in a grid by role': div,
    'in a title': inTitles((t, i) => field(`by${t}`, i)),
    'a list to choose from': inTitles(select),
  })) {
    assert.deepEqual(ids(s, 'every "Town" Cell'), ['t1', 't2', 't3'], what);
    assert.deepEqual(ids(s, 'every Column Header of the Cell containing "t2"'), ['Town'], what);
  }
  assert.deepEqual(ids(div, 'the "Town" Textbox'), ['byTown']);
  // In a table that is filled in, a line of fields is a row as any other.
  const fields = (n: number) =>
    `<tr>${TITLES.map((t, i) => cell('td', `${t}${n}`, i, n * 20, field(`${t}-${n}`, i))).join('')}</tr>`;
  const filled = page(`<table><tbody>${titles}${fields(1)}${fields(2)}</tbody></table>`);
  assert.deepEqual(ids(filled, 'every "Town" Cell'), ['Town1', 'Town2']);
});

test('one line over all the columns is in none of them', () => {
  const over = (tag: string, id: string, y: number) =>
    `<tr>${cell(tag, id, 0, y, 'No data', 'colspan="3"', 2)}</tr>`;
  const table = (body: string) => page(`<table><thead>${titles}</thead><tbody>${body}</tbody></table>`);
  for (const t of TITLES)
    assert.deepEqual(ids(table(over('td', 'none', 20)), `every "${t}" Cell`), [], `${t} of no rows`);
  const details = table(rows.replace('</tr>', `</tr>${over('td', 'more', 70)}`));
  assert.deepEqual(ids(details, 'every "Town" Cell'), ['t1', 't2', 't3']);
  assert.deepEqual(ids(details, 'the 2nd "Town" Cell'), ['t2']);
  // One over some of them is in each it is over.
  const two = table(
    `<tr>${cell('td', 'both', 0, 20, 'both', 'colspan="2"', 1)}${cell('td', 'a0', 2, 20)}</tr>`,
  );
  assert.deepEqual(ids(two, 'every "Who" Cell'), ['both']);
  assert.deepEqual(ids(two, 'every "Town" Cell'), ['both']);
  assert.deepEqual(ids(two, 'every "Age" Cell'), ['a0']);
  // A list whose lines say nothing of their cells goes by where words are drawn, and `No rows` is drawn over all.
  const said = page(
    `<div role="grid"><div role="row">${TITLES.map((t, i) => cell('div', t, i, 0, t, 'role="columnheader"')).join('')}</div>${cell('div', 'none', 0, 20, 'No rows', '', 2)}</div>`,
  );
  for (const t of TITLES) assert.deepEqual(ids(said, `every "${t}" Cell`), [], `${t} of no lines`);
});

test('titles over a table with no rows yet come along with its box', () => {
  /** Three columns of 80 in a box of 160; the table under them is `wide`. */
  const grid = (wide: number, body = '') =>
    page(`<div data-pb-box="0,0,160,60">
      <div data-pb-box="0,0,160,20" data-pb-ov="hidden"><table data-pb-box="0,-1,240,20"><thead>${titles.replaceAll(',0,80,20', ',-1,80,20')}</thead></table></div>
      <div id="body" data-pb-box="0,20,160,40" data-pb-ov="auto" data-pb-scroll="0,0,240,40,160,40"><table data-pb-box="0,20,${wide},0"><tbody>${body}</tbody></table></div></div>`);
  const last = (s: Snapshot) => s.byEl.get(s.doc.querySelector('#Age')!)!;
  const s = grid(240);
  const { ref } = s.byEl.get(s.doc.querySelector('#body')!)!;
  assert.deepEqual(last(s).reveal, [{ action: 'scroll', target: ref, dx: 80, dy: 0 }]);
  // The titles stand a border higher than the box round them, which cuts nothing of them off.
  assert.equal(s.byEl.get(s.doc.querySelector('#Who')!)!.level, 'visible');
  assert.deepEqual(ids(s, 'every "Age" Cell'), []);
  // One of another width is another's.
  assert.equal(last(grid(120)).level, 'hidden');
});

test('what shows of a thing at the edge of a box says that the box cuts it off', () => {
  const s = page(
    `<div id="box" data-pb-box="0,0,200,51" data-pb-ov="hidden" data-pb-scroll="0,0,200,72,200,51"><button id="b" data-pb-box="0,48,80,24" data-pb-hit="0">Go</button></div>
     <p id="line" data-pb-box="0,60,200,1">.</p>`,
  );
  const node = (id: string) => s.byEl.get(s.doc.querySelector(`#${id}`)!)!;
  assert.equal(node('b').level, 'hidden');
  assert.equal(node('b').why, `all but an edge of it is outside the clipping box ${node('box').ref}`);
});

/** What an element of a page is, by its id. */
const nodeIn = (s: Snapshot) => (id: string) => s.byEl.get(s.doc.querySelector(`#${id}`)!)!;
/** A box that cuts off what is in it: where it is, how it scrolls and how far it went. */
const boxed = (id: string, at: string, how: string, scroll: string, holds: string) =>
  `<div id="${id}" data-pb-box="${at}" data-pb-ov="${how}" data-pb-scroll="${scroll}">${holds}</div>`;

test('a head goes along sideways with its rows, whatever box holds it', () => {
  const tableAt = (id: string, h: number, y: number, holds: string) =>
    `<table id="${id}" data-pb-box="0,${y},240,${h}">${holds}</table>`;
  const body = boxed('body', '0,20,160,40', 'auto', '0,0,240,60,160,40', tableAt('rows', 60, 20, rowsAt(20)));
  // One that scrolls up and down, to keep the room of the scrollbar, holds still sideways (Semi Design).
  for (const how of ['hidden', 'hidden scroll']) {
    const head = boxed(
      'h',
      '0,0,160,20',
      how,
      '0,0,240,20,160,20',
      tableAt('head', 20, 0, `<thead>${titles}</thead>`),
    );
    const s = page(`<div>${head}${body}</div>`);
    const { ref } = nodeIn(s)('body');
    assert.deepEqual(nodeIn(s)('Age').reveal, [{ action: 'scroll', target: ref, dx: 80, dy: 0 }], how);
    assert.deepEqual(ids(s, 'every "Age" Cell'), ['a1', 'a2', 'a3'], how);
  }
  // Titles in a box of their own in the same grid (Tabulator, SlickGrid), also beside what filters them.
  const line = (role: string, cells: string[], y: number, holds = (c: string) => c) =>
    `<div role="row">${cells.map((c, i) => cell('div', c, i, y, holds(c), `role="${role}"`)).join('')}</div>`;
  const filters = line('gridcell', ['f0', 'f1', 'f2'], 20, (c) => `<input id="by${c}">`);
  const lines = (y: number) =>
    [1, 2, 3]
      .map((n) =>
        line(
          'gridcell',
          ['w', 't', 'a'].map((c) => c + n),
          y + (n - 1) * 20,
        ),
      )
      .join('');
  for (const [what, more, y] of [
    ['titles', '', 20],
    ['titles and filters', filters, 40],
  ] as const) {
    const head = boxed(
      'h',
      `0,0,160,${y}`,
      'hidden',
      `0,0,240,${y},160,${y}`,
      line('columnheader', TITLES, 0) + more,
    );
    const grid = (at: number) =>
      page(
        `<div role="grid">${head}${boxed('body', `0,${y},160,40`, 'auto', `${at},0,240,60,160,40`, lines(y))}</div>`,
      );
    const s = grid(0);
    const { ref } = nodeIn(s)('body');
    assert.deepEqual(nodeIn(s)('Age').reveal, [{ action: 'scroll', target: ref, dx: 80, dy: 0 }], what);
    assert.deepEqual(ids(s, 'every "Age" Cell'), ['a1', 'a2', 'a3'], what);
    // Not where they stand over other columns than their rows.
    const off = page(
      s.file.html.replace(
        /id="(\w)(\d)"([^>]*)data-pb-box="(\d+),/g,
        (_, a, b, c, x) => `id="${a}${b}"${c}data-pb-box="${Number(x) - 80},`,
      ),
    );
    assert.equal(nodeIn(off)('Age').level, 'hidden', what);
  }
});

test('titles drawn over the rows by a table after them are the ones of those rows', () => {
  // The rows' own titles stand behind them, where nobody sees them (Handsontable, with this many boxes round each).
  const own = titles.replaceAll('<th id="', '<th data-pb-hidden="1" id="own');
  const round = (table: string) => `<div><div><div><div>${table}</div></div></div></div>`;
  const grid = (say = own) =>
    page(
      `<div>${round(`<table data-pb-box="0,0,240,80"><thead>${say}</thead><tbody>${rowsAt(20)}</tbody></table>`)}${round(`<table data-pb-box="0,0,240,20"><thead>${titles}</thead></table>`)}</div>`,
    );
  assert.deepEqual(ids(grid(), 'every "Town" Cell'), ['t1', 't2', 't3']);
  assert.deepEqual(ids(grid(), 'the Column Header of the Cell containing "t2"'), ['Town']);
  // A head drawn once more in the same place has the same rows, and is none of them.
  const again = `<div><table data-pb-box="0,0,240,20"><thead>${titles.replaceAll('id="', 'id="again')}</thead></table></div>`;
  const twice = page(grid().file.html.replace('<div>', `<div>${again}`));
  assert.deepEqual(ids(twice, 'every "Town" Cell'), ['t1', 't2', 't3']);
  // Other titles are of another table.
  assert.deepEqual(ids(grid(own.replace('>Age<', '>Plan<')), 'every "Town" Cell'), []);
});

test('a title that says so in a cell of the head is that title, and the cell round it none', () => {
  const inner = TITLES.map((t, i) =>
    cell(
      'th',
      `c${t}`,
      i,
      0,
      `<div id="${t}" role="columnheader" data-pb-box="${i * 80},0,80,20">${t}</div>`,
    ),
  ).join('');
  // Each field to filter by stands beside signs to press, in a cell marked up as a title (jqGrid).
  const sign = (s: string) => `<a>${s}</a>`;
  const filters = TITLES.map((t, i) =>
    cell('th', `f${t}`, i, 20, `${sign('~')}<input id="by${t}">${sign('x')}`),
  ).join('');
  const s = page(
    `<table role="presentation"><thead><tr>${inner}</tr><tr>${filters}</tr></thead><tbody>${rows}</tbody></table>`,
  );
  assert.deepEqual(ids(s, 'every "Town" Column Header'), ['Town']);
  assert.deepEqual(ids(s, 'every Column Header of the Cell containing "t2"'), ['Town']);
  assert.deepEqual(ids(s, 'every "Town" Cell'), ['t1', 't2', 't3']);
});

test('columns that stay in tables of their own go along with the rows beside them, and are there once', () => {
  /** A head and rows in boxes of their own: the columns from `from` on, `x` to the left, in a box of `wide`. */
  const part = (
    id: string,
    names: string[],
    x: number,
    left: number,
    wide: number,
    how: string,
    says = (c: string) => c,
  ) => {
    const at = (tag: string, name: string, i: number, y: number) =>
      `<${tag} id="${id}${name}" data-pb-box="${left + i * 80 - x},${y},80,20">${says(name)}</${tag}>`;
    const table = (h: number, y: number, tag: string, lines: string[][]) =>
      `<table data-pb-box="${left - x},${y},${names.length * 80},${h}">${lines.map((l, k) => `<tr data-pb-box="${left - x},${y + k * 20},${names.length * 80},20">${l.map((c, i) => at(tag, c, i, y + k * 20)).join('')}</tr>`).join('')}</table>`;
    const cells = [1, 2, 3].map((n) => names.map((t) => t.toLowerCase() + n));
    const all = names.length * 80;
    return `${boxed(`${id}head`, `${left},0,${wide},20`, 'hidden', `${x},0,${all},20,${wide},20`, table(20, 0, 'th', [names]))}${boxed(`${id}body`, `${left},20,${wide},40`, how, `${x},0,${all},60,${wide},40`, table(60, 20, 'td', cells))}`;
  };
  // The page holds the column that stays in one place alone (Kendo), or shows it there alone (View UI).
  const locked = page(
    `<div>${part('l', ['A'], 0, 0, 80, 'hidden')}${part('m', ['B', 'C', 'D'], 0, 80, 160, 'auto')}</div>`,
  );
  assert.deepEqual(ids(locked, 'every "A" Cell'), ['la1', 'la2', 'la3']);
  assert.deepEqual(ids(locked, 'every "C" Cell'), ['mc1', 'mc2', 'mc3']);
  assert.deepEqual(ids(locked, 'every "D" Cell'), ['md1', 'md2', 'md3']);
  // Of two parts with as many columns, one gone partly behind the other, each keeps its own.
  const [stays, goes] = [
    part('l', ['A', 'B'], 0, 0, 160, 'hidden'),
    part('m', ['C', 'D'], 80, 160, 80, 'auto'),
  ];
  for (const html of [stays + goes, goes + stays]) {
    const s = page(`<div>${html}</div>`);
    assert.deepEqual(ids(s, 'every "B" Cell'), ['lb1', 'lb2', 'lb3']);
    assert.deepEqual(ids(s, 'every "D" Cell'), ['md1', 'md2', 'md3']);
  }
  const wheel = (s: Snapshot, dy: number, dx = 0) => [
    { action: 'scroll', target: nodeIn(s)('mbody').ref, dx, dy },
  ];
  assert.deepEqual(nodeIn(locked)('la3').reveal, wheel(locked, 20));
  const names = ['A', 'B', 'C', 'D'];
  const hides = (c: string) => (/a/i.test(c) ? `<span data-pb-hidden="1">${c}</span>` : c);
  const once = page(
    `<div>${part('m', names, 0, 0, 240, 'auto', hides)}${part('l', ['A'], 0, 0, 80, 'hidden')}</div>`,
  );
  assert.deepEqual(nodeIn(once)('la3').reveal, wheel(once, 20));
  // Drawn a second time over the table, it is there once: in its row, and seen and pressed where it is drawn again.
  for (const x of [0, 80]) {
    const s = page(
      `<div>${part('m', names, x, 0, 240, 'auto')}${part('l', ['A'], 0, 0, 80, 'hidden')}</div>`,
    );
    const at = nodeIn(s);
    assert.deepEqual(ids(s, 'every "A" Cell'), ['ma1', 'ma2', 'ma3'], `${x}`);
    assert.deepEqual(ids(s, 'every "A" Column Header'), ['mA'], `${x}`);
    assert.deepEqual(ids(s, 'the "B" Cell in the Row containing "a2"'), ['mb2'], `${x}`);
    assert.equal(query(s, 'every Row').length, 4, `${x}`);
    assert.deepEqual(
      [at('ma2').level, at('ma2').press, at('ma2').box],
      ['visible', at('la2').ref, at('la2').box],
    );
    assert.deepEqual(at('ma3').reveal, wheel(s, 20));
    assert.equal(at('la2').level, 'hidden');
  }
  // The last columns too, under a head with one more title over the scrollbar of the rows.
  const last = part('m', names, 0, 0, 240, 'auto').replace(
    /(<th id="mD".*?<\/th>)/,
    '$1<th data-pb-box="320,0,20,20"></th>',
  );
  const right = page(`<div>${last}${part('r', ['D'], 0, 160, 80, 'hidden')}</div>`);
  assert.deepEqual(ids(right, 'every "D" Column Header'), ['mD']);
  assert.deepEqual(nodeIn(right)('md2').press, nodeIn(right)('rd2').ref);
  // One beside another that says the same is a table of its own, and so is one that nobody sees.
  const twice = (left: number, more = '') =>
    query(
      page(
        `<div>${part('m', ['A'], 0, 0, 80, 'auto')}<div ${more}>${part('l', ['A'], 0, left, 80, 'hidden')}</div></div>`,
      ),
      'every "A" Cell',
    ).length;
  assert.equal(twice(100), 6);
  // Nor is one a copy that lies behind the other.
  const behind = page(
    `<div>${part('m', ['A'], 0, 0, 80, 'auto').replace('id="ma1"', 'id="ma1" data-pb-id="top"')}${part('l', ['A'], 0, 0, 80, 'hidden').replace('id="la1"', 'id="la1" data-pb-cover="top" data-pb-veil="1" data-pb-hit="0"')}</div>`,
  );
  assert.equal(nodeIn(behind)('ma1').press, undefined);
  assert.equal(twice(0, 'data-pb-opacity="0"'), 3);
});

test('rows that a grid moves by a style are counted, listed and gone through as a person sees them', () => {
  const line = (n: number, at: number) =>
    `<div role="row" aria-rowindex="${at + 2}" style="transform: translateY(${at * 20}px)" data-pb-box="0,${20 + at * 20},240,20">${['w', 't', 'a'].map((c, i) => cell('div', c + n, i, 20 + at * 20, c + n, 'role="gridcell"')).join('')}</div>`;
  const s = page(
    `<div role="grid"><div role="row">${TITLES.map((t, i) => cell('div', t, i, 0, t, 'role="columnheader"')).join('')}</div><div>${line(1, 2)}${line(2, 0)}${line(3, 1)}</div></div>`,
  );
  assert.deepEqual(ids(s, 'every "Town" Cell'), ['t2', 't3', 't1']);
  assert.deepEqual(ids(s, 'the 1st "Town" Cell'), ['t2']);
  assert.deepEqual(ids(s, 'the last Row'), ['div']);
  assert.deepEqual(ids(s, 'the "Who" Cell in the last Row'), ['w1']);
});
