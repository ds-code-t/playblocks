/* The Explorer holds what you work on, one kind of thing per mode (Dan, 2026-12-16): Tests (each
   test file with its tests), Flows (each flow file with its flows), Data (every data folder and
   file as one tree; a file opens in the data editor) and Files (the project folder). Element types
   and definitions are things you build with: they live in the profile, the right panel (drawn here too, when their
   tab shows). One filter box narrows the mode that shows. Each tree is a WAI-ARIA tree: arrow keys
   move, Right opens, Left closes, Enter opens. */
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

  // ---- Tests and Flows: each file, with the tests or flows in it ----
  let files = null;
  async function projectFiles(fresh = false) {
    if (!files || fresh) files = (await call('project.files'))[0];
    return files;
  }
  const flat = (nodes, out = []) => {
    for (const n of nodes) n.kind === 'folder' ? flat(n.children ?? [], out) : out.push(n);
    return out;
  };
  const short = (f) => (window.pbShortName ? window.pbShortName(f) : f.split('/').at(-1));
  /**
   * Draw files as a tree under their real folders (branches open before stay open). A single top
   * folder over all of them is skipped: tests/a.spec.ts and tests/x/b.spec.ts show as a.spec.ts and
   * a folder x. Folders start open; a click folds one.
   */
  async function drawEntityFiles(ul, list, kind, empty) {
    if (!ul) return;
    ul.setAttribute('role', 'tree');
    ul.classList.add('tree');
    const wasOpen = [...ul.querySelectorAll('[data-file][aria-expanded="true"]')].map(
      (li) => li.dataset.file,
    );
    const wasFolded = [...ul.querySelectorAll('[data-folder][aria-expanded="false"]')].map(
      (li) => li.dataset.folder,
    );
    ul.replaceChildren();
    const parts = list.map((f) => f.split('/'));
    let skip = 0;
    while (parts.length && parts.every((p) => p.length > skip + 1 && p[skip] === parts[0][skip])) skip++;
    const made = new Set();
    for (const [k, f] of list.entries()) {
      const segs = parts[k].slice(skip);
      for (let d = 1; d < segs.length; d++) {
        const folder = [...parts[k].slice(0, skip), ...segs.slice(0, d)].join('/');
        if (made.has(folder)) continue;
        made.add(folder);
        const li = row({
          label: segs[d - 1],
          level: d,
          expandable: true,
          path: [folder],
          kind: 'folder',
          title: folder,
        });
        li.dataset.folder = folder;
        li.setAttribute('aria-expanded', 'true');
        ul.append(li);
      }
      const li = row({ label: short(f), level: segs.length, expandable: true, path: [f], kind, title: f });
      li.dataset.file = f;
      ul.append(li);
    }
    for (const f of wasFolded) {
      const li = ul.querySelector(`[data-folder="${CSS.escape(f)}"]`);
      if (li) foldFolder(li, true);
    }
    if (!list.length) ul.innerHTML = `<li class="muted">${empty}</li>`;
    const first = ul.querySelector('[role=treeitem]');
    if (first) first.tabIndex = 0;
    window.pbTreeLines?.watch(ul);
    for (const f of wasOpen) {
      const li = ul.querySelector(`[data-file="${CSS.escape(f)}"]`);
      if (li) await expandEntities(li).catch(() => {});
    }
  }
  // Tests and Flows by what a file holds, wherever it is: a file that defines a test is under
  // Tests, one that defines a flow under Flows (a file with both is in both).
  async function drawTests() {
    const list = flat((await projectFiles(true)).tree)
      .filter((f) => f.defines?.includes('test'))
      .map((f) => f.path);
    await drawEntityFiles($('#file-list'), sortTests(list), 'test', 'No tests yet');
  }
  async function listFlows() {
    const list = flat((await projectFiles(true)).tree)
      .filter((f) => f.defines?.includes('flow'))
      .map((f) => f.path);
    await drawEntityFiles($('#flow-list'), sortTests(list), 'flow', 'No flows yet');
  }
  /** Natural order (2-x before 10-x); the sample project's self-tests folder sorted to the bottom. */
  function sortTests(list) {
    const self = (f) => /(^|\/)playblocks-self-tests\//.test(f);
    return [...list].sort(
      (a, b) =>
        Number(self(a)) - Number(self(b)) ||
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
    );
  }
  /** Open a file row: the tests (or flows, or groups) in it, one level. */
  async function expandEntities(li) {
    if (li.getAttribute('aria-expanded') !== 'false') return;
    const file = li.dataset.file ?? li.dataset.of;
    const at = li.dataset.at;
    const [r] = await call('spec.tree', { file, ...(at ? { at } : {}) });
    if (li.getAttribute('aria-expanded') !== 'false') return;
    const lv = Number(li.getAttribute('aria-level')) + 1;
    let after = li;
    for (const x of r.rows) {
      if (!['test', 'flow', 'describe'].includes(x.kind)) continue;
      // A flow shows its own name, the one a step runs it by; its code name is in the tooltip.
      const n = row({
        label: x.title ?? x.label,
        level: lv,
        expandable: x.kind === 'describe',
        path: [file, x.at],
        kind: x.kind === 'test' ? 'test-case' : x.kind === 'flow' ? 'flow-def' : 'describe',
        title: `${x.title ? `${x.title}: ${x.label}` : x.label} (line ${x.line})`,
      });
      n.dataset.of = file;
      n.dataset.at = x.at;
      if (x.kind !== 'describe') n.dataset.name = x.title ?? x.label;
      after.after(n);
      after = n;
    }
    // A file's setup (what it holds outside its tests: hooks, code, groups) opens as a tab too.
    if (!at) {
      const n = row({
        label: 'File setup',
        level: lv,
        expandable: false,
        path: [file, 'setup'],
        kind: 'setup',
        title: 'What the file holds outside its tests: hooks, code and groups (each test is one locked line)',
      });
      n.dataset.of = file;
      n.dataset.name = 'setup';
      after.after(n);
    }
    li.setAttribute('aria-expanded', 'true');
  }
  /** Fold or unfold a folder row of the Tests or Flows tree: the rows under it hide or show. */
  function foldFolder(li, fold = li.getAttribute('aria-expanded') === 'true') {
    li.setAttribute('aria-expanded', String(!fold));
    const lv = Number(li.getAttribute('aria-level'));
    const under = childrenOf(li);
    for (const n of under) {
      if (fold) n.dataset.folded = '1';
      else delete n.dataset.folded;
    }
    // Unfolded: a folder inside it that is folded keeps its own rows hidden.
    if (!fold)
      for (const n of under)
        if (n.dataset.folder && n.getAttribute('aria-expanded') === 'false') foldFolder(n, true);
  }
  /** A click on a file opens it (and shows what is in it); on a test or flow, opens it there. */
  async function openEntity(li, toggleOnly) {
    if (li.dataset.folder) return foldFolder(li);
    if (toggleOnly || li.dataset.kind === 'describe') {
      if (li.getAttribute('aria-expanded') === 'true') collapse(li);
      else await expandEntities(li);
      return;
    }
    if (li.dataset.file) {
      await app().open(li.dataset.file);
      if (li.getAttribute('aria-expanded') === 'false') await expandEntities(li);
      return;
    }
    try {
      await app().open(li.dataset.of, false, li.dataset.name);
    } catch {
      await app().open(li.dataset.of);
    }
  }
  for (const id of ['#file-list', '#flow-list']) {
    const ul = $(id);
    if (!ul) continue;
    ul.addEventListener('click', (e) => {
      const li = e.target.closest('[role=treeitem]');
      if (!li) return;
      e.preventDefault();
      for (const r of ul.querySelectorAll('[role=treeitem]')) r.tabIndex = -1;
      li.tabIndex = 0;
      openEntity(li, !!e.target.closest('.tl-box')).catch((err) => status(err.message, true));
    });
    treeKeys(ul, (li, enter) => openEntity(li, !enter).catch((err) => status(err.message, true)));
  }

  // ---- Data mode: the data folders and files; a file opens in the data editor ----
  const dataTree = () => $('#explorer-data');
  async function drawData() {
    const t = dataTree();
    await window.pbDocs.loadDataList();
    const list = window.pbDocs.dataFiles() ?? [];
    const wasOpen = new Set([...t.querySelectorAll('[aria-expanded="true"]')].map((li) => li.dataset.path));
    t.innerHTML = '';
    const ul = document.createElement('ul');
    ul.setAttribute('role', 'group');
    ul.className = 'tree';
    t.append(ul);
    // Folders first, then files; a row's path is its folders and the file's name (as a reference
    // reads it: users/alice for users/alice.yaml).
    const add = (dir, level, after) => {
      const inDir = list.filter((f) => (dir ? f.startsWith(`${dir}/`) : true));
      const rest = inDir.map((f) => (dir ? f.slice(dir.length + 1) : f));
      const subs = [...new Set(rest.filter((x) => x.includes('/')).map((x) => x.split('/')[0]))].sort();
      const here = rest.filter((x) => !x.includes('/')).sort();
      let at = after;
      const put = (li) => {
        if (at) at.after(li);
        else ul.append(li);
        at = li;
      };
      for (const d of subs) {
        const full = dir ? `${dir}/${d}` : d;
        const li = row({
          label: d,
          level,
          expandable: true,
          path: full.split('/'),
          kind: 'folder',
          title: `${full}/`,
        });
        li.dataset.dir = full;
        put(li);
        if (wasOpen.has(li.dataset.path)) {
          li.setAttribute('aria-expanded', 'true');
          at = add(full, level + 1, li);
        }
      }
      for (const f of here) {
        const full = dir ? `${dir}/${f}` : f;
        const li = row({
          // A data file is a key, as references read it: its suffix dropped.
          label: f.replace(/\.(ya?ml|json)$/i, ''),
          level,
          path: full.replace(/\.(ya?ml|json|xml)$/i, '').split('/'),
          kind: /\.(ya?ml|json|xml)$/i.test(f) ? 'data' : 'other',
          title: full,
        });
        li.dataset.datafile = full;
        put(li);
      }
      return at;
    };
    // The data folder itself is the root of the tree: right-click it for a new data file.
    const root = window.pbDocs.dataState().root;
    const top = row({
      label: root === '.' ? 'the project' : `${root}/`,
      level: 1,
      expandable: true,
      path: [],
      kind: 'folder',
      title: `${root === '.' ? 'The project' : `${root}/`}: the data folder (right-click it for a new data file)`,
    });
    top.dataset.dir = '';
    top.dataset.root = '1';
    top.setAttribute('aria-expanded', 'true');
    ul.append(top);
    add('', 2, top);
    if (!list.length) {
      const none = document.createElement('li');
      none.className = 'muted';
      none.textContent = 'No data files yet: right-click the data folder, or ＋ above';
      ul.append(none);
    }
    const first = ul.querySelector('[role=treeitem]');
    if (first) first.tabIndex = 0;
    window.pbTreeLines?.watch(ul);
  }
  /** A file opens its branch's tab; a folder opens its branch's tab too and unfolds here. */
  function openData(li, viaKey) {
    // The data folder: the whole data in its tab; it stays unfolded.
    if (li.dataset.root) {
      if (!viaKey) window.pbDocs.data().catch((err) => status(err.message, true));
      return;
    }
    // A data file opens its branch; any other file there (code, XML) opens as itself.
    if (li.dataset.datafile) {
      const f = li.dataset.datafile;
      const root = window.pbDocs.dataState().root;
      return (
        /\.(ya?ml|json)$/i.test(f)
          ? window.pbDocs.branch(`f:${f}`)
          : /\.xml$/i.test(f)
            ? window.pbDocs.dataFile(root === '.' ? f : `${root}/${f}`)
            : window.pbDocs.code(root === '.' ? f : `${root}/${f}`)
      ).catch((err) => status(err.message, true));
    }
    if (!viaKey) window.pbDocs.branch(`d:${li.dataset.dir}`).catch((err) => status(err.message, true));
    if (li.getAttribute('aria-expanded') === 'true' && !viaKey) return collapse(li);
    // A folder: its folders and files, one level.
    const dir = li.dataset.dir;
    const list = window.pbDocs.dataFiles() ?? [];
    const lv = Number(li.getAttribute('aria-level')) + 1;
    const rest = list.filter((f) => f.startsWith(`${dir}/`)).map((f) => f.slice(dir.length + 1));
    let at = li;
    for (const d of [...new Set(rest.filter((x) => x.includes('/')).map((x) => x.split('/')[0]))].sort()) {
      const n = row({
        label: d,
        level: lv,
        expandable: true,
        path: `${dir}/${d}`.split('/'),
        kind: 'folder',
        title: `${dir}/${d}/`,
      });
      n.dataset.dir = `${dir}/${d}`;
      at.after(n);
      at = n;
    }
    for (const f of rest.filter((x) => !x.includes('/')).sort()) {
      const full = `${dir}/${f}`;
      const n = row({
        label: f.replace(/\.(ya?ml|json)$/i, ''),
        level: lv,
        path: full.replace(/\.(ya?ml|json|xml)$/i, '').split('/'),
        kind: /\.(ya?ml|json|xml)$/i.test(f) ? 'data' : 'other',
        title: full,
      });
      n.dataset.datafile = full;
      at.after(n);
      at = n;
    }
    li.setAttribute('aria-expanded', 'true');
  }
  /** The data editor's unsaved files show a dot in this tree too. */
  function dataDirty(set) {
    for (const li of dataTree()?.querySelectorAll('[data-datafile]') ?? [])
      li.classList.toggle('dirty', set.has(li.dataset.datafile));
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
          detail: ['test', 'flow', 'call', 'types', 'profile'].includes(n.kind) ? n.kind : undefined,
          level: 1,
          expandable: n.kind === 'folder',
          path: [n.name],
          kind: n.kind,
          title: n.path,
        }),
      );
    const first = ul.querySelector('[role=treeitem]');
    if (first) first.tabIndex = 0;
    window.pbTreeLines?.watch(ul);
  }
  function expandFolder(li) {
    const n = nodeAt(pathOf(li));
    const lv = Number(li.getAttribute('aria-level')) + 1;
    let at = li;
    for (const c of n?.children ?? []) {
      const r = row({
        label: c.name,
        detail: ['test', 'flow', 'call', 'types', 'profile'].includes(c.kind) ? c.kind : undefined,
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
  /** Open a file: tests, flows and calls as blocks; data files in the data editor; any other in the code editor. */
  async function openFile(path) {
    const n = nodeAt(path);
    if (!n) return;
    if (n.kind === 'test' || n.kind === 'flow' || n.kind === 'call') return app().open(n.path);
    await window.pbDocs.loadDataList();
    const root = window.pbDocs.dataState().root;
    const inData =
      root === '.' ? n.path : n.path.startsWith(`${root}/`) ? n.path.slice(root.length + 1) : null;
    // A YAML, JSON or XML file anywhere opens as a tree; the ones that hold definitions (types,
    // profiles) open as code, and their entries are edited in the profile editor.
    if (n.kind === 'data' && /\.(ya?ml|json|xml)$/i.test(n.path))
      return inData !== null && !/\.xml$/i.test(n.path)
        ? window.pbDocs.data(inData)
        : window.pbDocs.dataFile(n.path);
    return window.pbDocs.code(n.path);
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
      if (m === 'tests') await drawTests();
      else if (m === 'flows') await listFlows();
      else if (m === 'data') await drawData();
      else if (m === 'files') await drawFiles();
      else if (m === 'definitions') await window.pbProfiles?.show();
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
  // Definitions live in the profile, the right panel: drawn from the start.
  setTimeout(() => {
    show(mode());
    show('definitions');
  }, 0);

  /** Open the data editor at a key path (search hits and references use this). */
  const revealData = (path) => window.pbDocs.revealKey(path);
  /** What the agent sees of the Explorer (wb.state) and can do with it (wb.explorer). */
  function state(m = mode()) {
    if (m === 'definitions') return { mode: m, ...window.pbProfiles.state() };
    const scope = m === 'tests' ? $('#files') : $(`#explorer [data-mode="${m}"]:not([role=tab])`);
    const rows = [...(scope?.querySelectorAll('[role=treeitem], li') ?? [])].filter((r) => !r.hidden);
    return {
      mode: m,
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
  /** Show the tree a pointer lives in: a mode of the Explorer, or the profile in the right panel. */
  function showMode(m) {
    if (m === 'definitions') window.pbShell.showProfile();
    else if (m !== mode()) window.pbShell.setExplorerMode(m);
  }
  const treeOf = (m) => (m === 'data' ? dataTree() : filesTree());
  async function rowAt(ptr, open) {
    const { mode: m, path } = pointer(ptr);
    // A defs: pointer: the profile editor shows that profile, kind or entry.
    if (m === 'definitions') return window.pbProfiles.reveal(path);
    showMode(m);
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
      // A data pointer past a file names keys inside it: the data editor opens there.
      if (!li && m === 'data') {
        await window.pbDocs.revealKey(path);
        return null;
      }
      if (!li) throw new Error(`no ${path.slice(0, k).join('/')} in the ${m} mode`);
      if ((k < path.length || open) && li.getAttribute('aria-expanded') === 'false') {
        if (m === 'data') openData(li, true);
        else expandFolder(li);
      }
    }
    return li;
  }
  async function drive(e) {
    // A defs: pointer answers with the profile editor it lives in (the right panel).
    const shown = [e.reveal, e.expand, e.collapse].some(
      (p) => typeof p === 'string' && /^(defs|definitions):/.test(p),
    )
      ? 'definitions'
      : undefined;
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
    return state(shown);
  }
  /** Open a project file by its path segments (the profile editor's jump to a file). */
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
    drawTests,
    dataDirty,
    /** The Data tab drawn again (after a folder or file is renamed on disk). */
    refreshData: () => {
      drawn.delete('data');
      return show('data', true);
    },
  };
})();
