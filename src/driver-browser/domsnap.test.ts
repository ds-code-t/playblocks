import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { RECIPES } from '../snapshot/index.ts';
import { decodePng } from '../select/index.ts';
import {
  averageColour,
  textShowing,
  asPages,
  hoverRulesIn,
  letterRulesIn,
  promptRulesIn,
  promptSeen,
  imageColourOf,
  readDomTree,
} from './domsnap.ts';

test('the rules that give a placeholder letters of its own, by the field they are for', () => {
  const css = `/* .no::placeholder { text-transform: uppercase } */
    .a::placeholder, .b input::-webkit-input-placeholder, .c { color: red; text-transform: uppercase }
    @media (min-width: 10px) { ::placeholder { text-transform: none } }
    .d::placeholder { color: red } .e { text-transform: lowercase }`;
  assert.deepEqual(letterRulesIn(css, 'placeholder'), [
    { on: '.a', letters: 'uppercase' },
    { on: '.b input', letters: 'uppercase' },
    { on: '*', letters: 'none' },
  ]);
  assert.deepEqual(letterRulesIn('.a { text-transform: uppercase }', 'placeholder'), []);
  // The first line of a block, in both ways to write it.
  assert.deepEqual(
    letterRulesIn(
      '.a::first-line, p:first-line { text-transform: uppercase } .b::first-line { color: red }',
      'first-line',
    ).map((r) => r.on),
    ['.a', 'p'],
  );
});

test('the rules that may leave nothing of a placeholder to see, by the field they are for', () => {
  const on = (css: string) => promptRulesIn(css).flatMap((r) => (r.fades ? [r.on] : []));
  assert.deepEqual(
    on(`.a::placeholder { color: transparent } .b::placeholder { color: #999 } .c::placeholder { opacity: 1 }
      .d::placeholder { opacity: 0 !important } .e::placeholder { opacity: .5 } .f::placeholder { visibility: hidden }
      .g::placeholder { -webkit-text-fill-color: rgba(1, 2, 3, 0) } .h::placeholder { color: rgb(0 0 0 / 0%) }
      .i::placeholder { color: #0000 } .j::placeholder { color: #00000003 } .k::placeholder { color: #000 }
      .l::placeholder { opacity: 4% } .m::placeholder { opacity: 50% }`),
    ['.a', '.d', '.f', '.g', '.h', '.i', '.j', '.l'],
  );
  // The others are told too, since one of them may have the last word.
  assert.deepEqual(promptRulesIn('.a::placeholder { color: gray } .b::placeholder { font-size: 9px }'), [
    { on: '.a', fades: false },
  ]);
  // Any field in a part of the page, and any at all.
  assert.deepEqual(on('.a ::placeholder, .b > ::placeholder, ::placeholder { opacity: 0 }'), [
    '.a *',
    '.b > *',
    '*',
  ]);
  // The label's place: a rule for the field while its placeholder shows is none for the placeholder.
  assert.deepEqual(on('.a:placeholder-shown + label { opacity: 0 } .placeholder { color: transparent }'), []);
  // A field named with a comma in it, and a rule written in another, in what a query of the screen holds.
  assert.deepEqual(on(':is(.a, .b) input::placeholder, .c::placeholder { color: transparent }'), [
    ':is(.a, .b) input',
    '.c',
  ]);
  assert.deepEqual(
    on(`@layer utilities { @media (width > 1px) { .a, .b { color: red; &::placeholder { color: transparent } }
      .c { .d & { &::placeholder { @media (hover: hover) { color: transparent } } } } } }`),
    [':is(.a, .b)', ':is(.d :is(.c))'],
  );
});

test('a placeholder is seen by its colour, its opacity and whether it is hidden', () => {
  const drawn = { visibility: 'visible', opacity: '1', '-webkit-text-fill-color': 'rgb(117, 117, 117)' };
  assert.equal(promptSeen(drawn), true);
  assert.equal(promptSeen({ ...drawn, visibility: 'hidden' }), false);
  assert.equal(promptSeen({ ...drawn, opacity: '0.04' }), false);
  assert.equal(promptSeen({ ...drawn, opacity: '0.42' }), true);
  assert.equal(promptSeen({ ...drawn, '-webkit-text-fill-color': 'rgba(0, 0, 0, 0)' }), false);
});

