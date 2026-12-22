// The built-in profiles a frame switches on: what they add is found on that frame alone, beside what a
// type finds by itself, and leaves the types, their words and every other frame as they are.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Description,
  getCategory,
  registerCategory,
  typeNames,
  unregisterCategory,
} from '../element-types/index.ts';
import { matchDescription } from './query.ts';
import { platformsOf } from './platforms.ts';
import { Snapshot } from './snapshot.ts';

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
  assert.deepEqual(platformsOf(ag, { 'ag-grid': 'on' }).marks.row, '.ag-row');
  assert.deepEqual(platformsOf(frame(GRID), { mui: 'off' }).marks, {});
});

test('markup round what the type finds by itself is that one thing; round nothing, it is the thing', () => {
  const ant =
    frame(`<div class="ant-select" id="round"><input role="combobox" id="box" aria-label="Colour"></div>
    <div class="ant-select" id="bare">Large</div>`);
  assert.deepEqual(ids(ant, 'Dropdown'), ['box', 'bare']);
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
