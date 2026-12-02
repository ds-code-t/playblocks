// Copy non-TypeScript assets (src/**/site/*) into dist after tsc.
import { cpSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(import.meta.dirname, '..', 'src');
const DIST = join(import.meta.dirname, '..', 'dist');

function walk(dir: string): void {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (!statSync(p).isDirectory() || n === 'fixtures') continue;
    if (n === 'site') cpSync(p, join(DIST, relative(SRC, p)), { recursive: true });
    else walk(p);
  }
}
if (existsSync(DIST)) walk(SRC);
