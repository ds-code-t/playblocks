// A dependency loaded on its first use, not when PlayBlocks is imported (round 10, R10-4). A
// project's playwright.config.ts imports "playblocks" for defineConfig, and every Playwright start,
// a nested run's included, loaded the whole package with it: about 860 files, 200 of them the
// HTML parser and the YAML library that only some steps need. On Windows each file read costs far
// more than on Linux, so a start now reads only what it uses.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** The module's exports, loaded the first time one of them is read. */
export function lazyModule<T extends object>(name: string): T {
  let mod: T | undefined;
  const load = (): T => {
    mod ??= require(name) as T;
    return mod;
  };
  return new Proxy({} as T, {
    get: (_, key) => Reflect.get(load(), key),
    has: (_, key) => Reflect.has(load(), key),
  });
}
