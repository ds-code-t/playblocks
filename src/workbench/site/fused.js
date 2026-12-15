/* Given lines in the blocks: a given line is not a block of its own. Given lines stack above a step
   and fuse to each other and to it: they show as a thick top of that step, with a small marker. A
   step line is a given line when the grammar's plan says so (its one action carries `define`),
   never by matching its text. On open, given lines stack onto the next step of the same list; on
   save they are written back as their own lines just above it, as they were. */
(() => {
  /** Whether a step is a given line, from its plan. */
  const isGiven = (m) => {
    const acts = m && m.kind === 'step' && m.phrase && m.phrase.actions;
    return !!(acts && acts.length === 1 && acts[0].define);
  };
  /** Its name. */
  const nameOf = (m) => m.phrase.actions[0].define.name;
  /** A step another step can carry (a step; a given line with no step after it stays a block). */
  const carries = (m) => m && m.kind === 'step' && !isGiven(m);
  /**
   * A list as blocks: each step carries the given lines just above it (fusedTop). The models are
   * shallow copies; the given lines' models are kept whole.
   */
  const fold = (list) => {
    const out = [];
    let top = [];
    for (const m of list) {
      if (isGiven(m)) {
        top.push(m);
        continue;
      }
      if (top.length && carries(m)) {
        out.push({ ...m, fusedTop: top });
        top = [];
        continue;
      }
      out.push(...top, carries(m) ? { ...m } : m);
      top = [];
    }
    out.push(...top);
    return out;
  };
  /** A block's model back to lines: its given lines, then the step itself. */
  const unfold = (m, fusedTop) => [...(fusedTop || []), m];
  /** The rows a step block shows for its given lines. */
  const rows = (fusedTop) =>
    (fusedTop || []).map((m) => ({ where: 'top', name: nameOf(m), sentence: m.sentence }));
  const api = { isGiven, fold, unfold, rows };
  if (typeof window !== 'undefined') window.pbFused = api;
  if (typeof globalThis !== 'undefined') globalThis.pbFused = api;
})();
