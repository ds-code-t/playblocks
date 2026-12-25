// Score exact and perceptual dedupe, change scores, and image spans on the captured shots.
// Rerun: see README.md. Reads PB_SCRATCH/manifest.json. Writes results/summary.json here.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import {
  GW, GH, sha256, decodePng, dhash, ahash, phash, whash, hamming, grid, cellMask, denoise, ssim, pixelShare,
} from './lib.mjs';
import { jpegDcMeans, dcGridY } from './jpegdc.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const scratch = process.env.PB_SCRATCH || 'C:/pb/gcc/ai/scratch-A';
const require = createRequire(import.meta.url);

function load(name) {
  return require(join(scratch, 'node_modules', name));
}

const manifest = JSON.parse(readFileSync(join(scratch, 'manifest.json'), 'utf8'));
const frames = manifest.frames.filter((f) => f.tag !== 'plate');
const byId = new Map(manifest.frames.map((f) => [f.id, f]));

function pad(n) {
  return String(n).padStart(2, '0');
}

const DELTA = {
  0: 'scene',
  1: 'identical',
  2: 'big',
  3: 'small',
  4: 'small',
  5: 'medium',
  6: 'big',
  7: 'small',
  8: 'small',
  9: 'small',
  10: 'medium',
  11: 'medium',
  12: 'big',
  13: 'big',
  14: 'small',
  15: 'big',
  16: 'medium',
  17: 'medium',
  18: 'small',
  19: 'big',
};

console.log('decoding', frames.length, 'png frames');
const feat = new Map();
let decodeMs = 0;
let hashMs = 0;
let gridMs = 0;
const decodeSamples = [];
for (const f of frames) {
  const buf = readFileSync(f.png);
  const t0 = performance.now();
  const img = decodePng(buf);
  const t1 = performance.now();
  const byteHash = sha256(buf);
  const pixelHash = sha256(img.data);
  const hashes = { d: dhash(img), a: ahash(img), p: phash(img), w: whash(img) };
  const t2 = performance.now();
  const g = grid(img);
  const t3 = performance.now();
  decodeMs += t1 - t0;
  hashMs += t2 - t1;
  gridMs += t3 - t2;
  decodeSamples.push(t1 - t0);
  feat.set(f.id, { byteHash, pixelHash, hashes, g, w: img.width, h: img.height, pngBytes: buf.length });
}
console.log('decoded', feat.size);

function pairList() {
  const pairs = [];
  const add = (a, b, cls, expect) => {
    if (!feat.has(a) || !feat.has(b)) return;
    pairs.push({ a, b, cls, expect });
  };
  for (let step = 0; step < 60; step++) {
    const id = `s${pad(step)}`;
    add(`${id}-base`, `${id}-reshoot`, 'reshoot', 'same');
    add(`${id}-base`, `${id}-sec1`, 'clock', 'same');
    add(`${id}-base`, `${id}-sec8`, 'clock8', 'same');
    add(`${id}-base`, `${id}-caret`, 'caret', 'same');
    add(`${id}-base`, `${id}-both`, 'both', 'same');
    add(`${id}-base`, `${id}-hover`, 'hover', 'border');
    if (step < 59) {
      const next = step + 1;
      const kind = DELTA[next % 20];
      const expect = kind === 'identical' ? 'same' : 'different';
      add(`s${pad(step)}-base`, `s${pad(next)}-base`, `step-${kind}`, expect);
    }
  }
  // Same phase, different skin (header colour). A real change.
  for (let step = 0; step < 20; step++) add(`s${pad(step)}-base`, `s${pad(step + 20)}-base`, 'skin', 'different');
  return pairs;
}

const pairs = pairList();
console.log('pairs', pairs.length);

let pixelmatch;
try {
  pixelmatch = (await import(pathToFileURL(join(scratch, 'node_modules', 'pixelmatch', 'index.js')).href)).default;
} catch (e) {
  console.log('pixelmatch import failed', e.message);
}

let odiff;
try {
  // odiff.js is CommonJS (`module.exports = { ODiffServer }`). Require it.
  const mod = load('odiff-bin');
  odiff = new mod.ODiffServer();
} catch (e) {
  console.log('odiff import failed', e.message);
}

const cache = new Map();
function imageOf(id) {
  if (cache.has(id)) {
    const v = cache.get(id);
    cache.delete(id);
    cache.set(id, v);
    return v;
  }
  const img = decodePng(readFileSync(byId.get(id).png));
  cache.set(id, img);
  if (cache.size > 6) cache.delete(cache.keys().next().value);
  return img;
}

