/* Canvas tabs (GUI plan W2, 8.4): one tab per open item, a dirty dot, an unsaved-change guard.
   Switching away from a tab with unsaved edits keeps them in the tab (its model is held here) and
   brings them back when the tab is chosen again, so nothing is lost, whoever opened the next file:
   an agent's wb.open never discards the person's edits. Closing a dirty tab asks Save, Discard or
   Cancel; an agent cannot close one (wb.tab refuses). Reloading the page with unsaved edits asks.
   A tab can also hold a document of another kind (the data editor, a code file): its handler shows
   it in place of the canvas and says whether it has unsaved edits, and saves or drops them. */
(() => {
  const $ = (s) => document.querySelector(s);
  const app = () => window.pbApp;
  const ws = () => window.pbWorkspace;
  /**
   * @type {{file: string, baseline: string, dirty: boolean, held?: object, doc?: {label: string,
   *   dirty(): boolean, show(): void, hide(): void, save(): Promise<unknown>, discard?(): void}}[]}
   */
  const tabs = [];
  let active = '';
  /** The model as text with its keys in order, so a test laid out again from its blocks compares equal. */
  const sorted = (v) =>
    Array.isArray(v)
      ? v.map(sorted)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, sorted(v[k])]),
          )
        : v;
  const modelText = () => {
    try {
      return JSON.stringify(sorted(app().currentModel()));
    } catch {
      return '';
    }
  };
  const find = (file) => tabs.find((t) => t.file === file);
  function draw() {
    const bar = $('#tabs');
    if (!bar) return;
    bar.innerHTML = '';
    for (const t of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(t.file === active));
      b.dataset.tab = t.file;
      b.title = (t.doc?.title ?? t.file) + (t.dirty ? ' (unsaved edits)' : '');
      const name = document.createElement('span');
      name.textContent = t.doc ? t.doc.label : window.pbShortName ? window.pbShortName(t.file) : t.file;
      if (t.doc) b.dataset.kind = t.doc.kind ?? 'doc';
      if (t.dirty) name.className = 'dirty';
      const x = document.createElement('span');
      x.className = 'close';
      x.setAttribute('role', 'button');
      x.setAttribute('aria-label', `Close ${t.file}`);
      x.dataset.close = t.file;
      x.textContent = '×';
      b.append(name, x);
      bar.append(b);
    }
    const dirty = tabs.filter((t) => t.dirty);
    const s = $('#status-dirty');
    if (s) s.textContent = dirty.length ? `unsaved: ${dirty.map((t) => t.file).join(', ')}` : '';
    document.title = `${dirty.length ? '● ' : ''}PlayBlocks Workbench${active ? ` · ${active}` : ''}`;
    for (const a of document.querySelectorAll('#file-list [data-file]'))
      a.classList.toggle('dirty', !!find(a.dataset.file)?.dirty);
  }
  /** Before another file replaces the canvas: keep the active tab's unsaved edits in the tab. */
  function holdActive() {
    const t = find(active);
    if (!t || t.doc) return false;
    const now = modelText();
    t.dirty = now !== t.baseline;
    if (t.dirty) t.held = JSON.parse(now);
    return t.dirty;
  }
  /** After a file opened: add or select its tab; bring back edits it held. */
  async function opened(file) {
    hideDocs();
    let t = find(file);
    const fresh = modelText();
    if (!t) {
      t = { file, baseline: fresh, dirty: false };
      tabs.push(t);
    } else if (t.held) {
      t.baseline = fresh;
      const held = t.held;
      t.held = undefined;
      // The held edits are the whole file; the work area shows its current test of them.
      if (app().loadFull) await app().loadFull(held);
      else await window.pbBlocks.load(ws(), held);
      t.dirty = true;
    } else {
      t.baseline = fresh;
      t.dirty = false;
    }
    active = file;
    draw();
  }
  let timer;
  function watch() {
    ws()?.addChangeListener((e) => {
      if (e.isUiEvent || !active) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const t = find(active);
        if (!t || t.doc) return;
        const d = modelText() !== t.baseline;
        if (d !== t.dirty) {
          t.dirty = d;
          draw();
          window.pbReportGui?.();
        }
      }, 250);
    });
  }
  /** The unsaved-edit choice, in place under the tab bar (Q27: never a modal); Cancel has the focus. */
  function ask(file) {
    let host = $('#tab-guard');
    if (!host) {
      host = document.createElement('div');
      host.id = 'tab-guard';
      $('#tabs')?.after(host);
    }
    return window.pbInline.choose(host, 'Unsaved edits', `${file} has unsaved edits.`, [
      ['cancel', 'Cancel'],
      ['discard', 'Discard'],
      ['save', 'Save'],
    ]);
  }
  async function close(file, byAgent = false) {
    const t = find(file);
    if (!t) throw new Error(`no tab ${file}`);
    if (file === active) holdActive();
    if (t.doc) t.dirty = t.doc.dirty();
    if (t.dirty) {
      if (byAgent) throw new Error(`${file} has unsaved edits: the person decides (save or discard)`);
      const choice = await ask(t.doc?.label ?? file);
      if (choice === 'cancel') return { closed: false };
      if (choice === 'save') {
        if (t.doc) await t.doc.save();
        else {
          if (file !== active) await app().open(file, true);
          await app().save();
        }
      } else if (t.doc) t.doc.discard?.();
    }
    tabs.splice(tabs.indexOf(t), 1);
    if (t.doc) t.doc.hide();
    if (file === active) {
      active = '';
      const next = tabs.at(-1);
      if (next?.doc) showDoc(next);
      else if (next) await app().open(next.file, true);
      else {
        hideDocs();
        draw();
      }
    } else draw();
    return { closed: true };
  }
  async function select(file) {
    if (file === active) return { active };
    const t = find(file);
    if (!t) throw new Error(`no tab ${file}`);
    if (t.doc) showDoc(t);
    else await app().open(file, true);
    return { active, dirty: !!find(file)?.dirty };
  }
  function state() {
    return {
      active: active || null,
      tabs: tabs.map((t) => ({
        file: t.file,
        dirty: t.dirty,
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
    active = t.file;
    main().dataset.doc = t.doc.kind ?? 'doc';
    t.doc.show();
    t.dirty = t.doc.dirty();
    draw();
  }
  /** Open (or bring forward) a document tab: key names it, handler shows and saves it. */
  function openDoc(key, handler) {
    let t = find(key);
    if (!t) {
      t = { file: key, baseline: '', dirty: false, doc: handler };
      tabs.push(t);
    } else t.doc = handler;
    showDoc(t);
  }
  /** A document's edits changed: its dot and the window title follow. */
  function docChanged(key) {
    const t = find(key);
    if (!t?.doc) return;
    t.dirty = t.doc.dirty();
    draw();
  }
  const activeDoc = () => find(active)?.doc;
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
    window.addEventListener('beforeunload', (e) => {
      if (active) holdActive();
      for (const t of tabs) if (t.doc) t.dirty = t.doc.dirty();
      if (tabs.some((t) => t.dirty)) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    watch();
  }
  init();
  window.pbTabs = { opened, holdActive, close, select, state, drive, openDoc, docChanged, activeDoc };
})();
