// Flipbook size experiment. Rerun: see README.md in this folder.
// Writes numbers beside this script and bulky files under C:\pb\gcc\ai\scratch-C\out.
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';

const scratch = 'C:\\pb\\gcc\\ai\\scratch-C';
const outDir = join(scratch, 'out');
const ffmpeg = 'C:\\Users\\Admin\\AppData\\Local\\ms-playwright\\ffmpeg-1013\\ffmpeg-win64.exe';
const here = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const pageHtml = readFileSync(join(here, 'page.html'));
const W = 1280;
const H = 720;
const GW = 64;
const GH = 36;
const started = [];

mkdirSync(outDir, { recursive: true });

function track(name, pid) {
  if (!pid) return;
  if (started.some((row) => row.pid === pid)) return;
  started.push({ name, pid, at: new Date().toISOString() });
  writeFileSync(join(scratch, 'pids.json'), JSON.stringify({ node: process.pid, started }, null, 2));
}

function childProcesses(parentPid) {
  const raw = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Get-CimInstance Win32_Process -Filter "ParentProcessId=${Number(parentPid)}" | Select-Object ProcessId,Name | ConvertTo-Json -Compress`,
    ],
    { encoding: 'utf8', timeout: 20000 },
  );
  if (!raw || !raw.trim()) return [];
  const parsed = JSON.parse(raw);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  return rows.filter((row) => row && row.ProcessId).map((row) => ({ pid: row.ProcessId, name: row.Name }));
}

function trackDescendants(rootPid) {
  const queue = [rootPid];
  const seen = new Set([rootPid]);
  while (queue.length) {
    const parent = queue.shift();
    const kids = childProcesses(parent);
    for (const kid of kids) {
      if (seen.has(kid.pid)) continue;
      seen.add(kid.pid);
      track(kid.name || 'child', kid.pid);
      queue.push(kid.pid);
    }
  }
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function sha12(buf) {
  return createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

function u16(n) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}
function u24(n) {
  return Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
}
function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}
function riffChunk(tag, data) {
  const pad = data.length & 1 ? Buffer.from([0]) : Buffer.alloc(0);
  return Buffer.concat([Buffer.from(tag), u32(data.length), data, pad]);
}

function webpChunks(file) {
  const chunks = [];
  let o = 12;
  while (o + 8 <= file.length) {
    const tag = file.subarray(o, o + 4).toString('ascii');
    const size = file.readUInt32LE(o + 4);
    const end = o + 8 + size;
    chunks.push({ tag, raw: file.subarray(o, end + (size & 1)) });
    o = end + (size & 1);
  }
  return chunks;
}

/** One animated WebP. Each frame is a full still WebP. No cross-frame compression. */
function muxWebp(frames) {
  const w = frames[0].w;
  const h = frames[0].h;
  const vp8x = Buffer.concat([Buffer.from([0x02, 0, 0, 0]), u24(w - 1), u24(h - 1)]);
  const anim = Buffer.concat([Buffer.from([255, 255, 255, 255]), u16(0)]);
  const parts = [riffChunk('VP8X', vp8x), riffChunk('ANIM', anim)];
  for (const frame of frames) {
    const bitstream = webpChunks(frame.webp).find((c) => c.tag === 'VP8 ' || c.tag === 'VP8L');
    if (!bitstream) throw new Error('still webp had no VP8 bitstream');
    const header = Buffer.concat([
      u24(0),
      u24(0),
      u24(frame.w - 1),
      u24(frame.h - 1),
      u24(frame.durationMs),
      Buffer.from([0x02]),
    ]);
    parts.push(riffChunk('ANMF', Buffer.concat([header, bitstream.raw])));
  }
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from('RIFF'), u32(body.length + 4), Buffer.from('WEBP'), body]);
}

function readWebpDurations(file) {
  const durations = [];
  for (const chunk of webpChunks(file)) {
    if (chunk.tag !== 'ANMF') continue;
    const payload = chunk.raw.subarray(8);
    durations.push(payload[12] | (payload[13] << 8) | (payload[14] << 16));
  }
  return durations;
}

function pngChunk(type, data) {
  const td = Buffer.concat([Buffer.from(type), data]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, c]);
}

function filterRgba(rgba, w, h) {
  const stride = w * 4;
  const out = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    const dest = (stride + 1) * y;
    out[dest] = 0;
    rgba.copy(out, dest + 1, y * stride, (y + 1) * stride);
  }
  return out;
}

/** Lossless APNG, full frames, delay in milliseconds (delay denominator 1000). */
function muxApng(frames, level) {
  const w = frames[0].w;
  const h = frames[0].h;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const actl = Buffer.alloc(8);
  actl.writeUInt32BE(frames.length, 0);
  actl.writeUInt32BE(0, 4);
  let seq = 0;
  const parts = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('acTL', actl)];
  frames.forEach((frame, i) => {
    const fctl = Buffer.alloc(26);
    fctl.writeUInt32BE(seq++, 0);
    fctl.writeUInt32BE(w, 4);
    fctl.writeUInt32BE(h, 8);
    fctl.writeUInt16BE(Math.min(65535, frame.durationMs), 20);
    fctl.writeUInt16BE(1000, 22);
    parts.push(pngChunk('fcTL', fctl));
    const compressed = deflateSync(filterRgba(frame.rgba, w, h), { level });
    if (i === 0) {
      parts.push(pngChunk('IDAT', compressed));
    } else {
      const data = Buffer.alloc(4 + compressed.length);
      data.writeUInt32BE(seq++, 0);
      compressed.copy(data, 4);
      parts.push(pngChunk('fdAT', data));
    }
  });
  parts.push(pngChunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts);
}

function grids(rgba, w, h) {
  const n = GW * GH;
  const ySum = new Float64Array(n);
  const cbSum = new Float64Array(n);
  const crSum = new Float64Array(n);
  const count = new Float64Array(n);
  for (let row = 0; row < h; row++) {
    const cy = Math.min(GH - 1, Math.floor((row * GH) / h));
    for (let col = 0; col < w; col++) {
      const cx = Math.min(GW - 1, Math.floor((col * GW) / w));
      const i = (row * w + col) * 4;
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      const k = cy * GW + cx;
      ySum[k] += 0.299 * r + 0.587 * g + 0.114 * b;
      cbSum[k] += 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      crSum[k] += 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      count[k] += 1;
    }
  }
  for (let i = 0; i < n; i++) {
    ySum[i] /= count[i];
    cbSum[i] /= count[i];
    crSum[i] /= count[i];
  }
  return { y: ySum, cb: cbSum, cr: crSum };
}

function componentStats(changed) {
  const seen = new Uint8Array(changed.length);
  const componentSizes = [];
  let kept = 0;
  for (let i = 0; i < changed.length; i++) {
    if (!changed[i] || seen[i]) continue;
    const stack = [i];
    seen[i] = 1;
    let size = 0;
    while (stack.length) {
      const p = stack.pop();
      size += 1;
      const x = p % GW;
      const y = Math.floor(p / GW);
      const next = [];
      if (x > 0) next.push(p - 1);
      if (x + 1 < GW) next.push(p + 1);
      if (y > 0) next.push(p - GW);
      if (y + 1 < GH) next.push(p + GW);
      for (const q of next) {
        if (changed[q] && !seen[q]) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    componentSizes.push(size);
    if (size > 2) kept += size;
  }
  return { componentSizes, kept };
}

function compareGrids(a, b) {
  const changed = new Uint8Array(GW * GH);
  const lumaOnly = new Uint8Array(GW * GH);
  let n = 0;
  let lumaN = 0;
  for (let i = 0; i < changed.length; i++) {
    const luma = Math.abs(a.y[i] - b.y[i]) >= 24;
    const colour = Math.abs(a.cb[i] - b.cb[i]) >= 36 || Math.abs(a.cr[i] - b.cr[i]) >= 36;
    if (luma) {
      lumaOnly[i] = 1;
      lumaN += 1;
    }
    if (luma || colour) {
      changed[i] = 1;
      n += 1;
    }
  }
  const both = componentStats(changed);
  const lumaStats = componentStats(lumaOnly);
  return {
    changedCells: n,
    keptCells: both.kept,
    componentSizes: both.componentSizes,
    chg: both.kept / (GW * GH),
    same: both.kept === 0,
    lumaChangedCells: lumaN,
    lumaKeptCells: lumaStats.kept,
    lumaComponentSizes: lumaStats.componentSizes,
    lumaChg: lumaStats.kept / (GW * GH),
    lumaSame: lumaStats.kept === 0,
  };
}

async function cropJpegSize(sharp, png, box) {
  if (!box || box.w < 1 || box.h < 1) return null;
  const jpeg = await sharp(png).extract({ left: box.x, top: box.y, width: box.w, height: box.h }).jpeg({ quality: 60 }).toBuffer();
  return jpeg.length;
}

function dirtyRect(prev, next, w, h) {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let changed = 0;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      const i = row + x * 4;
      const d = Math.max(
        Math.abs(prev[i] - next[i]),
        Math.abs(prev[i + 1] - next[i + 1]),
        Math.abs(prev[i + 2] - next[i + 2]),
      );
      if (d >= 24) {
        changed += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (changed === 0) return { changedPixels: 0, share: 0, box: null };
  return {
    changedPixels: changed,
    share: changed / (w * h),
    box: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
  };
}

function runProc(cmd, args, timeoutMs, cwd) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cmd, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    track('ffmpeg', child.pid);
    let err = '';
    child.stderr.on('data', (d) => {
      err += d.toString();
      if (err.length > 20000) err = err.slice(-10000);
    });
    const timer = setTimeout(() => {
      child.kill();
    }, timeoutMs);
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolvePromise(err);
      else reject(new Error(`ffmpeg exit ${code}: ${err.slice(-800)}`));
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

const checkout = [
  { name: 'home', holdMs: 1200, state: { screen: 'home', clock: '10:42:00', cart: 0 } },
  { name: 'clock', holdMs: 800, state: { screen: 'home', clock: '10:42:01', cart: 0 } },
  { name: 'caret-on', holdMs: 400, state: { screen: 'home', clock: '10:42:01', cart: 0, caret: true } },
  { name: 'caret-off', holdMs: 400, state: { screen: 'home', clock: '10:42:01', cart: 0 } },
  { name: 'search-text', holdMs: 800, state: { screen: 'home', clock: '10:42:01', cart: 0, query: 'mug' } },
  { name: 'results', holdMs: 1000, state: { screen: 'results', clock: '10:42:01', cart: 0, query: 'mug' } },
  { name: 'detail', holdMs: 1000, state: { screen: 'detail', clock: '10:42:01', cart: 0 } },
  { name: 'toast', holdMs: 800, state: { screen: 'detail', clock: '10:42:01', cart: 1, toast: 'Added to cart' } },
  { name: 'cart', holdMs: 1000, state: { screen: 'cart', clock: '10:42:01', cart: 1 } },
  { name: 'form', holdMs: 800, state: { screen: 'form', clock: '10:42:01', cart: 1 } },
  { name: 'name', holdMs: 600, state: { screen: 'form', clock: '10:42:01', cart: 1, name: 'Ava' } },
  { name: 'error', holdMs: 1500, state: { screen: 'form', clock: '10:42:01', cart: 1, name: 'Ava', card: '411', error: true } },
  { name: 'fixed', holdMs: 800, state: { screen: 'form', clock: '10:42:01', cart: 1, name: 'Ava', card: '411111111111' } },
  { name: 'spinner', holdMs: 1200, state: { screen: 'spinner', clock: '10:42:01', cart: 1 } },
  { name: 'spinner-same', holdMs: 1200, state: { screen: 'spinner', clock: '10:42:01', cart: 1 } },
  { name: 'success', holdMs: 1500, state: { screen: 'success', clock: '10:42:01', cart: 1 } },
  { name: 'success-clock', holdMs: 800, state: { screen: 'success', clock: '10:42:02', cart: 1 } },
  { name: 'modal', holdMs: 1000, state: { screen: 'success', clock: '10:42:02', cart: 1, modal: true } },
  { name: 'modal-closed', holdMs: 800, state: { screen: 'success', clock: '10:42:02', cart: 1 } },
  { name: 'error-icon', holdMs: 1000, state: { screen: 'success', clock: '10:42:02', cart: 1, icon: true } },
];

const typing = [];
let card = '';
for (const ch of '411111111111') {
  card += ch;
  typing.push({
    name: `card-${card.length}`,
    holdMs: 200,
    state: { screen: 'form', clock: '10:42:01', cart: 1, name: 'Ava', card },
  });
}

async function shoot(page, sharp, steps) {
  const rows = [];
  let t = 0;
  let prevGrid = null;
  let prevRaw = null;
  let keptGrid = null;
  let keptRaw = null;
  let keptId = null;
  let keptDuration = 0;
  const kept = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    await page.evaluate((s) => window.pbApply(s), step.state);
    await page.waitForSelector('h1');
    await page.waitForTimeout(40);
    const jpeg = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css', caret: 'initial' });
    const png = await page.screenshot({ type: 'png', scale: 'css', caret: 'initial' });
    const boxes = await page.evaluate(() => window.pbBoxes());
    const decoded = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const raw = decoded.data;
    const grid = grids(raw, decoded.info.width, decoded.info.height);
    const versusPrev = prevGrid ? compareGrids(prevGrid, grid) : null;
    const versusKept = keptGrid ? compareGrids(keptGrid, grid) : null;
    const pixels = prevRaw ? dirtyRect(prevRaw, raw, W, H) : null;
    const same = Boolean(versusKept && versusKept.same);
    const lumaSameAsKept = Boolean(versusKept && versusKept.lumaSame);
    const boxJson = JSON.stringify(boxes);
    const row = {
      step: i + 1,
      name: step.name,
      holdMs: step.holdMs,
      t,
      jpegBytes: jpeg.length,
      pngBytes: png.length,
      jpegId: sha12(jpeg),
      pngId: sha12(png),
      boxCount: boxes.length,
      boxBytes: Buffer.byteLength(boxJson),
      boxId: sha12(Buffer.from(boxJson)),
      boxes,
      changedCells: versusPrev ? versusPrev.changedCells : 0,
      keptCells: versusPrev ? versusPrev.keptCells : 0,
      componentSizes: versusPrev ? versusPrev.componentSizes : [],
      chg: versusPrev ? Number(versusPrev.chg.toFixed(4)) : 0,
      lumaChangedCells: versusPrev ? versusPrev.lumaChangedCells : 0,
      lumaKeptCells: versusPrev ? versusPrev.lumaKeptCells : 0,
      lumaComponentSizes: versusPrev ? versusPrev.lumaComponentSizes : [],
      lumaChg: versusPrev ? Number(versusPrev.lumaChg.toFixed(4)) : 0,
      pixelShare: pixels ? Number(pixels.share.toFixed(6)) : 0,
      changedPixels: pixels ? pixels.changedPixels : 0,
      dirty: pixels ? pixels.box : null,
      cropJpegBytes: await cropJpegSize(sharp, png, pixels && pixels.box),
      sameAsKept: same,
      lumaSameAsKept,
    };
    if (!same) {
      if (kept.length) kept[kept.length - 1].durationMs = keptDuration;
      keptDuration = step.holdMs;
      keptId = row.jpegId;
      keptGrid = grid;
      keptRaw = raw;
      kept.push({
        id: keptId,
        name: step.name,
        step: row.step,
        durationMs: step.holdMs,
        jpeg,
        png,
        rgba: raw,
        w: decoded.info.width,
        h: decoded.info.height,
      });
    } else {
      keptDuration += step.holdMs;
    }
    row.frameId = keptId;
    rows.push(row);
    prevGrid = grid;
    prevRaw = raw;
    t += step.holdMs;
  }
  if (kept.length) kept[kept.length - 1].durationMs = keptDuration;
  return { rows, kept, totalMs: t };
}

function sum(rows, key) {
  return rows.reduce((n, row) => n + row[key], 0);
}

function uniqueBytes(rows, idKey, byteKey) {
  const seen = new Map();
  for (const row of rows) {
    if (!seen.has(row[idKey])) seen.set(row[idKey], row[byteKey]);
  }
  let bytes = 0;
  for (const n of seen.values()) bytes += n;
  return { files: seen.size, bytes };
}

async function main() {
  track('node', process.pid);
  const { createRequire } = await import('node:module');
  const require = createRequire(join(scratch, 'package.json'));
  const { chromium } = require('playwright');
  const sharp = require('sharp');
  const playwrightVersion = require('playwright/package.json').version;
  const sharpVersion = require('sharp/package.json').version;

  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    if (path === '/' || path === '/page.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(pageHtml);
      return;
    }
    const file = resolve(outDir, path.slice(1));
    if (!file.startsWith(outDir)) {
      res.writeHead(403);
      res.end();
      return;
    }
    try {
      const body = readFileSync(file);
      const type = file.endsWith('.webp')
        ? 'image/webp'
        : file.endsWith('.png')
          ? 'image/png'
          : file.endsWith('.webm')
            ? 'video/webm'
            : 'application/octet-stream';
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolvePromise) => server.listen(0, '127.0.0.1', resolvePromise));
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}/`;

  let browser = null;
  const notes = [];
  try {
    browser = await chromium.launch({ headless: true });
    const launched = browser.options && browser.options.browserProcess && browser.options.browserProcess.process;
    track('chromium', launched && launched.pid);
    if (!launched || !launched.pid) notes.push('chromium pid was not on browser.options.browserProcess.process; recorded Win32 children of this node process instead');
    try {
      trackDescendants(process.pid);
    } catch (err) {
      notes.push(`descendant pid query failed: ${err.message}`);
    }
    const videoDir = join(outDir, 'video');
    mkdirSync(videoDir, { recursive: true });
    const videoContext = await browser.newContext({
      viewport: { width: W, height: H },
      deviceScaleFactor: 1,
      recordVideo: { dir: videoDir, size: { width: W, height: H } },
    });
    const videoPage = await videoContext.newPage();
    const videoStarted = Date.now();
    await videoPage.goto(origin);
    for (const step of checkout) {
      await videoPage.evaluate((s) => window.pbApply(s), step.state);
      await videoPage.waitForSelector('h1');
      await videoPage.waitForTimeout(step.holdMs);
    }
    const videoWallMs = Date.now() - videoStarted;
    const video = videoPage.video();
    await videoContext.close();
    const videoPath = await video.path();
    const videoBytes = statSync(videoPath).size;
    console.log('progress video', videoBytes, videoWallMs);

    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await page.goto(origin);
    const shotStarted = Date.now();
    const checkoutShot = await shoot(page, sharp, checkout);
    const checkoutShotMs = Date.now() - shotStarted;

    const overlay = [];
    for (const step of checkout) {
      await page.evaluate((s) => {
        window.pbApply(s);
        const boxes = window.pbBoxes();
        let layer = document.getElementById('pb-boxes');
        if (!layer) {
          layer = document.createElement('div');
          layer.id = 'pb-boxes';
          layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5';
          document.body.appendChild(layer);
        }
        layer.innerHTML = boxes
          .map(
            (b) =>
              `<div style="position:absolute;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;border:2px solid rgba(0,128,70,.9);box-sizing:border-box"></div>`,
          )
          .join('');
      }, step.state);
      await page.waitForTimeout(30);
      const jpeg = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css', caret: 'initial' });
      overlay.push(jpeg.length);
      await page.evaluate(() => {
        const layer = document.getElementById('pb-boxes');
        if (layer) layer.remove();
      });
    }

    await page.goto(origin);
    const typingStarted = Date.now();
    const typingShot = await shoot(page, sharp, typing);
    const typingShotMs = Date.now() - typingStarted;
    console.log('progress shots', checkoutShot.kept.length, typingShot.kept.length);

    async function stillWebp(png, quality) {
      const started = Date.now();
      const webp = await sharp(png).webp(quality === 'lossless' ? { lossless: true } : { quality }).toBuffer();
      return { webp, ms: Date.now() - started };
    }

    async function encodeFilm(label, kept, quality) {
      const frames = [];
      let encodeMs = 0;
      for (const frame of kept) {
        const still = await stillWebp(frame.png, quality);
        encodeMs += still.ms;
        frames.push({ webp: still.webp, durationMs: frame.durationMs, w: frame.w, h: frame.h });
      }
      const muxStarted = Date.now();
      const file = muxWebp(frames);
      encodeMs += Date.now() - muxStarted;
      const fileName = `${label}-q${quality}.webp`;
      writeFileSync(join(outDir, fileName), file);
      return {
        file: fileName,
        bytes: file.length,
        frames: frames.length,
        encodeMs,
        durations: readWebpDurations(file),
        stillBytes: frames.map((f) => f.webp.length),
      };
    }

    const webpLossy = await encodeFilm('checkout', checkoutShot.kept, 60);
    console.log('progress webp', webpLossy.bytes);
    const webpLosslessStarted = Date.now();
    let webpLossless = null;
    try {
      webpLossless = await encodeFilm('checkout', checkoutShot.kept, 'lossless');
    } catch (e) {
      notes.push(`lossless animated webp NOT completed: ${e.message}`);
    }
    const typingWebp = await encodeFilm('typing', typingShot.kept, 60);

    let apng = { bytes: null, encodeMs: null, error: null };
    try {
      const probe = deflateSync(filterRgba(checkoutShot.kept[0].rgba, W, H), { level: 9 });
      const level = probe.length >= 0 && checkoutShot.kept.length > 8 ? 6 : 9;
      // Level 6 keeps the run inside the time budget. The file is still lossless.
      const started = Date.now();
      const file = muxApng(
        checkoutShot.kept.map((frame) => ({ rgba: frame.rgba, w: frame.w, h: frame.h, durationMs: frame.durationMs })),
        6,
      );
      writeFileSync(join(outDir, 'checkout.apng'), file);
      // Touch probe so the deflate result is not discarded by a minifier. It is not the file.
      apng = { bytes: file.length, encodeMs: Date.now() - started, level: 6, probeBytes: probe.length, levelNote: level };
    } catch (e) {
      apng = { error: e.message };
    }
    console.log('progress apng', apng.bytes || apng.error);

    let vp9 = { error: 'NOT RUN' };
    try {
      const args = ['-y', '-hide_banner', '-loglevel', 'error'];
      const inputs = [];
      checkoutShot.kept.forEach((frame, i) => {
        const name = `kept-${i}.png`;
        writeFileSync(join(outDir, name), frame.png);
        args.push('-loop', '1', '-t', (frame.durationMs / 1000).toFixed(3), '-i', name);
        inputs.push(`[${i}:v]`);
      });
      args.push(
        '-filter_complex',
        `${inputs.join('')}concat=n=${checkoutShot.kept.length}:v=1:a=0[v]`,
        '-map',
        '[v]',
        '-an',
        '-c:v',
        'libvpx-vp9',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        '32',
        '-b:v',
        '0',
        '-cpu-used',
        '4',
        '-deadline',
        'good',
        '-threads',
        '4',
        '-row-mt',
        '1',
        'checkout-vp9.webm',
      );
      const started = Date.now();
      await runProc(ffmpeg, args, 120000, outDir);
      vp9 = { bytes: statSync(join(outDir, 'checkout-vp9.webm')).size, encodeMs: Date.now() - started, crf: 32, pixFmt: 'yuv420p', threads: 4 };
    } catch (e) {
      vp9 = { error: e.message };
    }
    console.log('progress vp9', vp9.bytes || vp9.error);

    async function filmMae(fileName, kept) {
      try {
        const decoded = await sharp(readFileSync(join(outDir, fileName)), { animated: true, pages: -1 })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const pageH = decoded.info.pageHeight || decoded.info.height;
        const pages = decoded.info.pages || 1;
        const maes = [];
        const n = Math.min(3, pages, kept.length);
        for (let p = 0; p < n; p++) {
          const src = await sharp(kept[p].png).ensureAlpha().raw().toBuffer();
          const off = p * pageH * decoded.info.width * 4;
          const pixels = decoded.info.width * pageH;
          let sum = 0;
          for (let i = 0; i < pixels; i++) {
            const a = off + i * 4;
            const b = i * 4;
            sum += Math.abs(decoded.data[a] - src[b]);
            sum += Math.abs(decoded.data[a + 1] - src[b + 1]);
            sum += Math.abs(decoded.data[a + 2] - src[b + 2]);
          }
          maes.push(Number((sum / (pixels * 3)).toFixed(3)));
        }
        return { pages, pageHeight: pageH, width: decoded.info.width, maeRgbFirstFrames: maes };
      } catch (e) {
        return { error: e.message };
      }
    }
    const lossyMae = await filmMae(webpLossy.file, checkoutShot.kept);

    async function samplePixel(src, waitMs) {
      await page.goto(`${origin}${src}`);
      await page.waitForSelector('img');
      await page.waitForTimeout(waitMs);
      return page.evaluate(() => {
        const img = document.querySelector('img');
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 640, 360, 1, 1, 0, 0, 1, 1);
        return Array.from(ctx.getImageData(0, 0, 1, 1).data);
      });
    }

    const red = await sharp({ create: { width: W, height: H, channels: 3, background: { r: 220, g: 30, b: 30 } } })
      .webp({ quality: 60 })
      .toBuffer();
    const blue = await sharp({ create: { width: W, height: H, channels: 3, background: { r: 30, g: 60, b: 200 } } })
      .webp({ quality: 60 })
      .toBuffer();
    const timingWebp = muxWebp([
      { webp: red, durationMs: 3000, w: W, h: H },
      { webp: blue, durationMs: 500, w: W, h: H },
    ]);
    writeFileSync(join(outDir, 'timing.webp'), timingWebp);
    const redPng = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 220, g: 30, b: 30, alpha: 1 } } })
      .png()
      .toBuffer();
    const bluePng = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 30, g: 60, b: 200, alpha: 1 } } })
      .ensureAlpha()
      .raw()
      .toBuffer();
    const redRaw = await sharp(redPng).ensureAlpha().raw().toBuffer();
    const timingApng = muxApng(
      [
        { rgba: redRaw, w: W, h: H, durationMs: 3000 },
        { rgba: bluePng, w: W, h: H, durationMs: 500 },
      ],
      1,
    );
    writeFileSync(join(outDir, 'timing.apng'), timingApng);
    await page.setContent(
      '<!doctype html><body style="margin:0"><img width="1280" height="720" src=""></body>',
      { waitUntil: 'load' },
    );
    async function colourAt(file, waitMs) {
      await page.evaluate((src) => {
        const img = document.querySelector('img');
        img.src = src;
      }, `${origin}${file}?t=${Date.now()}`);
      await page.waitForFunction(() => {
        const img = document.querySelector('img');
        return img.complete && img.naturalWidth > 0;
      });
      await page.waitForTimeout(waitMs);
      const canvas = await page.evaluate(() => {
        const img = document.querySelector('img');
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 640, 360, 1, 1, 0, 0, 1, 1);
        return Array.from(ctx.getImageData(0, 0, 1, 1).data);
      });
      const shot = await page.screenshot({ type: 'png', scale: 'css', caret: 'initial' });
      const raw = await sharp(shot).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const x = Math.min(640, raw.info.width - 1);
      const y = Math.min(360, raw.info.height - 1);
      const i = (y * raw.info.width + x) * 4;
      return {
        canvas,
        painted: [raw.data[i], raw.data[i + 1], raw.data[i + 2], raw.data[i + 3]],
        shotW: raw.info.width,
        shotH: raw.info.height,
      };
    }
    const timingMeta = await sharp(timingWebp, { animated: true, pages: -1 }).metadata();
    const playback = {
      webpDurations: readWebpDurations(timingWebp),
      timingWebpPages: timingMeta.pages,
      webpAt400ms: await colourAt('timing.webp', 400),
      webpAt3400ms: await colourAt('timing.webp', 3400),
      apngAt400ms: await colourAt('timing.apng', 400),
      apngAt3400ms: await colourAt('timing.apng', 3400),
    };
    console.log('progress playback', JSON.stringify(playback));

    function findFirst(rows, text) {
      for (const row of rows) {
        const hit = row.boxes.find((b) => b.name.includes(text));
        if (hit) return { step: row.step, name: row.name, t: row.t, box: hit, frameId: row.frameId };
      }
      return null;
    }

    function timeline(rows) {
      return rows
        .map((row) => `step ${row.step} ${row.name} ${row.holdMs}ms img:${row.frameId} chg:${row.chg} same:${row.sameAsKept}`)
        .join('\n');
    }

    function at(rows, step) {
      const row = rows[step - 1];
      const names = row.boxes.map((b) => `${b.role} "${b.name}" ${b.x},${b.y},${b.w},${b.h}`).join('\n');
      return { head: `step ${row.step} ${row.name} t=${row.t}ms frame ${row.frameId} hold ${row.holdMs}ms`, names };
    }

    const checkoutJpegAll = sum(checkoutShot.rows, 'jpegBytes');
    const checkoutPngAll = sum(checkoutShot.rows, 'pngBytes');
    const checkoutJpegUnique = uniqueBytes(checkoutShot.rows, 'jpegId', 'jpegBytes');
    const keptJpeg = checkoutShot.kept.reduce((n, frame) => n + frame.jpeg.length, 0);
    const typingJpegAll = sum(typingShot.rows, 'jpegBytes');
    const typingKeptJpeg = typingShot.kept.reduce((n, frame) => n + frame.jpeg.length, 0);

    async function patchBytes(rows, framesByStep) {
      // Recomputed below from kept frames and dirty boxes already on the rows.
      return framesByStep;
    }
    await patchBytes();

    let patchJpeg = 0;
    let patchPng = 0;
    let keyedJpeg = 0;
    let fullForPatchBase = true;
    for (let i = 0; i < checkoutShot.rows.length; i++) {
      const row = checkoutShot.rows[i];
      if (i === 0 || row.frameId !== checkoutShot.rows[i - 1].frameId) {
        const frame = checkoutShot.kept.find((item) => item.step === row.step);
        const box = i === 0 ? null : row.dirty;
        const area = box ? box.w * box.h : W * H;
        let cropJpeg = frame.jpeg.length;
        let cropPng = frame.png.length;
        if (box && area < W * H) {
          const region = { left: box.x, top: box.y, width: box.w, height: box.h };
          cropJpeg = (await sharp(frame.png).extract(region).jpeg({ quality: 60 }).toBuffer()).length;
          cropPng = (await sharp(frame.png).extract(region).png().toBuffer()).length;
        }
        row.patchJpeg = cropJpeg;
        row.patchPng = cropPng;
        row.patchKeyed = !box || area > 0.5 * W * H;
        patchJpeg += cropJpeg;
        patchPng += cropPng;
        keyedJpeg += row.patchKeyed ? frame.jpeg.length : cropJpeg;
        fullForPatchBase = false;
      } else {
        row.patchJpeg = 0;
        row.patchPng = 0;
      }
    }
    void fullForPatchBase;

    let typingPatch = typingShot.rows[0] ? typingShot.rows[0].jpegBytes : 0;
    let typingKeyed = typingPatch;
    for (let i = 1; i < typingShot.rows.length; i++) {
      const row = typingShot.rows[i];
      const crop = row.cropJpegBytes || row.jpegBytes;
      row.patchJpeg = crop;
      typingPatch += crop;
      const area = row.dirty ? row.dirty.w * row.dirty.h : W * H;
      typingKeyed += !row.dirty || area > 0.5 * W * H ? row.jpegBytes : crop;
    }
    if (typingShot.rows[0]) typingShot.rows[0].patchJpeg = typingShot.rows[0].jpegBytes;

    const boxUnique = uniqueBytes(checkoutShot.rows, 'boxId', 'boxBytes');
    const step12 = at(checkoutShot.rows, 12);
    const timelineText = timeline(checkoutShot.rows);
    const manifest = {
      w: W,
      h: H,
      frames: checkoutShot.kept.map((frame) => ({ id: frame.id, step: frame.step, durationMs: frame.durationMs })),
      steps: checkoutShot.rows.map((row) => ({
        step: row.step,
        name: row.name,
        t: row.t,
        holdMs: row.holdMs,
        frame: row.frameId,
        chg: row.chg,
        boxId: row.boxId,
      })),
    };
    const manifestBytes = Buffer.byteLength(JSON.stringify(manifest));

    const result = {
      when: new Date().toISOString(),
      machine: { node: process.version, playwright: playwrightVersion, chromium: browser.version(), sharp: sharpVersion },
      viewport: { w: W, h: H, scale: 'css' },
      jpeg: 'Playwright screenshot type jpeg quality 60 caret initial',
      grid: '64x36 average Y and chroma. A cell changes at Y delta 24 or chroma delta 36. Groups of 1 or 2 cells are ignored.',
      checkout: {
        steps: checkoutShot.rows.length,
        plannedMs: checkoutShot.totalMs,
        videoWallMs,
        videoBytes,
        videoPath: videoPath.replace(outDir, 'out'),
        shotMs: checkoutShotMs,
        jpegAllBytes: checkoutJpegAll,
        pngAllBytes: checkoutPngAll,
        jpegExactUnique: checkoutJpegUnique,
        perceptualFrames: checkoutShot.kept.length,
        perceptualJpegBytes: keptJpeg,
        manifestBytes,
        boxBytesAll: sum(checkoutShot.rows, 'boxBytes'),
        boxUnique,
        overlayJpegBytes: overlay.reduce((n, v) => n + v, 0),
        cleanJpegBytes: checkoutJpegAll,
        patchJpegBytes: patchJpeg,
        patchPngBytes: patchPng,
        keyedPatchJpegBytes: keyedJpeg,
        webpLossy,
        lossyMae,
        webpLossless: webpLossless && { bytes: webpLossless.bytes, frames: webpLossless.frames, encodeMs: webpLossless.encodeMs },
        apng,
        vp9,
        rows: checkoutShot.rows.map(({ boxes, ...row }) => row),
      },
      typing: {
        steps: typingShot.rows.length,
        plannedMs: typingShot.totalMs,
        shotMs: typingShotMs,
        jpegAllBytes: typingJpegAll,
        perceptualFrames: typingShot.kept.length,
        perceptualJpegBytes: typingKeptJpeg,
        patchJpegBytes: typingPatch,
        keyedPatchJpegBytes: typingKeyed,
        webpBytes: typingWebp.bytes,
        webpEncodeMs: typingWebp.encodeMs,
        rows: typingShot.rows.map(({ boxes, ...row }) => ({
          step: row.step,
          name: row.name,
          jpegBytes: row.jpegBytes,
          changedCells: row.changedCells,
          keptCells: row.keptCells,
          componentSizes: row.componentSizes,
          chg: row.chg,
          lumaChangedCells: row.lumaChangedCells,
          lumaKeptCells: row.lumaKeptCells,
          lumaComponentSizes: row.lumaComponentSizes,
          lumaChg: row.lumaChg,
          sameAsKept: row.sameAsKept,
          lumaSameAsKept: row.lumaSameAsKept,
          dirty: row.dirty,
          changedPixels: row.changedPixels,
          cropJpegBytes: row.cropJpegBytes,
          patchJpeg: row.patchJpeg,
          frameId: row.frameId,
        })),
      },
      queries: {
        atStep12: step12,
        atStep12Chars: step12.head.length + step12.names.length,
        firstSomethingWentWrong: findFirst(checkoutShot.rows, 'Something went wrong'),
        firstPayNow: findFirst(checkoutShot.rows, 'Pay now'),
        firstErrorIcon: findFirst(checkoutShot.rows, 'Error'),
        timelineChars: timelineText.length,
        timelineText,
      },
      playback,
      manifest,
      notes,
      port,
    };
    // Keep element lists for the two query answers only, plus one full step, so the file stays small.
    result.queries.atStep12.boxes = checkoutShot.rows[11].boxes;
    writeFileSync(join(here, 'results.json'), JSON.stringify(result, null, 2));
    writeFileSync(join(outDir, 'results.json'), JSON.stringify(result, null, 2));
    if (webpLossy.bytes < 900000) {
      writeFileSync(join(here, 'sample-checkout.webp'), readFileSync(join(outDir, webpLossy.file)));
    }
    console.log(JSON.stringify({
      perceptualFrames: checkoutShot.kept.length,
      jpegAll: checkoutJpegAll,
      keptJpeg,
      webp: webpLossy.bytes,
      apng: apng.bytes,
      video: videoBytes,
      vp9: vp9.bytes || vp9.error,
      typingFrames: typingShot.kept.length,
      playback,
    }, null, 2));
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch (err) {
        console.error('browser.close failed', err);
      }
    }
    await new Promise((resolvePromise) => server.close(resolvePromise));
    const stillAlive = [];
    for (const row of started) {
      if (row.pid === process.pid) continue;
      if (!pidAlive(row.pid)) continue;
      stillAlive.push(row);
      try {
        process.kill(row.pid);
      } catch (err) {
        console.error('stop pid failed', row.pid, err);
      }
    }
    writeFileSync(
      join(scratch, 'pids.json'),
      JSON.stringify({ node: process.pid, started, browserClosed: true, serverClosed: true, killedAfterClose: stillAlive }, null, 2),
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