test('hover rules that show content are read from a style sheet', () => {
  const on = (css: string) => hoverRulesIn(css).map((r) => (r.turns ? `${r.on} turns` : r.on));
  assert.deepEqual(
    on(
      '/* x */ .menu:hover .items { display: block } a:hover { color: red } @media (x) { .m:hover > ul { opacity: 1 } }',
    ),
    ['.menu:hover .items', '.m:hover > ul'],
  );
  // One that turns something round shows its other side; one that turns it in its place shows nothing.
  assert.deepEqual(
    on(
      '.a:hover .in { transform: rotateY(180deg) } .b:hover .in { rotate: x 180deg } .c:hover .in { transform: rotate(90deg) }',
    ),
    ['.a:hover .in turns', '.b:hover .in turns'],
  );
  // A comma in brackets, in a name or in a text parts nothing.
  assert.deepEqual(
    on(
      String.raw`:is(.a, .b):hover .x, .c .x, .d\,e:hover [title="a, b"] { visibility: visible } .f:hover .x { opacity: 0% }`,
    ),
    [':is(.a, .b):hover .x', String.raw`.d\,e:hover [title="a, b"]`],
  );
});

test('a rule that stands in another is read as it is by itself', () => {
  const on = (css: string) => hoverRulesIn(css).map((r) => r.on);
  assert.deepEqual(on('.row, .line { color: red; &:hover .x { display: block } }'), [
    ':is(.row, .line):hover .x',
  ]);
  assert.deepEqual(on('.row { &:hover { .x { opacity: 1 } > .y { opacity: .5 } color: red } }'), [
    ':is(:is(.row):hover) .x',
    ':is(:is(.row):hover) > .y',
  ]);
  assert.deepEqual(on('.x { .row:hover & { display: flex } .z:hover { display: grid } }'), [
    '.row:hover :is(.x)',
    ':is(.x) .z:hover',
  ]);
  // As Tailwind writes them, with a letter that a name is not written with.
  assert.deepEqual(
    on(String.raw`@layer utilities { .group-hover\:block { &:is(:where(.group):hover *) { @media (hover: hover) { display: block; } } }
      .group-hover\:opacity-100 { &:is(:where(.group):hover *) { @media (hover: hover) { opacity: 100%; } } } }`),
    [
      String.raw`:is(.group-hover\:block):is(:where(.group):hover *)`,
      String.raw`:is(.group-hover\:opacity-100):is(:where(.group):hover *)`,
    ],
  );
  // What is no rule of an element's, and what a rule says behind one that stands in it.
  assert.deepEqual(
    on(
      '@import "a:hover{"; @keyframes k { from { display: block } } @font-face { src: url(a:hover) } .a:hover .x { .y { color: red } display: block }',
    ),
    ['.a:hover .x'],
  );
});

test('a sheet with a long picture written into it is read in no time', () => {
  const picture = `.y { src: url("data:image/svg+xml,<style>.a{fill:red}</style>${'A'.repeat(400_000)}") }`;
  const t = performance.now();
  assert.deepEqual(
    letterRulesIn(`${picture} .x::placeholder { text-transform: none } ${picture}`, 'placeholder').map(
      (r) => r.on,
    ),
    ['.x'],
  );
  assert.deepEqual(
    hoverRulesIn(`${picture} .x:hover .in { display: block } ${picture}`).map((r) => r.on),
    ['.x:hover .in'],
  );
  // Tried from every letter of the picture it takes minutes.
  assert.ok(performance.now() - t < 2000);
});

