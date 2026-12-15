/* The Explorer's modes, one kind of thing each (Dan, 2026-12-15): Tests (the test files and their
   suites), Flows, Types (element types), Data (every data file as one tree by key, values edited in
   place), Definitions (defs.js fills it, W6) and Files (the project folder). One filter box narrows the mode that shows. Each tree is a
   WAI-ARIA tree: arrow keys move, Right opens, Left closes, Enter opens or edits. */
(() => {
  const $ = (s) => document.querySelector(s);
  const call = (op, args) => window.pbApi.call(op, args).then((r) => r);
  const app = () => window.pbApp;
  const status = (m, bad) => app()?.status(m, bad);
  const mode = () => window.pbShell?.state().explorerMode ?? 'tests';

  // ---- one tree row ----
  function row({ label, detail, level, expandable, path, kind, title }) {
    const li = document.createElement('li');
    li.setAttribute('role', 'treeitem');
    li.setAttribute('aria-level', String(level));
    li.tabIndex = -1;
    if (expandable) li.setAttribute('aria-expanded', 'false');
    li.dataset.path = JSON.stringify(path);
    if (kind) li.dataset.kind = kind;
    li.title = title ?? label;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = label;
    li.append(name);
    if (detail !== undefined) {
      const d = document.createElement('span');
      d.className = 'detail';
      d.textContent = detail;
      li.append(d);
    }
    return li;
  }
  const pathOf = (li) => JSON.parse(li.dataset.path);
  /** Rows below li that belong to it (a deeper level, until the next row at li's level or above). */
  function childrenOf(li) {
    const lv = Number(li.getAttribute('aria-level'));
    const out = [];
    for (
      let n = li.nextElementSibling;
      n && Number(n.getAttribute('aria-level')) > lv;
      n = n.nextElementSibling
    )
      out.push(n);
    return out;
  }
  function collapse(li) {
    for (const c of childrenOf(li)) c.remove();
    li.setAttribute('aria-expanded', 'false');
  }
  function treeKeys(tree, onOpen) {
    tree.addEventListener('keydown', (e) => {
      const li = e.target.closest('[role=treeitem]');
      if (!li || e.target !== li) return;
      const rows = [...tree.querySelectorAll('[role=treeitem]')].filter((r) => !r.hidden);
      const k = rows.indexOf(li);
      const go = (r) => {
        if (!r) return;
        for (const x of rows) x.tabIndex = -1;
        r.tabIndex = 0;
        r.focus();
        e.preventDefault();
      };
      if (e.key === 'ArrowDown') go(rows[k + 1]);
      else if (e.key === 'ArrowUp') go(rows[k - 1]);
      else if (e.key === 'Home') go(rows[0]);
      else if (e.key === 'End') go(rows.at(-1));
      else if (e.key === 'ArrowRight' && li.getAttribute('aria-expanded') === 'false') {
        e.preventDefault();
        onOpen(li);
      } else if (e.key === 'ArrowLeft') {
        if (li.getAttribute('aria-expanded') === 'true') {
          e.preventDefault();
          collapse(li);
        } else {
          const lv = Number(li.getAttribute('aria-level'));
          go(
            rows
              .slice(0, k)
              .reverse()
              .find((r) => Number(r.getAttribute('aria-level')) < lv),
          );
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onOpen(li, true);
      }
    });
  }

  // ---- Flows mode (the Tests and Types lists are drawn by app.js) ----
  let files = null;
  async function projectFiles(fresh = false) {
    if (!files || fresh) files = (await call('project.files'))[0];
    return files;
  }
  const flat = (nodes, out = []) => {
    for (const n of nodes) n.kind === 'folder' ? flat(n.children ?? [], out) : out.push(n);
    return out;
  };
  async function listFlows() {
    const ul = $('#flow-list');
    if (!ul) return;
    const flows = flat((await projectFiles(true)).tree).filter((f) => f.kind === 'flow');
    ul.innerHTML = '';
    for (const f of flows) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = '#';
      a.dataset.file = f.path;
      a.title = f.path;
      a.textContent = window.pbShortName ? window.pbShortName(f.path) : f.name;
      li.append(a);
      ul.append(li);
    }
    if (!flows.length) ul.innerHTML = '<li class="muted">No flows yet (flows/)</li>';
  }
  $('#flow-list')?.addEventListener('click', (e) => {
    const a = e.target.closest('[data-file]');
    if (!a) return;
    e.preventDefault();
    app()
      .open(a.dataset.file)
      .catch((err) => status(err.message, true));
  });

  // ---- Data mode: every data file as one tree by key; values edited in place ----
  const dataTree = () => $('#explorer-data');
  let dataRootName = 'data';
  async function drawData() {
    const t = dataTree();
    t.innerHTML = '';
    const ul = document.createElement('ul');
    ul.setAttribute('role', 'group');
    ul.className = 'tree';
    t.append(ul);
    const [top] = await call('data.tree', {});
    dataRootName = top.root;
    for (const p of top.parts)
      ul.append(
        row({
          label: p.name,
          detail: p.kind === 'value' ? p.preview : p.kind,
          level: 1,
          expandable: p.kind !== 'value',
          path: [p.name],
          kind: p.kind,
        }),
      );
    if (!top.parts.length) ul.innerHTML = `<li class="muted">No data files under ${dataRootName}/ yet</li>`;
    const first = ul.querySelector('[role=treeitem]');
    if (first) first.tabIndex = 0;
  }
  async function expandData(li) {
    if (li.getAttribute('aria-expanded') !== 'false') return;
    const path = pathOf(li);
    const [r] = await call('data.tree', { path: path.join('/') });
    const lv = Number(li.getAttribute('aria-level')) + 1;
    let at = li;
    for (const p of r.parts) {
      const leaf = p.kind === 'value';
      const n = row({
        label: p.name,
        detail: leaf ? p.preview : p.kind === 'list' ? `list` : '',
        level: lv,
        expandable: !leaf,
        path: [...path, p.name],
        kind: p.kind,
        title: [...path, p.name].join('.'),
      });
      at.after(n);
      at = n;
    }
    li.setAttribute('aria-expanded', 'true');
  }
  /** Edit one value in place: Enter saves with keys.write (comments and layout kept), Esc leaves it. */
  function editValue(li) {
    const path = pathOf(li);
    if (path.some((s) => s.includes('.'))) {
      status('A key with a dot in its name is changed in its file (Files mode)', true);
      return;
    }
    const d = li.querySelector('.detail');
    const input = document.createElement('input');
    input.className = 'cell';
    input.value = d?.textContent ?? '';
    input.setAttribute('aria-label', `Value of ${path.join('.')}`);
    d?.replaceWith(input);
    input.focus();
    input.select();
    const done = async (save) => {
      if (!input.isConnected) return;
      const text = input.value;
      const span = document.createElement('span');
      span.className = 'detail';
      span.textContent = save ? text : (d?.textContent ?? '');
      input.replaceWith(span);
      li.focus();
      if (!save || text === d?.textContent) return;
      let value;
      try {
        value = JSON.parse(text);
      } catch {
        value = text;
      }
      try {
        await call('keys.write', { path: path.join('.'), value });
        span.textContent = JSON.stringify(value);
        status(`Saved ${path.join('.')}`);
      } catch (err) {
        span.textContent = d?.textContent ?? '';
        status(err.message, true);
      }
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') done(true);
      if (e.key === 'Escape') done(false);
    });
    input.addEventListener('blur', () => done(true));
  }
  function openData(li, viaKey) {
    if (li.dataset.kind === 'value') editValue(li);
    else if (li.getAttribute('aria-expanded') === 'true' && !viaKey) collapse(li);
    else expandData(li).catch((err) => status(err.message, true));
  }

  // ---- Files mode: the project folder ----
  const filesTree = () => $('#explorer-files');
  function nodeAt(path) {
    let nodes = files.tree;
    let n;
    for (const seg of path) {
      n = nodes.find((x) => x.name === seg);
      nodes = n?.children ?? [];
    }
    return n;
  }
  async function drawFiles() {
    await projectFiles(true);
    const t = filesTree();
    t.innerHTML = '';
    const ul = document.createElement('ul');
    ul.setAttribute('role', 'group');
    ul.className = 'tree';
    t.append(ul);
    for (const n of files.tree)
      ul.append(
        row({
          label: n.name,
          detail: n.kind === 'folder' ? '' : n.kind,
          level: 1,
          expandable: n.kind === 'folder',
          path: [n.name],
          kind: n.kind,
          title: n.path,
        }),
      );
    const first = ul.querySelector('[role=treeitem]');
    if (first) first.tabIndex = 0;
  }
  function expandFolder(li) {
    const n = nodeAt(pathOf(li));
    const lv = Number(li.getAttribute('aria-level')) + 1;
    let at = li;
    for (const c of n?.children ?? []) {
      const r = row({
        label: c.name,
        detail: c.kind === 'folder' ? '' : c.kind,
        level: lv,
        expandable: c.kind === 'folder',
        path: [...pathOf(li), c.name],
        kind: c.kind,
        title: c.path,
      });
      at.after(r);
      at = r;
    }
    li.setAttribute('aria-expanded', 'true');
  }
  async function openFile(path) {
    const n = nodeAt(path);
    if (!n) return;
    if (n.kind === 'test' || n.kind === 'flow' || n.kind === 'call') return app().open(n.path);
    // Any other file: its text in a panel over the canvas, like a definition (Q27: never a modal);
    // tests and flows open as blocks.
    const [f] = await call('project.file', { path: n.path });
    let panel = $('#file-editor');
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'file-editor';
      panel.className = 'side-editor';
      panel.setAttribute('aria-label', 'File editor');
      panel.innerHTML =
        '<header class="def-head"><strong></strong><span class="spacer"></span><span class="muted" role="status"></span><button type="button" data-act="save">Save</button><button type="button" data-act="close">Close</button></header><p class="warn" hidden></p><textarea spellcheck="false"></textarea>';
      $('main')?.append(panel);
    }
    panel.hidden = false;
    const ta = panel.querySelector('textarea');
    panel.querySelector('strong').textContent = n.path;
    ta.value = f.text;
    ta.setAttribute('aria-label', n.path);
    const warn = panel.querySelector('.warn');
    warn.hidden = !f.error;
    warn.textContent = f.error ?? '';
    const note = panel.querySelector('[role=status]');
    note.textContent = '';
    panel.onclick = async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close') panel.hidden = true;
      if (act !== 'save' || ta.value === f.text) return;
      try {
        await call('project.save', { path: n.path, text: ta.value });
        f.text = ta.value;
        note.textContent = 'Saved';
        status(`Saved ${n.path}`);
      } catch (err) {
        note.textContent = err.message;
        status(err.message, true);
      }
    };
    panel.onkeydown = (e) => {
      if (e.key === 'Escape') panel.hidden = true;
    };
    ta.focus();
  }
  function openFiles(li, viaKey) {
    if (li.dataset.kind !== 'folder') return openFile(pathOf(li)).catch((err) => status(err.message, true));
    if (li.getAttribute('aria-expanded') === 'true' && !viaKey) collapse(li);
    else expandFolder(li);
  }

  // ---- wiring ----
  const onOpen = { data: openData, files: openFiles };
  for (const [m, el] of [
    ['data', dataTree()],
    ['files', filesTree()],
  ]) {
    if (!el) continue;
    treeKeys(el, (li, enter) => onOpen[m](li, !enter));
    el.addEventListener('click', (e) => {
      const li = e.target.closest('[role=treeitem]');
      if (!li || e.target.closest('input')) return;
      for (const r of el.querySelectorAll('[role=treeitem]')) r.tabIndex = -1;
      li.tabIndex = 0;
      onOpen[m](li, false);
    });
  }
  // The filter narrows what the shown mode lists, by any part of the name (Q7: nothing hides unless typed).
  function filter() {
    const q = ($('#explorer-filter')?.value || '').toLowerCase().trim();
    const scope = mode() === 'tests' ? $('#files') : $(`#explorer [data-mode="${mode()}"]:not([role=tab])`);
    for (const li of scope?.querySelectorAll('li') ?? [])
      li.hidden =
        !!q && !li.textContent.toLowerCase().includes(q) && !(li.title || '').toLowerCase().includes(q);
  }
  $('#explorer-filter')?.addEventListener('input', filter);
  // One drawing per mode at a time: a reveal that comes while the mode is still drawing waits for
  // that drawing instead of finding no rows.
  const drawn = new Map();
  async function show(m, fresh = false) {
    if (drawn.has(m) && !fresh) {
      await drawn.get(m);
      return filter();
    }
    const drawing = (async () => {
      if (m === 'flows') await listFlows();
      else if (m === 'types') await window.pbApp?.listCategories?.();
      else if (m === 'data') await drawData();
      else if (m === 'files') await drawFiles();
      else if (m === 'definitions') await window.pbDefs?.draw();
    })();
    drawn.set(m, drawing);
    try {
      await drawing;
    } catch (err) {
      drawn.delete(m);
      status(err.message, true);
    }
    filter();
  }
  window.addEventListener('pb-explorer-mode', (e) => show(e.detail.mode));
  setTimeout(() => show(mode()), 0);

  /** Open the Data mode at a key path (search hits and references use this). */
  async function revealData(path) {
    window.pbShell?.setExplorerMode('data');
    await show('data');
    let li;
    for (let k = 1; k <= path.length; k++) {
      li = [...dataTree().querySelectorAll('[role=treeitem]')].find(
        (r) => r.dataset.path === JSON.stringify(path.slice(0, k)),
      );
      if (!li) break;
      if (k < path.length) await expandData(li);
    }
    if (li) {
      li.tabIndex = 0;
      li.focus();
      li.scrollIntoView({ block: 'nearest' });
    }
    return !!li;
  }
  /** What the agent sees of the Explorer (wb.state) and can do with it (wb.explorer). */
  function state() {
    const scope = mode() === 'tests' ? $('#files') : $(`#explorer [data-mode="${mode()}"]:not([role=tab])`);
    const rows = [...(scope?.querySelectorAll('[role=treeitem], li') ?? [])].filter((r) => !r.hidden);
    return {
      mode: mode(),
      filter: $('#explorer-filter')?.value || '',
      rows: rows.slice(0, 200).map((r) => ({
        text: r.querySelector('.name')?.textContent ?? r.textContent.trim(),
        ...(r.dataset.path ? { path: JSON.parse(r.dataset.path) } : {}),
        ...(r.getAttribute('aria-expanded') ? { open: r.getAttribute('aria-expanded') === 'true' } : {}),
      })),
    };
  }
  /** A pointer names a row: "data:users/admin", "file:tests/shop.spec.ts", "defs:project/Pega/verb",
      or a plain "a/b" in the mode that shows. */
  function pointer(p) {
    const m = /^(data|file|files|defs|definitions):(.*)$/.exec(p);
    const md = m
      ? { data: 'data', file: 'files', files: 'files', defs: 'definitions', definitions: 'definitions' }[m[1]]
      : mode();
    return { mode: md, path: (m ? m[2] : p).split('/').filter(Boolean) };
  }
  const treeOf = (m) => (m === 'data' ? dataTree() : m === 'files' ? filesTree() : $('#explorer-defs'));
  async function rowAt(ptr, open) {
    const { mode: m, path } = pointer(ptr);
    if (m !== mode()) window.pbShell.setExplorerMode(m);
    await show(m);
    let li;
    for (let k = 1; k <= path.length; k++) {
      const rows = [...treeOf(m).querySelectorAll('[role=treeitem]')];
      const want = JSON.stringify(path.slice(0, k));
      // An exact name first; else the same name in another case (type names are capitalised, and
      // an agent may write defs:project/types/picker for Picker).
      li =
        rows.find((r) => r.dataset.path === want) ??
        rows.find((r) => r.dataset.path?.toLowerCase() === want.toLowerCase());
      if (li) path.splice(0, k, ...JSON.parse(li.dataset.path));
      if (!li) throw new Error(`no ${path.slice(0, k).join('/')} in the ${m} mode`);
      if ((k < path.length || open) && li.getAttribute('aria-expanded') === 'false') {
        if (m === 'data') await expandData(li);
        else if (m === 'files') expandFolder(li);
        else await window.pbDefs?.expand(li);
      }
    }
    return li;
  }
  async function drive(e) {
    if (e.mode) {
      window.pbShell.setExplorerMode(e.mode);
      await show(e.mode, !!e.refresh);
    } else if (e.refresh) await show(mode(), true);
    if (e.filter !== undefined) {
      $('#explorer-filter').value = e.filter;
      filter();
    }
    if (e.expand) await rowAt(e.expand, true);
    if (e.collapse) {
      const li = await rowAt(e.collapse, false);
      if (li?.getAttribute('aria-expanded') === 'true') collapse(li);
    }
    if (e.reveal) {
      const li = await rowAt(e.reveal, false);
      if (li) {
        li.tabIndex = 0;
        li.focus();
        li.scrollIntoView({ block: 'nearest' });
      }
    }
    return state();
  }
  /** Open a project file by its path segments (the Definitions explorer's jump to a file). */
  async function openFileAt(path) {
    await projectFiles();
    return openFile(path);
  }
  window.pbExplorer = {
    show,
    state,
    drive,
    revealData,
    row,
    treeKeys,
    collapse,
    childrenOf,
    rowAt,
    openFile: openFileAt,
  };
})();
