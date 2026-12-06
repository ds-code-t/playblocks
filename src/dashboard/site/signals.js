/* Signals and failure groups (2026-12-06): counts over the index, linked to each run's flipbook. */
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
  const rows = (sql) => {
    const st = db.prepare(sql);
    const out = [];
    while (st.step()) out.push(st.getAsObject());
    st.free();
    return out;
  };
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const link = (run, text) => `<a href="flip.html?run=${encodeURIComponent(run)}">${esc(text)}</a>`;
  $('signals').tBodies[0].innerHTML = rows(
    `SELECT s.sig, COUNT(*) AS n, COUNT(DISTINCT r.test_id) AS tests, GROUP_CONCAT(DISTINCT r.machine) AS machines,
       MAX(r.started_at) AS last, MAX(s.run) AS run, MAX(s.m) AS m
     FROM signals s JOIN runs r ON r.id = s.run GROUP BY s.sig ORDER BY n DESC`,
  )
    .map(
      (x) =>
        `<tr><td>${esc(x.sig)}</td><td>${x.n}</td><td>${x.tests}</td><td>${esc(x.machines)}</td><td>${esc(x.last)}</td><td>${link(x.run, x.m)}</td></tr>`,
    )
    .join('');
  $('groups').tBodies[0].innerHTML = rows(
    `SELECT g.sig, COUNT(DISTINCT r.test_id) AS tests, MIN(r.started_at) AS first, MAX(g.msg) AS msg, MAX(g.run) AS run
     FROM sigs g JOIN runs r ON r.id = g.run GROUP BY g.sig ORDER BY tests DESC`,
  )
    .map(
      (x) =>
        `<tr><td>sig:${esc(x.sig)}</td><td>${x.tests}</td><td>${esc(x.first)}</td><td>${esc(x.msg)}</td><td>${link(x.run, 'pictures')}</td></tr>`,
    )
    .join('');
})();
