// Dotted paths with indexes: customer.address.city, orders[0].id, orders[-1].id
import { PbError } from '../registry/index.ts';

export type PathPart = string | number;

export function parsePath(path: string): PathPart[] {
  const parts: PathPart[] = [];
  const re = /([^.[\]]+)|\[(-?\d+)\]|\[["']([^"']*)["']\]/g;
  let last = 0;
  for (const m of path.matchAll(re)) {
    const between = path.slice(last, m.index);
    if (between && between !== '.') throw new PbError('E_INPUT', `bad path "${path}"`);
    last = m.index + m[0].length;
    if (m[1] !== undefined) parts.push(m[1].trim());
    else if (m[2] !== undefined) parts.push(Number(m[2]));
    else parts.push(m[3]);
  }
  if (path.slice(last) || !parts.length) throw new PbError('E_INPUT', `bad path "${path}"`);
  return parts;
}

const MISSING = Symbol('missing');

/** Walk a value along path parts. Returns MISSING when a part is absent. */
export function walk(value: unknown, parts: PathPart[]): unknown {
  let cur: any = value;
  for (const p of parts) {
    if (cur == null) return MISSING;
    if (typeof p === 'number') {
      if (!Array.isArray(cur) && typeof cur !== 'string') return MISSING;
      const i = p < 0 ? cur.length + p : p;
      if (i < 0 || i >= cur.length) return MISSING;
      cur = cur[i];
    } else {
      if (typeof cur !== 'object' || !(p in cur)) return MISSING;
      cur = cur[p];
    }
  }
  return cur;
}

export function isMissing(v: unknown): boolean {
  return v === MISSING;
}
