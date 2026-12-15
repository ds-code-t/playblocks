/* Fused definitions in the blocks (G219; Dan, 2026-12-14, locked: "In the blocks a fused definition
   is not a block of its own: it shows as a thick top (from `:>`) or a thick bottom (from `<:`) of the
   step it belongs to, with a small marker"). A step line is a fused definition when the grammar's
   plan says so (its one action carries `define`, from the template's own next/prev tag), never by
   matching its text. On open, `:>` lines stack onto the next step of the same list and `<:` lines
   onto the step before; on save they are written back as their own lines in place, as they were. */
(() => {
  /** The direction of a fused definition step ('next' or 'prev'), from its plan. */
  const dirOf = (m) => {
    const acts = m && m.kind === 'step' && m.phrase && m.phrase.actions;
    return acts && acts.length === 1 && acts[0].define ? acts[0].define.dir : undefined;
  };
  /** Its name. */
  const nameOf = (m) => m.phrase.actions[0].define.name;
  /** A step another step can carry (a step; a fused line with nothing to join stays a block). */
  const carries = (m) => m && m.kind === 'step' && !dirOf(m);
  /**
   * A list as blocks: each step carries the `:>` lines just above it (fusedTop) and the `<:` lines
   * just below it (fusedBottom). The models are shallow copies; the fused models are kept whole.
   */
  const fold = (list) => {
    const out = [];
    let top = [];
    for (const m of list) {
      const dir = dirOf(m);
      if (dir === 'next') {
        top.push(m);
        continue;
      }
      if (dir === 'prev') {
        const prev = out.at(-1);
        if (!top.length && carries(prev)) {
          (prev.fusedBottom ??= []).push(m);
          continue;
        }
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
  /** A block's model back to lines: its fused top, the step itself, its fused bottom. */
  const unfold = (m, fusedTop, fusedBottom) => [...(fusedTop || []), m, ...(fusedBottom || [])];
  /** The rows a step block shows for its fused parts. */
  const rows = (fusedTop, fusedBottom) => [
    ...(fusedTop || []).map((m) => ({ where: 'top', name: nameOf(m), sentence: m.sentence })),
    ...(fusedBottom || []).map((m) => ({ where: 'bottom', name: nameOf(m), sentence: m.sentence })),
  ];
  const api = { dirOf, fold, unfold, rows };
  if (typeof window !== 'undefined') window.pbFused = api;
  if (typeof globalThis !== 'undefined') globalThis.pbFused = api;
})();
