/* Adding a block of the catalog by its type (wb.add, the profile's tree): after the selected step
   when it fits there, else at the end of the work area's root block; a value goes in a free slot of
   the selected block. A phrase block starts from a line the grammar reads (pbStarters, from
   pbSentence.starterPieces), so it is never empty. The work area is the scratch area while its
   tab shows, else the open test. */
(() => {
  const catalog = () => window.pbBlockCatalog ?? { groups: [], blocks: [] };
  /** The work area blocks go into: the scratch area while its tab shows, else the canvas. */
  const target = () =>
    document.querySelector('#scratch-panel.on') && window.pbScratch?.ws()
      ? window.pbScratch.ws()
      : window.pbWorkspace;
  /** A new block of a type, from its starter line when it has one. */
  function make(ws, type) {
    const start = [].concat(window.pbStarters?.[type] ?? [])[0];
    const b = start
      ? window.Blockly.serialization.blocks.append({ ...start, x: 0, y: 0 }, ws)
      : ws.newBlock(type);
    for (const d of b.getDescendants(false)) d.initSvg?.();
    b.render();
    return b;
  }
  function add(type) {
    const ws = target();
    let b = make(ws, type);
    const sel = window.Blockly.getSelected?.();
    const mine = sel?.workspace === ws ? sel : null;
    const slot =
      b.outputConnection &&
      mine?.inputList
        .map((x) => x.connection)
        .find(
          (c) =>
            c &&
            !c.targetBlock() &&
            c.type === window.Blockly.ConnectionType.INPUT_VALUE &&
            ws.connectionChecker.canConnect(c, b.outputConnection, false),
        );
    if (slot) slot.connect(b.outputConnection);
    else {
      // A phrase with no slot to go in is a step of its own, as when it is dropped loose.
      if (b.outputConnection && window.pbSentence?.isPhrase(b)) b = window.pbSentence.dropLoose(b);
      if (b.outputConnection) {
        b.dispose(false);
        throw new Error('A value goes in a slot: select the block it belongs in first');
      }
      if (b.previousConnection?.isConnected()) b.previousConnection.disconnect();
      if (mine?.nextConnection && b.previousConnection && mine !== b) {
        const after = mine.nextConnection.targetBlock();
        mine.nextConnection.connect(b.previousConnection);
        if (after && b.nextConnection) b.nextConnection.connect(after.previousConnection);
      } else {
        // Nothing selected: at the end of the work area's root block, where it is used.
        const body = window.pbBlocks.rootOf(ws)?.getInput('BODY')?.connection;
        if (body && b.previousConnection) {
          let last = body.targetBlock();
          while (last?.getNextBlock()) last = last.getNextBlock();
          (last ? last.nextConnection : body).connect(b.previousConnection);
        } else {
          const m = ws.getMetricsManager?.().getViewMetrics?.(true);
          if (m) b.moveBy(m.left + 40, m.top + 40);
        }
      }
    }
    b.select?.();
    window.pbApp?.status(`Added a ${catalog().blocks.find((x) => x.type === type)?.name ?? type} block`);
  }
  window.pbBlockMenu = { add, make, target };
})();
