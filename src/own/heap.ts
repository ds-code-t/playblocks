// How much memory the test's process holds on to: the heap right after a full garbage collection. The
// heap as read at any moment swings with what the next collection will take away, so it says nothing.
import { constants, PerformanceObserver } from 'node:perf_hooks';
import { getHeapStatistics } from 'node:v8';

let low: number | undefined;
let watching: PerformanceObserver | undefined;

/**
 * The lowest heap (bytes) after a full collection since this was last asked, and start again;
 * undefined where none ran. The first call starts looking.
 */
export function lowestHeap(): number | undefined {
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
  const was = low;
  low = undefined;
  return was;
}
