// A dependency loaded on its first use, not when PlayBlocks is imported. A
// project's playwright.config.ts imports "playblocks" for defineConfig, and every Playwright start,
// a nested run's included, loaded the whole package with it: about 860 files, 200 of them the
// HTML parser and the YAML library that only some steps need. On Windows each file read costs far
// more than on Linux, so a start now reads only what it uses.
import { AsyncLocalStorage } from 'node:async_hooks';
import { statSync } from 'node:fs';
import { createRequire, registerHooks, type RegisterHooksOptions } from 'node:module';
import { pathToFileURL } from 'node:url';
import { types } from 'node:util';
import { forget, isModule, nowOf, readAnew, stampOf, toolHooks } from './asrun.ts';

const require = createRequire(import.meta.url);

/**
 * Node remembers where a module was first asked for as long as the module lives: asked for in a test, that
 * is the test, with its page, for good. So every one is asked for from outside the tests.
 */
const outsideTests = AsyncLocalStorage.snapshot();

/** The module's exports, loaded the first time one of them is read; `of`: the package that brings it along. */
export function lazyModule<T extends object>(name: string, of?: string): T {
  let mod: T | undefined;
  const load = (): T => {
    mod ??= outsideTests(() => (of ? createRequire(require.resolve(of)) : require)(name) as T);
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

/** Whether Playwright finds and compiles what this process loads: it has the endings Node knows nothing of. */
const inARun = (): boolean => '.tsx' in require.extensions;

/**
 * Playwright takes what is asked for at once for a script, also where the run has it as a module, and the two are
 * not one file then: so it is told that it is imported.
 */
const AS_IMPORTED: RegisterHooksOptions = {
  load: (url, context, next) => next(url, { ...context, conditions: [...context.conditions, 'import'] }),
};

/** What tells whether a file of the project, or in a tool anything it imports, was written since it was last asked. */
export const writtenSince = (path: string): string =>
  inARun() ? String(statSync(path).mtimeMs) : stampOf(path);

/**
 * Run a file of the project, once in a process, and give what it gives (`defaultOf`). `anew`: a tool, which may go
 * on for days, runs one that was written again since, or that imports one that was, anew.
 */
export async function importFile(path: string, { anew }: { anew?: true } = {}): Promise<unknown> {
  // Playwright compiles a script to one, and finds what it imports only where it is required.
  if (inARun() && !isModule(path)) return requireFile(path);
  const { href } = pathToFileURL(path);
  if (inARun()) return defaultOf(await later(() => import(href)));
  if (anew) readAnew(path);
  const hooks = registerHooks(toolHooks());
  try {
    return defaultOf(await later(() => import(href)));
  } catch (e) {
    if (anew) forget(path);
    throw e;
  } finally {
    hooks.deregister();
  }
}

/** The same at once, and anew, for what is read as a value is worked out: a data file. All it exports is plain data. */
export function requireFile(path: string): unknown {
  const tool = !inARun();
  if (tool) readAnew(path);
  const hooks = tool ? registerHooks(toolHooks()) : isModule(path) ? registerHooks(AS_IMPORTED) : undefined;
  const { ask, of } = tool ? nowOf(path) : { ask: path, of: (got: unknown) => got };
  try {
    const mod = of(outsideTests(() => require(ask)));
    const all = types.isModuleNamespaceObject(mod) || (mod as { __esModule?: unknown } | null)?.__esModule;
    return all && !('default' in (mod as object)) ? { ...(mod as object) } : defaultOf(mod);
  } catch (e) {
    if (tool) forget(path);
    throw e;
  } finally {
    hooks?.deregister();
  }
}
