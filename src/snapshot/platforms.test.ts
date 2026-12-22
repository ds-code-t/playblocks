// The built-in profiles a frame switches on: what they add is found on that frame alone, beside what a
// type finds by itself, and leaves the types, their words and every other frame as they are.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Description,
  getCategory,
  PACKS,
  registerCategory,
  setProfileTypes,
  typeNames,
  unregisterCategory,
} from '../element-types/index.ts';
import { matchDescription, useNameLists } from './query.ts';
import { type Pins, platformsOf } from './platforms.ts';
import { Snapshot } from './snapshot.ts';

let pins: Pins = {};
useNameLists(() => ({ clean: { prefixes: [], noise: [] }, attrs: [], pictures: false, pins }));

const frame = (body: string) =>
  new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 1280, height: 720 },
    html: `<html><body>${body}</body></html>`,
  });
/** The ids of the elements of a type in a frame. */
const ids = (snap: Snapshot, category: string, more: Partial<Description> = {}) =>
  matchDescription(
    snap,
    { category, exact: true, states: [], context: [], every: true, ...more },
    snap.nodes,
  ).map((n) => n.el.id);

const GRID = `<div class="MuiDataGrid-root" id="t"><div class="MuiDataGrid-row" id="r1"><b class="MuiDataGrid-cell" id="c1">Ada</b></div>
  <div class="MuiDataGrid-row" id="r2"><b class="MuiDataGrid-cell" id="c2">Bo</b></div></div>`;

test("a platform's markup is a type of element on a page that shows its markers, and on no other", () => {
  const words = JSON.stringify(typeNames('in force'));
  const mui = frame(GRID);
  assert.deepEqual(platformsOf(mui).frames, [
    { frame: 'the page', on: ['mui'], why: ['mui (Mui classes 5, MuiDataGrid 1)'] },
  ]);
  assert.deepEqual(ids(mui, 'Row'), ['r1', 'r2']);
  assert.deepEqual(ids(mui, 'Cell'), ['c1', 'c2']);
  assert.deepEqual(ids(mui, 'Table'), ['t']);
  const own =
    frame(`<label><span class="MuiSwitch-root"><input class="MuiSwitch-input" type="checkbox" id="dark"></span> Dark</label>
    <label><span class="MuiCheckbox-root"><input type="checkbox" id="agree"></span> Agree</label>`);
  assert.deepEqual(ids(own, 'Switch'), ['dark'], 'a person sees a switch');
  assert.deepEqual(ids(own, 'Checkbox'), ['dark', 'agree']);
  const plain = frame('<div class="MuiThing" id="x">Ada</div><div class="ag-row" id="r1">Ada</div>');
  assert.deepEqual(platformsOf(plain).on, ['mui']);
  assert.deepEqual(ids(plain, 'Row'), [], 'one AG Grid marker switches nothing on');
  assert.deepEqual(ids(mui, 'Row'), ['r1', 'r2'], 'the other page is as it was');
  assert.deepEqual(getCategory('Row')!.roles, ['row'], 'the type is as it was');
  assert.equal(JSON.stringify(typeNames('in force')), words);
});

test('pins switch one on or off, for the same frame', () => {
  const ag = frame('<div class="ag-row" id="r1">Ada</div>');
  assert.deepEqual(platformsOf(ag).on, []);
  assert.match(platformsOf(ag, { 'ag-grid': 'on' }).marks.row!, /\.ag-row/);
  const off = platformsOf(frame(GRID), { mui: 'off' });
  assert.deepEqual([off.marks, off.boxes], [{}, {}]);
});

test('markup round what the type finds by itself is that one thing; round nothing, it is the thing', () => {
  const ant =
    frame(`<div class="ant-select" id="round"><input role="combobox" id="box" aria-label="Colour"></div>
    <div class="ant-select" id="bare">Large</div>`);
  assert.deepEqual(ids(ant, 'Dropdown'), ['box', 'bare']);
});

test('an element with a role of its own is what that role says, whatever its class', () => {
  const grid = frame(`<div class="MuiDataGrid-root" id="t"><div role="grid" id="g">
    <div class="MuiDataGrid-row" role="row" id="r"><b class="MuiDataGrid-cell" role="gridcell" id="c">Ada</b>
    <i class="MuiDataGrid-cell" role="none" id="filler"></i><b class="MuiDataGrid-cell" id="bare">Bo</b></div></div></div>`);
  assert.deepEqual(ids(grid, 'Cell'), ['c', 'bare']);
  assert.deepEqual(ids(grid, 'Table'), ['g']);
  const ag =
    frame(`<div class="ag-root ag-x"><div class="ag-header-cell" role="columnheader" id="h">Name</div>
    <div class="ag-header-cell" role="gridcell" id="filter"><input></div></div>`);
  assert.deepEqual(ids(ag, 'Column Header'), ['h']);
});

test('one of a type in another is a second one: only a box round a thing is that thing', (t) => {
  t.after(() => setProfileTypes([]));
  t.after(() => {
    pins = {};
  });
  // By the profile itself, and with its types in a profile that includes it, the profile on or pinned off.
  for (const [included, off] of [[false], [true], [true, true]]) {
    pins = off ? { pega: 'off', mui: 'off', sap: 'off', kendo: 'off' } : {};
    // One profile's at a time: two that define one type are for the project to settle.
    for (const name of ['pega', 'mui', 'sap', 'kendo'] as const) {
      setProfileTypes(
        included
          ? Object.entries(PACKS[name].types!).map(([type, def]) => ({ name: type, def, from: 'it' }))
          : [],
      );
      NESTED[name]!();
    }
  }
});

