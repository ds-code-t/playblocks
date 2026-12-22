// Build the vendored browser bundles (committed, like Blockly): CodeMirror for the Workbench
// editors, Floating UI for overlay placements, and Lit. Run after
// updating those dev dependencies.
import { build } from 'esbuild';
import { join } from 'node:path';

const here = import.meta.dirname;
const src = join(here, '..', 'src');
for (const [entry, site] of [
  ['codemirror.js', 'workbench'],
  ['floating.js', 'workbench'],
  // One Lit for the Workbench and the dashboard, held by the views they share.
  ['lit.js', 'views'],
]) {
  await build({
    entryPoints: [join(here, 'vendor', entry)],
    bundle: true,
    format: 'iife',
    minify: true,
    legalComments: 'eof',
    target: 'es2022',
    outfile: join(src, site, 'site', 'vendor', entry),
  });
}
console.log('vendored bundles written');
