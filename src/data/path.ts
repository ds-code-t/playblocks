// Dotted paths with indexes: customer.address.city, orders[0].id, orders[-1].id; a name that holds what a
// path is cut at stands in backticks, as in a reference: `v1.2`.id
import { PbError } from '../registry/index.ts';

export type PathPart = string | number;

export function parsePath(path: string): PathPart[] {
  const parts: PathPart[] = [];
  const re = /\s*`([^`]+)`\s*(?=[.[]|$)|([^.[\]]+)|\[(-?\d+)\]|\[["']([^"']*)["']\]/g;
  let last = 0;
  for (const m of path.matchAll(re)) {
    const between = path.slice(last, m.index);
    if (between && between !== '.') throw new PbError('E_INPUT', `bad path "${path}"`);
    last = m.index + m[0].length;
    if (m[1] !== undefined) parts.push(m[1]);
    else if (m[2] !== undefined) parts.push(m[2].trim());
    else if (m[3] !== undefined) parts.push(Number(m[3]));
    else parts.push(m[4]);
  }
  if (path.slice(last) || !parts.length) throw new PbError('E_INPUT', `bad path "${path}"`);
  return parts;
}

/** A name as a path is written with it: in backticks where a path would be cut inside it. */
export const pathName = (name: string): string => (/[.[\]]/.test(name) ? `\`${name}\`` : name);

/** What a path gives that leads to nothing. */
export const MISSING = Symbol('missing');

/**
 * Walk a value along path parts. Returns MISSING when a part is absent. What is no list is a list of one to
 * an index, as it is in an expression: the first of `Ada` is `Ada`, and no letter of it. A name asked of a
 * list, with the indexes right after it, is asked of each item, as it is there.
 */
export function walk(value: unknown, parts: PathPart[]): unknown {
  let cur: any = value;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (cur == null) return MISSING;
    if (typeof p === 'number') {
      const list: unknown[] = Array.isArray(cur) ? cur : [cur];
      const at = p < 0 ? list.length + p : p;
      if (at < 0 || at >= list.length) return MISSING;
      cur = list[at];
    } else if (Array.isArray(cur) && !(p in cur)) {
      const next = parts.findIndex((x, k) => k > i && typeof x !== 'number');
      const at = parts.slice(i + 1, next < 0 ? undefined : next);
      const each = cur
        .map((x) => (Array.isArray(x) ? ofItems(x, p) : walk(x, [p])))
        .map((v) => (v === MISSING ? v : walk(v, at)))
        .filter((v) => v !== MISSING);
      // What one item alone has is that very value; of several, a list each has gives its items.
      cur = each.length === 1 ? each[0] : asOne(each.flat());
      if (cur === MISSING) return MISSING;
      i += at.length;
    } else {
      if (typeof cur !== 'object' || !(p in cur)) return MISSING;
      cur = cur[p];
    }
  }
  return cur;
}

/** What came of several items: nothing, the one there is, or all of them. */
const asOne = (all: unknown[]): unknown => (all.length > 1 ? all : all.length ? all[0] : MISSING);

/** A name asked of a list that is an item itself: what each thing in it has under the name, however deep. */
function ofItems(list: unknown[], name: PathPart): unknown {
  const each = list.map((x) => (Array.isArray(x) ? ofItems(x, name) : walk(x, [name])));
  return asOne(each.filter((v) => v !== MISSING).flat());
}

export function isMissing(v: unknown): boolean {
  return v === MISSING;
}

/**
 * The one path selector ("one selector for every path into it"):
 * a dotted path with indexes (orders[0].id, orders[-1].id, a["b.c"]) read from a value.
 * Undefined when a part is missing. Every place that takes a path apart uses parsePath and this,
 * never its own split on dots.
 */
export function selectPath(value: unknown, path: string | PathPart[]): unknown {
  const v = walk(value, typeof path === 'string' ? parsePath(path) : path);
  return isMissing(v) ? undefined : v;
}

/** The first name of a path (orders[0].id -> orders), whatever follows it: an index, a filter (people[role="admin"]). */
export function pathHead(path: string): string {
  const quoted = /^\s*`([^`]+)`/.exec(path)?.[1];
  if (quoted !== undefined) return quoted;
  const end = path.search(/[.[]/);
  return end > 0 ? path.slice(0, end).trim() : String(parsePath(path)[0]);
}