test("each element a project's own rule finds is one, also in another; a rule that guesses says so", () => {
  const panels = frame(
    '<div class="panel" id="out"><h2>Orders</h2><div class="panel" id="in">Lines</div></div>',
  );
  const toast = frame('<div class="toast" id="round"><b class="toast-body" id="body">Saved</b></div>');
  try {
    registerCategory('Section', { css: '.panel' });
    assert.deepEqual(ids(panels, 'Section'), ['out', 'in']);
    registerCategory('Section', { query: 'css=.panel', innermost: true });
    assert.deepEqual(ids(panels, 'Section'), ['in']);
    // Shipped: a piece of a class finds the parts of a thing too.
    assert.deepEqual(ids(toast, 'Toast'), ['body']);
    assert.deepEqual(
      ids(frame('<div class="card" id="a">Two<div class="card" id="b">One</div></div>'), 'Card'),
      ['a', 'b'],
    );
  } finally {
    unregisterCategory('Section');
  }
});

/** One of a type in another, as each profile's own markup has it. */
const NESTED: Record<string, () => void> = {
  pega() {
    const pega = frame(`<p data-node-id="a" class="pzX"></p><div class="layout" aria-label="Order" id="out">
      <div class="layout" aria-label="Lines" id="in">x</div></div>
      <div class="layout" aria-label="Terms" id="round"><div class="layout-body" aria-label="Terms" data-node-id="b" id="body">y</div></div>`);
    assert.deepEqual(ids(pega, 'Section'), ['out', 'in', 'round']);
  },
  mui() {
    const mui =
      frame(`<div class="MuiDataGrid-root" id="t"><div class="MuiDataGrid-row" id="r1"><div class="MuiDataGrid-cell" id="c">
      <div class="MuiDataGrid-row" id="r2">Ada</div></div></div></div>`);
    assert.deepEqual(ids(mui, 'Row'), ['r1', 'r2']);
  },
  sap() {
    const sap = (inner: string) =>
      ids(
        frame(`<p data-sap-ui="x" class="sapUiX"></p><div class="sapMList" id="list">${inner}</div>`),
        'Table',
      );
    assert.deepEqual(sap('<ul><li>Ada</li></ul>'), []);
    assert.deepEqual(sap('<table id="t"><tr><td>Ada</td></tr></table>'), ['t']);
  },
  kendo() {
    const grid =
      frame(`<div class="k-grid k-widget" id="grid"><table role="grid" id="own"><tr class="k-master-row"><td>Lima
      <table id="lines"><tr><td>Ada</td></tr></table></td></tr></table></div>`);
    assert.deepEqual(ids(grid, 'Table'), ['own', 'lines']);
  },
};

/** An element a simple selector names, in what its parent is (`.dx-header-row > td`). */
function made(css: string): string {
  const [last, ...round] = css
    .split('>')
    .map((x) => x.trim())
    .reverse();
  const tag = /^[a-z][\w-]*/.exec(last!)?.[0] ?? 'div';
  const classes = [...last!.matchAll(/\.([\w-]+)/g)].map((m) => m[1]).join(' ');
  const attributes = [...last!.matchAll(/\[([\w-]+)\]/g)].map((m) => `${m[1]}="x"`).join(' ');
  const el = `<${tag} id="it" class="${classes}" ${attributes}>Ada</${tag}>`;
  return round.reduce((inner, one) => made(one).replace('id="it"', '').replace('>Ada<', `>${inner}<`), el);
}

test("a profile's markup says what the types do not find by themselves: there is no second copy", (t) => {
  pins = Object.fromEntries(Object.keys(PACKS).map((name) => [name, 'off']));
  t.after(() => {
    pins = {};
  });
  for (const [name, p] of Object.entries(PACKS))
    for (const [type, css] of [...Object.entries(p.marks ?? {}), ...Object.entries(p.boxes ?? {})])
      for (const one of css.split(', ')) {
        // A table's cell is drawn in a table; what holds one is told by what it holds.
        if (/:|\btd\b/.test(one)) continue;
        const page = frame(made(one));
        assert.ok(page.doc.querySelector(one)?.id === 'it', `${name}: ${one}`);
        assert.deepEqual(ids(page, type), [], `${name}: ${type} is ${one} on any page already`);
      }
});

test("a project's own type keeps its rule and gains the platform's markup", () => {
  registerCategory('Dropdown', { css: '.pick' });
  try {
    const ant = frame(
      '<i class="pick" id="mine"></i><div class="ant-select" id="ant">Large</div><select id="s"></select>',
    );
    assert.deepEqual(ids(ant, 'Dropdown'), ['mine', 'ant']);
    assert.deepEqual(ids(frame('<i class="pick" id="mine"></i>'), 'Dropdown'), ['mine']);
  } finally {
    unregisterCategory('Dropdown');
  }
});

test('markers in a frame inside the page count there, and give the page a Main Area', () => {
  const inner = '<div data-node-id="a" class="pzLayout"></div><button id="in">Submit</button>';
  const snap = frame(
    `<div data-node-id="b"></div><iframe id="PegaGadget0Ifr"><html><pb-body>${inner}</pb-body></html></iframe>`,
  );
  assert.deepEqual(
    platformsOf(snap).frames.map((f) => [f.frame, f.on]),
    [['frame "PegaGadget0Ifr"', ['pega']]],
  );
  assert.equal(platformsOf(snap).mainArea?.from, 'pega');
  assert.deepEqual(ids(snap, 'Main Area'), ['PegaGadget0Ifr']);
  assert.throws(() => ids(frame('<p>x</p>'), 'Main Area'), /unknown category/);
});
