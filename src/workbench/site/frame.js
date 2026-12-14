/* The slim frame round the editor (GUI plan W5, section 6, first step): the master block and the
   launch block as two thin header lines above the open test, so the cascade (master ⊃ launch ⊃
   test) is always in view. Each line says what is set at its level and opens that level's editor.
   It reads launch.show (every setting with the layer it comes from); it never writes, and nothing
   of it is part of the saved file. The full Blockly frame chain replaces the two dialogs once its
   parity tests pass (A52). */
(() => {
  const $ = (s) => document.querySelector(s);
  const bar = $('#frame');
  if (!bar) return;
  let rows = [];
  async function refresh() {
    try {
      [{ rows }] = await window.pbApi.call('launch.show', {});
    } catch {
      rows = [];
    }
    draw();
  }
  const at = (layer) => rows.filter((r) => r.from === layer);
  function line(id, title, detail, command) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'frame-line';
    b.setAttribute('aria-label', `${title}: ${detail}. Open`);
    const t = document.createElement('strong');
    t.textContent = `▸ ${title}`;
    const d = document.createElement('span');
    d.textContent = detail;
    b.append(t, ' ', d);
    b.addEventListener('click', () => window.pbShell?.run(command));
    return b;
  }
  // The master block itself, collapsed to one line (Dan, 2026-12-14 2:16 PM: a real Blockly block
  // that collapses, consistent with every other block). Click it to open it in place; it writes as
  // the dialog does. The launch line stays below it: this run's choices are never saved to a file.
  let fws;
  let master;
  const holder = document.createElement('div');
  holder.id = 'frame-ws';
  holder.setAttribute('aria-label', 'The master block (click to open, Enter on a field to change it)');
  function fit() {
    if (!fws || !master) return;
    const h = master.isCollapsed()
      ? 34
      : Math.min(master.getHeightWidth().height + 24, window.innerHeight * 0.6);
    holder.style.height = `${h}px`;
    window.Blockly.svgResize(fws);
    fws.scroll(0, 0);
  }
  async function drawMaster(summary) {
    if (!window.Blockly || !window.pbFillMaster) return;
    if (!fws) {
      fws = window.Blockly.inject(holder, {
        theme: window.pbTheme,
        scrollbars: false,
        trashcan: false,
        zoom: { startScale: 0.8 },
        move: { drag: false, wheel: false },
      });
      fws.addChangeListener((e) => {
        if (e.type === window.Blockly.Events.CLICK && master?.isCollapsed() && e.blockId === master.id) {
          master.setCollapsed(false);
          setTimeout(fit, 0);
        } else if (e.type === window.Blockly.Events.BLOCK_CHANGE && e.element === 'collapsed')
          setTimeout(fit, 0);
      });
    }
    const open = master && !master.isCollapsed();
    fws.clear();
    const r = await window.pbFillMaster(fws, (v) =>
      window.pbApp?.status(`${v.path}: ${v.code} (worked out in code)`),
    );
    master = r.m;
    if (!master) return;
    master.setMovable(false);
    // Collapsed, the block reads as its summary line, not its first fields.
    master.toString = () => `Master block · ${summary}`;
    master.setCollapsed(!open);
    master.moveBy(4, 4);
    fit();
  }
  function draw() {
    bar.innerHTML = '';
    const profile = rows.find((r) => r.key === 'profile')?.value;
    const masterRows = at('master');
    const launch = rows.filter((r) => r.from !== 'default' && r.from !== 'master');
    const said = (list) =>
      list
        .slice(0, 3)
        .map((r) => `${r.key} ${typeof r.value === 'object' ? '…' : r.value}`)
        .join(', ') + (list.length > 3 ? ` +${list.length - 3}` : '');
    const summary = `${masterRows.length ? `${masterRows.length} set (${said(masterRows)})` : 'all defaults'}${profile ? ` · profile ${profile}` : ''}`;
    bar.hidden = !document.body.dataset.opened;
    bar.append(holder);
    if (!bar.hidden) drawMaster(summary).catch((e) => window.pbApp?.status(e.message, true));
    bar.append(
      line(
        'frame-launch',
        'This run',
        launch.length ? said(launch) : 'nothing set for this run',
        'run.configurations',
      ),
    );
    bar.hidden = !document.body.dataset.opened;
  }
  window.addEventListener('pb-opened', refresh);
  window.addEventListener('pb-settings-changed', refresh);
  refresh();
  window.pbFrame = {
    refresh,
    state: () => ({
      master: at('master').length,
      launch: rows.filter((r) => r.from !== 'default' && r.from !== 'master').length,
    }),
  };
})();
