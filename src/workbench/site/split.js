/* Split: two halves, each with its own tabs and its own canvas (locked 2026-12-16).
   The right half is the same editor once more, in a frame of its own (?pane=1): its tabs, its canvas,
   its Save and its undo are its own, and everything a half does works as in a window of one. The
   frame shows only the middle (tabs, canvas bar, canvas); the Explorer, the menus, the profile panel
   and the Chat stay the window's, and so does the agent's view of the window (wb.* reads and acts on
   the left half). A file is open in one half at a time: asking for it in the other shows it where
   it is. Blocks go from one half to the other by copy and paste. */
(() => {
  const params = new URLSearchParams(location.search);
  const PANE = params.has('pane');
  window.pbPane = PANE;
  const $ = (s) => document.querySelector(s);

  /** Copy and paste between the halves: one clipboard, kept by the window. A copy in one half
   *  pastes in the other; a paste after a copy in the same half is Blockly's own. */
  function bridgeClipboard(me, store) {
    document.addEventListener(
      'keydown',
      (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        const t = e.target;
        if (/^(input|textarea|select)$/i.test(t?.tagName ?? '') || t?.isContentEditable) return;
        const B = window.Blockly;
        const ws = window.pbWorkspace;
        const shared = store();
        if (!B || !ws || !shared) return;
        const k = e.key.toLowerCase();
        if (k === 'c' || k === 'x') {
          const b = B.common?.getSelected?.() ?? B.getSelected?.();
          if (b?.workspace === ws && b.type)
            shared.setClip({
              from: me,
              json: B.serialization.blocks.save(b, { addCoordinates: false, addNextBlocks: false }),
            });
        } else if (k === 'v') {
          const c = shared.clip();
          if (!c || c.from === me) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          B.Events.setGroup(true);
          try {
            const nb = B.serialization.blocks.append(c.json, ws);
            const m = ws.getMetricsManager?.().getViewMetrics(true);
            if (m) nb.moveBy(m.left + 40, m.top + 40);
            nb.select?.();
          } finally {
            B.Events.setGroup(false);
          }
        }
      },
      true,
    );
  }

  if (PANE) {
    document.body.classList.add('pb-pane');
    // The half closes when its last tab does.
    const watchEmpty = () => {
      const tabs = window.pbTabs;
      if (!tabs) return setTimeout(watchEmpty, 100);
      const close = tabs.close;
      tabs.close = async (...a) => {
        const r = await close(...a);
        if (r?.closed && !tabs.state().tabs.length)
          window.parent.postMessage({ pb: 'split-empty' }, location.origin);
        return r;
      };
    };
    watchEmpty();
    bridgeClipboard('right', () => window.parent.pbSplit);
    return;
  }

  const layout = () => $('#layout');
  const frame = () => $('#split-frame');
  const paneWin = () => frame()?.contentWindow;
  const ready = () => !!paneWin()?.pbTabs && paneWin()?.document.body.dataset.ready === '1';
  const isOpen = () => layout()?.dataset.split === 'on';
  /** The files a half has open, by its tabs. */
  const filesOf = (tabs) => new Set((tabs?.state().tabs ?? []).filter((t) => !t.kind).map((t) => t.file));
  const leftHas = (file) => filesOf(window.pbTabs).has(file);
  const rightHas = (file) => isOpen() && ready() && filesOf(paneWin().pbTabs).has(file);

  function show(on) {
    layout().dataset.split = on ? 'on' : 'off';
    $('#split-half').hidden = !on;
    $('.splitter[data-panel="split"]').hidden = !on;
  }
  async function waitReady() {
    for (let i = 0; i < 300 && !ready(); i++) await new Promise((r) => setTimeout(r, 50));
    if (!ready()) throw new Error('the right half did not open');
  }
  /** Open a file in the right half (a test file or a flow file). */
  async function open(file) {
    if (rightHas(file)) {
      await paneWin().pbTabs.select(file);
      return { half: 'right', file };
    }
    if (leftHas(file)) {
      // Moved across: its tab on the left closes first, asking about unsaved edits there.
      const r = await window.pbTabs.close(file);
      if (!r?.closed) return { half: 'left', file, kept: true };
    }
    if (!isOpen() || !paneWin()?.pbApp) {
      const q = new URLSearchParams(location.search);
      q.set('pane', '1');
      q.set('file', file);
      show(true);
      frame().src = `${location.pathname}?${q}`;
      await waitReady();
      for (let i = 0; i < 200 && !filesOf(paneWin().pbTabs).has(file); i++)
        await new Promise((r) => setTimeout(r, 50));
    } else {
      show(true);
      await paneWin().pbApp.open(file);
    }
    window.pbApp?.status?.(`Opened ${file} in the right half`);
    return { half: 'right', file };
  }
  /** Close the right half: each of its tabs closes, asking about unsaved edits as a tab does. */
  async function close() {
    if (!isOpen()) return { closed: true };
    if (ready()) {
      const tabs = paneWin().pbTabs;
      for (const t of [...tabs.state().tabs]) {
        const r = await tabs.close(t.key ?? t.file);
        if (!r?.closed) return { closed: false };
      }
    }
    show(false);
    frame().src = 'about:blank';
    return { closed: true };
  }
  /** Move a file from the right half back to the left. */
  async function moveLeft(file) {
    if (!rightHas(file)) return;
    const r = await paneWin().pbTabs.close(file);
    if (r?.closed) await window.pbApp.open(file);
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== paneWin()) return;
    if (e.data?.pb === 'split-empty') {
      show(false);
      frame().src = 'about:blank';
    }
  });
  // One clipboard for both halves: what one half copied, the other pastes.
  let clip = null;
  bridgeClipboard('left', () => window.pbSplit);
  // The splitter: drag to give one half more room.
  function dragSplitter() {
    const sp = $('.splitter[data-panel="split"]');
    if (!sp) return;
    sp.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sp.setPointerCapture(e.pointerId);
      const main = $('main').getBoundingClientRect();
      const half = $('#split-half').getBoundingClientRect();
      const total = main.width + half.width;
      // The frame would take the pointer while dragging over it.
      frame().style.pointerEvents = 'none';
      const move = (ev) => {
        const right = Math.min(total - 240, Math.max(240, half.right - ev.clientX));
        layout().style.setProperty('--shalf', `${Math.round(right)}px`);
      };
      const up = () => {
        frame().style.pointerEvents = '';
        sp.removeEventListener('pointermove', move);
        sp.removeEventListener('pointerup', up);
      };
      sp.addEventListener('pointermove', move);
      sp.addEventListener('pointerup', up);
    });
  }
  dragSplitter();
  window.pbSplit = {
    open,
    close,
    moveLeft,
    isOpen,
    leftHas,
    rightHas,
    clip: () => clip,
    setClip: (c) => {
      clip = c;
    },
    pane: paneWin,
  };
})();
