// Baseline JPEG reader that keeps only the DC term of each 8x8 block.
// The block average is DC/8 + 128. AC terms sum to zero over the block, so the
// average does not need a full IDCT. Returns null if the file is progressive or odd.

function buildHuffman(counts, symbols) {
  const map = new Map();
  let code = 0;
  let k = 0;
  for (let len = 1; len <= 16; len++) {
    for (let i = 0; i < counts[len - 1]; i++) {
      map.set(`${len}:${code}`, symbols[k++]);
      code++;
    }
    code <<= 1;
  }
  return map;
}

class Bits {
  constructor(buf, i) {
    this.buf = buf;
    this.i = i;
    this.bit = 0;
    this.cur = 0;
    this.ended = false;
  }
  byte() {
    if (this.i >= this.buf.length) {
      this.ended = true;
      return -1;
    }
    const b = this.buf[this.i++];
    if (b !== 0xff) return b;
    if (this.i >= this.buf.length) {
      this.ended = true;
      return -1;
    }
    const n = this.buf[this.i++];
    if (n === 0) return 0xff;
    this.i -= 2;
    this.ended = true;
    return -1;
  }
  read(n) {
    let v = 0;
    for (let k = 0; k < n; k++) {
      if (this.bit === 0) {
        this.cur = this.byte();
        if (this.cur < 0) return -1;
        this.bit = 8;
      }
      this.bit--;
      v = (v << 1) | ((this.cur >> this.bit) & 1);
    }
    return v;
  }
}

function sym(bits, table) {
  let code = 0;
  for (let len = 1; len <= 16; len++) {
    const b = bits.read(1);
    if (b < 0) return -1;
    code = (code << 1) | b;
    const s = table.get(`${len}:${code}`);
    if (s !== undefined) return s;
  }
  return -1;
}

function extend(raw, cat) {
  if (!cat) return 0;
  if (raw < 1 << (cat - 1)) return raw - ((1 << cat) - 1);
  return raw;
}

function skipAc(bits, table) {
  let k = 1;
  while (k < 64) {
    const s = sym(bits, table);
    if (s < 0) return false;
    if (s === 0) return true;
    const run = s >> 4;
    const cat = s & 15;
    if (!cat) {
      k += 16;
      continue;
    }
    k += run + 1;
    if (bits.read(cat) < 0) return false;
  }
  return true;
}

function readDc(bits, table, pred) {
  const cat = sym(bits, table);
  if (cat < 0) return null;
  const raw = cat ? bits.read(cat) : 0;
  if (raw < 0) return null;
  return pred + extend(raw, cat);
}

/**
 * @param {Buffer} buf
 * @returns {{width:number,height:number,blocksX:number,blocksY:number,y:Float64Array}|null}
 */
