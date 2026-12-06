import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync, inflateSync } from 'node:zlib';
import { averagePng, hoverRulesIn, imageColourOf, serializeDomSnapshot } from './domsnap.ts';

test('hover rules that show content are read from a style sheet', () => {
  const rules = hoverRulesIn(
    '/* x */ .menu:hover .items { display: block } a:hover { color: red } @media (x) { .m:hover > ul { opacity: 1 } }',
  );
  assert.deepEqual(rules, [
    { full: '.menu .items', host: '.menu' },
    { full: '.m > ul', host: '.m' },
  ]);
});

function png(w: number, h: number, rgb: [number, number, number]): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(rgb, y * (w * 3 + 1) + 1 + x * 3);
  const chunk = (t: string, b: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(b.length);
    return Buffer.concat([len, Buffer.from(t), b, Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

test('a small PNG averages to its colour; a one-colour SVG is that colour', () => {
  assert.equal(averagePng(png(8, 8, [196, 91, 45]), inflateSync), '196,91,45');
  assert.equal(
    imageColourOf(
      `url("data:image/svg+xml,%3Csvg%3E%3Crect fill=%22%23c45b2d%22/%3E%3C/svg%3E")`,
      inflateSync,
    ),
    '196,91,45',
  );
  assert.equal(imageColourOf('url(https://x/y.png)', inflateSync), undefined);
});

test('a DOMSnapshot reply becomes canonical markup: boxes, hidden, values, covers', () => {
  const strings = [
    '#document',
    'HTML',
    'BODY',
    'BUTTON',
    '#text',
    'Save',
    'DIV',
    'block',
    'visible',
    '1',
    'none',
    'rgb(0, 0, 0)',
    'rgba(0, 0, 0, 0)',
    '16px',
    'auto',
    'static',
    'INPUT',
    'typed',
    'id',
    'cover',
    'hidden',
  ];
  const st = (display: number) =>
    [display, 8, 9, 10, 8, 8, 10, 11, 12, 10, 10, 14, 13, 14, 10, 7, 15].map((x, i) => (i === 7 ? 11 : x));
  const reply = {
    strings,
    documents: [
      {
        documentURL: -1,
        title: -1,
        frameId: -1,
        nodes: {
          parentIndex: [-1, 0, 1, 2, 3, 2, 2],
          nodeType: [9, 1, 1, 1, 3, 1, 1],
          nodeName: [0, 1, 2, 3, 4, 16, 6],
          nodeValue: [-1, -1, -1, -1, 5, -1, -1],
          backendNodeId: [1, 2, 3, 4, 5, 6, 7],
          attributes: [[], [], [], [], [], [], [18, 19]],
          inputValue: { index: [5], value: [17] },
        },
        layout: {
          nodeIndex: [0, 1, 2, 3, 4, 5, 6],
          styles: [st(7), st(7), st(7), st(7), st(7), st(7), st(7)],
          bounds: [
            [0, 0, 800, 600],
            [0, 0, 800, 600],
            [0, 0, 800, 600],
            [10, 10, 60, 20],
            [12, 12, 30, 16],
            [10, 40, 100, 20],
            [0, 0, 800, 30],
          ],
          paintOrders: [0, 1, 2, 3, 3, 4, 9],
        },
        scrollOffsetX: 0,
        scrollOffsetY: 0,
      },
    ],
  };
  const r = serializeDomSnapshot(reply as never, {
    maxHits: 100,
    closedRoots: true,
    viewport: { width: 800, height: 600 },
  });
  assert.match(
    r.html,
    /<button data-pb-id="n2"[^>]*data-pb-box="10,10,60,20"[^>]*data-pb-hit="\d" data-pb-cover="n4"/,
  );
  assert.match(r.html, /<input data-pb-id="n3"[^>]*data-pb-value="typed"/);
  assert.equal(r.backend.get('n2'), 4);
});