const SAME_RULES = [
  { name: 'byte hash', same: (m) => m.byte },
  { name: 'pixel hash', same: (m) => m.pixel },
  { name: 'dHash = 0', same: (m) => m.d === 0 },
  { name: 'dHash <= 5', same: (m) => m.d <= 5 },
  { name: 'dHash <= 10', same: (m) => m.d <= 10 },
  { name: 'aHash <= 5', same: (m) => m.a <= 5 },
  { name: 'aHash <= 10', same: (m) => m.a <= 10 },
  { name: 'pHash <= 5', same: (m) => m.p <= 5 },
  { name: 'pHash <= 10', same: (m) => m.p <= 10 },
  { name: 'wHash <= 5', same: (m) => m.w <= 5 },
  { name: 'wHash <= 10', same: (m) => m.w <= 10 },
  { name: 'grid raw cells = 0', same: (m) => m.raw === 0 },
  { name: 'grid noise<=1 = 0', same: (m) => m.n1 === 0 },
  { name: 'grid noise<=2 = 0', same: (m) => m.n2 === 0 },
  { name: 'grid noise<=4 = 0', same: (m) => m.n4 === 0 },
  { name: 'grid chg < 0.5% (noise 2)', same: (m) => m.n2 / (GW * GH) < 0.005 },
  { name: 'pixelmatch < 0.01%', same: (m) => m.pm < 0.0001 },
  { name: 'pixelmatch < 0.1%', same: (m) => m.pm < 0.001 },
  { name: 'pixelmatch < 1%', same: (m) => m.pm < 0.01 },
  { name: 'odiff < 0.1%', same: (m) => m.od != null && m.od < 0.001 },
  { name: 'SSIM >= 0.99', same: (m) => m.ssim >= 0.99 },
  { name: 'SSIM >= 0.995', same: (m) => m.ssim >= 0.995 },
];

const measured = [];
let pmMs = 0;
let ssimMs = 0;
let odMs = 0;
let pmN = 0;
let ssimN = 0;
let odN = 0;
const diffSink = join(scratch, 'diff-sink.png');

for (let i = 0; i < pairs.length; i++) {
  const pair = pairs[i];
  const A = feat.get(pair.a);
  const B = feat.get(pair.b);
  const rawMask = cellMask(A.g, B.g);
  const d1 = denoise(rawMask.mask, A.w, A.h, 1);
  const d2 = denoise(rawMask.mask, A.w, A.h, 2);
  const d4 = denoise(rawMask.mask, A.w, A.h, 4);
  const imgA = imageOf(pair.a);
  const imgB = imageOf(pair.b);
  let pm = null;
  if (pixelmatch && imgA.width === imgB.width && imgA.height === imgB.height) {
    const t = performance.now();
    const n = pixelmatch(imgA.data, imgB.data, null, imgA.width, imgA.height, { threshold: 0.1 });
    pmMs += performance.now() - t;
    pmN++;
    pm = n / (imgA.width * imgA.height);
  }
  const ts = performance.now();
  const sm = ssim(imgA, imgB);
  ssimMs += performance.now() - ts;
  ssimN++;
  let od = null;
  if (odiff) {
    const t = performance.now();
    try {
      const r = await odiff.compare(byId.get(pair.a).png, byId.get(pair.b).png, diffSink, {
        threshold: 0.1,
        antialiasing: true,
      });
      if (odN === 0) console.log('odiff sample', JSON.stringify(r).slice(0, 300), 'pid', odiff.process?.pid);
      // odiff prints diffPercentage on a 0..100 scale. match=true means its own
      // colour threshold (here 0.1) and antialiasing filter found nothing.
      const pct = r.match ? 0 : r.diffPercentage || 0;
      od = pct / 100;
    } catch (e) {
      od = null;
      if (odN === 0) console.log('odiff error', e.message);
    }
    odMs += performance.now() - t;
    odN++;
  }
  measured.push({
    cls: pair.cls,
    expect: pair.expect,
    byte: A.byteHash === B.byteHash,
    pixel: A.pixelHash === B.pixelHash,
    d: hamming(A.hashes.d, B.hashes.d),
    a: hamming(A.hashes.a, B.hashes.a),
    p: hamming(A.hashes.p, B.hashes.p),
    w: hamming(A.hashes.w, B.hashes.w),
    raw: rawMask.n,
    n1: d1.kept,
    n2: d2.kept,
    n4: d4.kept,
    boxes: d2.boxes,
    pm,
    od,
    ssim: sm,
    stepA: pair.a,
    stepB: pair.b,
  });
  if ((i + 1) % 50 === 0) console.log(`pairs ${i + 1}/${pairs.length}`);
}
if (odiff) odiff.stop();

