// The heap safety valve: when the heap is fuller than the setting allows, the largest saved values
// in the scopes in use move to disk as large-value files (large.ts), and are read back from there
// when a step reads them. Nothing is lost and nothing changes for the step; the run log says what moved.
import { getHeapStatistics } from 'node:v8';
import { isLargeRef, toDisk } from './large.ts';
import type { Scope } from './scope.ts';

/** How full the heap may get (a share of its limit) before saved values move to disk. */
export const HEAP_VALVE_DEFAULT = 0.85;
/** Values smaller than this stay in memory: moving them frees too little. */
const SMALLEST = 64 * 1024;
/** After a relief, the heap is looked at again only after this long (the collector frees later). */
const PAUSE_MS = 2000;

let setting: () => number | 'off' | undefined = () => undefined;
/** Where the valve's threshold comes from (the steps module's `heapValve` setting). */
export function useHeapValve(fn: () => number | 'off' | undefined): void {
  setting = fn;
}

export interface Moved {
  key: string;
  scope: string;
  bytes: number;
}
const listeners = new Set<(moved: Moved[], use: number) => void>();
/** Hear about each relief (the run log notes it). */
export function onHeapRelief(fn: (moved: Moved[], use: number) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** How full the heap is, as a share of its limit. */
export function heapUse(): number {
  const h = getHeapStatistics();
  return h.used_heap_size / h.heap_size_limit;
}

/** About how much memory a saved value holds (text twice its length, bytes as they are). */
function sizeOf(v: unknown): number {
  if (typeof v === 'string') return v.length * 2;
  if (v instanceof Uint8Array) return v.byteLength;
  if (!v || typeof v !== 'object') return 0;
  try {
    return (JSON.stringify(v)?.length ?? 0) * 2;
  } catch {
    return 0;
  }
}

let quietUntil = 0;

/**
 * Relieve the heap when it is fuller than the valve allows: the largest saved values of these
 * scopes and their parents move to disk, largest first, until about the excess is moved. Gives what
 * moved (nothing when the heap is fine or the valve is off).
 */
export function relieveHeap(scope: Scope, use: number = heapUse(), now = Date.now()): Moved[] {
  const at = setting() ?? HEAP_VALVE_DEFAULT;
  if (at === 'off' || use <= at || now < quietUntil) return [];
  quietUntil = now + PAUSE_MS;
  const candidates: { s: Scope; key: string; bytes: number }[] = [];
  for (let s: Scope | undefined = scope; s; s = s.parent)
    for (const [key, v] of s.values) {
      if (isLargeRef(v)) continue;
      const bytes = sizeOf(v);
      if (bytes >= SMALLEST) candidates.push({ s, key, bytes });
    }
  candidates.sort((a, b) => b.bytes - a.bytes);
  const want = (use - at) * getHeapStatistics().heap_size_limit;
  const moved: Moved[] = [];
  let freed = 0;
  for (const c of candidates) {
    if (moved.length && freed >= want) break;
    const v = c.s.values.get(c.key);
    const ref = toDisk(v);
    if (!ref) continue;
    c.s.values.set(c.key, ref);
    // The name's latest history entry is the same value: it goes too.
    const h = c.s.history.get(c.key);
    if (h) for (let i = 0; i < h.length; i++) if (h[i] === v) h[i] = ref;
    moved.push({ key: c.key, scope: c.s.kind, bytes: c.bytes });
    freed += c.bytes;
  }
  if (moved.length) for (const fn of listeners) fn(moved, use);
  return moved;
}

/** For tests: look at the heap again at once. */
export function resetHeapValve(): void {
  quietUntil = 0;
}
