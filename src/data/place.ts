// Where a save goes when its line names no place, and what `set`, `insert` and `forget` work on.
//
// A plain save goes to the nearest root around it: the flow or group with a name of its own that it is
// in, else the test. Groups, loops and `if` blocks with no name hold nothing back. `set`, `insert` and
// `forget` work where a read finds the value, whichever map that is; a name that a line gives (`given`) stands
// over what is saved under it, for them as for a read.
import { givenAlike, scopeDefinition, undefine } from './definitions.ts';
import { rootOf } from './keyed.ts';
import { ValueMap } from './map.ts';
import { parsePath } from './path.ts';
import { runMap, saveToRun, updateRunMap } from './runstore.ts';
import { type SaveOptions, saveValue, writeMatches } from './save.ts';
import { entryNow, letGo, refuseReadonly, Scope } from './scope.ts';
import { copyKept } from './written.ts';

/** Save a value into the nearest root around a scope, or, under a path, where its first name is. */
export const savePlain = (from: Scope, path: string, value: unknown, opts: SaveOptions = {}): unknown[] =>
  saveValue(rootOf(from), path, value, opts, from);

/** The scope a name is read from here, past the line and the groups around it: what is saved there, or given. */
function holding(name: string, from: Scope): Scope | undefined {
  for (let s: Scope | undefined = from; s; s = s.parent)
    if (s.map.has(name) || scopeDefinition(s, name)) return s;
  return undefined;
}

/** The same scope, for a part of the value to be changed there: one that is worked out is a value from then on. */
function changing(name: string, from: Scope): Scope | undefined {
  const there = holding(name, from);
  if (!there || there.map.has(name)) return there;
  const value = there.get(name);
  // A list it gave is one value: what is inserted under the name goes into it.
  const list = Array.isArray(value) ? { list: true as const } : {};
  for (const scope of givenAlike(name, there)) {
    undefine(name, scope);
    if (value !== undefined)
      scope.map.keep(name, [{ ...entryNow(scope.map, name, copyKept(value)), ...list }]);
  }
  return there;
}

/** Change a value where a read finds it; one that nothing has is made where a plain save makes it. */
export function changeValue(from: Scope, path: string, value: unknown, opts: SaveOptions = {}): unknown[] {
  const [name, ...part] = parsePath(path.trim()).map(String);
  const whole = !part.length && opts.how === 'overwrite';
  const there = whole ? holding(name, from) : changing(name, from);
  if (there) {
    const given = givenAlike(name, there);
    const saved = saveValue(there, path, value, opts);
    for (const scope of given) undefine(name, scope);
    return saved;
  }
  if (runMap().has(name)) return saveToRun(path, value, opts);
  return savePlain(from, path, value, opts);
}

/** Whether a path names a value in the map of a step's name (`checkout.total`), not a part of a value. */
function inStepsMap(from: Scope, path: string): boolean {
  if (!/^[^[\]()`*]+$/.test(path)) return false;
  const [head, ...rest] = parsePath(path).map(String);
  let at: unknown = holding(head, from)?.map.latest(head)?.value;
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
 * in a step's map or not, is changed where a read finds it, clean of its history, and a list is that name's
 * one value; a query changes every match in the stored data, all or nothing.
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
  const here = names.filter((n) => changing(n, from)).length > 0;
  const shared = !here && names.some((n) => runMap().has(n));
  if (dot < 0 || inStepsMap(from, path) || !(here || shared)) {
    changeValue(from, path, value, { ...opts, how: 'overwrite', oneEntry: true });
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

/** Let a value go, with its history, where a read finds it, or the name a line gives there; true when there was one. */
export function forgetValue(from: Scope, path: string): boolean {
  const [head, ...rest] = parsePath(path.trim()).map(String);
  const there = holding(head, from);
  let map = there?.map;
  if (there) refuseReadonly(there, there.map);
  if (!map) {
    if (rest.length || !runMap().has(head)) return false;
    updateRunMap((run) => {
      letGo(run, head);
      return [];
    });
    return true;
  }
  // A name that a line gives goes with what was worked out of it.
  const given = !rest.length && there && scopeDefinition(there, head) ? givenAlike(head, there) : [];
  for (const scope of given) {
    undefine(head, scope);
    letGo(scope.map, head, true);
  }
  if (given.length || !map.has(head)) return given.length > 0;
  // Under a step's name: what is in its map.
  let name = head;
  for (const next of rest) {
    const inside: unknown = map.latest(name)?.value;
    if (!(inside instanceof ValueMap)) return false;
    [map, name] = [inside, next];
  }
  return letGo(map, name);
}