function quantile(xs, q) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * q)));
  return s[i];
}
function median(xs) {
  return quantile(xs, 0.5);
}

const classes = [...new Set(measured.map((m) => m.cls))];
const classStats = {};
for (const cls of classes) {
  const rows = measured.filter((m) => m.cls === cls);
  const num = (key) => rows.map((r) => r[key]).filter((v) => v != null);
  classStats[cls] = {
    n: rows.length,
    expect: rows[0].expect,
    byteSame: rows.filter((r) => r.byte).length,
    pixelSame: rows.filter((r) => r.pixel).length,
    dHash: { med: median(num('d')), p95: quantile(num('d'), 0.95), max: Math.max(...num('d')) },
    aHash: { med: median(num('a')), p95: quantile(num('a'), 0.95), max: Math.max(...num('a')) },
    pHash: { med: median(num('p')), p95: quantile(num('p'), 0.95), max: Math.max(...num('p')) },
    wHash: { med: median(num('w')), p95: quantile(num('w'), 0.95), max: Math.max(...num('w')) },
    rawCells: { med: median(num('raw')), p95: quantile(num('raw'), 0.95), max: Math.max(...num('raw')) },
    noise2: { med: median(num('n2')), p95: quantile(num('n2'), 0.95), max: Math.max(...num('n2')) },
    pm: { med: median(num('pm')), p95: quantile(num('pm'), 0.95), max: Math.max(...num('pm')) },
    od: { med: median(num('od')), p95: quantile(num('od'), 0.95), max: num('od').length ? Math.max(...num('od')) : null },
    ssim: { med: median(num('ssim')), p05: quantile(num('ssim'), 0.05), min: Math.min(...num('ssim')) },
  };
}

const rules = SAME_RULES.map((rule) => {
  const sameRows = measured.filter((m) => m.expect === 'same');
  const diffRows = measured.filter((m) => m.expect === 'different');
  const falseDiff = sameRows.filter((m) => !rule.same(m));
  const falseSame = diffRows.filter((m) => rule.same(m));
  const byCls = {};
  for (const cls of classes) {
    const rows = measured.filter((m) => m.cls === cls);
    byCls[cls] = { n: rows.length, calledSame: rows.filter((m) => rule.same(m)).length };
  }
  return {
    name: rule.name,
    sameN: sameRows.length,
    falseDifferent: falseDiff.length,
    falseDifferentRate: sameRows.length ? falseDiff.length / sameRows.length : null,
    differentN: diffRows.length,
    falseSame: falseSame.length,
    falseSameRate: diffRows.length ? falseSame.length / diffRows.length : null,
    byCls,
  };
});

// Brightness cut and noise size, on the grids already built. Colour cut stays 36.
const sweep = [];
for (const yThr of [8, 12, 24, 36]) {
  for (const maxSize of [0, 1, 2, 4]) {
    let falseSame = 0;
    let falseDiff = 0;
    let sameN = 0;
    let diffN = 0;
    const by = {};
    for (const pair of pairs) {
      if (pair.expect === 'border') continue;
      const A = feat.get(pair.a);
      const B = feat.get(pair.b);
      const mask = cellMask(A.g, B.g, yThr, 36);
      const kept = maxSize === 0 ? mask.n : denoise(mask.mask, A.w, A.h, maxSize).kept;
      const calledSame = kept === 0;
      if (!by[pair.cls]) by[pair.cls] = { n: 0, same: 0 };
      by[pair.cls].n++;
      if (calledSame) by[pair.cls].same++;
      if (pair.expect === 'same') {
        sameN++;
        if (!calledSame) falseDiff++;
      } else if (pair.expect === 'different') {
        diffN++;
        if (calledSame) falseSame++;
      }
    }
    sweep.push({ yThr, noise: maxSize, sameN, falseDiff, diffN, falseSame, by });
  }
}

