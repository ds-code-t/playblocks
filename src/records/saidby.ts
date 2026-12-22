// Which of the things that failed an error of the test is of. An error says its words and where the test's
// own code stood, and the same words can fail twice: what the test tried and let go, a clean-up after the
// failure, a helper called again.

/** Frames that belong to tools, not the project: Playwright, Node, PlayBlocks itself, dependencies. */
export const FRAMEWORK = /node_modules|node:internal|\(node:|[\\/]playblocks[\\/](dist|src)[\\/]|<anonymous>/;

/** The places of the project's own code a stack passes through, as `file:line:column`. */
function placesIn(stack: string | undefined): string[] {
  const own = (stack ?? '').split('\n').filter((l) => /^\s+at /.test(l) && !FRAMEWORK.test(l));
  // A module's own frames are told by its address, others by the path of its file.
  return own.flatMap((l) => /([^\\/(]+:\d+:\d+)\)?$/.exec(l)?.[1] ?? []);
}

/**
 * What failed for each error: of those that say its words (`says`) the one that shares the most places of
 * the code with it, and of several the last. The errors are gone through from the last to the first and
 * each takes its own, so of several alike the last error is of the last one; an error thrown on again is of
 * the one it was of before.
 */
export function saidBy<E extends { stack?: string }, S>(
  errors: readonly E[],
  all: readonly S[],
  says: (error: E, of: readonly S[]) => readonly S[],
  stackOf: (s: S) => string | undefined,
): Map<E, S> {
  const left = [...all];
  const found = new Map<E, S>();
  for (const error of errors.toReversed()) {
    const at = placesIn(error.stack);
    const own = says(error, left);
    const shared = (own.length ? own : says(error, all)).map((s) => {
      const there = new Set(placesIn(stackOf(s)));
      return { s, n: at.filter((p) => there.has(p)).length };
    });
    const most = Math.max(...shared.map((x) => x.n));
    const it = shared.findLast((x) => x.n === most);
    if (!it) continue;
    found.set(error, it.s);
    if (left.includes(it.s)) left.splice(left.indexOf(it.s), 1);
  }
  return found;
}
