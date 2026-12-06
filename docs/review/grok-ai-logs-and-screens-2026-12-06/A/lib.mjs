// Image measures for the screenshot study. Pure Node (node:zlib, node:crypto).
// PNG path matches what Playwright writes: 8-bit, not interlaced, grey / RGB / RGBA / palette.
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';

export const GW = 64;
export const GH = 36;

export function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

/** Decode a PNG to RGBA. Throws on interlaced or 16-bit files. */
export function decodePng(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!sig.every((b, i) => buf[i] === b)) throw new Error('not a png');
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let color = 0;
  let interlace = 0;
  let palette;
  let trns;
  const idat = [];
  while (pos + 8 <= buf.length) {
    const len = dv.getUint32(pos);
    const type = String.fromCharCode(buf[pos + 4], buf[pos + 5], buf[pos + 6], buf[pos + 7]);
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
  if (depth !== 8 || interlace) throw new Error('png must be 8-bit and not interlaced');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color];
  if (!channels) throw new Error('png colour type ' + color);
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
    let r;
    let g;
    let b;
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
    const o = i * 4;
    data[o] = r;
    data[o + 1] = g;
    data[o + 2] = b;
    data[o + 3] = al;
  }
  return { width, height, data };
}

/** Area-average one channel into w*h. ch -1 is Rec.601 grey. Alpha is composited on white. */
export function channel(img, ch, w, h) {
  const out = new Float64Array(w * h);
  const sx = img.width / w;
  const sy = img.height / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let sum = 0;
      let n = 0;
      for (let yy = y0; yy < y1 && yy < img.height; yy++) {
        for (let xx = x0; xx < x1 && xx < img.width; xx++) {
          const i = (yy * img.width + xx) * 4;
          const a = img.data[i + 3] / 255;
          const g =
            ch < 0
              ? 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2]
              : img.data[i + ch];
          sum += g * a + 255 * (1 - a);
          n++;
        }
      }
      out[y * w + x] = n ? sum / n : 0;
    }
  }
  return out;
}

function bitsFromPred(pred) {
  let bits = 0n;
  for (let i = 0; i < pred.length; i++) if (pred[i]) bits |= 1n << BigInt(i);
  return bits;
}

/** Horizontal gradient hash, 64 bits. Resize to 9x8 grey. */
export function dhash(img) {
  const g = channel(img, -1, 9, 8);
  const pred = new Uint8Array(64);
  let i = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) pred[i++] = g[y * 9 + x] < g[y * 9 + x + 1] ? 1 : 0;
  return bitsFromPred(pred);
}

/** Average hash, 64 bits. 8x8 grey compared with the mean. */
export function ahash(img) {
  const g = channel(img, -1, 8, 8);
  let m = 0;
  for (let i = 0; i < 64; i++) m += g[i];
  m /= 64;
  const pred = new Uint8Array(64);
  for (let i = 0; i < 64; i++) pred[i] = g[i] >= m ? 1 : 0;
  return bitsFromPred(pred);
}

function dct32(src) {
  const N = 32;
  const cos = dct32.cos || (dct32.cos = (() => {
    const c = new Float64Array(N * N);
    for (let k = 0; k < N; k++) for (let n = 0; n < N; n++) c[k * N + n] = Math.cos(((2 * n + 1) * k * Math.PI) / (2 * N));
    return c;
  })());
  const tmp = new Float64Array(N * N);
  const out = new Float64Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let u = 0; u < N; u++) {
      let s = 0;
      const row = y * N;
      for (let x = 0; x < N; x++) s += src[row + x] * cos[u * N + x];
      tmp[row + u] = s;
    }
  }
  for (let u = 0; u < N; u++) {
    for (let v = 0; v < N; v++) {
      let s = 0;
      for (let y = 0; y < N; y++) s += tmp[y * N + u] * cos[v * N + y];
      out[v * N + u] = s;
    }
  }
  return out;
}