function spansOf(ids) {
  const spans = [];
  let start = 0;
  for (let i = 1; i < ids.length; i++) {
    const A = feat.get(ids[i - 1]);
    const B = feat.get(ids[i]);
    const mask = cellMask(A.g, B.g);
    const d = denoise(mask.mask, A.w, A.h, 2);
    if (d.kept !== 0) {
      spans.push({ from: start, to: i - 1, n: i - start, bytes: ids.slice(start, i).reduce((s, id) => s + feat.get(id).pngBytes, 0) });
      start = i;
    }
  }
  spans.push({
    from: start,
    to: ids.length - 1,
    n: ids.length - start,
    bytes: ids.slice(start).reduce((s, id) => s + feat.get(id).pngBytes, 0),
  });
  const allBytes = ids.reduce((s, id) => s + feat.get(id).pngBytes, 0);
  const keptBytes = spans.reduce((s, sp) => s + feat.get(ids[sp.from]).pngBytes, 0);
  return { frames: ids.length, spans: spans.length, allBytes, keptBytes, longest: Math.max(...spans.map((s) => s.n)) };
}

const story = [];
for (let step = 0; step < 20; step++) {
  const id = `s${pad(step)}`;
  story.push(`${id}-base`);
  if (feat.has(`${id}-caret`)) story.push(`${id}-caret`);
  story.push(`${id}-sec1`);
}
const baseIds = [];
for (let step = 0; step < 60; step++) baseIds.push(`s${pad(step)}-base`);

const sizes = frames.map((f) => f.pngBytes);
const jpgs = frames.filter((f) => f.jpgBytes);
const jpgSizes = jpgs.map((f) => f.jpgBytes);

// JPEG quality 60 versus the PNG of the same frame. Codec noise, and the DC-only reader.
let jpeg;
try {
  const jpegjs = load('jpeg-js');
  const sample = jpgs.slice(0, 40);
  let fullMs = 0;
  let dcMs = 0;
  let dcOk = 0;
  let dcFail = 0;
  const rows = [];
  for (const f of sample) {
    const jpg = readFileSync(f.jpg);
    const pngFeat = feat.get(f.id);
    const t0 = performance.now();
    const dec = jpegjs.decode(jpg, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 20 });
    fullMs += performance.now() - t0;
    const img = { width: dec.width, height: dec.height, data: dec.data };
    const g = grid(img);
    const mask = cellMask(pngFeat.g, g);
    const d2 = denoise(mask.mask, img.width, img.height, 2);
    const pix = pixelShare(imageOf(f.id), img, 0);
    const t1 = performance.now();
    const dc = jpegDcMeans(jpg);
    dcMs += performance.now() - t1;
    let dcMae = null;
    let dcCells = null;
    if (dc) {
      dcOk++;
      const y = dcGridY(dc);
      let e = 0;
      let cells = 0;
      for (let i = 0; i < y.length; i++) {
        e += Math.abs(y[i] - g.y[i]);
        if (Math.abs(y[i] - pngFeat.g.y[i]) >= 24) cells++;
      }
      dcMae = e / y.length;
      dcCells = cells;
    } else dcFail++;
    rows.push({
      id: f.id,
      tag: f.tag,
      jpgBytes: f.jpgBytes,
      pngBytes: f.pngBytes,
      rawCellsVsPng: mask.n,
      noise2VsPng: d2.kept,
      pixelShareVsPng: pix.share,
      dHash: hamming(pngFeat.hashes.d, dhash(img)),
      dcMae,
      dcCells,
    });
  }
  // One warm full-decode timing on a single file, repeated.
  const warmBuf = readFileSync(sample[0].jpg);
  const warmPng = readFileSync(sample[0].png);
  const reps = 20;
  let wFull = 0;
  let wPng = 0;
  let wDc = 0;
  for (let i = 0; i < reps; i++) {
    let t = performance.now();
    jpegjs.decode(warmBuf, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 20 });
    wFull += performance.now() - t;
    t = performance.now();
    decodePng(warmPng);
    wPng += performance.now() - t;
    t = performance.now();
    jpegDcMeans(warmBuf);
    wDc += performance.now() - t;
  }
  jpeg = {
    sample: rows.length,
    dcOk,
    dcFail,
    meanDcMae: rows.filter((r) => r.dcMae != null).reduce((s, r) => s + r.dcMae, 0) / Math.max(1, dcOk),
    byTag: {},
    warmMs: { jpegFull: wFull / reps, png: wPng / reps, jpegDc: wDc / reps },
    rows,
  };
  for (const tag of [...new Set(rows.map((r) => r.tag))]) {
    const rs = rows.filter((r) => r.tag === tag);
    jpeg.byTag[tag] = {
      n: rs.length,
      medianRawCells: median(rs.map((r) => r.rawCellsVsPng)),
      medianNoise2: median(rs.map((r) => r.noise2VsPng)),
      medianPixelShare: median(rs.map((r) => r.pixelShareVsPng)),
      medianDHash: median(rs.map((r) => r.dHash)),
      medianDcMae: median(rs.map((r) => r.dcMae).filter((v) => v != null)),
    };
  }
} catch (e) {
  jpeg = { error: e.message };
}

