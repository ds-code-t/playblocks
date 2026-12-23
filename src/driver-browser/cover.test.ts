// What is painted over in a picture, by where what must not show stood each time it was asked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverOver, EVERYWHERE, type PictureBox } from './shot.ts';

test('what a style turned round is covered wholly: nothing tells its way', () => {
  const at = (x: number, y: number) => ({ x, y, width: 40, height: 10 });
  const ask = (boxes: PictureBox[], turned = true) => ({ boxes, passed: false, turned });
  const a = at(0, 0);
  assert.deepEqual(coverOver([ask([a], false), ask([a], false)]), [a], 'it stood there');
  assert.deepEqual(coverOver([ask([a]), ask([a])]), [EVERYWHERE], 'at one place both times: on a way unseen');
  assert.deepEqual(coverOver([ask([a]), ask([at(0, 90)])]), [EVERYWHERE], 'it may go round corners');
  assert.deepEqual(coverOver([ask([]), ask([])]), [EVERYWHERE], 'out of sight both times');
});

test('what was looked at between two asks is covered where it was, and what stood beside it where it stood', () => {
  const box = (x: number, y: number, width = 40, height = 10): PictureBox => ({ x, y, width, height });
  const ask = (boxes: PictureBox[], been?: PictureBox[]) => ({
    boxes,
    passed: false,
    ...(been ? { been } : {}),
  });
  const [a, b] = [box(0, 0), box(300, 0)];
  const down = box(0, 0, 40, 200);
  assert.deepEqual(coverOver([ask([a, b]), ask([a, b], [down])]), [down, b], 'away and back');
  assert.deepEqual(coverOver([ask([a]), ask([box(0, 190)], [down])]), [down], 'on its way');
  // A picture from before it was looked at may show it further on that line.
  const [wide] = coverOver([ask([a]), { ...ask([box(60, 0)], [box(0, 0, 100)]), before: true }]);
  assert.ok(wide!.x < 0 && wide!.width > 1000 && wide!.height === 10);
  const [round, line] = coverOver([ask([a]), ask([box(500, 0)], [box(400, 0, 140)])]);
  assert.deepEqual(round, box(400, 0, 140));
  assert.ok(line!.x < 0 && line!.width > 1000 && line!.height === 10, 'a place before it was looked at');
});
