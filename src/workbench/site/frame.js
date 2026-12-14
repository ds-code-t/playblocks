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
  function draw() {
    bar.innerHTML = '';
    const profile = rows.find((r) => r.key === 'profile')?.value;
    const master = at('master');
    const launch = rows.filter((r) => r.from !== 'default' && r.from !== 'master');
    const said = (list) =>
      list
        .slice(0, 3)
        .map((r) => `${r.key} ${typeof r.value === 'object' ? '…' : r.value}`)
        .join(', ') + (list.length > 3 ? ` +${list.length - 3}` : '');
    bar.append(
      line(
        'frame-master',
        'Master block',
        `${master.length ? `${master.length} set here (${said(master)})` : 'all defaults'}${profile ? ` · profile ${profile}` : ''}`,
        'settings.master',
      ),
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
