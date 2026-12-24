/* The tabs of the main area: everything that opens in the middle is a tab with ✕. A test's tab is that
   test (file#test), not its file: two tests of one file are two tabs sharing the file's model.
   Switching away from a file with unsaved edits keeps them (its whole model is held here, per file) and
   brings them back when one of its tabs is chosen again, so nothing is lost, whoever opened the next
   one: an agent's wb.open never discards the person's edits. A tab is unsaved only while its file's
   content differs from the file on disk. Closing the last tab of a file with unsaved edits asks Save,
   Discard or Cancel; an agent cannot close one (wb.tab refuses). Past the maximum (a Workbench
   preference, 10 by default) the tab untouched longest closes, never one with unsaved edits. A tab can
   also hold a document of another kind (the data editor, a code file, the scratch area, Page and
   Record): its handler shows it in place of the canvas, says whether it has unsaved edits, and saves or
   drops them. Right-click a tab for Split right. */
(() => {
  const $ = (s) => document.querySelector(s);
  const app = () => window.pbApp;
  const ws = () => window.pbWorkspace;
  /**
   * @type {{file: string, key: string, test?: string, used: number, doc?: {label: string,
   *   dirty(): boolean, show(): void, hide(): void, save(): Promise<unknown>, discard?(): void}}[]}
   */
  const tabs = [];
  const DRAG_TAB = 'application/x-playblocks-tab';
  /** Per file of the canvas: the text it was opened or saved with, whether it differs, its held edits. */
  const files = new Map();
  const fileOf = (f) => {
    if (!files.has(f)) files.set(f, { baseline: '', dirty: false, held: undefined });
    return files.get(f);
  };
  let active = '';
  /**
   * The model as text with its keys in order, so a test laid out again from its blocks compares equal. What
   * the reader says of a step is none of the file's, and a block may give less of it back than the reader
   * said; of that, only a whenever row edited in its block is an edit.
   */
  const sorted = (v) => {
    if (Array.isArray(v)) return v.map(sorted);
    if (!v || typeof v !== 'object') return v;
    const said = v.kind === 'step' ? window.pbSaidByReader : [];
    const row = v.kind === 'step' && v.phrase?.row;
    return Object.fromEntries([
      ...Object.keys(v)
        .filter((k) => !said.includes(k))
        .sort()
        .map((k) => [k, sorted(v[k])]),
      ...(row ? [['row', sorted(row)]] : []),
    ]);
  };
  const modelText = () => {
    try {
      return JSON.stringify(sorted(app().currentModel()));
    } catch {
      return '';
    }
  };
  /** A tab by its key, or the first tab of a file (an agent names the file). */
  const find = (key) => tabs.find((t) => t.key === key) ?? tabs.find((t) => !t.doc && t.file === key);
  const dirtyOf = (t) => (t.doc ? t.doc.dirty() : !!files.get(t.file)?.dirty);
  const maxTabs = () => window.pbPrefs?.get('maxTabs') ?? 10;
  const labelOf = (t) => {
    if (t.doc) return t.doc.label;
    if (t.test === 'setup') return `${window.pbShortName ? window.pbShortName(t.file) : t.file} · setup`;
    return t.test?.split(' › ').at(-1) || (window.pbShortName ? window.pbShortName(t.file) : t.file);
  };
  function draw() {
    const bar = $('#tabs');
    if (!bar) return;
    bar.innerHTML = '';
    for (const t of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(t.key === active));
      b.dataset.tab = t.key;
      // A test's tab dragged to the canvas's right half opens in the right half (Split right).
      if (!t.doc) b.draggable = true;
      const dirty = dirtyOf(t);
      b.title =
        (t.doc?.title ?? (t.test ? `${t.file} › ${t.test === 'setup' ? 'File setup' : t.test}` : t.file)) +
        (dirty ? ' (unsaved edits)' : '');
      const name = document.createElement('span');
      name.textContent = labelOf(t);
      b.dataset.kind = t.doc ? (t.doc.kind ?? 'doc') : 'test';
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.textContent = dirty ? '●' : '';
      if (dirty) dot.title = 'Unsaved edits';
      const x = document.createElement('span');
      x.className = 'close';
      x.setAttribute('role', 'button');
      x.setAttribute('aria-label', `Close ${labelOf(t)}`);
      x.dataset.close = t.key;
      x.textContent = '×';
      b.append(name, dot, x);
      bar.append(b);
    }
    const dirty = [...new Set(tabs.filter(dirtyOf).map((t) => (t.doc ? t.doc.label : t.file)))];
    const s = $('#status-dirty');
    if (s) s.textContent = dirty.length ? `unsaved: ${dirty.join(', ')}` : '';
    const now = find(active);
    document.title = `${dirty.length ? '● ' : ''}PlayBlocks Workbench${now ? ` · ${labelOf(now)}` : ''}`;
    for (const a of document.querySelectorAll('#file-list [data-file], #flow-list [data-file]'))
      a.classList.toggle('dirty', !!files.get(a.dataset.file)?.dirty);
  }
  const activeFile = () => {
    const t = find(active);
    return t && !t.doc ? t.file : '';
  };
  /** Before another file replaces the canvas: keep the open file's unsaved edits, held per file. */
  function holdActive() {
    const f = activeFile();
    if (!f) return false;
    const m = fileOf(f);
    m.dirty = modelText() !== m.baseline;
    // As the blocks say it: what is written from it keeps its order.
    m.held = m.dirty ? structuredClone(app().currentModel()) : undefined;
    return m.dirty;
  }
  /** Close the tabs past the maximum: the one untouched longest first, never one with unsaved edits. */
  async function trim() {
    while (tabs.length > maxTabs()) {
      const old = tabs.filter((t) => t.key !== active && !dirtyOf(t)).sort((a, b) => a.used - b.used)[0];
      if (!old) return;
      await close(old.key, true).catch(() => {});
    }
  }
  /** A test has another title: its tab goes on as that test's. */
  function renamed(key, test) {
    const t = tabs.find((x) => x.key === key);
    if (!t) return;
    t.test = test;
    t.key = `${t.file}#${test}`;
    if (active === key) active = t.key;
    draw();
  }
  /** After a test of a file opened on the canvas: add or select its tab; bring back edits its file held. */
  async function opened(file, sameModel = false) {
    hideDocs();
    const key = app().viewKey?.() || file;
    const test = key.slice(file.length + 1) || undefined;
    const m = fileOf(file);
    const fresh = modelText();
    if (m.held) {
      const held = m.held;
      m.held = undefined;
      m.baseline = fresh;
      // The held edits are the whole file; the work area shows its current test of them.
      if (app().loadFull) await app().loadFull(held);
      else await window.pbBlocks.load(ws(), held);
      m.dirty = true;
    } else if (!sameModel || !m.baseline) {
      // Opened from the file on disk: that is its saved state.
      m.baseline = fresh;
      m.dirty = false;
    }
    let t = tabs.find((x) => x.key === key);
    if (!t) {
      t = { file, key, test, used: Date.now() };
      tabs.push(t);
    }
    t.used = Date.now();
    active = key;
    draw();
    await trim();
  }
  let timer;
  /** Whether the open file differs from the file on disk now. */
  function recheck() {
    const f = activeFile();
    if (!f) return;
    const m = fileOf(f);
    const d = modelText() !== m.baseline;
    if (d !== m.dirty) {
      m.dirty = d;
      draw();
      window.pbReportGui?.();
    }
  }
  function watch() {
    ws()?.addChangeListener((e) => {
      if (e.isUiEvent || !active) return;
      clearTimeout(timer);
      timer = setTimeout(recheck, 250);
    });
  }
  /**
   * The unsaved-edit choice, in place under the tab bar (never a modal); Cancel has the focus.
   * It belongs to the tab it asks about: that tab is shown while it asks, and going to another tab
   * (or closing another) answers Cancel, so the question never stays up naming a tab not shown.
   */
  let asking = '';
  function dropQuestion() {
    if (!asking) return;
    asking = '';
    $('#tab-guard .inline-bar')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
  }
  async function ask(t) {
    let host = $('#tab-guard');
    if (!host) {
      host = document.createElement('div');
      host.id = 'tab-guard';
      $('#tabs')?.after(host);
    }
    dropQuestion();
    if (t.key !== active) await select(t.key);
    asking = t.key;
    const name = t.doc?.title ?? (t.test ? `${t.file} › ${labelOf(t)}` : t.file);
    return window.pbInline.choose(host, 'Unsaved edits', `${name} has unsaved edits.`, [
      ['cancel', 'Cancel'],
      ['discard', 'Discard'],
      ['save', 'Save'],
    ]);
  }
  async function close(key, byAgent = false) {
    const t = find(key);
    if (!t) throw new Error(`no tab ${key}`);
    key = t.key;
    if (asking && asking !== key) dropQuestion();
    if (key === active) holdActive();
    // Another tab of the same file keeps its edits: only the file's last tab asks.
    const last = t.doc || !tabs.some((x) => x !== t && !x.doc && x.file === t.file);
    const dirty = dirtyOf(t);
    if (dirty && last) {
      if (byAgent) throw new Error(`${labelOf(t)} has unsaved edits: the person decides (save or discard)`);
      const choice = await ask(t);
      asking = '';
      if (choice === 'cancel') return { closed: false };
      if (choice === 'save') {
        if (t.doc) await t.doc.save();
        else {
          if (key !== active) await select(key);
          await app().save();
        }
      } else if (t.doc) t.doc.discard?.();
    }
    tabs.splice(tabs.indexOf(t), 1);
    if (!t.doc && last) files.delete(t.file);
    if (t.doc) t.doc.hide();
    t.doc?.closed?.();
    if (key === active) {
      active = '';
      const next = [...tabs].sort((a, b) => b.used - a.used)[0];
      if (next) await select(next.key);
      else {
        hideDocs();
        draw();
      }
    } else draw();
    return { closed: true };
  }
  async function select(key) {
    const t = find(key);
    if (!t) throw new Error(`no tab ${key}`);
    if (asking && asking !== t.key) dropQuestion();
    t.used = Date.now();
    if (t.key === active) return { active };
    if (t.doc) showDoc(t);
    else if (activeFile() === t.file && app().switchTest) await app().switchTest(t.test);
    else await app().open(t.file, true, t.test);
    return { active, dirty: dirtyOf(t) };
  }
  function state() {
    return {
      active: active || null,
      tabs: tabs.map((t) => ({
        file: t.file,
        ...(t.key !== t.file ? { key: t.key } : {}),
        ...(t.test ? { test: t.test } : {}),
        dirty: dirtyOf(t),
        ...(t.doc ? { kind: t.doc.kind ?? 'doc' } : {}),
      })),
    };
  }

  // ---- documents of other kinds (the data editor, code files) ----
  const main = () => document.querySelector('main');
  function hideDocs() {
    for (const t of tabs) if (t.doc) t.doc.hide();
    delete main()?.dataset.doc;
  }
  function showDoc(t) {
    // The canvas's own tab keeps its unsaved edits while a document shows in its place.
    if (active && !find(active)?.doc) holdActive();
    hideDocs();
    active = t.key;
    main().dataset.doc = t.doc.kind ?? 'doc';
    t.doc.show();
    draw();
  }
  /** Open (or bring forward) a document tab: key names it, handler shows and saves it. */
  function openDoc(key, handler) {
    let t = tabs.find((x) => x.key === key);
    if (!t) {
      t = { file: key, key, used: Date.now(), doc: handler };
      tabs.push(t);
    } else t.doc = handler;
    t.used = Date.now();
    showDoc(t);
    trim();
  }
  /** A document's edits changed: its dot and the window title follow. */
  function docChanged(key) {
    if (!tabs.find((x) => x.key === key)?.doc) return;
    draw();
  }
  const activeDoc = () => find(active)?.doc;
  /**
   * A dialog that is a place of its own (Settings, Run configurations, the query builder …) opens
   * as a tab of the main area, never as a pop-up: its showModal opens the tab, its close (OK,
   * Cancel) closes it, and closing the tab closes it.
   */
  function dialogTab(dlg) {
    if (!dlg || dlg.dataset.tabbed) return;
    dlg.dataset.tabbed = '1';
    const key = `dialog:${dlg.id}`;
    dlg.classList.add('doc-view', 'dialog-tab');
    document.querySelector('main')?.append(dlg);
    const handler = {
      kind: 'dialog',
      label: dlg.dataset.tabLabel,
      title: dlg.dataset.tabLabel,
      dirty: () => false,
      show() {
        dlg.classList.add('on');
        if (!dlg.open) HTMLDialogElement.prototype.show.call(dlg);
      },
      hide() {
        dlg.classList.remove('on');
      },
      async save() {},
      closed() {
        if (dlg.open) dlg.close();
      },
    };
    dlg.showModal = () => openDoc(key, handler);
    dlg.addEventListener('close', () => {
      if (tabs.some((t) => t.key === key)) close(key, true).catch(() => {});
    });
  }
  async function drive(e) {
    if (e.close) return { ...(await close(e.close, true)), ...state() };
    if (e.select) await select(e.select);
    return state();
  }
  function init() {
    $('#tabs')?.addEventListener('click', (e) => {
      const x = e.target.closest('[data-close]');
      if (x) {
        e.stopPropagation();
        close(x.dataset.close).catch((err) => app().status(err.message, true));
        return;
      }
      const b = e.target.closest('[data-tab]');
      if (b) select(b.dataset.tab).catch((err) => app().status(err.message, true));
    });
    $('#tabs')?.addEventListener('auxclick', (e) => {
      const b = e.target.closest('[data-tab]');
      if (b && e.button === 1) close(b.dataset.tab).catch((err) => app().status(err.message, true));
    });
    $('#tabs')?.addEventListener('dragstart', (e) => {
      const b = e.target.closest?.('[data-tab]');
      if (!b) return;
      e.dataTransfer.setData(DRAG_TAB, b.dataset.tab);
      e.dataTransfer.effectAllowed = 'copy';
    });
    const canvas = $('#blockly');
    canvas?.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types?.includes(DRAG_TAB)) return;
      const r = canvas.getBoundingClientRect();
      if (e.clientX > r.left + r.width / 2) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    canvas?.addEventListener('drop', (e) => {
      const key = e.dataTransfer?.getData(DRAG_TAB);
      if (!key) return;
      e.preventDefault();
      const t = find(key);
      if (t && !t.doc && !window.pbPane)
        window.pbSplit.open(t.file).catch((err) => app().status(err.message, true));
    });
    // Right-click a tab: Split right (its file in the right half), Close, Close the others.
    $('#tabs')?.addEventListener('contextmenu', (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      const t = find(b.dataset.tab);
      if (!t) return;
      const half = (fn) => () => fn().catch((err) => app().status(err.message, true));
      window.pbInline.menu(e, [
        ...(t.doc?.menu?.() ?? []),
        !t.doc &&
          !window.pbPane && [
            'Split right (open it in the right half)',
            half(() => window.pbSplit.open(t.file)),
          ],
        !t.doc &&
          window.pbPane && ['Move to the left half', half(() => window.parent.pbSplit.moveLeft(t.file))],
        ['Close', () => close(t.key)],
        tabs.length > 1 && [
          'Close the others',
          async () => {
            for (const x of tabs.filter((x) => x !== t)) await close(x.key);
          },
        ],
      ]);
    });
    window.addEventListener('beforeunload', (e) => {
      if (active) holdActive();
      if (tabs.some(dirtyOf)) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    watch();
  }
  init();
  for (const d of document.querySelectorAll('dialog[data-tab-label]')) dialogTab(d);
  window.pbTabs = {
    dialogTab,
    opened,
    renamed,
    holdActive,
    close,
    select,
    state,
    drive,
    openDoc,
    docChanged,
    activeDoc,
  };
})();
