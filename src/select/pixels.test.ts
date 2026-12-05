import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { pictureTransform, Snapshot, snapshotBackend } from '../snapshot/index.ts';
import { crop, decodePng, type Image, registerSelector, select, ssim } from './index.ts';
import { tempDir } from '../../scripts/testkit.ts';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
/** A minimal RGBA PNG encoder for fixtures. */
function encodePng(img: Image): Buffer {
  const chunk = (type: string, body: Uint8Array) => {
    const b = Buffer.alloc(12 + body.length);
    b.writeUInt32BE(body.length, 0);
    b.write(type, 4, 'ascii');
    Buffer.from(body).copy(b, 8);
    b.writeUInt32BE(crc(b.subarray(4, 8 + body.length)), 8 + body.length);
    return b;
  };
  const hdr = Buffer.alloc(13);
  hdr.writeUInt32BE(img.width, 0);
  hdr.writeUInt32BE(img.height, 4);
  hdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((img.width * 4 + 1) * img.height);
  for (let y = 0; y < img.height; y++)
    Buffer.from(img.data.subarray(y * img.width * 4, (y + 1) * img.width * 4)).copy(
      raw,
      y * (img.width * 4 + 1) + 1,
    );
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', hdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array()),
  ]);
}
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
  assert.ok(ssim(t, t) > 0.999);
  const b = blank(40, 40);
  icon(b, 0, 0, 2, [20, 20, 20]); // the same icon at twice the size (another DPI)
  assert.ok(ssim(t, crop(b, 0, 0, 32, 32)) > 0.8, 'scaled copy matches');
  assert.ok(ssim(t, blank(16, 16)) < 0.2, 'blank does not match');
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
  registerSelector('SaveIcon', 'image=save.png', { threshold: 0.7 });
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

test('a device-scale picture with scroll lines up through the picture transform (C2)', () => {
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
