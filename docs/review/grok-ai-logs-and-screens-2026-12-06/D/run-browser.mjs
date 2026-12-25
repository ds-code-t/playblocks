// Real Chromium pixels for a caret, a clock, a banner and a dark page.
// Rerun:
//   npm i --prefix C:\pb\gcc\ai\scratch-D playwright@1.65.2
//   npx --prefix C:\pb\gcc\ai\scratch-D playwright install chromium
//   node docs/review/grok-ai-logs-and-screens-2026-12-06/D/run-browser.mjs
// Writes results/browser.json. Closes the browser itself.

import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const pwPath = 'C:/pb/gcc/ai/scratch-D/node_modules/playwright/index.js';
const { chromium } = require(pwPath);
const here = dirname(fileURLToPath(import.meta.url));
const pageUrl = pathToFileURL(join(here, 'page.html')).href;

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let o = 8;
  let w = 0;
  let h = 0;
  let color = 2;
  const parts = [];
  while (o + 8 <= u.length) {
    const len = (u[o] << 24) | (u[o + 1] << 16) | (u[o + 2] << 8) | u[o + 3];
    const type = String.fromCharCode(u[o + 4], u[o + 5], u[o + 6], u[o + 7]);
    const data = u.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      w = (data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3];
      h = (data[4] << 24) | (data[5] << 16) | (data[6] << 8) | data[7];
      color = data[9];
    } else if (type === 'IDAT') parts.push(data);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  let n = 0;
  for (const part of parts) n += part.length;
  const comp = new Uint8Array(n);
  let at = 0;
  for (const part of parts) {
    comp.set(part, at);
    at += part.length;
  }
  const raw = inflateSync(comp);
  const ch = color === 6 ? 4 : color === 2 ? 3 : 0;
  if (!ch) throw new Error(`PNG color type ${color} not handled`);
  const img = new Uint8Array(w * h * 3);
  const stride = w * ch;
  let s = 0;
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[s++];
    const row = raw.subarray(s, s + stride);
    s += stride;
    const out = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const left = i >= ch ? out[i - ch] : 0;
      const up = prev[i];
      const ul = i >= ch ? prev[i - ch] : 0;
      let v = row[i];
      if (filter === 1) v = (v + left) & 255;
      else if (filter === 2) v = (v + up) & 255;
      else if (filter === 3) v = (v + ((left + up) >> 1)) & 255;
      else if (filter === 4) v = (v + paeth(left, up, ul)) & 255;
      out[i] = v;
    }
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const j = x * ch;
      img[i] = out[j];
      img[i + 1] = out[j + 1];
      img[i + 2] = out[j + 2];
    }
    prev = out;
  }
  return { img, w, h };
}

function grid(pic) {
  const tw = 64;
  const th = 36;
  const y = new Float64Array(tw * th);
  const cb = new Float64Array(tw * th);
  const cr = new Float64Array(tw * th);
  for (let ty = 0; ty < th; ty++) {
    const y0 = (ty * pic.h / th) | 0;
    const y1 = Math.max(y0 + 1, ((ty + 1) * pic.h / th) | 0);
    for (let tx = 0; tx < tw; tx++) {
      const x0 = (tx * pic.w / tw) | 0;
      const x1 = Math.max(x0 + 1, ((tx + 1) * pic.w / tw) | 0);
      let sy = 0;
      let sb = 0;
      let sr = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * pic.w + xx) * 3;
          const r = pic.img[i];
          const g = pic.img[i + 1];
          const b = pic.img[i + 2];
          sy += 0.299 * r + 0.587 * g + 0.114 * b;
          sb += 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          sr += 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          n++;
        }
      }
      const o = ty * tw + tx;
      y[o] = sy / n;
      cb[o] = sb / n;
      cr[o] = sr / n;
    }
  }
  return { y, cb, cr };
}

function dHash(pic) {
  const g = [];
  const tw = 9;
  const th = 8;
  for (let ty = 0; ty < th; ty++) {
    const y0 = (ty * pic.h / th) | 0;
    const y1 = Math.max(y0 + 1, ((ty + 1) * pic.h / th) | 0);
    for (let tx = 0; tx < tw; tx++) {
      const x0 = (tx * pic.w / tw) | 0;
      const x1 = Math.max(x0 + 1, ((tx + 1) * pic.w / tw) | 0);
      let s = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * pic.w + xx) * 3;
          s += 0.299 * pic.img[i] + 0.587 * pic.img[i + 1] + 0.114 * pic.img[i + 2];
          n++;
        }
      }
      g.push(s / n);
    }
  }
  let bits = 0n;
  let bit = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (g[y * 9 + x] > g[y * 9 + x + 1]) bits |= 1n << bit;
      bit++;
    }
  }
  return bits;
}