export function jpegDcMeans(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let width = 0;
  let height = 0;
  let comps = [];
  const quant = [];
  const dcTab = [];
  const acTab = [];
  let i = 2;
  let scan = null;
  while (i + 4 < buf.length) {
    if (buf[i] !== 0xff) return null;
    while (buf[i + 1] === 0xff) i++;
    const marker = buf[i + 1];
    if (marker === 0xd9) break;
    if (marker >= 0xd0 && marker <= 0xd7) {
      i += 2;
      continue;
    }
    const len = (buf[i + 2] << 8) | buf[i + 3];
    const body = buf.subarray(i + 4, i + 2 + len);
    if (marker === 0xc0) {
      height = (body[1] << 8) | body[2];
      width = (body[3] << 8) | body[4];
      const n = body[5];
      comps = [];
      let p = 6;
      for (let c = 0; c < n; c++) {
        const id = body[p];
        const s = body[p + 1];
        comps.push({ id, h: s >> 4, v: s & 15, tq: body[p + 2] });
        p += 3;
      }
    } else if (marker === 0xc2) {
      return null;
    } else if (marker === 0xdb) {
      let p = 0;
      while (p < body.length) {
        const id = body[p] & 15;
        const prec = body[p] >> 4;
        p++;
        const q = new Uint16Array(64);
        if (prec) {
          for (let k = 0; k < 64; k++) {
            q[k] = (body[p] << 8) | body[p + 1];
            p += 2;
          }
        } else {
          for (let k = 0; k < 64; k++) q[k] = body[p++];
        }
        quant[id] = q;
      }
    } else if (marker === 0xc4) {
      let p = 0;
      while (p < body.length) {
        const cls = body[p] >> 4;
        const id = body[p] & 15;
        p++;
        const counts = Array.from(body.subarray(p, p + 16));
        p += 16;
        const n = counts.reduce((s, v) => s + v, 0);
        const symbols = Array.from(body.subarray(p, p + n));
        p += n;
        const table = buildHuffman(counts, symbols);
        if (cls === 0) dcTab[id] = table;
        else acTab[id] = table;
      }
    } else if (marker === 0xda) {
      const n = body[0];
      const order = [];
      let p = 1;
      for (let c = 0; c < n; c++) {
        order.push({ id: body[p], dc: body[p + 1] >> 4, ac: body[p + 1] & 15 });
        p += 2;
      }
      scan = { order, start: i + 2 + len };
      break;
    }
    i += 2 + len;
  }
  if (!scan || !comps.length) return null;
  const byId = new Map(comps.map((c) => [c.id, c]));
  const maxH = Math.max(...comps.map((c) => c.h));
  const maxV = Math.max(...comps.map((c) => c.v));
  const mcuW = maxH * 8;
  const mcuH = maxV * 8;
  const blocksX = Math.ceil(width / 8);
  const blocksY = Math.ceil(height / 8);
  const yMeans = new Float64Array(blocksX * blocksY);
  const bits = new Bits(buf, scan.start);
  const pred = new Map();
  for (const c of comps) pred.set(c.id, 0);
  const mcusX = Math.ceil(width / mcuW);
  const mcusY = Math.ceil(height / mcuH);
  const yComp = comps.reduce((a, b) => (a.h * a.v >= b.h * b.v ? a : b));
  const yId = yComp.id;
  for (let my = 0; my < mcusY; my++) {
    for (let mx = 0; mx < mcusX; mx++) {
      for (const item of scan.order) {
        const comp = byId.get(item.id);
        const q = quant[comp.tq];
        for (let vy = 0; vy < comp.v; vy++) {
          for (let hx = 0; hx < comp.h; hx++) {
            const dc = readDc(bits, dcTab[item.dc], pred.get(item.id));
            if (dc === null || !skipAc(bits, acTab[item.ac])) return null;
            pred.set(item.id, dc);
            if (item.id === yId) {
              const bx = mx * comp.h + hx;
              const by = my * comp.v + vy;
              if (bx < blocksX && by < blocksY) yMeans[by * blocksX + bx] = (dc * q[0]) / 8 + 128;
            }
          }
        }
      }
    }
  }
  return { width, height, blocksX, blocksY, y: yMeans };
}

/** Fold 8x8 block averages into the 64x36 grid the change score uses. */
export function dcGridY(dc) {
  const { GW, GH } = { GW: 64, GH: 36 };
  const y = new Uint8Array(GW * GH);
  const sx = dc.width / GW;
  const sy = dc.height / GH;
  for (let gy = 0; gy < GH; gy++) {
    const y0 = gy * sy;
    const y1 = (gy + 1) * sy;
    for (let gx = 0; gx < GW; gx++) {
      const x0 = gx * sx;
      const x1 = (gx + 1) * sx;
      let s = 0;
      let n = 0;
      const bxa = Math.floor(x0 / 8);
      const bxb = Math.min(dc.blocksX - 1, Math.floor((x1 - 0.01) / 8));
      const bya = Math.floor(y0 / 8);
      const byb = Math.min(dc.blocksY - 1, Math.floor((y1 - 0.01) / 8));
      for (let by = bya; by <= byb; by++) {
        for (let bx = bxa; bx <= bxb; bx++) {
          s += dc.y[by * dc.blocksX + bx];
          n++;
        }
      }
      y[gy * GW + gx] = Math.max(0, Math.min(255, Math.round(s / n)));
    }
  }
  return y;
}
