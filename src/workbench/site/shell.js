/* The Workbench shell: four panels (Explorer, Canvas, Profile, Chat) with
   splitters, collapse to a rail, a remembered layout, the menu bar and command palette over the
   one command registry (the program's commands, `pbCommands`), light, dark and system themes, density, the keyboard map,
   and `reveal()`, which opens whatever menu, tab, mode or panel holds an element. The layout lives
   in this browser only (principle 17: nothing here is written into the project); `wb.layout`
   reads and sets the same state, so an agent can arrange the window it shares with a person. */
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const store = {
    get(k) {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch {}
    },
  };
  // Versioned, per project (the window serves one project): an old or bad value falls back to defaults.
  const KEY = `pb.layout.v1:${location.host}`;
  // What the arrangement is chosen from, served by the program (tables.js): the Explorer mode, the theme,
  // the density and the view a test opens in, each with its values and its default.
  const CHOICES = window.pbWindowChoices;
  /** A value one of them takes. */
  const takes = (k, v) => CHOICES[k].values.some(([x]) => x === v);
  const DEFAULTS = {
    explorer: { size: 260, collapsed: false },
    inspector: { size: 340, collapsed: false },
    chat: { size: 240, collapsed: false },
    // Workbench preferences (Settings ▸ Workbench preferences): this browser's, never the project's.
    maxTabs: 10,
    ...Object.fromEntries(Object.entries(CHOICES).map(([k, c]) => [k, c.default])),
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function loadLayout() {
    try {
      const raw = JSON.parse(store.get(KEY) || 'null');
      if (!raw || typeof raw !== 'object') return clone(DEFAULTS);
      const out = clone(DEFAULTS);
      for (const p of ['explorer', 'inspector', 'chat'])
        if (raw[p] && typeof raw[p].size === 'number')
          out[p] = { size: raw[p].size, collapsed: !!raw[p].collapsed };
      if (raw.chat) out.chat = { ...out.chat, ...floatOf(raw.chat) };
      for (const k of Object.keys(CHOICES)) if (takes(k, raw[k])) out[k] = raw[k];
      if (Number.isInteger(raw.maxTabs) && raw.maxTabs >= 1) out.maxTabs = Math.min(50, raw.maxTabs);
      return out;
    } catch {
      return clone(DEFAULTS);
    }
  }
  // The Chat floats (moved, sized) or docks, and may be anchored near a block, row or control.
  // Kept with the layout in browser storage, never in the project.
  function floatOf(c) {
    const out = {};
    if (typeof c.floating === 'boolean') out.floating = c.floating;
    for (const k of ['x', 'y', 'w', 'h'])
      if (typeof c[k] === 'number' && Number.isFinite(c[k])) out[k] = Math.round(c[k]);
    if (typeof c.anchor === 'string' && c.anchor.startsWith('wb:')) out.anchor = c.anchor;
    if (c.anchor === null || c.anchor === '') out.anchor = null;
    if (typeof out.w === 'number') out.w = Math.max(240, Math.min(1400, out.w));
    if (typeof out.h === 'number') out.h = Math.max(120, Math.min(1000, out.h));
    return out;
  }
  let layout = loadLayout();
  const listeners = [];
  const save = () => store.set(KEY, JSON.stringify(layout));
  const LIMITS = { explorer: [160, 640], inspector: [220, 720], chat: [100, 900] };
  const clamp = (p, n) => Math.max(LIMITS[p][0], Math.min(LIMITS[p][1], Math.round(n)));

  // ---- applying the layout ----
  function apply() {
    const root = $('#layout');
    if (!root) return;
    root.style.setProperty('--explorer-w', `${layout.explorer.size}px`);
    root.style.setProperty('--right-w', `${layout.inspector.size}px`);
    root.style.setProperty('--chat-h', `${layout.chat.size}px`);
    root.dataset.explorer = layout.explorer.collapsed ? 'collapsed' : 'open';
    root.dataset.inspector = layout.inspector.collapsed ? 'collapsed' : 'open';
    root.dataset.chat = layout.chat.collapsed ? 'collapsed' : 'open';
    for (const sp of $$('.splitter:not([data-panel="split"])')) {
      const p = sp.dataset.panel === 'right' ? 'inspector' : sp.dataset.panel;
      if (layout[p]) sp.setAttribute('aria-valuenow', String(layout[p].size));
    }
    setTheme(layout.theme, false);
    document.documentElement.dataset.density = layout.density;
    setExplorerMode(layout.explorerMode, false);
    // Blockly measures its box: tell it the box changed.
    window.dispatchEvent(new Event('resize'));
    for (const f of listeners) f(state());
  }
  function state() {
    return clone(layout);
  }
  /** Change the layout (a partial patch), remember it, apply it. */
  function set(patch) {
    for (const p of ['explorer', 'inspector', 'chat'])
      if (patch[p]) {
        if (typeof patch[p].size === 'number') layout[p].size = clamp(p, patch[p].size);
        if (typeof patch[p].collapsed === 'boolean') layout[p].collapsed = patch[p].collapsed;
      }
    if (patch.chat) {
      const f = floatOf(patch.chat);
      Object.assign(layout.chat, f);
      // Docking ends floating and anchoring; anchoring floats it.
      if (f.floating === false) delete layout.chat.anchor;
      if (f.anchor) layout.chat.floating = true;
      if (f.anchor === null) delete layout.chat.anchor;
    }
    for (const k of Object.keys(CHOICES)) if (takes(k, patch[k])) layout[k] = patch[k];
    if (Number.isInteger(patch.maxTabs) && patch.maxTabs >= 1) layout.maxTabs = Math.min(50, patch.maxTabs);
    save();
    apply();
    return state();
  }
  /** The panels back to their sizes; the preferences (theme, tabs, first view) stay. */
  function reset() {
    const { maxTabs, firstView, theme } = layout;
    layout = { ...clone(DEFAULTS), maxTabs, firstView, theme };
    save();
    apply();
    return state();
  }
  const toggle = (p) => set({ [p]: { collapsed: !layout[p].collapsed } });

  // ---- theme ----
  const dark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  function setTheme(t, remember = true) {
    const theme = takes('theme', t) ? t : DEFAULTS.theme;
    const resolved = theme === 'system' ? (dark() ? 'dark' : 'light') : theme;
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
    const s = $('#status-theme');
    if (s) s.textContent = theme === 'system' ? `theme: system (${resolved})` : `theme: ${resolved}`;
    window.dispatchEvent(new CustomEvent('pb-theme', { detail: { theme, resolved } }));
    if (remember) set({ theme });
  }
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (layout.theme === 'system') setTheme('system', false);
  });

  // ---- explorer modes and inspector tabs ----
  function setExplorerMode(mode, remember = true) {
    const m = takes('explorerMode', mode) ? mode : DEFAULTS.explorerMode;
    for (const b of $$('#explorer-modes [role=tab]'))
      b.setAttribute('aria-selected', String(b.dataset.mode === m));
    for (const el of $$('#explorer [data-mode]:not([role=tab])')) el.hidden = el.dataset.mode !== m;
    window.dispatchEvent(new CustomEvent('pb-explorer-mode', { detail: { mode: m } }));
    if (remember) set({ explorerMode: m, explorer: { collapsed: false } });
  }
  /** Show the Profile panel (the right panel holds only the profile). */
  function showProfile() {
    if (layout.inspector.collapsed) set({ inspector: { collapsed: false } });
    window.dispatchEvent(new CustomEvent('pb-profile-shown'));
  }

  // ---- reveal: open what holds an element (menus, tabs, modes, collapsed panels) ----
  function reveal(target) {
    const el = typeof target === 'string' ? $(target) : target;
    if (!el) return false;
    const menu = el.closest('.menu-list');
    if (menu) openMenu(menu.closest('.menu'));
    if (el.closest('#page-tool') && !el.closest('#page-tool.on')) window.pbApp?.openPageTool();
    const mode = el.closest('#explorer [data-mode]:not([role=tab])');
    if (mode) setExplorerMode(mode.dataset.mode);
    if (el.closest('#explorer') && layout.explorer.collapsed) set({ explorer: { collapsed: false } });
    if (el.closest('#side') && layout.inspector.collapsed) set({ inspector: { collapsed: false } });
    if (el.closest('#chat-panel') && layout.chat.collapsed) set({ chat: { collapsed: false } });
    return true;
  }

  // ---- menus ----
  function closeMenus(except) {
    for (const m of $$('#menubar .menu')) {
      if (m === except) continue;
      const list = $('.menu-list', m);
      if (list) list.hidden = true;
      $('.menu-btn', m)?.setAttribute('aria-expanded', 'false');
    }
  }
  function openMenu(m) {
    if (!m) return;
    closeMenus(m);
    const list = $('.menu-list', m);
    list.hidden = false;
    $('.menu-btn', m).setAttribute('aria-expanded', 'true');
  }
  function wireMenus() {
    for (const m of $$('#menubar .menu')) {
      const btn = $('.menu-btn', m);
      const list = $('.menu-list', m);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (list.hidden) {
          openMenu(m);
          $('[role=menuitem]:not([disabled], [hidden])', list)?.focus({ preventScroll: true });
        } else closeMenus();
      });
      list.addEventListener('click', (e) => {
        // A click on a field inside a menu (Rows to run) keeps it open.
        if (e.target.closest('input, select, label')) return;
        if (e.target.closest('[role=menuitem]')) closeMenus();
      });
      list.addEventListener('keydown', (e) => {
        const items = $$('[role=menuitem]:not([disabled], [hidden])', list);
        const i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
        else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
        else if (e.key === 'Escape') {
          closeMenus();
          btn.focus();
        } else return;
        e.preventDefault();
      });
    }
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#menubar')) closeMenus();
    });
    // The run button's arrow opens the Run menu.
    $('#run-more')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const m = $('#menu-run')?.closest('.menu');
      if ($('.menu-list', m).hidden) openMenu(m);
      else closeMenus();
    });
  }

  // ---- commands ----
  const commands = () => (window.pbCommands || []).filter((c) => !c.off);
  const byId = (id) => commands().find((c) => c.id === id);
  /** The menu of the bar of that name; one of the project's own is made after the others. */
  function menuNamed(name) {
    const key = name.toLowerCase();
    const there = $$('#menubar .menu').find((m) => m.dataset.menu === key);
    if (there) return there;
    const m = document.createElement('div');
    m.className = 'menu';
    m.dataset.menu = key;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'menu-btn';
    btn.textContent = name;
    btn.setAttribute('role', 'menuitem');
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    const list = document.createElement('div');
    list.className = 'menu-list';
    list.setAttribute('role', 'menu');
    list.setAttribute('aria-label', name);
    list.hidden = true;
    m.append(btn, list);
    $('#menubar').append(m);
    return m;
  }
  /**
   * The menus as the project has the commands: the item of one it switches off, or lists in the palette
   * alone, is not there; one it says something of shows its words and its key, in the menu it is in; and
   * one of its own stands at the end of its menu.
   */
  function menusFollow() {
    for (const c of (window.pbCommands || []).filter((x) => x.off || x.own)) {
      const control = c.item ?? c.click;
      let item =
        c.own === 'new'
          ? undefined
          : $$('#menubar .menu-list [role=menuitem]').find(
              (el) => el.dataset.command === c.id || (control && el.matches(control)),
            );
      if (c.off || c.palette) {
        if (item) item.hidden = true;
        continue;
      }
      const list = $('.menu-list', menuNamed(c.menu));
      // The item of one that clicks is that control: one that does something else now has an item of its own.
      if (!item || (c.item && c.click !== c.item)) {
        const made = document.createElement('button');
        made.type = 'button';
        made.setAttribute('role', 'menuitem');
        made.dataset.command = c.id;
        if (item) {
          item.after(made);
          item.hidden = true;
        } else list.append(made);
        item = made;
      }
      if (item.parentElement !== list) list.append(item);
      item.textContent = c.title;
      if (!shortcutOf(c)) continue;
      const k = document.createElement('kbd');
      k.textContent = shortcutOf(c);
      item.append(' ', k);
    }
  }
  const PANELS = ['#explorer', 'main', '#side', '#chat-panel'];
  function focusPanel(which) {
    const order = ['explorer', 'canvas', 'inspector', 'chat'];
    let i = order.indexOf(which);
    if (which === 'next' || which === 'previous') {
      const cur = PANELS.findIndex((s) => document.activeElement?.closest(s));
      i = (cur + (which === 'next' ? 1 : order.length - 1)) % order.length;
    }
    const sel = PANELS[i];
    const name = order[i];
    if (
      name !== 'canvas' &&
      layout[name === 'explorer' ? 'explorer' : name === 'inspector' ? 'inspector' : 'chat'].collapsed
    )
      set({
        [name === 'explorer' ? 'explorer' : name === 'inspector' ? 'inspector' : 'chat']: {
          collapsed: false,
        },
      });
    const target =
      name === 'canvas'
        ? $('#blockly .blocklySvg') || $('#blockly')
        : $(`${sel} [role=tab][aria-selected=true], ${sel} input, ${sel} button, ${sel} textarea`);
    target?.focus?.();
    return name;
  }
  /** Run a command by id. Returns what it did, for wb.command. */
  function run(id) {
    const c = byId(id);
    if (!c) throw new Error(`no command "${id}" (wb.command lists them)`);
    if (c.click) {
      const el = $(c.click);
      if (!el) throw new Error(`the control for ${id} is not on the page`);
      if (el.disabled) throw new Error(`${c.title} is not available now`);
      reveal(el);
      el.click();
      closeMenus();
      return { command: id };
    }
    const [what, arg] = String(c.do).split(':');
    if (what === 'toggle') toggle(arg);
    else if (what === 'theme') setTheme(arg);
    else if (what === 'density') set({ density: layout.density === 'compact' ? 'comfortable' : 'compact' });
    else if (what === 'reset') reset();
    else if (what === 'explorer') setExplorerMode(arg);
    else if (what === 'profile') showProfile();
    else if (what === 'page') window.pbApp?.openPageTool();
    else if (what === 'prefs') openPrefs();
    else if (what === 'focus') focusPanel(arg);
    else if (what === 'search') $('#search')?.focus();
    else if (what === 'shortcuts') showShortcuts();
    else if (what === 'dashboard') $('#dashboard')?.click();
    else throw new Error(`the window does no "${c.do}" (${id})`);
    closeMenus();
    return { command: id, layout: state() };
  }
  function shortcutOf(c) {
    try {
      const own = JSON.parse(store.get('pb.shortcuts') || '{}');
      if (typeof own[c.id] === 'string') return own[c.id];
    } catch {}
    return c.shortcut;
  }
  /** A key pressed, as the program names one (`windowKey` in tables.ts): the Shift that types a sign is no part of it. */
  function keyName(e) {
    const digit = /^Digit\d$/.test(e.code || '');
    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey && (digit || e.key.length > 1 || /[\p{L} ]/u.test(e.key))) parts.push('Shift');
    let k = e.key;
    if (digit) k = e.code.slice(5);
    else if (k === ' ') k = 'Space';
    else if (k.length === 1) k = k.toUpperCase();
    parts.push(k);
    return parts.join('+');
  }
  function wireKeys() {
    document.addEventListener('keydown', (e) => {
      const typing = e.target.closest?.('input, textarea, select, [contenteditable=true]');
      const name = keyName(e);
      if (name === 'Escape') {
        closeMenus();
        $('#search-results') && ($('#search-results').hidden = true);
        return;
      }
      const c = commands().find((x) => shortcutOf(x) === name);
      if (!c) return;
      // A plain "?" typed into a field is a character, not the shortcuts list.
      if (typing && !/^(Ctrl|Alt|(Shift\+)?F\d)/.test(name)) return;
      e.preventDefault();
      try {
        run(c.id);
      } catch (err) {
        const s = $('#status');
        if (s) s.textContent = err.message;
      }
    });
  }
  function showShortcuts() {
    const d = $('#shortcuts-dialog');
    const t = $('#shortcuts-table');
    if (!d || !t) return;
    t.innerHTML = '';
    for (const c of commands().filter((x) => shortcutOf(x))) {
      const tr = document.createElement('tr');
      const k = document.createElement('td');
      const kb = document.createElement('kbd');
      kb.textContent = shortcutOf(c);
      k.append(kb);
      const n = document.createElement('td');
      n.textContent = c.title;
      tr.append(k, n);
      t.append(tr);
    }
    const extra = [
      ['/ or +', 'add a step after the selected one'],
      ['Tab', 'complete a word in a step'],
      ['Esc', 'close a menu or dialog'],
    ];
    for (const [k, v] of extra) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td><kbd></kbd></td><td></td>';
      tr.querySelector('kbd').textContent = k;
      tr.cells[1].textContent = v;
      t.append(tr);
    }
    d.showModal?.();
  }

  // ---- splitters ----
  function wireSplitters() {
    for (const sp of $$('.splitter:not([data-panel="split"])')) {
      const p = sp.dataset.panel === 'right' ? 'inspector' : sp.dataset.panel;
      const horizontal = sp.classList.contains('h');
      const sign = p === 'explorer' ? 1 : -1;
      sp.setAttribute('aria-valuemin', String(LIMITS[p][0]));
      sp.setAttribute('aria-valuemax', String(LIMITS[p][1]));
      sp.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sp.setPointerCapture?.(e.pointerId);
        const start = horizontal ? e.clientY : e.clientX;
        const was = layout[p].size;
        if (layout[p].collapsed) set({ [p]: { collapsed: false } });
        document.body.classList.add('resizing');
        const move = (ev) => {
          const d = (horizontal ? ev.clientY : ev.clientX) - start;
          layout[p].size = clamp(p, was + sign * d);
          apply();
        };
        const up = () => {
          document.body.classList.remove('resizing');
          sp.removeEventListener('pointermove', move);
          sp.removeEventListener('pointerup', up);
          save();
        };
        sp.addEventListener('pointermove', move);
        sp.addEventListener('pointerup', up);
      });
      sp.addEventListener('dblclick', () => toggle(p));
      sp.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 48 : 16;
        const grow = horizontal
          ? ['ArrowUp', 'ArrowDown']
          : sign > 0
            ? ['ArrowRight', 'ArrowLeft']
            : ['ArrowLeft', 'ArrowRight'];
        if (e.key === grow[0]) set({ [p]: { size: layout[p].size + step } });
        else if (e.key === grow[1]) set({ [p]: { size: layout[p].size - step } });
        else if (e.key === 'Enter') toggle(p);
        else return;
        e.preventDefault();
      });
    }
  }

  // ---- clicks on any [data-command], tabs, modes ----
  function wireClicks() {
    document.addEventListener('click', (e) => {
      const c = e.target.closest('[data-command]');
      if (c && !c.closest('#search-results')) {
        e.preventDefault();
        try {
          run(c.dataset.command);
        } catch (err) {
          const s = $('#status');
          if (s) s.textContent = err.message;
        }
      }
    });
    $('#explorer-modes')?.addEventListener('click', (e) => {
      const b = e.target.closest('[role=tab]');
      if (b) setExplorerMode(b.dataset.mode);
    });
    $('#question-chip')?.addEventListener('click', () => reveal('#questions'));
  }

  // ---- the command palette: ">" in the search box lists commands ----
  function wirePalette() {
    const box = $('#search');
    const out = $('#search-results');
    if (!box || !out) return;
    box.addEventListener('input', () => {
      if (!box.value.startsWith('>')) return;
      const q = box.value.slice(1).trim().toLowerCase();
      const hits = commands().filter((c) => !q || `${c.title} ${c.id} ${c.menu}`.toLowerCase().includes(q));
      out.innerHTML = '';
      for (const c of hits.slice(0, 50)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'option');
        b.dataset.run = c.id;
        b.textContent = `${c.menu} ▸ ${c.title}`;
        if (shortcutOf(c)) {
          const k = document.createElement('kbd');
          k.textContent = shortcutOf(c);
          b.append(' ', k);
        }
        out.append(b);
      }
      out.hidden = !hits.length;
      box.setAttribute('aria-expanded', String(!out.hidden));
    });
    out.addEventListener('click', (e) => {
      const b = e.target.closest('[data-run]');
      if (!b) return;
      out.hidden = true;
      box.value = '';
      try {
        run(b.dataset.run);
      } catch (err) {
        $('#status').textContent = err.message;
      }
    });
  }

  function init() {
    menusFollow();
    wireMenus();
    wireKeys();
    wireSplitters();
    wireClicks();
    wirePalette();
    apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // ---- Workbench preferences: a tab of the main area, kept in this browser ----
  const prefs = {
    get: (k) => layout[k],
    set(k, v) {
      set({ [k]: v });
      return layout[k];
    },
  };
  window.pbPrefs = prefs;
  let prefsView;
  function drawPrefs() {
    const { html, render } = window.pbLit;
    const options = (k) =>
      CHOICES[k].values.map(
        ([v, words]) => html`<option value=${v} ?selected=${layout[k] === v}>${words}</option>`,
      );
    render(
      html`<div class="doc-bar" role="toolbar" aria-label="Workbench preferences"><strong>Workbench preferences</strong>
          <span class="muted">This browser's, never written into the project.</span></div>
        <form class="prefs" @submit=${(e) => e.preventDefault()}>
          <label>Most tabs open at once <input type="number" min="1" max="50" .value=${String(layout.maxTabs)}
            @change=${(e) => {
              const n = Math.max(1, Math.min(50, Math.round(Number(e.target.value)) || DEFAULTS.maxTabs));
              set({ maxTabs: n });
            }}></label>
          <p class="muted">Past it, the tab untouched longest closes; never one with unsaved edits.</p>
          <label>Open tests in <select @change=${(e) => set({ firstView: e.target.value })}>${options('firstView')}</select></label>
          <label>Theme <select @change=${(e) => setTheme(e.target.value)}>${options('theme')}</select></label>
          <label>Density <select @change=${(e) => set({ density: e.target.value })}>${options('density')}</select></label>
          <p><button type="button" @click=${() => {
            reset();
            drawPrefs();
          }}>Reset the layout</button> <span class="muted">Panel sizes and what is folded.</span></p>
        </form>`,
      prefsView,
    );
  }
  /** Settings ▸ Workbench preferences, in its tab. */
  function openPrefs() {
    if (!prefsView) {
      prefsView = document.createElement('section');
      prefsView.className = 'doc-view';
      prefsView.id = 'prefs-view';
      prefsView.setAttribute('aria-label', 'Workbench preferences');
      $('main').append(prefsView);
    }
    window.pbTabs.openDoc('prefs', {
      kind: 'prefs',
      label: 'Workbench preferences',
      title: "This browser's Workbench preferences",
      dirty: () => false,
      show() {
        prefsView.classList.add('on');
        drawPrefs();
      },
      hide: () => prefsView.classList.remove('on'),
      async save() {},
    });
    return { opened: 'prefs' };
  }

  window.pbShell = {
    openPrefs,
    state,
    set,
    reset,
    toggle,
    run,
    reveal,
    setTheme,
    setExplorerMode,
    showProfile,
    commands: () =>
      commands().map((c) => ({ id: c.id, title: c.title, menu: c.menu, op: c.op, shortcut: shortcutOf(c) })),
    // An agent opens a menu to show it, and it stays open until closed or the person clicks away.
    openMenu: (name) => {
      const all = $$('#menubar .menu');
      const m = all.find((x) => x.dataset.menu === String(name).toLowerCase());
      if (!m) throw new Error(`no menu ${name} (${all.map((x) => x.dataset.menu).join(', ')})`);
      openMenu(m);
      return { menu: m.dataset.menu };
    },
    closeMenu: () => {
      closeMenus();
      return { menu: null };
    },
    openMenuName: () =>
      document.querySelector('#menubar .menu:has(.menu-list:not([hidden]))')?.dataset.menu ?? null,
    onChange: (f) => listeners.push(f),
  };
})();
