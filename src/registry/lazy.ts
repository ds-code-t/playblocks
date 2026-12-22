// A dependency loaded on its first use, not when PlayBlocks is imported. A
// project's playwright.config.ts imports "playblocks" for defineConfig, and every Playwright start,
// a nested run's included, loaded the whole package with it: about 860 files, 200 of them the
// HTML parser and the YAML library that only some steps need. On Windows each file read costs far
// more than on Linux, so a start now reads only what it uses.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';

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
 * A part of PlayBlocks, a package or a file of the project, loaded when it is first needed:
 * `await later(() => import('./clips.ts'))`.
 */
export const later = <T>(load: () => Promise<T>): Promise<T> => outsideTests(load);
