/* The Entities page (Phase 64 polish): the business entities the tests worked with (account=ACC-1,
   order=77), the most often failing first, and for one entity everything linked to it: the tests and
   runs that used it, the steps that read or wrote it, the entities that appeared with it, the
   service calls around it and the errors of the failed runs. The same questions as the `entities`
   tool, asked of the same index in the browser. */
window.pbEntities = (() => {
  const { html, render: draw } = window.pbLit;
  const $ = (s) => document.querySelector(s);
  const q = (sql, args) => window.pbQ(sql, args);
  let open = null; // { kind, id }
  let kindFilter = '';

  function list() {
    return q(
      `SELECT e.kind AS kind, e.entity_id AS id, count(DISTINCT e.run) AS runs,
              count(DISTINCT CASE WHEN r.ok = 0 THEN e.run END) AS failed,
              count(DISTINCT r.title) AS tests, max(r.started_at) AS lastSeen
         FROM entities e JOIN runs r ON r.id = e.run
        WHERE (? = '' OR e.kind = ?)
        GROUP BY e.kind, e.entity_id ORDER BY failed DESC, runs DESC, e.kind, e.entity_id LIMIT 300`,
      [kindFilter, kindFilter],
    );
  }

  function links(kind, id) {
    const runIds = 'SELECT DISTINCT run FROM entities WHERE kind = ? AND entity_id = ?';
    const a = [kind, id];
    return {
      tests: q(
        `SELECT title, count(*) AS runs, sum(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS failed, max(started_at) AS lastSeen
           FROM runs WHERE id IN (${runIds}) GROUP BY title ORDER BY failed DESC, runs DESC`,
        a,
      ),
      runs: q(
        `SELECT id, title, status, started_at FROM runs WHERE id IN (${runIds}) ORDER BY start_ms DESC LIMIT 40`,
        a,
      ),
      steps: q(
        `SELECT coalesce(s.title, e.step) AS step, e.use AS use, count(*) AS times
           FROM entities e LEFT JOIN steps s ON s.run = e.run AND s.sid = e.step
          WHERE e.kind = ? AND e.entity_id = ? GROUP BY 1, 2 ORDER BY times DESC LIMIT 20`,
        a,
      ),
      linked: q(
        `SELECT kind, entity_id AS id, count(DISTINCT run) AS together FROM entities
          WHERE run IN (${runIds}) AND NOT (kind = ? AND entity_id = ?)
          GROUP BY kind, entity_id ORDER BY together DESC LIMIT 20`,
        [...a, ...a],
      ),
      calls: q(
        `SELECT name, count(*) AS calls, sum(CASE WHEN status >= 400 OR status = 0 THEN 1 ELSE 0 END) AS failed
           FROM calls WHERE run IN (${runIds}) GROUP BY name ORDER BY calls DESC LIMIT 20`,
        a,
      ),
      errors: q(
        `SELECT scope, msg, count(*) AS times FROM errors WHERE run IN (${runIds}) GROUP BY scope, msg ORDER BY times DESC LIMIT 10`,
        a,
      ),
    };
  }

  const chip = (kind, id, extra) =>
    html`<a href="#" class="chip" data-open-entity=${`${kind}=${id}`} @click=${(e) => {
      e.preventDefault();
      open = { kind, id };
      render();
    }}>${kind}=${id}${extra ? html` <span class="muted">${extra}</span>` : ''}</a>`;

  function card() {
    const l = links(open.kind, open.id);
    const failed = l.runs.filter((r) => r.status !== 'passed' && r.status !== 'skipped').length;
    return html`<article class="entity" data-entity-card=${`${open.kind}=${open.id}`}>
      <p><a href="#" @click=${(e) => {
        e.preventDefault();
        open = null;
        render();
      }}>← all entities</a></p>
      <h2>${open.kind}=${open.id}</h2>
      <p>${l.runs.length} recent run${l.runs.length === 1 ? '' : 's'} of ${l.tests.length} test${l.tests.length === 1 ? '' : 's'} used it; <b class=${failed ? 'bad' : ''}>${failed} failed</b>.</p>
      <p class="history">${l.runs.map(
        (r) =>
          html`<a href="#" class=${`dot ${r.status === 'passed' ? 'ok' : r.status === 'skipped' ? '' : 'bad'}`} title=${`${r.started_at}: ${r.title} ${r.status}`} @click=${(
            e,
          ) => {
            e.preventDefault();
            window.pbApp.showRun(r.id);
          }}></a>`,
      )}</p>
      <h3>Tests</h3>
      <ul>${l.tests.map(
        (t) =>
          html`<li><a href="#" data-test=${t.title} @click=${(e) => {
            e.preventDefault();
            window.pbApp.showTest(t.title);
          }}>${t.title}</a> <span class=${t.failed ? 'bad' : 'muted'}>${t.failed} of ${t.runs} failed</span></li>`,
      )}</ul>
      ${l.steps.length ? html`<h3>Steps that used it</h3><ul>${l.steps.map((s) => html`<li>${s.step} <span class="muted">(${s.use}, ${s.times}×)</span></li>`)}</ul>` : ''}
      <h3>Linked entities</h3>
      ${l.linked.length ? html`<p class="linked">${l.linked.map((x) => html`${chip(x.kind, x.id, `${x.together}×`)} `)}</p>` : html`<p class="muted">No other entity appeared in the same runs.</p>`}
      ${l.calls.length ? html`<h3>Service calls in those runs</h3><ul>${l.calls.map((c) => html`<li>${c.name} <span class=${c.failed ? 'bad' : 'muted'}>${c.calls} calls${c.failed ? `, ${c.failed} failed` : ''}</span></li>`)}</ul>` : ''}
      ${l.errors.length ? html`<h3>Errors</h3><ul>${l.errors.map((x) => html`<li><span class="muted">${x.scope}</span> ${String(x.msg).split('\n')[0]} <span class="muted">(${x.times}×)</span></li>`)}</ul>` : ''}
    </article>`;
  }

  function render() {
    const root = $('#entities-view');
    if (open) {
      draw(card(), root);
      return;
    }
    const rows = list();
    const kinds = [...new Set(q('SELECT DISTINCT kind FROM entities ORDER BY kind', []).map((r) => r.kind))];
    draw(
      html`<p><label>Kind <select @change=${(e) => {
        kindFilter = e.target.value;
        render();
      }}>
          <option value="">any</option>${kinds.map((k) => html`<option ?selected=${k === kindFilter}>${k}</option>`)}
        </select></label></p>
        ${
          rows.length
            ? html`<table class="trials entities"><thead><tr><th>entity</th><th>runs</th><th>failed</th><th>tests</th><th>last seen</th></tr></thead>
              <tbody>${rows.map((r) => html`<tr data-entity-row=${`${r.kind}=${r.id}`}><td>${chip(r.kind, r.id)}</td><td>${r.runs}</td><td class=${r.failed ? 'bad' : ''}>${r.failed}</td><td>${r.tests}</td><td>${r.lastSeen ? new Date(r.lastSeen).toLocaleString() : ''}</td></tr>`)}</tbody></table>`
            : html`<p class="muted">No entities yet. A test names what it works with: <code>entity('account', 'ACC-1')</code>, or a step that saves one.</p>`
        }`,
      root,
    );
  }

  return {
    render,
    open: (kind, id) => {
      open = { kind, id };
      render();
    },
  };
})();
