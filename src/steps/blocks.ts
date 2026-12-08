// Project functions and the blocks folder (Dan, 2026-12-02). A project adds a function with
// defineFunction: a name, typed parameters with help, and a body that returns the value. It is then
// $name(...) inside {{ }}. The call itself is the marker (as defineStep is for steps), so plain
// utilities are never picked up. Custom steps and functions live in blocks/ by default (the
// config's `blocks` setting changes it); a run loads that folder once per worker, and the Workbench
// reads it as source without running it.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PbError } from '../registry/index.ts';
import { registerFunction } from '../template/index.ts';
import type { SlotDef } from './run.ts';

export interface FunctionDef {
  help?: string;
  /** The parameters in order, each with a type and help (the Workbench builds argument pills). */
  params?: ({ name: string } & SlotDef)[];
  /** What it returns, for the help text. */
  returns?: string;
}

/** Every project function's definition (for the schema, the Workbench and agents). */
export const FUNCTION_DEFS = new Map<string, FunctionDef>();

/**
 * Make a function available inside templates as $name(...), for example
 * defineFunction('parseDate', { params: [{ name: 'text', type: 'text' }] }, (text) => ...).
 * An existing utility can be passed in as it is.
 */
export function defineFunction(
  name: string,
  defOrFn: FunctionDef | ((...args: never[]) => unknown),
  fn?: (...args: never[]) => unknown,
): void {
  const def = typeof defOrFn === 'function' ? {} : defOrFn;
  const impl = (typeof defOrFn === 'function' ? defOrFn : fn) as
    | ((...args: unknown[]) => unknown)
    | undefined;
  if (!/^[A-Za-z_]\w*$/.test(name)) throw new PbError('E_INPUT', `bad function name "${name}"`);
  if (typeof impl !== 'function') throw new PbError('E_INPUT', 'defineFunction needs the function');
  registerFunction(name, impl);
  FUNCTION_DEFS.set(name, def);
}

/** Where custom steps and functions live: blocks/ by default, or PLAYBLOCKS_BLOCKS_DIR. */
export function blocksDir(cwd = process.cwd()): string {
  return resolvePath(cwd, process.env.PLAYBLOCKS_BLOCKS_DIR ?? 'blocks');
}

const loaded = new Set<string>();

/** Load every TypeScript or JavaScript file in the blocks folder, once per process. */
export async function loadBlocks(cwd = process.cwd()): Promise<void> {
  await loadBlocksIn(blocksDir(cwd));
}

/**
 * Load the code files of one blocks folder once per process (the project's, or a profile's own
 * `blocks/` folder, batch 11, G142). Code cannot be unloaded: a profile's functions and steps stay
 * registered once it has been in force.
 */
export async function loadBlocksIn(dir: string): Promise<void> {
  if (loaded.has(dir) || !existsSync(dir)) return;
  loaded.add(dir);
  const files: string[] = [];
  const walk = (d: string, depth: number) => {
    if (depth > 4) return;
    for (const name of readdirSync(d).sort()) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p, depth + 1);
      else if (/\.[cm]?[jt]s$/.test(name) && !/\.(d|test|spec|e2e)\.[cm]?[jt]s$/.test(name)) files.push(p);
    }
  };
  walk(dir, 0);
  for (const f of files) await import(pathToFileURL(f).href);
}
