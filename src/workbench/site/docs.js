/* Documents that open in the main area in place of the canvas, each in its own tab (Dan,
   2026-12-16): the data editor and code files.

   The data editor shows the data as one tree: folders and files are its top branches, named as
   references read them (users/alice.yaml is the key alice under users: no suffix), and the keys and
   items inside each file carry on below them, so you only fold and unfold and never lose your
   place. Each branch opened (a folder, a file, or the whole data root) is a tab of its own showing
   that branch. Renaming a folder or a file renames it on disk: the references that name it are
   listed first and changed with it; ones built at run time cannot be found and are warned of. Values are edited in place (double-click, Enter or F2); a
   right-click on any branch can add a key or an item, rename, delete, copy its {{reference}}, or
   restore it (and everything under it) to the file as last saved. Nothing is written until Save
   (or Ctrl+S): an edited file shows a dot, as a test does. Each file keeps its own undo history for
   the session, across saves (Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y). The server makes each change on the
   file's text (data.edit), so its comments and layout stay.

   A code file opens in a code editor (CodeMirror: highlighting, its own undo), with Save. */
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const call = (op, args) => window.pbApi.call(op, args);
  const status = (m, bad) => window.pbApp?.status(m, bad);
  const tabs = () => window.pbTabs;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  function sectionFor(id, label) {
    let s = document.getElementById(id);
    if (!s) {
      s = el('section', 'doc-view');
      s.id = id;
      s.setAttribute('aria-label', label);
      $('main').append(s);
    }
    return s;
  }
  const kindOfValue = (v) => (Array.isArray(v) ? 'list' : v && typeof v === 'object' ? 'object' : 'value');
  const typeOfValue = (v) =>
    v === null
      ? 'null'
      : typeof v === 'string'
        ? 'string'
        : typeof v === 'number'
          ? 'number'
          : typeof v === 'boolean'
            ? 'bool'
            : 'other';
  /**
   * What a typed value means: a number, true, false or null as such; "quoted" text as text; a JSON
   * list or object as one (a key gets nested values that way); anything else as text.
   */
  function parseTyped(t) {
    const s = t.trim();
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
    if (s === 'true' || s === 'false') return s === 'true';
    if (s === 'null' || s === '~') return null;
    if (/^".*"$/.test(s) || /^[[{][\s\S]*[\]}]$/.test(s)) {
      try {
        return JSON.parse(s);
      } catch {}
    }
    return t;
  }
  const shownValue = (v) => (typeof v === 'string' ? v : JSON.stringify(v));

  // ================= the data editor =================
  const D = {
    root: 'data',
    files: [], // file paths under the data root
    docs: new Map(), // file -> { path, kind, disk, text, data, error, undo: [], redo: [] }
    open: new Set(), // ids of open branches
    sel: '', // id of the selected row
    current: '', // the file the last edit or selection was in (undo and redo act on it)
    loaded: false,
    extra: new Set(), // files outside the data root opened as trees ("@<path>")
    scope: '', // the branch the tab showing holds: '' (all), d:<folder> or f:<file>
  };
  /** A data file's name as a key: its suffix dropped (alice.yaml is alice). */
  const keyName = (f) =>
    f
      .split('/')
      .at(-1)
      .replace(/\.(ya?ml|json)$/i, '');
  /** A file outside the data root (or an XML file), opened as a tree all the same, is kept as "@<its project path>". */
  const isExtra = (f) => f.startsWith('@');
  // Files in the data root that references read; an XML file there opens as a tree from "Other files".
  const isData = (f) => /\.(ya?ml|json)$/i.test(f) || (isExtra(f) && /\.xml$/i.test(f));
  const pathOf = (f) => (isExtra(f) ? f.slice(1) : `${D.root === '.' ? '' : `${D.root}/`}${f}`);
  const fileId = (f) => `f:${f}`;
  const keyId = (f, at) => `k:${f}\u0001${JSON.stringify(at)}`;
  const parseId = (id) => {
    if (id.startsWith('d:')) return { kind: 'folder', dir: id.slice(2) };
    if (id.startsWith('f:')) return { kind: 'file', file: id.slice(2), at: [] };
    const [f, at] = id.slice(2).split('\u0001');
    return { kind: 'key', file: f, at: JSON.parse(at) };
  };
  const dirty = (f) => {
    const d = D.docs.get(f);
    return !!d && d.text !== d.disk;
  };
  const anyDirty = () => [...D.docs.keys()].some(dirty);
  /** The {{reference}} a key is read by: the file's folders and name, then its keys. */
  function referenceOf(f, at) {
    if (isExtra(f)) return [f.slice(1), ...at].join(' › ');
    const base = f.replace(/\.(ya?ml|json|xml)$/i, '').split('/');
    return `{{${[...base, ...at].join('.')}}}`;
  }
  const valueAt = (data, at) =>
    at.reduce((o, k) => (o === null || typeof o !== 'object' ? undefined : o[k]), data);

  async function loadList() {
    const [r] = await call('data.files', {});
    D.root = r.root;
    D.files = r.files;
    D.loaded = true;
  }
  async function loadFile(f) {
    if (D.docs.has(f)) return D.docs.get(f);
    const path = pathOf(f);
    const [r] = await call('project.file', { path });
    const doc = {
      path,
      kind: /\.json$/i.test(f) ? 'json' : /\.xml$/i.test(f) ? 'xml' : 'yaml',
      disk: r.text,
      text: r.text,
      data: r.data,
      error: r.error,
      undo: [],
      redo: [],
    };
    D.docs.set(f, doc);
    return doc;
  }

  /** The tree as rows: folders, files, then each open file's keys and items. */
  function rows() {
    const out = [];
    const dirs = new Map(); // dir -> { dirs: Set, files: [] }
    const node = (d) => {
      if (!dirs.has(d)) dirs.set(d, { dirs: new Set(), files: [] });
      return dirs.get(d);
    };
    node('');
    for (const f of D.files) {
      const parts = f.split('/');
      let d = '';
      for (const p of parts.slice(0, -1)) {
        const next = d ? `${d}/${p}` : p;
        node(d).dirs.add(next);
        node(next);
        d = next;
      }
      node(d).files.push(f);
    }
    const walk = (d, level) => {
      const n = dirs.get(d);
      for (const sub of [...n.dirs].sort()) {
        const id = `d:${sub}`;
        const files = D.files.filter((f) => f.startsWith(`${sub}/`));
        out.push({
          id,
          level,
          kind: 'folder',
          label: sub.split('/').at(-1),
          branch: true,
          dirty: files.some(dirty),
        });
        if (D.open.has(id)) walk(sub, level + 1);
      }
      for (const f of n.files.sort()) {
        const id = fileId(f);
        const doc = D.docs.get(f);
        out.push({
          id,
          level,
          kind: isData(f) ? 'data' : 'other',
          label: isData(f) ? keyName(f) : f.split('/').at(-1),
          branch: isData(f),
          dirty: dirty(f),
          file: f,
          title: isData(f) ? `${referenceOf(f, [])} · ${D.root}/${f}` : `${D.root}/${f}`,
          error: doc?.error,
        });
        if (D.open.has(id) && doc && !doc.error) keys(f, doc.data, [], level + 1);
      }
    };
    const keys = (f, v, at, level) => {
      const entries = Array.isArray(v)
        ? v.map((x, i) => [i, x])
        : v && typeof v === 'object'
          ? Object.entries(v)
          : [];
      for (const [k, x] of entries) {
        const here = [...at, k];
        const id = keyId(f, here);
        const kind = kindOfValue(x);
        out.push({
          id,
          level,
          kind,
          label: Array.isArray(v) ? `[${k}]` : String(k),
          inList: Array.isArray(v),
          branch: kind !== 'value',
          value: x,
          file: f,
          at: here,
          title: referenceOf(f, here),
        });
        if (kind !== 'value' && D.open.has(id)) keys(f, x, here, level + 1);
      }
    };
    walk('', 1);
    // A tab holding one branch shows that branch alone, its row at the top.
    if (D.scope && D.scope !== 'd:@other') {
      const k = out.findIndex((r) => r.id === D.scope);
      if (k < 0) return [];
      const lv = out[k].level;
      const mine = [out[k]];
      for (let n = k + 1; n < out.length && out[n].level > lv; n++) mine.push(out[n]);
      return mine.map((r) => ({ ...r, level: r.level - lv + 1 }));
    }
    // Files from elsewhere in the project, opened as trees: under a branch of their own.
    if (D.extra.size) {
      const id = 'd:@other';
      out.push({
        id,
        level: 1,
        kind: 'folder',
        label: 'Other files',
        branch: true,
        dirty: [...D.extra].some(dirty),
      });
      if (D.open.has(id))
        for (const f of [...D.extra].sort()) {
          const fid = fileId(f);
          const doc = D.docs.get(f);
          out.push({
            id: fid,
            level: 2,
            kind: 'data',
            label: f.slice(1),
            branch: true,
            dirty: dirty(f),
            file: f,
            title: f.slice(1),
            error: doc?.error,
          });
          if (D.open.has(fid) && doc && !doc.error) keys(f, doc.data, [], 3);
        }
    }
    return out;
  }

  let dataSection;
  function dataView() {
    if (dataSection) return dataSection;
    dataSection = sectionFor('data-editor', 'Data editor');
    dataSection.innerHTML = `
      <div class="doc-bar" role="toolbar" aria-label="Data editor">
        <strong>Data</strong><span class="muted" id="data-root"></span>
        <span class="bar-gap"></span>
        <button type="button" data-act="undo" title="Undo the last change in this file (Ctrl+Z)">↶ Undo</button>
        <button type="button" data-act="redo" title="Redo (Ctrl+Shift+Z or Ctrl+Y)">↷ Redo</button>
        <button type="button" data-act="new" title="A new data file in the data folder: name it, then add its keys">＋ Data file</button>
        <button type="button" data-act="fold" title="Fold every branch">Fold all</button>
        <button type="button" data-act="save" class="primary" title="Write the edited files of this branch (Ctrl+S)">Save</button>
      </div>
      <p class="doc-hint muted">Double-click a value to change it (Enter keeps it, Esc leaves it). Right-click any branch to add, rename, delete, copy its reference, or restore it to the file as saved. Nothing is written until Save.</p>
      <ul id="data-tree" class="dv-tree" role="tree" aria-label="Data"></ul>`;
    const tree = $('#data-tree', dataSection);
    window.pbTreeLines?.watch(tree);
    dataSection.addEventListener('click', onClick);
    dataSection.addEventListener('dblclick', onDblClick);
    dataSection.addEventListener('contextmenu', onMenu);
    dataSection.addEventListener('keydown', onKey);
    return dataSection;
  }
  function draw() {
    const s = dataView();
    $('#data-root', s).textContent = `${D.root}/`;
    const tree = $('#data-tree', s);
    const scroll = tree.scrollTop;
    tree.replaceChildren(
      ...rows().map((r) => {
        const li = el('li');
        li.setAttribute('role', 'treeitem');
        li.setAttribute('aria-level', String(r.level));
        li.dataset.id = r.id;
        li.dataset.kind = r.kind;
        // Its path as a reference reads it (users/alice/name): how an agent names the row.
        const stem = r.file
          ? r.file
              .replace(/^@/, '')
              .replace(/\.(ya?ml|json|xml)$/i, '')
              .split('/')
          : r.id.slice(2).split('/');
        li.dataset.path = JSON.stringify([...stem, ...(r.at ?? []).map(String)]);
        if (r.branch) li.setAttribute('aria-expanded', String(D.open.has(r.id)));
        li.setAttribute('aria-selected', String(r.id === D.sel));
        li.tabIndex = r.id === D.sel ? 0 : -1;
        if (r.title) li.title = r.title;
        const name = el('span', `name${r.inList ? ' item' : ''}`, r.label);
        li.append(name);
        if (r.dirty) li.append(el('span', 'dv-dot', '●'));
        if (r.kind === 'value') {
          li.append(el('span', 'dv-sep', ':'));
          // An empty text still has something to double-click.
          const v = el(
            'span',
            `dv-val dv-${typeOfValue(r.value)}${r.value === '' ? ' dv-empty' : ''}`,
            r.value === '' ? '""' : shownValue(r.value),
          );
          li.append(v);
        } else if (r.kind === 'object' || r.kind === 'list') {
          const n = r.kind === 'list' ? r.value.length : Object.keys(r.value).length;
          li.append(
            el(
              'span',
              'dv-count',
              r.kind === 'list' ? `${n} item${n === 1 ? '' : 's'}` : `${n} key${n === 1 ? '' : 's'}`,
            ),
          );
        } else if (r.error) li.append(el('span', 'dv-error', `does not read: ${r.error}`));
        return li;
      }),
    );
    if (!D.files.length) tree.append(el('li', 'muted', `No data files under ${D.root}/ yet`));
    tree.scrollTop = scroll;
    const doc = D.docs.get(D.current);
    $('[data-act=undo]', s).disabled = !doc?.undo.length;
    $('[data-act=redo]', s).disabled = !doc?.redo.length;
    $('[data-act=save]', s).disabled = !anyDirty();
    $('[data-act=save]', s).textContent = anyDirty()
      ? `Save (${[...D.docs.keys()].filter(dirty).length})`
      : 'Save';
    // Every data tab's dot follows (a file can show in its folder's tab and in its own).
    for (const scope of handlers.keys()) tabs()?.docChanged(tabKey(scope));
    window.pbExplorer?.dataDirty?.(new Set([...D.docs.keys()].filter(dirty)));
  }
  const rowOf = (target) => target.closest?.('#data-tree [role=treeitem]');
  /** Selection only: the rows stay (a redraw between the two clicks of a double-click would lose it). */
  function marks() {
    for (const li of dataView().querySelectorAll('#data-tree [role=treeitem]')) {
      const on = li.dataset.id === D.sel;
      li.setAttribute('aria-selected', String(on));
      li.tabIndex = on ? 0 : -1;
    }
    const doc = D.docs.get(D.current);
    $('[data-act=undo]', dataView()).disabled = !doc?.undo.length;
    $('[data-act=redo]', dataView()).disabled = !doc?.redo.length;
  }
  function select(id, focus = true) {
    D.sel = id;
    const p = parseId(id);
    if (p.file) D.current = p.file;
    marks();
    if (focus) $(`#data-tree [data-id="${CSS.escape(id)}"]`)?.focus();
  }
  async function toggle(id, open) {
    const p = parseId(id);
    const want = open ?? !D.open.has(id);
    if (want) {
      if (p.kind === 'file') {
        try {
          await loadFile(p.file);
        } catch (err) {
          return status(err.message, true);
        }
      }
      D.open.add(id);
    } else D.open.delete(id);
    draw();
  }
  async function onClick(e) {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act) return toolbar(act);
    const li = rowOf(e.target);
    if (!li) return;
    const id = li.dataset.id;
    D.sel = id;
    const p = parseId(id);
    if (p.file) D.current = p.file;
    if (li.dataset.kind === 'other')
      return /\.xml$/i.test(p.file) ? openDataFile(pathOf(p.file)) : openCode(pathOf(p.file));
    if (li.hasAttribute('aria-expanded') && !e.target.closest('.dv-val')) await toggle(id);
    else marks();
    $(`#data-tree [data-id="${CSS.escape(id)}"]`)?.focus();
  }
  function onDblClick(e) {
    const li = rowOf(e.target);
    if (!li) return;
    if (e.target.closest('.dv-val')) editValue(li);
    else if (e.target.closest('.name') && li.dataset.id.startsWith('k:')) rename(li);
  }
  function onKey(e) {
    if (e.target.closest('input')) return;
    const li = rowOf(e.target);
    const list = [...dataView().querySelectorAll('#data-tree [role=treeitem]')];
    const k = list.indexOf(li);
    const go = (r) => {
      if (!r) return;
      e.preventDefault();
      select(r.dataset.id);
    };
    if (!li) return;
    if (e.key === 'ArrowDown') go(list[k + 1]);
    else if (e.key === 'ArrowUp') go(list[k - 1]);
    else if (e.key === 'ArrowRight' && li.getAttribute('aria-expanded') === 'false') {
      e.preventDefault();
      toggle(li.dataset.id, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (li.getAttribute('aria-expanded') === 'true') toggle(li.dataset.id, false);
      else {
        const lv = Number(li.getAttribute('aria-level'));
        go(
          list
            .slice(0, k)
            .reverse()
            .find((r) => Number(r.getAttribute('aria-level')) < lv),
        );
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (li.dataset.kind === 'value') editValue(li);
      else if (li.hasAttribute('aria-expanded')) toggle(li.dataset.id);
    } else if (e.key === 'F2' && li.dataset.id.startsWith('k:')) {
      e.preventDefault();
      rename(li);
    } else if (e.key === 'Delete' && li.dataset.id.startsWith('k:')) {
      e.preventDefault();
      const p = parseId(li.dataset.id);
      edit(p.file, [{ at: p.at, remove: true }]);
    }
  }

  /** One change to a file: made on its text by the server, kept for undo, not yet written. */
  async function edit(f, edits, selectAfter) {
    const doc = await loadFile(f);
    try {
      const [r] = await call('data.edit', { path: doc.path, text: doc.text, edits });
      doc.undo.push(doc.text);
      doc.redo = [];
      // Back to what the file holds as saved: its saved text, byte for byte.
      doc.text = JSON.stringify(r.data) === doc.diskData ? doc.disk : r.text;
      doc.data = r.data;
      D.current = f;
      if (selectAfter) D.sel = selectAfter;
      draw();
      $(`#data-tree [data-id="${CSS.escape(D.sel)}"]`)?.focus();
    } catch (err) {
      status(err.message, true);
    }
  }
  async function setText(f, text) {
    const doc = await loadFile(f);
    const [r] = await call('data.edit', { path: doc.path, text, edits: [] });
    doc.text = r.text;
    doc.data = r.data;
  }
  async function undo(redo = false) {
    const doc = D.docs.get(D.current);
    const from = redo ? doc?.redo : doc?.undo;
    if (!from?.length) return status(redo ? 'Nothing to redo in this file' : 'Nothing to undo in this file');
    (redo ? doc.undo : doc.redo).push(doc.text);
    await setText(D.current, from.pop());
    draw();
  }
  /** Write the edited files (of a branch; every edited one when none is given). */
  async function save(only) {
    const files = (only ?? [...D.docs.keys()]).filter(dirty);
    for (const f of files) {
      const doc = D.docs.get(f);
      try {
        await call('project.save', { path: doc.path, text: doc.text });
        doc.disk = doc.text;
        doc.diskData = JSON.stringify(doc.data);
      } catch (err) {
        status(err.message, true);
        draw();
        throw err;
      }
    }
    status(files.length ? `Saved ${files.join(', ')}` : 'No changes');
    draw();
  }
  /** Put a branch back as last saved: a folder's files, a whole file, or one key with what is under it. */
  async function restore(id) {
    const p = parseId(id);
    if (p.kind === 'folder') {
      const under = p.dir === '@other' ? [...D.extra] : D.files.filter((x) => x.startsWith(`${p.dir}/`));
      for (const f of under.filter(dirty)) {
        const doc = D.docs.get(f);
        doc.undo.push(doc.text);
        await setText(f, doc.disk);
      }
      return draw();
    }
    const doc = await loadFile(p.file);
    if (!p.at.length) {
      doc.undo.push(doc.text);
      await setText(p.file, doc.disk);
      return draw();
    }
    await edit(p.file, [{ at: p.at, restore: doc.disk }]);
  }
  function toolbar(act) {
    if (act === 'undo') undo().catch((e) => status(e.message, true));
    if (act === 'redo') undo(true).catch((e) => status(e.message, true));
    if (act === 'save') save(filesIn(D.scope)).catch(() => {});
    if (act === 'new') window.pbApp.makeNew('data', D.scope.startsWith('d:') ? D.scope.slice(2) : '');
    if (act === 'fold') {
      D.open.clear();
      draw();
    }
  }

  /** Edit a value in place: Enter or leaving keeps it, Esc leaves it as it was. */
  function editValue(li) {
    const p = parseId(li.dataset.id);
    if (p.kind !== 'key') return;
    const doc = D.docs.get(p.file);
    const v = valueAt(doc.data, p.at);
    if (kindOfValue(v) !== 'value') return;
    inlineInput(
      li,
      li.querySelector('.dv-val'),
      shownValue(v),
      `Value of ${referenceOf(p.file, p.at)}`,
      (text) => {
        const next = parseTyped(text);
        if (next === v) return;
        edit(p.file, [{ at: p.at, set: next }], li.dataset.id);
      },
    );
  }
  function rename(li) {
    const p = parseId(li.dataset.id);
    if (p.kind !== 'key' || typeof p.at.at(-1) === 'number') return;
    inlineInput(li, li.querySelector('.name'), String(p.at.at(-1)), `New name for ${p.at.at(-1)}`, (text) => {
      const name = text.trim();
      if (!name || name === p.at.at(-1)) return;
      edit(p.file, [{ at: p.at, rename: name }], keyId(p.file, [...p.at.slice(0, -1), name]));
    });
  }
  /**
   * Rename a folder or a file of the data on disk (keys.rename): the references that name it are
   * listed first and changed with it; ones built at run time cannot be found, so they are warned of.
   */
  function renameOnDisk(li) {
    const p = parseId(li.dataset.id);
    const rel = p.kind === 'folder' ? p.dir : p.file.replace(/\.(ya?ml|json)$/i, '');
    const old = rel.split('/').at(-1);
    inlineInput(li, li.querySelector('.name'), old, `New name for ${old}`, async (text) => {
      const name = text.trim();
      if (!name || name === old) return draw();
      const under = p.kind === 'folder' ? D.files.filter((f) => f.startsWith(`${p.dir}/`)) : [p.file];
      if (under.some(dirty)) {
        status(`Save or restore the edits in ${rel} first: renaming writes it on disk`, true);
        return draw();
      }
      const from = rel.split('/').join('.');
      const to = [...rel.split('/').slice(0, -1), name].join('.');
      try {
        const [r] = await call('keys.rename', { from, to });
        const ok = await confirmRename(li, from, to, r.places ?? []);
        if (!ok) return draw();
        const [done] = await call('keys.rename', { from, to, apply: true });
        status(
          `Renamed ${old} to ${name}${done.renamed ? ` (${done.renamed})` : ''}; ${r.places.length} reference(s) changed`,
        );
        D.loaded = false;
        D.docs.clear();
        await loadList();
        D.sel = '';
        // The tabs of the old branch (and what was under it) close; the renamed branch opens.
        const oldScope = li.dataset.id;
        const base = p.kind === 'folder' ? p.dir : p.file;
        const parent = base.split('/').slice(0, -1);
        const fresh =
          p.kind === 'folder'
            ? `d:${[...parent, name].join('/')}`
            : `f:${[...parent, name + (p.file.match(/\.[^.]+$/)?.[0] ?? '')].join('/')}`;
        for (const t of tabs().state().tabs)
          if (
            t.file === tabKey(oldScope) ||
            t.file.startsWith(`data:f:${base}/`) ||
            t.file.startsWith(`data:d:${base}/`)
          )
            await tabs().close(t.file);
        for (const s of [...handlers.keys()])
          if (s === oldScope || s.slice(2).startsWith(`${base}/`)) handlers.delete(s);
        await openBranch(fresh);
        window.pbExplorer?.refreshData?.();
      } catch (err) {
        status(err.message, true);
        draw();
      }
    });
  }
  /** The places a rename changes, in place under the row; resolves true to go ahead. */
  function confirmRename(li, from, to, places) {
    return new Promise((done) => {
      const box = el('div', 'dv-rename');
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-label', 'Rename');
      box.append(el('p', '', `Rename ${from} to ${to} on disk?`));
      if (places.length) {
        box.append(el('p', '', `These ${places.length} reference(s) name it and change with it:`));
        const ul = el('ul', 'dv-places');
        for (const x of places.slice(0, 40)) ul.append(el('li', '', `${x.file}:${x.line}  ${x.after ?? ''}`));
        box.append(ul);
      } else box.append(el('p', 'muted', 'No reference names it.'));
      box.append(
        el(
          'p',
          'muted',
          'References built at run time (a name put together from other values) cannot be found here, and may be missed.',
        ),
      );
      const go = el('button', 'primary', places.length ? `Rename and change ${places.length}` : 'Rename');
      const no = el('button', '', 'Cancel');
      go.type = no.type = 'button';
      const end = (v) => {
        box.remove();
        done(v);
      };
      go.addEventListener('click', () => end(true));
      no.addEventListener('click', () => end(false));
      box.append(go, no);
      li.after(box);
      no.focus();
    });
  }
  function inlineInput(li, span, value, label, done) {
    if (!span) return;
    const input = el('input', 'dv-input');
    input.value = value;
    input.setAttribute('aria-label', label);
    span.replaceWith(input);
    input.focus();
    input.select();
    let finished = false;
    const finish = (keep) => {
      if (finished) return;
      finished = true;
      if (keep) done(input.value);
      else draw();
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
  }
  /** A new key (or item) holding a value to type, an empty map or an empty list. */
  async function addKey(id, start = '') {
    const p = parseId(id);
    const doc = await loadFile(p.file);
    const v = valueAt(doc.data, p.at);
    if (Array.isArray(v)) {
      const at = [...p.at, v.length];
      D.open.add(id);
      await edit(p.file, [{ at, set: start }], keyId(p.file, at));
      if (start === '') return editValue($(`#data-tree [data-id="${CSS.escape(keyId(p.file, at))}"]`));
      D.open.add(keyId(p.file, at));
      return draw();
    }
    let name = 'new key';
    for (let n = 2; v && Object.hasOwn(v, name); n++) name = `new key ${n}`;
    D.open.add(id);
    await edit(p.file, [{ at: [...p.at, name], set: start }], keyId(p.file, [...p.at, name]));
    rename($(`#data-tree [data-id="${CSS.escape(keyId(p.file, [...p.at, name]))}"]`));
  }

  // ---- the right-click menu ----
  function onMenu(e) {
    const li = rowOf(e.target);
    if (!li) return;
    e.preventDefault();
    select(li.dataset.id, false);
    const id = li.dataset.id;
    const p = parseId(id);
    const doc = p.file ? D.docs.get(p.file) : undefined;
    const v = p.kind === 'key' ? valueAt(doc?.data, p.at) : p.kind === 'file' ? doc?.data : undefined;
    const items = [];
    if (p.kind === 'key' && kindOfValue(v) === 'value')
      items.push(['Change the value', () => editValue(rowOf($(`#data-tree [data-id="${CSS.escape(id)}"]`)))]);
    // A map or a list holds a map or a list too (an XML element holds elements by adding keys).
    const nests = doc?.kind !== 'xml';
    if (kindOfValue(v) === 'object' || (p.kind === 'file' && doc && !Array.isArray(doc.data))) {
      items.push(['Add a key', () => addKey(id)]);
      if (nests)
        items.push(
          ['Add a key holding a map', () => addKey(id, {})],
          ['Add a key holding a list', () => addKey(id, [])],
        );
    }
    if (Array.isArray(v)) {
      items.push(['Add an item', () => addKey(id)]);
      if (nests)
        items.push(['Add a map item', () => addKey(id, {})], ['Add a list item', () => addKey(id, [])]);
    }
    // A folder holds data files: a new one is a container, named, its keys added in it.
    if (p.kind === 'folder' && p.dir !== '@other')
      items.push(['Add a data file…', () => window.pbApp.makeNew('data', p.dir)]);
    if (p.kind === 'key' && typeof p.at.at(-1) === 'string')
      items.push(['Rename', () => rename($(`#data-tree [data-id="${CSS.escape(id)}"]`))]);
    if (
      (p.kind === 'folder' && p.dir !== '@other') ||
      (p.kind === 'file' && !isExtra(p.file) && isData(p.file))
    )
      items.push(['Rename…', () => renameOnDisk(li)]);
    if (p.kind === 'key') items.push(['Delete', () => edit(p.file, [{ at: p.at, remove: true }])]);
    if (p.kind !== 'folder' && li.dataset.kind !== 'other' && !isExtra(p.file))
      items.push([
        'Copy its reference',
        () =>
          navigator.clipboard
            ?.writeText(referenceOf(p.file, p.at ?? []))
            .then(() => status(`Copied ${referenceOf(p.file, p.at ?? [])}`)),
      ]);
    const changed =
      p.kind === 'folder'
        ? (p.dir === '@other' ? [...D.extra] : D.files.filter((f) => f.startsWith(`${p.dir}/`))).some(dirty)
        : !!doc &&
          JSON.stringify(valueAt(doc.data, p.at ?? [])) !== JSON.stringify(savedValue(doc, p.at ?? []));
    items.push(['Restore to saved', () => restore(id), !changed]);
    if (p.kind === 'file') items.push(['Open as text', () => openCode(doc?.path ?? `${D.root}/${p.file}`)]);
    menu(e.clientX, e.clientY, items);
  }
  function savedValue(doc, at) {
    try {
      if (doc.savedData === undefined || doc.savedFor !== doc.disk) {
        doc.savedFor = doc.disk;
        doc.savedData = doc.kind === 'json' ? JSON.parse(doc.disk) : null;
      }
    } catch {}
    // YAML is read by the server; until then the saved text equal to the text means unchanged.
    if (doc.kind !== 'json') return doc.text === doc.disk ? valueAt(doc.data, at) : Symbol('unknown');
    return valueAt(doc.savedData, at);
  }
  function menu(x, y, items) {
    document.querySelector('.dv-menu')?.remove();
    const m = el('div', 'dv-menu');
    m.setAttribute('role', 'menu');
    for (const [label, run, disabled] of items) {
      const b = el('button', '', label);
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.disabled = !!disabled;
      b.addEventListener('click', () => {
        m.remove();
        Promise.resolve(run()).catch((err) => status(err.message, true));
      });
      m.append(b);
    }
    m.style.left = `${x}px`;
    m.style.top = `${y}px`;
    document.body.append(m);
    m.querySelector('button:not(:disabled)')?.focus();
    const away = (ev) => {
      if (m.contains(ev.target)) return;
      m.remove();
      document.removeEventListener('pointerdown', away, true);
    };
    document.addEventListener('pointerdown', away, true);
    m.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') m.remove();
    });
  }

  /** The files a branch holds: a folder's, a file, or every one. */
  const filesIn = (scope) =>
    !scope
      ? [...D.docs.keys()]
      : scope.startsWith('f:')
        ? [scope.slice(2)]
        : [...D.docs.keys()].filter((f) => f.startsWith(`${scope.slice(2)}/`));
  const handlers = new Map();
  /** The tab of one branch of the data (the whole data root when scope is ''). */
  function handlerFor(scope) {
    if (handlers.has(scope)) return handlers.get(scope);
    const name = !scope
      ? 'Data'
      : scope.startsWith('f:')
        ? keyName(scope.slice(2))
        : scope.slice(2).split('/').at(-1);
    const where = !scope ? `${D.root}/` : `${D.root}/${scope.slice(2)}${scope.startsWith('d:') ? '/' : ''}`;
    const h = {
      kind: 'data',
      label: name,
      title: !scope ? 'The data: every data folder and file' : `Data: ${where}`,
      dirty: () => filesIn(scope).some(dirty),
      show() {
        D.scope = scope;
        if (scope) D.open.add(scope);
        dataView().classList.add('on');
        draw();
      },
      hide() {
        dataSection?.classList.remove('on');
      },
      save: () => save(filesIn(scope)),
      discard() {
        for (const f of filesIn(scope)) {
          const doc = D.docs.get(f);
          if (doc) doc.text = doc.disk;
          D.docs.delete(f);
        }
      },
    };
    handlers.set(scope, h);
    return h;
  }
  const tabKey = (scope) => (scope ? `data:${scope}` : 'data');
  /** Open one branch of the data in its tab: a folder (d:users) or a file (f:users/alice.yaml). */
  async function openBranch(scope) {
    if (!D.loaded) await loadList();
    if (scope.startsWith('f:') && isData(scope.slice(2))) await loadFile(scope.slice(2));
    tabs().openDoc(tabKey(scope), handlerFor(scope));
    return { opened: scope };
  }
  /** Open the data editor at a file (its tab), and a key path inside it; with no file, the whole data. */
  async function openData(file, at = []) {
    if (!D.loaded) await loadList();
    const scope = file && !isExtra(file) ? fileId(file) : '';
    tabs().openDoc(tabKey(scope), handlerFor(scope));
    if (file) {
      const parts = isExtra(file) ? [] : file.split('/');
      for (let k = 1; k < parts.length; k++) D.open.add(`d:${parts.slice(0, k).join('/')}`);
      if (isData(file)) {
        const doc = await loadFile(file);
        D.open.add(fileId(file));
        // An XML file is one root element: it opens with that element open.
        if (doc.kind === 'xml' && doc.data && typeof doc.data === 'object')
          for (const root of Object.keys(doc.data)) D.open.add(keyId(file, [root]));
        for (let k = 1; k < at.length; k++) D.open.add(keyId(file, at.slice(0, k)));
      }
      D.sel = at.length ? keyId(file, at) : fileId(file);
      D.current = file;
    }
    draw();
    const li = $(`#data-tree [data-id="${CSS.escape(D.sel)}"]`);
    li?.scrollIntoView({ block: 'nearest' });
    li?.focus();
    return { file, at };
  }
  /** Open any YAML, JSON or XML file of the project as a tree: in the data root by its place there. */
  async function openDataFile(path) {
    if (!D.loaded) await loadList();
    const prefix = D.root === '.' ? '' : `${D.root}/`;
    const inRoot = path.startsWith(prefix) ? path.slice(prefix.length) : null;
    if (inRoot !== null && D.files.includes(inRoot) && isData(inRoot)) return openData(inRoot);
    const f = `@${path}`;
    D.extra.add(f);
    D.open.add('d:@other');
    return openData(f);
  }
  /** Open the data editor at a key path as references write it (users.alice.name). */
  async function revealKey(segs) {
    if (!D.loaded) await loadList();
    for (let k = segs.length; k >= 1; k--) {
      const stem = segs.slice(0, k).join('/');
      const f = D.files.find((x) => x.replace(/\.(ya?ml|json|xml)$/i, '') === stem);
      if (f) return openData(f, segs.slice(k));
    }
    return openData();
  }

  // ================= code files =================
  const codeDocs = new Map(); // path -> { section, cm, disk }
  let codeN = 0;
  const LANG = (p) =>
    /\.ya?ml$/i.test(p) ? 'yaml' : /\.json$/i.test(p) ? 'json' : /\.(xml|html?)$/i.test(p) ? 'xml' : 'code';
  async function openCode(path) {
    let d = codeDocs.get(path);
    if (!d) {
      const [f] = await call('project.file', { path });
      const s = sectionFor(`code-doc-${++codeN}`, `Code: ${path}`);
      s.classList.add('code-doc');
      s.innerHTML = `
        <div class="doc-bar" role="toolbar" aria-label="Code editor">
          <strong></strong><span class="muted" data-note></span>
          <span class="bar-gap"></span>
          <button type="button" data-act="undo" title="Undo (Ctrl+Z)">↶ Undo</button>
          <button type="button" data-act="redo" title="Redo (Ctrl+Shift+Z)">↷ Redo</button>
          <button type="button" data-act="save" class="primary" title="Write the file (Ctrl+S)">Save</button>
        </div>
        <textarea spellcheck="false"></textarea>`;
      $('strong', s).textContent = path;
      const ta = $('textarea', s);
      // A text box holds line breaks as \n only: the file's own (\r\n on Windows) is kept for
      // writing back, so opening a file never counts as an edit.
      const crlf = /\r\n/.test(f.text);
      const disk = f.text.replace(/\r\n/g, '\n');
      ta.value = disk;
      ta.setAttribute('aria-label', path);
      d = { section: s, disk, ta };
      const changed = () => {
        $('[data-act=save]', s).disabled = ta.value === d.disk;
        tabs().docChanged(`code:${path}`);
      };
      d.cm = window.pbCodeMirror?.attach(ta, LANG(path), changed);
      changed();
      s.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'undo') d.cm?.undo();
        if (act === 'redo') d.cm?.redo();
        if (act === 'save') d.handler.save().catch(() => {});
      });
      d.handler = {
        kind: 'code',
        label: path.split('/').at(-1),
        title: path,
        dirty: () => ta.value !== d.disk,
        show: () => s.classList.add('on'),
        hide: () => s.classList.remove('on'),
        async save() {
          const text = ta.value;
          const out = crlf ? text.replace(/\n/g, '\r\n') : text;
          try {
            if (/\.(ts|mts|js|mjs)$/.test(path)) await call('code.save', { file: path, text: out });
            else await call('project.save', { path, text: out });
            d.disk = text;
            $('[data-note]', s).textContent = 'saved';
            status(`Saved ${path}`);
            changed();
          } catch (err) {
            $('[data-note]', s).textContent = err.message;
            status(err.message, true);
            throw err;
          }
        },
        discard() {
          codeDocs.delete(path);
          s.remove();
        },
      };
      codeDocs.set(path, d);
    }
    tabs().openDoc(`code:${path}`, d.handler);
    d.cm?.focus();
    return { path };
  }

  // ================= the project overview =================
  // The root profile as the master block with every test inside it, PlayBlocks' defaults above it:
  // a map opened on purpose (View ▸ Project overview), its own tab.
  let overview;
  async function openOverview() {
    if (!overview) {
      const s = sectionFor('project-overview', 'Project overview');
      s.innerHTML = `
        <div class="doc-bar" role="toolbar" aria-label="Project overview">
          <strong>Project overview</strong>
          <span class="muted">The root profile (the master block) with Playwright's config, PlayBlocks' defaults above it, every test inside it. Its settings are written as you change them; double-click a test to open it.</span>
          <span class="bar-gap"></span>
          <button type="button" data-act="refresh">Read again</button>
        </div>
        <div id="overview-ws" class="overview-ws"></div>`;
      overview = { section: s, ws: null };
      const fill = () => window.pbApp.fillOverview(overview.ws).catch((e) => status(e.message, true));
      s.addEventListener('click', (e) => {
        if (e.target.closest('[data-act=refresh]')) fill();
      });
      overview.handler = {
        kind: 'overview',
        label: 'Project overview',
        title: 'The root profile with every test inside it',
        dirty: () => false,
        show() {
          s.classList.add('on');
          if (!overview.ws) {
            const B = window.Blockly;
            overview.ws = B.inject($('#overview-ws', s), {
              theme: window.pbThemes?.[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'],
              trashcan: false,
              zoom: { controls: true, wheel: true, startScale: 0.9 },
              move: { scrollbars: true, drag: true, wheel: false },
            });
            window.pbSentence?.watch?.(overview.ws);
            window.pbLook?.watch?.(overview.ws);
          } else window.Blockly.svgResize(overview.ws);
        },
        hide: () => s.classList.remove('on'),
        save: async () => {},
      };
      overview.fill = fill;
    }
    tabs().openDoc('overview', overview.handler);
    await overview.fill();
    return { open: 'overview' };
  }

  // Ctrl+S, and in the data editor Ctrl+Z and Ctrl+Y, go to the document showing (never the canvas
  // behind it). A code editor's own Ctrl+Z is its undo.
  window.addEventListener(
    'keydown',
    (e) => {
      const doc = tabs()?.activeDoc?.();
      if (!doc || !(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        e.stopImmediatePropagation();
        doc.save().catch(() => {});
        return;
      }
      if (doc.kind !== 'data' || e.target.closest?.('input, textarea, [contenteditable]')) return;
      if (k === 'z' || k === 'y') {
        e.preventDefault();
        e.stopImmediatePropagation();
        undo(k === 'y' || e.shiftKey).catch((err) => status(err.message, true));
      }
    },
    true,
  );

  /** What an agent sees of the data editor (wb.state). */
  function state() {
    return {
      root: D.root,
      selected: D.sel || null,
      unsaved: [...D.docs.keys()].filter(dirty),
      open: [...D.open],
    };
  }
  window.pbDocs = {
    overview: openOverview,
    overviewWs: () => overview?.ws ?? null,
    data: openData,
    branch: openBranch,
    dataFile: openDataFile,
    revealKey,
    code: openCode,
    dataState: state,
    dataFiles: () => (D.loaded ? D.files : null),
    loadDataList: loadList,
  };
})();
