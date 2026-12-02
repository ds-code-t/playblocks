/* PlayBlocks dashboard: a static app over index.db (SQLite in the browser via sql.js).
   The same files run locally (playblocks dashboard serve) and on GitHub Pages.
   Extra sources: ?src=<url of another index.db> (repeatable); rows are merged. */
(() => {
  const params = new URLSearchParams(location.search);
  const SOURCES = ['index.db', ...params.getAll('src')];
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  let SQL;
  let dbs = [];
  const versions = new Map();
  const state = {
    view: params.get('view') === 'timeline' ? 'timeline' : 'list',
    selected: null,
    runs: [],
    cursor: 1000,
    timer: 0,
  };
  const FILTERS = [
    'text',
    'status',
    'tag',
    'entity',
    'scope',
    'error',
    'launch',
    'commit',
    'run',
    'from',
    'to',
  ];

  function message(text) {
    $('#message').textContent = text || '';
  }

  /** Rows from every loaded source, each tagged with its source. */
  function q(sql, args = []) {
    const out = [];
    for (const { name, db } of dbs) {
      const st = db.prepare(sql);
      st.bind(args);
      while (st.step()) out.push({ ...st.getAsObject(), _src: name });
      st.free();
    }
    return out;
  }

  async function load() {
    SQL = SQL || (await initSqlJs({ locateFile: (f) => f }));
    const loaded = [];
    const failed = [];
    for (const src of SOURCES) {
      try {
        const r = await fetch(src, { cache: 'no-store' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        versions.set(src, r.headers.get('etag') || r.headers.get('last-modified') || '');
        loaded.push({ name: src, db: new SQL.Database(new Uint8Array(await r.arrayBuffer())) });
      } catch (e) {
        failed.push(`${src} (${e.message})`);
      }
    }
    for (const d of dbs) d.db.close();
    dbs = loaded;
    message(failed.length ? `Could not load: ${failed.join(', ')}` : '');
    $('#sources').textContent =
      `${dbs.length} source${dbs.length === 1 ? '' : 's'}: ${dbs.map((d) => d.name).join(', ')}`;
  }

  function fillSelect(id, rows, label = (v) => v) {
    const sel = $(id);
    const keep = sel.value;
    const values = [...new Set(rows)].filter(Boolean).sort().reverse();
    sel.innerHTML =
      '<option value="">any</option>' +
      values.map((v) => `<option value="${esc(v)}">${esc(label(v))}</option>`).join('');
    if (values.includes(keep)) sel.value = keep;
  }

  function options() {
    fillSelect(
      '#f-tag',
      q('SELECT DISTINCT tag FROM tags').map((r) => r.tag),
    );
    fillSelect(
      '#f-launch',
      q('SELECT id FROM launches').map((r) => r.id),
    );
    fillSelect(
      '#f-commit',
      q('SELECT DISTINCT commit_sha FROM launches WHERE commit_sha IS NOT NULL').map((r) => r.commit_sha),
      (v) => v.slice(0, 10),
    );
  }

  function filters() {
    const f = {};
    for (const k of FILTERS) f[k] = $(`#f-${k}`).value.trim();
    return f;
  }

  function where(f) {
    const w = [];
    const a = [];
    if (f.text) {
      w.push('(r.title LIKE ? OR r.file LIKE ? OR r.title_path LIKE ?)');
      a.push(`%${f.text}%`, `%${f.text}%`, `%${f.text}%`);
    }
    if (f.status === 'failed') w.push("r.status IN ('failed','timedOut','interrupted')");
    else if (f.status) {
      w.push('r.status = ?');
      a.push(f.status);
    }
    if (f.tag) {
      w.push('r.id IN (SELECT run FROM tags WHERE tag = ?)');
      a.push(f.tag);
    }
    if (f.entity) {
      const [k, id] = f.entity.includes('=') ? f.entity.split('=') : ['', f.entity];
      w.push(
        k
          ? 'r.id IN (SELECT run FROM entities WHERE kind = ? AND entity_id = ?)'
          : 'r.id IN (SELECT run FROM entities WHERE entity_id = ?)',
      );
      a.push(...(k ? [k.trim(), id.trim()] : [id.trim()]));
    }
    if (f.scope || f.error) {
      w.push("r.id IN (SELECT run FROM errors WHERE (? = '' OR scope = ?) AND msg LIKE ?)");
      a.push(f.scope, f.scope, `%${f.error}%`);
    }
    if (f.launch) {
      w.push('r.launch = ?');
      a.push(f.launch);
    }
    if (f.commit) {
      w.push('r.launch IN (SELECT id FROM launches WHERE commit_sha = ?)');
      a.push(f.commit);
    }
    if (f.run) {
      w.push('r.id LIKE ?');
      a.push(`%${f.run}%`);
    }
    if (f.from) {
      w.push('r.start_ms >= ?');
      a.push(Date.parse(f.from));
    }
    if (f.to) {
      w.push('r.start_ms <= ?');
      a.push(Date.parse(f.to));
    }
    return { sql: w.length ? `WHERE ${w.join(' AND ')}` : '', args: a };
  }

  function select() {
    const f = filters();
    const { sql, args } = where(f);
    state.runs = q(
      `SELECT r.*, (SELECT count(*) FROM entities e WHERE e.run = r.id) AS n_entities,
              (SELECT count(*) FROM errors x WHERE x.run = r.id) AS n_errors
         FROM runs r ${sql} ORDER BY r.start_ms DESC LIMIT 500`,
      args,
    );
    const url = new URL(location.href);
    for (const k of FILTERS) {
      if (f[k]) url.searchParams.set(k, f[k]);
      else url.searchParams.delete(k);
    }
    url.searchParams.set('view', state.view);
    history.replaceState(null, '', url);
  }

  const status = (s) => `<span class="st ${esc(s)}">${esc(s)}</span>`;
  const time = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);

  function renderList() {
    $('#count').textContent = `${state.runs.length} run${state.runs.length === 1 ? '' : 's'}`;
    $('#runs tbody').innerHTML = state.runs
      .map(
        (r) => `<tr data-run="${esc(r.id)}" class="${r.id === state.selected ? 'sel' : ''}">
          <td>${esc(new Date(r.start_ms).toLocaleString())}</td>
          <td>${esc(r.title)}<div class="muted">${esc(r.file)}:${r.line}${r.retry ? ` · retry ${r.retry}` : ''}</div></td>
          <td>${status(r.status)}</td><td>${time(r.ms)}</td><td>${r.n_entities}</td><td>${r.n_errors}</td>
          <td class="muted">${esc(r.launch)}</td></tr>`,
      )
      .join('');
  }

  function renderDetail() {
    const box = $('#detail');
    const r =
      state.runs.find((x) => x.id === state.selected) ||
      q('SELECT * FROM runs WHERE id = ?', [state.selected])[0];
    if (!r) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const steps = q('SELECT * FROM steps WHERE run = ? ORDER BY idx', [r.id]);
    const errors = q('SELECT * FROM errors WHERE run = ?', [r.id]);
    const ents = q('SELECT * FROM entities WHERE run = ? ORDER BY at', [r.id]);
    const logs = q('SELECT * FROM logs WHERE run = ? ORDER BY at', [r.id]);
    const calls = q('SELECT * FROM calls WHERE run = ? ORDER BY at', [r.id]);
    const launch = q('SELECT * FROM launches WHERE id = ?', [r.launch])[0] || {};
    box.innerHTML = `<h2>${esc(r.title_path || r.title)}</h2>
      <p>${status(r.status)} ${time(r.ms)} · ${esc(r.file)}:${r.line} · retry ${r.retry}</p>
      <p class="muted">Record ${esc(r.id)}<br>Launch ${esc(r.launch)}${launch.commit_sha ? ` · commit ${esc(launch.commit_sha.slice(0, 10))}${launch.dirty ? ' (with changes)' : ''}` : ''}
      ${r.parent ? `<br>Branched from ${esc(r.parent)}` : ''}${r.rerun_of ? `<br>Rerun of ${esc(r.rerun_of)}` : ''}${r.trace ? `<br>Trace: npx playwright show-trace ${esc(r.trace)}` : ''}</p>
      <h3>Steps</h3><ul id="d-steps">${steps.map((s) => `<li>${s.ok ? '' : '<b>failed</b> '}${esc(s.path)} <span class="muted">${time(s.ms)}</span>${s.err ? `<br><span class="muted">${esc(s.err)}</span>` : ''}</li>`).join('') || '<li class="muted">none</li>'}</ul>
      ${errors.length ? `<h3>Errors</h3>${errors.map((e) => `<pre>[${esc(e.scope)}] ${esc(e.loc || '')}\n${esc(e.msg)}</pre>`).join('')}` : ''}
      <h3>Entities</h3><ul id="d-entities">${ents.map((e) => `<li><a href="#" data-entity="${esc(e.kind)}=${esc(e.entity_id)}">${esc(e.kind)}=${esc(e.entity_id)}</a> <span class="muted">${esc(e.step)}</span></li>`).join('') || '<li class="muted">none</li>'}</ul>
      ${calls.length ? `<h3>Calls</h3><ul>${calls.map((c) => `<li>${esc(c.name)} ${esc(c.status ?? '')} <span class="muted">${time(c.ms || 0)} ${esc(c.effect || '')}</span></li>`).join('')}</ul>` : ''}
      ${logs.length ? `<h3>Logs</h3><ul>${logs.map((l) => `<li>${esc(l.msg)} <span class="muted">${esc(l.step)}</span></li>`).join('')}</ul>` : ''}`;
  }

  // ---------- timeline ----------

  function span() {
    const runs = state.runs;
    if (!runs.length) return { start: 0, end: 1 };
    const start = Math.min(...runs.map((r) => r.start_ms));
    const end = Math.max(...runs.map((r) => r.start_ms + r.ms));
    return { start, end: Math.max(end, start + 1) };
  }

  function renderTimeline() {
    const { start, end } = span();
    const total = end - start;
    const now = start + (total * state.cursor) / 1000;
    const pct = (t) => `${(((t - start) / total) * 100).toFixed(3)}%`;
    const runs = pbTimeline.newestRuns(state.runs, 200);
    const ids = runs.map((r) => r.id);
    const marks = ids.length
      ? q(
          `SELECT run, at, 'entity' AS kind, kind || '=' || entity_id AS label FROM entities WHERE run IN (${ids.map(() => '?').join(',')})`,
          ids,
        )
      : [];
    let running = 0;
    let passed = 0;
    let failed = 0;
    const lanes = runs.map((r) => {
      if (r.start_ms > now) return '';
      const finished = r.start_ms + r.ms <= now;
      const st = finished ? r.status : 'running';
      if (!finished) running++;
      else if (r.ok) passed++;
      else failed++;
      const w = Math.min(r.start_ms + r.ms, now) - r.start_ms;
      const m = marks
        .filter((x) => x.run === r.id && x.at <= now)
        .map((x) => `<span class="mark ${x.kind}" style="left:${pct(x.at)}" title="${esc(x.label)}"></span>`)
        .join('');
      const errMark =
        finished && !r.ok
          ? `<span class="mark error" style="left:${pct(r.start_ms + r.ms)}" title="error"></span>`
          : '';
      return `<div class="lane" data-run="${esc(r.id)}"><span class="name">${esc(r.title)}</span>
        <span class="track"><span class="bar ${esc(st)}" style="left:${pct(r.start_ms)};width:${((w / total) * 100).toFixed(3)}%"></span>${m}${errMark}</span></div>`;
    });
    $('#timeline').innerHTML =
      lanes.join('') +
      `<span class="now" style="left:calc(14rem + (100% - 14rem) * ${state.cursor / 1000})"></span>`;
    $('#cursor').value = String(state.cursor);
    $('#cursor-time').textContent = new Date(now).toLocaleTimeString();
    $('#at-cursor').innerHTML =
      `At cursor: <b data-running="${running}">${running}</b> running, <b data-passed="${passed}">${passed}</b> passed, <b data-failed="${failed}">${failed}</b> failed`;
    const ev = ids.length
      ? q(
          `SELECT s.run, s.start_ms AS at, s.path AS label, s.ok FROM steps s WHERE s.run IN (${ids.map(() => '?').join(',')}) AND s.start_ms <= ? ORDER BY s.start_ms DESC LIMIT 30`,
          [...ids, now],
        )
      : [];
    $('#events').innerHTML = ev
      .map(
        (e) =>
          `<li>${new Date(e.at).toLocaleTimeString()} ${e.ok ? '' : '<b>failed</b> '}${esc(e.label)}</li>`,
      )
      .join('');
  }

  function render() {
    $('#list-view').hidden = state.view !== 'list';
    $('#timeline-view').hidden = state.view !== 'timeline';
    $('#view-list').classList.toggle('on', state.view === 'list');
    $('#view-timeline').classList.toggle('on', state.view === 'timeline');
    if (state.view === 'list') renderList();
    else renderTimeline();
    renderDetail();
  }

  function refresh() {
    select();
    render();
  }

  // ---------- events ----------

  for (const k of FILTERS) {
    const el = $(`#f-${k}`);
    if (params.get(k)) el.value = params.get(k);
    el.addEventListener('input', refresh);
  }
  $('#f-clear').addEventListener('click', () => {
    for (const k of FILTERS) $(`#f-${k}`).value = '';
    refresh();
  });
  $('#view-list').addEventListener('click', () => {
    state.view = 'list';
    refresh();
  });
  $('#view-timeline').addEventListener('click', () => {
    state.view = 'timeline';
    refresh();
  });
  document.addEventListener('click', (e) => {
    const ent = e.target.closest('[data-entity]');
    if (ent) {
      e.preventDefault();
      $('#f-entity').value = ent.dataset.entity;
      refresh();
      return;
    }
    const row = e.target.closest('[data-run]');
    if (row) {
      state.selected = row.dataset.run;
      render();
    }
  });
  $('#cursor').addEventListener('input', (e) => {
    state.cursor = Number(e.target.value);
    renderTimeline();
  });
  $('#play').addEventListener('click', () => {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = 0;
      $('#play').textContent = 'Play';
      return;
    }
    if (state.cursor >= 1000) state.cursor = 0;
    $('#play').textContent = 'Pause';
    state.timer = setInterval(() => {
      state.cursor = Math.min(1000, state.cursor + 10);
      renderTimeline();
      if (state.cursor >= 1000) $('#play').click();
    }, 50);
  });

  /** Live refresh: reload sources when an index changes. */
  async function poll() {
    for (const src of SOURCES) {
      try {
        const r = await fetch(src, { method: 'HEAD', cache: 'no-store' });
        const v = r.headers.get('etag') || r.headers.get('last-modified') || '';
        if (v && v !== versions.get(src)) {
          await load();
          options();
          refresh();
          return;
        }
      } catch {}
    }
  }

  /** Served by the local hub: reload when it announces new records. Hosted statically: poll. */
  function live() {
    const polling = () => {
      document.body.dataset.live = 'poll';
      setInterval(poll, Number(params.get('poll') || 3000));
    };
    if (!location.pathname.startsWith('/dashboard/') || !('EventSource' in window)) return polling();
    const es = new EventSource('/events?topics=records');
    es.onopen = () => {
      document.body.dataset.live = 'stream';
    };
    es.onmessage = async (m) => {
      if (JSON.parse(m.data).type !== 'records.changed') return;
      await load();
      options();
      refresh();
    };
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) polling();
    };
  }

  load()
    .then(() => {
      options();
      for (const k of FILTERS) if (params.get(k)) $(`#f-${k}`).value = params.get(k);
      refresh();
      document.body.dataset.ready = '1';
      live();
    })
    .catch((e) => message(`Dashboard failed to start: ${e.message}`));
})();
