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
    /** The timeline's visible time window; null fits it to the runs. */
    win: null,
    log: params.get('log') === '1',
    live: false,
    liveTimer: 0,
    /** Event types shown in the list, the timeline, and the details. */
    show: { steps: true, errors: true, logs: true, entities: true },
  };
  for (const k of (params.get('hide') || '').split(',')) if (k in state.show) state.show[k] = false;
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
      let st;
      try {
        st = db.prepare(sql);
      } catch {
        continue; // an older index (another source) without this table or column
      }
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
         FROM runs r ${sql} ORDER BY r.start_ms DESC LIMIT 20000`,
      args,
    );
    const url = new URL(location.href);
    for (const k of FILTERS) {
      if (f[k]) url.searchParams.set(k, f[k]);
      else url.searchParams.delete(k);
    }
    url.searchParams.set('view', state.view);
    const hidden = Object.keys(state.show).filter((k) => !state.show[k]);
    if (hidden.length) url.searchParams.set('hide', hidden.join(','));
    else url.searchParams.delete('hide');
    history.replaceState(null, '', url);
  }

  const status = (s) => `<span class="st ${esc(s)}">${esc(s)}</span>`;
  const time = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);
  const span = (ms) =>
    ms >= 3_600_000
      ? `${(ms / 3_600_000).toFixed(1)} h`
      : ms >= 60_000
        ? `${(ms / 60_000).toFixed(1)} min`
        : time(Math.round(ms));
  const show = (k) => state.show[k];
  const inList = (ids) => `(${ids.map(() => '?').join(',') || 'NULL'})`;

  // ---------- list (virtualized: only the rows on screen are drawn) ----------

  const ROW = 46;
  function renderList() {
    const n = state.runs.length;
    $('#count').textContent = `${n} run${n === 1 ? '' : 's'}`;
    const box = $('#list-scroll');
    const { from, to } = pbTimeline.visibleRows(box.scrollTop, box.clientHeight || 600, ROW, n);
    const ids = state.runs.slice(from, to).map((r) => r.id);
    const counts = new Map();
    for (const [table, key] of [
      ['steps', 'n_steps'],
      ['logs', 'n_logs'],
    ]) {
      if (!show(table === 'steps' ? 'steps' : 'logs')) continue;
      for (const c of q(
        `SELECT run, count(*) AS n FROM ${table} WHERE run IN ${inList(ids)} GROUP BY run`,
        ids,
      ))
        counts.set(`${c.run}:${key}`, c.n);
    }
    const cell = (r, k, on) => (on ? `<td>${counts.get(`${r.id}:${k}`) ?? r[k] ?? 0}</td>` : '');
    const rows = state.runs.slice(from, to).map(
      (r) => `<tr data-run="${esc(r.id)}" class="${r.id === state.selected ? 'sel' : ''}">
          <td>${esc(new Date(r.start_ms).toLocaleString())}</td>
          <td><div class="clip">${esc(r.title)}</div><div class="muted clip">${esc(r.file)}:${r.line}${r.retry ? ` · retry ${r.retry}` : ''}</div></td>
          <td>${status(r.status)}</td><td>${time(r.ms)}</td>${cell(r, 'n_steps', show('steps'))}${cell(r, 'n_entities', show('entities'))}${cell(r, 'n_errors', show('errors'))}${cell(r, 'n_logs', show('logs'))}
          <td class="muted clip">${esc(r.launch)}</td></tr>`,
    );
    const pad = (h) => (h > 0 ? `<tr class="spacer" style="height:${h}px"><td colspan="9"></td></tr>` : '');
    $('#runs thead tr').innerHTML =
      `<th>Started</th><th>Test</th><th>Status</th><th>Time</th>${show('steps') ? '<th>Steps</th>' : ''}${show('entities') ? '<th>Entities</th>' : ''}${show('errors') ? '<th>Errors</th>' : ''}${show('logs') ? '<th>Logs</th>' : ''}<th>Launch</th>`;
    $('#runs tbody').innerHTML = pad(from * ROW) + rows.join('') + pad((n - to) * ROW);
  }

  // ---------- run details: Features, Data, Artifacts, Commit ----------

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
    const files = q('SELECT * FROM attachments WHERE run = ? ORDER BY idx', [r.id]);
    const launch = q('SELECT * FROM launches WHERE id = ?', [r.launch])[0] || {};
    const local = r._src === 'index.db';
    const url = (f) => `records/${r.id.split('/').map(encodeURIComponent).join('/')}/${f}`;
    const shots = files.filter((a) => a.file && String(a.type).startsWith('image/') && local);
    const entity = (e) =>
      `<a href="#" class="chip" data-entity="${esc(e.kind)}=${esc(e.entity_id)}">${esc(e.kind)}=${esc(e.entity_id)}${e.use && e.use !== 'mention' ? ` <i>${esc(e.use)}</i>` : ''}</a>`;
    const stepLine = (s) => {
      const own = ents.filter((e) => e.step === s.path);
      const links = s.ok
        ? ''
        : `${shots.map((a) => `<a href="${esc(url(a.file))}" target="_blank" class="chip">screenshot</a>`).join('')}${own.map(entity).join('')}`;
      return `<li class="${s.ok ? '' : 'bad'}"${s.sid ? ` title="${esc(s.sid)}"` : ''}>${s.ok ? '' : '<b>failed</b> '}${esc(s.path)} <span class="muted">${time(s.ms)}</span>${s.err ? `<br><span class="muted">${esc(s.err)}</span>` : ''}${links ? `<div>${links}</div>` : ''}</li>`;
    };
    box.innerHTML = `<h2>${esc(r.title_path || r.title)}</h2>
      <p>${status(r.status)} ${time(r.ms)} · ${esc(r.file)}:${r.line} · retry ${r.retry}</p>
      <section data-group="features"><h3>Features</h3>
        <ul id="d-steps">${
          show('steps')
            ? steps.map(stepLine).join('') || '<li class="muted">no steps</li>'
            : steps
                .filter((s) => !s.ok)
                .map(stepLine)
                .join('')
        }</ul>
        ${show('errors') && errors.length ? errors.map((e) => `<pre>[${esc(e.scope)}] ${esc(e.loc || '')}\n${esc(e.msg)}</pre>`).join('') : ''}
      </section>
      <section data-group="data"><h3>Data</h3>
        ${show('entities') ? `<p id="d-entities">${ents.map(entity).join(' ') || '<span class="muted">no entities</span>'}</p>` : ''}
        ${calls.length ? `<ul>${calls.map((c) => `<li>${esc(c.name)} ${esc(c.status ?? '')} <span class="muted">${time(c.ms || 0)} ${esc(c.effect || '')}</span></li>`).join('')}</ul>` : ''}
        ${show('logs') && logs.length ? `<ul class="logs">${logs.map((l) => `<li>${esc(l.msg)} <span class="muted">${esc(l.step)}</span></li>`).join('')}</ul>` : ''}
      </section>
      <section data-group="artifacts"><h3>Artifacts</h3>
        ${shots.map((a) => `<a href="${esc(url(a.file))}" target="_blank"><img class="shot" alt="${esc(a.name)}" src="${esc(url(a.file))}"></a>`).join('')}
        <ul>${files
          .filter((a) => !shots.includes(a))
          .map(
            (a) =>
              `<li>${a.file && local ? `<a href="${esc(url(a.file))}" target="_blank">${esc(a.name)}</a>` : esc(a.name)} <span class="muted">${esc(a.type)}</span></li>`,
          )
          .join(
            '',
          )}${r.trace ? `<li>Trace: <code>npx playwright show-trace ${esc(r.trace)}</code></li>` : ''}</ul>
        ${!files.length && !r.trace ? '<p class="muted">none</p>' : ''}
      </section>
      <section data-group="commit"><h3>Commit</h3>
        <p>${launch.commit_sha ? `<code>${esc(launch.commit_sha.slice(0, 10))}</code> on ${esc(launch.branch || '?')}${launch.dirty ? ' (with uncommitted changes)' : ''}` : '<span class="muted">no commit recorded</span>'}</p>
        <p class="muted">Launch <a href="#" data-launch="${esc(r.launch)}">${esc(r.launch)}</a><br>Record ${esc(r.id)}${r.parent ? `<br>Branched from ${esc(r.parent)}` : ''}${r.rerun_of ? `<br>Rerun of ${esc(r.rerun_of)}` : ''}</p>
      </section>`;
  }

  // ---------- timeline: launch lanes over a zoomable, pannable time axis ----------

  const LANE = 26;
  function fitWindow() {
    const runs = state.runs;
    if (!runs.length) return { start: Date.now() - 60_000, end: Date.now() };
    const start = Math.min(...runs.map((r) => r.start_ms));
    const end = Math.max(...runs.map((r) => r.start_ms + r.ms));
    return { start, end: Math.max(end, start + 1) };
  }
  const win = () => (state.win ??= fitWindow());
  const scaleNow = () => pbTimeline.scale(win(), state.log);

  function setLive(on) {
    state.live = on;
    $('#live').classList.toggle('on', on);
    $('#live').setAttribute('aria-pressed', String(on));
    clearInterval(state.liveTimer);
    if (!on) return;
    const tick = () => {
      const w = win();
      const width = w.end - w.start;
      state.win = { start: Date.now() - width, end: Date.now() };
      state.cursor = 1000;
      if (state.view === 'timeline') renderTimeline();
    };
    tick();
    state.liveTimer = setInterval(tick, 1000);
  }

  function renderTimeline() {
    const sc = scaleNow();
    const pct = (t) => `${(Math.min(1.02, Math.max(-0.02, sc.x(t))) * 100).toFixed(3)}%`;
    const now = sc.t(state.cursor / 1000);
    const runs = pbTimeline.newestRuns(state.runs, 5000).filter((r) => r.start_ms <= now);
    let running = 0;
    let passed = 0;
    let failed = 0;
    for (const r of runs) {
      if (r.start_ms + r.ms > now) running++;
      else if (r.ok) passed++;
      else failed++;
    }
    // Rows: a header per launch, then its runs.
    const rows = [];
    for (const g of pbTimeline.launchGroups(runs)) {
      rows.push({ g });
      for (const r of g.runs) rows.push({ r });
    }
    const box = $('#timeline');
    const { from, to } = pbTimeline.visibleRows(box.scrollTop, box.clientHeight || 400, LANE, rows.length);
    const ids = rows
      .slice(from, to)
      .filter((x) => x.r)
      .map((x) => x.r.id);
    const marks = [];
    const add = (on, sql) => {
      if (on && ids.length) marks.push(...q(sql, [...ids, now]));
    };
    add(
      show('entities'),
      `SELECT run, at, 'entity' AS kind, kind || '=' || entity_id AS label FROM entities WHERE run IN ${inList(ids)} AND at <= ?`,
    );
    add(
      show('logs'),
      `SELECT run, at, 'log' AS kind, msg AS label FROM logs WHERE run IN ${inList(ids)} AND at <= ?`,
    );
    add(
      show('steps'),
      `SELECT run, start_ms AS at, 'step' AS kind, path AS label FROM steps WHERE run IN ${inList(ids)} AND start_ms <= ?`,
    );
    const html = rows.slice(from, to).map((row, k) => {
      const top = (from + k) * LANE;
      if (row.g) {
        const g = row.g;
        return `<div class="launch-head" style="top:${top}px" data-launch="${esc(g.launch)}"><span class="name">${esc(g.launch)}</span>
          <span class="track"><span class="lspan" style="left:${pct(g.start)};width:calc(${pct(g.end)} - ${pct(g.start)})"></span>
          <span class="lcounts">${g.passed} passed · ${g.failed} failed${g.skipped ? ` · ${g.skipped} skipped` : ''} · ${span(g.end - g.start)}</span></span></div>`;
      }
      const r = row.r;
      const finished = r.start_ms + r.ms <= now;
      const st = finished ? r.status : 'running';
      const end = Math.min(r.start_ms + r.ms, now);
      const m = marks
        .filter((x) => x.run === r.id)
        .map((x) => `<span class="mark ${x.kind}" style="left:${pct(x.at)}" title="${esc(x.label)}"></span>`)
        .join('');
      const errMark =
        show('errors') && finished && !r.ok
          ? `<span class="mark error" style="left:${pct(r.start_ms + r.ms)}" title="error"></span>`
          : '';
      return `<div class="lane" style="top:${top}px" data-run="${esc(r.id)}"><span class="name">${esc(r.title)}</span>
        <span class="track"><span class="bar ${esc(st)}" style="left:${pct(r.start_ms)};width:calc(${pct(end)} - ${pct(r.start_ms)})"></span>${m}${errMark}</span></div>`;
    });
    $('#tl-inner').style.height = `${rows.length * LANE}px`;
    $('#tl-inner').innerHTML = html.join('');
    $('#tl-now').style.left = `calc(14rem + (100% - 14rem) * ${state.cursor / 1000})`;
    // Axis ticks.
    $('#tl-axis .track').innerHTML = [0, 0.2, 0.4, 0.6, 0.8, 1]
      .map(
        (x) =>
          `<span class="tick" style="left:${x * 100}%">${esc(new Date(sc.t(x)).toLocaleTimeString())}</span>`,
      )
      .join('');
    $('#cursor').value = String(state.cursor);
    $('#cursor-time').textContent = new Date(now).toLocaleTimeString();
    $('#at-cursor').innerHTML =
      `At cursor: <b data-running="${running}">${running}</b> running, <b data-passed="${passed}">${passed}</b> passed, <b data-failed="${failed}">${failed}</b> failed`;
    const all = runs.map((r) => r.id).slice(-500);
    const ev = [];
    const pick = (on, sql) => {
      if (on && all.length) ev.push(...q(sql, [...all, now]));
    };
    pick(
      show('steps'),
      `SELECT start_ms AS at, path AS label, ok, 'step' AS kind FROM steps WHERE run IN ${inList(all)} AND start_ms <= ? ORDER BY start_ms DESC LIMIT 30`,
    );
    pick(
      show('logs'),
      `SELECT at, msg AS label, 1 AS ok, 'log' AS kind FROM logs WHERE run IN ${inList(all)} AND at <= ? ORDER BY at DESC LIMIT 30`,
    );
    pick(
      show('entities'),
      `SELECT at, kind || '=' || entity_id AS label, 1 AS ok, 'entity' AS kind FROM entities WHERE run IN ${inList(all)} AND at <= ? ORDER BY at DESC LIMIT 30`,
    );
    if (show('errors'))
      for (const r of runs.filter((x) => !x.ok && x.start_ms + x.ms <= now))
        ev.push({ at: r.start_ms + r.ms, label: `${r.title} failed`, ok: 0, kind: 'error' });
    $('#events').innerHTML = ev
      .sort((a, b) => b.at - a.at)
      .slice(0, 30)
      .map(
        (e) =>
          `<li class="${e.kind}">${new Date(e.at).toLocaleTimeString()} ${e.ok ? '' : '<b>failed</b> '}${esc(e.label)}</li>`,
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
    if (!state.live) state.win = null;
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
    const lh = e.target.closest('[data-launch]');
    if (lh) {
      e.preventDefault();
      $('#f-launch').value = lh.dataset.launch;
      state.win = null;
      refresh();
      return;
    }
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
    if (state.live) setLive(false);
    renderTimeline();
  });
  for (const k of Object.keys(state.show)) {
    const box = $(`#show-${k}`);
    box.checked = state.show[k];
    box.addEventListener('change', () => {
      state.show[k] = box.checked;
      refresh();
    });
  }
  $('#log').checked = state.log;
  $('#log').addEventListener('change', () => {
    state.log = $('#log').checked;
    renderTimeline();
  });
  $('#live').addEventListener('click', () => setLive(!state.live));
  $('#fit').addEventListener('click', () => {
    setLive(false);
    state.win = null;
    state.cursor = 1000;
    renderTimeline();
  });
  $('#list-scroll').addEventListener('scroll', () => requestAnimationFrame(renderList), { passive: true });
  $('#timeline').addEventListener('scroll', () => requestAnimationFrame(renderTimeline), { passive: true });
  // Drag to pan, shift-drag to select a time range (it becomes the From/To filter), wheel or pinch to zoom.
  const trackFrac = (clientX) => {
    const r = $('#tl-axis .track').getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / Math.max(1, r.width)));
  };
  let drag = null;
  $('#timeline').addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.clientX < $('#tl-axis .track').getBoundingClientRect().left) return;
    drag = { x0: trackFrac(e.clientX), win: { ...win() }, select: e.shiftKey, moved: false };
    if (drag.select) {
      $('#tl-select').hidden = false;
      $('#tl-select').style.left = `calc(14rem + (100% - 14rem) * ${drag.x0})`;
      $('#tl-select').style.width = '0';
    }
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const x = trackFrac(e.clientX);
    if (Math.abs(x - drag.x0) > 0.003) drag.moved = true;
    if (!drag.moved) return;
    if (drag.select) {
      const [a, b] = [Math.min(drag.x0, x), Math.max(drag.x0, x)];
      $('#tl-select').style.left = `calc(14rem + (100% - 14rem) * ${a})`;
      $('#tl-select').style.width = `calc((100% - 14rem) * ${b - a})`;
      return;
    }
    if (state.live) setLive(false);
    // Under a log scale, pan by the time difference at the pointer.
    const sc = pbTimeline.scale(drag.win, state.log);
    const d = sc.t(drag.x0) - sc.t(x);
    state.win = { start: drag.win.start + d, end: drag.win.end + d };
    renderTimeline();
  });
  addEventListener('pointerup', (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    $('#tl-select').hidden = true;
    if (!d.select || !d.moved) return;
    const sc = scaleNow();
    const [a, b] = [Math.min(d.x0, trackFrac(e.clientX)), Math.max(d.x0, trackFrac(e.clientX))];
    const local = (t) => {
      const dt = new Date(t - new Date(t).getTimezoneOffset() * 60_000);
      return dt.toISOString().slice(0, 16);
    };
    $('#f-from').value = local(sc.t(a));
    $('#f-to').value = local(sc.t(b) + 60_000);
    refresh();
  });
  $('#timeline').addEventListener(
    'wheel',
    (e) => {
      if (e.clientX < $('#tl-axis .track').getBoundingClientRect().left) return;
      e.preventDefault();
      if (state.live) setLive(false);
      state.win = pbTimeline.zoom(win(), trackFrac(e.clientX), e.deltaY > 0 ? 1.25 : 0.8);
      renderTimeline();
    },
    { passive: false },
  );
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
