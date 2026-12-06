/* The admin page (2026-12-06): one page for both stores, filters that never change data, and
 * deletions proposed as a pull request on main (GitHub's own new-file page), applied by a workflow
 * once merged. Locally it gives the command instead. */
(async () => {
  const $ = (id) => document.getElementById(id);
  const site = await fetch('site.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  if (site.label) {
    $('strip').textContent = site.label;
    $('strip').className = `strip strip-${site.mode}`;
    $('strip').hidden = false;
  }
  const SQL = await initSqlJs({ locateFile: (f) => f });
  const db = new SQL.Database(new Uint8Array(await (await fetch('index.db')).arrayBuffer()));
  const rows = (sql, args = []) => {
    const st = db.prepare(sql);
    st.bind(args);
    const out = [];
    while (st.step()) out.push(st.getAsObject());
    st.free();
    return out;
  };
  const ledger = await fetch('ledger.json')
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const val = (id) => $(id).value.trim().toLowerCase();
  function draw() {
    const fi = val('f-initiator');
    const fm = val('f-machine');
    const fu = val('f-user');
    const ft = val('f-tag');
    const fn = val('f-name');
    const launches = rows(
      `SELECT l.id, l.name, l.started_at, l.initiator, l.user, l.status, l.interrupted,
         (SELECT COUNT(*) FROM runs r WHERE r.launch = l.id) AS n,
         (SELECT GROUP_CONCAT(DISTINCT r.machine) FROM runs r WHERE r.launch = l.id) AS machines,
         (SELECT GROUP_CONCAT(DISTINCT t.tag) FROM tags t JOIN runs r ON r.id = t.run WHERE r.launch = l.id) AS tags
       FROM launches l ORDER BY l.started_at DESC`,
    ).filter(
      (l) =>
        (!fi || `${l.initiator} ${l.user}`.toLowerCase().includes(fi)) &&
        (!fm ||
          String(l.machines ?? '')
            .toLowerCase()
            .includes(fm)) &&
        (!fu ||
          String(l.user ?? '')
            .toLowerCase()
            .includes(fu)) &&
        (!ft ||
          String(l.tags ?? '')
            .toLowerCase()
            .includes(ft)) &&
        (!fn ||
          String(l.name ?? '')
            .toLowerCase()
            .includes(fn)),
    );
    $('launches').tBodies[0].innerHTML = launches
      .map(
        (l) =>
          `<tr><td><input type="checkbox" data-launch="${esc(l.id)}"></td><td>${esc(l.id)}</td><td>${esc(l.name)}</td><td>${esc(l.started_at)}</td><td>${esc(l.initiator)}</td><td>${esc(l.user)}</td><td>${esc(l.interrupted ? 'interrupted' : l.status)}</td><td>${esc(l.n)}</td></tr>`,
      )
      .join('');
    const entries = ledger
      .filter(
        (e) =>
          (!fi || `${e.initiator?.host} ${e.initiator?.user}`.toLowerCase().includes(fi)) &&
          (!fm ||
            String(e.machine?.name ?? '')
              .toLowerCase()
              .includes(fm)) &&
          (!fu ||
            String(e.initiator?.user ?? '')
              .toLowerCase()
              .includes(fu)) &&
          (!fn ||
            String(e.launchName ?? '')
              .toLowerCase()
              .includes(fn)),
      )
      .reverse();
    $('ledger').tBodies[0].innerHTML = entries
      .map(
        (e) =>
          `<tr><td><input type="checkbox" data-entry="${esc(e.id)}"></td><td>${esc(e.at)}</td><td>${esc(e.key)}</td><td>${esc(e.text)}${e.interrupted ? ' (interrupted run)' : ''}</td><td>${esc(e.initiator?.host)} ${esc(e.initiator?.user)}</td><td>${esc(e.machine?.name)}</td><td>${esc(e.launchName)}</td></tr>`,
      )
      .join('');
  }
  for (const id of ['f-initiator', 'f-machine', 'f-user', 'f-tag', 'f-name'])
    $(id).addEventListener('input', draw);
  draw();
  $('request').addEventListener('click', () => {
    const req = {
      reason: $('reason').value || undefined,
      launches: [...document.querySelectorAll('[data-launch]:checked')].map((x) => x.dataset.launch),
      entries: [...document.querySelectorAll('[data-entry]:checked')].map((x) => x.dataset.entry),
      clear: [$('clear-dashboard').checked && 'dashboard', $('clear-ledger').checked && 'ledger'].filter(
        Boolean,
      ),
    };
    const body = JSON.stringify(req, null, 2);
    const out = $('out');
    out.hidden = false;
    if (site.repo) {
      const name = `pb_settings/deletions/${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const url = `https://github.com/${site.repo}/new/main?filename=${encodeURIComponent(name)}&value=${encodeURIComponent(body)}`;
      out.innerHTML = `Opening GitHub to propose this as a pull request. <a href="${esc(url)}" target="_blank" rel="noopener">Open it again</a>\n${esc(body)}`;
      window.open(url, '_blank', 'noopener');
    } else {
      const args = [
        req.launches.length ? `--launches ${req.launches.join(',')}` : '',
        req.entries.length ? `--entries ${req.entries.join(',')}` : '',
        req.clear.length ? `--clear ${req.clear.join(',')}` : '',
        req.reason ? `--reason "${req.reason.replace(/"/g, "'")}"` : '',
      ]
        .filter(Boolean)
        .join(' ');
      out.textContent = `This dashboard is local. Write the request into the project, then commit it through a pull request:\n  npx playblocks admin request ${args}\n\n${body}`;
    }
  });
})();
