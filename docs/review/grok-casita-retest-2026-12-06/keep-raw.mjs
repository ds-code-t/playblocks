// Copies the small diagnosis files into this folder and trims the VS Code node list.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const raw = join(import.meta.dirname, 'raw');
const src = 'C:\\pb\\gcc\\scratch\\fail\\test-results';
const dest = join(raw, 'copies');
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
for (const dir of readdirSync(src).filter((n) => n.startsWith('explain-'))) {
  const out = join(dest, dir);
  mkdirSync(out, { recursive: true });
  for (const name of ['diagnosis.md', 'error-context.md']) {
    const f = join(src, dir, name);
    if (existsSync(f)) cpSync(f, join(out, name));
  }
  for (const name of ['copy.html', 'snapshot.json']) {
    const f = join(src, dir, 'diagnosis', name);
    if (existsSync(f)) cpSync(f, join(out, name));
  }
}

const mapPath = join(raw, 'vscode-map.json');
const map = JSON.parse(readFileSync(mapPath, 'utf8'));
if (Array.isArray(map.nodes)) {
  map.nodeCount = map.nodes.length;
  map.wIdCount = map.wIds?.length ?? map.wIdCount;
  delete map.nodes;
  delete map.wIds;
  writeFileSync(mapPath, JSON.stringify(map, null, 1));
}

const log = join(raw, 'fail-run.log');
if (existsSync(log)) rmSync(log);

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, acc);
    else acc.push([st.size, p]);
  }
  return acc;
}
const files = walk(raw).sort((a, b) => b[0] - a[0]);
for (const [size, p] of files.slice(0, 25)) console.log(String(size).padStart(10), p);
