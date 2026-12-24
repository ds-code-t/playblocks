import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pressOn } from './faces.ts';
import { graftHost, graftPage } from './graft.ts';
import { apartMark, type HeldRead, heldRead, holdRead } from './held.ts';
import { queryOne } from './query.ts';
import { Snapshot } from './snapshot.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const desktop = {
  v: 1 as const,
  kind: 'desktop' as const,
  viewport: { width: 800, height: 600 },
  html: `<pb-window data-pb-id="n0" aria-label="Shop App" data-pb-box="0,0,800,600">
    <button data-pb-id="n1" aria-label="Back" data-pb-box="0,0,60,40">Back</button>
    <pb-pane data-pb-id="n2" aria-label="Web" data-pb-box="0,40,800,560"><pb-text data-pb-id="n3" data-pb-box="10,50,100,20">Buy</pb-text></pb-pane>
  </pb-window>`,
};
const page = {
  v: 1 as const,
  kind: 'browser' as const,
  viewport: { width: 400, height: 280 },
  meta: { url: 'app://shop/', title: 'Shop' },
  html: `<html><body><h1 data-pb-id="n1" data-pb-box="10,10,200,30">Shop</h1>
    <button data-pb-id="n2" data-pb-box="20,100,80,30" data-pb-hit="0" data-pb-cover="n3">Hidden</button>
    <button data-pb-id="n3" data-pb-box="10,90,200,60">Buy</button></body></html>`,
};

test('the embedded web graft: the page replaces the tree view of it, moved and scaled into the window', () => {
  const host = graftHost(
    [
      { ref: 'n0', type: 'Window', rect: [0, 0, 800, 600] },
      { ref: 'n2', type: 'Pane', rect: [0, 40, 800, 560] },
    ],
    page.viewport,
    2,
  );
  assert.deepEqual(host, { ref: 'n2', rect: [0, 40, 800, 560] });
  const merged = new Snapshot(graftPage(desktop, page, 'w0', { host: 'n2', x: 0, y: 40, scale: 2 }));
  const buy = merged.node(queryOne(merged, 'the "Buy" Button').ref);
  assert.equal(buy.ref, 'w0n3');
  assert.deepEqual(buy.box, { x: 20, y: 220, w: 400, h: 120 });
  // The tree's own copy of the web content gave way; the window's own controls stay.
  assert.equal(merged.nodes.filter((n) => n.text === 'Buy' || n.name === 'Buy').length, 1);
  assert.ok(merged.byRef.has('n1'));
  // Covers keep pointing in the page.
  assert.equal(merged.node('w0n2').reveal?.[0]?.target, 'w0n3');
  assert.equal(merged.file.sources?.at(-1)?.name, 'cdp');
  assert.ok(merged.nodes.some((n) => n.src === 'cdp'));
});

test('what the reads of the window and of its page hold goes with the graft, each under its own ref', () => {
  const read = (
    values: [string, string][],
    drawn: [string, string][] = [],
    attributes: [string, Map<string, string>][] = [],
  ) => ({ values: new Map(values), drawn: new Map(drawn), attributes: new Map(attributes) });
  const whole = new Map([['href', 'data:text/csv,Ada']]);
  const at = { host: 'n2', x: 0, y: 40, scale: 2 };
  const merged = graftPage(
    holdRead(
      { ...desktop },
      read([
        ['n1', 'the whole of a value'],
        ['n2', "the tree's word for the page"],
      ]),
    ),
    holdRead({ ...page }, read([['n2', 'a secret']], [['n1', 'SHOP']], [['n3', whole]])),
    'w0',
    at,
  );
  assert.deepEqual(
    heldRead(merged),
    read(
      [
        ['n1', 'the whole of a value'],
        ['w0n2', 'a secret'],
      ],
      [['w0n1', 'SHOP']],
      [['w0n3', whole]],
    ),
  );
  assert.equal(new Snapshot(merged).node('w0n1').text, 'SHOP');
  assert.equal(heldRead(graftPage(desktop, page, 'w0', at)), undefined, 'neither was read just now');
});

test('words nobody sees in the page of a window are in the text of nothing round them', () => {
  const read: HeldRead = {
    values: new Map(),
    drawn: new Map([
      ['n1', 'Total pounds'],
      ['n2', 'pounds'],
    ]),
    less: (away) => (away.has('n2') ? [['n1', 'Total']] : []),
  };
  const html = `<html><body><p data-pb-id="n1" data-pb-box="10,10,200,30">Total <i data-pb-id="n2" data-pb-clipped="1" data-pb-box="10,10,1,1">pounds</i></p></body></html>`;
  const s = new Snapshot(
    graftPage(desktop, holdRead({ ...page, html }, read), 'w0', { host: 'n2', x: 0, y: 40, scale: 1 }),
  );
  assert.deepEqual([s.node('w0n1').text, s.node('w0n2').text], ['Total', 'pounds']);
});

test('the words of a frame in the page of a window are in what stands round it, and a thing of no size is pressed there', () => {
  const html = `<html><body><main data-pb-id="n1" data-pb-box="10,10,200,90">Pay <iframe data-pb-id="n2" data-pb-box="10,30,90,40"><pb-frame data-pb-id="f2n1" data-pb-box="10,30,90,40">by card</pb-frame></iframe>
    <b data-pb-id="n3" data-pb-box="10,75,60,20" data-pb-flat="n1" data-pb-spot="30,75">Kept</b></main></body></html>`;
  const drawn = new Map([
    ['n1', `Pay\n${apartMark('n2')}\nKept`],
    ['f2n1', 'by card'],
  ]);
  const whole = new Snapshot(
    graftPage(desktop, holdRead({ ...page, html }, { values: new Map(), drawn }), 'w0', {
      host: 'n2',
      x: 0,
      y: 40,
      scale: 1,
    }),
  );
  assert.equal(whole.node('w0n1').text, 'Pay\nby card\nKept');
  assert.deepEqual(pressOn(whole, whole.node('w0n3')), { ref: 'w0n1', spot: { x: 30, y: 75 } });
});
