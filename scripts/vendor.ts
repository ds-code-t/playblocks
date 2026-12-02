// Build the vendored browser bundles (committed, like Blockly): CodeMirror for the Workbench
// editors, Floating UI for overlay placements, Lit, and Cytoscape.js for the flow map. Run after
// updating those dev dependencies.
import { build } from 'esbuild';
import { join } from 'node:path';

const here = import.meta.dirname;
const out = join(here, '..', 'src', 'workbench', 'site', 'vendor');
for (const [entry, file] of [
  ['codemirror.js', 'codemirror.js'],
  ['floating.js', 'floating.js'],
  ['lit.js', 'lit.js'],
  ['cytoscape.js', 'cytoscape.js'],
]) {
  await build({
    entryPoints: [join(here, 'vendor', entry)],
    bundle: true,
    format: 'iife',
    minify: true,
    legalComments: 'eof',
    target: 'es2022',
    outfile: join(out, file),
  });
}
// The dashboard is a separate static site: it gets its own copy of Lit.
const { copyFileSync, mkdirSync } = await import('node:fs');
const dash = join(here, '..', 'src', 'dashboard', 'site', 'vendor');
mkdirSync(dash, { recursive: true });
copyFileSync(join(out, 'lit.js'), join(dash, 'lit.js'));
console.log('vendored bundles written to', out, 'and', dash);
