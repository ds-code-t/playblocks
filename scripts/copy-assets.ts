// Copy non-TypeScript assets (src/**/site/*, desktop helper scripts, the data files a module reads
// at run time) into dist after tsc.
import { cpSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = join(import.meta.dirname, '..', 'src');
const DIST = join(import.meta.dirname, '..', 'dist');

function walk(dir: string): void {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    // Desktop helper scripts (driver-linux/helper.py, driver-mac/helper.jxa) ship as they are.
    if (!statSync(p).isDirectory() && /\.(py|jxa)$/.test(n)) {
      cpSync(p, join(DIST, relative(SRC, p)));
      continue;
    }
    if (!statSync(p).isDirectory() || n === 'fixtures') continue;
    if (n === 'site') cpSync(p, join(DIST, relative(SRC, p)), { recursive: true });
    else walk(p);
  }
}
if (existsSync(DIST)) walk(SRC);

/** Data files a module reads at run time, beside its code. */
const DATA = ['workbench/tutorials.json', 'backbone/proof.json'];
if (existsSync(DIST)) for (const f of DATA) cpSync(join(SRC, f), join(DIST, f));

// The op manifest: names, params and where each op runs, so the CLI can forward a call to the
// session host without loading every module (see readManifest in src/cli/main.ts).
if (existsSync(DIST)) {
  const { loadRegistry } = (await import(
    pathToFileURL(join(DIST, 'cli', 'catalog.js')).href
  )) as typeof import('../src/cli/catalog.ts');
  const reg = await loadRegistry();
  const ops = reg.list().map((o) => ({ name: o.name, host: o.host, params: o.params ?? {} }));
  writeFileSync(join(DIST, 'cli', 'ops-manifest.json'), JSON.stringify(ops));
}
