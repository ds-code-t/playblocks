/* PlayBlocks dashboard: a static app over index.db (SQLite in the browser via sql.js).
   The same files run locally (playblocks dashboard serve) and on GitHub Pages.
   Extra sources: ?src=<url of another index.db> (repeatable); rows are merged. */
import { costPage } from './cost.js';
import { entitiesPage } from './entities.js';
import { entityCounts, entityMarks, entityOf, entityUses, runsSharing } from './lib/dashboard/entities.js';
import { entityText } from './lib/records/moments.js';
import './lib/views/entries.js';

(() => {
  // Every view is a Lit template, rendered into its container (light DOM, so the page's
  // styles and selectors apply). Lit escapes values, so no HTML strings are built by hand.
  const { html, render: draw, nothing, styleMap } = window.pbLit;
  const params = new URLSearchParams(location.search);
  const SOURCES = ['index.db', ...params.getAll('src')];
  // The coloured strip: local and published dashboards keep one layout, each marked.
  fetch('site.json')
    .then((r) => (r.ok ? r.json() : undefined))
    .then((site) => {
      const el = document.getElementById('strip');
      if (!site || !el) return;
      el.textContent = site.label;
      el.className = `strip strip-${site.mode}`;
      el.hidden = false;
    })
    .catch(() => {});
  const $ = (s) => document.querySelector(s);
  let SQL;
  let dbs = [];
  const versions = new Map();
  const state = {
    view: ['timeline', 'services', 'trials', 'entities', 'cost'].includes(params.get('view'))
      ? params.get('view')
      : 'list',
    selected: null,
    /** What is picked on the timeline: { run, step } or { entity }. */
    pick: null,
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
    for (const { name, db, run } of dbs) {
      let st;
      try {
        st = db.prepare(sql);
      } catch {
        continue; // an older index (another source) without this table or column
      }
      st.bind(args);
      while (st.step()) out.push({ ...st.getAsObject(), _src: name, ...(run ? { _own: true } : {}) });
      st.free();
    }
    return out;
  }

  /**
   * Where a run's flip book opens, in the dashboard its index is of: at a time of the run (ms) or its
   * `failure`, with one kind of its log listed alone when that is given.
   */
  function flipBook(src, run, at, kind) {
    const ask = new URLSearchParams({
      run,
      ...(at === undefined ? {} : { at: String(at) }),
      ...(kind ? { show: kind } : {}),
    });
    const page = src === SOURCES[0] ? 'flip.html' : new URL('flip.html', new URL(src, location.href)).href;
    return `${page}?${ask}`;
  }

  // ---------- a light index: each run's own file, fetched when it is shown ----------
  // A published index keeps one light row per run; a run's steps, log lines and whole errors are
  // in `details/<run>.db` beside it, fetched when the run is opened or comes on screen.
  const light = new Set();
  const details = new Map();
  const runUrl = (src, id) =>
    new URL(`details/${id.split('/').map(encodeURIComponent).join('/')}.db`, new URL(src, location.href))
      .href;
  /** Fetch the own files of the shown runs that a light index left out; render again when they come. */
  function needRuns(rows) {
    const want = rows.filter((r) => r && light.has(r._src) && !details.has(r.id)).slice(0, 40);
    if (!want.length) return;
    for (const r of want) details.set(r.id, 'loading');
    Promise.all(
      want.map(async (r) => {
        try {
          const res = await fetch(runUrl(r._src, r.id));
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          dbs.push({
            name: r._src,
            db: new SQL.Database(new Uint8Array(await res.arrayBuffer())),
            run: r.id,
          });
          details.set(r.id, 'done');
        } catch {
          details.set(r.id, 'failed');
        }
      }),
    ).then(() => render());
  }

  /** The tables of an index that have a column. */
  const tablesWith = (db, column) =>
    db
      .exec(`SELECT m.name FROM sqlite_master m JOIN pragma_table_info(m.name) c
              WHERE m.type = 'table' AND c.name = '${column}'`)
      .flatMap((r) => r.values.map(([name]) => name));

  /**
   * What two sources both have is the first one's: the later one gives up its rows of it, so the list,
   * the counts and every other view have it once. `table` holds it by its id; the tables with `column`
   * hold what is of it.
   */
  function mergeSources(loaded, table, column) {
    const had = new Set();
    for (const { db } of loaded) {
      const ids = db.exec(`SELECT id FROM ${table}`).flatMap((r) => r.values.map(([id]) => id));
      const twice = ids.filter((id) => had.has(id));
      for (const id of ids) had.add(id);
      if (!twice.length) continue;
      db.run('CREATE TEMP TABLE twice (id TEXT PRIMARY KEY)');
      const put = db.prepare('INSERT INTO twice VALUES (?)');
      for (const id of twice) put.run([id]);
      put.free();
      db.run(`DELETE FROM ${table} WHERE id IN (SELECT id FROM twice)`);
      for (const t of tablesWith(db, column))
        if (t !== 'runs') db.run(`DELETE FROM "${t}" WHERE ${column} IN (SELECT id FROM twice)`);
      db.run('DROP TABLE twice');
    }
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
    mergeSources(loaded, 'launches', 'launch');
    mergeSources(loaded, 'runs', 'run');
    for (const d of dbs) d.db.close();
    dbs = loaded;
    entities.renew();
    details.clear();
    light.clear();
    for (const d of loaded) {
      try {
        const st = d.db.prepare("SELECT v FROM meta WHERE k = 'light'");
        if (st.step() && st.get()[0] === '1') light.add(d.name);
        st.free();
      } catch {}
    }
    message(failed.length ? `Could not load: ${failed.join(', ')}` : '');
    $('#sources').textContent =
      `${dbs.length} source${dbs.length === 1 ? '' : 's'}: ${dbs.map((d) => d.name).join(', ')}`;
  }

  function fillSelect(id, rows, label = (v) => v) {
    const sel = $(id);
    const keep = sel.value;
    const values = [...new Set(rows)].filter(Boolean).sort().reverse();
    draw(
      html`<option value="">any</option>${values.map((v) => html`<option value=${v}>${label(v)}</option>`)}`,
      sel,
    );
    sel.value = values.includes(keep) ? keep : '';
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

  // The search box reads the one-line search of `dashboard query`, from the one search module
  // (search.js, shared with Node): status:failed tag:@smoke entity:account=ACC-1 log:"retry"
  // version:playwright=1.56 since:2d -status:passed. The filter boxes are the same keys.
  function filters() {
    const f = {};
    for (const k of FILTERS) f[k] = $(`#f-${k}`).value.trim();
    const s = PbSearch.parseSearch(f.text);
    const set = { ...s.set };
    for (const k of FILTERS) if (k !== 'text' && f[k] && !set[k]) set[k] = f[k];
    return { ...f, set, not: s.not };
  }

  function where(f) {
    return PbSearch.where({ set: f.set, not: f.not });
  }

  function select() {
    const f = filters();
    const { sql, args } = where(f);
    state.runs = q(
      `SELECT r.*, (SELECT count(*) FROM errors x WHERE x.run = r.id) AS n_errors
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

  const status = (s) => html`<span class="st ${s}">${s}</span>`;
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
    if (show('entities')) for (const [run, n] of entityCounts(q, ids)) counts.set(`${run}:n_entities`, n);
    const cell = (r, k, on) => (on ? html`<td>${counts.get(`${r.id}:${k}`) ?? r[k] ?? 0}</td>` : nothing);
    const pad = (h) =>
      h > 0
        ? html`<tr class="spacer" style=${styleMap({ height: `${h}px` })}><td colspan="9"></td></tr>`
        : nothing;
    draw(
      html`<th>Started</th><th>Test</th><th>Status</th><th>Time</th>${show('steps') ? html`<th>Steps</th>` : nothing}${
        show('entities') ? html`<th>Entities</th>` : nothing
      }${show('errors') ? html`<th>Errors</th>` : nothing}${show('logs') ? html`<th>Logs</th>` : nothing}<th>Launch</th>`,
      $('#runs thead tr'),
    );
    // An empty dashboard says why: no runs at all yet, or none match.
    if (n === 0) {
      const total = q('SELECT count(*) AS n FROM runs')[0]?.n ?? 0;
      draw(
        html`<tr class="empty"><td colspan="9">${
          total
            ? 'No runs match the search.'
            : 'No runs yet. Run the tests (npx playblocks test), then build or refresh the dashboard.'
        }</td></tr>`,
        $('#runs tbody'),
      );
      return;
    }
    draw(
      html`${pad(from * ROW)}${state.runs.slice(from, to).map(
        (r) => html`<tr data-run=${r.id} class=${r.id === state.selected ? 'sel' : ''}>
          <td>${new Date(r.start_ms).toLocaleString()}</td>
          <td><div class="clip">${r.title}</div><div class="muted clip">${r.file}:${r.line}${r.retry ? ` · retry ${r.retry}` : ''}</div></td>
          <td>${status(r.status)}</td><td>${time(r.ms)}</td>${cell(r, 'n_steps', show('steps'))}${cell(r, 'n_entities', show('entities'))}${cell(r, 'n_errors', show('errors'))}${cell(r, 'n_logs', show('logs'))}
          <td class="muted clip">${r.launch}</td></tr>`,
      )}${pad((n - to) * ROW)}`,
      $('#runs tbody'),
    );
  }

  // ---------- run details: Features, Data, Artifacts, Commit ----------

  // A run named elsewhere (its parent, what it reruns) is a link when the index has it.
  function runLink(id, st) {
    const there = q('SELECT status FROM runs WHERE id = ?', [id])[0];
    return there
      ? html`<a href="#" data-run=${id} data-go="1">${id}</a>${st || there.status ? html` ${status(st || there.status)}` : nothing} `
      : html`<span title="not in this index">${id}</span> `;
  }
  // The versions a run used: to see when an error started, after an upgrade.
  function versionLine(l, appv) {
    const tools = [
      ['Node', l.node_v],
      ['Playwright', l.playwright_v],
      ['PlayBlocks', l.playblocks_v],
    ].filter(([, v]) => v);
    if (!tools.length && !appv.length) return nothing;
    const v = (who, ver) =>
      html`<a href="#" class="chip" data-version=${`${who.toLowerCase()}=${ver}`} title="Runs with this version">${who} ${ver}</a> `;
    return html`<p class="versions">${tools.map(([w, x]) => v(w, x))}${appv.map((a) => v(a.app, a.version))}</p>`;
  }

  /**
   * How much the run kept (its timeline: light, onFailure or dense), and a flag when the run of
   * this test before it kept another density and ended another way: the capture may be the
   * difference (dense reads use Chrome's time, and async stacks slow a page's scripts a little).
   */
  function densityLine(r) {
    if (!r.timeline) return nothing;
    const before = q(
      'SELECT id, status, timeline FROM runs WHERE test_id = ? AND start_ms < ? AND timeline IS NOT NULL ORDER BY start_ms DESC LIMIT 1',
      [r.test_id, r.start_ms],
    )[0];
    const differs = before && before.timeline !== r.timeline;
    return html`<p class="timeline-density">Timeline: <b>${r.timeline}</b>${
      differs && before.status !== r.status
        ? html` <span class="flag" title="Runs of different densities: the capture itself may explain the difference">⚑ the run before, ${runLink(before.id)}, kept ${before.timeline} and ${before.status}: the difference may be the capture's</span>`
        : differs
          ? html` <span class="muted">(the run before kept ${before.timeline})</span>`
          : nothing
    }</p>`;
  }

  /** What PlayBlocks itself cost the run, in a line that opens its steps, the costliest first. */
  function costLine(r) {
    const cost = q('SELECT * FROM costs WHERE run = ?', [r.id])[0];
    if (!cost) return nothing;
    const steps = q('SELECT * FROM stepcosts WHERE run = ?', [r.id]);
    return html`<pb-own-cost .cost=${{ ...cost, heap: JSON.parse(cost.heap) }}
      .steps=${steps.map((s) => ({ ...s, parts: JSON.parse(s.parts) }))}
      .stepUrl=${(st) => `${flipBook(r._src, r.id)}&step=${st}`}></pb-own-cost>`;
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
    // Another run opened: its log search starts empty.
    if (state.logRun !== r.id) {
      state.logRun = r.id;
      state.logFind = '';
    }
    needRuns([r]);
    const steps = q('SELECT * FROM steps WHERE run = ? ORDER BY idx', [r.id]);
    // A light index and the run's own file both hold its errors: the whole ones, once loaded.
    const allErrors = q('SELECT * FROM errors WHERE run = ?', [r.id]);
    const errors = allErrors.some((e) => e._own) ? allErrors.filter((e) => e._own) : allErrors;
    const ents = entityUses(q, { run: r.id });
    const logs = q('SELECT * FROM logs WHERE run = ? ORDER BY at', [r.id]);
    const calls = q('SELECT * FROM calls WHERE run = ? ORDER BY at', [r.id]);
    const files = q('SELECT * FROM attachments WHERE run = ? ORDER BY idx', [r.id]);
    const launch = q('SELECT * FROM launches WHERE id = ?', [r.launch])[0] || {};
    const appv = q('SELECT app, version FROM appversions WHERE run = ? ORDER BY at', [r.id]);
    const kids = q('SELECT id, status FROM runs WHERE rerun_of = ? OR parent = ? ORDER BY start_ms', [
      r.id,
      r.id,
    ]);
    const local = r._src === 'index.db';
    const url = (f) => `records/${r.id.split('/').map(encodeURIComponent).join('/')}/${f}`;
    const shots = files.filter((a) => a.file && String(a.type).startsWith('image/') && local);
    const entity = (e) =>
      html`<a href="#" class="chip" data-entity=${`${e.kind}=${e.id}`}>${entityText(e)}</a>`;
    const stepLine = (s) => {
      const own = ents.filter((e) => e.idx === s.idx);
      const links = s.ok
        ? nothing
        : html`<div>${shots.map((a) => html`<a href=${url(a.file)} target="_blank" class="chip">screenshot</a>`)}${own.map(entity)}</div>`;
      return html`<li class=${s.ok ? '' : 'bad'} title=${s.sid || nothing}>${s.ok ? nothing : html`<b>${s.idx === r.failed_idx ? "the test's first failure:" : 'failed'}</b> `}${s.path} <span class="muted">${time(s.ms)}</span>${
        s.err ? html`<br><span class="muted">${s.err}</span>` : nothing
      }${links}</li>`;
    };
    const shownSteps = show('steps') ? steps : steps.filter((s) => !s.ok);
    draw(
      html`<h2>${r.title_path || r.title}</h2>
      <p>${status(r.status)} ${time(r.ms)} · ${r.file}:${r.line} · retry ${r.retry}</p>
      ${(() => {
        // Conditions the test ran under (a pinned built-in profile of another version).
        const cond = q("SELECT tag FROM tags WHERE run = ? AND tag LIKE '@profile-version:%'", [r.id]);
        return cond.length
          ? html`<p class="conditions">${cond.map((c) => html`<span class="chip warn" title="ran under a pinned built-in profile of another version">${c.tag}</span> `)}</p>`
          : nothing;
      })()}
      <section data-group="features"><h3>Features</h3>
        <ul id="d-steps">${shownSteps.map(stepLine)}${show('steps') && !steps.length ? html`<li class="muted">no steps</li>` : nothing}</ul>
        ${
          show('errors')
            ? errors.map(
                // The project's possible causes in their own colour, marked as the project's.
                (e) => html`<pre>[${e.scope}] ${e.loc || ''}
${String(e.msg)
  .split('\n')
  .map((l) =>
    /^Possible cause \(project/.test(l) ? html`<span class="cause-project">${l}</span>\n` : `${l}\n`,
  )}</pre>`,
              )
            : nothing
        }
      </section>
      <section data-group="data"><h3>Data</h3>
        ${
          show('entities')
            ? html`<pb-entries id="d-entities" plain none="no entities" .time=${time} .rows=${ents.map(
                (e) => ({
                  t: e.t,
                  kind: e.kind,
                  text: entityText(e),
                  where: e.step,
                  href: flipBook(r._src, r.id, e.t, 'entities'),
                  of: `${e.kind}=${e.id}`,
                }),
              )} .beside=${(e) => html`<a href="#" class="chip" data-entity=${e.of} title=${`Every run that used ${e.of}`}>its runs</a>`}></pb-entries>`
            : nothing
        }
        ${
          calls.length
            ? html`<ul>${calls.map((c) => html`<li>${c.name} ${c.status ?? ''} <span class="muted">${time(c.ms || 0)} ${c.effect || ''}</span></li>`)}</ul>`
            : nothing
        }
        ${
          show('logs') && logs.length
            ? (
                () => {
                  // The run's own log search: a field over this run's lines only (the search above
                  // finds runs by their details).
                  const want = (state.logFind ?? '').trim().toLowerCase();
                  const shown = want ? logs.filter((l) => String(l.msg).toLowerCase().includes(want)) : logs;
                  return html`<input class="log-find" type="search" placeholder="Search this run's log"
                    .value=${state.logFind ?? ''} @input=${(e) => {
                      state.logFind = e.target.value;
                      renderDetail();
                    }}>
                  <span class="muted">${want ? `${shown.length} of ${logs.length} lines` : ''}</span>
                  <ul class="logs">${shown.map((l) => html`<li>${l.msg} <span class="muted">${l.step}</span></li>`)}</ul>`;
                }
              )()
            : nothing
        }
      </section>
      <section data-group="artifacts"><h3>Artifacts</h3>
        ${shots.map((a) => html`<a href=${url(a.file)} target="_blank"><img class="shot" alt=${a.name} src=${url(a.file)}></a>`)}
        <ul><li><a href=${flipBook(r._src, r.id)}>Flip book</a>${r.status === 'passed' ? nothing : html` · <a href=${flipBook(r._src, r.id, 'failure')}>at the failure</a>`}</li>${files
          .filter((a) => !shots.includes(a))
          .map(
            (a) =>
              html`<li>${a.file && local ? html`<a href=${url(a.file)} target="_blank">${a.name}</a>` : a.name} <span class="muted">${a.type}</span></li>`,
          )}${
          r.trace
            ? html`<li>Trace: <button type="button" data-trace=${r.trace} data-trace-run=${r.id}>Open the trace</button> <code class="copy" title="Click to copy" data-copy=${`npx playwright show-trace ${r.trace}`}>npx playwright show-trace ${r.trace}</code></li>`
            : nothing
        }</ul>
        ${!files.length && !r.trace ? html`<p class="muted">none</p>` : nothing}
      </section>
      <section data-group="commit"><h3>Commit</h3>
        <p>${
          launch.commit_sha
            ? html`<code>${launch.commit_sha.slice(0, 10)}</code> on ${launch.branch || '?'}${launch.dirty ? ' (with uncommitted changes)' : ''}`
            : html`<span class="muted">no commit recorded</span>`
        }</p>
        ${versionLine(launch, appv)}
        ${densityLine(r)}
        ${costLine(r)}
        <p class="muted links">Launch <a href="#" data-launch=${r.launch}>${r.launch}</a><br>Record ${r.id}${
          r.parent ? html`<br>Branched from ${runLink(r.parent)}` : nothing
        }${r.rerun_of ? html`<br>Rerun of ${runLink(r.rerun_of)}` : nothing}${
          kids.length ? html`<br>Reruns and branches: ${kids.map((k) => runLink(k.id, k.status))}` : nothing
        }</p>
      </section>`,
      box,
    );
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

  // What a picked item links to: a run's parent, reruns and branches, and
  // the runs that touched the same entities; an entity's runs. Each with why it is linked.
  function linksOf(pick) {
    const out = new Map();
    if (!pick) return out;
    if (pick.entity) {
      for (const u of entityUses(q, entityOf(pick.entity))) out.set(u.run, pick.entity);
      return out;
    }
    const r = q('SELECT id, parent, rerun_of FROM runs WHERE id = ?', [pick.run])[0];
    if (!r) return out;
    if (r.parent) out.set(r.parent, 'parent');
    if (r.rerun_of) out.set(r.rerun_of, 'rerun of');
    for (const k of q('SELECT id FROM runs WHERE rerun_of = ? OR parent = ?', [r.id, r.id]))
      out.set(k.id, 'rerun');
    for (const [run, entity] of runsSharing(q, r.id)) if (!out.has(run)) out.set(run, entity);
    return out;
  }

  /**
   * Where a version changes, by run (oldest first): PlayBlocks' own (the launch's) or an app's (read
   * where the app's definition says), or the density a test was kept at (its timeline). A run whose
   * version differs from the run before it is marked.
   */
  function versionMarks(runs) {
    const pb = new Map(q('SELECT id, playblocks_v FROM launches').map((l) => [l.id, l.playblocks_v]));
    const apps = new Map();
    for (const a of q('SELECT run, app, version FROM appversions ORDER BY at')) {
      const list = apps.get(a.run) ?? [];
      list.push(a);
      apps.set(a.run, list);
    }
    const out = new Map();
    let lastPb;
    const lastApp = new Map();
    const lastDensity = new Map();
    for (const r of [...runs].sort((a, b) => a.start_ms - b.start_ms)) {
      const said = [];
      // A test kept at another density than its run before: a difference may be the capture's.
      const d = lastDensity.get(r.test_id);
      if (r.timeline && d && d !== r.timeline) said.push(`timeline ${d} → ${r.timeline}`);
      if (r.timeline) lastDensity.set(r.test_id, r.timeline);
      const v = pb.get(r.launch);
      if (v) {
        if (lastPb && v !== lastPb) said.push(`PlayBlocks ${lastPb} → ${v}`);
        lastPb = v;
      }
      for (const a of apps.get(r.id) ?? []) {
        const before = lastApp.get(a.app);
        if (before && before !== a.version) said.push(`${a.app} ${before} → ${a.version}`);
        lastApp.set(a.app, a.version);
      }
      if (said.length) out.set(r.id, said.join('; '));
    }
    return out;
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
    // Rows: a header per launch, then its runs; the picked run opens into its steps (the tree:
    // launch, test, steps), each bar as wide as the time it took.
    const linked = linksOf(state.pick);
    const open = state.pick?.run;
    needRuns(runs.filter((r) => r.id === open));
    const versions = versionMarks(runs);
    const rows = [];
    for (const g of pbTimeline.launchGroups(runs)) {
      rows.push({ g });
      for (const r of g.runs) {
        rows.push({ r });
        if (r.id === open)
          for (const st of q('SELECT idx, path, start_ms, ms, ok FROM steps WHERE run = ? ORDER BY idx', [
            r.id,
          ]))
            rows.push({ step: st, r });
      }
    }
    const box = $('#timeline');
    const { from, to } = pbTimeline.visibleRows(box.scrollTop, box.clientHeight || 400, LANE, rows.length);
    const shown = rows.slice(from, to).filter((x) => x.r && !x.step);
    needRuns(shown.map((x) => x.r));
    const ids = shown.map((x) => x.r.id);
    const marks = [];
    const add = (on, sql) => {
      if (on && ids.length) marks.push(...q(sql, [...ids, now]));
    };
    if (show('entities') && ids.length)
      marks.push(...entityMarks(q, ids, now).map((x) => ({ ...x, kind: 'entity' })));
    add(
      show('logs'),
      `SELECT run, at, 'log' AS kind, msg AS label FROM logs WHERE run IN ${inList(ids)} AND at <= ?`,
    );
    add(
      show('steps'),
      `SELECT run, start_ms AS at, 'step' AS kind, path AS label FROM steps WHERE run IN ${inList(ids)} AND start_ms <= ?`,
    );
    const view = rows.slice(from, to).map((row, k) => {
      const top = `${(from + k) * LANE}px`;
      if (row.g) {
        const g = row.g;
        return html`<div class="launch-head" style=${styleMap({ top })} data-launch=${g.launch}><span class="name">${g.launch}</span>
          <span class="track"><span class="lspan" style=${styleMap({ left: pct(g.start), width: `calc(${pct(g.end)} - ${pct(g.start)})` })}></span>
          <span class="lcounts">${g.passed} passed · ${g.failed} failed${g.skipped ? ` · ${g.skipped} skipped` : ''} · ${span(g.end - g.start)}</span></span></div>`;
      }
      if (row.step) {
        const st = row.step;
        const picked = state.pick?.step === String(st.idx);
        return html`<div class="lane step-row ${picked ? 'sel' : ''}" style=${styleMap({ top })} data-run=${row.r.id} data-step=${String(st.idx)} title=${`${st.path} · ${time(st.ms)}`}><span class="name">${st.path}</span>
          <span class="track"><span class="bar ${st.ok ? 'passed' : 'failed'}" style=${styleMap({ left: pct(st.start_ms), width: `max(2px, calc(${pct(st.start_ms + st.ms)} - ${pct(st.start_ms)}))` })}></span></span></div>`;
      }
      const r = row.r;
      const why = linked.get(r.id);
      const cls = r.id === open ? 'sel' : why ? 'linked' : '';
      const finished = r.start_ms + r.ms <= now;
      const st = finished ? r.status : 'running';
      const end = Math.min(r.start_ms + r.ms, now);
      return html`<div class="lane ${cls}" style=${styleMap({ top })} data-run=${r.id}><span class="name">${r.title}${why ? html`<span class="why">${why}</span>` : nothing}</span>
        <span class="track"><span class="bar ${st}" style=${styleMap({ left: pct(r.start_ms), width: `calc(${pct(end)} - ${pct(r.start_ms)})` })}></span>${
          versions.has(r.id)
            ? html`<span class="mark version" style=${styleMap({ left: pct(r.start_ms) })} title=${versions.get(r.id)}></span>`
            : nothing
        }${marks
          .filter((x) => x.run === r.id)
          .map(
            (x) =>
              html`<span class="mark ${x.kind}" style=${styleMap({ left: pct(x.at) })} title=${x.label}></span>`,
          )}${
          show('errors') && finished && !r.ok
            ? html`<span class="mark error" style=${styleMap({ left: pct(r.start_ms + r.ms) })} title="error"></span>`
            : nothing
        }</span></div>`;
    });
    $('#tl-inner').style.height = `${rows.length * LANE}px`;
    $('#tl-inner').classList.toggle('picking', !!state.pick);
    draw(html`${view}`, $('#tl-inner'));
    $('#tl-now').style.left = `calc(14rem + (100% - 14rem) * ${state.cursor / 1000})`;
    // Axis ticks.
    draw(
      html`${[0, 0.2, 0.4, 0.6, 0.8, 1].map(
        (x) =>
          html`<span class="tick" style=${styleMap({ left: `${x * 100}%` })}>${new Date(sc.t(x)).toLocaleTimeString()}</span>`,
      )}`,
      $('#tl-axis .track'),
    );
    $('#cursor').value = String(state.cursor);
    $('#cursor-time').textContent = new Date(now).toLocaleTimeString();
    draw(
      html`At cursor: <b data-running=${running}>${running}</b> running, <b data-passed=${passed}>${passed}</b> passed, <b data-failed=${failed}>${failed}</b> failed`,
      $('#at-cursor'),
    );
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
    if (show('entities') && all.length)
      ev.push(...entityMarks(q, all, now, 30).map((x) => ({ ...x, ok: 1, kind: 'entity' })));
    if (show('errors'))
      for (const r of runs.filter((x) => !x.ok && x.start_ms + x.ms <= now))
        ev.push({ at: r.start_ms + r.ms, label: `${r.title} failed`, ok: 0, kind: 'error' });
    draw(
      html`${ev
        .sort((a, b) => b.at - a.at)
        .slice(0, 30)
        .map(
          (e) =>
            html`<li class=${e.kind}>${new Date(e.at).toLocaleTimeString()} ${e.ok ? nothing : html`<b>failed</b> `}${e.label}</li>`,
        )}`,
      $('#events'),
    );
  }

  function render() {
    document.querySelector('main').classList.toggle('timeline-on', state.view === 'timeline');
    $('#list-view').hidden = state.view !== 'list';
    $('#timeline-view').hidden = state.view !== 'timeline';
    $('#services-view').hidden = state.view !== 'services';
    $('#trials-view').hidden = state.view !== 'trials';
    $('#entities-view').hidden = state.view !== 'entities';
    $('#cost-view').hidden = state.view !== 'cost';
    // These pages are about every run: the filters and the run picked in the list are not theirs.
    const alone = ['services', 'trials', 'entities', 'cost'].includes(state.view);
    $('#filters').hidden = alone;
    if (alone) $('#detail').hidden = true;
    $('#view-list').classList.toggle('on', state.view === 'list');
    $('#view-timeline').classList.toggle('on', state.view === 'timeline');
    $('#view-services').classList.toggle('on', state.view === 'services');
    $('#view-trials').classList.toggle('on', state.view === 'trials');
    $('#view-entities').classList.toggle('on', state.view === 'entities');
    $('#view-cost').classList.toggle('on', state.view === 'cost');
    if (state.view === 'services') {
      window.pbServices?.render();
      return;
    }
    if (state.view === 'trials') {
      window.pbTrials?.render();
      return;
    }
    if (state.view === 'entities') {
      entities.render();
      return;
    }
    if (state.view === 'cost') {
      cost.render();
      return;
    }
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
  $('#view-services').addEventListener('click', () => {
    state.view = 'services';
    refresh();
  });
  $('#view-trials').addEventListener('click', () => {
    state.view = 'trials';
    refresh();
  });
  $('#view-entities').addEventListener('click', () => {
    state.view = 'entities';
    refresh();
  });
  $('#view-cost').addEventListener('click', () => {
    state.view = 'cost';
    refresh();
  });
  const cost = costPage({ root: $('#cost-view'), ask: q });
  // From the Entities page: a run opens in the list, a test filters the list by its title.
  const entities = entitiesPage({
    root: $('#entities-view'),
    ask: q,
    flipBook: (u) => flipBook(u.src, u.run, u.t, 'entities'),
    showRun(id) {
      state.view = 'list';
      state.selected = id;
      refresh();
    },
    showTest(title) {
      state.view = 'list';
      $('#f-text').value = title;
      refresh();
    },
  });
  document.addEventListener('click', async (e) => {
    const ver = e.target.closest('[data-version]');
    if (ver) {
      e.preventDefault();
      $('#f-text').value = `version:${ver.dataset.version}`;
      refresh();
      return;
    }
    const cp = e.target.closest('[data-copy]');
    if (cp) {
      try {
        await navigator.clipboard.writeText(cp.dataset.copy);
        message('Copied.');
      } catch {
        message(cp.dataset.copy);
      }
      return;
    }
    // A trace opens directly when the hub serves the dashboard; elsewhere (GitHub Pages) the
    // command is copied to run by hand.
    const tr = e.target.closest('[data-trace]');
    if (tr) {
      const cmd = `npx playwright show-trace ${tr.dataset.trace}`;
      try {
        const res = await fetch('open-trace', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ trace: tr.dataset.trace, run: tr.dataset.traceRun }),
        });
        if (!res.ok) throw new Error(String(res.status));
        message('Opening the trace…');
      } catch {
        try {
          await navigator.clipboard.writeText(cmd);
          message(`Nothing here can open it. Copied: ${cmd}`);
        } catch {
          message(`Run: ${cmd}`);
        }
      }
      return;
    }
    const lh = e.target.closest('[data-launch]');
    if (lh) {
      e.preventDefault();
      $('#f-launch').value = lh.dataset.launch;
      state.win = null;
      refresh();
      return;
    }
    const ent = e.target.closest('[data-entity]');
    // On the timeline an entity is picked: the runs that touched it light up.
    if (ent && state.view === 'timeline') {
      e.preventDefault();
      state.pick = { entity: ent.dataset.entity };
      render();
      return;
    }
    if (ent) {
      e.preventDefault();
      $('#f-entity').value = ent.dataset.entity;
      refresh();
      return;
    }
    const step = e.target.closest('[data-step]');
    if (step) {
      state.pick = { run: step.dataset.run, step: step.dataset.step };
      state.selected = step.dataset.run;
      render();
      return;
    }
    const row = e.target.closest('[data-run]');
    if (row) {
      if (row.dataset.go) e.preventDefault();
      state.selected = row.dataset.run;
      // Picking (the links lit up, the steps opened) is the timeline's; the list just selects.
      state.pick = state.view === 'timeline' ? { run: row.dataset.run } : null;
      // A linked run outside the current search is still shown.
      if (row.dataset.go && !state.runs.some((r) => r.id === row.dataset.run)) {
        $('#f-run').value = row.dataset.run;
        refresh();
        return;
      }
      render();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.pick) {
      state.pick = null;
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
