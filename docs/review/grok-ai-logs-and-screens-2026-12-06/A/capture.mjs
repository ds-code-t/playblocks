// Capture a few hundred local browser screenshots of one generated page.
// Rerun: see README.md. Writes shots and manifest under PB_SCRATCH (default C:\pb\gcc\ai\scratch-A).
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const scratch = process.env.PB_SCRATCH || 'C:/pb/gcc/ai/scratch-A';
const outDir = join(scratch, 'shots');
const html = readFileSync(join(here, 'page.html'));

const FIELD = new Set([6, 7, 8, 9, 10, 11, 12, 13, 14]);

function jobs() {
  const list = [];
  for (let step = 0; step < 60; step++) {
    list.push({ id: `s${String(step).padStart(2, '0')}-base`, step, caret: 0, sec: 0, tag: 'base' });
    list.push({ id: `s${String(step).padStart(2, '0')}-reshoot`, step, caret: 0, sec: 0, tag: 'reshoot' });
    list.push({ id: `s${String(step).padStart(2, '0')}-sec1`, step, caret: 0, sec: 1, tag: 'clock' });
    list.push({ id: `s${String(step).padStart(2, '0')}-sec8`, step, caret: 0, sec: 8, tag: 'clock8' });
    if (FIELD.has(step % 20)) {
      list.push({ id: `s${String(step).padStart(2, '0')}-caret`, step, caret: 1, sec: 0, tag: 'caret' });
      list.push({ id: `s${String(step).padStart(2, '0')}-both`, step, caret: 1, sec: 1, tag: 'both' });
    }
  }
  for (const step of [12, 32, 52]) list.push({ id: `s${step}-hover`, step, caret: 0, sec: 0, hover: 1, tag: 'hover' });
  list.push({ id: 'plate-red', plate: 'x', plateSize: 28, tag: 'plate', step: -1 });
  list.push({ id: 'plate-red24', plate: 'x', plateSize: 24, tag: 'plate', step: -1 });
  list.push({ id: 'plate-red36', plate: 'x', plateSize: 36, tag: 'plate', step: -1 });
  list.push({ id: 'plate-tri', plate: 'tri', plateSize: 28, tag: 'plate', step: -1 });
  list.push({ id: 'plate-broken', plate: 'broken', plateSize: 28, tag: 'plate', step: -1 });
  list.push({ id: 'plate-banner', plate: 'banner', tag: 'plate', step: -1 });
  return list;
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function loadPlaywright() {
  // playwright's index.js is `module.exports = require('playwright-core')`.
  // A static ESM import does not see the named `chromium` export.
  const require = createRequire(import.meta.url);
  return require(join(scratch, 'node_modules', 'playwright'));
}

const pids = [];
function notePid(pid, what) {
  if (!pid) return;
  pids.push({ pid, what });
  appendFileSync(join(scratch, 'pids.txt'), `${pid}\t${what}\n`);
}

const server = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(html);
});
notePid(process.pid, 'capture-node');
const port = await listen(server);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(scratch, 'pids.txt'), `${process.pid}\tcapture-node\n`);

const { chromium } = loadPlaywright();
// Playwright 1.65 Browser has no process(). BrowserServer does, so record that pid.
let browserServer;
let browser;
async function shutdown() {
  if (browser) {
    const b = browser;
    browser = null;
    await b.close().catch((e) => console.log('browser close', e.message));
  }
  if (browserServer) {
    const s = browserServer;
    browserServer = null;
    await s.close().catch((e) => console.log('browser server close', e.message));
  }
  server.close();
}
process.on('unhandledRejection', (e) => {
  console.error(e);
  shutdown().finally(() => process.exit(1));
});
browserServer = await chromium.launchServer({ headless: true });
const browserProc = typeof browserServer.process === 'function' ? browserServer.process() : null;
notePid(browserProc?.pid, 'chromium');
browser = await chromium.connect(browserServer.wsEndpoint());
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });

