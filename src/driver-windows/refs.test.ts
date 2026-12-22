// A desktop snapshot's refs come from the live element: UI Automation's runtime id keeps an element's
// number from one snapshot to the next while it lives; a gone element's number is never given again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RecordedUiaBackend, type UiaNode, WindowsDriver } from './index.ts';
import { RuntimeRefs, uiaToMarkup } from './uia.ts';

const node = (type: string, name: string, runtimeId: string, children?: UiaNode[]): UiaNode => ({
  type,
  name,
  runtimeId,
  rect: [0, 0, 100, 20],
  ...(children ? { children } : {}),
});
const window = (rows: UiaNode[]): UiaNode => ({
  type: 'Window',
  name: 'Orders',
  runtimeId: '42.1',
  rect: [0, 0, 800, 600],
  children: [node('Button', 'Save', '42.2'), node('List', 'Rows', '42.3', rows)],
});
const ROWS = [
  node('ListItem', 'Row 1', '42.10'),
  node('ListItem', 'Row 2', '42.11'),
  node('ListItem', 'Row 3', '42.12'),
];
/** The ref of the element with this name. */
const refOf = (html: string, name: string) =>
  new RegExp(`data-pb-id="(n\\d+)"[^>]*aria-label="${name}"`).exec(html)?.[1];

test('a row added at the top keeps every other element its ref; a removed one has none, and its number is not given again', () => {
  const ids = new RuntimeRefs();
  const first = uiaToMarkup(window(ROWS), ids);
  // The first snapshot is numbered in walk order.
  assert.deepEqual([...first.refs.keys()], ['n0', 'n1', 'n2', 'n3', 'n4', 'n5']);
  const later = uiaToMarkup(window([node('ListItem', 'New row', '42.20'), ROWS[0], ROWS[2]]), ids);
  for (const name of ['Orders', 'Save', 'Rows', 'Row 1', 'Row 3'])
    assert.equal(refOf(later.html, name), refOf(first.html, name), name);
  assert.equal(refOf(later.html, 'Row 2'), undefined);
  assert.equal(refOf(later.html, 'New row'), 'n6', 'a number of its own');
  // Row 2 comes back as another element (another runtime id): it never gets n4 again.
  const again = uiaToMarkup(window([...ROWS.slice(0, 1), node('ListItem', 'Row 2', '42.30'), ROWS[2]]), ids);
  assert.equal(refOf(again.html, 'Row 2'), 'n7');
  assert.equal(again.refs.get('n7'), '42.30');
});

test('an id met twice in one tree is two elements; ids that are places get new numbers each time', () => {
  const twice = uiaToMarkup(window([node('ListItem', 'A', '42.10'), node('ListItem', 'B', '42.10')]));
  assert.notEqual(refOf(twice.html, 'A'), refOf(twice.html, 'B'));
  const places = new RuntimeRefs({ live: false });
  const a = uiaToMarkup(window(ROWS), places);
  const b = uiaToMarkup(window(ROWS), places);
  assert.equal(refOf(a.html, 'Save'), 'n1');
  assert.equal(refOf(b.html, 'Save'), 'n7', 'a place is no identity: no number is given twice');
});

test('the driver keeps its refs across snapshots and names the live element by its runtime id', async () => {
  const b = new RecordedUiaBackend([window(ROWS), window([node('ListItem', 'New row', '42.20'), ...ROWS])]);
  const d = await new WindowsDriver(b, { app: 'orders.exe' }).attach();
  const first = await d.snapshot();
  const save = refOf(first.html, 'Save')!;
  // The click adds a row at the top.
  await d.act(save, { pointer: 'press' });
  const later = await d.snapshot();
  assert.equal(refOf(later.html, 'New row'), 'n6', 'the window moved on to its second state');
  assert.equal(refOf(later.html, 'Save'), save);
  assert.equal(refOf(later.html, 'Row 3'), refOf(first.html, 'Row 3'));
  assert.equal(d.liveOf()?.(save), '42.2');
  // A reader whose ids are places knows no live element.
  class Places extends RecordedUiaBackend {
    override readonly liveIds = false;
  }
  const p = await new WindowsDriver(new Places([window(ROWS)]), { app: 'orders.exe' }).attach();
  await p.snapshot();
  assert.equal(p.liveOf(), undefined);
});
