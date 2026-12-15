/* The block menu with search (GUI plan W2, 4.5): the same block catalog as the toolbox, with a
   search box and the recently used blocks on top. Search narrows only while text is typed (batch
   32: the toolbox never hides anything on its own; Q7). A click adds the block after the selected
   step when it fits there, else at the end of the work area's root block; a value goes in a free
   slot of the selected block. */
(() => {
  const $ = (s) => document.querySelector(s);
  const catalog = () => window.pbBlockCatalog ?? { groups: [], blocks: [] };
  const RECENT = 'pb.recentBlocks.v1';
  const recent = () => {
    try {
      return JSON.parse(localStorage.getItem(RECENT) || '[]').filter((t) =>
        catalog().blocks.some((b) => b.type === t),
      );
    } catch {
      return [];
    }
  };
  const remember = (type) => {
    try {
      localStorage.setItem(RECENT, JSON.stringify([type, ...recent().filter((t) => t !== type)].slice(0, 5)));
    } catch {}
  };
  function entry(b) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.block = b.type;
    btn.title = `${b.help} (${b.type})`;
    btn.textContent = b.name;
    const small = document.createElement('small');
    small.textContent = b.help;
    btn.append(small);
    return btn;
  }
  function draw() {
    const list = $('#block-menu-list');
    const q = ($('#block-search')?.value || '').toLowerCase().trim();
    list.innerHTML = '';
    const hit = (b) => !q || `${b.name} ${b.type} ${b.help}`.toLowerCase().includes(q);
    const rec = q ? [] : recent();
    if (rec.length) {
      const h = document.createElement('h3');
      h.textContent = 'Recent';
      list.append(h, ...rec.map((t) => entry(catalog().blocks.find((b) => b.type === t))));
    }
    let shown = 0;
    for (const g of catalog().groups) {
      const blocks = catalog().blocks.filter((b) => b.group === g.id && hit(b));
      if (!blocks.length) continue;
      const h = document.createElement('h3');
      h.textContent = g.name;
      list.append(h, ...blocks.map(entry));
      shown += blocks.length;
    }
    if (!shown) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'No block matches. Clear the search to see every block.';
      list.append(p);
    }
  }
  function add(type) {
    const ws = window.pbWorkspace;
    const b = ws.newBlock(type);
    b.initSvg();
    b.render();
    const sel = window.Blockly.getSelected?.();
    const mine = sel?.workspace === ws ? sel : null;
    if (b.outputConnection) {
      // A value lives in a slot: the selected block's first free one that takes it.
      const slot = mine?.inputList
        .map((x) => x.connection)
        .find(
          (c) =>
            c &&
            !c.targetBlock() &&
            c.type === window.Blockly.ConnectionType.INPUT_VALUE &&
            ws.connectionChecker.canConnect(c, b.outputConnection, false),
        );
      if (!slot) {
        b.dispose(false);
        throw new Error('A value goes in a slot: select the block it belongs in first');
      }
      slot.connect(b.outputConnection);
    } else if (mine?.nextConnection && b.previousConnection) {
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
    b.select?.();
    remember(type);
    window.pbApp?.status(`Added a ${catalog().blocks.find((x) => x.type === type)?.name ?? type} block`);
  }
  function toggle(open) {
    const p = $('#block-menu-panel');
    const show = open ?? p.hidden;
    p.hidden = !show;
    $('#block-menu').setAttribute('aria-expanded', String(show));
    if (show) {
      draw();
      $('#block-search').focus();
    }
  }
  $('#block-menu')?.addEventListener('click', () => toggle());
  $('#block-search')?.addEventListener('input', draw);
  $('#block-search')?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggle(false);
    if (e.key === 'Enter') $('#block-menu-list [data-block]')?.click();
  });
  $('#block-menu-list')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-block]');
    if (!b) return;
    try {
      add(b.dataset.block);
    } catch (err) {
      window.pbApp?.status(err.message, true);
    }
    toggle(false);
  });
  window.pbBlockMenu = { add, toggle };
})();