test('a drawing and a page served as XML are made a page as any other', () => {
  /** A reply of one document: each node by its parent, its type and its name. */
  const names = (nodes: [parent: number, type: number, name: string][]) => {
    const strings = [...new Set(nodes.map((n) => n[2]))];
    const reply = {
      strings,
      documents: [
        {
          nodes: {
            parentIndex: nodes.map((n) => n[0]),
            nodeType: nodes.map((n) => n[1]),
            nodeName: nodes.map((n) => strings.indexOf(n[2])),
          },
        },
      ],
    };
    const [{ nodes: N }] = asPages(reply as never).documents;
    return N.nodeName.map((n, i) => `${N.nodeType[i]} ${reply.strings[n]}`).join(', ');
  };
  // Its document stands as the root; what is of a page in it is named so.
  assert.equal(
    names([
      [-1, 9, '#document'],
      [0, 8, '#comment'],
      [0, 1, 'svg'],
      [2, 1, 'a'],
      [2, 1, 'foreignObject'],
      [4, 1, 'button'],
      [5, 3, '#text'],
      [5, 1, 'svg'],
      [7, 1, 'text'],
    ]),
    '1 HTML, 8 #comment, 1 svg, 1 a, 1 foreignObject, 1 BUTTON, 3 #text, 1 svg, 1 text',
  );
  assert.equal(
    names([
      [-1, 9, '#document'],
      [0, 1, 'html'],
      [1, 1, 'body'],
      [2, 1, '::before'],
      [2, 1, 'svg'],
      [4, 1, 'a'],
    ]),
    '9 #document, 1 HTML, 1 BODY, 1 ::before, 1 svg, 1 a',
  );
  assert.equal(
    names([
      [-1, 9, '#document'],
      [0, 1, 'HTML'],
      [1, 1, 'svg'],
    ]),
    '9 #document, 1 HTML, 1 svg',
  );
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
  assert.equal(averageColour(decodePng(png(8, 8, [196, 91, 45]))), '196,91,45');
  assert.equal(
    imageColourOf(`url("data:image/png;base64,${png(8, 8, [196, 91, 45]).toString('base64')}")`),
    '196,91,45',
  );
  assert.equal(
    imageColourOf(`url("data:image/svg+xml,%3Csvg%3E%3Crect fill=%22%23c45b2d%22/%3E%3C/svg%3E")`),
    '196,91,45',
  );
  assert.equal(imageColourOf('url(https://x/y.png)'), undefined);
});

test('a DOMSnapshot reply becomes canonical markup: boxes, hidden, values, covers, refs by live element', () => {
  const stringsOf = (sheet: string) => [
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
    sheet,
    '0px',
  ];
  /** The line round the letters: none. */
  const NO_LINE = 22;
  const st = (display: number, colour = 12) => [
    display,
    8,
    9,
    10,
    8,
    8,
    10,
    11,
    NO_LINE,
    11,
    10,
    colour,
    10,
    10,
    14,
    10,
    14,
    13,
    14,
    10,
    7,
    15,
  ];
  const replyOf = (sheet: string) => ({
    strings: stringsOf(sheet),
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
          isClickable: { index: [2, 3, 5, 6] },
        },
        layout: {
          nodeIndex: [0, 1, 2, 3, 4, 5, 6],
          styles: [st(7), st(7), st(7), st(7), st(7), st(7), st(7, 21)],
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
  });
  const read = (sheet: string) => {
    const tree = readDomTree(replyOf(sheet) as never, {
      maxHits: 100,
      closedRoots: true,
      viewport: { width: 800, height: 600 },
    });
    return { ...tree, ...tree.write() };
  };
  const r = read('rgb(255, 255, 255)');
  assert.match(
    r.html,
    /<button data-pb-id="n4"[^>]*data-pb-box="10,10,60,20"[^>]*data-pb-hit="0" data-pb-veil="1" data-pb-cover="n7"/,
  );
  // A clear sheet hides nothing, and takes the click; a tint hides as much as its colour says.
  assert.match(
    read('rgba(0, 0, 0, 0)').html,
    /<button [^>]*data-pb-hit="0" data-pb-veil="0" data-pb-taker="n7"/,
  );
  assert.match(
    read('rgba(0, 0, 0, 0.4)').html,
    /<button [^>]*data-pb-hit="0" data-pb-veil="0.4" data-pb-cover="n7">/,
  );
  assert.match(r.html, /<input data-pb-id="n6"[^>]*data-pb-value="typed"/);
  // A click handler is said of a plain element only: a button and a field are clicked anyway.
  assert.match(r.html, /<div data-pb-id="n7"[^>]* data-pb-click="1"/);
  assert.equal(r.html.match(/ data-pb-click=/g)?.length, 1);
  // Each element's ref is made from its backend node id, whatever its place in the page.
  assert.deepEqual(r.refs, ['n2', 'n3', 'n4', 'n6', 'n7']);
});

