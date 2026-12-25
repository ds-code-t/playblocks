// Template search for a known error icon and a "something went wrong" panel.
// Pure-JS normalised correlation, then OpenCV matchTemplate and ORB if the wasm build loads.
// Rerun: see README.md.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { decodePng, channel, crop, ssim } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const scratch = process.env.PB_SCRATCH || 'C:/pb/gcc/ai/scratch-A';
const manifest = JSON.parse(readFileSync(join(scratch, 'manifest.json'), 'utf8'));
const byId = new Map(manifest.frames.map((f) => [f.id, f]));

function loadPng(id) {
  const f = byId.get(id);
  if (!f) throw new Error('missing frame ' + id);
  return { frame: f, img: decodePng(readFileSync(f.png)) };
}

function greyFull(img) {
  return channel(img, -1, img.width, img.height);
}

function nccScore(screen, sw, tpl, tw, th, x, y) {
  const n = tw * th;
  let mt = 0;
  for (let i = 0; i < n; i++) mt += tpl[i];
  mt /= n;
  let st = 0;
  for (let i = 0; i < n; i++) {
    const d = tpl[i] - mt;
    st += d * d;
  }
  st = Math.sqrt(st);
  let ms = 0;
  for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) ms += screen[(y + j) * sw + (x + i)];
  ms /= n;
  let vs = 0;
  let cov = 0;
  for (let j = 0; j < th; j++) {
    for (let i = 0; i < tw; i++) {
      const s = screen[(y + j) * sw + (x + i)] - ms;
      const t = tpl[j * tw + i] - mt;
      vs += s * s;
      cov += s * t;
    }
  }
  if (!st || !vs) return 0;
  return cov / (st * Math.sqrt(vs));
}

/** Coarse search on a 4x shrink, then a full-resolution check around the best few peaks. */
function search(screenImg, templateImg) {
  const factor = 4;
  const sw = Math.max(1, Math.round(screenImg.width / factor));
  const sh = Math.max(1, Math.round(screenImg.height / factor));
  const tw = Math.max(1, Math.round(templateImg.width / factor));
  const th = Math.max(1, Math.round(templateImg.height / factor));
  const smallS = channel(screenImg, -1, sw, sh);
  const smallT = channel(templateImg, -1, tw, th);
  const peaks = [];
  const t0 = performance.now();
  for (let y = 0; y + th <= sh; y++) {
    for (let x = 0; x + tw <= sw; x++) {
      const score = nccScore(smallS, sw, smallT, tw, th, x, y);
      if (peaks.length < 5 || score > peaks[peaks.length - 1].score) {
        peaks.push({ score, x, y });
        peaks.sort((a, b) => b.score - a.score);
        if (peaks.length > 5) peaks.pop();
      }
    }
  }
  const coarseMs = performance.now() - t0;
  const fullS = greyFull(screenImg);
  const fullT = greyFull(templateImg);
  let best = { score: -2, x: 0, y: 0 };
  const t1 = performance.now();
  for (const peak of peaks) {
    const cx = peak.x * factor;
    const cy = peak.y * factor;
    for (let y = Math.max(0, cy - factor); y <= Math.min(screenImg.height - templateImg.height, cy + factor); y++) {
      for (let x = Math.max(0, cx - factor); x <= Math.min(screenImg.width - templateImg.width, cx + factor); x++) {
        const score = nccScore(fullS, screenImg.width, fullT, templateImg.width, templateImg.height, x, y);
        if (score > best.score) best = { score, x, y };
      }
    }
  }
  const refineMs = performance.now() - t1;
  const box = { x: best.x, y: best.y, w: templateImg.width, h: templateImg.height };
  const found = crop(screenImg, box);
  return {
    ncc: best.score,
    at: box,
    ssim: found.width ? ssim(templateImg, found) : 0,
    coarseMs,
    refineMs,
    coarsePeaks: peaks.map((p) => ({ score: Math.round(p.score * 1000) / 1000, x: p.x * factor, y: p.y * factor })),
  };
}

function scoreAt(screenImg, templateImg, box) {
  if (!box) return null;
  const fullS = greyFull(screenImg);
  const fullT = greyFull(templateImg);
  if (box.x + templateImg.width > screenImg.width || box.y + templateImg.height > screenImg.height) return null;
  const ncc = nccScore(fullS, screenImg.width, fullT, templateImg.width, templateImg.height, box.x, box.y);
  const found = crop(screenImg, { x: box.x, y: box.y, w: templateImg.width, h: templateImg.height });
  return { ncc, ssim: ssim(templateImg, found) };
}

const red = loadPng('plate-red');
const iconBox = red.frame.boxes.icon;
const icon = crop(red.img, iconBox);
const bannerPlate = loadPng('plate-banner');
const bannerBox = bannerPlate.frame.boxes.banner;
const banner = crop(bannerPlate.img, bannerBox);

