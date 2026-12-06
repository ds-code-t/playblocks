import assert from 'node:assert/strict';
import { test } from 'node:test';
import { graftPage } from './graft.ts';
import { mapBox, spaceOfRef, spacesOf } from './spaces.ts';

test('spaces: screen, window and a grafted page form one tree; boxes map both ways (K2)', () => {
  const desktop = {
    v: 1 as const,
    kind: 'desktop' as const,
    viewport: { width: 800, height: 600 },
    frame: { scroll: { x: 0, y: 0 }, scale: 1.5, origin: { x: 100, y: 50 }, treeAt: 0 },
    html: '<pb-window data-pb-id="n0" data-pb-box="0,0,800,600"><pb-pane data-pb-id="n2" data-pb-box="0,40,800,560"></pb-pane></pb-window>',
  };
  const page = {
    v: 1 as const,
    kind: 'browser' as const,
    viewport: { width: 400, height: 280 },
    html: '<html><body><button data-pb-id="n3" data-pb-box="10,90,200,60">Buy</button></body></html>',
  };
  const merged = graftPage(desktop, page, 'w0', { host: 'n2', x: 0, y: 40, scale: 2 });
  const spaces = spacesOf(merged);
  assert.deepEqual(
    spaces.map((s) => `${s.id}:${s.kind}`),
    ['screen:screen', 'root:window', 'w0:web'],
  );
  assert.equal(spaceOfRef(spaces, 'w0n3').id, 'w0');
  assert.equal(spaceOfRef(spaces, 'n2').id, 'root');
  // The button as stored (window units) back in the page's own units, and on the screen.
  const stored = { x: 20, y: 220, w: 400, h: 120 };
  assert.deepEqual(mapBox(spaces, stored, 'root', 'w0'), { x: 10, y: 90, w: 200, h: 60 });
  assert.deepEqual(mapBox(spaces, stored, 'root', 'screen'), { x: 130, y: 380, w: 600, h: 180 });
});

test('a page alone is one viewport space', () => {
  const spaces = spacesOf({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html: '' });
  assert.deepEqual(
    spaces.map((s) => s.kind),
    ['viewport'],
  );
});
