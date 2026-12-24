import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyOverrides,
  holdRead,
  independent,
  iou,
  mergeRecords,
  outline,
  query,
  queryOne,
  resolve,
  Snapshot,
  type SnapshotFile,
} from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const desktop = (html: string): SnapshotFile => ({
  v: 1,
  kind: 'desktop',
  viewport: { width: 400, height: 300 },
  html,
});

test('sources: derived sources are not independent evidence', () => {
  assert.ok(independent('uia', 'pixels'));
  assert.ok(!independent('pixels', 'ocr'), 'OCR reads the pixels');
  assert.ok(!independent('dom', 'ax-browser'), "Chromium's tree is computed from the DOM");
  assert.ok(!independent('dom', 'dom'));
});

test('policy: a missing value fills silently; two values are a conflict with alternatives', () => {
  const fill = resolve('name', [
    { source: 'uia', value: '' },
    { source: 'ocr', value: 'Save' },
  ]);
  assert.deepEqual([fill.value, fill.from, fill.conflict], ['Save', 'ocr', false]);
  const clash = resolve('name', [
    { source: 'uia', value: 'Pane' },
    { source: 'ocr', value: 'Save' },
  ]);
  assert.equal(clash.value, 'Pane', 'the tree wins names over OCR');
  assert.ok(clash.conflict && clash.escalate);
  assert.equal(clash.alternatives?.length, 2);
  // A derived source that differs is not a conflict (its own bug, not evidence).
  assert.ok(
    !resolve('name', [
      { source: 'dom', value: 'A' },
      { source: 'ax-browser', value: 'B' },
    ]).conflict,
  );
  // Text cut by one source and whole in another is not a conflict.
  const t = resolve('text', [
    { source: 'uia', value: 'Hello wor…' },
    { source: 'ocr', value: 'Hello world, again' },
  ]);
  assert.deepEqual([t.value, t.conflict], ['Hello world, again', false]);
});

test('merge: match by id then box, keep conflicts, add what the tree lacks, record a residual', () => {
  const file = desktop(`<pb-window aria-label="App" data-pb-id="n0" data-pb-box="0,0,400,300">
    <pb-pane data-pb-id="n1" data-pb-box="10,10,80,30"></pb-pane>
    <button data-pb-id="n2" aria-label="Open" data-pb-box="100,10,80,30">Open</button>
    <pb-pane data-pb-id="n3" data-pb-box="0,100,400,200"></pb-pane>
  </pb-window>`);
  const r = mergeRecords(
    file,
    [
      // OCR read "Save" on the unnamed pane: the name fills in, no conflict.
      { source: 'ocr', key: 'w1', name: 'Save', box: { x: 12, y: 12, w: 70, h: 26 } },
      // OCR read "Opem" where the tree says "Open": a conflict, the tree keeps its name.
      { source: 'ocr', key: 'w2', nativeId: 'n2', name: 'Opem', box: { x: 100, y: 10, w: 80, h: 30 } },
      // Pixels found a button-shaped "Cancel" where the tree has nothing: a node of its own.
      { source: 'pixels', key: 'p1', role: 'button', name: 'Cancel', box: { x: 20, y: 120, w: 80, h: 30 } },
    ],
    { name: 'ocr', ms: 12, nodes: 2 },
  );
  assert.deepEqual([r.matched, r.added, r.conflicts], [2, 1, 1]);
  const snap = new Snapshot(r.file);
  const save = queryOne(snap, 'the "Save" Pane', { mode: 'full' });
  assert.deepEqual(snap.node(save.ref).from, { name: 'ocr' });
  assert.ok(snap.node(save.ref).residual! > 0 && snap.node(save.ref).residual! < 0.5);
  const open = snap.node('n2');
  assert.equal(open.name, 'Open');
  assert.deepEqual(open.suspect, ['name']);
  const cancel = queryOne(snap, 'the "Cancel" Button');
  assert.equal(snap.node(cancel.ref).src, 'pixels');
  assert.equal(snap.node(cancel.ref).parent, 'n3', 'under the smallest node that holds it');
  assert.equal(cancel.level, 'visible', 'found by pixels counts as found in human mode');
  assert.deepEqual(
    r.file.sources?.map((s) => s.name),
    ['ocr'],
  );
  // Provenance shows in the full view, not the human one.
  assert.match(outline(snap, { mode: 'full' }), /"Cancel" @pixels/);
  assert.match(outline(snap, { mode: 'full' }), /"Open" \?name/);
  assert.doesNotMatch(outline(snap), /@pixels|\?name/);
  assert.equal(query(snap, 'the "Opem" Button').length, 0, 'the losing name is kept as an alternative only');
});

test('merge: a value the markup cut is still held whole, and a correction of it takes its place', () => {
  const whole = `${'word '.repeat(200)}done`;
  const file = holdRead(
    desktop(`<pb-window aria-label="App" data-pb-id="n0" data-pb-box="0,0,400,300">
      <input data-pb-id="n1" aria-label="Log" data-pb-box="10,10,80,30" data-pb-value="word word…" data-pb-value-length="1004" data-pb-value-hash="0123456789ab">
    </pb-window>`),
    { values: new Map([['n1', whole]]), drawn: new Map() },
  );
  const holds = (f: SnapshotFile) => {
    const snap = new Snapshot(f);
    return snap.heldValue(snap.node('n1'));
  };
  const read = [{ source: 'ocr', key: 'w1', name: 'Save', box: { x: 200, y: 200, w: 70, h: 26 } }];
  assert.equal(holds(mergeRecords(file, read).file), whole);
  assert.equal(holds(applyOverrides(file, [{ find: 'css=input', name: 'Diary' }])), whole);
  const corrected = applyOverrides(file, [{ find: 'css=input', value: 'none' }]);
  assert.equal(holds(corrected), 'none');
  assert.doesNotMatch(new Snapshot(corrected).root.outerHTML, /value-(?:length|hash)/);
});