const manifest = [];
const list = jobs();
const t0 = Date.now();
let n = 0;
for (const job of list) {
  const meta = await page.evaluate((o) => window.render(o), {
    step: job.step,
    caret: job.caret || 0,
    sec: job.sec || 0,
    hover: job.hover || 0,
    plate: job.plate || '',
    plateSize: job.plateSize || 0,
  });
  const pngPath = join(outDir, `${job.id}.png`);
  const png = await page.screenshot({
    path: pngPath,
    type: 'png',
    scale: 'css',
    caret: 'initial',
    animations: 'disabled',
  });
  let jpgBytes = 0;
  let jpgPath = '';
  // JPEG quality 60 is what PlayBlocks attachScreenshot stores. Skin 0 only, to keep the run short.
  if (job.step >= 0 && job.step < 20) {
    jpgPath = join(outDir, `${job.id}.jpg`);
    const jpg = await page.screenshot({
      path: jpgPath,
      type: 'jpeg',
      quality: 60,
      scale: 'css',
      caret: 'initial',
      animations: 'disabled',
    });
    jpgBytes = jpg.length;
  }
  manifest.push({
    id: job.id,
    tag: job.tag,
    step: job.step,
    phase: meta.phase ?? null,
    skin: meta.skin ?? null,
    caret: job.caret || 0,
    sec: job.sec || 0,
    hover: job.hover || 0,
    plate: job.plate || '',
    png: pngPath,
    pngBytes: png.length,
    jpg: jpgPath,
    jpgBytes,
    boxes: meta.boxes,
  });
  n++;
  if (n % 40 === 0) console.log(`captured ${n}/${list.length} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

// Real text caret, not the synthetic bar. Playwright's default hides it; PlayBlocks passes caret:'initial'.
await page.evaluate(() => window.render({ step: 7, caret: 0, sec: 0 }));
await page.locator('#email').click();
const real = [];
for (let i = 0; i < 8; i++) {
  const p = join(outDir, `real-caret-${i}.png`);
  const buf = await page.screenshot({ path: p, type: 'png', scale: 'css', caret: 'initial', animations: 'disabled' });
  real.push({ id: `real-caret-${i}`, png: p, pngBytes: buf.length, tag: 'realcaret' });
  await new Promise((r) => setTimeout(r, 180));
}
for (const mode of ['hide', 'initial']) {
  const p = join(outDir, `real-caret-mode-${mode}.png`);
  const buf = await page.screenshot({ path: p, type: 'png', scale: 'css', caret: mode, animations: 'disabled' });
  real.push({ id: `real-caret-mode-${mode}`, png: p, pngBytes: buf.length, tag: 'realcaret-mode', caretMode: mode });
}

// Element picture, clip, and a clock mask, on the error step and the email step.
const element = [];
for (const spec of [
  { step: 15, sel: '#banner', name: 'banner' },
  { step: 15, sel: '#erricon', name: 'icon' },
  { step: 9, sel: '#email', name: 'email' },
]) {
  await page.evaluate((step) => window.render({ step, caret: 0, sec: 0 }), spec.step);
  const loc = page.locator(spec.sel);
  const box = await loc.boundingBox();
  const elPath = join(outDir, `el-${spec.name}.png`);
  const el = await loc.screenshot({ path: elPath, type: 'png', scale: 'css', caret: 'initial', animations: 'disabled' });
  const clipPath = join(outDir, `clip-${spec.name}.png`);
  const clip = await page.screenshot({
    path: clipPath,
    type: 'png',
    scale: 'css',
    caret: 'initial',
    animations: 'disabled',
    clip: { x: box.x, y: box.y, width: box.width, height: box.height },
  });
  const fullPath = join(outDir, `full-for-${spec.name}.png`);
  const full = await page.screenshot({ path: fullPath, type: 'png', scale: 'css', caret: 'initial', animations: 'disabled' });
  element.push({
    name: spec.name,
    step: spec.step,
    box,
    elementBytes: el.length,
    clipBytes: clip.length,
    fullBytes: full.length,
    element: elPath,
    clip: clipPath,
    full: fullPath,
  });
}
await page.evaluate(() => window.render({ step: 15, caret: 0, sec: 0 }));
const maskedPath = join(outDir, 'masked-clock.png');
const masked = await page.screenshot({
  path: maskedPath,
  type: 'png',
  scale: 'css',
  caret: 'initial',
  animations: 'disabled',
  mask: [page.locator('#clock')],
});
element.push({ name: 'masked-clock', maskedBytes: masked.length, masked: maskedPath });

const doc = {
  capturedAt: new Date().toISOString(),
  port,
  viewport: { width: 1280, height: 720, deviceScaleFactor: 1 },
  playwrightNote: "png and jpeg quality 60, scale css, animations disabled, caret initial (PlayBlocks attachScreenshot)",
  count: manifest.length,
  elapsedMs: Date.now() - t0,
  pids,
  frames: manifest,
  realCaret: real,
  element,
};
writeFileSync(join(scratch, 'manifest.json'), JSON.stringify(doc));
console.log(`done ${manifest.length} frames in ${doc.elapsedMs}ms port ${port} chromium ${browserProc?.pid ?? 'unknown'}`);

await shutdown();
writeFileSync(join(scratch, 'pids.txt'), '');
