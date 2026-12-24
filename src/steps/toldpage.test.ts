// A page as it may be told: a known secret masked as the kept page masks it, everything else as it was read.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holdRead, outlineLines, Snapshot, type SnapshotFile, writtenOf } from '../snapshot/index.ts';
import { addSecret } from '../template/index.ts';
import { toldPage } from './frames.ts';
import { keptReport } from './maskshot.ts';

const LONG = 'word '.repeat(60).trim();
const page = (value: string): Snapshot => {
  const file: SnapshotFile = {
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<html data-pb-id="n0"><body data-pb-id="n1" data-pb-box="0,0,800,600"><h1 data-pb-id="n2" data-pb-box="0,0,100,20">Orders</h1><button data-pb-id="n83017" data-pb-box="83017,20,100,20">${'A name that is long enough to be cut in the middle of what it says of '}${value}</button><p data-pb-id="n4" data-pb-box="0,40,100,20">cut ${value.slice(0, 2)}<b data-pb-id="n5" data-pb-box="30,40,20,20">${value.slice(2)}</b></p><p data-pb-id="n6" data-pb-box="0,60,100,20">${LONG}</p></body></html>`,
    meta: { url: `https://shop.test/?q=${value}`, title: 'Orders' },
  };
  const drawn = new Map([
    ['n2', 'ORDERS'],
    ['n4', `CUT ${value}`],
    ['n5', value.slice(2)],
  ]);
  return new Snapshot(holdRead(file, { values: new Map(), drawn }));
};

test('a page is told with a secret masked before a line is cut, its other texts as they are drawn, its refs its own', () => {
  const read = page('83017');
  assert.equal(toldPage(read), read, 'nothing says that it is a secret');
  addSecret('83017');
  const told = toldPage(read);
  assert.equal(toldPage(read), told, 'made once for the masks there are');
  assert.equal(read.node('n4').text, 'CUT 83017', 'the read is left as it is: a step finds and checks in it');
  assert.equal(told.file.meta?.url, 'https://shop.test/?q=******');
  assert.doesNotMatch(told.nodes.map((n) => `${n.name} ${n.text} ${n.value ?? ''}`).join('\n'), /83|017/);
  assert.equal(told.node('n2').text, 'ORDERS');
  assert.equal(told.node('n6').text, LONG);
  assert.deepEqual(told.node('n83017').box, { x: 83017, y: 20, w: 100, h: 20 });
  assert.match(outlineLines(told, { fp: false }).join('\n'), /n83017 button "A name .* of \*{6}/);
  assert.equal(toldPage(page('none')).node('n4').text, 'CUT none');
});

test('a long value and a long attribute are asked whole of a page as it is told, a secret in them masked', () => {
  const [log, key] = ['one more line of the log, '.repeat(40), 'Wren-5521'];
  const fields = `<textarea data-pb-id="n7" data-pb-box="0,80,100,20" aria-label="Log" data-pb-value="one…" data-pb-value-length="1100"></textarea><i data-pb-id="n8" data-pb-short="data-note" data-note="one…">x</i><input data-pb-id="n9" data-pb-box="0,99,100,20" type="password" data-pb-secret="1" data-pb-value="******">`;
  const file = page(key).file;
  const read = new Snapshot(
    holdRead(
      { ...file, html: file.html.replace('</body>', `${fields}</body>`) },
      {
        values: new Map([
          ['n7', `${log}${key} done`],
          ['n9', 'a password'],
        ]),
        attributes: new Map([['n8', new Map([['data-note', `${log}${key} end`]])]]),
        drawn: new Map(),
      },
    ),
  );
  addSecret(key);
  const told = toldPage(read);
  assert.notEqual(told, read);
  assert.equal(told.heldValue(told.node('n7')), `${log}****** done`);
  assert.equal(told.heldValue(told.node('n9')), '******');
  assert.equal(writtenOf(told.doc).attribute(told.node('n8').el, 'data-note'), `${log}****** end`);
});

test('a report of another program keeps no secret, and none of its pictures of the page while one may show', () => {
  addSecret('Kite-771');
  const kept = keptReport(
    '<img src="data:image/jpeg;base64,AAAA+/=="><svg/><img src="data:image/svg+xml;base64,BB"> Kite-771',
  );
  assert.match(
    kept,
    /^<img src="data:image\/gif;base64,[\w+/=]+"><svg\/><img src="data:image\/svg\+xml;base64,BB"> \*{6}$/,
  );
});
