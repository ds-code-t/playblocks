/* Block info: hovering a block shows its short name and type, and what its first word is; clicking
   it shows the details in the Inspector's Block info tab: the block catalog's line, each word of its
   sentence with what it is and an example (grammar.explain, from the registry of definitions), and
   the style dictionary. Every explanation is the registry's, never a copy. */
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
    // Each word of the sentence: what it is, from the registry (the line is looked up, never run).
    const words = document.createElement('dl');
    words.className = 'block-words';
    box.append(words);
    const line = block.getFieldValue?.('SENTENCE') || d.text;
    if (line)
      window.pbApi
        ?.call('grammar.explain', { text: line })
        .then(([r]) => {
          for (const w of r?.words ?? []) {
            const dt = document.createElement('dt');
            dt.textContent = `${w.word} (${w.kind})`;
            const dd = document.createElement('dd');
            dd.textContent = `${w.about} e.g. ${w.example}`;
            words.append(dt, dd);
          }
        })
        .catch(() => {});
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
