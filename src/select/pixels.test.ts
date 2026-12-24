import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { test } from 'node:test';
import { pictureTransform, Snapshot, snapshotBackend } from '../snapshot/index.ts';
import { COVER, crop, decodePng, encodePng, type Image, resize, select, ssim, whereUnlike } from './index.ts';
import { putDefinitions } from '../registry/index.ts';
import { tempDir } from '../../scripts/testkit.ts';

const blank = (w: number, h: number, rgb = [255, 255, 255]): Image => {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...rgb, 255], i * 4);
  return { width: w, height: h, data };
};
/** Draw a "disk" icon: a square outline with a filled bar, scaled. */
function icon(img: Image, x0: number, y0: number, s: number, rgb: number[]) {
  for (let y = 0; y < 16 * s; y++)
    for (let x = 0; x < 16 * s; x++) {
      const u = Math.floor(x / s);
      const v = Math.floor(y / s);
      const on =
        u === 0 ||
        v === 0 ||
        u === 15 ||
        v === 15 ||
        (v >= 2 && v <= 5 && u >= 4 && u <= 11) ||
        (v >= 9 && u >= 3 && u <= 12 && v <= 13 && (u + v) % 3 === 0);
      if (on) img.data.set([...rgb, 255], ((y0 + y) * img.width + x0 + x) * 4);
    }
}

test('PNG round trip, crop, and SSIM', () => {
  const a = blank(40, 30);
  icon(a, 4, 4, 1, [20, 20, 20]);
  const back = decodePng(encodePng(a));
  assert.equal(back.width, 40);
  assert.deepEqual([...back.data.subarray(0, 8)], [...a.data.subarray(0, 8)]);
  const t = crop(a, 4, 4, 16, 16);
  assert.ok(ssim(t, t)! > 0.999);
  const b = blank(40, 40);
  icon(b, 0, 0, 2, [20, 20, 20]); // the same icon at twice the size (another DPI)
  assert.ok(ssim(t, crop(b, 0, 0, 32, 32))! > 0.8, 'scaled copy matches');
  assert.ok(ssim(t, blank(16, 16))! < 0.2, 'blank does not match');
});

test('what is covered in one picture is left out of both, and a dark page is no cover', () => {
  /** A window with words in two places, the first in `rgb`, and a stretch of it painted over. */
  const page = (rgb: number[], covered?: number[], words = 160) => {
    const img = blank(400, 200);
    const fill = (x: number, y: number, w: number, h: number, colour: number[]) => {
      for (let v = y; v < y + h; v++) for (let u = x; u < x + w; u++) img.data.set(colour, (v * 400 + u) * 4);
    };
    for (let x = 0; x < 160; x += 8) fill(20 + x, 20, 4, 14, [...rgb, 255]);
    for (let x = 0; x < words; x += 8) fill(20 + x, 120, 4, 14, [20, 20, 20, 255]);
    if (covered) fill(12, 12, 180, 30, covered);
    return img;
  };
  const [shown, other] = [page([20, 20, 20]), page([220, 0, 0])];
  const saved = page([20, 20, 20], COVER);
  assert.ok(ssim(saved, shown)! > 0.99, `${ssim(saved, shown)}`);
  assert.ok(ssim(saved, other)! > 0.99 && ssim(other, saved)! > 0.99, 'whatever stands there now');
  assert.ok(ssim(saved, page([20, 20, 20], undefined, 40))! < 0.9, 'the rest is compared');
  // The same grey as the page's own.
  assert.ok(ssim(page([20, 20, 20], [38, 38, 38, 255]), shown)! < 0.5);
  // At another size, as a picture of the screen's own pixels is: what is smaller blends at the edges.
  assert.ok(ssim(resize(page([20, 20, 20], COVER), 200, 100), resize(other, 200, 100))! > 0.97);
  // A page all of that grey is one to compare; with all of a picture covered there is nothing to say.
  assert.notEqual(ssim(blank(40, 40, COVER.slice(0, 3)), shown), undefined);
  const whole = blank(40, 40);
  for (let i = 0; i < whole.data.length; i += 4) whole.data.set(COVER, i);
  assert.equal(ssim(decodePng(encodePng(whole)), shown), undefined);
});

