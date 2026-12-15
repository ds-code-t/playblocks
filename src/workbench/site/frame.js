/* The launch line above the canvas (GUI plan W5): what this run sets, from launch.show, opening the
   run configurations. The master block itself is the outermost block in the main canvas (app.js
   frameMaster; Dan, t223u); this run's choices are never saved to a file. */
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
    const launch = rows.filter((r) => r.from !== 'default' && r.from !== 'master');
    const said = (list) =>
      list
        .slice(0, 3)
        .map((r) => `${r.key} ${typeof r.value === 'object' ? '…' : r.value}`)
        .join(', ') + (list.length > 3 ? ` +${list.length - 3}` : '');
    bar.hidden = !document.body.dataset.opened;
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