/** pHash: 32x32 grey, DCT, low 8x8 compared with their median. 64 bits. */
export function phash(img) {
  const g = channel(img, -1, 32, 32);
  const d = dct32(g);
  const low = new Float64Array(64);
  let i = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) low[i++] = d[y * 32 + x];
  const sorted = Array.from(low).sort((a, b) => a - b);
  const med = (sorted[31] + sorted[32]) / 2;
  const pred = new Uint8Array(64);
  for (i = 0; i < 64; i++) pred[i] = low[i] > med ? 1 : 0;
  return bitsFromPred(pred);
}

/** Haar wavelet hash: 32x32 grey, full Haar, low 8x8 compared with their median. 64 bits. */
export function whash(img) {
  const N = 32;
  const a = channel(img, -1, N, N);
  for (let len = N; len > 1; len >>= 1) {
    const half = len >> 1;
    const tmp = new Float64Array(N * N);
    tmp.set(a);
    for (let y = 0; y < len; y++) {
      for (let x = 0; x < half; x++) {
        const l = a[y * N + 2 * x];
        const r = a[y * N + 2 * x + 1];
        tmp[y * N + x] = (l + r) / 2;
        tmp[y * N + half + x] = (l - r) / 2;
      }
    }
    a.set(tmp);
    for (let x = 0; x < len; x++) {
      for (let y = 0; y < half; y++) {
        const l = tmp[2 * y * N + x];
        const r = tmp[(2 * y + 1) * N + x];
        a[y * N + x] = (l + r) / 2;
        a[(half + y) * N + x] = (l - r) / 2;
      }
    }
  }
  const low = new Float64Array(64);
  let i = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) low[i++] = a[y * N + x];
  const sorted = Array.from(low).sort((p, q) => p - q);
  const med = (sorted[31] + sorted[32]) / 2;
  const pred = new Uint8Array(64);
  for (i = 0; i < 64; i++) pred[i] = low[i] > med ? 1 : 0;
  return bitsFromPred(pred);
}

export function hamming(a, b) {
  let x = a ^ b;
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

/**
 * 64 by 36 grid of average Y, Cb, Cr (uint8). Cb/Cr are stored centred at 128.
 * Colour difference later is the Euclidean distance in CbCr.
 */
export function grid(img) {
  const y = new Uint8Array(GW * GH);
  const cb = new Uint8Array(GW * GH);
  const cr = new Uint8Array(GW * GH);
  const sx = img.width / GW;
  const sy = img.height / GH;
  for (let gy = 0; gy < GH; gy++) {
    const y0 = Math.floor(gy * sy);
    const y1 = Math.max(y0 + 1, Math.min(img.height, Math.floor((gy + 1) * sy)));
    for (let gx = 0; gx < GW; gx++) {
      const x0 = Math.floor(gx * sx);
      const x1 = Math.max(x0 + 1, Math.min(img.width, Math.floor((gx + 1) * sx)));
      let sY = 0;
      let sCb = 0;
      let sCr = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * img.width + xx) * 4;
          const a = img.data[i + 3] / 255;
          const r = img.data[i] * a + 255 * (1 - a);
          const g = img.data[i + 1] * a + 255 * (1 - a);
          const b = img.data[i + 2] * a + 255 * (1 - a);
          sY += 0.299 * r + 0.587 * g + 0.114 * b;
          sCb += 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          sCr += 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          n++;
        }
      }
      const o = gy * GW + gx;
      y[o] = Math.max(0, Math.min(255, Math.round(sY / n)));
      cb[o] = Math.max(0, Math.min(255, Math.round(sCb / n)));
      cr[o] = Math.max(0, Math.min(255, Math.round(sCr / n)));
    }
  }
  return { y, cb, cr, w: img.width, h: img.height };
}

/** Cells that changed. Brightness >= 24, or chroma Euclidean >= 36. */
export function cellMask(a, b, yThr = 24, cThr = 36) {
  const mask = new Uint8Array(GW * GH);
  let n = 0;
  for (let i = 0; i < GW * GH; i++) {
    const dY = Math.abs(a.y[i] - b.y[i]);
    const dC = Math.hypot(a.cb[i] - b.cb[i], a.cr[i] - b.cr[i]);
    if (dY >= yThr || dC >= cThr) {
      mask[i] = 1;
      n++;
    }
  }
  return { mask, n };
}

