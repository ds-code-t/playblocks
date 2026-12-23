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
  // The same titles again, one title fewer, and a line of values are of another table.
  assert.deepEqual(ids(grid(totals(TITLES)), 'every "Town" Cell'), []);
  assert.deepEqual(ids(grid(totals(['3'])), 'every "Town" Cell'), []);
  assert.deepEqual(ids(grid(totals(['3', 'sum', '99']).replaceAll('th', 'td')), 'every "Town" Cell'), []);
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