test('image and paint operands on a snapshot with its screenshot', (ctx) => {
  const dir = tempDir(ctx, 'pb-px-');
  const shot = blank(300, 100);
  icon(shot, 10, 10, 2, [20, 20, 20]); // icon button 1 at (10,10) 32x32
  icon(shot, 100, 10, 2, [211, 47, 47]); // red icon button 2
  for (let y = 60; y < 90; y++)
    for (let x = 200; x < 290; x++) shot.data.set([211, 47, 47, 255], (y * 300 + x) * 4);
  const t = blank(16, 16);
  icon(t, 0, 0, 1, [20, 20, 20]);
  writeFileSync(join(dir, 'save.png'), encodePng(t));
  const snap = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 300, height: 100 },
    html: `<html data-pb-box="0,0,300,100"><body data-pb-box="0,0,300,100">
      <button aria-label="One" data-pb-box="10,10,32,32" data-pb-hit="5"></button>
      <button aria-label="Two" data-pb-box="100,10,32,32" data-pb-hit="5"></button>
      <button data-pb-box="200,60,90,30" data-pb-hit="5">Delete</button>
    </body></html>`,
  });
  const b = snapshotBackend(snap, { screenshot: shot, cwd: dir });
  const names = (q: string) => select(b, q).nodes.map((n) => n.name);
  assert.deepEqual(names('role=button AND image=save.png@0.7'), ['One']);
  assert.deepEqual(names('role=button AND paint~#d32f2f>50%'), ['Delete']);
  assert.deepEqual(names('role=button AND paint~#d32f2f>10%'), ['Two', 'Delete']);
  // Threshold order: the query's own, else the named selector's, else the project's (0.9).
  putDefinitions([
    { kind: 'named selector', key: 'SaveIcon', parts: { query: 'image=save.png', threshold: 0.7 } },
  ]);
  assert.deepEqual(names('role=button AND @SaveIcon'), ['One']);
  const r = select(b, 'role=button AND image=save.png@0.99');
  assert.deepEqual(
    r.nodes.map((n) => n.name),
    ['One'],
    'the same picture at another size still scores 1',
  );
  assert.ok(r.stages.some((s) => s.dropped?.some((d) => /image 0\.\d+ < 0.99/.test(d.why))));
  assert.throws(() => select(snapshotBackend(snap), 'image=save.png'), /need a screenshot/);
});

test('a device-scale picture with scroll lines up through the picture transform', () => {
  // The page is scrolled 50 px down; boxes are relative to the viewport; the full-page picture is
  // in device pixels at ratio 2. Without the transform the crop lands on the wrong pixels.
  const shot = blank(600, 400);
  for (let y = (60 + 50) * 2; y < (90 + 50) * 2; y++)
    for (let x = 200 * 2; x < 290 * 2; x++) shot.data.set([211, 47, 47, 255], (y * 600 + x) * 4);
  const snap = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 300, height: 100 },
    html: `<html data-pb-box="0,0,300,100"><body data-pb-box="0,0,300,100">
      <button data-pb-box="200,60,90,30" data-pb-hit="5">Delete</button>
      <button data-pb-box="10,60,90,30" data-pb-hit="5">Keep</button>
    </body></html>`,
  });
  const names = (opts: Parameters<typeof snapshotBackend>[1]) =>
    select(
      snapshotBackend(snap, { screenshot: shot, ...opts }),
      'role=button AND paint~#d32f2f>50%',
    ).nodes.map((n) => n.name);
  const shotTransform = pictureTransform({ x: 0, y: 50 }, { fullPage: true, imageScale: 2 });
  assert.deepEqual(names({ shotTransform }), ['Delete']);
  assert.deepEqual(names({ shotOffset: { x: 0, y: 50 } }), [], 'the old offset alone misses at ratio 2');
});

