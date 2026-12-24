// When the steps of a test began, for a question about the past that says no time.

/**
 * Block starts per test: the time window "since the last block" begins when the step before the
 * current one started (or the current one, when it is the first).
 */
const starts = new WeakMap<object, number[]>();

export function noteBlockStart(test: object | undefined): void {
  if (!test) return;
  const l = starts.get(test) ?? [];
  l.push(Date.now());
  if (l.length > 50) l.splice(0, l.length - 50);
  starts.set(test, l);
}

export function lastBlockStart(test: object | undefined): number {
  const l = (test && starts.get(test)) || [];
  return l.at(-2) ?? l.at(-1) ?? Date.now();
}
