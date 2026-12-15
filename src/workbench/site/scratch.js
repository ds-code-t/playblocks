/* The scratch area (GUI plan W14, Dan t220u): a canvas to try blocks and learn them, separate from
   the project's tests and never saved into the project. It is a panel over the canvas with its own
   Blockly workspace and the same block menu, marked "not saved". What is on it is kept in this
   browser (localStorage) across reloads until the person clears it (A-call, Q23); nothing is ever
   written under the project. "Try on the page" runs its sentence steps on the open session through
   the ordinary `step` op, as the Inspector's Try box does. */
(() => {
  const $ = (s) => document.querySelector(s);
  const KEY = 'pb.scratch.v1';
  const store = {
    get() {
      try {
        return JSON.parse(localStorage.getItem(KEY) || 'null');
      } catch {
        return null;
      }
    },
    set(v) {
      try {
        if (v) localStorage.setItem(KEY, JSON.stringify(v));
        else localStorage.removeItem(KEY);
      } catch {}
    },
  };
  const panel = document.createElement('section');
  panel.id = 'scratch-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Scratch area (not saved)');
  panel.innerHTML = `<header class="def-head"><strong>Scratch area</strong>
    <span class="muted" title="Nothing here is written into your project. It stays in this browser until you clear it.">not saved · stays in this browser</span>
    <span class="spacer"></span><span id="scratch-note" class="muted" role="status"></span>
    <button type="button" id="scratch-try" title="Run the sentence steps here on the open page">Try on the page</button>
    <button type="button" id="scratch-clear" title="Take everything off the scratch area">Clear</button>
    <button type="button" id="scratch-close" title="Back to the open file; the scratch area keeps what is on it">Close</button></header>
    <div id="scratch-ws"></div>`;
  $('main')?.append(panel);
  let ws;
  const changes = new Set();

  function keep() {
    if (!ws) return;
    store.set(window.Blockly.serialization.workspaces.save(ws));
  }
  /** The scratch area's root: the steps inside it are the ones tried; it is there even when cleared. */
  function root() {
    const B = window.pbBlocks;
    let r = ws.getTopBlocks(false).find((t) => t.type === 'pb_holder');
    if (!r) {
      r = ws.newBlock('pb_holder');
      r.initSvg();
      r.render();
      r.moveBy(16, 16);
    }
    B.setRoot(ws, r, 'Scratch area · not saved');
    return r;
  }
  function ensure() {
    if (ws) return ws;
    ws = window.Blockly.inject('scratch-ws', {
      toolbox: window.pbBlocks.TOOLBOX,
      theme: window.pbTheme,
      trashcan: true,
      zoom: { controls: true, wheel: true, startScale: 0.9 },
      move: { scrollbars: true, drag: true, wheel: false },
    });
    window.pbBlocks.enableNesting?.(ws);
    // Everything on it is kept as it lies (browser storage), loose values too.
    window.pbBlocks.watchRoot(ws, { keepsLoose: true });
    const saved = store.get();
    if (saved)
      try {
        window.Blockly.serialization.workspaces.load(saved, ws);
      } catch {
        store.set(null);
      }
    root();
    ws.addChangeListener((e) => {
      if (e.isUiEvent) return;
      keep();
      for (const f of changes) f();
    });
    return ws;
  }
  /** The sentence steps in the scratch area's root, top to bottom (a typed step's text; a sentence
      step or run block keeps its sentence once it has one). A block left loose beside it is not tried. */
  function sentences() {
    if (!ws) return [];
    const out = [];
    for (const b of root().getDescendants(true)) {
      let s;
      if (b.type === 'pb_step') s = b.getFieldValue('SENTENCE');
      else if (b.type === 'pb_phrase' || b.type === 'pb_run')
        s = window.pbBlocks.getData?.(b)?.sentence ?? (b.type === 'pb_run' ? b.sentence_?.() : undefined);
      if (s?.trim()) out.push(s.trim());
    }
    return out;
  }
  function state() {
    return {
      open: !panel.hidden,
      blocks: ws
        ? ws.getAllBlocks(false).map((b) => b.type)
        : (store.get()?.blocks?.blocks ?? []).map((b) => b.type),
      sentences: sentences(),
      saved: 'never into the project; kept in this browser until cleared',
    };
  }
  function open() {
    // Below the canvas tabs, so the open files stay in view; over the canvas bar and blocks.
    const tabs = $('#tabs');
    panel.style.top = `${tabs ? tabs.offsetTop + tabs.offsetHeight : 0}px`;
    panel.hidden = false;
    ensure();
    window.Blockly.svgResize(ws);
    window.pbReportGui?.();
    return state();
  }
  function close() {
    panel.hidden = true;
    window.pbReportGui?.();
    return state();
  }
  function clear() {
    ensure().clear();
    root();
    store.set(null);
    $('#scratch-note').textContent = 'Cleared.';
    return state();
  }
  async function tryOnPage() {
    const list = sentences();
    if (!list.length) throw new Error('no sentence step on the scratch area yet');
    for (const sentence of list) {
      await window.pbApi.call('step', { sentence });
      $('#scratch-note').textContent = `Ran: ${sentence}`;
    }
    return { ran: list };
  }
  $('#scratch-close').addEventListener('click', close);
  $('#help-scratch')?.addEventListener('click', () => open());
  $('#scratch-clear').addEventListener('click', clear);
  $('#scratch-try').addEventListener('click', () =>
    tryOnPage().catch((e) => {
      $('#scratch-note').textContent = e.message;
      window.pbApp?.status(e.message, true);
    }),
  );
  async function drive(e) {
    if (e.clear) clear();
    if (e.close) return close();
    if (e.open) return open();
    return state();
  }
  (window.pbGuiHandlers ??= {}).scratch = drive;
  window.pbScratch = {
    open,
    close,
    clear,
    state,
    sentences,
    tryOnPage,
    drive,
    onChange: (f) => changes.add(f),
    ws: () => ws,
  };
})();
