// A dependency loaded on its first use, not when PlayBlocks is imported. A
// project's playwright.config.ts imports "playblocks" for defineConfig, and every Playwright start,
// a nested run's included, loaded the whole package with it: about 860 files, 200 of them the
// HTML parser and the YAML library that only some steps need. On Windows each file read costs far
// more than on Linux, so a start now reads only what it uses.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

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

/**
 * Run a file of the project, once in a process, and give what it gives (`defaultOf`). With a `stamp` (when
 * it was written) a file that was written again since is run again.
 */
export async function importFile(path: string, stamp?: number): Promise<unknown> {
  const { href } = pathToFileURL(path);
  return defaultOf(await later(() => import(stamp === undefined ? href : `${href}?v=${stamp}`)));
}
