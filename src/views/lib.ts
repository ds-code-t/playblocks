// The files a page of PlayBlocks' own loads from the program itself, never a copy: the drawn
// components of this module (`site/`, the one Lit among them), and the browser-safe files of other
// modules they and the two sites ask: the template module's reader of a reference, the moments of a
// run, what a cost is and how it is said, how a line that runs a flow is put together, how the way a
// verb is done is written, and the dashboard's questions about business entities. Both sites get the
// same files at `lib/<module>/<name>.js`: the hub serves them, and a hosted dashboard's build copies
// them (`copyBrowserFiles`). From the built package they are tsc's own .js output; from source
// (PlayBlocks' own development) the types are stripped by Node's type stripping, the same thing Node
// does when it runs the .ts. A served file imports served files alone, so nothing of the Node side
// reaches a page (`lib.test.ts`).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The browser-safe files of other modules, by module. */
export const BROWSER_SAFE: Readonly<Record<string, readonly string[]>> = {
  template: ['reference'],
  backbone: ['slottext'],
  records: ['moments'],
  own: ['cost'],
  steps: ['runtext', 'ways'],
  dashboard: ['entities'],
};

const SRC = join(dirname(import.meta.filename), '..');
const SITE = join(dirname(import.meta.filename), 'site');

/** The drawn components' files, by their names under `lib/views/`. */
const siteFiles = (): string[] => [
  ...readdirSync(SITE).filter((f) => /\.(js|css)$/.test(f)),
  ...readdirSync(join(SITE, 'vendor')).map((f) => `vendor/${f}`),
];

let strip: ((code: string) => string) | undefined;

async function stripper(): Promise<(code: string) => string> {
  if (strip) return strip;
  const mod = (await import('node:module')) as { stripTypeScriptTypes?: (code: string) => string };
  if (!mod.stripTypeScriptTypes) throw new Error('this Node has no type stripping: run the built package');
  // Node notes once that type stripping is experimental; a hub's own output stays quiet.
  const emit = process.emitWarning;
  const fn = mod.stripTypeScriptTypes;
  strip = (code) => {
    process.emitWarning = (() => {}) as typeof process.emitWarning;
    try {
      return fn(code);
    } finally {
      process.emitWarning = emit;
    }
  };
  return strip;
}

/** Point the imports of a module's file at the served names. */
export function rewriteImports(code: string): string {
  return code.replace(
    /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.\.?\/[\w/-]+)\.ts\2/g,
    (_m, pre: string, q: string, path: string) => `${pre}${q}${path}.js${q}`,
  );
}

/** A file served at `lib/<path>`, or undefined when there is none. */
export async function browserFile(path: string): Promise<{ text: string; type: string } | undefined> {
  const [module, ...rest] = path.split('/');
  const name = rest.join('/');
  if (module === 'views') {
    if (!siteFiles().includes(name)) return undefined;
    return {
      text: readFileSync(join(SITE, name), 'utf8'),
      type: name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
    };
  }
  const file = name.replace(/\.js$/, '');
  if (file === name || !Object.hasOwn(BROWSER_SAFE, module) || !BROWSER_SAFE[module].includes(file))
    return undefined;
  const js = join(SRC, module, `${file}.js`);
  const ts = join(SRC, module, `${file}.ts`);
  const text = existsSync(js)
    ? readFileSync(js, 'utf8')
    : rewriteImports((await stripper())(readFileSync(ts, 'utf8')));
  return { text, type: 'text/javascript; charset=utf-8' };
}

/** Write every served file under a folder, as a site with no hub needs them. */
export async function copyBrowserFiles(outDir: string): Promise<void> {
  const paths = [
    ...siteFiles().map((f) => `views/${f}`),
    ...Object.entries(BROWSER_SAFE).flatMap(([m, files]) => files.map((f) => `${m}/${f}.js`)),
  ];
  for (const p of paths) {
    const f = await browserFile(p);
    if (!f) continue;
    const to = join(outDir, p);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, f.text);
  }
}
