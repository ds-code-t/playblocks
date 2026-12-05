// Pixels for picture operands: decode PNG (no dependency; node:zlib inflates), crop, scale,
// compare with structural similarity (SSIM), and measure how much of a crop is one colour.
import { deflateSync, inflateSync } from 'node:zlib';
import { PbError } from '../registry/index.ts';

/** An RGBA image, 8 bits per channel. */
export interface Image {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Decode a PNG: 8-bit grey, grey+alpha, RGB, RGBA, or palette; not interlaced. */
export function decodePng(buf: Uint8Array): Image {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!sig.every((b, i) => buf[i] === b)) throw new PbError('E_INPUT', 'not a PNG image');
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let color = 0;
  let interlace = 0;
  let palette: Uint8Array | undefined;
  let trns: Uint8Array | undefined;
  const idat: Uint8Array[] = [];
  while (pos < buf.length) {
    const len = dv.getUint32(pos);
    const type = String.fromCharCode(...buf.subarray(pos + 4, pos + 8));
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = dv.getUint32(pos + 8);
      height = dv.getUint32(pos + 12);
      depth = body[8];
      color = body[9];
      interlace = body[12];
    } else if (type === 'PLTE') palette = body;
    else if (type === 'tRNS') trns = body;
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (depth !== 8 || interlace)
    throw new PbError('E_UNSUPPORTED', 'PNG images must be 8-bit and not interlaced');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color];
  if (!channels) throw new PbError('E_UNSUPPORTED', `PNG colour type ${color} is not supported`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const px = new Uint8Array(stride * height);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = px.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = line[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[x] = v & 255;
    }
    prev = out;
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * channels;
    let r: number;
    let g: number;
    let b: number;
    let al = 255;
    if (color === 0 || color === 4) {
      r = g = b = px[s];
      if (color === 4) al = px[s + 1];
    } else if (color === 3) {
      const k = px[s];
      r = palette?.[k * 3] ?? 0;
      g = palette?.[k * 3 + 1] ?? 0;
      b = palette?.[k * 3 + 2] ?? 0;
      al = trns?.[k] ?? 255;
    } else {
      r = px[s];
      g = px[s + 1];
      b = px[s + 2];
      if (color === 6) al = px[s + 3];
    }
    data.set([r, g, b, al], i * 4);
  }
  return { width, height, data };
}

/** A region of an image (clamped to its edges). */
export function crop(img: Image, x: number, y: number, w: number, h: number): Image {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(img.width, Math.ceil(x + w));
  const y1 = Math.min(img.height, Math.ceil(y + h));
  const W = Math.max(0, x1 - x0);
  const H = Math.max(0, y1 - y0);
  const data = new Uint8Array(W * H * 4);
  for (let r = 0; r < H; r++)
    data.set(img.data.subarray(((y0 + r) * img.width + x0) * 4, ((y0 + r) * img.width + x1) * 4), r * W * 4);
  return { width: W, height: H, data };
}

/** Grey values (alpha composited on white), resized with area averaging to w x h. */
export function grey(img: Image, w = img.width, h = img.height): Float64Array {
  return channel(img, -1, w, h);
}

/** One channel (0 red, 1 green, 2 blue; -1 grey), alpha composited on white, resized to w x h. */
export function channel(img: Image, ch: number, w = img.width, h = img.height): Float64Array {
  const out = new Float64Array(w * h);
  const sx = img.width / w;
  const sy = img.height / h;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let yy = Math.floor(y * sy); yy < Math.max(Math.floor(y * sy) + 1, Math.floor((y + 1) * sy)); yy++)
        for (
          let xx = Math.floor(x * sx);
          xx < Math.max(Math.floor(x * sx) + 1, Math.floor((x + 1) * sx));
          xx++
        ) {
          const i = (Math.min(yy, img.height - 1) * img.width + Math.min(xx, img.width - 1)) * 4;
          const a = img.data[i + 3] / 255;
          const g =
            ch < 0
              ? 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2]
              : img.data[i + ch];
          sum += g * a + 255 * (1 - a);
          n++;
        }
      out[y * w + x] = sum / n;
    }
  return out;
}

/**
 * Structural similarity of two images (1 = the same), compared at the template's size in
 * 8x8 windows, per colour channel and averaged, so the same shape in another colour scores
 * lower. The candidate is scaled to the template first.
 */
