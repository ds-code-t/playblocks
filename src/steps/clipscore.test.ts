// How a clip is scored: structure seven tenths, picture three tenths; either alone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Clip, clipScore } from './clips.ts';
import type { PageItem } from './frames.ts';

const base: Clip = {
  name: 'x',
  from: { run: 'r1', test: 't', steps: [1, 2], launch: 'l' },
  version: '0',
  made: '',
  closeness: 0.8,
  frames: [{ t: 0, file: 'f.png', ph: '0000000000000000', pal: 'bg:777;777:90,000:10' }],
  marks: [],
};
const items: PageItem[] = [
  { role: 'button', name: 'Pay' },
  { role: 'textbox', name: 'Card' },
];

test('the same page scores 1; a new control lowers the structure and names it', () => {
  assert.equal(
    clipScore(base, items, { items, ph: '0000000000000000', pal: 'bg:777;777:90,000:10' }).score,
    1,
  );
  const r = clipScore(base, items, {
    items: [...items, { role: 'button', name: 'Cancel' }],
    ph: '0000000000000000',
    pal: 'bg:777;777:90,000:10',
  });
  assert.ok(r.structure! < 1 && r.score < 1);
  assert.deepEqual(r.added, ['button "Cancel"']);
  // Picture only, when the clip kept no page.
  const p = clipScore(base, undefined, { ph: 'ffffffffffffffff', pal: 'bg:000;000:100' });
  assert.equal(p.structure, undefined);
  assert.ok(p.score < 0.2);
});
