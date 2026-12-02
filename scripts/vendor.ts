// Build the vendored browser bundles (committed, like Blockly): CodeMirror for the Workbench
// editors and Floating UI for overlay placements. Run after updating those dev dependencies.
import { build } from 'esbuild';
import { join } from 'node:path';

const here = import.meta.dirname;
const out = join(here, '..', 'src', 'workbench', 'site', 'vendor');
for (const [entry, file] of [
  ['codemirror.js', 'codemirror.js'],
  ['floating.js', 'floating.js'],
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
console.log('vendored bundles written to', out);
