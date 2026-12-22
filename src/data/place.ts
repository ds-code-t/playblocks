// Where a save goes when its line names no place, and what `set`, `insert` and `forget` work on.
//
// A plain save goes to the nearest root around it: the flow or group with a name of its own that it is
// in, else the test. Groups, loops and `if` blocks with no name hold nothing back. `set`, `insert` and
// `forget` work where a read finds the value, whichever map that is.
import { keyedNear, rootOf } from './keyed.ts';
import { ValueMap } from './map.ts';
import { parsePath } from './path.ts';
import { runMap, saveToRun, updateRunMap } from './runstore.ts';
import { type SaveOptions, saveValue, writeMatches } from './save.ts';
import { refuseReadonly, Scope } from './scope.ts';

/** Save a value into the nearest root around a scope, or, under a path, where its first name is. */
export const savePlain = (from: Scope, path: string, value: unknown, opts: SaveOptions = {}): unknown[] =>
  saveValue(rootOf(from), path, value, opts, from);

/** The scope whose map a name is read from here, past the line and the groups around it. */
function holding(name: string, from: Scope): Scope | undefined {
  for (let s: Scope | undefined = from; s; s = s.parent) if (s.map.has(name)) return s;
  return undefined;
}

/** Change a saved value where a read finds it; one that nothing has is made where a plain save makes it. */
export function changeValue(from: Scope, path: string, value: unknown, opts: SaveOptions = {}): unknown[] {
  const name = String(parsePath(path.trim())[0]);
  const there = holding(name, from);
  if (there) return saveValue(there, path, value, opts);
  if (!keyedNear(name, from) && runMap().has(name)) return saveToRun(path, value, opts);
  return savePlain(from, path, value, opts);
}

/** Whether a path names a value in the map of a step's name (`checkout.total`), not a part of a value. */
function inStepsMap(from: Scope, path: string): boolean {
  if (!/^[^[\]()`*]+$/.test(path)) return false;
  const [head, ...rest] = parsePath(path).map(String);
  let at: unknown = holding(head, from)?.map.latest(head)?.value ?? keyedNear(head, from);
  for (const name of rest.slice(0, -1)) at = at instanceof ValueMap ? at.latest(name)?.value : undefined;
  return rest.length > 0 && at instanceof ValueMap;
}

/** What reads a query into stored data: the template module's reader and its list of the names it starts from. */
interface QueryRead {
  run(query: string, input: Record<string, unknown>): unknown;
  roots(query: string): string[];
}

/**
 * Give a value to what a path or a query names (`set "users[role='admin'].status" to "active"`): a name,
 * in a step's map or not, is changed where a read finds it, clean of its history; a query changes every
 * match in the stored data, all or nothing.
 */
export function setValue(
  from: Scope,
  path: string,
  value: unknown,
  read: QueryRead,
  opts: SaveOptions = {},
): void {
  const dot = lastDot(path);
  const selector = path.slice(0, dot);
  const names = dot < 0 ? [] : read.roots(selector);
  const here = names.some((n) => holding(n, from) || keyedNear(n, from));
  const shared = !here && names.some((n) => runMap().has(n));
  if (dot < 0 || inStepsMap(from, path) || !(here || shared)) {
    changeValue(from, path, value, { ...opts, how: 'overwrite' });
    return;
  }
  const prop = path.slice(dot + 1).replace(/^`|`$/g, '');
  if (here) writeMatches(from, selector, prop, value, read.run, read.roots);
  else
    updateRunMap((map) => {
      const run = new Scope('run', 'the run', undefined, map);
      return writeMatches(run, selector, prop, value, read.run, read.roots) ? [value] : [];
    });
}

/** Where the last name of a path starts, past what stands in brackets and quotes; -1 for a name on its own. */
function lastDot(path: string): number {
  let depth = 0;
  let quote = '';
  let last = -1;
  for (let i = 0; i < path.length; i++) {
    const c = path[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === '.' && depth === 0) last = i;
  }
  return last;
}

/** Let a saved value go, with its history, where a read finds it; true when there was one. */
export function forgetValue(from: Scope, path: string): boolean {
  const [head, ...rest] = parsePath(path.trim()).map(String);
  const there = holding(head, from);
  let map = there?.map ?? keyedNear(head, from)?.under?.map;
  if (there) refuseReadonly(there, there.map);
  if (!map) {
    if (rest.length || !runMap().has(head)) return false;
    updateRunMap((run) => {
      run.forget(head);
      return [];
    });
    return true;
  }
  // Under a step's name: what is in its map.
  let name = head;
  for (const next of rest) {
    const inside: unknown = map.latest(name)?.value;
    if (!(inside instanceof ValueMap)) return false;
    [map, name] = [inside, next];
  }
  return map.forget(name);
}
