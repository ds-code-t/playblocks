// A picture of a desktop app's window is kept with every masked value painted over, where the app's
// tree shows it: also while the window glides, and for a value that only a later line keeps secret.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { paintedOver } from '../driver-browser/index.ts';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { decodePng, encodePng } from '../select/index.ts';
import { addSecret, screenMasks } from '../template/index.ts';
import { keptWindow, sought } from './maskshot.ts';
import { driverHost } from './ondriver.ts';
import { ofWindow } from './pictured.ts';

type Uia = ReturnType<typeof tree>;
const tree = () =>
  JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'orders.uia.json'), 'utf8'),
  );
const named = (at: Uia, name: string): Uia =>
  at.name === name ? at : (at.children ?? []).map((c: Uia) => named(c, name)).find(Boolean);

const [W, H] = [800, 600];

/**
 * The Orders window, whose Due box stands at each of `way` in turn, one for each time the window is read
 * or pictured, and at the last from then on; `undefined` is not there. Its picture is white, and red
 * where that box stands.
 */
async function gliding(way: (number | undefined)[]) {
  let at = 0;
  const now = () => way[Math.min(at++, way.length - 1)];
  const { rect } = named(tree(), 'Due');
  class Gliding extends RecordedUiaBackend {
    override async tree() {
      const root = tree();
      const y = now();
      if (y === undefined) root.children = root.children.filter((c: Uia) => c.name !== 'Due');
      else named(root, 'Due').rect = [rect[0], y, rect[2], rect[3]];
      return root;
    }
    override async screenshot() {
      const data = new Uint8Array(W * H * 4).fill(255);
      const y = now() ?? H;
      for (let r = y; r < Math.min(H, y + rect[3]); r++)
        for (let x = rect[0]; x < rect[0] + rect[2]; x++) data.set([255, 0, 0, 255], (r * W + x) * 4);
      return encodePng({ width: W, height: H, data });
    }
  }
  const d = await new WindowsDriver(new Gliding([tree()]), { app: 'orders.exe' }).attach();
  at = 0;
  return driverHost(d);
}

/** How many of a picture's pixels are red, and how many were painted over. */
function pixels(png: Buffer): { red: number; over: number } {
  const { data } = decodePng(png);
  let [red, over] = [0, 0];
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 1] !== 255) {
      if (data[i] === 255 && data[i + 1] === 0) red++;
      else over++;
    }
  return { red, over };
}

const GLIDES = [420, 380, 340, 300, 260, 220, 180, 140];

test('a value that is found later to be a secret is told where it stood on its way', async () => {
  const later = async (way: (number | undefined)[]) => {
    const pic = await keptWindow(await gliding(way));
    assert.equal(pic.covered, false);
    const { shown } = ofWindow(pic);
    const boxes = () => shown.boxes(sought(screenMasks(pic.masked)));
    return { png: pic.png, boxes };
  };
  const still = await later([200]);
  const moved = await later([420, 380, 340]);
  const came = await later([undefined, 380, 340]);
  const never = await later([undefined]);
  assert.ok(pixels(moved.png).red > 0);
  assert.deepEqual(still.boxes(), []);
  addSecret('2026-03-01');
  const kept = ({ png, boxes }: typeof still) => pixels(paintedOver(decodePng(png), boxes(), 1));
  // At rest it is covered where it stands, on its way along all of that, and one that came up nobody can place.
  assert.equal(still.boxes().length, 1);
  for (const one of [still, moved, came]) assert.equal(kept(one).red, 0);
  assert.ok(kept(still).over < kept(moved).over && kept(moved).over < kept(came).over);
  assert.equal(kept(came).over, W * H);
  assert.deepEqual(never.boxes(), []);
});

test("a masked value in an app's window is painted over, and nothing else is", async () => {
  const pic = await keptWindow(await gliding([200]));
  assert.equal(pic.covered, true);
  const img = decodePng(pic.png);
  const [x, y, w, h] = named(tree(), 'Due').rect;
  const painted = (px: number, py: number) => img.data[(py * img.width + px) * 4] !== 255;
  assert.ok(painted(x + 5, 205) && painted(x + w - 5, 200 + h - 5), 'the box that holds it');
  for (const [px, py] of [
    [x + 5, 200 - 5],
    [x + w + 5, 205],
    [400, 300],
    [x + 5, y - 30],
  ])
    assert.ok(!painted(px!, py!), `${px},${py}`);
  // Nothing of it is anywhere: the picture is as it came.
  const none = await keptWindow(await gliding([undefined]));
  assert.deepEqual([none.covered, pixels(none.png).over], [false, 0]);
});

test('nor does it show where the window glides as it is pictured', async () => {
  // One that comes to rest is pictured there, and covered at that place alone.
  const rests = await keptWindow(await gliding([...GLIDES.slice(0, 4), 260]));
  const still = await keptWindow(await gliding([260]));
  assert.deepEqual(pixels(rests.png), pixels(still.png));
  // One that never does is covered along its whole way, and one that comes up on it too.
  for (const way of [GLIDES, [undefined, ...GLIDES], [420, undefined, 340, undefined, 260, undefined, 180]]) {
    const { png, covered } = await keptWindow(await gliding(way));
    assert.deepEqual([covered, pixels(png).red], [true, 0], String(way));
  }
  assert.ok(pixels((await keptWindow(await gliding(GLIDES))).png).over < (W * H) / 2);
});
