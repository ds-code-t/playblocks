// Rebuild src/lexicon/uscities.ts from GeoNames' US postal codes (US.txt inside
// https://download.geonames.org/export/zip/US.zip, CC BY 4.0). Usage:
// node scripts/zipcities.mjs <path to US.txt> && npx biome format --write src/lexicon/uscities.ts
import { readFileSync, writeFileSync } from 'node:fs';

const rows = readFileSync(process.argv[2], 'utf8')
  .split('\n')
  .map((l) => l.split('\t'))
  .filter((c) => c[0] === 'US' && /^\d{5}$/.test(c[1]) && c[2]);
const city = new Map();
for (const c of rows) if (!city.has(Number(c[1]))) city.set(Number(c[1]), c[2].trim());
const names = [...new Set(city.values())].sort();
const index = new Map(names.map((n, i) => [n, i]));
let prev = 0;
const entries = [...city.keys()]
  .sort((a, b) => a - b)
  .map((z) => {
    const e = `${(z - prev).toString(36)}.${index.get(city.get(z)).toString(36)}`;
    prev = z;
    return e;
  });
const chunk = (s, sep) => {
  const out = [];
  let line = '';
  for (const part of s) {
    if (line.length + part.length > 94) {
      out.push(line);
      line = '';
    }
    line += part + sep;
  }
  if (line) out.push(line);
  out[out.length - 1] = out[out.length - 1].slice(0, -1);
  return out.map((l) => `  ${JSON.stringify(l)}`).join(' +\n');
};
const target = new URL('../src/lexicon/uscities.ts', import.meta.url);
const head = readFileSync(target, 'utf8').split('export const')[0];
writeFileSync(
  target,
  `${head}export const US_CITY_NAMES =\n${chunk(names, '|')};\nexport const US_ZIP_CITIES =\n${chunk(entries, ',')};\n`,
);
console.log(`${city.size} codes, ${names.length} places`);