test('iou', () => {
  assert.equal(iou({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 0, w: 10, h: 10 }), 1);
  assert.equal(iou({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 10, h: 10 }), 0);
  assert.equal(iou({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 0, w: 10, h: 10 }), 50 / 150);
});

test('reading order, boxes in the outline, and subtree hashes', () => {
  const snap = new Snapshot(
    desktop(`<pb-window aria-label="App" data-pb-id="n0" data-pb-box="0,0,400,300">
      <button aria-label="Right" data-pb-id="n1" data-pb-box="200,10,80,30">Right</button>
      <button aria-label="Below" data-pb-id="n2" data-pb-box="10,100,80,30">Below</button>
      <button aria-label="Left" data-pb-id="n3" data-pb-box="10,12,80,26">Left</button>
    </pb-window>`),
  );
  const names = snap
    .readingOrder()
    .filter((n) => n.role === 'button')
    .map((n) => n.name);
  assert.deepEqual(names, ['Left', 'Right', 'Below']);
  assert.match(
    outline(snap, { reading: true, boxes: true }),
    /"Left" \[10,12,80,26\][\s\S]*"Right"[\s\S]*"Below"/,
  );
  const again = new Snapshot(
    desktop(`<pb-window aria-label="App" data-pb-id="n0" data-pb-box="0,0,400,300">
      <button aria-label="Right" data-pb-id="n1" data-pb-box="200,10,80,30">Right</button>
      <button aria-label="Below" data-pb-id="n2" data-pb-box="10,100,80,30" disabled>Below</button>
      <button aria-label="Left" data-pb-id="n3" data-pb-box="10,12,80,26">Left</button>
    </pb-window>`),
  );
  assert.equal(snap.subtreeHash('n1'), again.subtreeHash('n1'), 'unchanged');
  assert.notEqual(snap.subtreeHash('n0'), again.subtreeHash('n0'), 'a change inside shows at the top');
});

test('an open modal dialog: everything outside it must wait for it to close (deep test)', () => {
  const snap = new Snapshot(
    desktop(`<pb-window aria-label="App" data-pb-id="n0" data-pb-box="0,0,400,300">
      <button aria-label="Far" data-pb-id="n1" data-pb-box="10,10,80,30">Far</button>
      <dialog aria-label="Ask" open data-pb-modal="1" data-pb-id="n2" data-pb-box="150,100,100,80">
        <button aria-label="OK" data-pb-id="n3" data-pb-box="160,120,60,30">OK</button>
      </dialog>
    </pb-window>`),
  );
  const far = snap.node('n1');
  assert.equal(far.level, 'reachable');
  assert.deepEqual(far.reveal, [{ action: 'dismiss', target: 'n2' }]);
  assert.equal(snap.node('n3').level, 'visible');
  assert.equal(snap.node('n0').level, 'visible');
});

test('what is at a point: a cover hides the containers under it (deep test)', () => {
  const snap = new Snapshot(
    desktop(`<pb-window aria-label="App" data-pb-id="n0" data-pb-box="0,0,400,300">
      <pb-pane aria-label="Under" data-pb-id="n1" data-pb-box="0,0,400,200">
        <button aria-label="Hidden go" data-pb-id="n2" data-pb-box="10,10,80,30" data-pb-hit="0" data-pb-cover="n3">Go</button>
      </pb-pane>
      <pb-pane aria-label="Band" data-pb-id="n3" data-pb-box="0,0,400,100"><pb-text data-pb-id="n4" data-pb-box="5,5,50,20">Band</pb-text></pb-pane>
    </pb-window>`),
  );
  assert.deepEqual(
    snap.at(200, 50).map((n) => n.name),
    ['Band', 'App'],
  );
  assert.deepEqual(
    snap.at(200, 150).map((n) => n.name),
    ['Under', 'App'],
  );
  assert.ok(snap.at(200, 50, { all: true }).some((n) => n.name === 'Under'));
});

test('what is at a point: top-most first, visible only unless all', async (t) => {
  const snap = new Snapshot(
    desktop(`<pb-window aria-label="App" data-pb-id="n0" data-pb-box="0,0,400,300">
      <pb-pane aria-label="Panel" data-pb-id="n1" data-pb-box="0,0,200,200">
        <button aria-label="Go" data-pb-id="n2" data-pb-box="10,10,80,30">Go</button>
      </pb-pane>
    </pb-window>`),
  );
  assert.deepEqual(
    snap.at(20, 20).map((n) => n.name),
    ['Go', 'Panel', 'App'],
  );
  assert.deepEqual(
    snap.at(95, 20, { buffer: 6, count: 1 }).map((n) => n.name),
    ['Go'],
  );
  assert.deepEqual(snap.at(500, 500), []);
  const { tempDir } = await import('../../scripts/testkit.ts');
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { main } = await import('../cli/index.ts');
  const cwd = tempDir(t, 'pb-at-');
  writeFileSync(join(cwd, 's.json'), JSON.stringify(snap.file));
  const r = await main(['snapshot', 'at', 's.json', '20', '20', '--count', '1'], {
    out: () => {},
    cwd,
    env: {},
  });
  assert.equal((r.items![0] as { name: string }).name, 'Go');
});
