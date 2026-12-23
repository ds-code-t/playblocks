// The list a drop-down shows, as a step chooses from it: where the wheel is turned over it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type SNode, Snapshot } from '../snapshot/index.ts';
import { shownList } from './seen.ts';
import './index.ts';

test('the wheel turns over the option in the middle of those in sight', async () => {
  // Seven options of 30, a window of 100 scrolled to the third: the first in sight is the edge of the list's box.
  const option = (i: number) =>
    `<div role="option" id="o${i}" data-pb-box="0,${40 + (i - 2) * 30},200,30">Option ${i}</div>`;
  const page = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<body><div role="combobox" id="x" aria-label="Fruit" aria-expanded="true" aria-controls="l" data-pb-box="0,0,200,30">Kiwi</div>
      <div role="listbox" id="l" data-pb-box="0,40,200,90" data-pb-scroll="0,60,200,210,200,90" data-pb-ov="auto">${[0, 1, 2, 3, 4, 5, 6].map(option).join('')}</div></body>`,
  });
  const list = shownList(page, page.nodes.find((n) => n.el.id === 'x')!, async (o: SNode) => o)!;
  assert.deepEqual([list.own, list.open, list.options.length], [true, true, 7]);
  const inSight = page.nodes.filter((n) => n.role === 'option' && n.level === 'visible').map((n) => n.el.id);
  assert.deepEqual(inSight, ['o2', 'o3', 'o4']);
  assert.equal((await list.over!()).el.id, 'o3');
});
