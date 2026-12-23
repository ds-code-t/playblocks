// A dependency loaded on its first use, not when PlayBlocks is imported. A
// project's playwright.config.ts imports "playblocks" for defineConfig, and every Playwright start,
// a nested run's included, loaded the whole package with it: about 860 files, 200 of them the
// HTML parser and the YAML library that only some steps need. On Windows each file read costs far
// more than on Linux, so a start now reads only what it uses.
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire, registerHooks, type RegisterHooksOptions } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { types } from 'node:util';

const require = createRequire(import.meta.url);

/**
 * Node remembers where a module was first asked for as long as the module lives: asked for in a test, that
 * is the test, with its page, for good. So every one is asked for from outside the tests.
 */
const outsideTests = AsyncLocalStorage.snapshot();

/** The module's exports, loaded the first time one of them is read. */
export function lazyModule<T extends object>(name: string): T {
  let mod: T | undefined;
  const load = (): T => {
    mod ??= outsideTests(() => require(name) as T);
    return mod;
  };
  return new Proxy({} as T, {
    get: (_, key) => Reflect.get(load(), key),
    has: (_, key) => Reflect.has(load(), key),
  });
}

/**
 * A part of PlayBlocks or a package, loaded when it is first needed:
 * `await later(() => import('./clips.ts'))`. A file of the project is run by `importFile`.
 */
export const later = <T>(load: () => Promise<T>): Promise<T> => outsideTests(load);

/**
 * What a file gives, from what importing or requiring it returned: its default export, or all it exports
 * where it has none. Imported from a project compiled to CommonJS (its package.json does not say that it is
 * a module), a file has its default export one level further in.
 */
export function defaultOf(mod: unknown): unknown {
  const holds = (x: unknown): x is { default: unknown; __esModule?: unknown } =>
    !!x && typeof x === 'object' && 'default' in x;
  if (!holds(mod)) return mod;
  const own = mod.default;
  return holds(own) && own.__esModule ? own.default : own;
}

/** Whether a file is a module: by its ending, else by the nearest package.json. */
function isModule(path: string): boolean {
  const ending = /\.([mc])[jt]s$/i.exec(path)?.[1].toLowerCase();
  if (ending) return ending === 'm';
  for (let dir = dirname(path); ; dir = dirname(dir)) {
    const file = join(dir, 'package.json');
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).type === 'module';
    if (dir === dirname(dir)) return false;
  }
}

/** Whether Playwright finds and compiles what this process loads: it has the endings Node knows nothing of. */
const inARun = (): boolean => '.tsx' in require.extensions;

/** What an import may leave out, in the order it is looked for. */
const ENDINGS = ['.ts', '.tsx', '.js', '.mts', '.cts', '.mjs', '.cjs', '/index.ts', '/index.js'];

/** A file that imports or exports by the words of a module. */
const WRITTEN_AS_MODULE = /^\s*(?:import\s*(?:[\w$*{]|['"])|export\s*(?:[*{]|[a-z]))/m;

/**
 * How a file of the project, and what it imports, is read while it is run. Playwright takes what is asked
 * for at once for a script, also where the run has it as a module, and the two are not one file then: so it
 * is told that it is imported. A tool, which has no Playwright to read it, reads it as a run does: an import may
 * leave out the ending, and what is written as a module is one, though package.json says it is a script.
 */
const READ_AS_IMPORTED: RegisterHooksOptions = {
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (e) {
      if (inARun() || !/^\.\.?\//.test(specifier)) throw e;
      for (const ending of ENDINGS)
        try {
          return next(`${specifier}${ending}`, context);
        } catch {
          // Not this one.
        }
      throw e;
    }
  },
  load(url, context, next) {
    if (inARun()) return next(url, { ...context, conditions: [...context.conditions, 'import'] });
    // Its ending, with no stamp behind it.
    const ending = /\.[jt]s(?=\?|$)/.exec(url)?.[0];
    const own = url.startsWith('file:') && !url.includes('/node_modules/');
    const script = own && ending && !/^module/.test(context.format ?? '');
    const source = script ? readFileSync(new URL(url), 'utf8') : '';
    if (!WRITTEN_AS_MODULE.test(source)) return next(url, context);
    return { format: ending === '.ts' ? 'module-typescript' : 'module', source, shortCircuit: true };
  },
};

/** When each file was written that was run, where whoever asked for it said so. */
const ran = new Map<string, number | undefined>();

/**
 * Run a file of the project, once in a process, and give what it gives (`defaultOf`). With a `stamp` (when
 * it was written) a tool, which may go on for days, runs one that was written again since anew.
 */
export async function importFile(path: string, stamp?: number): Promise<unknown> {
  // Playwright compiles a script to one, and finds what it imports only where it is required.
  if (inARun() && !isModule(path)) return requireFile(path);
  if (!ran.has(path)) ran.set(path, stamp);
  const { href } = pathToFileURL(path);
  const again = stamp !== undefined && stamp !== ran.get(path);
  const hooks = inARun() ? undefined : registerHooks(READ_AS_IMPORTED);
  try {
    return defaultOf(await later(() => import(again ? `${href}?v=${stamp}` : href)));
  } finally {
    hooks?.deregister();
  }
}

/** The same at once, for what is read as a value is worked out: a data file. All it exports is plain data. */
export function requireFile(path: string): unknown {
  const hooks = !inARun() || isModule(path) ? registerHooks(READ_AS_IMPORTED) : undefined;
  try {
    const mod = outsideTests(() => require(path));
    const all = types.isModuleNamespaceObject(mod) || (mod as { __esModule?: unknown } | null)?.__esModule;
    return all && !('default' in mod) ? { ...mod } : defaultOf(mod);
  } finally {
    hooks?.deregister();
  }
}
