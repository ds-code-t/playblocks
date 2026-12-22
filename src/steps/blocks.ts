// Project functions and the blocks folder. A project adds a function with
// defineFunction: a name, typed parameters with help, and a body that returns the value. It is then
// $name(...) inside {{ }}. The call itself is the marker, so plain utilities are never picked up.
// A project's functions live in blocks/ by default (the config's `blocks` setting changes it); a
// run loads that folder once per worker, and the Workbench reads it as source without running it.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';
import { standsFor } from '../lexicon/index.ts';
import { later, PbError } from '../registry/index.ts';
import { registerFunction } from '../template/index.ts';

/** A parameter of a project function: the Workbench builds its field from this. */
interface ParamDef {
  name: string;
  /** What it takes, written as a slot of a line writes it: `number`, `Row`, `red/blue`, `date/~none`. */
  kind: string;
  help?: string;
}

interface FunctionDef {
  help?: string;
  /** The parameters in order, each with its kind and help (the Workbench builds argument pills). */
  params?: ParamDef[];
  /** The kind of value it gives back, written the same way (`money`). */
  gives?: string;
}

/** Every project function's definition (for the schema, the Workbench and agents). */
export const FUNCTION_DEFS = new Map<string, FunctionDef>();

/** What reads a value as the kind a definition says (the grammar's one reader of a kind, which reads this module too). */
interface Kinds {
  takes(v: unknown, p: ParamDef, name: string): unknown;
  gives(v: unknown, gives: string, name: string): unknown;
}
let kinds: Kinds = { takes: (v) => v, gives: (v) => v };
export function onCall(k: Kinds): void {
  kinds = k;
}

/**
 * Make a function available inside templates as $name(...), for example
 * defineFunction('fee', { params: [{ name: 'total', kind: 'number' }], gives: 'money' }, (total) => ...).
 * What it is given is read as each parameter's kind (a date has its `month`, an amount its `amount`), and
 * what it gives back as its own: a value that is none stops the step and names the function. An existing utility can be passed in as it is.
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
  const call = (...args: unknown[]): unknown => {
    // One left out is the function's own to fill; one it says no kind of comes as what it stands for (a
    // date its text), one it does as a value of that kind.
    const given = args.map((v, i) => {
      const p = def.params?.[i];
      if (p && v !== undefined) return kinds.takes(v, p, name);
      return Array.isArray(v) ? v.map(standsFor) : standsFor(v);
    });
    const out = impl(...given);
    const { gives } = def;
    if (gives === undefined) return out;
    return out instanceof Promise
      ? out.then((v) => kinds.gives(v, gives, name))
      : kinds.gives(out, gives, name);
  };
  registerFunction(name, call, 'typed');
  FUNCTION_DEFS.set(name, def);
}

/** Where a project's functions live: blocks/ by default, or PLAYBLOCKS_BLOCKS_DIR. */
export function blocksDir(cwd = process.cwd()): string {
  return resolvePath(cwd, process.env.PLAYBLOCKS_BLOCKS_DIR ?? 'blocks');
}

const loaded = new Set<string>();

/** Whether the code of a blocks folder has run in this process: what it defines is in force. */
export const blocksRan = (dir: string): boolean => loaded.has(dir);

/** Load every TypeScript or JavaScript file in the blocks folder, once per process. */
export async function loadBlocks(cwd = process.cwd()): Promise<void> {
  await loadBlocksIn(blocksDir(cwd));
}

/**
 * Load the code files of one blocks folder once per process (the project's, or a profile's own
 * `blocks/` folder). Code cannot be unloaded: a profile's functions stay registered once it has
 * been in force.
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
  for (const f of files) await later(() => import(pathToFileURL(f).href));
}