function hamming(a, b) {
  let x = a ^ b;
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

function compare(a, b) {
  let pixels = 0;
  for (let i = 0; i < a.img.length; i += 3) {
    if (a.img[i] !== b.img[i] || a.img[i + 1] !== b.img[i + 1] || a.img[i + 2] !== b.img[i + 2]) pixels++;
  }
  const A = grid(a);
  const B = grid(b);
  const changed = new Uint8Array(64 * 36);
  for (let i = 0; i < changed.length; i++) {
    const dY = Math.abs(A.y[i] - B.y[i]);
    const dC = Math.hypot(A.cb[i] - B.cb[i], A.cr[i] - B.cr[i]);
    if (dY >= 24 || dC >= 36) changed[i] = 1;
  }
  const seen = new Uint8Array(changed.length);
  let raw = 0;
  let kept = 0;
  const sizes = [];
  for (let i = 0; i < changed.length; i++) {
    raw += changed[i];
    if (!changed[i] || seen[i]) continue;
    const stack = [i];
    seen[i] = 1;
    const cells = [];
    while (stack.length) {
      const cur = stack.pop();
      cells.push(cur);
      const x = cur % 64;
      const y = (cur / 64) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= 64 || ny >= 36) continue;
          const j = ny * 64 + nx;
          if (!changed[j] || seen[j]) continue;
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    sizes.push(cells.length);
    if (cells.length > 2) kept += cells.length;
  }
  return {
    changedPixels: pixels,
    rawCells: raw,
    keptCells: kept,
    chg: Math.round((kept / 2304) * 10000) / 10000,
    componentSizes: sizes.sort((p, q) => q - p).slice(0, 6),
    dHashHamming: hamming(dHash(a), dHash(b)),
  };
}

async function shoot(page, caret) {
  const buf = await page.screenshot({ type: 'png', caret, animations: 'disabled' });
  return decodePng(buf);
}

// Playwright 1.65's client Browser has no process(). The Chromium pid is a
// descendant of this Node process. Record those pids, then always close.
function descendantPids(root) {
  const raw = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name | ConvertTo-Json -Compress'],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  const rows = JSON.parse(raw);
  const list = Array.isArray(rows) ? rows : [rows];
  const byParent = new Map();
  for (const row of list) {
    const parent = row.ParentProcessId;
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(row);
  }
  const out = [];
  const stack = [root];
  const seen = new Set();
  while (stack.length) {
    const id = stack.pop();
    for (const row of byParent.get(id) ?? []) {
      if (seen.has(row.ProcessId)) continue;
      seen.add(row.ProcessId);
      out.push({ pid: row.ProcessId, name: row.Name, parent: row.ParentProcessId });
      stack.push(row.ProcessId);
    }
  }
  return out;
}

const browser = await chromium.launch({ headless: true });
const nodePid = process.pid;
let children = [];
const t0 = performance.now();
try {
  children = descendantPids(nodePid);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await page.goto(pageUrl);
  await page.waitForTimeout(50);
  const idle = await shoot(page, 'hide');
  await page.locator('#card').focus();
  const caret = await shoot(page, 'initial');
  const caretHidden = await shoot(page, 'hide');
  await page.evaluate(() => {
    document.querySelector('#clock').textContent = '10:41:03';
  });
  const clock = await shoot(page, 'hide');
  await page.evaluate(() => document.body.classList.add('banner'));
  const banner = await shoot(page, 'hide');
  await page.evaluate(() => document.body.classList.add('dark'));
  const dark = await shoot(page, 'hide');
  const pairs = {
    caretShownAgainstIdle: compare(idle, caret),
    caretHiddenAgainstIdle: compare(idle, caretHidden),
    caretShownAgainstHidden: compare(caretHidden, caret),
    clockTickAgainstIdle: compare(idle, clock),
    clockTickAgainstFocused: compare(caretHidden, clock),
    errorBanner: compare(clock, banner),
    darkPageAfterBanner: compare(banner, dark),
  };
  const out = {
    nodePid,
    children,
    ms: Math.round(performance.now() - t0),
    viewport: '1280x720',
    deviceScaleFactor: 1,
    pairs,
    note: 'Playwright 1.65 client Browser has no process(). children are descendants of this node process, stopped by browser.close().',
  };
  mkdirSync(join(here, 'results'), { recursive: true });
  writeFileSync(join(here, 'results', 'browser.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
} finally {
  await browser.close();
}
