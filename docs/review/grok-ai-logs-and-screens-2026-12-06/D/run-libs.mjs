// What the installed packages actually contain, and whether k-means or a
// small LSTM beats the counts already measured in run-all.mjs.
// Rerun after: npm i --prefix C:\pb\gcc\ai\scratch-D ml-kmeans@7.0.1 brain.js@2.0.0-beta.24 onnxruntime-web@1.21.0
//   node docs/review/grok-ai-logs-and-screens-2026-12-06/D/run-libs.mjs

import { createRequire } from 'node:module';
import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = 'C:/pb/gcc/ai/scratch-D/node_modules';

function walk(dir, depth, hit) {
  if (depth > 5) return;
  let ents = [];
  try {
    ents = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of ents) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) walk(p, depth + 1, hit);
    else if (/\.(node|dll|wasm|dylib|so)$/i.test(ent.name)) {
      hit.push({ file: p.slice(root.length + 1), bytes: statSync(p).size });
    }
  }
}

function pkgInfo(name) {
  const dir = join(root, name);
  const json = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const bins = [];
  walk(dir, 0, bins);
  let bytes = 0;
  const count = (d, depth) => {
    if (depth > 6) return;
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, ent.name);
      if (ent.isDirectory()) count(p, depth + 1);
      else bytes += statSync(p).size;
    }
  };
  count(dir, 0);
  return {
    name,
    version: json.version,
    license: json.license,
    bytes,
    binaries: bins,
  };
}

const packages = ['ml-kmeans', 'brain.js', 'onnxruntime-web'].map(pkgInfo);
const nativeInScratch = [];
walk(root, 0, nativeInScratch);
const nativeFiles = nativeInScratch.filter((row) => /\.(node|dll|dylib|so)$/i.test(row.file));

const tImport = performance.now();
// ml-kmeans 7 is ESM-only. createRequire cannot load it.
const { kmeans } = await import(pathToFileURL(join(root, 'ml-kmeans', 'lib', 'index.js')).href);
const importMs = performance.now() - tImport;

// Same shape as a tiny failure-count matrix: 11 groups, 48 dims, two tight blobs.
function blob(seed, shift) {
  let a = seed;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rows = [];
  const truth = [];
  for (let g = 0; g < 11; g++) {
    for (let n = 0; n < 30; n++) {
      const row = [];
      for (let d = 0; d < 16; d++) row.push((d === g % 16 ? 3 : 0) + rnd() * 0.05 + shift);
      rows.push(row);
      truth.push(g);
    }
  }
  return { rows, truth };
}

function ari(a, b) {
  const n = a.length;
  const cont = new Map();
  const row = new Map();
  const col = new Map();
  for (let i = 0; i < n; i++) {
    cont.set(`${a[i]}\0${b[i]}`, (cont.get(`${a[i]}\0${b[i]}`) ?? 0) + 1);
    row.set(a[i], (row.get(a[i]) ?? 0) + 1);
    col.set(b[i], (col.get(b[i]) ?? 0) + 1);
  }
  const c2 = (x) => (x * (x - 1)) / 2;
  let sumij = 0;
  for (const v of cont.values()) sumij += c2(v);
  let sumi = 0;
  for (const v of row.values()) sumi += c2(v);
  let sumj = 0;
  for (const v of col.values()) sumj += c2(v);
  const total = c2(n);
  const expected = (sumi * sumj) / total;
  const max = 0.5 * (sumi + sumj);
  return max === expected ? 1 : (sumij - expected) / (max - expected);
}

const data = blob(7, 0);
const tK = performance.now();
const ans = kmeans(data.rows, 11, { seed: 1 });
const kmeansMs = performance.now() - tK;
const kmeansAri = ari(data.truth, ans.clusters);

// Bigram vs a tiny LSTM on template-id sentences. Character data stays short.
const sentences = [];
const vocab = ['click', 'get200', 'fill', 'expect', 'shot'];
for (let i = 0; i < 40; i++) sentences.push(vocab.join(' '));
for (let i = 0; i < 10; i++) sentences.push('click get200 timeout shot');
const brain = require(join(root, 'brain.js'));
const net = new brain.recurrent.LSTM({ hiddenLayers: [6] });
const tL = performance.now();
let lstmError = null;
let trainMs = null;
try {
  net.train(sentences.slice(0, 40), { iterations: 15, errorThresh: 0.08, log: false });
  trainMs = Math.round(performance.now() - tL);
} catch (err) {
  lstmError = String(err && err.message ? err.message : err);
  trainMs = Math.round(performance.now() - tL);
}
let lstmRun = null;
if (!lstmError) {
  const sample = net.run('click get200 fill');
  lstmRun = String(sample).slice(0, 120);
}

const counts = new Map();
for (const sentence of sentences.slice(0, 40)) {
  const parts = sentence.split(' ');
  for (let i = 1; i < parts.length; i++) {
    const key = `${parts[i - 1]}>${parts[i]}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
}

const out = {
  node: process.version,
  importKmeansMs: Math.round(importMs * 10) / 10,
  packages,
  nativeFilesInScratch: nativeFiles,
  kmeans: { ms: Math.round(kmeansMs * 10) / 10, k: 11, ariOnSeparatedBlobs: Math.round(kmeansAri * 10000) / 10000 },
  lstm: { trainMs, error: lstmError, sampleRun: lstmRun, iterations: 15, trainSentences: 40 },
  bigramPairs: counts.size,
};
mkdirSync(join(here, 'results'), { recursive: true });
writeFileSync(join(here, 'results', 'libs.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
