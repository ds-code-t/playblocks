// The step grammar's core in the browser: the Workbench's
// blocks use the lexicon module itself (its claim splitter, word forms and writer), never a copy.
// The server hands its files to the page as ES modules at /lib/lexicon/<name>.js: from the built
// package they are tsc's own .js output; from source (PlayBlocks' own development) the types are
// stripped by Node's type stripping, the same thing Node does when it runs the .ts. Two imports
// reach outside the module: PbError from the registry, answered by a small stand-in with the same
// shape (nothing of the Node-side registry reaches the page), and the path utility's Node-free
// part (src/paths/kinds.ts), served as it is at /lib/lexicon/__paths.js.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The lexicon module's folder beside this one (src/lexicon or dist/lexicon). */
export const LEXICON_DIR = join(dirname(import.meta.filename), '..', 'lexicon');
/**
 * The modules the page uses as they are, each by its folder: the lexicon (the step grammar's
 * core) and the template module (the reading of a reference, src/template/reference.ts).
 */
export const PAGE_MODULES: Record<string, string> = {
  lexicon: LEXICON_DIR,
  template: join(dirname(import.meta.filename), '..', 'template'),
};

/** The stand-in for `../registry/index.ts`: the lexicon only needs PbError from it. */
export const REGISTRY_SHIM = `export class PbError extends Error {
  constructor(code, msg, opts = {}) {
    super(msg ?? code, { cause: opts.cause });
    this.name = 'PbError';
    this.code = code;
    this.possibleCause = opts.possibleCause;
    this.candidates = opts.candidates;
  }
}
`;

let strip: ((code: string) => string) | undefined;

async function stripper(): Promise<(code: string) => string> {
  if (strip) return strip;
  const mod = (await import('node:module')) as { stripTypeScriptTypes?: (code: string) => string };
  if (!mod.stripTypeScriptTypes) throw new Error('this Node has no type stripping: run the built package');
  // Node notes once that type stripping is experimental; the Workbench's own output stays quiet.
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

/** Point every import at the served names: siblings as .js, the registry at the stand-in, the path kinds at __paths. */
export function rewriteImports(code: string): string {
  return code.replace(
    /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\2/g,
    (m, pre, q, spec: string) => {
      if (/^\.\.\/registry\/index\.(ts|js)$/.test(spec)) return `${pre}${q}./__registry.js${q}`;
      if (/^\.\.\/paths\/kinds\.(ts|js)$/.test(spec)) return `${pre}${q}./__paths.js${q}`;
      const own = /^\.\/([\w-]+)\.(ts|js)$/.exec(spec);
      if (own) return `${pre}${q}./${own[1]}.js${q}`;
      return m;
    },
  );
}

/**
 * The browser module for `/lib/lexicon/<name>.js`, or undefined when there is no such file. Tests
 * (`*.test.ts`) are never served.
 */
export async function lexiconModule(name: string, dir = LEXICON_DIR): Promise<string | undefined> {
  if (name === '__registry') return REGISTRY_SHIM;
  if (name === '__paths') return lexiconModule('kinds', join(dir, '..', 'paths'));
  if (!/^[\w-]+$/.test(name) || name.endsWith('.test')) return undefined;
  const js = join(dir, `${name}.js`);
  const ts = join(dir, `${name}.ts`);
  if (existsSync(js)) return rewriteImports(readFileSync(js, 'utf8'));
  if (existsSync(ts)) return rewriteImports((await stripper())(readFileSync(ts, 'utf8')));
  return undefined;
}
