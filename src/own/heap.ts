// How much memory the test's process holds on to: the heap right after a full garbage collection. The
// heap as read at any moment swings with what the next collection will take away, so it says nothing.
// The lowest of each stretch is kept for the process's life: a stretch is a test, or 50 phrases of a
// long one, and one in which no full collection ran says nothing.
import { constants, PerformanceObserver } from 'node:perf_hooks';
import { getHeapStatistics } from 'node:v8';
import type { Heap } from './cost.ts';

/** How many phrases of a long test are a stretch of their own. */
export const STRETCH_PHRASES = 50;
/** The most stretches before a test that its entry tells. */
const MOST_BEFORE = 10;

let low: number | undefined;
let watching: PerformanceObserver | undefined;
const lows: number[] = [];
/** How many stretches there were before this test. */
let from = 0;

/** A test starts: its first stretch does too. */
export function heapStarts(): void {
  if (!watching) {
    watching = new PerformanceObserver((list) => {
      const full = list
        .getEntries()
        .some(
          (e) => (e as { detail?: { kind?: number } }).detail?.kind === constants.NODE_PERFORMANCE_GC_MAJOR,
        );
      if (full) low = Math.min(low ?? Number.POSITIVE_INFINITY, getHeapStatistics().used_heap_size);
    });
    watching.observe({ entryTypes: ['gc'] });
  }
  low = undefined;
  from = lows.length;
}

/** A stretch ends, with its lowest heap (bytes), and the next one starts. */
export function stretchEnds(now = low): void {
  if (now !== undefined) lows.push(now);
  low = undefined;
}

/** The test's stretches so far, and those right before it that rose one after another into it. */
export function heapSoFar(): Heap {
  const heap = lows.slice(from);
  let i = from;
  while (i > 0 && from - i < MOST_BEFORE && (i === lows.length || lows[i - 1] < lows[i])) i--;
  return { heap, before: lows.slice(i, from) };
}
