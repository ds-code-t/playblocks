/* What a play from the selection runs (Q19; Grok r3): the selected steps top to bottom, each with
   the steps nested inside it, never the steps that merely follow it. Pure, so it is unit-tested. */
(() => {
  const NEXT_STATEMENT = 3;
  /** The blocks nested in a block's statement inputs, each with the steps chained after it there. */
  function nestedOf(b) {
    const out = [];
    for (const input of b.inputList ?? [])
      if (input.connection?.type === NEXT_STATEMENT)
        for (let x = input.connection.targetBlock(); x; x = x.getNextBlock()) out.push(x);
    return out;
  }
  /** The sentences a selection plays, in file order, each once. */
  function stepsOf(getBlock, ids, sentenceOf) {
    const out = [];
    const seen = new Set();
    const visit = (b) => {
      if (!b || seen.has(b.id)) return;
      seen.add(b.id);
      const s = sentenceOf(b);
      if (s) out.push(s);
      for (const c of nestedOf(b)) visit(c);
    };
    for (const id of ids) visit(getBlock(id));
    return out;
  }
  /** Which play buttons the bar shows: Play from here for a step, Play selection for two or more. */
  function buttons(steps) {
    return { from: steps.length >= 1, selection: steps.length >= 2 };
  }
  window.pbPlaySel = { nestedOf, stepsOf, buttons };
})();