export function ssim(template: Image, candidate: Image): number {
  if (!candidate.width || !candidate.height) return 0;
  const w = Math.max(8, Math.min(template.width, 64));
  const h = Math.max(8, Math.min(template.height, 64));
  const ta = [0, 1, 2].map((ch) => channel(template, ch, w, h));
  const ca = [0, 1, 2].map((ch) => channel(candidate, ch, w, h));
  let sum = 0;
  for (const ch of [0, 1, 2]) sum += ssimPlane(ta[ch], ca[ch], w, h);
  // Colour: compare the "ink" (pixels that stand out from the template's background).
  const g = grey(template, w, h);
  const bg = [...g].sort((x, y) => x - y)[Math.floor(g.length / 2)];
  const ink: number[] = [];
  for (let i = 0; i < g.length; i++) if (Math.abs(g[i] - bg) > 40) ink.push(i);
  let colour = 1;
  if (ink.length) {
    const mean = (planes: Float64Array[]) =>
      planes.map((p) => ink.reduce((acc, i) => acc + p[i], 0) / ink.length);
    const [mt, mc] = [mean(ta), mean(ca)];
    colour = Math.max(0, 1 - Math.hypot(mt[0] - mc[0], mt[1] - mc[1], mt[2] - mc[2]) / 120);
  }
  return (sum / 3) * colour;
}

function ssimPlane(a: Float64Array, b: Float64Array, w: number, h: number): number {
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  const win = 8;
  let total = 0;
  let count = 0;
  for (let y = 0; y + win <= h; y += 4)
    for (let x = 0; x + win <= w; x += 4) {
      let ma = 0;
      let mb = 0;
      for (let j = 0; j < win; j++)
        for (let i = 0; i < win; i++) {
          ma += a[(y + j) * w + x + i];
          mb += b[(y + j) * w + x + i];
        }
      const n = win * win;
      ma /= n;
      mb /= n;
      let va = 0;
      let vb = 0;
      let cov = 0;
      for (let j = 0; j < win; j++)
        for (let i = 0; i < win; i++) {
          const da = a[(y + j) * w + x + i] - ma;
          const db = b[(y + j) * w + x + i] - mb;
          va += da * da;
          vb += db * db;
          cov += da * db;
        }
      va /= n - 1;
      vb /= n - 1;
      cov /= n - 1;
      total += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
      count++;
    }
  return count ? total / count : 0;
}

/** Share (0..1) of a crop's pixels within a colour distance of the wanted colour. */
export function paintShare(
  img: Image,
  want: [number, number, number],
  tol: number,
  dist: (a: [number, number, number], b: [number, number, number]) => number,
): number {
  const n = img.width * img.height;
  if (!n) return 0;
  let hit = 0;
  const step = Math.max(1, Math.floor(n / 4000)); // sample large crops
  let seen = 0;
  for (let i = 0; i < n; i += step) {
    const p = i * 4;
    if (dist([img.data[p], img.data[p + 1], img.data[p + 2]], want) <= tol) hit++;
    seen++;
  }
  return hit / seen;
}

/** How much a picture varies: the standard deviation of its grey levels (0 = one flat colour). */
export function spread(img: Image): number {
  const g = grey(img);
  if (!g.length) return 0;
  let sum = 0;
  for (const v of g) sum += v;
  const mean = sum / g.length;
  let sq = 0;
  for (const v of g) sq += (v - mean) * (v - mean);
  return Math.sqrt(sq / g.length);
}

/**
 * Do the pixels agree with what the tree says is there (composite rebuild C6)? "blank" when a node
 * that claims text or a name shows one flat colour (nothing drawn: a locked desktop, a window not
 * painted yet), "agree" otherwise. Text against text needs OCR, a plugin (C10).
 */
export function pixelsAgree(img: Image, claimsText: boolean): { verdict: 'agree' | 'blank'; spread: number } {
  const s = Math.round(spread(img) * 10) / 10;
  return { verdict: claimsText && s < 2 ? 'blank' : 'agree', spread: s };
}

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
/** A minimal RGBA PNG encoder (fixtures, crops kept with a snapshot). */
export function encodePng(img: Image): Buffer {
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