// The kept page (fixtures/reader.html: labels three ways, typed text areas, shadow roots, a frame, a
// cover, links and labels over two lines, a hover rule, the top layer, a focused field) as DevTools' reply, and the markup written
// from it. `node scripts/reader-fixture.ts` makes the reply again; `--markup` the markup too.
test('the kept page: its reply gives the kept markup, byte for byte', () => {
  const dir = join(import.meta.dirname, 'fixtures');
  const kept = JSON.parse(readFileSync(join(dir, 'reader.reply.json'), 'utf8'));
  const tree = readDomTree(kept.reply, {
    maxHits: RECIPES.step.hits,
    closedRoots: true,
    viewport: kept.viewport,
    topLayer: new Set(kept.top),
    focused: kept.focused,
    given: new Map(kept.given),
    hoverRules: kept.hoverRules,
  });
  const r = tree.write();
  // What the step reads before the markup is written: the lists it reads live, and what a drawing needs.
  assert.equal(tree.refs.length, (r.html.match(/ data-pb-id="/g) ?? []).length);
  assert.ok(
    tree.undrawable.some((p) => r.html.includes(`<iframe data-pb-id="${p.ref}"`)),
    'the frame, to picture',
  );
  assert.equal(tree.write(), r, 'written once');
  assert.equal(r.html, readFileSync(join(dir, 'reader.markup.html'), 'utf8'));
  // What the page is there for, each seen in the markup.
  assert.match(r.html, /<input [^>]*id="name"[^>]*data-pb-shown="Name"/);
  assert.match(r.html, /<input [^>]*type="email"[^>]*data-pb-shown="Email \| you@example.test"/);
  assert.match(
    r.html,
    /<input [^>]*aria-labelledby="street-a street-b missing-id" data-pb-shown="Street \| and number"/,
  );
  assert.match(r.html, /<input [^>]*id="twin" data-pb-shown="First twin \| Second twin"/);
  assert.match(r.html, /<textarea [^>]*id="notes"[^>]*data-pb-value="typed notes">starting text</);
  assert.match(r.html, /<textarea [^>]*data-pb-closed="1"[^>]*data-pb-value="typed in closed">closed start</);
  assert.match(r.html, /<input [^>]*id="in-open"[^>]*data-pb-focused="1"/);
  assert.match(r.html, /<input data-pb-id="f\d+n\d+" id="card" data-pb-shown="Card name"/);
  // What stands beside a link or a label that runs over two lines is not under it; under a cover it is.
  for (const seen of ['a [^>]*href="#terms"', 'a [^>]*href="#privacy"', 'input [^>]*type="checkbox"'])
    for (const [tag] of r.html.matchAll(new RegExp(`<${seen}[^>]*>`, 'g')))
      assert.match(tag, /data-pb-hit="5"/, tag);
  assert.match(
    r.html,
    /<button [^>]*class="under"[^>]*data-pb-hit="0" data-pb-veil="1" data-pb-cover="n\d+">Under</,
  );
});

test("a style's letters: the markup holds the words as a person reads them, and a field's value as it is held", () => {
  const html = readFileSync(join(import.meta.dirname, 'fixtures', 'reader.markup.html'), 'utf8');
  const part = html.slice(html.indexOf('class="capitals"'));
  for (const seen of [
    />READ AS DRAWN<\/p>/, // its first letter is drawn apart
    /data-pb-shown="PAY NOW"[^>]*>PAY NOW<\/button>/,
    /<input [^>]*value="Place order" data-pb-words="PLACE ORDER" data-pb-shown="PLACE ORDER"/,
    /<input [^>]*placeholder="Find a shop" data-pb-words="FIND A SHOP" data-pb-shown="FIND A SHOP"/,
    /<textarea [^>]*data-pb-value="kept as held">kept as held</,
    /<select [^>]*data-pb-value="NAVY BLUE">/,
    /<option [^>]*>RED<\/option><option [^>]*selected="">NAVY BLUE<\/option>/,
    /<span [^>]*hidden=""[^>]*>NOT YET<\/span>/, // not laid out: its style's letters all the same
  ])
    assert.match(part, seen);
});

test("where a text shows: a hit for each box, by document, in the reply's own pixels", () => {
  // A page scrolled 40 down, with a frame of the same process and a frame of another.
  const strings = [
    '#document',
    'P',
    '#text',
    'the secret',
    'IFRAME',
    'INPUT',
    'typed secret',
    'SELECT',
    'OPTION',
  ];
  const doc = (nodes: object, layout: object, scroll = 0) => ({
    nodes,
    layout,
    scrollOffsetX: 0,
    scrollOffsetY: scroll,
  });
  const reply = {
    strings,
    documents: [
      doc(
        {
          parentIndex: [-1, 0, 1, 0, 0, 0, 5, 6, 0],
          nodeType: [9, 1, 3, 1, 1, 1, 1, 3, 1],
          nodeName: [0, 1, 2, 4, 5, 7, 8, 2, 4],
          nodeValue: [-1, -1, 3, -1, -1, -1, -1, 3, -1],
          backendNodeId: [1, 2, 3, 4, 5, 6, 7, 8, 9],
          attributes: [[], [], [], [], [], [], [], [], []],
          inputValue: { index: [4], value: [6] },
          contentDocumentIndex: { index: [3], value: [1] },
        },
        {
          nodeIndex: [0, 1, 2, 3, 4, 5, 8],
          styles: [[], [], [], [], [], [], []],
          bounds: [
            [0, 0, 800, 600],
            [20, 100, 400, 36],
            [20, 100, 160, 34],
            [100, 300, 640, 240],
            [20, 200, 300, 40],
            [20, 260, 300, 40],
            [20, 560, 300, 100],
          ],
          text: [-1, -1, 3, -1, -1, -1, -1],
        },
        40,
      ),
      doc(
        {
          parentIndex: [-1, 0, 1],
          nodeType: [9, 1, 3],
          nodeName: [0, 1, 2],
          nodeValue: [-1, -1, 3],
          backendNodeId: [10, 11, 12],
          attributes: [[], [], []],
        },
        {
          nodeIndex: [0, 2],
          styles: [[], []],
          bounds: [
            [0, 0, 600, 200],
            [30, 16, 160, 34],
          ],
        },
      ),
    ],
  };
  const found = textShowing(reply as never, { holds: (text) => text.includes('secret') });
  assert.deepEqual(
    found.hits.map(({ doc, box }) => ({ doc, box })),
    [
      { doc: 0, box: { x: 20, y: 60, w: 160, h: 34 } }, // the text, scrolled
      { doc: 0, box: { x: 20, y: 220, w: 300, h: 40 } }, // the dropdown that draws its chosen option
      { doc: 0, box: { x: 20, y: 160, w: 300, h: 40 } }, // the field's typed value
      { doc: 1, box: { x: 30, y: 16, w: 160, h: 34 } }, // in the frame, in the frame's own window
    ],
  );
  assert.deepEqual(
    [...found.frames],
    [[1, { backend: 4, doc: 0, zoom: 1 }]],
    'the second document sits in the frame element 4',
  );
  assert.deepEqual(
    found.hosts,
    [{ backend: 9, doc: 0, zoom: 1 }],
    'a frame with no document here belongs to another process',
  );
  assert.deepEqual(textShowing(reply as never, { holds: () => false }).hits, []);
});
