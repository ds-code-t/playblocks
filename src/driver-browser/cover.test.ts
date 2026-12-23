// What is painted over in a picture, by where what must not show stood each time it was asked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverOver, EVERYWHERE, type PictureBox } from './shot.ts';

test('what a style turned round is covered along its way, and wholly where nothing tells its way', () => {
  const at = (x: number, y: number) => ({ x, y, width: 40, height: 10 });
  const ask = (boxes: PictureBox[], turned = true) => ({ boxes, passed: false, turned });
  const a = at(0, 0);
  assert.deepEqual(coverOver([ask([a], false), ask([a], false)]), [a], 'it stood there');
  assert.deepEqual(coverOver([ask([a]), ask([a])]), [EVERYWHERE], 'at one place both times: on a way unseen');
  const [way] = coverOver([ask([a]), ask([a]), ask([at(0, 90)]), ask([at(0, 90)])]);
  assert.deepEqual([way!.x, way!.width], [0, 40], 'between two places: along the line through them');
  assert.ok(way!.y < -1000 && way!.height > 1000);
  assert.deepEqual(
    coverOver([ask([a, at(0, 50)]), ask([a, at(0, 90)])]),
    [EVERYWHERE],
    'which of two values turned is not told',
  );
  assert.deepEqual(coverOver([ask([]), ask([])]), [EVERYWHERE], 'out of sight both times');
});
