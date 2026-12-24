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

/**
 * What is painted over in a picture where something must not show. It is a step short of opaque, as no
 * picture of a page or a window is: so a cover is told from a page of the same dark grey.
 */
export const COVER = [38, 38, 38, 254];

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
  // Undo each row's filter in place, in a loop of its own for each filter: a window's picture is
  // millions of bytes.
  const px = new Uint8Array(stride * height);
  const n = channels;
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const at = y * stride;
    const up = at - stride;
    if (f === 0 || (f === 2 && y === 0)) px.set(raw.subarray(src, src + stride), at);
    else if (f === 1) {
      for (let x = 0; x < n; x++) px[at + x] = raw[src + x];
      for (let x = n; x < stride; x++) px[at + x] = raw[src + x] + px[at + x - n];
    } else if (f === 2) {
      for (let x = 0; x < stride; x++) px[at + x] = raw[src + x] + px[up + x];
    } else if (f === 3) {
      for (let x = 0; x < stride; x++) {
        const a = x >= n ? px[at + x - n] : 0;
        const b = y > 0 ? px[up + x] : 0;
        px[at + x] = raw[src + x] + ((a + b) >> 1);
      }
    } else if (f === 4) {
      for (let x = 0; x < stride; x++) {
        const a = x >= n ? px[at + x - n] : 0;
        const b = y > 0 ? px[up + x] : 0;
        const c = x >= n && y > 0 ? px[up + x - n] : 0;
        const p = a + b - c;
        const pa = p > a ? p - a : a - p;
        const pb = p > b ? p - b : b - p;
        const pc = p > c ? p - c : c - p;
        px[at + x] = raw[src + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
    } else throw new PbError('E_INPUT', `not a PNG image: row filter ${f}`);
  }
  if (color === 6) return { width, height, data: px };
  const data = new Uint8Array(width * height * 4);
  for (let i = 0, s = 0, o = 0; i < width * height; i++, s += n, o += 4) {
    if (color === 2) {
      data[o] = px[s];
      data[o + 1] = px[s + 1];
      data[o + 2] = px[s + 2];
      data[o + 3] = 255;
    } else if (color === 3) {
      const k = px[s];
      data[o] = palette?.[k * 3] ?? 0;
      data[o + 1] = palette?.[k * 3 + 1] ?? 0;
      data[o + 2] = palette?.[k * 3 + 2] ?? 0;
      data[o + 3] = trns?.[k] ?? 255;
    } else {
      data[o] = data[o + 1] = data[o + 2] = px[s];
      data[o + 3] = color === 4 ? px[s + 1] : 255;
    }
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

/** Where two pictures of one size differ: a box round every pixel that is not the same in both; undefined with none. */
export function whereUnlike(
  a: Image,
  b: Image,
): { x: number; y: number; width: number; height: number } | undefined {
  const { width, height } = a;
  const [of, to] = [a, b].map(({ data }) => Buffer.from(data.buffer, data.byteOffset, data.byteLength));
  const stride = width * 4;
  const row = (y: number) => of.compare(to, y * stride, (y + 1) * stride, y * stride, (y + 1) * stride) !== 0;
  let top = 0;
  while (top < height && !row(top)) top++;
  if (top === height) return undefined;
  let bottom = height - 1;
  while (!row(bottom)) bottom--;
  let [left, right] = [width, -1];
  const unlike = (x: number, y: number) => {
    const i = y * stride + x * 4;
    return of[i] !== to[i] || of[i + 1] !== to[i + 1] || of[i + 2] !== to[i + 2] || of[i + 3] !== to[i + 3];
  };
  for (let y = top; y <= bottom; y++) {
    for (let x = 0; x < left; x++) if (unlike(x, y)) left = x;
    for (let x = width - 1; x > right; x--) if (unlike(x, y)) right = x;
  }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** The image at another size, each new pixel the average of the area it covers. */
export function resize(img: Image, w: number, h: number): Image {
  const W = Math.max(1, Math.round(w));
  const H = Math.max(1, Math.round(h));
  if (W === img.width && H === img.height) return img;
  const data = new Uint8Array(W * H * 4);
  const sx = img.width / W;
  const sy = img.height / H;
  for (let y = 0; y < H; y++) {
    const y0 = Math.min(img.height - 1, Math.floor(y * sy));
    const y1 = Math.min(img.height, Math.max(y0 + 1, Math.floor((y + 1) * sy)));
    for (let x = 0; x < W; x++) {
      const x0 = Math.min(img.width - 1, Math.floor(x * sx));
      const x1 = Math.min(img.width, Math.max(x0 + 1, Math.floor((x + 1) * sx)));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let i = (yy * img.width + x0) * 4, end = (yy * img.width + x1) * 4; i < end; i += 4) {
          r += img.data[i];
          g += img.data[i + 1];
          b += img.data[i + 2];
          a += img.data[i + 3];
        }
      const n = (y1 - y0) * (x1 - x0);
      const o = (y * W + x) * 4;
      data[o] = Math.round(r / n);
      data[o + 1] = Math.round(g / n);
      data[o + 2] = Math.round(b / n);
      data[o + 3] = Math.round(a / n);
    }
  }
  return { width: W, height: H, data };
}

/** Grey values (alpha composited on white), resized with area averaging to w x h. */
function grey(img: Image, w = img.width, h = img.height): Float64Array {
  return channel(img, -1, w, h);
}

/** One channel (0 red, 1 green, 2 blue; -1 grey), alpha composited on white, resized to w x h. */
function channel(img: Image, ch: number, w = img.width, h = img.height): Float64Array {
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
 * Which cells of a picture, drawn at w x h, hold any of a cover (`COVER`) or stand right beside one, where
 * a smaller copy blends the two; none where nothing is covered.
 */
function coveredCells(img: Image, w: number, h: number): Uint8Array | undefined {
  let cells: Uint8Array | undefined;
  const { data, width, height } = img;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== COVER[3] || COVER.some((c, ch) => data[i - 3 + ch] !== c)) continue;
    cells ??= new Uint8Array(w * h);
    const x = ((i - 3) / 4) % width;
    const y = Math.floor((i - 3) / 4 / width);
    const cell = (at: number, size: number, many: number) =>
      Math.min(many - 1, Math.max(0, Math.floor((at * many) / size)));
    for (let r = cell(y - 1, height, h); r <= cell(y + 1, height, h); r++)
      for (let c = cell(x - 1, width, w); c <= cell(x + 1, width, w); c++) cells[r * w + c] = 1;
  }
  return cells;
}

/**
 * Structural similarity of two images (1 = the same), compared at the template's size in
 * 8x8 windows, per colour channel and averaged, so the same shape in another colour scores
 * lower. The candidate is scaled to the template first. What is covered in either is left out;
 * undefined where nothing else is left.
 */
export function ssim(template: Image, candidate: Image): number | undefined {
  if (!candidate.width || !candidate.height) return 0;
  const w = Math.max(8, Math.min(template.width, 64));
  const h = Math.max(8, Math.min(template.height, 64));
  const covers = [template, candidate].flatMap((img) => coveredCells(img, w, h) ?? []);
  const left = (i: number) => !covers.some((cells) => cells[i]);
  const ta = [0, 1, 2].map((ch) => channel(template, ch, w, h));
  const ca = [0, 1, 2].map((ch) => channel(candidate, ch, w, h));
  let sum = 0;
  for (const ch of [0, 1, 2]) {
    const plane = ssimPlane(ta[ch], ca[ch], w, h, left);
    if (plane === undefined) return undefined;
    sum += plane;
  }
  // Colour: compare the "ink" (pixels that stand out from the template's background).
  const g = grey(template, w, h);
  const bg = [...g].filter((_, i) => left(i)).sort((x, y) => x - y);
  const middle = bg[Math.floor(bg.length / 2)];
  const ink: number[] = [];
  for (let i = 0; i < g.length; i++) if (left(i) && Math.abs(g[i] - middle) > 40) ink.push(i);
  let colour = 1;
  if (ink.length) {
    const mean = (planes: Float64Array[]) =>
      planes.map((p) => ink.reduce((acc, i) => acc + p[i], 0) / ink.length);
    const [mt, mc] = [mean(ta), mean(ca)];
    colour = Math.max(0, 1 - Math.hypot(mt[0] - mc[0], mt[1] - mc[1], mt[2] - mc[2]) / 120);
  }
  return (sum / 3) * colour;
}

/** One channel's similarity, of the cells that are `left`: each window counts for as many as it has of them. */
function ssimPlane(
  a: Float64Array,
  b: Float64Array,
  w: number,
  h: number,
  left: (i: number) => boolean,
): number | undefined {
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  const win = 8;
  let total = 0;
  let count = 0;
  for (let y = 0; y + win <= h; y += 4)
    for (let x = 0; x + win <= w; x += 4) {
      const cells: number[] = [];
      for (let j = 0; j < win; j++)
        for (let i = 0; i < win; i++) if (left((y + j) * w + x + i)) cells.push((y + j) * w + x + i);
      const n = cells.length;
      if (n < 2) continue;
      let ma = 0;
      let mb = 0;
      for (const i of cells) {
        ma += a[i];
        mb += b[i];
      }
      ma /= n;
      mb /= n;
      let va = 0;
      let vb = 0;
      let cov = 0;
      for (const i of cells) {
        const da = a[i] - ma;
        const db = b[i] - mb;
        va += da * da;
        vb += db * db;
        cov += da * db;
      }
      va /= n - 1;
      vb /= n - 1;
      cov /= n - 1;
      total += (n * ((2 * ma * mb + C1) * (2 * cov + C2))) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
      count += n;
    }
  return count ? total / count : undefined;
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