const real = [];
for (const shot of manifest.realCaret || []) {
  try {
    const img = decodePng(readFileSync(shot.png));
    real.push({ id: shot.id, pngBytes: shot.pngBytes, hash: sha256(img.data), byte: sha256(readFileSync(shot.png)) });
  } catch (e) {
    real.push({ id: shot.id, error: e.message });
  }
}
const realHashes = new Set(real.filter((r) => r.id.startsWith('real-caret-') && !r.id.includes('mode')).map((r) => r.pixel || r.hash));

decodeSamples.sort((a, b) => a - b);
const summary = {
  frames: frames.length,
  pairs: measured.length,
  viewport: manifest.viewport,
  elapsedCaptureMs: manifest.elapsedMs,
  sizes: {
    pngMedian: median(sizes),
    pngMean: Math.round(sizes.reduce((s, n) => s + n, 0) / sizes.length),
    jpgN: jpgSizes.length,
    jpgMedian: median(jpgSizes),
    jpgMean: jpgSizes.length ? Math.round(jpgSizes.reduce((s, n) => s + n, 0) / jpgSizes.length) : null,
  },
  timingMs: {
    decodeAll: Math.round(decodeMs),
    decodeMedian: median(decodeSamples),
    hashAll: Math.round(hashMs),
    hashPerFrame: hashMs / frames.length,
    gridAll: Math.round(gridMs),
    gridPerFrame: gridMs / frames.length,
    pixelmatchPerPair: pmN ? pmMs / pmN : null,
    pixelmatchPairs: pmN,
    ssimPerPair: ssimN ? ssimMs / ssimN : null,
    odiffPerPair: odN ? odMs / odN : null,
    odiffPairs: odN,
  },
  classStats,
  rules,
  sweep,
  spans: {
    skin0WithCaretAndClock: spansOf(story),
    allBases: spansOf(baseIds),
  },
  jpeg,
  realCaret: {
    shots: real.length,
    distinctPixelHashes: realHashes.size,
    shotsDetail: real,
  },
  element: (manifest.element || []).map((e) => {
    const o = { ...e };
    for (const k of ['element', 'clip', 'full', 'masked']) {
      if (typeof o[k] === 'string') o[k] = o[k].split(/[/\\]/).pop();
    }
    return o;
  }),
  selfCheck: {
    dhashIdentity: hamming(feat.get('s00-base').hashes.d, feat.get('s00-base').hashes.d),
    gridIdentity: cellMask(feat.get('s00-base').g, feat.get('s00-base').g).n,
  },
};

const outDir = join(here, 'results');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, (k, v) => (typeof v === 'bigint' ? v.toString() : v)));

// Compact per-pair file. Drop boxes except when noise2 is non-zero, and cap.
const lines = measured.map((m) =>
  JSON.stringify({
    c: m.cls,
    e: m.expect,
    a: m.stepA,
    b: m.stepB,
    d: m.d,
    p: m.p,
    w: m.w,
    ah: m.a,
    raw: m.raw,
    n2: m.n2,
    pm: m.pm == null ? null : Math.round(m.pm * 1e6) / 1e6,
    od: m.od == null ? null : Math.round(m.od * 1e6) / 1e6,
    ssim: Math.round(m.ssim * 10000) / 10000,
    byte: m.byte ? 1 : 0,
    boxes: m.n2 ? m.boxes : undefined,
  }),
);
const pairText = lines.join('\n') + '\n';
if (pairText.length < 900_000) writeFileSync(join(outDir, 'pairs.jsonl'), pairText);
else writeFileSync(join(outDir, 'pairs.jsonl'), lines.slice(0, 400).join('\n') + '\n');
console.log('wrote summary', outDir);
console.log(JSON.stringify({ timing: summary.timingMs, sizes: summary.sizes, spans: summary.spans, jpegWarm: summary.jpeg?.warmMs, dc: { ok: summary.jpeg?.dcOk, fail: summary.jpeg?.dcFail, mae: summary.jpeg?.meanDcMae } }, null, 2));
