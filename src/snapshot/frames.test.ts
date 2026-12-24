// Frames: one way a page is stored, and the Drawable copy drawn from one.
import assert from 'node:assert/strict';
import { cpSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { encodePng } from '../select/index.ts';
import {
  assetIn,
  assetName,
  drawFrame,
  frameFile,
  frameOf,
  keepFramesAgain,
  packFrame,
  readFrame,
  savedFrame,
  saveFrame,
  storeAsset,
  storeFrame,
} from './frames.ts';
import type { SnapshotFile } from './model.ts';
import { Snapshot } from './snapshot.ts';

const PNG = Buffer.from('a picture');
const CSS = Buffer.from('h1 { color: green } .card { background: url("https://app.test/bg.png") }');
const png = assetName(PNG, 'image/png');
const css = assetName(CSS, 'text/css');

const capture: SnapshotFile = {
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<html data-pb-id="n0"><head data-pb-id="n1"><title data-pb-id="n2">Desk</title></head><body data-pb-id="n3" data-pb-box="0,0,800,600">
<h1 data-pb-id="n4" data-pb-box="0,0,100,20" style="margin: 0">Orders</h1><img data-pb-id="n5" src="/logo.png" alt="Logo" data-pb-box="0,20,10,10">
<input data-pb-id="n6" id="name" data-pb-value="Ada" data-pb-box="0,40,100,20"><input data-pb-id="n7" type="checkbox" data-pb-checked="true">
<select data-pb-id="n8" data-pb-value="Blue"><option data-pb-id="n9">Red</option><option data-pb-id="n10" selected="">Blue</option></select>
<textarea data-pb-id="n11" data-pb-value="a note"></textarea><canvas data-pb-id="n12" data-pb-box="0,80,40,20"></canvas>
<img data-pb-id="n13" src="https://elsewhere.test/x.png" alt="Unknown"><a data-pb-id="n14" href="javascript:go()">Go</a><div data-pb-id="n15" class="card"></div></body></html>`,
  meta: { url: 'https://app.test/desk', title: 'Desk', capturedAt: '2026-01-01T00:00:00.000Z' },
  frame: { scroll: { x: 0, y: 0 }, scale: 1, treeAt: 123 },
  screenshot: 'data:image/jpeg;base64,AAAA',
  sources: [{ name: 'domsnapshot', ms: 5, nodes: 16 }],
};
const drawing = {
  sheets: [css],
  assets: { 'https://app.test/logo.png': png, 'https://app.test/bg.png': png },
  pictures: { n12: png },
};

test('a frame is the tree and its drawing: the same page twice is one frame, stored once, read as a snapshot', (t) => {
  const store = tempDir(t, 'pb-frames-');
  const a = frameOf(capture, drawing);
  // The capture's own notes and times are not the page.
  assert.equal(a.screenshot, undefined);
  assert.equal(a.sources, undefined);
  assert.equal(a.meta?.capturedAt, undefined);
  const b = frameOf(
    { ...capture, meta: { ...capture.meta, capturedAt: 'later' }, frame: { ...capture.frame!, treeAt: 999 } },
    drawing,
  );
  assert.equal(packFrame(a).id, packFrame(b).id);
  const id = storeFrame(store, packFrame(a).bytes);
  assert.equal(storeFrame(store, packFrame(b).bytes), id);
  assert.deepEqual(readdirSync(join(store, 'frames')), [`${id}.json.gz`]);
  const back = readFrame(frameFile(store, id));
  assert.equal(new Snapshot(back).nodes.find((n) => n.name === 'Orders')?.role, 'heading');
});

test('a query runs on a kept frame as on any snapshot; a picture operand says the frame has none', async (t) => {
  const store = tempDir(t, 'pb-frames-');
  const file = frameFile(store, storeFrame(store, packFrame(frameOf(capture, drawing)).bytes));
  const ask = (q: string) => main(['select', file, q], { out: () => {}, cwd: store, env: {} });
  const found = await ask('role=heading AND text=Orders');
  assert.ok(found.ok, JSON.stringify(found.err));
  assert.deepEqual(
    (found.items![0] as { matches: { ref: string }[] }).matches.map((m) => m.ref),
    ['n4'],
  );
  writeFileSync(
    join(store, 'logo.png'),
    encodePng({ width: 4, height: 4, data: new Uint8Array(64).fill(200) }),
  );
  const pictured = await ask('image=logo.png');
  assert.match(String(pictured.err?.cause), /saved without its screenshot/);
});

test('the store has no place for a second form of a page', (t) => {
  const store = tempDir(t, 'pb-frames-');
  const refused = (x: unknown, why: RegExp) =>
    assert.throws(() => storeFrame(store, gzipSync(JSON.stringify(x))), why);
  const a = frameOf(capture, drawing);
  // A page copied in the page's own world, with its own markup and a list of what it means.
  refused(
    {
      html: '<!doctype html><html><body><button>Pay</button></body></html>',
      title: 'Desk',
      url: 'x',
      items: [],
    },
    /it holds "title"/,
  );
  // A frame that carries another tree beside its own.
  refused({ ...a, copy: '<html><body>x</body></html>' }, /it holds "copy"/);
  refused({ ...a, items: [{ role: 'button', name: 'Pay' }] }, /it holds "items"/);
  // Markup that is not the canonical tree: no refs, scripts, declared shadow roots.
  refused({ ...a, html: '<html><body><button>Pay</button></body></html>' }, /not the canonical tree/);
  refused({ ...a, html: `${a.html}<script>go()</script>` }, /scripts or shadow roots/);
  refused(
    {
      ...a,
      html: a.html.replace('<h1', '<div><template shadowrootmode="open"><b>x</b></template></div><h1'),
    },
    /scripts or shadow roots/,
  );
  // A drawing that holds markup or text in place of the names of stored assets.
  refused({ ...a, drawing: { ...drawing, sheets: ['h1 { color: red }'] } }, /other than asset names/);
  refused({ ...a, drawing: { ...drawing, html: '<html></html>' } }, /a drawing of another shape/);
  assert.equal(existsSync(join(store, 'frames')), false);
  // Reading refuses the same.
  const f = join(store, 'other.json.gz');
  writeFileSync(f, gzipSync(JSON.stringify({ ...a, items: [] })));
  assert.throws(() => readFrame(f), /it holds "items"/);
});

test('a saved frame is a store of its own, with the assets it uses', (t) => {
  const store = tempDir(t, 'pb-frames-');
  const assets = new Map([
    [png, PNG],
    [css, CSS],
  ]);
  saveFrame(store, frameOf(capture, drawing), (n) => assets.get(n));
  saveFrame(store, frameOf(capture, drawing), (n) => assets.get(n));
  assert.equal(readdirSync(join(store, 'frames')).length, 1);
  assert.equal(savedFrame(store)?.meta?.title, 'Desk');
  assert.deepEqual(assetIn(store, css), CSS);
  assert.throws(() => storeAsset(store, '../escape.png', PNG), /not an asset's name/);
});

test('the Drawable copy: no scripts, the state written as values, every address an asset or nothing', () => {
  const assets = new Map([
    [png, PNG],
    [css, CSS],
  ]);
  const html = drawFrame(frameOf(capture, drawing), (n) => assets.get(n));
  const data = `data:image/png;base64,${PNG.toString('base64')}`;
  assert.match(html, /^<!doctype html><html/);
  assert.match(html, /<style>h1 \{ color: green \} \.card \{ background: url\("data:image\/png;base64,/);
  assert.ok(html.includes(`src="${data}" alt="Logo"`));
  assert.match(html, /<img src="" alt="Unknown"|<img[^>]*alt="Unknown"[^>]*src=""|src="" [^>]*alt="Unknown"/);
  assert.match(html, /<input value="Ada"[^>]*id="name"/);
  assert.match(html, /<input checked[^>]*type="checkbox"/);
  assert.match(html, /<option data-pb-id="n10" selected[^>]*>Blue<\/option>/);
  assert.match(html, />a note<\/textarea>/);
  assert.match(html, /<img[^>]*data-pb-was="canvas"[^>]*>/);
  assert.doesNotMatch(html, /javascript:/);
  assert.doesNotMatch(html, /data-pb-(value|box|checked)=/);
  assert.match(html, /style="margin: 0"/);
});

test('a copy puts back what the markup leaves out, but in a component, which draws what shows in it', () => {
  const left = (tags: string[]) => JSON.stringify(tags.map((t) => [t])).replaceAll('"', '&quot;');
  const row = (n: number) => `<b data-pb-id="n${n}">Row ${n}</b>`;
  const html = `<html data-pb-id="n0"><body data-pb-id="n1"><div data-pb-id="n2" data-pb-wrote="1 - 1" data-pb-left="${left(['script'])}">${row(3)}${row(4)}</div><x-list data-pb-id="n5" data-pb-wrote="1 - 1" data-pb-root="2" data-pb-left="${left(['script'])}">${row(6)}${row(7)}</x-list></body></html>`;
  const copy = drawFrame(frameOf({ ...capture, html }), () => undefined);
  assert.match(copy, /Row 3<\/b><template><\/template><b[^>]*>Row 4/);
  assert.match(copy, /Row 6<\/b><b[^>]*>Row 7/);
});

test('a page of frames is drawn with the picture of each where it stood', () => {
  const frame = (n: number, box: string) => `<frame data-pb-id="n${n}" data-pb-box="${box}">`;
  const html = `<html data-pb-id="n0"><head data-pb-id="n1"></head><frameset data-pb-id="n2" data-pb-box="0,0,800,600">${frame(3, '0,0,300,600')}<pb-frame data-pb-id="f3n1"><pb-body>Shop</pb-body></pb-frame><frameset data-pb-id="n4">${frame(12, '305,40,495,560')}</frameset></frameset></html>`;
  const copy = drawFrame(
    frameOf({ ...capture, html }, { ...drawing, pictures: { n3: png, n12: png } }),
    () => PNG,
  );
  assert.doesNotMatch(copy, /frameset|Shop/);
  const drawn = [...copy.matchAll(/<img [^>]*>/g)].map(([img]) => img);
  assert.equal(drawn.length, 2);
  assert.match(drawn[1]!, /left:305px;top:40px/);
  assert.match(drawn[1]!, /width="495"/);
});

test('a frame is stored as its changes against the frame before it, read back whole, and whole on navigation', (t) => {
  const store = tempDir(t, 'pb-frames-');
  const rows = (ticked: number, url = 'https://app.test/rows') =>
    frameOf({
      v: 1,
      kind: 'browser',
      viewport: { width: 800, height: 600 },
      html: `<html data-pb-id="n1"><body data-pb-id="n2" data-pb-box="0,0,800,600">${Array.from(
        { length: 40 },
        (_, i) =>
          `<label data-pb-id="n${10 + i}" data-pb-box="0,${i * 20},800,20">Row ${i} <input data-pb-id="n${100 + i}" type="checkbox" data-pb-checked="${i === ticked}" data-pb-box="700,${i * 20 + 2},16,16"></label>`,
      ).join('')}</body></html>`,
      meta: { url },
    });
  const a = rows(-1);
  const first = packFrame(a);
  assert.ok(first.whole);
  storeFrame(store, first.bytes);
  const b = rows(3);
  const second = packFrame(b, { id: first.id, frame: a, depth: first.depth });
  assert.ok(!second.whole, 'a tick is kept as changes');
  assert.ok(second.bytes.length < first.bytes.length / 2);
  assert.equal(storeFrame(store, second.bytes), second.id);
  assert.equal(JSON.stringify(readFrame(frameFile(store, second.id))), JSON.stringify(b));
  // The same frame's id whole or as changes: the same page twice is one frame.
  assert.equal(second.id, packFrame(b).id);
  // Another address is a navigation: whole.
  assert.ok(packFrame(rows(4, 'https://app.test/other'), { id: second.id, frame: b, depth: 1 }).whole);
  // One of a try written again keeps its id, and those kept as changes against it read as they were, one of
  // another try that shares it too.
  const other = rows(5);
  const third = packFrame(other, { id: first.id, frame: a, depth: first.depth });
  storeFrame(store, third.bytes);
  const without = (f: SnapshotFile) => ({ ...f, html: f.html.replace('Row 7 ', '****** ') });
  const tries = [[first.id, second.id], [first.id, third.id], [third.id]];
  const written = keepFramesAgain(store, [[first.id]], tries, without);
  assert.deepEqual([...written.keys()], [first.id, second.id, third.id]);
  // Read from another place, as a later process does: nothing of it is remembered there.
  const later = tempDir(t, 'pb-frames-');
  cpSync(store, later, { recursive: true });
  const read = (id: string) => JSON.stringify(readFrame(frameFile(later, id)));
  assert.deepEqual(
    [first.id, second.id, third.id].map(read),
    [without(a), b, other].map((f) => JSON.stringify(f)),
  );
  assert.equal(keepFramesAgain(store, [[second.id]], tries, (f) => f).size, 0);
  // Changes against a frame the store does not hold are refused.
  assert.throws(() => storeFrame(tempDir(t, 'pb-frames-'), second.bytes), /no frame|ENOENT|not/);
});
