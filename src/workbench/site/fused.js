/* Given lines in the blocks: a given line is not a block of its own. Given lines stack above a step
   and fuse to each other and to it: they show as a thick top of that step, with a small marker. A
   step line is a given line when the grammar's plan says so (its one action carries `define`),
   never by matching its text. On open, given lines stack onto the next step of the same list; on
   save they are written back as their own lines just above it, as they were.
   Whenever lines fuse too: consecutive whenever lines are one whenever block, one row each; the
   steps nested beneath the last are the block's body, and a line that carries nested steps ends its
   stack. The settings the last line has for those steps are the block's, and so is being disabled: a
   line switched off is in no block with one that is not, as the run passes it over. On save each row is
   a line again, the last one holding the body and the settings. */
(() => {
  /** Whether a step is a given line, from its plan. */
  const isGiven = (m) => {
    const acts = m && m.kind === 'step' && m.phrase && m.phrase.actions;
    return !!(acts && acts.length === 1 && acts[0].define);
  };
  /** Whether a step is a whenever line, from its plan. */
  const isWhenever = (m) => {
    const acts = m && m.kind === 'step' && m.phrase && m.phrase.actions;
    return !!(acts && acts.length === 1 && acts[0].word === 'step.whenever');
  };
  /** Consecutive whenever lines as whenever blocks: { kind: 'whenever', rows, body, settings, skip }. */
  const foldWhenever = (list) => {
    const out = [];
    let rows = [];
    const flush = (body = []) => {
      const { settings, skip } = rows.at(-1) ?? {};
      if (rows.length)
        out.push({
          kind: 'whenever',
          rows,
          body,
          ...(settings ? { settings } : {}),
          ...(skip ? { skip } : {}),
        });
      rows = [];
    };
    for (const m of list) {
      if (!isWhenever(m)) {
        flush();
        out.push(m);
        continue;
      }
      if (rows.length && !rows[0].skip !== !m.skip) flush();
      rows.push(m);
      if (m.body?.length) flush(m.body);
    }
    flush();
    return out;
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
    for (const m of foldWhenever(list)) {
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
  /**
   * A block's model back to lines: its given lines, then the step itself (a whenever block: its rows, the
   * last holding the body and the settings, each switched off where the block is).
   */
  const unfold = (m, fusedTop) => {
    if (m.kind !== 'whenever') return [...(fusedTop || []), m];
    const rows = m.rows.map(({ skip: _, ...r }) => (m.skip ? { ...r, skip: true } : r));
    const last = rows.at(-1);
    if (last) {
      if (m.body?.length) last.body = m.body;
      else delete last.body;
      if (m.settings) last.settings = m.settings;
      else delete last.settings;
    }
    return [...(fusedTop || []), ...rows];
  };
  /** The rows a step block shows for its given lines. */
  const rows = (fusedTop) =>
    (fusedTop || []).map((m) => ({ where: 'top', name: nameOf(m), sentence: m.sentence }));
  const api = { isGiven, isWhenever, fold, unfold, rows };
  if (typeof window !== 'undefined') window.pbFused = api;
  if (typeof globalThis !== 'undefined') globalThis.pbFused = api;
})();
