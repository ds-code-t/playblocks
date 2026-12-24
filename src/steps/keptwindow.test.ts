// A picture of a desktop app's window is kept with every masked value painted over, where the app's
// tree shows it: also while the window glides, where something is away and back between two reads of the
// tree, and for a value that only a later line keeps secret.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { TestInfo } from '@playwright/test';
import { paintedOver } from '../driver-browser/index.ts';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { withScope } from '../data/index.ts';
import { decodePng, encodePng } from '../select/index.ts';
import { profile } from '../settings/index.ts';
import { addSecret, screenMasks } from '../template/index.ts';
import { keptPart, keptWindow, sought } from './maskshot.ts';
import { driverHost } from './ondriver.ts';
import { finishPictures, holdPicture, ofWindow } from './pictured.ts';

type Uia = ReturnType<typeof tree>;
const tree = () =>
  JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'driver-windows', 'fixtures', 'orders.uia.json'), 'utf8'),
  );
const named = (at: Uia, name: string): Uia =>
  at.name === name ? at : (at.children ?? []).map((c: Uia) => named(c, name)).find(Boolean);

const [W, H] = [800, 600];

type Rect = [x: number, y: number, width: number, height: number];

/** A white picture, W by H, red where these stand. */
function drawn(rects: Rect[]): Buffer {
  const data = new Uint8Array(W * H * 4).fill(255);
  for (const [left, top, w, h] of rects)
    for (let y = Math.max(0, top); y < Math.min(H, top + h); y++)
      for (let x = Math.max(0, left); x < Math.min(W, left + w); x++)
        data.set([255, 0, 0, 255], (y * W + x) * 4);
  return encodePng({ width: W, height: H, data });
}

/**
 * The Orders window, whose Due box stands at each of `way` in turn, one for each time the window is read
 * or pictured, and at the last from then on; `undefined` is not there. Its picture is white, and red
 * where that box stands. `slides` is where the window itself stands on the screen, which its picture is cut from.
 */