test('resize averages the area each new pixel covers', () => {
  // Three by two, in screen pixels at one and a half for each CSS pixel: two by... one row of two.
  const px = (r: number, g: number, b: number) => [r, g, b, 255];
  const img: Image = {
    width: 4,
    height: 2,
    data: new Uint8Array([
      ...px(0, 0, 0),
      ...px(100, 0, 0),
      ...px(0, 200, 0),
      ...px(0, 0, 0),
      ...px(100, 0, 0),
      ...px(200, 0, 0),
      ...px(0, 200, 0),
      ...px(0, 0, 40),
    ]),
  };
  const half = resize(img, 2, 1);
  assert.deepEqual([half.width, half.height], [2, 1]);
  assert.deepEqual([...half.data], [100, 0, 0, 255, 0, 100, 10, 255]);
  assert.equal(resize(img, 4, 2), img, 'the same size is the same image');
});

test('decodePng undoes every row filter, with and without transparency', () => {
  const width = 5;
  const height = 6;
  for (const channels of [3, 4]) {
    // Pixels with no pattern a filter could hide behind.
    const px = Uint8Array.from(
      { length: width * height * channels },
      (_, i) => (i * 37 + ((i * i) % 11) * 19) & 255,
    );
    const stride = width * channels;
    const raw = new Uint8Array((stride + 1) * height);
    for (let y = 0; y < height; y++) {
      // Rows take the filters in turn: none, sub, up, average, Paeth, and up again on the last.
      const f = y % 5;
      raw[y * (stride + 1)] = f;
      for (let x = 0; x < stride; x++) {
        const a = x >= channels ? px[y * stride + x - channels] : 0;
        const b = y > 0 ? px[(y - 1) * stride + x] : 0;
        const c = x >= channels && y > 0 ? px[(y - 1) * stride + x - channels] : 0;
        const p = a + b - c;
        const paeth =
          Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c)
            ? a
            : Math.abs(p - b) <= Math.abs(p - c)
              ? b
              : c;
        const predicted = [0, a, b, (a + b) >> 1, paeth][f];
        raw[y * (stride + 1) + 1 + x] = (px[y * stride + x] - predicted) & 255;
      }
    }
    // The file: this module's own header and end, around the rows as filtered above.
    const blank = encodePng({ width, height, data: new Uint8Array(width * height * 4) });
    const chunk = (type: string, body: Uint8Array) => {
      const head = Buffer.alloc(8);
      head.writeUInt32BE(body.length, 0);
      head.write(type, 4, 'ascii');
      return Buffer.concat([head, body, Buffer.alloc(4)]);
    };
    const header = Buffer.from(blank.subarray(8, 33));
    header[8 + 9] = channels === 4 ? 6 : 2;
    const png = Buffer.concat([
      blank.subarray(0, 8),
      header,
      chunk('IDAT', deflateSync(raw)),
      chunk('IEND', new Uint8Array()),
    ]);
    const img = decodePng(png);
    const want: number[] = [];
    for (let i = 0; i < width * height; i++)
      want.push(
        px[i * channels],
        px[i * channels + 1],
        px[i * channels + 2],
        channels === 4 ? px[i * channels + 3] : 255,
      );
    assert.deepEqual([...img.data], want, `${channels} channels`);
  }
});

test('where two pictures differ is a box round every pixel that is not the same in both', () => {
  const was = blank(40, 30);
  assert.equal(whereUnlike(was, blank(40, 30)), undefined);
  const dot = (...at: [x: number, y: number][]) => {
    const img = blank(40, 30);
    for (const [x, y] of at) img.data[(y * 40 + x) * 4 + 2] = 254;
    return img;
  };
  for (const [x, y] of [
    [0, 0],
    [39, 29],
    [17, 4],
  ])
    assert.deepEqual(whereUnlike(was, dot([x!, y!])), { x, y, width: 1, height: 1 });
  // Of several, the one furthest each way, on whichever row it is; a pixel that differs in its strength alone too.
  const far = dot([20, 3], [5, 10], [31, 12], [18, 25]);
  assert.deepEqual(whereUnlike(far, was), { x: 5, y: 3, width: 27, height: 23 });
  const clear = blank(40, 30);
  clear.data[3] = 0;
  assert.deepEqual(whereUnlike(was, clear), { x: 0, y: 0, width: 1, height: 1 });
});
