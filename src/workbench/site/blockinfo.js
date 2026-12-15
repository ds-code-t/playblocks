/* Block info (Dan, voice, 2026-12-14 3:48 PM; replaces the eye/info icon): hovering a block shows
   its short name and type; clicking it shows the details in the Inspector's Block info tab. The
   details come from pbBlocks.info (the block catalog, the schema's help, the style dictionary). */
(() => {
  const $ = (s) => document.querySelector(s);
  const B = window.Blockly;
  /** Hover: the short line, for every block, whatever tooltip it had. */
  function stamp(block) {
    if (!block || block.pbInfo_) return;
    block.pbInfo_ = true;
    block.setTooltip(() => window.pbBlocks.info(block).short);
  }
  /** Click: the details, in the Inspector's Block info tab. */
  function show(block) {
    const box = $('#block-info');
    if (!box || !block) return;
    const d = window.pbBlocks.info(block);
    box.innerHTML = '';
    const h = document.createElement('h3');
    h.textContent = d.name;
    const t = document.createElement('p');
    t.className = 'muted';
    t.textContent = `${d.type}${d.text ? ` · ${d.text}` : ''}`;
    box.append(h, t);
    if (d.about) {
      const p = document.createElement('p');
      p.textContent = d.about;
      box.append(p);
    }
    if (d.actions.length) {
      const ul = document.createElement('ul');
      for (const a of d.actions) {
        const li = document.createElement('li');
        li.textContent = `${a.verb}: ${a.help || 'no help yet'}`;
        ul.append(li);
      }
      box.append(ul);
    }
    if (d.styles) {
      const pre = document.createElement('p');
      pre.className = 'styles';
      pre.textContent = d.styles;
      box.append(pre);
    }
    // The Inspector opens on Block info only if it is showing; a click never opens a panel.
    if (!window.pbShell?.state().inspector.collapsed) window.pbShell?.setInspectorTab('info');
  }
  function watch(ws) {
    if (!ws || ws.pbInfoWatch_) return;
    ws.pbInfoWatch_ = true;
    for (const b of ws.getAllBlocks(false)) stamp(b);
    ws.addChangeListener((e) => {
      if (e.type === B.Events.BLOCK_CREATE) for (const id of e.ids ?? [e.blockId]) stamp(ws.getBlockById(id));
      if (e.type === B.Events.CLICK && e.blockId) show(ws.getBlockById(e.blockId));
    });
  }
  const start = () => (window.pbWorkspace ? watch(window.pbWorkspace) : setTimeout(start, 100));
  start();
  window.pbBlockInfo = { stamp, show, watch };
})();