async function gliding(way: (number | undefined)[], slides = [0]) {
  let at = 0;
  const now = () => {
    const i = at++;
    return { y: way[Math.min(i, way.length - 1)], left: slides[Math.min(i, slides.length - 1)] };
  };
  const { rect } = named(tree(), 'Due');
  class Gliding extends RecordedUiaBackend {
    override async tree() {
      const root = tree();
      const { y, left } = now();
      if (y === undefined) root.children = root.children.filter((c: Uia) => c.name !== 'Due');
      else Object.assign(named(root, 'Due'), { name: 'Due by hand', rect: [rect[0], y, rect[2], rect[3]] });
      const slide = (n: Uia) => {
        if (n.rect) n.rect[0] += left;
        for (const c of n.children ?? []) slide(c);
      };
      slide(root);
      return root;
    }
    override async screenshot(cut?: Rect) {
      const { y = H, left } = now();
      return drawn([[rect[0] + left - (cut?.[0] ?? 0), y, rect[2], rect[3]]]);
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

/** Its tree says one place before the picture and after it, and the picture was drawn at another. */
const ASTRAY: Record<string, [way: number[], slides?: number[]]> = {
  'pushed down and back': [[200, 230, 200]],
  'still on its way there': [[200, 320, 200, 260, 200]],
  'the window slides over the screen': [[200], [0, 40, 80, 120]],
  'the window is away and back': [[200], [0, 40, 0]],
};

test('a picture of one element holds the whole of it, also where it glides as it is pictured', async () => {
  const { rect } = named(tree(), 'Due');
  /** The picture's red, all of it and what of it is in the box that is told, and how high that is. */
  const partOf = async (...how: Parameters<typeof gliding>) => {
    const host = await gliding(...how);
    const read = await host.snap();
    const { ref } = read.nodes.find((n) => n.name === 'Due by hand')!;
    const { pic, box } = await keptPart(host, read, ref);
    const { data } = decodePng(pic.png);
    let inside = 0;
    for (let y = Math.max(0, box!.y); y < Math.min(H, box!.y + box!.h); y++)
      for (let x = Math.max(0, box!.x); x < Math.min(W, box!.x + box!.w); x++)
        inside += Number(data[(y * W + x) * 4 + 1] !== 255);
    return { all: pixels(pic.png).red, inside, high: box!.h };
  };
  const still = await partOf([200]);
  assert.deepEqual([still.inside, still.high], [still.all, rect[3]]);
  assert.ok(still.all > 0);
  for (const how of [[GLIDES], ASTRAY['pushed down and back'], ASTRAY['still on its way there']] as const) {
    const moved = await partOf(...(how as Parameters<typeof gliding>));
    assert.equal(moved.inside, moved.all, String(how));
    assert.ok(moved.all > 0 && moved.high < H / 2, `${how}: ${moved.high}`);
  }
  // One that comes to rest is told where it rests.
  assert.equal((await partOf([420, 380, 340, 320, 300, 260])).high, rect[3]);
});

test('a value that is found later to be a secret is told where it stood on its way', async () => {
  const later = async (...how: Parameters<typeof gliding>) => {
    const pic = await keptWindow(await gliding(...how));
    assert.equal(pic.covered, false);
    const { shown } = ofWindow(pic);
    const boxes = () => shown.boxes(sought(screenMasks(pic.masked)));
    return { png: pic.png, boxes };
  };
  const still = await later([200]);
  const moved = await later([420, 380, 340]);
  const came = await later([undefined, 380, 340]);
  const never = await later([undefined]);
  const astray: [string, typeof still][] = [];
  for (const [what, how] of Object.entries(ASTRAY)) astray.push([what, await later(...how)]);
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
  for (const [what, one] of astray) {
    assert.equal(kept(one).red, 0, what);
    assert.ok(kept(one).over < (W * H) / 2, what);
  }
});

/** An element of a window, on the screen where the window's corner is. */
const el = (type: string, name: string, rect?: Rect, more: Partial<Uia> = {}, ...children: Uia[]): Uia => ({
  type,
  name,
  ...(rect ? { rect } : {}),
  ...more,
  children,
});
const LINE: Rect = [100, 100, 200, 24];
const ENTRY: Rect = [100, 124, 200, 20];
const AWAY = { offscreen: true };

/** How a window that stands still holds a value, and where that is drawn. */
const HELD: Record<string, [holds: (key: string) => Uia, drawn: Rect[]]> = {
  'a closed drop-down, whose entries stand nowhere': [
    (key) =>
      el(
        'ComboBox',
        'Account',
        LINE,
        { value: key, expand: 'Collapsed' },
        el('ListItem', key, undefined, { selected: true, ...AWAY }),
        el('ListItem', 'Other', undefined, AWAY),
      ),
    [LINE],
  ],
  'one that does not say it is closed, whose entry is told where it stood': [
    (key) => el('ComboBox', 'Account', LINE, { value: key }, el('ListItem', key, ENTRY, AWAY)),
    [LINE],
  ],
  'one whose entry is told to stand on its line, narrower': [
    (key) =>
      el(
        'ComboBox',
        'Account',
        LINE,
        { value: key, expand: 'Collapsed' },
        el('ListItem', key, [100, 100, 60, 24], AWAY),
      ),
    [LINE],
  ],
  'an open drop-down, over its list': [
    (key) =>
      el(
        'ComboBox',
        'Account',
        LINE,
        { value: key, expand: 'Expanded' },
        el('ListItem', key, ENTRY, { selected: true }),
        el('ListItem', 'Other', [100, 144, 200, 20]),
      ),
    [LINE, ENTRY],
  ],
  'a tab': [
    (key) => el('Tab', '', [100, 100, 400, 24], {}, el('TabItem', key, LINE, {}, el('Text', key))),
    [LINE],
  ],
  'a button': [(key) => el('Button', key, LINE, {}, el('Text', key, undefined, AWAY)), [LINE]],
  // The app has it on the screen and does not say where: it stands in what is next round it.
  'a text with no place of its own': [
    (key) =>
      el(
        'Pane',
        '',
        [50, 50, 400, 300],
        {},
        el('Group', 'Notes', LINE, {}, el('Pane', '', undefined, {}, el('Text', key))),
      ),
    [LINE],
  ],
  'a cell': [
    (key) => el('DataItem', 'Row 1', LINE, {}, el('Cell', '', LINE, { value: key }, el('Text', key))),
    [LINE],
  ],
};
/** A drop-down that holds it and shows another. */
const SHOWS_ANOTHER = (key: string, how: Partial<Uia> = AWAY): Uia =>
  el(
    'ComboBox',
    'Account',
    LINE,
    { value: 'Other', expand: 'Collapsed' },
    el('ListItem', key, undefined, how),
    el('ListItem', 'Other', undefined, { selected: true, ...how }),
  );

test('what draws a masked value itself is painted over, though what is in it says the same', async () => {
  /** A window that holds this, pictured to be kept. */
  const kept = async (holds: Uia, at: Rect[]) => {
    let id = 0;
    const numbered = (n: Uia): Uia => ({ ...n, runtimeId: `9.${id++}`, children: n.children.map(numbered) });
    class Still extends RecordedUiaBackend {
      override screenshot = async () => drawn(at);
    }
    const root = numbered(el('Window', 'Accounts', [0, 0, W, H], {}, holds));
    return keptWindow(
      driverHost(await new WindowsDriver(new Still([root]), { app: 'accounts.exe' }).attach()),
    );
  };
  for (const [i, [what, [holds, at]]] of Object.entries(HELD).entries()) {
    const key = `Kx9QzTr4-secret-${i}`;
    const before = await kept(holds(key), at);
    assert.ok(pixels(before.png).red > 0, what);
    addSecret(key);
    const boxes = ofWindow(before).shown.boxes(sought(screenMasks(before.masked)));
    const { png, covered } = await kept(holds(key), at);
    for (const one of [png, paintedOver(decodePng(before.png), boxes, 1)]) {
      assert.equal(pixels(one).red, 0, what);
      assert.ok(pixels(one).over < W * 60, `${what}: nothing else is`);
    }
    assert.ok(covered, what);
  }
  const key = 'Kx9QzTr4-secret-0';
  for (const how of [AWAY, {}]) {
    const other = await kept(SHOWS_ANOTHER(key, how), []);
    assert.equal(other.covered, false, 'a drop-down that shows another');
  }
  const away = await kept(el('Group', 'Notes', LINE, {}, el('Text', key, undefined, AWAY)), []);
  assert.equal(away.covered, false, 'one that the app says is off the screen');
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

test('where pictures hide nothing a window is pictured once, as it is, and never read for that', async () => {
  const host = await gliding([200]);
  let [read, taken] = [0, 0];
  const [snap, take] = [host.snap.bind(host), host.driver.screenshot.bind(host.driver)];
  host.snap = () => (read++, snap());
  host.driver.screenshot = () => (taken++, take());
  const pic = await withScope('test', 'nothing is hidden', () => {
    profile({ maskScreenshots: false });
    return keptWindow(host);
  });
  assert.deepEqual([read, taken, pic.covered, pic.looks], [0, 1, false, []]);
  assert.deepEqual(pixels(pic.png).over, 0);
  assert.ok(pixels(pic.png).red > 0);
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

test('nor where the tree says one place before the picture and after it, and it was drawn at another', async () => {
  for (const [what, how] of Object.entries(ASTRAY)) {
    const { png, covered } = await keptWindow(await gliding(...how));
    assert.deepEqual([covered, pixels(png).red], [true, 0], what);
    assert.ok(pixels(png).over < (W * H) / 2, what);
  }
  // A window that has closed by then is kept as it was, with nothing told of what stirred in it.
  const host = await gliding([200]);
  const take = host.driver.screenshot.bind(host.driver);
  let taken = 0;
  host.driver.screenshot = async () => {
    if (taken++) throw new Error('the window has closed');
    return take();
  };
  assert.equal(pixels((await keptWindow(host)).png).over, W * H);
});

test('a value found later is told by the two reads the picture kept was taken between', async () => {
  // Known by what it holds, it is pictured again until it stands still, at 300.
  const pic = await keptWindow(await gliding([420, 380, 340, 320, 300]));
  addSecret('Due by hand');
  const [box, ...more] = ofWindow(pic).shown.boxes(sought(screenMasks(pic.masked)));
  assert.deepEqual([box.y, more], [300, []]);
});

test('what a test holds to tell this by is little, and past a limit the oldest picture is covered whole', async () => {
  const ti = { attachments: [] } as unknown as TestInfo;
  const files: Buffer[] = [];
  let one = 0;
  for (let i = 0; i < 3; i++) {
    const pic = await keptWindow(await gliding([500]));
    const was = ofWindow(pic);
    one = was.shown.held!();
    files.push(pic.png);
    holdPicture(ti, { ...was, picture: () => files[i], put: (png) => void (files[i] = png) }, 2 * one);
  }
  assert.ok(one > 0 && one < 4000, `${one} bytes`);
  // Two reads that are alike are held once.
  const two = ofWindow(await keptWindow(await gliding([460, 440, 420, 400, 380, 360, 340, 320, 300])));
  assert.ok(two.shown.held!() > 1.5 * one);
  const { over: was } = pixels(files[0]);
  addSecret('Total 12.50');
  await finishPictures(ti);
  const [first, ...rest] = files.map((png) => pixels(png).over);
  assert.equal(first, W * H);
  for (const over of rest) assert.ok(over > was && over < (W * H) / 2, `${over}, ${was} before`);
});