/** Drop 4-connected groups of at most maxSize cells. Return up to 4 boxes in source pixels. */
export function denoise(mask, imgW, imgH, maxSize = 2) {
  const seen = new Uint8Array(mask.length);
  const boxes = [];
  let kept = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    const q = [i];
    seen[i] = 1;
    const cells = [i];
    for (let qi = 0; qi < q.length; qi++) {
      const c = q[qi];
      const x = c % GW;
      const y = (c / GW) | 0;
      const nb = [];
      if (x > 0) nb.push(c - 1);
      if (x + 1 < GW) nb.push(c + 1);
      if (y > 0) nb.push(c - GW);
      if (y + 1 < GH) nb.push(c + GW);
      for (const n of nb) {
        if (mask[n] && !seen[n]) {
          seen[n] = 1;
          q.push(n);
          cells.push(n);
        }
      }
    }
    if (cells.length <= maxSize) continue;
    kept += cells.length;
    let x0 = GW;
    let y0 = GH;
    let x1 = 0;
    let y1 = 0;
    for (const c of cells) {
      const x = c % GW;
      const y = (c / GW) | 0;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    const cw = imgW / GW;
    const ch = imgH / GH;
    boxes.push({
      x: Math.round(x0 * cw),
      y: Math.round(y0 * ch),
      w: Math.round((x1 - x0 + 1) * cw),
      h: Math.round((y1 - y0 + 1) * ch),
      cells: cells.length,
    });
  }
  boxes.sort((p, q) => q.cells - p.cells);
  return { kept, boxes: boxes.slice(0, 4), groups: boxes.length };
}

/** Mean SSIM of RGB at the template size, capped at 64, in 8x8 windows. 1 is the same. */
export function ssim(a, b) {
  const w = Math.max(8, Math.min(a.width, b.width, 64));
  const h = Math.max(8, Math.min(a.height, b.height, 64));
  let sum = 0;
  for (const ch of [0, 1, 2]) sum += ssimPlane(channel(a, ch, w, h), channel(b, ch, w, h), w, h);
  return sum / 3;
}

function ssimPlane(a, b, w, h) {
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  const win = 8;
  let total = 0;
  let count = 0;
  for (let y = 0; y + win <= h; y += 4) {
    for (let x = 0; x + win <= w; x += 4) {
      let ma = 0;
      let mb = 0;
      for (let j = 0; j < win; j++) {
        for (let i = 0; i < win; i++) {
          ma += a[(y + j) * w + x + i];
          mb += b[(y + j) * w + x + i];
        }
      }
      const n = win * win;
      ma /= n;
      mb /= n;
      let va = 0;
      let vb = 0;
      let cov = 0;
      for (let j = 0; j < win; j++) {
        for (let i = 0; i < win; i++) {
          const da = a[(y + j) * w + x + i] - ma;
          const db = b[(y + j) * w + x + i] - mb;
          va += da * da;
          vb += db * db;
          cov += da * db;
        }
      }
      va /= n - 1;
      vb /= n - 1;
      cov /= n - 1;
      total += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
      count++;
    }
  }
  return count ? total / count : 0;
}

export function crop(img, box) {
  const x0 = Math.max(0, box.x | 0);
  const y0 = Math.max(0, box.y | 0);
  const x1 = Math.min(img.width, x0 + (box.w | 0));
  const y1 = Math.min(img.height, y0 + (box.h | 0));
  const w = Math.max(0, x1 - x0);
  const h = Math.max(0, y1 - y0);
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    data.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x1) * 4), y * w * 4);
  }
  return { width: w, height: h, data };
}

/** Share of pixels whose channels differ by more than tol. Samples every pixel. */
export function pixelShare(a, b, tol = 0) {
  const n = Math.min(a.data.length, b.data.length) / 4;
  let diff = 0;
  const w = Math.min(a.width, b.width);
  const h = Math.min(a.height, b.height);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * a.width + x) * 4;
      const j = (y * b.width + x) * 4;
      if (
        Math.abs(a.data[i] - b.data[j]) > tol ||
        Math.abs(a.data[i + 1] - b.data[j + 1]) > tol ||
        Math.abs(a.data[i + 2] - b.data[j + 2]) > tol
      )
        diff++;
    }
  }
  return { diff, n: w * h, share: diff / (w * h) };
}