const targets = ['s00-base', 's15-base', 's16-base', 's19-base', 'plate-red24', 'plate-red36', 'plate-tri', 'plate-broken'];
const results = [];
for (const id of targets) {
  const screen = loadPng(id);
  const t = performance.now();
  const hit = search(screen.img, icon);
  const atTruth = scoreAt(screen.img, icon, screen.frame.boxes.icon);
  results.push({
    id,
    tag: screen.frame.tag,
    phase: screen.frame.phase,
    hasIconBox: !!screen.frame.boxes.icon,
    searchMs: Math.round(performance.now() - t),
    icon: hit,
    atDomIcon: atTruth,
  });
  console.log(id, 'ncc', hit.ncc.toFixed(3), 'ssim', hit.ssim.toFixed(3), 'ms', Math.round(performance.now() - t));
}

const bannerTargets = ['s00-base', 's15-base', 's16-base'];
const bannerHits = [];
for (const id of bannerTargets) {
  const screen = loadPng(id);
  const t = performance.now();
  const hit = search(screen.img, banner);
  bannerHits.push({ id, searchMs: Math.round(performance.now() - t), ...hit });
  console.log('banner', id, 'ncc', hit.ncc.toFixed(3), 'ssim', hit.ssim.toFixed(3), 'ms', Math.round(performance.now() - t));
}

let opencv = { loaded: false };
try {
  const tLoad = performance.now();
  // Package main is dist/opencv.js (Emscripten). dist/src/index.js is types only.
  // https://github.com/TechStark/opencv-js#basic-usage
  const requireCv = createRequire(import.meta.url);
  const cvModule = requireCv(join(scratch, 'node_modules', '@techstark', 'opencv-js'));
  let cv = cvModule.default || cvModule;
  if (cv instanceof Promise) cv = await cv;
  if (!cv.Mat) {
    await new Promise((resolve) => {
      cv.onRuntimeInitialized = resolve;
    });
  }
  const loadMs = performance.now() - tLoad;
  const screen = loadPng('s15-base').img;
  const absent = loadPng('s00-base').img;
  function matGray(img) {
    const m = cv.matFromArray(img.height, img.width, cv.CV_8UC4, img.data);
    const g = new cv.Mat();
    cv.cvtColor(m, g, cv.COLOR_RGBA2GRAY);
    m.delete();
    return g;
  }
  function matchOne(screenImg, templateImg) {
    const src = matGray(screenImg);
    const tpl = matGray(templateImg);
    const out = new cv.Mat();
    const t = performance.now();
    cv.matchTemplate(src, tpl, out, cv.TM_CCOEFF_NORMED);
    const ms = performance.now() - t;
    const mm = cv.minMaxLoc(out);
    src.delete();
    tpl.delete();
    out.delete();
    return { ms, max: mm.maxVal, at: mm.maxLoc };
  }
  const present = matchOne(screen, icon);
  const missing = matchOne(absent, icon);
  const bannerHit = matchOne(screen, banner);
  let orb = null;
  try {
    const src = matGray(screen);
    const tpl = matGray(icon);
    const orbDet = typeof cv.ORB?.create === 'function' ? cv.ORB.create() : new cv.ORB();
    const kp1 = new cv.KeyPointVector();
    const kp2 = new cv.KeyPointVector();
    const d1 = new cv.Mat();
    const d2 = new cv.Mat();
    const t = performance.now();
    orbDet.detectAndCompute(tpl, new cv.Mat(), kp1, d1);
    orbDet.detectAndCompute(src, new cv.Mat(), kp2, d2);
    const ms = performance.now() - t;
    orb = { ms, templateKeypoints: kp1.size(), screenKeypoints: kp2.size(), templateDesc: d1.rows, screenDesc: d2.rows };
    src.delete();
    tpl.delete();
    d1.delete();
    d2.delete();
  } catch (e) {
    orb = { error: String(e.message || e) };
  }
  opencv = { loaded: true, loadMs: Math.round(loadMs), present, missing, bannerOnError: bannerHit, orb };
  console.log('opencv', JSON.stringify(opencv));
} catch (e) {
  opencv = { loaded: false, error: String(e.message || e) };
  console.log('opencv skipped', opencv.error);
}

const out = {
  iconPixels: { w: icon.width, h: icon.height },
  bannerPixels: { w: banner.width, h: banner.height },
  method: 'NCC on a 4x shrink, then ±4px at full size, SSIM of the winner against the template',
  icons: results.map((r) => ({
    id: r.id,
    phase: r.phase,
    searchMs: r.searchMs,
    ncc: r.icon.ncc,
    ssim: r.icon.ssim,
    at: r.icon.at,
    coarseMs: r.icon.coarseMs,
    refineMs: r.icon.refineMs,
    atDom: r.atDomIcon,
  })),
  banners: bannerHits,
  opencv,
};
const outDir = join(here, 'results');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'match.json'), JSON.stringify(out, null, 2));
console.log('wrote match.json');
