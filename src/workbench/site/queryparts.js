/* Parts inside a query stay in it (Dan, voice, 2026-12-14 3:48 PM): each part (an element test, an
   all-of, any-of, NOT or inside) can be selected on its own, but a part that sits in another part
   cannot be dragged out of it. It is removed with Delete or the block's menu; a part on its own
   (the top of the query, or one just taken from the toolbox) moves as before. */
(() => {
  /** A query block's onchange: movable only while it has no parent part. */
  function keepInQuery() {
    if (!this.workspace || this.isInFlyout) return;
    const inside = !!this.getParent();
    if (this.isMovable() === inside) this.setMovable(!inside);
  }
  /** Every part of a workspace at once, right after a query is built (Blockly runs onchange only
   * once its events fire, a moment later: a read right after the build saw parts still movable). */
  function keepAll(ws) {
    for (const b of ws.getAllBlocks(false)) if (b.onchange === keepInQuery) keepInQuery.call(b);
  }
  const api = { keepInQuery, keepAll };
  if (typeof window !== 'undefined') window.pbQueryParts = api;
})();
