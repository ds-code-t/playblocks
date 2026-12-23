/* The shared block selection: one set of selected
   blocks per Blockly editor that the person and the agent both see and both change. It is the
   Workbench's own state, apart from Blockly's focus, so it stays drawn when focus moves to another
   panel or out of the window, and after a re-render or a tab switch. Click selects one, Shift+click
   the range from the anchor in file order (nested blocks inside it included), Ctrl+click (Cmd on a
   Mac) toggles one. Every selected block has the same strong outline; the anchor carries a marker;
   a block the agent selected says "by agent". The agent's highlight (wb.highlight) is a third look,
   dashed and labelled, that never changes the selection. It is view state: never saved in a spec. */
(() => {
  /** The pure model, testable on its own: ids, the anchor, who selected each, and highlights. */
  function createSelection(orderOf) {
    let ids = [];
    let anchor = null;
    const by = new Map();
    let highlights = [];
    const listeners = [];
    const changed = (who) => {
      for (const f of listeners) f(who);
    };
    const inOrder = (list) => {
      const order = orderOf();
      const pos = new Map(order.map((id, k) => [id, k]));
      return [...new Set(list)].sort((a, b) => (pos.get(a) ?? 1e9) - (pos.get(b) ?? 1e9));
    };
    const api = {
      /** A click by the person: plain, shift (range) or toggle (Ctrl or Cmd). */
      click(id, { shift = false, toggle = false } = {}, who = 'person') {
        if (shift && anchor && anchor !== id) return api.range(anchor, id, who, true);
        if (toggle) return api.toggle(id, who);
        return api.set([id], who);
      },
      set(list, who = 'person') {
        ids = inOrder(list);
        by.clear();
        for (const id of ids) by.set(id, who);
        anchor = list.at(-1) ?? null;
        changed(who);
        return api.state();
      },
      add(list, who = 'person') {
        for (const id of list) by.set(id, who);
        ids = inOrder([...ids, ...list]);
        anchor = list.at(-1) ?? anchor;
        changed(who);
        return api.state();
      },
      toggle(id, who = 'person') {
        if (ids.includes(id)) {
          ids = ids.filter((x) => x !== id);
          by.delete(id);
          if (anchor === id) anchor = ids.at(-1) ?? null;
        } else {
          ids = inOrder([...ids, id]);
          by.set(id, who);
          anchor = id;
        }
        changed(who);
        return api.state();
      },
      /** Every block from a to b in file order, both included; the anchor stays where it was. */
      range(a, b, who = 'person', keepAnchor = false) {
        const order = orderOf();
        const i = order.indexOf(a);
        const j = order.indexOf(b);
        if (i < 0 || j < 0) return api.set([b], who);
        const [lo, hi] = i <= j ? [i, j] : [j, i];
        const keep = keepAnchor ? a : b;
        ids = order.slice(lo, hi + 1);
        by.clear();
        for (const id of ids) by.set(id, who);
        anchor = keep;
        changed(who);
        return api.state();
      },
      clear(who = 'person') {
        ids = [];
        by.clear();
        anchor = null;
        changed(who);
        return api.state();
      },
      /** Agent highlights: a look of their own that never changes the selection. */
      highlight(list) {
        highlights = [...new Set(list)];
        changed('agent');
        return api.state();
      },
      /** Drop ids that no longer exist (a block deleted). */
      prune(exists) {
        const before = ids.length + highlights.length;
        ids = ids.filter(exists);
        highlights = highlights.filter(exists);
        for (const id of [...by.keys()]) if (!exists(id)) by.delete(id);
        if (anchor && !exists(anchor)) anchor = ids.at(-1) ?? null;
        if (ids.length + highlights.length !== before) changed('person');
      },
      has: (id) => ids.includes(id),
      state: () => ({ ids: [...ids], anchor, by: Object.fromEntries(by), highlights: [...highlights] }),
      onChange: (f) => listeners.push(f),
    };
    return api;
  }

  /** Statement blocks top to bottom, each followed by what is nested in it (file order). */
  function orderOfWorkspace(ws) {
    const out = [];
    const walk = (b) => {
      for (let x = b; x; x = x.getNextBlock?.()) {
        out.push(x.id);
        for (const input of x.inputList ?? [])
          if (input.connection?.type === 3 /* NEXT_STATEMENT */ && input.connection.targetBlock())
            walk(input.connection.targetBlock());
      }
    };
    const tops = ws.getTopBlocks(true).filter((b) => !b.outputConnection);
    for (const t of tops) walk(t);
    return out;
  }

  const editors = new Map();
  let lastWho = 'person';
  /** Put the shared selection on a Blockly workspace (the canvas, the definition editor, the master block). */
  function attach(ws, name) {
    if (!ws || editors.has(name)) return editors.get(name)?.sel;
    const sel = createSelection(() => orderOfWorkspace(ws));
    // The person's clicks are read from the pointer itself, not from Blockly's click events: those
    // are global, can be switched off while blocks load, and the first gesture after a load can be
    // taken by Blockly's focus handling. A press and release on the same block without a drag is a click.
    const svg = ws.getParentSvg?.();
    let down;
    // The selection stays until something else is selected: the first click that comes back to the
    // canvas from anywhere else (a panel, a menu, Run, Play) only brings the canvas back, even on its
    // empty space. Only a click on empty space while the canvas was already in use clears it.
    let inUse = false;
    let cameBack = false;
    document.addEventListener?.(
      'pointerdown',
      (e) => {
        const inside = !!svg?.contains?.(e.target);
        cameBack = inside && !inUse;
        inUse = inside;
      },
      true,
    );
    const blockAt = (target) => {
      const g = target?.closest?.('g[data-id]');
      return g ? ws.getBlockById(g.getAttribute('data-id')) : undefined;
    };
    svg?.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0) {
          down = undefined;
          return;
        }
        down = {
          x: e.clientX,
          y: e.clientY,
          shift: e.shiftKey,
          toggle: e.ctrlKey || e.metaKey,
          b: blockAt(e.target),
          blank: !!e.target?.classList?.contains('blocklyMainBackground'),
          cameBack,
        };
      },
      true,
    );
    svg?.addEventListener(
      'pointerup',
      (e) => {
        const d = down;
        down = undefined;
        if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
        const b = d.b;
        if (b && !b.isDisposed?.()) {
          // A part inside a step (a pill, a query part) selects alone and never starts a range.
          const step = !b.outputConnection;
          sel.click(b.id, step ? { shift: d.shift, toggle: d.toggle } : {}, 'person');
        } else if (d.blank && !d.shift && !d.toggle && !d.cameBack) sel.clear('person');
      },
      true,
    );
    const draw = () => {
      const st = sel.state();
      const on = new Set(st.ids);
      const hl = new Set(st.highlights);
      for (const b of ws.getAllBlocks(false)) {
        const root = b.getSvgRoot?.();
        if (!root) continue;
        root.classList.toggle('pb-selected', on.has(b.id));
        root.classList.toggle('pb-anchor', on.has(b.id) && st.anchor === b.id);
        root.classList.toggle('pb-sel-agent', on.has(b.id) && st.by[b.id] === 'agent');
        root.classList.toggle('pb-highlight', hl.has(b.id));
        // A word, not colour alone: who selected it, and the agent's highlight.
        const tag = on.has(b.id)
          ? `${st.by[b.id] === 'agent' ? 'selected by agent' : 'selected by you'}${st.anchor === b.id ? ', anchor' : ''}`
          : '';
        if (tag || hl.has(b.id))
          root.setAttribute(
            'data-pb-sel',
            [tag, hl.has(b.id) ? 'highlighted by agent' : ''].filter(Boolean).join(', '),
          );
        else root.removeAttribute('data-pb-sel');
      }
    };
    // Once for all the blocks that came in together: a test opened makes many.
    let asked = false;
    const drawSoon = () => {
      if (asked) return;
      asked = true;
      setTimeout(() => {
        asked = false;
        draw();
      });
    };
    ws.addChangeListener((e) => {
      if (e.type === window.Blockly.Events.BLOCK_DELETE) sel.prune((id) => !!ws.getBlockById(id));
      if (e.type === window.Blockly.Events.BLOCK_CREATE || e.type === window.Blockly.Events.FINISHED_LOADING)
        drawSoon();
    });
    sel.onChange((who) => {
      lastWho = who;
      draw();
      status();
      window.pbReportGui?.(
        who === 'person' ? { type: 'selection', editor: name, count: sel.state().ids.length } : undefined,
      );
    });
    editors.set(name, { ws, sel, draw });
    return sel;
  }
  function status() {
    const el = document.querySelector('#status-selection');
    if (!el) return;
    const n = [...editors.values()].reduce((k, e) => k + e.sel.state().ids.length, 0);
    el.textContent = n
      ? `${n} block${n === 1 ? '' : 's'} selected${lastWho === 'agent' ? ' (by agent)' : ''}`
      : '';
  }

  // Across a tab switch the blocks are made again: the canvas keeps its selection by position.
  const kept = new Map();
  function keepFor(file) {
    const e = editors.get('canvas');
    if (!e || !file) return;
    const order = orderOfWorkspace(e.ws);
    const st = e.sel.state();
    kept.set(file, {
      at: st.ids.map((id) => order.indexOf(id)),
      anchor: order.indexOf(st.anchor),
      by: st.ids.map((id) => st.by[id]),
    });
  }
  function restoreFor(file) {
    const e = editors.get('canvas');
    const k = kept.get(file);
    if (!e) return;
    const order = orderOfWorkspace(e.ws);
    if (!k) {
      e.sel.clear('person');
      return;
    }
    const ids = k.at.map((n) => order[n]).filter(Boolean);
    e.sel.set(ids, k.by[0] ?? 'person');
    e.draw();
  }

  /** What the agent reads (wb.state): per editor, the selected blocks with who selected them. */
  function state(textOf) {
    const out = {};
    for (const [name, { ws, sel }] of editors) {
      const st = sel.state();
      const row = (id) => {
        const b = ws.getBlockById(id);
        return b ? { block: textOf ? textOf(b) : b.type, type: b.type } : null;
      };
      if (!st.ids.length && !st.highlights.length) continue;
      out[name] = {
        selected: st.ids.map((id) => ({
          ...row(id),
          by: st.by[id] ?? 'person',
          ...(id === st.anchor ? { anchor: true } : {}),
        })),
        ...(st.highlights.length ? { highlighted: st.highlights.map(row).filter(Boolean) } : {}),
      };
    }
    return out;
  }

  /** Every selected block id in every editor: the model itself, never the drawn outline, so a
   * read right after a select (wb.snap after wb.open and wb.select) sees it. */
  const ids = () => [...editors.values()].flatMap((e) => e.sel.state().ids);
  window.pbSelection = {
    createSelection,
    orderOfWorkspace,
    attach,
    state,
    editors,
    keepFor,
    restoreFor,
    ids,
  };
  if (typeof globalThis !== 'undefined') globalThis.pbSelection = window.pbSelection;
})();
