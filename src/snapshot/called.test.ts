// What a thing is called and where it sits, found in the frame: what belongs to what (`of`), the
// titles of a table, what sorts and filters a column, icons by their names, and what stands beside
// or above another thing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCategory, registerCategory, unregisterCategory } from '../element-types/index.ts';
import { query, severityOf, Snapshot } from './index.ts';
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
