import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { tempDir } from '../../scripts/testkit.ts';
import { loadSnapshot } from './ops.ts';
import { queryOne } from './query.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

test('a frozen page reads as a snapshot, with the human view when it kept its boxes (deep test)', (t) => {
  const dir = tempDir(t, 'pb-frozen-');
  const html = `<!doctype html><html data-pb-page-scroll="0,0,800,2000,800,600"><body>
    <button data-pb-box="8,8,40,20">Buy</button>
    <button class="gone" data-pb-hidden>Gone</button>
    <button data-pb-box="8,1600,40,20">Far</button></body></html>`;
  const file = join(dir, '001.page.gz');
  const page = {
    html,
    title: 'Shop',
    url: 'http://x/',
    items: [],
    hash: 'h',
    viewport: { width: 800, height: 600 },
  };
  writeFileSync(file, gzipSync(JSON.stringify(page)));
  const snap = loadSnapshot(file);
  assert.equal(queryOne(snap, 'the "Buy" Button').level, 'visible');
  assert.equal(queryOne(snap, 'the "Far" Button').reveal?.[0]?.action, 'scroll');
  assert.equal(snap.nodes.find((n) => n.name === 'Gone')?.level, 'hidden');
  // A page frozen before boxes were kept: read without geometry.
  const { viewport: _v, ...old } = page;
  writeFileSync(file, gzipSync(JSON.stringify(old)));
  assert.equal(queryOne(loadSnapshot(file), 'the "Far" Button').level, 'visible');
});
