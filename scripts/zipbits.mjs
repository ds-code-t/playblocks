// Rebuild src/lexicon/data/us-zips.ts from the us-zips package's key-value.js, read as text (it is
// never run). Usage: node scripts/zipbits.mjs <path to us-zips/key-value.js>
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync(process.argv[2], 'utf8');
const zips = [...src.matchAll(/^\s*\["(\d{5})"/gm)].map((m) => Number(m[1]));
const bits = new Uint8Array(100000 / 8);
for (const n of zips) bits[n >> 3] |= 1 << (n & 7);
const b64 = Buffer.from(bits).toString('base64');
const lines = b64.match(/.{1,96}/g).map((l) => `  '${l}'`);
const head = readFileSync(new URL('../src/lexicon/data/us-zips.ts', import.meta.url), 'utf8').split(
  'export const',
)[0];
writeFileSync(
  new URL('../src/lexicon/data/us-zips.ts', import.meta.url),
  `${head}export const US_ZIP_COUNT = ${zips.length};\nexport const US_ZIP_BITS =\n${lines.join(' +\n')};\n`,
);
console.log(`${zips.length} codes`);
