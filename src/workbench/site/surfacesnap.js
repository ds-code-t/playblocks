/* The composite snapshot of the Workbench window (GUI plan 8.9).
   Its main purpose is knowing exactly what the person sees when that matters (above all when there is
   confusion); also debugging PlayBlocks itself, and when the person asks. It is not for routine reads:
   wb.state and the other ops give the state.
   - Every part an agent may need carries stable data attributes (data-pb, data-pb-id, data-pb-kind,
     data-pb-label, data-pb-value, data-pb-selected), stamped by small hooks, never by rewriting blocks.
   - A hidden change counter moves on any click, key, edit, selection or view change. `wb.snap --since <n>`
     answers "same" for a few bytes when nothing moved.
   - Lean by default (what shows, in a few KB); `deep` adds every block with its fields and every row,
     with boxes. `html` gives the tagged parts as markup, so the existing snapshot reads (snapshot.query,
     select, snapshot.outline) work on it. Nothing here draws or changes what the person sees. */
(() => {
  let counter = 0;
  const bump = () => {
    counter++;
  };
  for (const t of ['click', 'keyup', 'input', 'change', 'focusin'])
    document.addEventListener(t, bump, { capture: true, passive: true });
  window.addEventListener('pb-explorer-mode', bump);
  window.addEventListener('pb-theme', bump);
  window.addEventListener('pb-opened', bump);

  const clip = (s, n = 60) => {
    const t = String(s ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    return t.length > n ? `${t.slice(0, n - 1)}…` : t;
  };
  const setAttrs = (el, a) => {
    if (!el) return;
    for (const [k, v] of Object.entries(a)) {
      const name = k === 'pb' ? 'data-pb' : `data-pb-${k}`;
      if (v === undefined || v === null || v === false) el.removeAttribute(name);
      else el.setAttribute(name, v === true ? '' : String(v));
    }
  };

  // ---- Blockly: blocks, fields and pills ----
  const workspaces = () => {
    const B = window.Blockly;
    const list = [];
    if (window.pbWorkspace) list.push({ name: 'canvas', ws: window.pbWorkspace });
    try {
      for (const ws of B?.Workspace?.getAll?.() ?? [])
        if (!ws.isFlyout && !list.some((x) => x.ws === ws))
          list.push({ name: ws.options?.parentWorkspace ? 'flyout' : `ws${list.length}`, ws });
    } catch {}
    return list.filter((x) => !x.ws.isFlyout && x.name !== 'flyout');
  };
  const selectedIds = () => {
    const out = new Set();
    try {
      const s = window.Blockly?.getSelected?.();
      if (s?.id) out.add(s.id);
    } catch {}
    for (const el of document.querySelectorAll('.pb-picked[data-id], .pb-selected[data-id]'))
      out.add(el.dataset.id);
    try {
      for (const id of window.pbSelection?.ids?.() ?? []) out.add(id);
    } catch {}
    return out;
  };
  /** The fields of a block: name, kind and value (pills say their kind). */
  function fieldsOf(b) {
    const out = [];
    for (const input of b.inputList ?? [])
      for (const f of input.fieldRow ?? []) {
        if (!f.name || !f.EDITABLE) continue;
        let value;
        try {
          value = f.getText?.() ?? f.getValue?.();
        } catch {}
        out.push({ name: f.name, value: clip(value, 80), field: f });
      }
    return out;
  }
  const kindOf = (b) => (b.type === 'pb_pill' ? 'pill' : b.type === 'pb_pos' ? 'position' : 'block');
  function stampBlocks() {
    const sel = selectedIds();
    for (const { name, ws } of workspaces()) {
      let blocks = [];
      try {
        blocks = ws.getAllBlocks(false);
      } catch {}
      for (const b of blocks) {
        const root = b.getSvgRoot?.();
        if (!root) continue;
        let label = '';
        try {
          label = b.toString(60);
        } catch {}
        // A block is a target a person can name: an item of the canvas with its words, so an outline of the page
        // (snap, human mode) lists it, and a click at its place reaches it.
        if (label) {
          root.setAttribute('role', 'treeitem');
          root.setAttribute('aria-roledescription', 'block');
          root.setAttribute('aria-label', label);
        }
        setAttrs(root, {
          pb: kindOf(b),
          id: b.id,
          type: b.type,
          ws: name,
          label: clip(label),
          selected: sel.has(b.id),
          collapsed: b.isCollapsed?.(),
        });
        for (const f of fieldsOf(b)) {
          const el = f.field.getSvgRoot?.();
          setAttrs(el, {
            pb: b.type === 'pb_pill' ? 'pill' : 'field',
            field: f.name,
            value: f.value,
            block: b.id,
          });
        }
      }
    }
  }
  let timer;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(stampBlocks, 120);
  };
  const watched = new WeakSet();
  function watchWorkspaces() {
    for (const { ws } of workspaces())
      if (!watched.has(ws)) {
        watched.add(ws);
        ws.addChangeListener((e) => {
          bump();
          if (!e.isUiEvent || e.type === window.Blockly?.Events?.SELECTED) later();
        });
      }
  }

  // ---- the rest of the window: menus, Explorer rows, tabs, the profile panel, chat, dialogs ----
  const REGIONS = [
    // A control by its command (wb.mark button:<command>); later kinds (a menu item, a chip) win.
    [
      'button',
      'button[data-command]:not([role=menuitem])',
      (el) => ({
        label: el.getAttribute('aria-label') || el.title || el.textContent,
        id: el.dataset.command,
      }),
    ],
    [
      'menu',
      '#menubar .menu',
      (el) => ({
        label: el.querySelector('.menu-btn')?.textContent,
        open: !el.querySelector('.menu-list')?.hidden,
      }),
    ],
    [
      'menuitem',
      '#menubar .menu-list [role=menuitem]',
      (el) => ({ label: el.textContent, id: el.id || el.dataset.command }),
    ],
    [
      'row',
      // A block of the profile's tree is palette:<type>, not a row.
      '#explorer [role=treeitem], #profile-editor [role=treeitem]:not([data-block]), #data-tree [role=treeitem]',
      (el) => ({
        label: el.querySelector(':scope > .name, :scope > .pf-twisty')?.textContent ?? el.textContent,
        id: el.dataset.path ?? el.dataset.file ?? el.dataset.id ?? el.dataset.branch,
        selected: el.getAttribute('aria-selected') === 'true' || el.classList.contains('active'),
      }),
    ],
    [
      'tab',
      '#tabs [data-tab]',
      (el) => ({
        label: el.dataset.tab,
        selected: el.getAttribute('aria-selected') === 'true',
        value: el.querySelector('.dirty') ? 'unsaved' : undefined,
      }),
    ],
    [
      // The views of the open test: Text, Blocks, Picture, Code (view:look-text …).
      'view',
      '#views [role=tab]',
      (el) => ({
        label: el.textContent,
        id: el.id,
        selected: el.getAttribute('aria-selected') === 'true',
      }),
    ],
    [
      'emode',
      '#explorer-modes [role=tab]',
      (el) => ({
        label: el.textContent,
        id: el.dataset.mode,
        selected: el.getAttribute('aria-selected') === 'true',
      }),
    ],
    [
      'message',
      '#chat .msg',
      (el) => ({
        label: el.textContent,
        id: el.dataset.id,
        value: el.classList.contains('agent') ? 'agent' : 'person',
      }),
    ],
    [
      'question',
      '#questions [data-q]',
      (el) => ({ label: el.firstElementChild?.textContent ?? el.textContent, id: el.dataset.q }),
    ],
    ['answer', '#questions [data-answer]', (el) => ({ label: el.dataset.answer, id: el.dataset.qid })],
    [
      'dialog',
      'dialog[open]',
      (el) => ({ label: el.querySelector('h1,h2,h3')?.textContent ?? el.id, id: el.id }),
    ],
    ['chip', '#control-chip, #question-chip', (el) => ({ label: el.textContent, id: el.id })],
    ['status', '#status, #status-agent', (el) => ({ label: el.textContent, id: el.id })],
    ['search', '#search', (el) => ({ value: el.value, id: 'search' })],
    ['hit', '#search-results [data-hit]', (el) => ({ label: el.textContent, id: el.dataset.hit })],
    ['panel', '#explorer, main, #side, #chat-panel', (el) => ({ id: el.id || el.tagName.toLowerCase() })],
  ];
  function stampRegions() {
    // A command's own control (File > Save's #save): named button:<command> too.
    for (const c of window.pbCommands ?? []) {
      const el = c.click ? document.querySelector(c.click) : null;
      if (el && !el.hasAttribute('data-command'))
        setAttrs(el, {
          pb: 'button',
          id: c.id,
          label: clip(el.getAttribute('aria-label') || el.title || el.textContent),
        });
    }
    for (const [kind, sel, read] of REGIONS)
      for (const el of document.querySelectorAll(sel)) {
        const a = read(el);
        setAttrs(el, {
          pb: kind,
          label: a.label !== undefined ? clip(a.label) : undefined,
          id: a.id,
          value: a.value,
          selected: a.selected,
          open: a.open,
        });
      }
  }

  // ---- reading it ----
  const visible = (el) => {
    if (!el?.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const s = getComputedStyle(el);
    return (
      s.visibility !== 'hidden' &&
      s.display !== 'none' &&
      r.bottom > 0 &&
      r.right > 0 &&
      r.top < innerHeight &&
      r.left < innerWidth
    );
  };
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  };
  const partOf = (el, deep) => {
    const p = { kind: el.getAttribute('data-pb') };
    for (const k of ['id', 'type', 'label', 'value', 'field', 'block', 'ws', 'mark', 'word'])
      if (el.hasAttribute(`data-pb-${k}`)) p[k] = el.getAttribute(`data-pb-${k}`);
    if (el.hasAttribute('data-pb-selected')) p.selected = true;
    if (el.hasAttribute('data-pb-open')) p.open = true;
    if (el.hasAttribute('data-pb-collapsed')) p.collapsed = true;
    if (deep) p.box = box(el);
    return p;
  };
  /** Where the caret is: the focused element and, in a text box, the caret offset. */
  function focus() {
    const a = document.activeElement;
    if (!a || a === document.body) return null;
    const f = { tag: a.tagName.toLowerCase(), ...(a.id ? { id: a.id } : {}) };
    const tagged = a.closest('[data-pb]');
    if (tagged) f.in = partOf(tagged, false);
    if (typeof a.selectionStart === 'number') f.caret = [a.selectionStart, a.selectionEnd];
    return f;
  }
  /** The time a snapshot may take, in milliseconds, lean and deep. Measured on Linux Chromium: a
   *  200-step file takes about 30 ms either way (282 KB deep); the budget leaves room for a slower
   *  machine and a larger file. Past it, the parts not read yet are left out and the reply says so. */
  const TIME_BUDGET = { lean: 1000, deep: 5000 };
  function snap(e = {}) {
    if (e.since !== undefined && Number(e.since) === counter) return { counter, same: true };
    const t0 = performance.now();
    const deep = !!e.deep;
    const budget = Number(e.within ?? (deep ? TIME_BUDGET.deep : TIME_BUDGET.lean));
    const late = () => performance.now() - t0 > budget;
    watchWorkspaces();
    stampBlocks();
    stampRegions();
    const stamped = performance.now() - t0;
    // What shows, plus every marked part even when it does not show (a palette block whose toolbox
    // category has closed, a row scrolled away): the agent always sees its own marks (HCR 68).
    const parts = [...document.querySelectorAll('[data-pb]')].filter(
      (el) => deep || visible(el) || el.hasAttribute('data-pb-mark'),
    );
    const lean = (p) => p.kind !== 'field' || deep;
    const read = [];
    let unread = 0;
    for (const el of parts) {
      if (late() && !el.hasAttribute('data-pb-mark')) {
        unread++;
        continue;
      }
      read.push(partOf(el, deep));
    }
    const out = {
      counter,
      size: [innerWidth, innerHeight],
      focus: focus(),
      file: document.body.dataset.opened ?? null,
      parts: read.filter(lean),
    };
    // The canvas's blocks nest: deep lists every block with its fields.
    let untold = 0;
    if (deep)
      out.blocks = workspaces().map(({ name, ws }) => ({
        ws: name,
        top: ws.getTopBlocks(true).map(function tree(b) {
          if (late()) {
            untold++;
            return { id: b.id, type: b.type };
          }
          const kids = b.getChildren(true);
          return {
            id: b.id,
            type: b.type,
            label: clip(b.toString?.(60) ?? ''),
            fields: fieldsOf(b).map(({ name, value }) => ({ name, value })),
            ...(kids.length ? { inside: kids.map(tree) } : {}),
          };
        }),
      }));
    out.ms = { stamp: Math.round(stamped), total: Math.round(performance.now() - t0), budget };
    if (unread || untold)
      out.late = {
        parts: unread,
        blocks: untold,
        how: 'the snapshot ran out of time: ask with --within <ms> for more, or narrow it (without --deep)',
      };
    const max = Number(e.max ?? (deep ? 2000 : 150));
    if (out.parts.length > max) {
      // The cut never drops a marked part.
      const keep = out.parts.slice(0, max);
      const marked = out.parts.slice(max).filter((p) => p.mark);
      out.more = out.parts.length - max - marked.length;
      out.parts = [...keep, ...marked];
    }
    out.marks = [...document.querySelectorAll('[data-pb-mark]')].map((el) => ({
      ...partOf(el, false),
      showing: visible(el),
    }));
    if (e.html)
      out.html = `<html><body>${parts
        .map((el) => {
          const a = [...el.attributes].filter(
            (x) => x.name.startsWith('data-pb') || x.name === 'id' || x.name === 'role',
          );
          return `<div ${a.map((x) => `${x.name}="${String(x.value).replace(/"/g, '&quot;')}"`).join(' ')}>${clip(el.textContent, 120).replace(/</g, '&lt;')}</div>`;
        })
        .join('')}</body></html>`;
    return out;
  }
  window.pbSurfaceSnap = {
    snap,
    counter: () => counter,
    stamp: () => (stampBlocks(), stampRegions()),
    drive: snap,
  };
  setTimeout(() => {
    watchWorkspaces();
    stampBlocks();
    stampRegions();
  }, 0);
})();
