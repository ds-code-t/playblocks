/* PlayBlocks Workbench GUI. Everything here goes through registry operations, so an
   agent can do the same through the CLI or MCP. */
(() => {
  const { call, events } = window.pbApi;
  // Views are Lit templates (window.pbLit, vendored); Lit escapes every value.
  const { html, render: draw, live, repeat, nothing } = window.pbLit;
  const $ = (s) => document.querySelector(s);
  const status = (t, bad) => {
    $('#status').textContent = t || '';
    $('#status').className = bad ? 'bad' : '';
  };
  window.pbStatus = status;
  const state = { file: '', trailer: '', recorded: [], running: false };
  // CodeMirror editors over the two text areas; the text areas keep the value.
  const cm = window.pbCodeMirror;
  const editors = cm ? { edit: cm.attach($('#editor-text')), code: cm.attach($('#code-text')) } : {};
  const setText = (id, text, lang = 'code') => {
    const key = id === '#code-text' ? 'code' : 'edit';
    if (editors[key]) editors[key].set(text, lang);
    else $(id).value = text;
  };
  // The live dashboard is a page of the same hub.
  $('#dashboard').href = `/dashboard/?t=${window.PB?.token}`;

  // Graphite and amber: the workspace is a dark board the blocks stand out on.
  const THEME = Blockly.Theme.defineTheme('pb-graphite', {
    base: Blockly.Themes.Classic,
    componentStyles: {
      workspaceBackgroundColour: '#1a1e26',
      toolboxBackgroundColour: '#151920',
      toolboxForegroundColour: '#e8ebf1',
      flyoutBackgroundColour: '#212733',
      flyoutForegroundColour: '#e8ebf1',
      flyoutOpacity: 0.97,
      scrollbarColour: '#4a5366',
      scrollbarOpacity: 0.7,
      insertionMarkerColour: '#f5a524',
      insertionMarkerOpacity: 0.5,
      cursorColour: '#f5a524',
      selectedGlowColour: '#f5a524',
    },
    fontStyle: { family: 'system-ui, -apple-system, Segoe UI, sans-serif', weight: '500', size: 11 },
  });
  // The light theme pair: the same roles on a light board; the shell's theme switch picks one.
  const LIGHT = Blockly.Theme.defineTheme('pb-paper', {
    base: Blockly.Themes.Classic,
    componentStyles: {
      workspaceBackgroundColour: '#f4f5f7',
      toolboxBackgroundColour: '#ffffff',
      toolboxForegroundColour: '#1b1f27',
      flyoutBackgroundColour: '#ffffff',
      flyoutForegroundColour: '#1b1f27',
      flyoutOpacity: 0.97,
      scrollbarColour: '#aab2c0',
      scrollbarOpacity: 0.7,
      insertionMarkerColour: '#b86e00',
      insertionMarkerOpacity: 0.5,
      cursorColour: '#b86e00',
      selectedGlowColour: '#b86e00',
    },
    fontStyle: { family: 'system-ui, -apple-system, Segoe UI, sans-serif', weight: '500', size: 11 },
  });
  window.pbThemes = { dark: THEME, light: LIGHT };
  const themeNow = () => (document.documentElement.dataset.theme === 'light' ? LIGHT : THEME);
  // Every work area (the canvas, the definition editor, the scratch area …) takes the theme in force.
  Object.defineProperty(window, 'pbTheme', { get: themeNow, configurable: true });
  // No toolbox: the blocks to drag in are in the profile's tree, the right panel.
  const ws = Blockly.inject('blockly', {
    theme: themeNow(),
    trashcan: true,
    grid: { spacing: 22, length: 2, colour: '#2b3240', snap: true },
    zoom: { controls: true, wheel: true, startScale: 0.9 },
    move: { scrollbars: true, drag: true, wheel: false },
  });
  window.pbWorkspace = ws;
  // Undo and redo act on every change made before them. Blockly puts a change on the undo stack
  // only when it flushes its event queue (a frame, then a task), so an undo that ran sooner would
  // take back an older change. Every undo and redo (Ctrl+Z, the canvas menu, an agent's ws.undo)
  // comes through here and runs after that flush: frame callbacks, and timers of the same delay,
  // run in the order they were asked for. The promise says when it has run.
  const undoNow = ws.undo.bind(ws);
  ws.undo = (redo = false) =>
    new Promise((done) => {
      const run = () =>
        setTimeout(() => {
          try {
            undoNow(redo);
          } finally {
            done();
          }
        }, 0);
      try {
        requestAnimationFrame(run);
      } catch {
        run();
      }
    });
  window.pbBlocks.enableNesting?.(ws);
  window.pbSentence.watch(ws);
  // The look of the steps: Text (faint blocks, the step being edited in full) or Blocks.
  window.pbLook.watch(ws);
  // The sub-tabs of the open test: Text, Blocks, Picture, Code; exactly one shows.
  let subTab = window.pbLook.view;
  const showSubTabs = () => {
    for (const [id, v] of [
      ['#look-text', 'text'],
      ['#look-blocks', 'blocks'],
      ['#mode-picture', 'picture'],
      ['#code', 'code'],
    ])
      $(id)?.setAttribute('aria-selected', String(subTab === v));
  };
  showSubTabs();
  window.pbLook.onView((v) => {
    if (subTab === 'text' || subTab === 'blocks') subTab = v;
    showSubTabs();
  });
  /** Show one sub-tab of the open test (the others give way). */
  async function setSubTab(v) {
    if (v !== 'code' && !$('#code-view').hidden) {
      $('#code-view').hidden = true;
      $('#blockly').hidden = false;
    }
    if (v !== 'picture') window.pbPicture?.setMode('steps');
    subTab = v;
    if (v === 'text' || v === 'blocks') {
      window.pbLook.setView(v);
      Blockly.svgResize(ws);
    } else if (v === 'picture') await window.pbPicture?.open();
    else if (v === 'code') {
      const [{ text }] = await call('spec.emit', { model: currentModel() });
      setText('#code-text', text);
      $('#code-view').hidden = false;
      $('#blockly').hidden = true;
    }
    showSubTabs();
    return { view: subTab };
  }
  $('#look-text')?.addEventListener('click', () => setSubTab('text'));
  $('#look-blocks')?.addEventListener('click', () => setSubTab('blocks'));
  $('#mode-picture')?.addEventListener('click', () =>
    setSubTab('picture').catch((e) => status(e.message, true)),
  );
  /** Picture mode left on its own (a run opened, a step clicked): the steps' look shows again. */
  function pictureShown(on) {
    if (!on && subTab === 'picture') subTab = window.pbLook.view;
    if (on) subTab = 'picture';
    showSubTabs();
  }
  $('#undo')?.addEventListener('click', () => ws.undo(false));
  $('#redo')?.addEventListener('click', () => ws.undo(true));
  window.pbBlocks.watchRoot(ws, { note: (m) => status(m) });
  window.addEventListener('pb-theme', () => {
    for (const w of Blockly.Workspace.getAll())
      try {
        if (w.rendered && !w.isFlyout) w.setTheme(themeNow());
      } catch {}
  });
  // Blockly sizes itself to its box: a splitter or a collapsed panel changes the box.
  window.addEventListener('resize', () => Blockly.svgResize?.(ws));
  // And when its box is shown again after a document tab hid it (a hidden box measures nothing).
  new ResizeObserver(() => Blockly.svgResize?.(ws)).observe($('#blockly'));

  // ---- a code block edits in place: double-click opens a small editor inside the step ----
  let inline = null;
  /** Fold the open in-place editor back to its one line, its text kept in the block. */
  function foldInline() {
    if (!inline) return;
    const { block, host, before } = inline;
    inline = null;
    const v = host.querySelector('textarea').value;
    host.remove();
    if (v === before || block.isDisposed?.()) return;
    window.pbBlocks.setData(block, { ...window.pbBlocks.getData(block), code: v });
    block.setFieldValue(window.pbBlocks.firstLine(v), 'PREVIEW');
    // The text lives in the block's data, which Blockly does not watch: the tab looks again.
    window.pbTabs?.recheck();
  }
  function editInline(block) {
    foldInline();
    const d = window.pbBlocks.getData(block);
    const r = block.getSvgRoot().getBoundingClientRect();
    const host = document.createElement('div');
    host.className = 'code-inline';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-label', 'Custom code');
    host.style.left = `${Math.max(4, r.left)}px`;
    host.style.top = `${Math.max(4, r.top)}px`;
    host.style.minWidth = `${Math.max(320, r.width)}px`;
    const ta = document.createElement('textarea');
    ta.value = d.code ?? '';
    const bar = document.createElement('div');
    bar.className = 'code-inline-bar';
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = 'Open in file';
    open.title = 'The Code view of the file, at this line';
    const hint = document.createElement('span');
    hint.className = 'muted';
    hint.textContent = 'Click away to fold it back';
    bar.append(open, hint);
    host.append(ta, bar);
    document.body.append(host);
    const ed = window.pbCodeMirror?.attach(ta, 'code');
    inline = { block, host, before: ta.value };
    open.addEventListener('click', async () => {
      const first = (ta.value.split('\n')[0] ?? '').trim();
      foldInline();
      await setSubTab('code');
      const view = editors.code?.view;
      if (!view || !first) return;
      const at = view.state.doc.toString().indexOf(first);
      if (at >= 0) view.dispatch({ selection: { anchor: at }, scrollIntoView: true });
      view.focus();
    });
    ed?.focus();
    return host;
  }
  // Pointer, not mouse: the canvas takes its pointer events and no mouse event follows.
  document.addEventListener(
    'pointerdown',
    (e) => inline && !inline.host.contains(e.target) && foldInline(),
    true,
  );
  document.addEventListener('keydown', (e) => e.key === 'Escape' && inline && foldInline());
  $('#blockly').addEventListener('dblclick', (e) => {
    const g = e.target.closest?.('.blocklyDraggable[data-id]');
    const b = g && ws.getBlockById(g.dataset.id);
    if (b?.type === 'pb_code' && !b.isInFlyout) editInline(b);
  });

  // ---- editing data blocks, and viewing any block's code ----
  function editText(block) {
    const d = window.pbBlocks.getData(block);
    $('#editor-title').textContent = `${block.getFieldValue('FORMAT').toUpperCase()} value`;
    setText('#editor-text', d.text ?? '', block.getFieldValue('FORMAT'));
    $('#editor').returnValue = '';
    $('#editor').showModal();
    $('#editor').onclose = () => {
      if ($('#editor').returnValue !== 'ok') return;
      const v = $('#editor-text').value;
      if (block.getFieldValue('FORMAT') === 'json') {
        try {
          JSON.parse(v);
        } catch (e) {
          status(`Not valid JSON: ${e.message}`, true);
          return;
        }
      }
      d.text = v;
      window.pbBlocks.setData(block, d);
      block.setFieldValue(window.pbBlocks.firstLine(v), 'PREVIEW');
      window.pbTabs?.recheck();
    };
  }
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_edit_text',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Edit text…',
    preconditionFn: (s) =>
      s.block && (s.block.type === 'pb_code' || s.block.type === 'pb_data') ? 'enabled' : 'hidden',
    callback: (s) => (s.block.type === 'pb_code' ? editInline(s.block) : editText(s.block)),
    weight: 0,
  });
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_play_from',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Play from here (put the playhead here)',
    preconditionFn: (s) => (s.block && !s.block.outputConnection && window.pbPlayFrom ? 'enabled' : 'hidden'),
    callback: (s) => window.pbPlayFrom?.(s.block),
    weight: 1,
  });
  // A file's own blocks (a test, a group of tests, a flow) are not dragged from Blocks: a right-click
  // on the canvas adds one at the end of the open file, through its setup (where each test is one
  // line), then opens a new test to fill in.
  const FILE_BLOCKS = [
    ['pb_test', 'Add a test', 'TITLE', 'new test', (f) => !/(^|\/)flows\//.test(f)],
    ['pb_describe', 'Add a group of tests', 'TITLE', 'group', (f) => !/(^|\/)flows\//.test(f)],
    ['pb_flow', 'Add a flow', 'TITLE', 'New flow', (f) => /(^|\/)flows\//.test(f)],
  ];
  async function addToFile(type) {
    const [, , field, base] = FILE_BLOCKS.find(([t]) => t === type);
    if (!state.file) throw new Error('Open a file first: File ▸ New makes one');
    if (state.test !== window.pbTestView.SETUP) await switchTest(window.pbTestView.SETUP);
    const root = window.pbBlocks.rootOf(ws);
    const body = root?.getInput('BODY')?.connection;
    if (!body)
      throw new Error(`${state.file} has no place for a new ${type === 'pb_flow' ? 'flow' : 'test'}`);
    // A title no other block of the file has, so the new one opens by its name.
    const taken = new Set(ws.getAllBlocks(false).map((x) => x.getField(field) && x.getFieldValue(field)));
    let title = base;
    for (let n = 2; taken.has(title); n++) title = `${base} ${n}`;
    const b = ws.newBlock(type);
    b.setFieldValue(title, field);
    // A flow's name in code follows its title (New flow 2 → newFlow2).
    if (type === 'pb_flow')
      b.setFieldValue(
        title.replace(/\s+(\w)/g, (_, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toLowerCase()),
        'NAME',
      );
    b.initSvg();
    b.render();
    let last = body.targetBlock();
    while (last?.getNextBlock()) last = last.getNextBlock();
    (last ? last.nextConnection : body).connect(b.previousConnection);
    if (type === 'pb_test') await switchTest(title);
    else b.select?.();
    status(`Added ${title} to ${state.file}: save to keep it`);
  }
  for (const [i, [type, label, , , fits]] of FILE_BLOCKS.entries())
    Blockly.ContextMenuRegistry.registry.register({
      id: `pb_file_${type}`,
      scopeType: Blockly.ContextMenuRegistry.ScopeType.WORKSPACE,
      displayText: label,
      preconditionFn: (s) => (s.workspace === ws && state.file && fits(state.file) ? 'enabled' : 'hidden'),
      callback: () => addToFile(type).catch((e) => status(e.message, true)),
      weight: 20 + i,
    });
  // About a block: what it is, each word of its sentence, its styles, in a tab of the middle.
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_about_block',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'About this block',
    preconditionFn: (s) => (s.block ? 'enabled' : 'hidden'),
    callback: (s) => window.pbProfiles?.aboutBlock(s.block),
    weight: 1,
  });
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_view_code',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'View code',
    preconditionFn: () => 'enabled',
    callback: async (s) => {
      const m = window.pbBlocks.toModel(s.block);
      const [{ text }] = await call('spec.emit', {
        model: { blocks: [{ ...m, raw: undefined }], trailer: '' },
      });
      $('#editor-title').textContent = 'Code (read only here; edit in Code view)';
      setText('#editor-text', text.trim());
      $('#editor').showModal();
      $('#editor').onclose = null;
    },
    weight: 1,
  });

  // ---- pills: edit a value, its kind, its layers, defaults, position, and how it comes back ----
  // The model lives in pills.js (shared with the blocks and unit tested); this is the editor.
  const P = window.pbPills;
  const KIND_HELP = {
    plain: 'Plain text: the sentence stays plain English (a grey pill).',
    live: 'The same text made a variable ([[ ]] in the sentence): a live pill that can be dragged and reused.',
    value: 'A value with a type: text, a number, true/false, null, a list or an object.',
    ref: 'A reference: a name or a JSONata query over the data tree, saved values and step records.',
    file: 'A file under the data root, picked from the project; reach into it with a path after #.',
    key: 'A key declared in a file with $key, unique across the project.',
    page: 'The current page read as data: a snapshot of its elements, queried with JSONata.',
    step: 'Run one sentence inline and use what it returns.',
    mixed: 'Text with references inside it.',
    source: 'A value from a source (env, secret, config).',
    expr: 'Raw JSONata, passed exactly as written: no automatic backticks, no positions, no path reading.',
    current: 'Inside a repeat over a list: the item of this pass. A path reaches into it (current item.id).',
    loop: 'Inside a repeat: which pass this is, counting from 1.',
    reserved:
      'A reserved object, in capitals: $INITIATOR (the machine and the run, fixed for the run), $BROWSERS and $BROWSER (live: the open browsers, the one in focus), or one the project defines with defineConstant or defineLive.',
  };
  const OPTION_HELP = {
    layers:
      'Where a name is looked up, in order. Untick to skip a layer, drag to change the order. A changed order or a pinned layer marks the pill.',
    pick: 'What a saved name gives back: the latest value by default, or its history.',
    def: 'Used when nothing is found or the value is null.',
    ifEmpty: 'Used when the value is empty (blank text or an empty list).',
    required: 'Fail the step when nothing is found.',
    asJson:
      'Send the value as one string of JSON text instead of as data: for a service call field that needs an object written as text.',
    truth:
      'Read the value as true or false, wherever it is used: "is true" treats false, 0, "0", null, empty lists and objects, blank text and no/false/null/nil as false.',
    icase: 'Match the keys whatever their case (two keys that differ only by case are an error).',
    pos: 'Pick from every match: 2, a list (1,3), a range (3-7) or a mix, counted from 1.',
    reach: 'Reach into the result: a path after it (addr.city).',
  };
  const checkTimers = new WeakMap();
  /** Red on bad syntax: the hub checks the template (debounced per pill). */
  window.pbCheckPill = (block) => {
    clearTimeout(checkTimers.get(block));
    checkTimers.set(
      block,
      setTimeout(async () => {
        try {
          const [r] = await call('template.check', { text: block.text_ });
          block.setProblem_?.(r.problems[0] || '');
        } catch {
          // offline: no verdict
        }
      }, 250),
    );
  };
  /**
   * The value picker, grown from a value on the canvas. `io`: where the value is read and written
   * (a pill's whole text by default; one reference chip of a value block), and whether that write
   * makes its own undo event.
   */
  function editPill(block, io = { get: () => block.text_, set: (t) => block.setPill_(t) }) {
    const st = P.parse(io.get());
    if (st.kind === 'ref' && !st.wraps) st.wraps = [];
    // The pill editor is a magnifier, not a dialog (Dan, voice, about 3:40 PM: "a dialog demands a
    // commit action; a magnifier just shows more"): the pill grows in place on the canvas to show its
    // kind and value; every change applies to the block at once, one undo step for the whole visit
    // (Ctrl+Z), and clicking elsewhere or Esc shrinks it back.
    const mag = $('#pill-magnifier');
    const ref = () => st.kind === 'ref';
    let treePath = [];
    let filePath = '';
    let fileHits = [];
    let reservedList = [];
    let fieldHints;
    let tree = { parts: [] };
    const layersNow = () => st.layers ?? [...P.LAYERS];
    const wrap0 = () => (st.wraps ??= []).at(-1) ?? null;
    // Overlapping refreshes: a slow lookup must not redraw over a later edit. That redraw
    // replaced the layer checkbox while it was being clicked (pills, concurrency 8).
    let syncGen = 0;
    let sync = async (reload) => {
      const gen = ++syncGen;
      const fresh = () => gen === syncGen;
      // Reaching into a named step: its fields from the schema and past runs (no AI).
      const head = st.kind === 'ref' ? /^`?([^`.[]+)`?/.exec(String(st.base ?? '').trim())?.[1]?.trim() : '';
      if (head && head !== fieldHints?.name) {
        try {
          const suggested = await call('fields.suggest', {
            name: head,
            ...(state.file ? { file: state.file } : {}),
          });
          if (!fresh()) return;
          fieldHints = suggested[0];
        } catch {
          if (!fresh()) return;
          fieldHints = undefined;
        }
      } else if (!head) fieldHints = undefined;
      if (st.kind === 'reserved' && !reservedList.length)
        try {
          const list = await call('reserved.list');
          if (!fresh()) return;
          reservedList = list;
        } catch {}
      const text = P.write(st);
      if (!fresh()) return;
      if (reload === 'tree' || reload === true) {
        try {
          const loaded =
            st.kind === 'file' && filePath
              ? await call('data.tree', { file: filePath, path: treePath.join('/') })
              : await call('data.tree', { path: treePath.join('/') });
          if (!fresh()) return;
          tree = loaded[0];
        } catch (e) {
          if (!fresh()) return;
          tree = { parts: [], error: e.message };
        }
      }
      if (reload === 'files' || (reload === true && st.kind === 'file' && !filePath)) {
        try {
          const [r] = await call('data.files', { query: $('#pill-file-q').value });
          if (!fresh()) return;
          fileHits = r.files;
        } catch {
          if (!fresh()) return;
          fileHits = [];
        }
      }
      let problem = '';
      if (text.includes('{{')) {
        try {
          const [r] = await call('template.check', { text });
          if (!fresh()) return;
          problem = r.problems[0] || '';
        } catch {
          if (!fresh()) return;
        }
      }
      if (!fresh()) return;
      const changes = P.changes(st);
      draw(
        html`
          <select id="pill-kind" aria-label="Kind" @change=${(e) => {
            const k = e.target.value;
            const v = st.value ?? st.base ?? '';
            for (const x of Object.keys(st)) delete st[x];
            if (k === 'plain' || k === 'live') Object.assign(st, { kind: k, value: v });
            else if (k === 'value') Object.assign(st, { kind: 'value', type: 'text', value: v });
            else if (k === 'file') Object.assign(st, { kind: 'file', path: '', reach: '' });
            else if (k === 'current' || k === 'loop') Object.assign(st, { kind: k, path: '' });
            else if (k === 'reserved') Object.assign(st, { kind: k, name: 'INITIATOR', path: '' });
            else if (k === 'ref')
              Object.assign(st, { kind: 'ref', layers: null, base: v, wraps: [], pick: '' });
            else Object.assign(st, { kind: k, base: v });
            treePath = [];
            filePath = '';
            sync(true);
          }}>
            ${[
              ['plain', 'plain text (grey)'],
              ['live', 'text as a variable (live)'],
              ['value', 'value'],
              ['ref', 'reference (name or query)'],
              ['expr', 'expression (raw JSONata)'],
              ['file', 'file'],
              ['key', 'key'],
              ['page', 'the page as data'],
              ['step', 'a step inline'],
              ['current', 'current item (in a repeat)'],
              ['loop', 'loop count (in a repeat, from 1)'],
              ['reserved', 'reserved object ($INITIATOR, $BROWSER, ...)'],
              ...(st.kind === 'mixed' || st.kind === 'source' ? [[st.kind, st.kind]] : []),
            ].map(([v, l]) => html`<option value=${v} ?selected=${st.kind === v}>${l}</option>`)}
          </select>
          <span class="info" title=${KIND_HELP[st.kind] || ''}>ⓘ</span>
          ${
            st.kind === 'value'
              ? html`<label>Type <select id="pill-vtype" @change=${(e) => {
                  st.type = e.target.value;
                  if (st.type === 'list' && !String(st.value).startsWith('['))
                    st.value = `[${st.value ? JSON.stringify(st.value) : ''}]`;
                  sync();
                }}>${['text', 'number', 'bool', 'null', 'list', 'object'].map(
                  (t) =>
                    html`<option value=${t} ?selected=${st.type === t}>${t === 'bool' ? 'true / false' : t}</option>`,
                )}</select></label>`
              : ''
          }
          ${
            st.kind === 'value' && st.type === 'list'
              ? html`<div id="pill-list" class="chips">${P.listItems(st.value).map(
                  (it, n, all) => html`<span class="chip" draggable="true"
                  @dragstart=${(e) => e.dataTransfer.setData('text/plain', String(n))}
                  @dragover=${(e) => e.preventDefault()}
                  @drop=${(e) => {
                    e.preventDefault();
                    const from = Number(e.dataTransfer.getData('text/plain'));
                    const items = [...all];
                    const [x] = items.splice(from, 1);
                    items.splice(n, 0, x);
                    st.value = `[${items.join(', ')}]`;
                    sync();
                  }}>${it}<button type="button" title="Remove" @click=${() => {
                    st.value = `[${all.filter((_, k) => k !== n).join(', ')}]`;
                    sync();
                  }}>×</button></span>`,
                )}<input id="pill-list-add" placeholder="add an item, Enter" @keydown=${(e) => {
                  if (e.key !== 'Enter' || !e.target.value.trim()) return;
                  e.preventDefault();
                  const raw = e.target.value.trim();
                  const item = /^-?\d+(\.\d+)?$|^(true|false|null)$|^["'[{]/.test(raw)
                    ? raw
                    : JSON.stringify(raw);
                  st.value = `[${[...P.listItems(st.value), item].join(', ')}]`;
                  e.target.value = '';
                  sync();
                }}></div>`
              : ''
          }
          ${
            ['plain', 'live', 'value', 'mixed'].includes(st.kind) &&
            !(st.kind === 'value' && (st.type === 'list' || st.type === 'null'))
              ? html`<input id="pill-value" aria-label="Value" spellcheck="false" .value=${live(String(st.value ?? ''))}
                @input=${(e) => {
                  st.value = e.target.value;
                  sync();
                }}>`
              : ''
          }
          ${
            ['ref', 'key', 'page', 'step', 'source', 'expr'].includes(st.kind)
              ? html`<label>${st.kind === 'ref' ? 'Name or query' : st.kind === 'page' || st.kind === 'expr' ? 'Query' : st.kind === 'step' ? 'Sentence' : 'Key'}
                <input id="pill-value" spellcheck="false" .value=${live(st.base ?? '')} @input=${(e) => {
                  st.base = e.target.value;
                  sync();
                }}></label>`
              : ''
          }
          ${
            st.kind === 'current'
              ? html`<label>Path into it <input id="pill-current-path" placeholder="id, or leave empty for the whole item"
                  .value=${st.path ?? ''} @input=${(e) => {
                    st.path = e.target.value.trim();
                    sync();
                  }}></label>`
              : ''
          }
          ${
            st.kind === 'ref' && fieldHints?.known
              ? html`<div id="pill-fields"><span class="muted">Fields of ${fieldHints.name}${fieldHints.result ? ` (result: ${fieldHints.result})` : ''}:</span>
                ${fieldHints.fields.map(
                  (
                    f,
                  ) => html`<button type="button" class=${`chip ${f.from}`} title=${`${f.help ?? ''}${f.sample ? ` · e.g. ${f.sample}` : ''}${f.from === 'run' ? ' (seen in a past run)' : ''}`}
                    @click=${() => {
                      st.base = `${/\s/.test(fieldHints.name) ? `\`${fieldHints.name}\`` : fieldHints.name}.${f.path}`;
                      sync();
                    }}>${f.label}${f.sample ? html` <span class="muted">${f.sample}</span>` : ''}</button>`,
                )}</div>`
              : ''
          }
          ${
            st.kind === 'reserved'
              ? html`<label>Object <select id="pill-reserved" @change=${(e) => {
                  st.name = e.target.value;
                  sync();
                }}>${reservedList.map(
                  (r) =>
                    html`<option value=${r.name} ?selected=${st.name === r.name}>$${r.name} · ${r.kind}${r.builtIn ? '' : ` (${r.file || 'project'})`}</option>`,
                )}</select></label>
                <label>Path into it <input id="pill-reserved-path" placeholder=${reservedList.find((r) => r.name === st.name)?.example || 'leave empty for all of it'}
                  .value=${st.path ?? ''} @input=${(e) => {
                    st.path = e.target.value.trim();
                    sync();
                  }}></label>
                <p class="muted">${reservedList.find((r) => r.name === st.name)?.help || ''}</p>`
              : ''
          }
          ${
            st.kind === 'file'
              ? html`<fieldset id="pill-file"><legend>File <span class="info" title=${KIND_HELP.file}>ⓘ</span></legend>
                ${
                  filePath
                    ? html`<p><code>${filePath}</code> <button type="button" @click=${() => {
                        filePath = '';
                        st.path = '';
                        treePath = [];
                        sync(true);
                      }}>Choose another file</button></p>`
                    : html`<input id="pill-file-q" placeholder="search files" @input=${() => sync('files')}>
                    <ul class="tree">${fileHits.map(
                      (f) =>
                        html`<li><button type="button" class="file" @click=${() => {
                          filePath = f;
                          st.path = f;
                          treePath = [];
                          sync('tree');
                        }}>${f}</button></li>`,
                    )}</ul>`
                }
              </fieldset>`
              : ''
          }
          ${
            ref() || (st.kind === 'file' && filePath)
              ? html`<fieldset id="pill-tree"><legend>${st.kind === 'file' ? 'Inside the file' : 'The data tree'}</legend>
                <div class="crumbs"><button type="button" @click=${() => {
                  treePath = [];
                  sync('tree');
                }}>${st.kind === 'file' ? filePath : tree.root || 'data'}</button>${treePath.map(
                  (seg, n) =>
                    html` › <button type="button" @click=${() => {
                      treePath = treePath.slice(0, n + 1);
                      sync('tree');
                    }}>${seg}</button>`,
                )}</div>
                ${tree.error ? html`<p class="bad">${tree.error}</p>` : ''}
                <ul class="tree">${(tree.parts || []).map(
                  (x) => html`<li><button type="button" class=${x.kind} title=${x.preview}
                    @click=${() => {
                      treePath = [...treePath, x.name];
                      const path = P.joinPath(treePath);
                      if (st.kind === 'file') st.reach = treePath.join('.');
                      else st.base = path;
                      sync(x.kind === 'value' ? false : 'tree');
                    }}>${x.name}</button> <span class="muted">${x.kind === 'value' ? x.preview : x.kind}</span></li>`,
                )}</ul></fieldset>`
              : ''
          }
          ${
            ref()
              ? html`<fieldset id="pill-ref"><legend>Lookup</legend>
                <div>Layers <span class="info" title=${OPTION_HELP.layers}>ⓘ</span></div>
                <ol id="pill-layers" class="layers">${repeat(
                  // Keyed by layer: a row moves with its layer, so the box a person clicked stays
                  // that layer's box when the redraw moves it (an unticked layer goes last).
                  [...layersNow(), ...P.LAYERS.filter((l) => !layersNow().includes(l))],
                  (l) => l,
                  (l) => html`<li draggable="true" data-layer=${l}
                    @dragstart=${(e) => e.dataTransfer.setData('text/plain', l)}
                    @dragover=${(e) => e.preventDefault()}
                    @drop=${(e) => {
                      e.preventDefault();
                      const from = e.dataTransfer.getData('text/plain');
                      const on = layersNow().filter((x) => x !== from);
                      const at = on.indexOf(l);
                      on.splice(at < 0 ? on.length : at, 0, from);
                      st.layers = on.join() === P.LAYERS.join() ? null : on;
                      sync();
                    }}><label><input type="checkbox" .checked=${live(layersNow().includes(l))} @change=${(
                      e,
                    ) => {
                      let on = layersNow().filter((x) => x !== l);
                      if (e.target.checked) on = P.LAYERS.filter((x) => on.includes(x) || x === l);
                      st.layers = on.length === P.LAYERS.length && on.join() === P.LAYERS.join() ? null : on;
                      sync();
                    }}> ${l}</label> <span class="grip">⠿</span></li>`,
                )}</ol>
                ${
                  st.layers
                    ? html`<button type="button" @click=${() => {
                        st.layers = null;
                        sync();
                      }}>Standard order</button>`
                    : ''
                }
                <label>Gives back <select id="pill-pick" @change=${(e) => {
                  st.pick = e.target.value;
                  sync();
                }}>${[
                  ['', 'the latest value'],
                  ['all', 'every saved value (a list)'],
                  ['first', 'the first value'],
                  ['lastNonEmpty', 'the latest non-empty value'],
                  ['firstNonEmpty', 'the first non-empty value'],
                  ['firstNumber', 'the first number'],
                  ['count', 'how many values'],
                ].map(
                  ([v, l]) => html`<option value=${v} ?selected=${(st.pick || '') === v}>${l}</option>`,
                )}</select></label>
                <span class="info" title=${OPTION_HELP.pick}>ⓘ</span>
                <label><input id="pill-icase" type="checkbox" .checked=${live(!!st.ignoreCase)} @change=${(
                  e,
                ) => {
                  st.ignoreCase = e.target.checked;
                  sync();
                }}> ignore case</label> <span class="info" title=${OPTION_HELP.icase}>ⓘ</span>
                <label>Position # <input id="pill-pos" size="8" placeholder="all" .value=${live(wrap0()?.pos ?? '')} @change=${(
                  e,
                ) => {
                  const v = e.target.value.trim();
                  st.wraps = (st.wraps || []).filter((w) => w.reach);
                  if (v) {
                    try {
                      P.positionIndex(v);
                      st.wraps = [{ pos: v, ...(st.wraps[0] ? { reach: st.wraps[0].reach } : {}) }];
                    } catch (err) {
                      status(err.message, true);
                    }
                  }
                  sync();
                }}></label> <span class="info" title=${OPTION_HELP.pos}>ⓘ</span>
                <label>Then <input id="pill-reach" size="14" placeholder=".path" .value=${live(wrap0()?.reach ?? '')} @change=${(
                  e,
                ) => {
                  const v = e.target.value.trim().replace(/^\./, '');
                  const w = wrap0();
                  if (w) {
                    if (v) w.reach = v;
                    else delete w.reach;
                    if (!w.pos && !w.reach) st.wraps.pop();
                  } else if (v) st.wraps = [{ reach: v }];
                  sync();
                }}></label> <span class="info" title=${OPTION_HELP.reach}>ⓘ</span>
              </fieldset>`
              : ''
          }
          ${
            !['plain', 'live', 'value', 'mixed', 'file', 'page', 'expr'].includes(st.kind)
              ? html`<fieldset id="pill-defaults"><legend>Defaults</legend>
                <label>When missing or null <input id="pill-def" .value=${live(st.def ?? '')} @input=${(
                  e,
                ) => {
                  st.def = e.target.value || undefined;
                  sync();
                }}></label> <span class="info" title=${OPTION_HELP.def}>ⓘ</span>
                <label>When empty <input id="pill-empty" .value=${live(st.ifEmpty ?? '')} @input=${(e) => {
                  st.ifEmpty = e.target.value || undefined;
                  sync();
                }}></label> <span class="info" title=${OPTION_HELP.ifEmpty}>ⓘ</span>
                <label><input id="pill-required" type="checkbox" .checked=${live(!!st.required)} @change=${(
                  e,
                ) => {
                  st.required = e.target.checked;
                  sync();
                }}> required</label> <span class="info" title=${OPTION_HELP.required}>ⓘ</span>
                <label>True or false <select id="pill-truth" @change=${(e) => {
                  st.truth = e.target.value || undefined;
                  sync();
                }}>
                  ${[
                    ['', 'no (the value itself)'],
                    ['truthy', 'is true'],
                    ['hasValue', 'has a value'],
                    ['hasNoValue', 'has no value'],
                    ['asWritten', 'as written (JavaScript)'],
                  ].map(
                    ([v, l]) => html`<option value=${v} ?selected=${(st.truth ?? '') === v}>${l}</option>`,
                  )}
                </select></label> <span class="info" title=${OPTION_HELP.truth}>ⓘ</span>
                <label><input id="pill-asjson" type="checkbox" .checked=${live(!!st.asJson)} @change=${(
                  e,
                ) => {
                  st.asJson = e.target.checked || undefined;
                  sync();
                }}> as JSON text</label> <span class="info" title=${OPTION_HELP.asJson}>ⓘ</span>
              </fieldset>`
              : ''
          }
          ${changes.length ? html`<p class="changed">• Changed from the standard lookup: ${changes.join('; ')}</p>` : ''}
          ${problem ? html`<p id="pill-problem" class="bad">${problem}</p>` : ''}
          <p><code id="pill-text">${P.write(st)}</code></p>
          ${
            ref() || st.kind === 'key'
              ? html`<div id="pill-data-choices">Its data:
                  <button type="button" id="pill-delta" ?disabled=${!wholeItem()}
                    title=${wholeItem() ? 'A change for this step only, kept as changes on the reference: the original stays as it is, and later changes to it still come through' : 'For a whole data item ({{users}}): this reference reaches into one'} @click=${() =>
                      openData(String(st.base).trim(), (copy) =>
                        changeJustHere(copy),
                      )}>Change just here</button>
                  <button type="button" id="pill-copy" title="A copy of the data in this step, cut off from the original" @click=${() =>
                    openData((st.base || '').split(/[.[]/)[0], (copy) => {
                      for (const x of Object.keys(st)) delete st[x];
                      Object.assign(st, { kind: 'value', type: 'object', value: JSON.stringify(copy) });
                      sync();
                    })}>Make my own copy</button>
                  <button type="button" id="pill-data" title="Edit the data file itself: every step that uses it sees the change" @click=${() =>
                    openData((st.base || '').split(/[.[]/)[0])}>Edit the original</button></div>`
              : ''
          }
          ${deltaTree()}`,
        $('#pill-body'),
      );
    };
    /** A reference to a whole data item (a plain key, no path into it): what a delta is made on. */
    const wholeItem = () => st.kind === 'ref' && /^[\w$-]+$/.test(String(st.base ?? '').trim());
    /** The delta a pill holds ({{({"$delta": …})}}), or undefined. */
    function deltaOf() {
      if (st.kind !== 'expr') return undefined;
      try {
        const d = JSON.parse(String(st.base ?? '').replace(/^\(|\)$/g, ''));
        return d && typeof d === 'object' && typeof d.$delta === 'string' ? d : undefined;
      } catch {
        return undefined;
      }
    }
    /** A delta's changes as a tree: each path's parts nested, the change at its leaf. */
    function deltaTree() {
      const d = deltaOf();
      if (!d) return '';
      const root = {};
      for (const c of d.changes ?? []) {
        let at = root;
        const parts = String(c.path ?? '').split('.');
        for (const [k, p] of parts.entries()) {
          at[p] ??= {};
          if (k === parts.length - 1) at[p].$change = c;
          at = at[p];
        }
      }
      const said = (c) =>
        c.op === 'set' ? `set to ${JSON.stringify(c.value)}` : c.op === 'delete' ? 'taken out' : c.op;
      const tree = (o) =>
        html`<ul>${Object.entries(o)
          .filter(([k]) => k !== '$change')
          .map(
            ([k, v]) =>
              html`<li><code>${k}</code>${v.$change ? html` <span class="muted">${said(v.$change)}</span>` : ''}${tree(v)}</li>`,
          )}</ul>`;
      return html`<fieldset id="pill-delta-tree"><legend>Changed just here, on <code>${d.$delta}</code></legend>${tree(root)}</fieldset>`;
    }
    /** The copy's differences from the original, as changes on the reference: a delta. */
    async function changeJustHere(copy) {
      const ref = String(st.base ?? st.path ?? '').trim();
      try {
        const [o] = await call('delta.make', { ref, changes: [] });
        const changes = [];
        const walk = (a, b, at) => {
          if (
            a &&
            b &&
            typeof a === 'object' &&
            typeof b === 'object' &&
            !Array.isArray(a) &&
            !Array.isArray(b)
          ) {
            for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
              const p = at ? `${at}.${k}` : k;
              if (!(k in b)) changes.push({ op: 'delete', path: p });
              else walk(a[k], b[k], p);
            }
            return;
          }
          if (JSON.stringify(a) !== JSON.stringify(b)) changes.push({ op: 'set', path: at, value: b });
        };
        walk(o.value, copy, '');
        const [r] = await call('delta.make', { ref, changes });
        for (const x of Object.keys(st)) delete st[x];
        Object.assign(st, { kind: 'expr', base: `(${P.spacedJson(r.delta)})` });
        sync();
      } catch (e) {
        status(e.message, true);
      }
    }
    // Each change goes straight into the block, as one undoable event group for the whole visit.
    const group = Blockly.utils.idGenerator.genUid();
    let applied = io.get();
    const apply = () => {
      const text = P.write(st);
      if (text === applied || block.isDisposed?.()) return;
      if (io.ownEvents) {
        Blockly.Events.setGroup(group);
        try {
          io.set(text);
          applied = text;
        } finally {
          Blockly.Events.setGroup(false);
        }
        return;
      }
      const before = Blockly.Events.BlockChange.getExtraBlockState_(block);
      // Every event of the change (the label field too) joins the visit's group.
      Blockly.Events.setGroup(group);
      try {
        io.set(text);
        applied = text;
        Blockly.Events.fire(
          new (Blockly.Events.get(Blockly.Events.BLOCK_CHANGE))(
            block,
            'mutation',
            null,
            before,
            Blockly.Events.BlockChange.getExtraBlockState_(block),
          ),
        );
      } finally {
        Blockly.Events.setGroup(false);
      }
    };
    const syncAndApply = sync;
    sync = async (reload) => {
      await syncAndApply(reload);
      apply();
    };
    // Grown from the pill itself, where it is on the canvas.
    const place = () => {
      const r = block.getSvgRoot().getBoundingClientRect();
      mag.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - 380))}px`;
      mag.style.top = `${Math.max(4, r.top - 4)}px`;
      mag.style.minWidth = `${Math.max(r.width, 260)}px`;
    };
    const close = () => {
      if (mag.hidden) return;
      mag.hidden = true;
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', esc, true);
      window.pbPillOpen = null;
      // Focus goes back to the canvas, so Ctrl+Z reaches it at once (Grok r2, steps34.e2e.ts:179).
      try {
        Blockly.getFocusManager?.().focusTree(ws);
      } catch {
        ws.getParentSvg()?.focus?.();
      }
    };
    const outside = (e) => {
      // The data dialog the picker opened is part of the visit.
      if (mag.contains(e.target) || e.target.closest?.('#data-dialog')) return;
      close();
    };
    const esc = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.pbPillOpen?.close();
    mag.dataset.block = block.id;
    mag.hidden = false;
    place();
    window.pbPillOpen = { close, block };
    setTimeout(() => {
      document.addEventListener('pointerdown', outside, true);
      document.addEventListener('keydown', esc, true);
    }, 0);
    syncAndApply(true);
    $('#pill-kind')?.focus();
  }
  /**
   * The data a key points to (decision 51): always opens locked. Unlocking warns that every test
   * using it is affected, then edits the original in place; or make a copy (sandboxed until the
   * step is saved). A copy cannot keep an explicit $key (keys are unique): remove it (the default)
   * or give it a new key, red until unique. "Rename everywhere" lists every place first.
   */
  // ---- data files as blocks ----
  // The file stays YAML or JSON on disk; here it shows in block style. A list of records with the
  // same simple fields is a table; other simple nested data folds open, each block with its key on
  // top and a small type label; irregular or deeply nested data is its JSON in a small editor.
  const kindOf = (v) =>
    v === null
      ? 'null'
      : Array.isArray(v)
        ? 'list'
        : typeof v === 'object'
          ? 'map'
          : typeof v === 'boolean'
            ? 'true/false'
            : typeof v;
  const scalar = (v) => v === null || typeof v !== 'object';
  function depth(v) {
    if (scalar(v)) return 0;
    return 1 + Math.max(0, ...Object.values(v).map(depth));
  }
  /** A list of records whose fields are all simple values: shown as a table. */
  function isTable(v) {
    return (
      Array.isArray(v) &&
      v.length > 0 &&
      v.every((r) => r && typeof r === 'object' && !Array.isArray(r) && Object.values(r).every(scalar))
    );
  }
  /** Mixed lists, lists of lists, or deep nesting: shown as JSON text. */
  function irregular(v) {
    if (scalar(v)) return false;
    if (depth(v) > 4) return true;
    if (Array.isArray(v)) {
      if (isTable(v) || v.every(scalar)) return false;
      const kinds = new Set(v.map(kindOf));
      return kinds.size > 1 || v.some(Array.isArray);
    }
    return false;
  }
  function parseScalar(text, was) {
    if (typeof was === 'number' && text.trim() !== '' && !Number.isNaN(Number(text))) return Number(text);
    if (typeof was === 'boolean' && /^(true|false)$/.test(text)) return text === 'true';
    if (was === null && text === 'null') return null;
    return text;
  }
  function dataBlocks(root, onChange, editable) {
    const set = (path, v) => {
      if (!path.length) return onChange(v);
      let o = root;
      for (const k of path.slice(0, -1)) o = o[k];
      o[path.at(-1)] = v;
      onChange(root);
    };
    const label = (k, v) => html`<span class="dkey">${k}</span> <span class="dtype">${kindOf(v)}</span>`;
    const node = (k, v, path) => {
      if (scalar(v))
        return html`<div class="dblock dscalar" data-path=${path.join('.')}>${label(k, v)}
          <input .value=${live(v === null ? 'null' : String(v))} ?readonly=${!editable()} @change=${(e) =>
            set(path, parseScalar(e.target.value, v))}></div>`;
      if (irregular(v))
        return html`<details class="dblock" open data-path=${path.join('.')}><summary>${label(k, v)} <span class="muted">(irregular: as JSON)</span></summary>
          <textarea class="djson" spellcheck="false" ?readonly=${!editable()} .value=${live(JSON.stringify(v, null, 2))} @change=${(
            e,
          ) => {
            try {
              set(path, JSON.parse(e.target.value));
              e.target.classList.remove('bad-input');
            } catch {
              e.target.classList.add('bad-input');
            }
          }}></textarea></details>`;
      if (isTable(v)) {
        const cols = [...new Set(v.flatMap((r) => Object.keys(r)))];
        return html`<details class="dblock" open data-path=${path.join('.')}><summary>${label(k, v)} <span class="muted">table, ${v.length} rows</span></summary>
          <table class="grid dtable"><thead><tr>${cols.map((c) => html`<th>${c}</th>`)}</tr></thead><tbody>${v.map(
            (r, i) =>
              html`<tr>${cols.map(
                (c) =>
                  html`<td><input .value=${live(r[c] === undefined ? '' : r[c] === null ? 'null' : String(r[c]))} ?readonly=${!editable()} @change=${(
                    e,
                  ) => {
                    if (e.target.value === '' && r[c] === undefined) return;
                    r[c] = parseScalar(e.target.value, r[c]);
                    onChange(root);
                  }}></td>`,
              )}</tr>`,
          )}</tbody></table></details>`;
      }
      const entries = Array.isArray(v)
        ? v.map((x, i) => [`#${i + 1}`, x, i])
        : Object.entries(v).map(([a, b]) => [a, b, a]);
      return html`<details class="dblock" open data-path=${path.join('.')}><summary>${label(k, v)}</summary>${entries.map(
        ([kk, vv, key]) => node(kk, vv, [...path, key]),
      )}</details>`;
    };
    return node('(file)', root, []);
  }

  async function openData(key, onCopy) {
    const dlg = $('#data-dialog');
    try {
      const [d] = await call('keys.show', { key });
      const [w] = await call('keys.where', { key });
      $('#data-title').textContent = `Data: ${key}`;
      $('#data-note').textContent = `From ${d.file}. Used in ${w.used.length} place(s)${
        w.used.length
          ? `: ${w.used
              .slice(0, 4)
              .map((u) => `${u.file}:${u.line}`)
              .join(', ')}`
          : ''
      }. Locked: unlock to edit the file for everyone, or make a local copy for this step.`;
      const ta = $('#data-text');
      ta.value = JSON.stringify(d.value, null, 2);
      ta.readOnly = true;
      // Blocks first; "Show as text" switches to the whole file's JSON.
      let current = structuredClone(d.value);
      let unlocked = false;
      const drawData = () =>
        draw(
          dataBlocks(
            current,
            (v) => {
              current = v;
              ta.value = JSON.stringify(current, null, 2);
              drawData();
            },
            () => unlocked,
          ),
          $('#data-blocks'),
        );
      drawData();
      $('#data-blocks').hidden = false;
      ta.hidden = true;
      $('#data-view').textContent = 'Show as text';
      $('#data-view').onclick = () => {
        const toText = ta.hidden;
        if (!toText) {
          try {
            current = JSON.parse(ta.value);
          } catch (e) {
            status(`Not valid JSON: ${e.message}`, true);
            return;
          }
          drawData();
        }
        ta.hidden = !toText;
        $('#data-blocks').hidden = toText;
        $('#data-view').textContent = toText ? 'Show as blocks' : 'Show as text';
      };
      $('#data-save').hidden = true;
      $('#data-warn').hidden = true;
      $('#data-copykey').hidden = true;
      $('#data-rename').hidden = true;
      $('#data-unlock').textContent = 'Unlock to edit the file';
      let warned = false;
      $('#data-unlock').onclick = () => {
        if (!warned) {
          warned = true;
          $('#data-warn').hidden = false;
          $('#data-warn').textContent =
            `Editing ${d.file} changes it for every test that uses it (${w.used.length} place(s)). Click again to unlock.`;
          $('#data-unlock').textContent = 'Unlock anyway';
          return;
        }
        $('#data-warn').hidden = true;
        ta.readOnly = false;
        unlocked = true;
        drawData();
        $('#data-save').hidden = false;
      };
      const keys = new Set((await call('keys.list').catch(() => [])).map((k) => k.key));
      $('#data-copy').onclick = () => {
        let copy;
        try {
          copy = JSON.parse(ta.value);
        } catch (e) {
          status(`Not valid JSON: ${e.message}`, true);
          return;
        }
        const own =
          (copy && typeof copy === 'object' && !Array.isArray(copy) ? copy.$key : undefined) ?? d.ownKey;
        if (own === undefined) {
          onCopy?.(copy);
          dlg.close('copy');
          return;
        }
        // A copy can't keep the original's $key.
        const box = $('#data-copykey');
        box.hidden = false;
        let mode = 'remove';
        let name = `${own}Copy`;
        const drawBox = () =>
          draw(
            html`<p>This data has its own key <code>${own}</code>, and keys are unique.</p>
              <label><input type="radio" name="ck" .checked=${live(mode === 'remove')} @change=${() => {
                mode = 'remove';
                drawBox();
              }}> remove the key (the step refers to the copy by its path)</label><br>
              <label><input type="radio" name="ck" .checked=${live(mode === 'new')} @change=${() => {
                mode = 'new';
                drawBox();
              }}> give it a new key</label>
              <input id="data-newkey" class=${mode === 'new' && (keys.has(name) || !name) ? 'bad-input' : ''} .value=${live(name)}
                ?disabled=${mode !== 'new'} @input=${(e) => {
                  name = e.target.value.trim();
                  drawBox();
                }}>
              ${mode === 'new' && keys.has(name) ? html`<span class="bad">already used</span>` : ''}
              <button type="button" id="data-copy-ok" ?disabled=${mode === 'new' && (keys.has(name) || !name)} @click=${() => {
                const out = { ...copy };
                if (mode === 'remove') delete out.$key;
                else out.$key = name;
                onCopy?.(out);
                dlg.close('copy');
              }}>Copy</button>`,
            box,
          );
        drawBox();
      };
      $('#data-rename-open').onclick = () => {
        const box = $('#data-rename');
        box.hidden = false;
        let to = key;
        let places = null;
        const drawRename = () =>
          draw(
            html`<label>Rename <code>${key}</code> to <input id="data-rename-to" .value=${live(to)} @input=${(
              e,
            ) => {
              to = e.target.value.trim();
              places = null;
              drawRename();
            }}></label>
              <button type="button" id="data-rename-preview" @click=${async () => {
                try {
                  [places] = await call('keys.rename', { from: key, to });
                } catch (e) {
                  status(e.message, true);
                }
                drawRename();
              }}>Show every place</button>
              ${
                places
                  ? html`<ul class="places">${places.places.map(
                      (p) => html`<li><code>${p.file}:${p.line}</code> ${p.after}</li>`,
                    )}</ul>${places.entry ? html`<p>and the entry in <code>${places.entry}</code></p>` : ''}
                  <button type="button" id="data-rename-apply" @click=${async () => {
                    try {
                      const [r] = await call('keys.rename', { from: key, to, apply: true });
                      status(`Renamed ${key} to ${to} in ${r.changed} place(s)`);
                      dlg.close('renamed');
                      if (state.file) await open(state.file, false, undefined, true);
                    } catch (e) {
                      status(e.message, true);
                    }
                  }}>Rename in ${places.places.length} place(s)</button>`
                  : ''
              }`,
            box,
          );
        drawRename();
      };
      dlg.returnValue = '';
      dlg.showModal();
      dlg.onclose = async () => {
        if (dlg.returnValue !== 'save') return;
        try {
          await call('keys.write', { path: key, value: JSON.parse(ta.value) });
          status(`Saved ${key} to ${d.file}`);
        } catch (e) {
          status(e.message, true);
        }
      };
    } catch (e) {
      status(e.message, true);
    }
  }
  // Shift held on the last click: a switch pill opens its editor instead of flipping.
  let lastShift = false;
  document.addEventListener('pointerdown', (e) => (lastShift = e.shiftKey), true);
  ws.addChangeListener((e) => {
    if (e.type === Blockly.Events.CLICK && e.blockId) {
      const b = ws.getBlockById(e.blockId);
      if ((b?.type === 'pb_pill' || b?.type === 'sb_value') && b.resolved_) {
        const set = b.setter_;
        status(
          `${b.text_} = ${JSON.stringify(b.resolved_.value)} (from ${b.resolved_.layers?.join(', ')})${set ? `; set in "${set.step}"` : ''}`,
        );
        if (set) logView.jumpTo(set.step);
        openTrace(b);
      } else if (b?.type === 'pb_pill' && b.switch_ && !lastShift) b.toggleSwitch_();
      else if (b?.type === 'pb_pill') editPill(b);
    }
  });
  window.pbEditPill = editPill;
  window.pbOpenData = openData;

  /** The info icons: the help text from the schema, shown in the status line. */

  // ---- the add-step picker: +, / and Enter open one searchable list ----
  // Type a sentence (read live by the grammar), or pick a built-in phrase, a project step, a flow,
  // a service call, data, or a control block. Each entry shows its help. A new phrase goes after
  // the row it was added from; a new step after the selected block.
  async function pickerEntries() {
    const sc = window.pbSchema || {};
    const out = [];
    // The project's own steps and functions, read from source (never run), with their help.
    const projectSteps = [...(sc.steps || [])];
    try {
      const defs = await call('blocks.list');
      for (const d of defs) {
        if (d.kind === 'step' && !projectSteps.some((x) => x.sentence === d.sentence)) projectSteps.push(d);
        else if (d.kind === 'function') {
          const args = d.params.map((p) => p.name).join(', ');
          out.push({
            group: 'Function',
            label: `$${d.name}(${args})`,
            help: d.help || '',
            sentence: `save "{{$${d.name}(${args})}}" as "${d.name}"`,
          });
        }
      }
    } catch {}
    for (const st of projectSteps)
      out.push({
        group: 'Project step',
        label: st.sentence.replace(/\{(\w+)\}/g, '"$1"'),
        help: [
          st.help,
          ...Object.entries(st.slots || {}).map(
            ([k, v]) => `${k}: ${v.type}${v.values ? ` (${v.values.join(', ')})` : ''}`,
          ),
        ]
          .filter(Boolean)
          .join(' · '),
        sentence: st.sentence.replace(/\{(\w+)\}/g, (_m, k) => `"${st.slots?.[k]?.values?.[0] ?? ''}"`),
        text: true,
      });
    try {
      const keys = await call('keys.list');
      for (const k of keys) {
        if (k.kind === 'flow')
          out.push({
            group: 'Flow',
            label: k.key,
            help: `Run the flow in ${k.file}`,
            sentence: `run "${k.key}"`,
          });
        else if (k.kind === 'call')
          out.push({
            group: 'Service call',
            label: k.key,
            help: `Call the service defined in ${k.file}`,
            sentence: `call the "${k.key}" Service`,
          });
        else if (k.kind === 'data')
          out.push({
            group: 'Data',
            label: k.key,
            help: `Save the value of ${k.key} (from ${k.file})`,
            sentence: `save "{{${k.key}}}" as "${k.key}"`,
          });
      }
    } catch {}
    for (const folder of ['flows', 'calls']) {
      try {
        const [t] = await call('data.tree', { path: folder });
        for (const x of t.parts)
          out.push(
            folder === 'flows'
              ? {
                  group: 'Flow',
                  label: x.name,
                  help: 'A flow from the data tree',
                  sentence: `run "${x.name}"`,
                }
              : {
                  group: 'Service call',
                  label: x.name,
                  help: 'A service call from the data tree',
                  sentence: `call the "${x.name}" Service`,
                },
          );
      } catch {}
    }
    for (const [type, label, h] of [
      [
        'pb_group',
        'group (test.step)',
        'A named step that holds other steps; shows as one step in the report.',
      ],
      [
        'pb_if',
        'if / try / verify',
        'Run the steps inside on yes: if a condition holds, or (try, verify) the steps it asks with work.',
      ],
      ['pb_loop', 'loop', 'Repeat the steps inside.'],
      ['pb_test', 'test', 'A new test.'],
      ['pb_code', 'code', 'Custom code, kept exactly.'],
    ])
      out.push({ group: 'Control', label, help: h, block: type });
    // One example of each sentence form, from the grammar's phrase table: last, as there are many
    // and the list shows the first 80 (typing narrows it).
    for (const p of sc.phrases || [])
      out.push({
        group: 'Phrase',
        label: p.example,
        help: window.pbBlocks.aboutOf(p.example),
        sentence: p.example,
      });
    return out;
  }
  /** The word list in force for typed steps: the grammar's words, the types, verbs, actors and keys. */
  let vocab;
  let vocabOf;
  function wordCheck(text) {
    const L = window.pbLex;
    const W = window.pbWordCheck;
    if (!L || !W) return { completions: [], unknown: [] };
    // Made again when the grammar is read again (a word defined, a tag switched).
    if (!vocab || vocabOf !== window.pbSchema) {
      vocabOf = window.pbSchema;
      const sc = window.pbSchema || {};
      const cap = (n) => String(n).replace(/\b\w/g, (x) => x.toUpperCase());
      const types = [];
      for (const c of sc.categories || []) {
        types.push(cap(c));
        if (sc.plurals?.[c]) types.push(cap(sc.plurals[c]));
      }
      vocab = W.vocabulary({
        words: [...(sc.spellings || []), ...(sc.states || [])],
        verbs: (sc.verbs || []).flatMap((v) => [v.verb, ...(v.words || [])]),
        types: [...types, 'Element', 'Elements', ...KEYS],
        actors: (sc.actors || []).map((a) => a.name ?? a),
      });
    }
    return W.check(text, vocab, L.closest);
  }
  const KEYS =
    'Enter Tab Escape Esc Space Backspace Delete Home End PageUp PageDown ArrowUp ArrowDown ArrowLeft ArrowRight Shift Control Ctrl Alt Meta Cmd Command Option Insert F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 Select Copy Paste Cut Undo Redo All'.split(
      ' ',
    );
  let pickerTarget = null;
  // The selected step (Blockly 13 tracks selection through focus).
  const selectedStep = () => {
    const b = Blockly.getSelected?.();
    return b && !b.outputConnection && b.previousConnection !== undefined ? b : null;
  };
  async function openPicker(target) {
    pickerTarget = target || { after: selectedStep() };
    const dlg = $('#picker');
    $('#picker-title').textContent = target?.phrase
      ? 'Add a phrase'
      : target?.adds?.length
        ? 'Add to this step, or a step after it'
        : 'Add a step';
    const entries = [...(target?.adds ?? []), ...(await pickerEntries())];
    let parsed = null;
    let sel = 0;
    const q = $('#picker-q');
    q.value = '';
    const shown = () => {
      const t = q.value.trim().toLowerCase();
      const hits = entries.filter(
        (e) => !t || e.label.toLowerCase().includes(t) || e.group.toLowerCase().includes(t),
      );
      return parsed ? [parsed, ...hits] : hits;
    };
    const drawList = () => {
      const list = shown();
      sel = Math.min(sel, Math.max(0, list.length - 1));
      draw(
        html`${list.slice(0, 80).map(
          (e, n) => html`<li class=${n === sel ? 'on' : ''} data-n=${n} @click=${() => choose(e)}>
            <span class="group">${e.group}</span> ${e.label}
            ${e.help ? html`<div class="muted">${e.help}</div>` : ''}</li>`,
        )}`,
        $('#picker-list'),
      );
    };
    let timer;
    q.oninput = () => {
      clearTimeout(timer);
      const text = q.value.trim();
      parsed = null;
      drawList();
      drawWords();
      if (!text) return;
      // Read the typed sentence live: a sentence the grammar reads is offered first.
      timer = setTimeout(async () => {
        try {
          const [r] = await call('parse', { sentence: text });
          parsed = {
            group: 'Sentence',
            label: text,
            help: `Reads as: ${r.phrases.join(' · ')}`,
            sentence: text,
          };
        } catch (e) {
          parsed = {
            group: 'Sentence',
            label: text,
            help: `Not a built-in sentence (${e.message}); kept as a text step`,
            sentence: text,
            text: true,
          };
        }
        drawList();
      }, 200);
    };
    // Autocomplete and spell check from the word list in force: Tab takes the first
    // completion; a misspelt word offers the closest known one. Quoted values and slots are never checked.
    // A word another profile defines is a greyed hint saying where it lives.
    let words = { completions: [], unknown: [] };
    const elsewhere = new Map();
    call('grammar.words', {})
      .then(([all]) => {
        for (const e of all.entries ?? [])
          if (e.where?.length)
            elsewhere.set(
              e.key.toLowerCase(),
              e.where.map((w) => (w.from === 'project' ? 'the project' : w.from)).join(', '),
            );
        drawWords();
      })
      .catch(() => {});
    const drawWords = () => {
      words = wordCheck(q.value);
      draw(
        html`${
          words.completions.length
            ? html`<span class="muted">Tab:</span> ${words.completions.map(
                (c) =>
                  html`<button type="button" class="word" @click=${() => takeWord(words.partial, c)}>${c}</button>`,
              )}`
            : ''
        }${words.unknown.map(
          (u) =>
            html` <span class="spell" title="Not in the word list in force">“${u.word}”${
              elsewhere.has(u.word.toLowerCase())
                ? html` <span class="muted elsewhere">defined in ${elsewhere.get(u.word.toLowerCase())}, not here</span>`
                : ''
            }${
              u.suggestion
                ? html`: did you mean <button type="button" class="word" @click=${() => takeWord(u, u.suggestion)}>${u.suggestion}</button>?`
                : ': not a word PlayBlocks knows'
            } <button type="button" class="word define" title="Make it a word of the grammar, in the profile this step is under" @click=${async () => {
              // The picker steps aside while the word is defined, then comes back with the same text.
              const target = pickerTarget;
              const typed = q.value;
              dlg.close();
              const at = target?.after ?? target?.phrase ?? null;
              const done = await window.pbProfiles?.defineWord?.(u.word, at);
              await openPicker(target);
              q.value = typed;
              q.oninput();
              if (done) status(`"${u.word}" is a word of the grammar now`);
            }}>define “${u.word}” in …</button></span>`,
        )}`,
        $('#picker-words'),
      );
    };
    const takeWord = (w, by) => {
      if (!w) return;
      q.value = window.pbWordCheck.replace(q.value, w, by);
      q.focus();
      q.oninput();
    };
    drawWords();
    q.onkeydown = (e) => {
      const list = shown();
      if (e.key === 'Tab' && words.completions.length) {
        e.preventDefault();
        takeWord(words.partial, words.completions[0]);
        return;
      }
      if (e.key === 'ArrowDown') sel = Math.min(sel + 1, list.length - 1);
      else if (e.key === 'ArrowUp') sel = Math.max(sel - 1, 0);
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (list[sel]) choose(list[sel]);
        return;
      } else return;
      e.preventDefault();
      drawList();
    };
    drawList();
    dlg.returnValue = '';
    dlg.showModal();
    q.focus();
  }
  async function choose(e) {
    $('#picker').close('ok');
    // Something added inside the block (a row's piece, or a phrase after a row).
    if (e.run) {
      e.run();
      return;
    }
    const t = pickerTarget || {};
    // A phrase added to a step: it joins the line after its last phrase.
    if (t.phrase) {
      if (!e.sentence || e.text) {
        status(`"${e.label}" is not a sentence the grammar reads, so it can't join this step`, true);
        return;
      }
      await window.pbSentence.appendPhrase(t.phrase, e.sentence);
      return;
    }
    let b;
    if (e.block) b = ws.newBlock(e.block);
    else if (e.sentence && !e.text) b = await window.pbSentence.lineFromText(ws, e.sentence);
    else {
      b = ws.newBlock('pb_step');
      b.setFieldValue(e.sentence, 'SENTENCE');
    }
    placeBlock(b, t.after);
    b.select?.();
    status(`Added: ${e.label}`);
  }
  /** Put a new statement block after `after` (a statement), else at the end of the first test. */
  function placeBlock(b, after0) {
    for (const d of b.getDescendants(false)) d.initSvg();
    b.render();
    const after = after0?.previousConnection !== undefined ? after0 : null;
    const stmt = after && !after.outputConnection ? after : null;
    if (stmt?.nextConnection) {
      const next = stmt.nextConnection.targetBlock();
      if (next) next.previousConnection.disconnect();
      stmt.nextConnection.connect(b.previousConnection);
      if (next && b.nextConnection) b.nextConnection.connect(next.previousConnection);
    } else {
      // Nothing selected: the end of the first test, else the end of the file.
      const test = ws
        .getTopBlocks(true)
        .flatMap((x) => x.getDescendants(true))
        .find((x) => x.type === 'pb_test');
      let c = test?.getInput('BODY').connection;
      while (c?.targetBlock()) c = c.targetBlock().nextConnection;
      if (c && b.previousConnection) c.connect(b.previousConnection);
    }
  }
  /** A step line from a sentence, added after the selected block (the profile editor's "Add to the test"). */
  async function addLine(sentence) {
    if (!state.file) throw new Error('Open a test first');
    let sel = Blockly.getSelected?.();
    while (sel?.outputConnection) sel = sel.getParent();
    const b = await window.pbSentence.lineFromText(ws, sentence);
    placeBlock(b, sel && sel.workspace === ws ? sel : null);
    b.select?.();
    return b;
  }
  /** A code line at the top of the open test (the profile editor's "profile for this test"). */
  function addCodeAtTop(code) {
    const test = ws
      .getTopBlocks(true)
      .flatMap((x) => x.getDescendants(true))
      .find((x) => x.type === 'pb_test');
    const c = test?.getInput('BODY').connection;
    if (!c) throw new Error('Open a test first');
    const b = ws.newBlock('pb_code');
    window.pbBlocks.setData(b, { code });
    b.setFieldValue(window.pbBlocks.firstLine(code), 'PREVIEW');
    b.initSvg();
    b.render();
    const first = c.targetBlock();
    if (first) first.previousConnection.disconnect();
    c.connect(b.previousConnection);
    if (first) b.nextConnection.connect(first.previousConnection);
    return b;
  }
  window.pbOpenPicker = openPicker;
  // One menu for adding to a block (Dan, 2026-12-12 03:21: "one context menu … not left or right"):
  // a step after it, a phrase after any of its rows, and the pieces each row takes.
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_add_after',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Add…',
    preconditionFn: (s) => (s.block && !s.block.outputConnection ? 'enabled' : 'hidden'),
    callback: (s) => openPicker({ after: s.block, adds: addsOf(s.block) }),
    weight: 2,
  });
  /** What can be added inside a block: on a step line, a phrase after its last one; a profile around it. */
  function addsOf(b) {
    const out = [];
    if (b?.type === 'pb_line')
      out.push({
        group: 'This step',
        label: 'a phrase after it…',
        help: 'Pick or type the phrase; it joins this step after its last phrase.',
        run: () => openPicker({ phrase: b }),
      });
    if (b?.type === 'pb_log')
      for (const [name, label] of [
        ['DONE', 'when done'],
        ['FAILED', 'when it fails'],
      ])
        if (!b.getFieldValue(name) && !b.getInput(`${name}_STEPS`))
          out.push(
            {
              group: 'This step',
              label: `${label} …`,
              help: 'A message logged when the steps inside finish (or when one of them fails).',
              run: () => {
                b.showEnd_?.(name, true);
                b.getField(name)?.showEditor?.();
              },
            },
            {
              group: 'This step',
              label: `${label}: steps …`,
              help:
                name === 'DONE'
                  ? 'Steps to run when the steps inside finish without failing.'
                  : 'Steps to run when one of the steps inside fails; {{$error.message}} says why.',
              run: () => b.addHeld_?.(name, true),
            },
          );
    if ((b?.previousConnection && b.getSurroundParent?.()) || b?.type === 'pb_test')
      out.push({
        group: 'This step',
        label: b.type === 'pb_test' ? 'a profile around the test…' : 'a profile around it…',
        help: 'The steps selected (or this one) go inside "using the … Profile:": its words, types and settings hold for them only.',
        run: () => chooseProfileFor(b),
      });
    return out;
  }
  /**
   * Wrap steps in a profile: `using the "<name>" Profile:` around them, its words, types and
   * settings for those steps only. The profile is one there, or a new one inside the one in force;
   * the right panel then shows it.
   */
  async function chooseProfileFor(b) {
    const list = ((await call('profile.list', {})) ?? []).map((x) => x.name).filter((n) => n !== 'default');
    const inForce = window.pbProfiles?.profileAt(b) ?? 'default';
    const r = b.getSvgRoot().getBoundingClientRect();
    const at = { preventDefault() {}, clientX: r.left + 20, clientY: r.bottom + 4 };
    window.pbInline.menu(at, [
      ...list.map((n) => [n, () => wrapInProfile(b, n)]),
      [
        `New profile${inForce === 'default' ? '' : ` inside ${inForce}`}…`,
        async () => {
          let host = $('#profile-ask');
          if (!host) {
            host = document.createElement('div');
            host.id = 'profile-ask';
            $('#canvas-bar').after(host);
          }
          const v = await window.pbInline.form(host, 'A new profile for these steps', [
            { name: 'name', label: 'Name', placeholder: 'admin' },
          ]);
          if (!v?.name?.trim()) return;
          const name = `${inForce === 'default' ? '' : `${inForce}/`}${v.name.trim().replace(/^\/+|\/+$/g, '')}`;
          await call('profile.new', { name });
          await wrapInProfile(b, name);
        },
      ],
    ]);
  }
  async function wrapInProfile(b, name) {
    // A whole test: every step in it. Else the steps selected around this one, in order and side
    // by side; else this one alone.
    let first = b;
    let last = b;
    if (b.type === 'pb_test') {
      first = b.getInputTargetBlock('BODY');
      if (!first) return status('The test has no steps to put in a profile yet.', true);
      last = first;
      while (last.getNextBlock()) last = last.getNextBlock();
    } else {
      const picked = (window.pbSelection?.ids?.() ?? [])
        .map((id) => ws.getBlockById(id))
        .filter((x) => x && x.getSurroundParent?.() === b.getSurroundParent());
      if (picked.includes(b) && picked.length > 1) {
        let x = b;
        while (
          x.getPreviousBlock?.() &&
          picked.includes(x.getPreviousBlock()) &&
          x.getPreviousBlock().getNextBlock() === x
        )
          x = x.getPreviousBlock();
        first = x;
        while (x.getNextBlock() && picked.includes(x.getNextBlock())) x = x.getNextBlock();
        last = x;
      }
    }
    Blockly.Events.setGroup(true);
    try {
      const into = first.previousConnection.targetConnection;
      const after = last.nextConnection?.targetBlock();
      if (after) after.previousConnection.disconnect();
      first.previousConnection.disconnect();
      const wrap = ws.newBlock('pb_using');
      wrap.setFieldValue(name, 'NAME');
      wrap.initSvg();
      wrap.render();
      wrap.getInput('BODY').connection.connect(first.previousConnection);
      into?.connect(wrap.previousConnection);
      if (after) wrap.nextConnection.connect(after.previousConnection);
      wrap.select?.();
    } finally {
      Blockly.Events.setGroup(false);
    }
    status(`These steps use the profile ${name} (save the test to keep it)`);
    await window.pbProfiles?.show(`project/${name}`);
  }
  // "/" anywhere outside a text field, or Enter on a selected step, opens the picker.
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (typing) return;
    const selected = selectedStep();
    if (e.key === '/' || (e.key === 'Enter' && selected)) {
      e.preventDefault();
      openPicker({ after: selected });
    }
  });
  // A + that follows the selected step.
  const plusBtn = document.createElement('button');
  plusBtn.id = 'step-plus';
  plusBtn.type = 'button';
  plusBtn.textContent = '+';
  plusBtn.title = 'Add a step after this one (/ or Enter)';
  plusBtn.hidden = true;
  $('#blockly').appendChild(plusBtn);
  plusBtn.onclick = () => openPicker({ after: selectedStep() });
  ws.addChangeListener((e) => {
    if (
      e.type !== Blockly.Events.SELECTED &&
      e.type !== Blockly.Events.VIEWPORT_CHANGE &&
      e.type !== Blockly.Events.BLOCK_MOVE
    )
      return;
    const b = selectedStep();
    if (!b?.getSvgRoot) {
      plusBtn.hidden = true;
      return;
    }
    const r = b.getSvgRoot().getBoundingClientRect();
    const host = $('#blockly').getBoundingClientRect();
    plusBtn.hidden = false;
    plusBtn.style.left = `${r.left - host.left}px`;
    plusBtn.style.top = `${r.bottom - host.top + 2}px`;
  });

  // ---- the query builder: blocks for a query, with live counts from the session ----
  let qws;
  async function editQuery(initial, onOk, opts = {}) {
    const dlg = $('#query-dialog');
    dlg.returnValue = '';
    // A category also says where it looks.
    $('#query-where-row').hidden = opts.where === undefined;
    if (opts.where !== undefined) $('#query-where').value = opts.where;
    dlg.showModal();
    if (!qws)
      qws = Blockly.inject('query-ws', {
        toolbox: window.pbBlocks.QUERY_TOOLBOX,
        theme: window.pbTheme,
        trashcan: true,
        zoom: { controls: true, startScale: 0.9 },
      });
    qws.clear();
    Blockly.svgResize(qws);
    window.pbBlocks.watchRoot(qws, { note: (m) => ($('#query-note').textContent = m) });
    // The root says what the area holds: the query, the one block in its slot.
    const root = qws.newBlock('pb_queryroot');
    root.initSvg();
    root.render();
    root.moveBy(20, 20);
    window.pbBlocks.setRoot(qws, root);
    if (initial) {
      try {
        const [r] = await call('select.parse', { q: initial });
        const top = window.pbBlocks.queryToBlocks(qws, r.tree);
        root.getInput('QUERY').connection.connect(top.outputConnection);
        window.pbQueryParts.keepAll(qws);
      } catch (e) {
        status(e.message, true);
      }
    }
    const text = () => {
      const top = root.getInputTargetBlock('QUERY');
      const tree = top ? window.pbBlocks.blocksToQuery(top) : undefined;
      return tree ? window.pbBlocks.formatQuery(tree) : '';
    };
    const show = () => {
      $('#query-text').textContent = text();
    };
    show();
    qws.addChangeListener(show);
    $('#query-check').onclick = async () => {
      const q = text();
      if (!q) return;
      try {
        const [r] = await call('find.explain', { q });
        // Each block shows how many elements its part keeps.
        const counts = new Map(r.stages.map((s) => [s.part, s.out]));
        for (const b of qws.getAllBlocks(false)) {
          const t = window.pbBlocks.blocksToQuery(b);
          if (t && b.getField('COUNT')) {
            const n = counts.get(window.pbBlocks.formatQuery(t));
            b.setFieldValue(n === undefined ? '' : `(${n})`, 'COUNT');
          }
        }
        $('#query-note').textContent =
          `${r.matches.length} match(es); read as ${r.parsed}${r.warnings.length ? `; ${r.warnings.join('; ')}` : ''}`;
      } catch (e) {
        $('#query-note').textContent = e.message;
      }
    };
    dlg.onclose = () => {
      qws.removeChangeListener(show);
      if (dlg.returnValue === 'ok') onOk?.(text(), $('#query-where').value);
    };
  }
  $('#query').addEventListener('click', () =>
    editQuery('', (q) => {
      navigator.clipboard?.writeText(q).catch(() => {});
      status(`Query: ${q} (copied)`);
    }),
  );
  window.pbEditQuery = editQuery;

  // ---- phrase blocks: add or remove phrases, switch between blocks and text ----
  const menu = (id, text, types, fn, weight) =>
    Blockly.ContextMenuRegistry.registry.register({
      id,
      scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
      displayText: text,
      preconditionFn: (s) => (s.block && types.includes(s.block.type) ? 'enabled' : 'hidden'),
      callback: (s) => fn(s.block),
      weight,
    });
  // "If it fails" on every step, hidden while it is "stop the test" (a label shows otherwise).
  // The block's data changed: Save sees it (its signature differs), so nothing else is needed.
  const changed = (b) => b.render?.();
  for (const [v, label] of [
    ['stop', 'If it fails: stop the test'],
    ['soft', 'If it fails: keep going but mark it failed'],
    ['ignore', 'If it fails: keep going and ignore it'],
  ])
    menu(
      `pb_fails_${v}`,
      label,
      ['pb_step', 'pb_line', 'pb_log', 'pb_run'],
      (b) => {
        window.pbBlocks.setFails(b, v);
        changed(b);
      },
      3,
    );
  // "True when" on the if block: shown only when changed.
  for (const [v, label] of [
    ['', 'True when: as written'],
    ['isTrue', 'True when: is true'],
    ['hasValue', 'True when: has a value'],
    ['hasNoValue', 'True when: has no value'],
    ['works', 'True when: it works'],
  ])
    menu(
      `pb_when_${v || 'written'}`,
      label,
      ['pb_if'],
      (b) => {
        window.pbBlocks.setTrueWhen(b, v);
        changed(b);
      },
      3,
    );
  menu('pb_table_edit', 'Edit table…', ['pb_table'], (b) => editTable(b), 0);
  menu(
    'pb_pattern_add',
    'Add its patterns to the library',
    ['pb_line'],
    async (b) => {
      const [plan] = await call('parse', { sentence: b.sentence_() }).catch(() => [{ actions: [] }]);
      const items = plan.actions
        .filter((a) => a.verb === 'get')
        .flatMap((a) => a.get.items)
        .filter((x) => 'match' in x && x.pattern);
      if (!items.length) return status('This step has no typed pattern to add', true);
      try {
        for (const x of items) await call('keys.write', { path: `patterns.${x.match}`, value: x.pattern });
        status(`Added to the pattern library: ${items.map((x) => x.match).join(', ')}`);
      } catch (e) {
        status(`${e.message} (the library is data/patterns.yaml)`, true);
      }
    },
    3,
  );

  /** The table editor: add, insert and remove rows and columns, flip the header, special values. */
  // ---- the settings panel: one panel, the same everywhere ----
  // Defaults, the project's global settings, and any block with settings (a log or container
  // block, a repeat, a step). It stays out of the way until opened: from the toolbar for the
  // project, from a block's menu for that block. Inherited values show faintly with their source.
  const SETTINGS_BLOCKS = ['pb_log', 'pb_repeat', 'pb_line', 'pb_step', 'pb_run'];
  // Settings are grouped: a few headline settings, then named
  // groups that open in their own panel, on every block. A group shows a marker when anything in it
  // was changed on this block, so an override is never hidden by being tucked away. The fourth
  // entry is the group; none: a headline setting.
  const SETTING_ROWS = [
    ['launchName', "The run's name (on every record, the ledger and the dashboard)", 'text'],
    ['phrasePause', 'Pause between phrases (normal joiner), ms', 'number'],
    ['waitTime', 'Wait time for elements and checks, ms', 'number'],
    ['humanMode', 'Human mode (when a person could not see the element)', ['strict', 'fallback', 'full']],
    ['diagnosis', 'Failure recording (saved when a test fails)', ['off', 'light', 'full']],
    ['chainedPause', 'Pause with the chained joiner ";", ms', 'number', 'Joiners and pauses'],
    ['stepPause', 'Pause between steps, ms', 'number', 'Joiners and pauses'],
    ['conditionLook', 'How long a condition looks, ms', 'number', 'Joiners and pauses'],
    ['focus.normal', 'Normal joiner drops focus', ['never', 'text', 'any'], 'Joiners and pauses'],
    ['focus.chained', 'Chained joiner drops focus', ['never', 'text', 'any'], 'Joiners and pauses'],
    [
      'dialogWait',
      'How long "accept the Dialog" waits for a desktop dialog, ms',
      'number',
      'Joiners and pauses',
    ],
    [
      'intrusiveness.never',
      'Never intrusive (real automation on live sites)',
      'boolean',
      'Intrusiveness and diagnosis',
    ],
    [
      'intrusiveness.hardFailure',
      'After a hard failure, diagnosis may go',
      ['live', 'copy', 'quiet'],
      'Intrusiveness and diagnosis',
    ],
    [
      'intrusiveness.softFailure',
      'After a soft failure, diagnosis uses',
      ['copy', 'quiet'],
      'Intrusiveness and diagnosis',
    ],
    ['intrusiveness.agents', 'The Workbench and agents may', ['any', 'quiet'], 'Intrusiveness and diagnosis'],
    [
      'hideSecrets',
      'Hide secret-looking fields (passwords, card numbers, codes) in failure files',
      'boolean',
      'Intrusiveness and diagnosis',
    ],
    [
      'failureDiagnosis',
      'Failure diagnosis: explain a failure from the complete copy of the page',
      ['on', 'off'],
      'Intrusiveness and diagnosis',
    ],
    [
      'completeCopy',
      'Keep the complete copy of the page (the heavy capture) on',
      ['failure', 'steps', 'never'],
      'Intrusiveness and diagnosis',
    ],
    ['audit', 'Audit this block (Workbench runs only)', ['on', 'off'], 'Intrusiveness and diagnosis'],
    ['reveal.scroll', 'Steps may scroll to their element', 'boolean', 'Reveal'],
    ['reveal.expand', 'Steps may expand a closed section', 'boolean', 'Reveal'],
    ['reveal.open', 'Steps may open a menu or dropdown', 'boolean', 'Reveal'],
    ['reveal.select', 'Steps may select a tab', 'boolean', 'Reveal'],
    ['reveal.hover', 'Steps may hover to show a menu', 'boolean', 'Reveal'],
    ['reveal.dismiss', 'Steps may dismiss a cover', 'boolean', 'Reveal'],
    ['reveal.resize', 'Steps may resize the window', 'boolean', 'Reveal'],
    ['visibility.opacity', 'Below this opacity, an element is hidden', 'decimal', 'Visibility cut-offs'],
    ['visibility.size', 'Below this size (px), an element is hidden', 'decimal', 'Visibility cut-offs'],
    [
      'visibility.sliver',
      'A sliver this thin (px) does not count as shown',
      'decimal',
      'Visibility cut-offs',
    ],
    ['visibility.ink', 'Contrast below this, text is not seen', 'decimal', 'Visibility cut-offs'],
    ['visibility.text', 'Text drawn smaller than this (px) cannot be read', 'decimal', 'Visibility cut-offs'],
    ['network.proxy', 'Proxy entry used when nothing names one', 'text', 'Network and certificates'],
    [
      'network.certificate',
      'Certificate entry used when nothing names one',
      'text',
      'Network and certificates',
    ],
    [
      'network.strict',
      'Only named entries (never "system" or "environment")',
      'boolean',
      'Network and certificates',
    ],
    ['network.downloadHost', 'Browser download host', 'text', 'Network and certificates'],
    ['health.network.onFail', 'Network health check: on failure', ['warn', 'stop'], 'Health checks'],
    ['health.browsers.onFail', 'Browsers installed check: on failure', ['warn', 'stop'], 'Health checks'],
    ['health.versions.onFail', 'Versions check: on failure', ['warn', 'stop'], 'Health checks'],
    ['health.machines.onFail', 'Remote machines check: on failure', ['warn', 'stop'], 'Health checks'],
    // Remote machines (design part 7, 2026-12-06); the machines list itself is the Machines page.
    ['runOn', 'Run browsers and apps on (a machine, or "Windows 11 with Edge")', 'text', 'Remote machines'],
    ['desktop', "This block controls a machine's desktop (reserve it)", 'boolean', 'Remote machines'],
    ['priority', 'Priority among tests waiting for a machine (higher first)', 'decimal', 'Remote machines'],
    ['exclusive', 'Take every slot of the machine', 'boolean', 'Remote machines'],
    ['desktopLease.mode', 'Desktop lease', ['auto', 'force', 'ignore'], 'Remote machines'],
    [
      'desktopLease.expires',
      'Desktop lease lapses without a desktop step after, ms',
      'number',
      'Remote machines',
    ],
    ['desktopLease.maxWait', 'Wait for a desktop another run holds, ms', 'number', 'Remote machines'],
    ['bench.after', 'Bench a machine after this many problems in a row', 'number', 'Remote machines'],
    [
      'bench.timeoutsAcross',
      'Plain timeouts count when this many tests time out there',
      'number',
      'Remote machines',
    ],
    // Every setting is a row here, with no exceptions; advanced ones last.
    ['logDepth', 'How much the log keeps', ['normal', 'deep', 'trace'], 'Logs and pictures'],
    ['keepDeep', 'Keep the deep log entries', ['onFailure', 'always'], 'Logs and pictures'],
    ['signalScan.passed', 'Scan passed tests for signals', ['later', 'end'], 'Logs and pictures'],
    ['signalScan.budgetMs', 'Time for the signal scan of a failed test, ms', 'number', 'Logs and pictures'],
    ['pictureReach', 'How much a step picture covers', ['page', 'window', 'screen'], 'Logs and pictures'],
    ['profile', 'The profile in force (a folder under profiles/)', 'text', 'Element types'],
    [
      'profileEvaluation',
      'Vetting a profile: every identity fallback is a warning for review',
      'boolean',
      'Element types',
    ],
    [
      'visual.keepPictures',
      'Keep the step pictures (off with scoring on: score only)',
      'boolean',
      'Logs and pictures',
    ],
    [
      'visual.score',
      'Score each step picture (how much changed, where, its hash)',
      'boolean',
      'Logs and pictures',
    ],
    [
      'visual.noiseCells',
      'Ignore changes of at most this many cells (0: none)',
      'number',
      'Logs and pictures',
    ],
    [
      'visual.bigChange',
      'Also label a change this big (share, 0 to 1; unset: no label)',
      'decimal',
      'Logs and pictures',
    ],
    [
      'visual.cellBrightness',
      'A cell changes at this brightness difference (of 255)',
      'number',
      'Logs and pictures',
    ],
    ['visual.cellColour', 'A cell changes at this colour difference (of 255)', 'number', 'Logs and pictures'],
    ['maskScreenshots', 'Blank masked values in screenshots', 'boolean', 'Masking and values'],
    ['maskShortValues', 'Also mask values under 3 characters in free text', 'boolean', 'Masking and values'],
    [
      'unresolved',
      'Templates still unfilled where a value is used (warn flags the step)',
      ['warn', 'error', 'off'],
      'Masking and values',
    ],
    // Run-wide: the run's results are added to the target when it ends; never a default target.
    ['publish', 'When the run ends, publish to (pages:owner/repo or folder:path; off)', 'text', 'Results'],
    ['localDashboard', 'Rebuild the local dashboard when the run ends', 'boolean', 'Results'],
    [
      'composite',
      'The composite recipe for each step (light, step, big-page, agent, failure)',
      'text',
      'Advanced',
    ],
    ['liveCache', 'Advanced: how long a live value ($BROWSER …) is kept, ms', 'number', 'Advanced'],
  ];
  // Each setting's area, for the profile's Definitions tab (the headline settings are its Main area).
  window.pbSettingAreas = Object.fromEntries(SETTING_ROWS.map((r) => [r[0].split('.')[0], r[3] ?? 'Main']));
  // Which setting groups are open, kept while the panel is redrawn.
  const openGroups = new Set();
  const AUDIT_CATS = ['performance', 'accessibility', 'best-practices', 'seo'];
  // Hooks (Phase 56): before and after each phrase and each step, items by name. Each item says
  // where it can run (everywhere, or Workbench only) and whether it affects the test.
  const getPath = (o, k) => k.split('.').reduce((x, p) => (x == null ? undefined : x[p]), o);
  function setPath(o, k, v) {
    const [a, b] = k.split('.');
    if (!b) {
      if (v === undefined) delete o[a];
      else o[a] = v;
      return;
    }
    o[a] = { ...(o[a] ?? {}) };
    if (v === undefined) delete o[a][b];
    else o[a][b] = v;
    if (!Object.keys(o[a]).length) delete o[a];
  }
  function blockTitle(b) {
    if (b.type === 'pb_log') return `${b.getFieldValue('TYPE')} "${b.getFieldValue('MESSAGE')}"`;
    if (b.type === 'pb_repeat') return 'the repeat block';
    if (b.type === 'pb_test') return 'the test';
    return 'this step';
  }
  /**
   * What a block inherits: defaults, the master block, the launch block (the environment's
   * PLAYBLOCKS_ variables, then your own Workbench choices), then each enclosing block with
   * settings, outermost first.
   */
  /** The panel's rows: PlayBlocks' own, then each settings block's fields. */
  const rowsOf = (info) => [
    ...SETTING_ROWS,
    ...(info.blocks ?? [])
      .filter((b) => !b.builtIn && b.key !== 'error')
      .flatMap((b) =>
        Object.entries(b.fields).map(([f, d]) => [
          `serviceValues.${b.key}.${f}`,
          d.secret ? `${f} (secret: from ${d.env})` : `${f}${d.help ? `: ${d.help}` : ''}`,
          d.secret
            ? 'secret'
            : Array.isArray(d.type)
              ? d.type
              : d.type === 'number'
                ? 'number'
                : d.type === 'boolean'
                  ? 'boolean'
                  : 'text',
          b.name,
        ]),
      ),
  ];
  async function inherited(block) {
    const [info] = await call('settings.show');
    const out = {};
    const from = {};
    for (const [k] of rowsOf(info)) {
      const d = getPath(info.defaults, k);
      if (d !== undefined) [out[k], from[k]] = [d, 'default'];
      const p = getPath(info.project, k);
      if (p !== undefined) [out[k], from[k]] = [p, 'master'];
      const row = info.launch?.find((r) => r.key === k);
      if (block && row && (row.from === 'environment' || row.from === 'Workbench'))
        [out[k], from[k]] = [row.value, row.from];
    }
    const chain = [];
    for (let x = block?.getSurroundParent(); x; x = x.getSurroundParent()) chain.unshift(x);
    // The named whenever rows' switches inherited by name, each with where it was last set.
    const sw = { ...(block ? (info.project?.whenever ?? {}) : {}) };
    const swFrom = Object.fromEntries(Object.keys(sw).map((n) => [n, 'master']));
    for (const x of chain)
      for (const [n, v] of Object.entries(window.pbBlocks.getData(x).settings?.whenever ?? {})) {
        sw[n] = v;
        swFrom[n] = blockTitle(x);
      }
    out.whenever = sw;
    from.whenever = swFrom;
    for (const x of chain) {
      const st = window.pbBlocks.getData(x).settings;
      if (!st) continue;
      for (const [k] of rowsOf(info)) {
        const v = getPath(st, k);
        if (v !== undefined) [out[k], from[k]] = [v, blockTitle(x)];
      }
    }
    return { info, values: out, from };
  }
  async function editSettings(block) {
    const { info, values, from } = await inherited(block);
    // The project's own values when editing the project; the block's own when editing a block.
    const own = structuredClone(
      block ? (window.pbBlocks.getData(block).settings ?? {}) : (info.project ?? {}),
    );
    if (!block)
      for (const [k] of rowsOf(info))
        if (from[k] === 'master') [values[k], from[k]] = [getPath(info.defaults, k), 'default'];
    $('#settings-title').textContent = block
      ? `Settings for ${blockTitle(block)}`
      : `The master block's settings (${info.file})`;
    // A nested key (visual.bigChange) shares its group's help (visual) unless it has its own.
    const help = (k) => info.help[k] ?? info.help[k.split('.')[0]] ?? '';
    const rowOf = ([k, label, kind]) => {
      const raw = getPath(own, k);
      const mine =
        raw && typeof raw === 'object'
          ? k === 'audit' || k === 'failureDiagnosis'
            ? 'on'
            : k === 'publish'
              ? raw.to
              : k === 'composite'
                ? raw.recipe
                : raw.level
          : raw;
      const faint = values[k] === undefined ? 'unset' : `${values[k]} (${from[k]})`;
      // Auto-opening on: a warning on the settings block, never a quiet switch.
      const opening =
        /^reveal\.(expand|open|select|hover|dismiss|resize)$/.test(k) && (mine ?? values[k]) === true;
      return html`<tr><th>${label} <span class="info" title=${help(k)}>ⓘ</span><div><code class="setting-name">${k}</code></div><div class="setting-help muted">${help(k)}</div>${
        opening
          ? html`<div class="warn reveal-warn" data-warn=${k}>Steps will open things by themselves. This is unreliable on many apps: an explicit step ("click the \"Shipping\" Tab") is better. Each time it opens something the run log says so.</div>`
          : ''
      }</th><td>${
        kind === 'secret'
          ? html`<span class="muted">from the environment only, never written in a file; masked</span>`
          : kind === 'boolean'
            ? html`<select data-setting=${k} @change=${(e) => {
                setPath(own, k, e.target.value === '' ? undefined : e.target.value === 'on');
                redraw();
              }}><option value="" ?selected=${mine === undefined}>inherit: ${values[k] === undefined ? 'unset' : `${values[k] ? 'on' : 'off'} (${from[k]})`}</option>${[
                'on',
                'off',
              ].map(
                (o) => html`<option value=${o} ?selected=${mine === (o === 'on')}>${o}</option>`,
              )}</select>`
            : Array.isArray(kind)
              ? html`<select data-setting=${k} @change=${(e) => {
                  setPath(own, k, e.target.value || undefined);
                  redraw();
                }}><option value="" ?selected=${mine === undefined}>inherit: ${faint}</option>${kind.map(
                  (o) => html`<option value=${o} ?selected=${mine === o}>${o}</option>`,
                )}</select>`
              : kind === 'text'
                ? html`<input type="text" data-setting=${k} placeholder=${faint} .value=${live(mine === undefined ? '' : String(mine))} @input=${(
                    e,
                  ) => setPath(own, k, e.target.value.trim() === '' ? undefined : e.target.value.trim())}>`
                : html`<input type="number" min="0" step=${kind === 'decimal' ? 'any' : '1'} data-setting=${k} placeholder=${faint} .value=${live(mine === undefined ? '' : String(mine))} @input=${(
                    e,
                  ) => setPath(own, k, e.target.value === '' ? undefined : Number(e.target.value))}>`
      }</td><td class="muted">${
        mine === undefined
          ? html`inherited from ${from[k] ?? 'nowhere'}${
              values[k] !== undefined && block
                ? html` <button class="pin" data-pin=${k} title="Copy the inherited value onto this block: from then on it is defined here and no longer follows changes above" @click=${() => {
                    // "Pin here" is an action, not a state.
                    setPath(own, k, values[k]);
                    redraw();
                  }}>Pin here</button>`
                : ''
            }`
          : 'set here'
      }</td></tr>`;
    };
    // Run-wide settings are set only on the project (the root profile), never on a block.
    const ROWS = rowsOf(info).filter((r) => !block || !(info.runWide ?? []).includes(r[0].split('.')[0]));
    const groups = [...new Set(ROWS.map((r) => r[3]).filter(Boolean))];
    const redraw = () =>
      draw(
        html`<table class="settings"><tbody>${ROWS.filter((r) => !r[3]).map(rowOf)}</tbody></table>${groups.map(
          (g) => {
            const rows = ROWS.filter((r) => r[3] === g);
            const changed = rows.filter(([k]) => getPath(own, k) !== undefined).length;
            return html`<details class="setting-group" data-group=${g} ?open=${openGroups.has(g)} @toggle=${(
              e,
            ) => {
              if (e.target.open) openGroups.add(g);
              else openGroups.delete(g);
            }}><summary>${g}${
              changed
                ? html` <span class="changed-mark" title=${`${changed} setting${changed > 1 ? 's' : ''} in this group set on ${block ? 'this block' : 'the master block'}`}>● ${changed} changed here</span>`
                : ''
            }</summary><table class="settings"><tbody>${rows.map(rowOf)}</tbody></table></details>`;
          },
        )}${auditSection()}${wheneverSection()}`,
        $('#settings-body'),
      );
    // The audit toggle's submenu (Phase 58): which categories, and the snapshot at the block's end.
    function auditSection() {
      const a = own.audit;
      if (a === undefined || a === 'off') return '';
      const cats = a && typeof a === 'object' && a.categories?.length ? a.categories : AUDIT_CATS;
      const snap = !(a && typeof a === 'object' && a.snapshot === false);
      const write = (nextCats, nextSnap) => {
        const all = nextCats.length === AUDIT_CATS.length;
        own.audit =
          all && nextSnap
            ? 'on'
            : { ...(all ? {} : { categories: nextCats }), ...(nextSnap ? {} : { snapshot: false }) };
        redraw();
      };
      return html`<div class="audit-menu" data-audit-menu><b>Audit covers</b> ${AUDIT_CATS.map(
        (c) =>
          html`<label><input type="checkbox" data-audit-cat=${c} .checked=${cats.includes(c)} @change=${(e) =>
            write(
              e.target.checked
                ? AUDIT_CATS.filter((x) => x === c || cats.includes(x))
                : cats.filter((x) => x !== c),
              snap,
            )}> ${c.replace('-', ' ')}</label> `,
      )}<label><input type="checkbox" data-audit-snapshot .checked=${snap} @change=${(e) => write(cats, e.target.checked)}> the page at the block's end</label>
        <p class="muted">Lighthouse watches this block from its start to its end, nested blocks included. Accessibility and SEO come from the page at the end. Workbench runs only; scores go to the run's report, never to steps.</p></div>`;
    }
    // PlayBlocks' default whenever rows, switched by name: inherited (faint, with where), on or off here.
    function wheneverSection() {
      const rows = info.rows ?? {};
      const mine = own.whenever ?? {};
      const inh = values.whenever ?? {};
      const setSwitch = (n, v) => {
        own.whenever = { ...(own.whenever ?? {}) };
        if (v) own.whenever[n] = v;
        else delete own.whenever[n];
        if (!Object.keys(own.whenever).length) delete own.whenever;
        redraw();
      };
      return html`<h4 class="hooks-title">Whenever rows</h4><table class="settings"><tbody>${Object.entries(
        rows,
      ).map(([n, r]) => {
        const now = inh[n] ?? r.default;
        return html`<tr data-row=${n}><th>${n}</th><td class="muted">${r.about}</td>
            <td><select data-row-switch=${n} @change=${(e) => setSwitch(n, e.target.value)}>
              <option value="" ?selected=${mine[n] === undefined}>inherit: ${now}${inh[n] ? ` (from ${from.whenever?.[n] ?? 'above'})` : ''}</option>
              <option value="on" ?selected=${mine[n] === 'on'}>on here</option>
              <option value="off" ?selected=${mine[n] === 'off'}>off here</option>
            </select></td></tr>`;
      })}</tbody></table><p class="muted">Your own rows are whenever lines: whenever a phrase ends, take a screenshot as "after".</p>`;
    }
    redraw();
    $('#settings-dialog').showModal();
    $('#settings-dialog').onclose = async () => {
      if ($('#settings-dialog').returnValue !== 'ok') return;
      if (!block) {
        try {
          await call('settings.set', { settings: own });
          status(`Saved ${info.file}`);
        } catch (e) {
          status(e.message, true);
        }
        return;
      }
      const next = { ...window.pbBlocks.getData(block) };
      if (Object.keys(own).length) next.settings = own;
      else if (next.settings) next.settings = {};
      window.pbBlocks.setData(block, next);
      changed(block);
    };
  }
  $('#settings').addEventListener('click', () => editSettings(null));
  // The Machines page: its own simple page, in a tab of the main area.
  const pageTabs = new Map();
  /**
   * After a PlayBlocks upgrade, the defaults that changed since this project last saw them: a short
   * list in a tab, each kept as it is now or pinned to its value before (written as the project's
   * own). Closing the tab, or answering every one, takes them as seen.
   */
  async function defaultsChanged() {
    const [r] = await call('defs.changed', {});
    if (!r?.changed?.length) return;
    const s = document.createElement('section');
    s.className = 'doc-view defaults-changed';
    s.setAttribute('aria-label', 'Defaults changed');
    $('main').append(s);
    const left = [...r.changed];
    const shown = (v) => (v === undefined ? 'not set' : typeof v === 'string' ? v : JSON.stringify(v));
    const seen = () => call('defs.changed', { seen: true }).catch(() => {});
    const answer = async (c, pin) => {
      if (pin && c.was !== undefined) {
        if (c.where === 'setting') await call('settings.set', { key: c.key, value: c.was });
        else await call('pwconfig.set', { path: c.key, value: JSON.stringify(c.was) });
        status(`${c.key} pinned to ${shown(c.was)} for this project`);
      }
      left.splice(left.indexOf(c), 1);
      if (!left.length) {
        await seen();
        window.pbTabs.close('defaults-changed').catch(() => {});
      } else paint();
    };
    const paint = () =>
      draw(
        html`<div class="doc-bar"><strong>Defaults changed</strong><span class="muted">PlayBlocks was updated: these of its own values differ from the ones this project had. Keep the new value, or pin the one before (it becomes this project's own).</span></div>
        <table class="settings"><tbody>${left.map(
          (
            c,
          ) => html`<tr data-key=${c.key}><th>${c.key} <span class="muted">${c.where === 'setting' ? 'setting' : "Playwright's option"}</span></th>
            <td>was <code>${shown(c.was)}</code>, now <code>${shown(c.now)}</code></td>
            <td><button type="button" @click=${() => answer(c, false).catch((e) => status(e.message, true))}>Keep the new value</button>
            ${c.was === undefined ? '' : html`<button type="button" @click=${() => answer(c, true).catch((e) => status(e.message, true))}>Pin the old value</button>`}</td></tr>`,
        )}</tbody></table>`,
        s,
      );
    paint();
    window.pbTabs.openDoc('defaults-changed', {
      kind: 'defaults',
      label: 'Defaults changed',
      title: "PlayBlocks' own values that changed with the update",
      dirty: () => false,
      show: () => s.classList.add('on'),
      hide: () => s.classList.remove('on'),
      async save() {},
      closed: () => {
        if (left.length) seen();
        s.remove();
      },
    });
  }
  function openPageTab(key, label, url) {
    let s = pageTabs.get(key);
    if (!s) {
      s = document.createElement('section');
      s.className = 'doc-view page-tab';
      s.setAttribute('aria-label', label);
      const f = document.createElement('iframe');
      f.title = label;
      f.src = url;
      s.append(f);
      $('main').append(s);
      pageTabs.set(key, s);
    }
    window.pbTabs.openDoc(key, {
      kind: 'page',
      label,
      title: label,
      dirty: () => false,
      show: () => s.classList.add('on'),
      hide: () => s.classList.remove('on'),
      async save() {},
      closed: () => {
        s.remove();
        pageTabs.delete(key);
      },
    });
  }
  $('#certs').addEventListener('click', () =>
    openPageTab('certs', 'Certificates', `certs.html?t=${encodeURIComponent(window.PB?.token ?? '')}`),
  );
  $('#machines').addEventListener('click', () =>
    openPageTab('machines', 'Machines', `machines.html?t=${encodeURIComponent(window.PB?.token ?? '')}`),
  );
  window.pbEditSettings = editSettings;
  menu('pb_settings', 'Settings…', SETTINGS_BLOCKS, (b) => editSettings(b), 1);
  /** The block's own resolved view as a standalone profile: the profile in force at the block, and
   *  every setting it holds or inherits from its parents (not PlayBlocks' defaults), each with where it came from. */
  async function exportBlockView(block) {
    const name = window.pbProfiles?.profileAt?.(block) ?? 'default';
    let host = $('#profile-ask');
    if (!host) {
      host = document.createElement('div');
      host.id = 'profile-ask';
      $('#canvas-bar').after(host);
    }
    const v = await window.pbInline.form(
      host,
      `${blockTitle(block)} as a standalone profile: profile ${name} and the settings in force here, each with where it came from`,
      [
        {
          name: 'to',
          label: 'New profile',
          value: `${blockTitle(block)} standalone`.replace(/[^\w .-]/g, ' ').trim(),
        },
      ],
      'Export',
    );
    if (!v?.to) return;
    const { values, from } = await inherited(block);
    const own = window.pbBlocks.getData(block).settings ?? {};
    const settings = {};
    const origin = {};
    for (const [k, val] of Object.entries(values)) {
      if (from[k] === 'default' || k === 'whenever') continue;
      setPath(settings, k, val);
      origin[k.split('.')[0]] ??= from[k];
    }
    for (const [k, val] of Object.entries(own)) {
      settings[k] = val;
      origin[k] = blockTitle(block);
    }
    try {
      const [r] = await call('profile.export', { name, to: v.to.trim(), settings, origin });
      status(`Exported ${r.entries} entries and ${r.settings ?? 0} settings to ${r.profile}`);
      await window.pbProfiles?.openProfile?.(r.profile);
    } catch (err) {
      status(err.message, true);
    }
  }
  window.pbExportBlockView = exportBlockView;
  menu(
    'pb_export_view',
    'Export as a standalone profile…',
    [...SETTINGS_BLOCKS, 'pb_test', 'pb_group', 'pb_describe', 'pb_using'],
    exportBlockView,
    1.1,
  );
  // The audit toggle (Phase 58): one click on any block; its submenu is in Settings….
  menu(
    'pb_audit',
    'Audit this block (on / off)',
    SETTINGS_BLOCKS,
    (b) => {
      const d = { ...window.pbBlocks.getData(b) };
      const st = { ...(d.settings ?? {}) };
      if (st.audit !== undefined && st.audit !== 'off') delete st.audit;
      else st.audit = 'on';
      d.settings = st;
      window.pbBlocks.setData(b, d);
      status(
        st.audit
          ? "Audited from this block's start to its end (Workbench runs)"
          : 'Audit removed from this block',
      );
      changed(b);
    },
    1,
  );
  // A flow call can run in the background: the test moves straight on;
  // its record ({{Name.$status}}) is live and "wait until the "Name" step has finished" waits on it.
  menu(
    'pb_call_background',
    'Run in the background (on / off)',
    ['pb_call'],
    (b) => {
      const d = { ...window.pbBlocks.getData(b) };
      if (d.background) delete d.background;
      else d.background = b.getFieldValue('NAME');
      window.pbBlocks.setData(b, d);
      b.setTooltip(
        d.background
          ? `Runs in the background as "${d.background}"`
          : 'Run a function or flow with its arguments',
      );
      status(
        d.background
          ? `${b.getFieldValue('NAME')} runs in the background`
          : `${b.getFieldValue('NAME')} runs in line`,
      );
      changed(b);
    },
    3,
  );
  // Any block with steps, and any step, can carry a small table.
  menu('pb_block_table', 'Table…', SETTINGS_BLOCKS, (b) => editTable(b, 'table'), 2);
  window.pbEditTable = editTable;

  /** slot: edit a block's own table (data.table) instead of a table block's rows. */
  /**
   * A table by name, for a repeat that names one: a keyed table in this
   * file, else a data key. Rows come back with the names along the top.
   */
  window.pbRefTable = async (key, ws = window.pbWorkspace) => {
    const own = ws?.getAllBlocks(false).find((x) => x.type === 'pb_table' && x.getFieldValue('NAME') === key);
    if (own) {
      const d = window.pbBlocks.getData(own);
      let rows = window.pbBlocks.decodeRows(d.rows ?? []);
      if (d.header === 'side') {
        const w = Math.max(0, ...rows.map((r) => r.length));
        rows = Array.from({ length: w }, (_, c) => rows.map((r) => r[c]));
      }
      return { rows, from: 'this file', block: own };
    }
    // A keyed table written at the top of the file, outside any test (a code block). The work area
    // holds one test, so the file's other parts are read from its whole model too.
    const outside = [];
    const walk = (list) => {
      for (const b of list ?? []) {
        if (b.kind === 'code') outside.push(b.raw ?? b.code ?? '');
        if (b.kind === 'describe') walk(b.body);
      }
    };
    if (ws === window.pbWorkspace) walk(state.full?.blocks);
    const raws = [
      ...(ws?.getAllBlocks(false) ?? []).map((x) => window.pbBlocks.getData(x).raw ?? ''),
      ...outside,
    ];
    for (const raw of raws) {
      const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = new RegExp(`table\\((\\[\\[[\\s\\S]*?\\]\\])\\s*,\\s*\\{[^}]*key:\\s*['"]${esc}['"]`).exec(
        raw,
      );
      if (!m) continue;
      try {
        return { rows: JSON.parse(m[1]), from: 'this file' };
      } catch {}
    }
    try {
      const [r] = await call('keys.show', { key });
      const list = Array.isArray(r.value) ? r.value : [];
      const names = [...new Set(list.flatMap((x) => (x && typeof x === 'object' ? Object.keys(x) : [])))];
      return { rows: [names, ...list.map((x) => names.map((n) => x?.[n]))], from: r.file, file: r.file, key };
    } catch {
      return undefined;
    }
  };

  /** The read-only view of a named table, with the two ways to change it. */
  async function viewRefTable(b, key) {
    const t = await window.pbRefTable(key, b.workspace);
    if (!t) {
      status(`No table named "${key}" yet`, true);
      return;
    }
    const shown = (v) => (v === undefined ? '' : v === null ? 'null' : String(v));
    draw(
      html`<p class="warn" id="ref-table-note">This is the "${key}" table from ${t.from}. It is read-only here: editing it changes it everywhere it is used.</p>
        <table class="grid readonly" id="table-grid"><tbody>${t.rows.map(
          (r, i) =>
            html`<tr>${r.map((v) => html`<td class=${i ? '' : 'name'}><input disabled .value=${live(shown(v))}></td>`)}</tr>`,
        )}</tbody></table>
        <p><button type="button" id="ref-table-original" @click=${() => {
          if (!confirm(`Edit the original "${key}" table? The change applies everywhere it is used.`)) return;
          $('#table-dialog').close('cancel');
          if (t.block) {
            t.block.select();
            editTable(t.block);
          } else openData(key);
        }}>Edit the original…</button>
        <button type="button" id="ref-table-copy" @click=${() => {
          const all = { ...window.pbBlocks.getData(b), table: { rows: window.pbBlocks.encodeRows(t.rows) } };
          window.pbBlocks.setData(b, all);
          b.setFieldValue("''", 'VALUE');
          window.pbBlocks.showRefTable(b);
          window.pbBlocks.showTable(b);
          changed(b);
          $('#table-dialog').close('cancel');
        }}>Make a local copy</button></p>`,
      $('#table-body'),
    );
    $('#table-dialog').showModal();
    $('#table-dialog').onclose = () => {};
  }

  function editTable(b, slot) {
    const key = slot === 'table' ? window.pbBlocks.refKey?.(b) : undefined;
    if (key) {
      viewRefTable(b, key);
      return;
    }
    const d0 = window.pbBlocks.getData(b);
    const d = slot ? (d0[slot] ?? {}) : d0;
    let rows = window.pbBlocks.decodeRows(d.rows ?? [['name'], ['']]).map((r) => [...r]);
    let header = d.header === 'side' ? 'side' : 'top';
    const width = () => Math.max(1, ...rows.map((r) => r.length));
    const shown = (v) => (v === undefined ? '' : v === null ? 'null' : v === '' ? 'empty' : String(v));
    const special = (v) => v === null || v === '';
    const redraw = () =>
      draw(
        html`<p class="muted">A blank cell means nothing at all: nothing is saved for it. Null and empty text are special values (they look different).</p>
          <label>Names <select id="table-header" @change=${(e) => {
            header = e.target.value;
            redraw();
          }}><option value="top" ?selected=${header === 'top'}>along the top</option><option value="side" ?selected=${header === 'side'}>down the side</option></select></label>
          <table class="grid" id="table-grid"><tbody>${rows.map(
            (r, i) =>
              html`<tr>${Array.from({ length: width() }, (_, c) => {
                const v = r[c];
                const isName = header === 'top' ? i === 0 : c === 0;
                return html`<td class=${isName ? 'name' : special(v) ? 'special' : ''}>${
                  special(v)
                    ? html`<span class="pill-special" title="a special value">${shown(v)}</span><button type="button" title="Make it blank" @click=${() => {
                        r[c] = undefined;
                        redraw();
                      }}>×</button>`
                    : html`<input data-r=${i} data-c=${c} .value=${live(v === undefined ? '' : String(v))} @input=${(
                        e,
                      ) => {
                        r[c] = e.target.value === '' ? undefined : e.target.value;
                      }}><button type="button" title="null" @click=${() => {
                        r[c] = null;
                        redraw();
                      }}>∅</button><button type="button" title="empty text" @click=${() => {
                        r[c] = '';
                        redraw();
                      }}>""</button>`
                }</td>`;
              })}<td><button type="button" title="Insert a row below" @click=${() => {
                rows.splice(i + 1, 0, []);
                redraw();
              }}>+ row</button><button type="button" title="Remove this row" ?disabled=${rows.length < 2} @click=${() => {
                rows.splice(i, 1);
                redraw();
              }}>− row</button></td></tr>`,
          )}<tr>${Array.from(
            { length: width() },
            (_, c) =>
              html`<td><button type="button" title="Insert a column after" @click=${() => {
                for (const r of rows) r.splice(c + 1, 0, undefined);
                rows[0][c + 1] = rows[0][c + 1] ?? '';
                redraw();
              }}>+ col</button><button type="button" title="Remove this column" ?disabled=${width() < 2} @click=${() => {
                for (const r of rows) r.splice(c, 1);
                redraw();
              }}>− col</button></td>`,
          )}</tr></tbody></table>`,
        $('#table-body'),
      );
    redraw();
    $('#table-dialog').showModal();
    $('#table-dialog').onclose = () => {
      if ($('#table-dialog').returnValue !== 'ok') return;
      // Trailing blanks at the end of a row are dropped; the header row keeps its width.
      rows = rows.map((r) => {
        const out = Array.from(r);
        while (out.length && out.at(-1) === undefined) out.pop();
        return out;
      });
      if (slot) {
        const all = { ...window.pbBlocks.getData(b) };
        const empty = rows.length < 2 && rows.every((r) => r.every((c) => c === undefined || c === ''));
        all[slot] = empty
          ? { rows: [] }
          : { rows: window.pbBlocks.encodeRows(rows), ...(header === 'side' ? { header: 'side' } : {}) };
        window.pbBlocks.setData(b, all);
        window.pbBlocks.showTable(b);
        changed(b);
        return;
      }
      const next = { ...window.pbBlocks.getData(b), rows: window.pbBlocks.encodeRows(rows) };
      if (header === 'side') next.header = 'side';
      else delete next.header;
      window.pbBlocks.setData(b, next);
      b.setFieldValue(window.pbBlocks.tablePreview(rows, next.header), 'PREVIEW');
      changed(b);
    };
  }
  window.pbEditTable = editTable;

  // A flow's named sets of defaults, edited as a table: one row per set, its name first
  //  (pickleball's tagged example rows).
  function editSets(b) {
    const P = window.pbBlocks;
    const d = P.getData(b);
    const sets = d.sets ?? {};
    const keys = [...new Set(Object.values(sets).flatMap((v) => Object.keys(v ?? {})))];
    const rows = [
      ['set', ...(keys.length ? keys : ['name'])],
      ...Object.entries(sets).map(([n, v]) => [n, ...keys.map((k) => v?.[k])]),
    ];
    if (rows.length === 1) rows.push(['']);
    P.setData(b, { ...d, setsTable: { rows: P.encodeRows(rows) } });
    editTable(b, 'setsTable');
    const done = $('#table-dialog').onclose;
    $('#table-dialog').onclose = () => {
      const ok = $('#table-dialog').returnValue === 'ok';
      done?.();
      const nd = { ...P.getData(b) };
      const r = P.decodeRows(nd.setsTable?.rows ?? []);
      delete nd.setsTable;
      if (ok) {
        const names = r[0]?.slice(1) ?? [];
        const out = {};
        for (const row of r.slice(1)) {
          if (row[0] === undefined || row[0] === '') continue;
          const v = {};
          names.forEach((n, k) => {
            if (n && row[k + 1] !== undefined) v[n] = row[k + 1];
          });
          out[String(row[0])] = v;
        }
        if (Object.keys(out).length) nd.sets = out;
        else delete nd.sets;
      }
      P.setData(b, nd);
      if (b.getInput('TABLE')) b.removeInput('TABLE');
      P.showFlowExtras(b);
      changed(b);
    };
  }
  menu('pb_flow_sets', 'Sets of defaults…', ['pb_flow'], (b) => editSets(b), 2);
  // The mark on a value typed into a step (masking, 2026-12-04): the pill's value goes in the mask
  // map, so it shows as ****** in logs and is blanked in screenshots; the step uses it as usual.
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_pill_mask',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: (s) =>
      /^\{\{\$mask\(/.test(s.block?.text_ ?? '') ? 'Stop masking this value' : 'Mask this value',
    preconditionFn: (s) => (s.block?.type === 'pb_pill' ? 'enabled' : 'hidden'),
    callback: (s) => {
      const b = s.block;
      const t = b.text_ ?? '';
      const m = /^\{\{\$mask\(([\s\S]*)\)\}\}$/.exec(t);
      if (m) {
        const inner = m[1];
        // A literal comes back as typed; a reference back as {{path}}.
        b.setPill_(/^"(.*)"$/s.test(inner) ? JSON.parse(inner) : `{{${inner}}}`);
      } else {
        const ref = /^\{\{([\s\S]*)\}\}$/.exec(t);
        b.setPill_(`{{$mask(${ref ? ref[1] : JSON.stringify(t)})}}`);
      }
      changed(b.getParent() ?? b);
    },
  });
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_flow_as_test',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: (s) =>
      window.pbBlocks.getData(s.block).asTest ? 'Stop running it as a test' : 'Also run it as a test',
    preconditionFn: (s) => (s.block?.type === 'pb_flow' ? 'enabled' : 'hidden'),
    callback: async (s) => {
      const b = s.block;
      const d = { ...window.pbBlocks.getData(b) };
      if (d.asTest) delete d.asTest;
      else d.asTest = true;
      window.pbBlocks.setData(b, d);
      window.pbBlocks.showFlowExtras(b);
      changed(b);
      // The spec file that registers flows as tests (tests/flows.spec.ts) is kept up to date.
      try {
        const [r] = await call('flows.tests', {});
        if (r.changed) status(`Wrote ${r.file}; save this file to keep the change`);
      } catch (e) {
        status(e.message, true);
      }
    },
    weight: 2,
  });
  menu(
    'pb_show_run',
    'Show what it runs',
    ['pb_line'],
    async (b) => {
      const [plan] = await call('parse', { sentence: b.sentence_() }).catch(() => [{ actions: [] }]);
      const run = plan.actions.find((a) => a.verb === 'run');
      if (!run) return status('This step does not run a flow', true);
      const [g] = await call('flows.map');
      const node = g.nodes.find((n) => n.label === run.value && n.file);
      if (!node)
        return status(`"${run.value}" is picked at run time or not found; the log view shows what ran`, true);
      await open(node.file.replaceAll('\\', '/'));
      status(`"${run.value}" is defined in ${node.file}`);
    },
    0,
  );
  // ---- the project's own code (new call 2): open the real TypeScript, save it to the file ----
  async function openDefinition(name) {
    try {
      const [d] = await call('code.definition', { name });
      $('#editor-title').textContent =
        `${d.file}:${d.line} — ${d.title} (the project's own code; saved to the file)`;
      setText('#editor-text', d.source);
      $('#editor').returnValue = '';
      $('#editor').showModal();
      $('#editor').onclose = async () => {
        if ($('#editor').returnValue !== 'ok') return;
        try {
          await call('code.save', { file: d.file, text: $('#editor-text').value });
          status(`Saved ${d.file}`);
        } catch (e) {
          status(e.message, true);
        }
      };
    } catch (e) {
      status(e.message, true);
    }
  }
  window.pbOpenDefinition = openDefinition;
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_definition',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Open the definition',
    preconditionFn: (s) =>
      s.block && (s.block.type === 'pb_call' || s.block.type === 'pb_step') ? 'enabled' : 'hidden',
    callback: async (s) => {
      const b = s.block;
      if (b.type === 'pb_call') return openDefinition(b.getFieldValue('NAME'));
      // A project step: find the definition whose sentence matches.
      const defs = await call('blocks.list');
      const sentence = b.getFieldValue('SENTENCE');
      const hit = defs.find(
        (d) =>
          d.kind === 'step' &&
          new RegExp(
            `^${d.sentence
              .split(/(\{\w+\})/)
              .map((x) =>
                /^\{\w+\}$/.test(x) ? `(?:"[^"]*"|'[^']*')` : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
              )
              .join('')}$`,
            'i',
          ).test(sentence),
      );
      if (hit) openDefinition(hit.sentence);
      else status("This sentence is not one of the project's own steps (built-in steps are read-only)", true);
    },
    weight: 3,
  });
  // Every step can be shown as its text or as blocks.
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_as_text',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: (s) => (s.block?.type === 'pb_line' ? 'Show as text' : 'Show as blocks'),
    preconditionFn: (s) =>
      s.block && (s.block.type === 'pb_line' || s.block.type === 'pb_step') ? 'enabled' : 'hidden',
    callback: async (s) => toggleText(s.block),
    weight: 4,
  });
  async function toggleText(b) {
    const m = window.pbBlocks.toModel(b);
    let fresh;
    if (b.type === 'pb_line') {
      fresh = ws.newBlock('pb_step');
      fresh.setFieldValue(m.sentence, 'SENTENCE');
      fresh.setFieldValue(m.saveAs || '', 'SAVEAS');
      window.pbBlocks.setData(fresh, { ...window.pbBlocks.getData(b) });
    } else {
      const [r] = await call('sentence.read', { lines: [m.sentence] });
      if (!r.ok) {
        status(`Stays text: ${r.message}`, true);
        return;
      }
      fresh = await window.pbSentence.lineFromText(ws, m.sentence);
      window.pbBlocks.setData(fresh, {
        ...window.pbBlocks.getData(b),
        sentence: m.sentence,
        saveAs: m.saveAs,
      });
    }
    for (const d of fresh.getDescendants(false)) d.initSvg();
    fresh.render();
    const prev = b.previousConnection?.targetConnection;
    const xy = b.getRelativeToSurfaceXY();
    // Take the block out (its next steps close the gap), then put the new one in its place.
    b.unplug(true);
    b.dispose(false);
    if (prev) prev.connect(fresh.previousConnection);
    else fresh.moveBy(xy.x, xy.y);
  }
  window.pbToggleText = toggleText;

  // ---- the flipbook block: a test's last run as an
  // interactive video, frame by frame, each frame labelled with its step and what happened; a step
  // can be inserted after the step a frame belongs to. A view only: the spec keeps ordinary steps.
  async function openFlipbook(testBlock) {
    const title = testBlock.getFieldValue('TITLE');
    const [log] = await call('runs.log', { file: state.file });
    const t = (log.tests ?? []).find((x) => x.title === title);
    if (!t) return status(`No run of "${title}" yet: run it first`, true);
    let flip;
    try {
      [flip] = await call('runs.flip', { launch: t.launch, dir: t.dir });
    } catch (e) {
      return status(e.message, true);
    }
    const frames = flip.frames ?? [];
    if (!frames.length) return status('No pictures were kept for this run', true);
    const stepAt = (ms) => {
      let k = -1;
      t.steps.forEach((s, i) => {
        if (typeof s.start === 'number' && s.start <= ms) k = i;
      });
      return k;
    };
    let i = 0;
    const show = async () => {
      // A picture already loading must not paint boxes after this frame, or after Raw is turned on.
      $('#flip-pic').onload = null;
      for (const x of $('#flip-stage').querySelectorAll('.flip-layer')) x.remove();
      const f = frames[i];
      $('#flip-head').max = String(frames.length - 1);
      $('#flip-head').value = String(i);
      const k = f.st ? f.st - 1 : stepAt(f.t);
      const step = t.steps[k];
      $('#flip-where').textContent =
        `frame ${i + 1} of ${frames.length} · ${(f.t / 1000).toFixed(1)} s · step ${k + 1}: ${step?.title ?? '?'}`;
      $('#flip-title').textContent = `Flipbook: ${title}`;
      const [r] = await call('runs.attachment', {
        launch: t.launch,
        dir: t.dir,
        file: `../shots/${f.img}.png`,
      });
      $('#flip-pic').src = r.url;
      const t1 = frames[i + 1]?.t ?? Number.POSITIVE_INFINITY;
      const marks = (flip.marks ?? []).filter((m) => m.t >= f.t && m.t < t1).slice(0, 100);
      draw(
        html`${marks.map((m) => html`<li>${(m.t / 1000).toFixed(2)} s · ${m.msg}</li>`)}`,
        $('#flip-marks'),
      );
      for (const x of $('#flip-stage').querySelectorAll('.flip-layer')) x.remove();
      if (!$('#flip-raw').checked) {
        const k2 = () => $('#flip-pic').clientWidth / (flip.w || $('#flip-pic').naturalWidth || 1);
        const layer = (x, y, cls, tip) => {
          const d = document.createElement('div');
          d.className = `flip-layer ${cls}`;
          d.title = tip ?? '';
          Object.assign(d.style, { position: 'absolute', left: `${x * k2()}px`, top: `${y * k2()}px` });
          $('#flip-stage').append(d);
        };
        $('#flip-pic').onload = () => {
          if ($('#flip-raw').checked) return;
          for (const b of f.boxes ?? []) {
            const d = document.createElement('div');
            d.className = 'flip-layer flip-box';
            const k = k2();
            Object.assign(d.style, {
              position: 'absolute',
              left: `${b[0] * k}px`,
              top: `${b[1] * k}px`,
              width: `${b[2] * k}px`,
              height: `${b[3] * k}px`,
            });
            $('#flip-stage').append(d);
          }
          for (const m of marks.filter((x) => typeof x.x === 'number')) layer(m.x, m.y, 'flip-press', m.msg);
          const at = [...(flip.pointer ?? [])].reverse().find((p) => p[0] < t1);
          if (at) layer(at[1], at[2], 'flip-cursor', 'the pointer');
        };
      }
    };
    $('#flip-prev').onclick = () => {
      i = Math.max(0, i - 1);
      show();
    };
    $('#flip-next').onclick = () => {
      i = Math.min(frames.length - 1, i + 1);
      show();
    };
    $('#flip-head').oninput = () => {
      i = Number($('#flip-head').value);
      show();
    };
    $('#flip-raw').onchange = () => show();
    $('#flip-insert').onclick = () => {
      const sentence = $('#flip-sentence').value.trim();
      if (!sentence) return status('Type the step to add first', true);
      const f = frames[i];
      const k = f.st ? f.st - 1 : stepAt(f.t);
      const step = t.steps[k];
      // The block that ran this frame's step: the same sentence, counted in order within the test.
      const same = t.steps.slice(0, k + 1).filter((s) => s.title === step?.title).length;
      const target = logView
        .stepBlocks()
        .filter(({ b, test }) => test === title && logView.sentenceOf(b) === step?.title)[same - 1]?.b;
      if (!target) return status(`Could not find the block of step ${k + 1} in the editor`, true);
      const b = ws.newBlock('pb_step');
      b.setFieldValue(sentence, 'SENTENCE');
      for (const d of b.getDescendants(false)) d.initSvg();
      b.render();
      const next = target.nextConnection?.targetBlock();
      if (next) next.previousConnection.disconnect();
      target.nextConnection.connect(b.previousConnection);
      if (next && b.nextConnection) b.nextConnection.connect(next.previousConnection);
      $('#flip-sentence').value = '';
      status(`Added after step ${k + 1}: ${sentence}`);
    };
    await show();
    $('#flip-dialog').showModal();
  }
  window.pbOpenFlipbook = openFlipbook;
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_flipbook',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Flipbook of the last run',
    preconditionFn: (sc) => (sc.block?.type === 'pb_test' ? 'enabled' : 'hidden'),
    callback: (sc) => openFlipbook(sc.block),
    weight: 210,
  });

  // ---- the builder (one shared model): name, typed parameters with help, a body built from
  // blocks, an optional return; saving writes an ordinary defineStep / defineFunction into blocks/.
  let bws;
  function openBuilder() {
    const dlg = $('#builder');
    const st = {
      kind: 'step',
      name: 'set the {theme} theme',
      help: '',
      params: [{ name: 'theme', type: 'choice', help: '', values: 'Light, Dark' }],
      body: '',
      returns: '',
    };
    const syncParams = () => {
      if (st.kind !== 'step') return;
      const names = (st.name.match(/\{(\w+)\}/g) ?? []).map((x) => x.slice(1, -1));
      st.params = names.map(
        (n) => st.params.find((p) => p.name === n) ?? { name: n, type: 'text', help: '', values: '' },
      );
    };
    const TYPES = ['text', 'number', 'boolean', 'choice', 'colour', 'element', 'key', 'date'];
    const drawB = () =>
      draw(
        html`<label>Make a <select id="builder-kind" @change=${(e) => {
          st.kind = e.target.value;
          if (st.kind === 'function' && /\s|\{/.test(st.name)) st.name = 'myFunction';
          if (st.kind === 'step' && !/\s/.test(st.name)) st.name = 'do the {thing}';
          syncParams();
          drawB();
          $('#builder-ws').hidden = st.kind !== 'step';
        }}><option value="step" ?selected=${st.kind === 'step'}>step (a sentence)</option><option value="function" ?selected=${st.kind === 'function'}>function ($name in templates)</option></select></label>
          <span class="info" title="A step is a sentence with {slots}; a function returns a value and is used as $name(...) inside {{ }}.">ⓘ</span><br>
          <label>${st.kind === 'step' ? 'Sentence, with {slots}' : 'Name'} <input id="builder-name" size="40" .value=${live(st.name)} @input=${(
            e,
          ) => {
            st.name = e.target.value;
            syncParams();
            drawB();
          }}></label><br>
          <label>Help <input id="builder-help" size="50" .value=${live(st.help)} @input=${(e) => {
            st.help = e.target.value;
          }}></label>
          <table class="params"><tr><th>${st.kind === 'step' ? 'Slot' : 'Parameter'}</th><th>Type</th><th>Help</th><th>Choices</th></tr>
          ${st.params.map(
            (p, n) => html`<tr>
              <td>${
                st.kind === 'step'
                  ? p.name
                  : html`<input size="10" .value=${live(p.name)} @input=${(e) => {
                      p.name = e.target.value;
                    }}>`
              }</td>
              <td><select @change=${(e) => {
                p.type = e.target.value;
                drawB();
              }}>${TYPES.map((t) => html`<option ?selected=${p.type === t}>${t}</option>`)}</select></td>
              <td><input size="18" .value=${live(p.help)} @input=${(e) => {
                p.help = e.target.value;
              }}></td>
              <td>${
                p.type === 'choice'
                  ? html`<input size="14" placeholder="a, b, c" .value=${live(p.values)} @input=${(e) => {
                      p.values = e.target.value;
                    }}>`
                  : ''
              }${
                st.kind === 'function'
                  ? html`<button type="button" @click=${() => {
                      st.params.splice(n, 1);
                      drawB();
                    }}>×</button>`
                  : ''
              }</td></tr>`,
          )}</table>
          ${
            st.kind === 'function'
              ? html`<button type="button" @click=${() => {
                  st.params.push({ name: `p${st.params.length + 1}`, type: 'text', help: '', values: '' });
                  drawB();
                }}>Add a parameter</button>
          <label>Body (TypeScript) <textarea id="builder-code" rows="4" .value=${live(st.body)} @input=${(
            e,
          ) => {
            st.body = e.target.value;
          }}></textarea></label>`
              : html`<p class="muted">Body: build it from blocks below; the slots are names you can use as {{slot}}.</p>`
          }
          <label>${st.kind === 'step' ? 'Return (optional template)' : 'Returns (help)'} <input id="builder-return" size="30" .value=${live(st.returns)} @input=${(
            e,
          ) => {
            st.returns = e.target.value;
          }}></label>`,
        $('#builder-body'),
      );
    drawB();
    dlg.returnValue = '';
    dlg.showModal();
    $('#builder-ws').hidden = false;
    if (!bws)
      bws = Blockly.inject('builder-ws', {
        theme: window.pbTheme,
        toolbox: {
          kind: 'flyoutToolbox',
          contents: ['pb_line', 'pb_step', 'pb_group', 'pb_if', 'pb_code'].map((type) => ({
            kind: 'block',
            type,
          })),
        },
        trashcan: true,
        zoom: { startScale: 0.75 },
      });
    else bws.clear();
    window.pbBlocks.watchRoot(bws, { note: (m) => status(m) });
    // The root holds the new step's steps; it is not written itself.
    const broot = bws.newBlock('pb_holder');
    broot.initSvg();
    broot.render();
    broot.moveBy(16, 16);
    window.pbBlocks.setRoot(bws, broot, 'the new step does');
    window.pbBuilderWorkspace = bws;
    $('#builder-save').onclick = async () => {
      let body = st.body;
      if (st.kind === 'step') {
        // A block left loose is never dropped: it goes into the step or is deleted first.
        const loose = window.pbBlocks.looseOf(bws).length;
        if (loose) {
          status(
            `${loose} ${loose === 1 ? 'block lies' : 'blocks lie'} loose beside the new step: put ${loose === 1 ? 'it' : 'them'} in the step or delete ${loose === 1 ? 'it' : 'them'} first`,
            true,
          );
          return;
        }
        const blocks = [];
        for (let b = broot.getInputTargetBlock('BODY'); b; b = b.getNextBlock())
          blocks.push(window.pbBlocks.toModel(b));
        const [{ text }] = await call('spec.emit', {
          model: { blocks: blocks.map((m) => ({ ...m, raw: undefined })), trailer: '' },
        });
        body = text.trim();
      }
      const definition = {
        kind: st.kind,
        name: st.name.trim(),
        help: st.help.trim() || undefined,
        params: st.params.map((p) => ({
          name: p.name,
          type: p.type,
          ...(p.help ? { help: p.help } : {}),
          ...(p.type === 'choice' && p.values
            ? {
                values: p.values
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean),
              }
            : {}),
        })),
        body,
        returns: st.returns.trim() || undefined,
      };
      try {
        const [r] = await call('blocks.write', { definition });
        dlg.close('saved');
        status(`Saved ${r.file}; it is now in the + picker`);
      } catch (e) {
        status(e.message, true);
      }
    };
  }
  window.pbOpenBuilder = openBuilder;
  $('#build').onclick = () => openBuilder();

  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_plan',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Show plan',
    preconditionFn: (s) => (s.block && s.block.type === 'pb_step' ? 'enabled' : 'hidden'),
    callback: async (s) => {
      try {
        const [plan] = await call('parse', { sentence: s.block.getFieldValue('SENTENCE') });
        $('#editor-title').textContent = 'Parsed plan';
        setText('#editor-text', JSON.stringify(plan.actions, null, 2), 'json');
        $('#editor').showModal();
        $('#editor').onclose = null;
      } catch (e) {
        status(`Cannot read step: ${e.message}`, true);
      }
    },
    weight: 3,
  });

  // ---- files ----
  /** The Tests tree (each test file with its tests) is the Explorer's (explorer.js). */
  async function listFiles() {
    await window.pbExplorer?.drawTests();
  }
  // ---- element types: listed in the profile editor (profiles.js), which draws again after a change ----
  async function listCategories() {
    await window.pbProfiles?.refresh();
  }
  // ---- a type's definition block (lexicon rows 1, 2 and 9) ----
  // What a type inherits is shown in place, greyed: the actual definition it builds on, a live
  // reference that can be left, copied to edit, or made conditional. "Create a variant" makes a
  // type that builds on this one: a greyed full copy, alias-like until something is changed. A
  // plural nobody wrote down and the dictionary does not know is greyed and marked unsure.
  const capName = (n) => String(n).replace(/\b\w/g, (x) => x.toUpperCase());
  async function openType(name) {
    let d;
    try {
      [d] = await call('categories.show', { name });
    } catch (e) {
      status(e.message, true);
      return;
    }
    const fam = window.pbTypeFamily?.[d.name] ?? {};
    const bases = [];
    for (const v of d.variants ?? [])
      if (v.usual) {
        try {
          const [b] = await call('categories.show', { name: v.usual });
          bases.push({ v, b });
        } catch {
          bases.push({ v, b: undefined });
        }
      }
    const own = (d.variants ?? []).filter((v) => !v.usual);
    const setVariants = async (variants, said) => {
      try {
        const name = fam.written ?? d.name;
        await call('categories.set', { name, variants, plural: d.plurals?.[0] });
        // A rewritten definition keeps a plural that was confirmed.
        if (fam.formsConfirmed) await call('types.confirm', { name, plural: d.plurals?.[0] });
        status(said);
        await loadFamily();
        listCategories();
        openType(d.name);
      } catch (e) {
        status(e.message, true);
      }
    };
    const replaceVariant = (old, next) =>
      setVariants(
        (d.variants ?? []).map((x) => (x === old ? next : x)),
        `${capName(d.name)}: ${next.query ? `copied ${capName(old.usual)} to edit` : 'reference changed'}`,
      );
    const unsure = fam.pluralUnsure && d.source !== 'built-in' && !d.formsConfirmed;
    draw(
      html`<h3>${capName(d.name)} <span class="muted">(${d.source}${d.copied ? `, copied from ${d.copied.from} ${d.copied.version}` : ''})</span></h3>
        <p class="type-forms">Names: ${d.names.map(capName).join(', ')} · plural:
          <span class=${unsure ? 'unsure' : ''} title=${unsure ? 'A guess (not in the dictionary): confirm it or correct it' : ''}>${(d.plurals ?? []).map(capName).join(', ')}${unsure ? ' (unsure)' : ''}</span>
          ${
            unsure
              ? html`<button type="button" @click=${async () => {
                  const fix = window.prompt(
                    'The plural of ' + capName(d.name),
                    capName(d.plurals?.[0] ?? ''),
                  );
                  if (!fix) return;
                  try {
                    await call('types.confirm', { name: fam.written ?? d.name, plural: fix.toLowerCase() });
                    await loadFamily();
                    openType(d.name);
                  } catch (e) {
                    status(e.message, true);
                  }
                }}>Confirm…</button>`
              : ''
          }</p>
        ${bases.map(
          ({ v, b }) =>
            html`<section class="inherited" data-base=${v.usual}>
              <h4>Builds on ${capName(v.usual)} <span class="muted">(a live reference${v.version ? `, made against ${v.version}` : ''}${v.when ? `, only when ${v.when}` : ''})</span></h4>
              ${
                b
                  ? html`<dl class="greyed">
                      <dt>found by</dt><dd><code>${b.query}</code></dd>
                      <dt>routes</dt><dd>${(b.routes ?? []).join(', ')}</dd>
                      <dt>settings</dt><dd>${Object.entries(b.settings ?? {})
                        .map(([k, x]) => `${k}: ${JSON.stringify(x)}`)
                        .join(' · ')}</dd>
                    </dl>`
                  : html`<p class="muted">${v.usual} is not defined here.</p>`
              }
              <p>
                <button type="button" title="Keep following the reference (upgrades come with PlayBlocks)" @click=${() => status(`${capName(d.name)} keeps following ${capName(v.usual)}`)}>Leave as it is</button>
                <button type="button" title="Make this type's own copy of the query, to edit (the reference goes)" @click=${() => b && replaceVariant(v, { query: b.query, name: `copy of ${v.usual}` })}>Copy to edit</button>
                <button type="button" title="Use the reference only when a query matches (a conditional)" @click=${() => {
                  const when = window.prompt(
                    `Use ${capName(v.usual)} only when this query matches`,
                    v.when ?? '',
                  );
                  if (when === null) return;
                  const next = { ...v };
                  if (when.trim()) next.when = when.trim();
                  else delete next.when;
                  replaceVariant(v, next);
                }}>Make conditional…</button>
              </p>
            </section>`,
        )}
        ${
          own.length || !bases.length
            ? html`<section class="own"><h4>Its own</h4><dl>
                <dt>found by</dt><dd><code>${own.length ? own.map((v) => v.query).join(' | ') : d.query}</code></dd>
                <dt>routes</dt><dd>${(d.routes ?? []).join(', ')}</dd></dl>
                <button type="button" @click=${() => {
                  $('#type-dialog').close();
                  editCategory({ name: fam.written ?? d.name, query: d.query, where: d.settings?.where });
                }}>Edit query…</button></section>`
            : ''
        }
        <section class="family"><h4>Variants</h4>
          ${
            fam.variants?.length
              ? html`<p>${fam.variants.map((n) => html`<button type="button" class="link" @click=${() => openType(n)}>${capName(n)}</button> `)}</p>`
              : html`<p class="muted">No type builds on ${capName(d.name)} yet.</p>`
          }
          <button type="button" id="type-variant" @click=${async () => {
            const n = window.prompt(
              `A variant of ${capName(d.name)}: its name (a dash is the habit, e.g. Searchable-${capName(d.name)})`,
              `${capName(d.name).replace(/\s+/g, '-')}-Variant`,
            );
            if (!n?.trim()) return;
            try {
              await call('categories.set', { name: n.trim(), usual: d.name });
              status(`${n.trim()} builds on ${capName(d.name)}: everything is inherited until you change it`);
              await loadFamily();
              listCategories();
              openType(n.trim());
            } catch (e) {
              status(e.message, true);
            }
          }}>Create a variant…</button>
        </section>`,
      $('#type-body'),
    );
    if (!$('#type-dialog').open) $('#type-dialog').showModal();
  }
  window.pbOpenType = openType;

  /** Edit a category's query as blocks, then where it looks; saved into the project. */
  function editCategory(c) {
    editQuery(
      c.query ?? '',
      async (q, where) => {
        if (!q) return;
        try {
          await call('categories.set', { name: c.name, query: q, where });
          status(`Saved the category ${c.name} (${where === 'anywhere' ? 'anywhere' : 'here only'})`);
          listCategories();
        } catch (e) {
          status(e.message, true);
        }
      },
      { where: c.where ?? 'here' },
    );
  }
  window.pbEditCategory = editCategory;

  async function listSuites() {
    let suites = [];
    try {
      // A list result comes back as the list itself.
      suites = await call('suite.list');
    } catch {}
    draw(
      suites.length
        ? html`${suites.map(
            (n) =>
              html`<li>${n} <button type="button" data-suite=${n} title="Run each test of this suite on its own" @click=${async () => {
                status(`Running the suite ${n}…`);
                try {
                  const [r] = await call('suite.run', { name: n });
                  status(`Suite ${n}: ${r.passed} passed, ${r.failed} failed (${r.ms} ms)`);
                } catch (e) {
                  status(e.message, true);
                }
              }}>Run</button></li>`,
          )}`
        : html`<li class="muted">no suites (data/suites/)</li>`,
      $('#suite-list'),
    );
  }
  window.pbOpenSpec = (file) => open(file);
  // ---- one test per work area ----
  // The file's whole model stays in memory (state.full); the canvas holds one view of it: one test
  // inside its groups, or the file's setup with each test as one locked line (testview.js).
  const TV = window.pbTestView;
  const viewName = () => (state.test === TV.SETUP ? TV.SETUP : state.test?.label);
  const viewKey = () => (state.file ? `${state.file}#${viewName() ?? ''}` : '');
  function pickTest(model, name) {
    const t = TV.pick(model, name);
    if (t === null) {
      const list = TV.tests(model).map((x) => x.label);
      throw new Error(
        `no test "${name}" in ${state.file}; its tests: ${list.join(', ') || '(none)'}, or "setup"`,
      );
    }
    return t;
  }
  /**
   * Draw the current view of state.full on the canvas. Its root block says what it holds: the test,
   * or the file's setup; the file's parked blocks lie loose beside it, greyed.
   */
  async function showView() {
    const m = state.full;
    const B = window.pbBlocks;
    if (state.test === TV.SETUP) {
      await B.load(ws, m);
      // The file's setup: each test is one locked line here; open it from the test bar to edit it.
      Blockly.Events.disable();
      try {
        for (const b of ws.getAllBlocks(false))
          if (b.type === 'pb_test') {
            b.setCollapsed(true);
            b.setMovable(false);
            b.setDeletable(false);
            b.setEditable(false);
          }
        const root = ws.newBlock('pb_file');
        root.initSvg();
        root.render();
        let last = null;
        // In the file's order (the order they were made in), never by where they lie.
        for (const t of ws.getTopBlocks(false)) {
          if (t === root || t.outputConnection || !t.previousConnection || B.getData(t).parked) continue;
          (last ? last.nextConnection : root.getInput('BODY').connection).connect(t.previousConnection);
          last = t;
          while (last.getNextBlock()) last = last.getNextBlock();
        }
        B.setRoot(ws, root, `File setup · ${state.file}`);
      } finally {
        Blockly.Events.enable();
      }
    } else {
      await B.load(ws, TV.view(m, state.test.path));
      // The test is the root; the groups it sits in hold it, so they stay too.
      let t = ws.getTopBlocks(true).find((x) => !B.getData(x).parked && !x.outputConnection);
      while (t && t.type === 'pb_describe') t = t.getInputTargetBlock('BODY');
      if (t) B.setRoot(ws, t);
    }
    B.placeLoose(ws);
    B.refreshParked(ws);
  }
  /** The whole file as it stands now, with the canvas's edits put in at the test's place. */
  function fullModel() {
    const saved = window.pbBlocks.save(ws, state.trailer, state.split ? null : undefined);
    if (!state.full || !state.test) return saved;
    // Parked blocks that came from the file go back where they stood; new ones at the end.
    if (state.test === TV.SETUP) return { ...saved, blocks: TV.placeParked(state.full.blocks, saved.blocks) };
    return { ...TV.merge(state.full, state.test.path, saved.blocks), trailer: state.trailer };
  }
  /** Another test of the open file (or its setup): the canvas's edits stay in the file's model. */
  async function switchTest(name) {
    if (!state.file) throw new Error('no file is open');
    state.full = fullModel();
    window.pbSelection.keepFor(viewKey());
    state.test = pickTest(state.full, name);
    await showView();
    await window.pbTabs?.opened(state.file, true);
    window.pbSelection.restoreFor(viewKey());
    await Blockly.renderManagement?.finishQueuedRenders?.();
    status(`${state.file}: ${state.test === TV.SETUP ? 'the file setup' : state.test.label}`);
    window.pbReportGui?.();
    return { file: state.file, test: viewName() };
  }
  window.pbSwitchTest = switchTest;
  /** A file's whole model from elsewhere (a tab's kept edits): shown at the same test. */
  async function loadFull(model) {
    const name = viewName();
    state.full = model;
    state.test = TV.pick(model, name) ?? TV.pick(model);
    await showView();
  }
  /**
   * Open a test of a file (its first when none is named). The file already open keeps its edits:
   * another of its tests is a switch, the same one stays; `fresh` reads it from disk again (after a
   * save, or a change written to it on disk).
   */
  async function open(file, quiet = false, testName = undefined, fresh = false) {
    if (!fresh && state.file === file && state.full) {
      if (testName !== undefined && testName !== viewName()) return switchTest(testName);
      await window.pbTabs?.opened(file, true);
      return { file, test: viewName() };
    }
    const [model] = await call('spec.open', { file });
    // Another file replaces the canvas: the open tab keeps its unsaved edits, nothing is lost.
    const kept = state.file && state.file !== file ? window.pbTabs?.holdActive() : false;
    // The selection stays with its tab across a switch: kept by position, put back on return.
    window.pbSelection.keepFor(viewKey());
    const again = state.file === file ? viewName() : undefined;
    state.file = file;
    state.trailer = model.trailer;
    state.full = model;
    state.test = pickTest(model, testName ?? again);
    await showView();
    $('#file-name').textContent = file;
    $('#start-hint')?.setAttribute('hidden', '');
    for (const id of ['#save', '#code', '#run', '#last-run']) $(id).disabled = false;
    state.split = undefined;
    logView.data = undefined;
    if (logView.mode !== 'off') logView.refresh().catch(() => {});
    $('#code-view').hidden = true;
    $('#blockly').hidden = false;
    Blockly.svgResize(ws);
    pills(model);
    if (!quiet) status(`Opened ${file}`);
    refreshValueStyles();
    const firstOpen = !document.body.dataset.opened;
    document.body.dataset.opened = file;
    $('#test-uses').hidden = false;
    // The toolbox shows from the first file opened on: Blockly measures it again, so its blocks
    // open beside it and not under it.
    if (firstOpen) Blockly.svgResize(ws);
    await window.pbTabs?.opened(file);
    window.pbSelection.restoreFor(viewKey());
    // Blockly draws blocks in a queue: open is done only once they are drawn, so an agent's next
    // call (wb.select, wb.snap) finds the blocks where the person sees them (Grok r3, wbsnap:47).
    await Blockly.renderManagement?.finishQueuedRenders?.();
    window.dispatchEvent(new CustomEvent('pb-opened', { detail: { file } }));
    if (kept && !quiet) status(`Opened ${file}; the edits in the other tab are kept there`);
    window.pbReportGui?.();
    return {
      file,
      test: viewName(),
      ...(kept ? { kept: 'the tab you left has unsaved edits, kept in its tab' } : {}),
    };
  }
  const currentModel = () => fullModel();
  async function save() {
    const split = state.split;
    const [r] = await call('spec.save', { file: state.file, model: currentModel() });
    let r2;
    if (split)
      [r2] = await call('spec.save', {
        file: split.file,
        model: window.pbBlocks.save(ws, split.trailer, split.file),
      });
    await open(state.file, true, viewName(), true);
    if (split) await openSplit(split.file);
    status(
      r.changed || r2?.changed ? `Saved ${state.file}${split ? ` and ${split.file}` : ''}` : 'No changes',
    );
    return r;
  }
  $('#save').addEventListener('click', () => save().catch((e) => status(e.message, true)));
  $('#code').addEventListener('click', () => setSubTab('code').catch((e) => status(e.message, true)));
  $('#code-apply').addEventListener('click', async () => {
    const [model] = await call('spec.parse', { text: $('#code-text').value });
    state.trailer = model.trailer;
    await window.pbBlocks.load(ws, model);
    await setSubTab(window.pbLook.view);
    status('Code applied to blocks (save to write the file)');
  });
  // "Make into…": this step and the ones below it become a flow (values
  // typed become inputs with defaults; the steps are replaced by a run of the flow) or a new test
  // (values become a table); or a request the last run saw becomes a service call.
  async function makeInto(first) {
    const blocks = [];
    for (let b = first; b; b = b.getNextBlock())
      if (['pb_line', 'pb_step', 'pb_run'].includes(b.type)) blocks.push(b);
    const sentences = blocks.map((b) => window.pbBlocks.toModel(b).sentence);
    let values = [];
    let requests = [];
    try {
      // A list result comes back as its items.
      values = await call('make.values', { sentences });
    } catch {}
    const st = { kind: 'flow', name: '', picked: values.map(() => true), request: 0 };
    const redraw = () =>
      draw(
        html`<label>Make a <select id="make-kind" @change=${async (e) => {
          st.kind = e.target.value;
          if (st.kind === 'call' && !requests.length)
            try {
              requests = await call('make.requests', {});
            } catch {}
          redraw();
        }}><option value="flow" ?selected=${st.kind === 'flow'}>flow</option><option value="test" ?selected=${st.kind === 'test'}>test</option><option value="call" ?selected=${st.kind === 'call'}>service call</option></select></label>
          <label>Name <input id="make-name" .value=${live(st.name)} @input=${(e) => {
            st.name = e.target.value;
          }}></label>
          ${
            st.kind === 'call'
              ? html`<p class="muted">A request the last run saw:</p>${
                  requests.length
                    ? html`<select id="make-request" @change=${(e) => {
                        st.request = Number(e.target.value);
                      }}>${requests.map((r, n) => html`<option value=${n}>${r.method} ${r.url}</option>`)}</select>`
                    : html`<p>No fetch or XHR requests in the last run.</p>`
                }`
              : html`<p class="muted">${blocks.length} step${blocks.length === 1 ? '' : 's'}. Values typed become ${
                  st.kind === 'flow' ? 'inputs, with these values as defaults' : 'a table, one row now'
                }; untick one to keep it fixed.</p>
                <ul id="make-values">${values.map(
                  (v, n) =>
                    html`<li><label><input type="checkbox" .checked=${st.picked[n]} @change=${(e) => {
                      st.picked[n] = e.target.checked;
                    }}> "${v.value}" as </label><input .value=${live(v.name)} @input=${(e) => {
                      v.name = e.target.value.trim() || v.name;
                    }}></li>`,
                )}</ul>`
          }`,
        $('#make-body'),
      );
    redraw();
    $('#make-dialog').showModal();
    $('#make-dialog').onclose = async () => {
      if ($('#make-dialog').returnValue !== 'ok' || !st.name.trim()) return;
      try {
        if (st.kind === 'call') {
          const req = requests[st.request];
          if (!req) return status('No request to make a service call from', true);
          const [r] = await call('make.into', { kind: 'call', name: st.name, request: req });
          return status(`Made ${r.file}: ${r.call}`);
        }
        const inputs = values.filter((_, n) => st.picked[n]);
        const [r] = await call('make.into', { kind: st.kind, name: st.name, sentences, inputs });
        if (st.kind === 'flow') {
          // The steps are replaced by a run of the new flow.
          const prev = first.previousConnection?.targetConnection;
          const last = blocks.at(-1);
          const next = last.nextConnection?.targetConnection;
          const xy = first.getRelativeToSurfaceXY();
          last.nextConnection?.disconnect();
          first.unplug();
          const run = window.pbBlocks.fromModel(ws, {
            kind: 'step',
            sentence: r.run,
            phrase: { actions: [{ verb: 'run', value: st.name }], raw: { phrases: [r.run], joins: [] } },
          });
          first.dispose(false);
          if (prev) prev.connect(run.previousConnection);
          else run.moveBy(xy.x, xy.y);
          if (next) run.nextConnection.connect(next);
        }
        status(`Made ${r.file}${st.kind === 'flow' ? '; save this file to keep the run step' : ''}`);
      } catch (e) {
        status(e.message, true);
      }
    };
  }
  menu('pb_make_into', 'Make into…', ['pb_line', 'pb_step', 'pb_run'], (b) => makeInto(b), 1);
  window.pbMakeInto = makeInto;

  // Breakpoints: "Pause here" on a step marks it (red outline); a
  // Workbench run stops before it with the page open. Never saved in the test file.
  const breakpoints = new Set();
  const testOf = (b) => {
    for (let p = b; p; p = p.getSurroundParent()) if (p.type === 'pb_test') return p.getFieldValue('TITLE');
    return undefined;
  };
  const markBreak = (b) => b.getSvgRoot?.()?.classList.toggle('pb-breakpoint', breakpoints.has(b.id));
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_breakpoint',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: (s) => (breakpoints.has(s.block.id) ? 'Remove the pause' : 'Pause here'),
    preconditionFn: (s) => (['pb_line', 'pb_step', 'pb_run'].includes(s.block?.type) ? 'enabled' : 'hidden'),
    callback: (s) => {
      if (breakpoints.has(s.block.id)) breakpoints.delete(s.block.id);
      else breakpoints.add(s.block.id);
      markBreak(s.block);
    },
    weight: 1,
  });
  window.pbBreakpoints = breakpoints;
  const breakList = () =>
    [...breakpoints]
      .map((id) => ws.getBlockById(id))
      .filter(Boolean)
      .map((b) => ({ sentence: logView.sentenceOf(b), ...(testOf(b) ? { test: testOf(b) } : {}) }));
  for (const [id, action] of [
    ['#pause-continue', 'continue'],
    ['#pause-step', 'step'],
    ['#pause-stop', 'stop'],
  ])
    $(id).addEventListener('click', async () => {
      $('#pause-bar').hidden = true;
      // Values changed while paused go with the resume and are saved into the current step.
      const edits = [...document.querySelectorAll('#pause-table input.pb-edited')].map((i) => {
        let value = i.value;
        try {
          value = JSON.parse(i.value);
        } catch {}
        return { key: i.dataset.key, value };
      });
      pausedAt = '';
      await call('pause.resume', { action, ...(edits.length ? { edits } : {}) });
    });
  // Memory while paused: the test's values as a table; masked ones shown
  // masked and not editable; a changed box is marked and sent on resume.
  let pausedAt = '';
  const showValues = (p) => {
    if (pausedAt === `${p.at}`) return;
    pausedAt = `${p.at}`;
    const t = $('#pause-table');
    t.replaceChildren();
    for (const [where, list] of [
      ['test', p.values?.test ?? []],
      ['run', p.values?.run ?? []],
    ])
      for (const e of list) {
        const tr = document.createElement('tr');
        const k = document.createElement('td');
        k.textContent = where === 'run' ? `${e.key} (run)` : e.key;
        const v = document.createElement('td');
        const i = document.createElement('input');
        i.value = typeof e.value === 'string' ? e.value : JSON.stringify(e.value);
        i.dataset.key = e.key;
        i.disabled = where === 'run' || e.masked === true;
        i.addEventListener('input', () => i.classList.add('pb-edited'));
        v.append(i);
        tr.append(k, v);
        t.append(tr);
      }
    $('#pause-values').hidden = !t.children.length;
  };
  const watchPause = async () => {
    try {
      const [p] = await call('pause.state', {});
      if (!p) {
        $('#pause-bar').hidden = true;
        return;
      }
      $('#pause-where').textContent = `Paused before: ${p.sentence}${p.test ? ` (in "${p.test}")` : ''}`;
      $('#pause-bar').hidden = false;
      showValues(p);
      const hit = logView.stepBlocks().find(({ b }) => logView.sentenceOf(b) === p.sentence);
      if (hit) {
        if (Blockly.common?.setSelected) Blockly.common.setSelected(hit.b);
        ws.centerOnBlock(hit.b.id);
      }
    } catch {}
  };

  // ---- play from a block, play the selection, pause and stop, the trail ----
  // The play bar sits at the top selected block: Play runs from there (the playhead), Play selection
  // runs only the selected steps top to bottom and stops after the last (a selected parent counts
  // its children), Pause and Stop act on the whole run between steps. While a run goes the step it is
  // on is drawn strongest and the two before it dimmer (the trail); agents read it with trail.state.
  // The selection's steps and the bar's buttons come from playsel.js (unit-tested): only what is
  // nested inside a block counts as its own, never the steps after it.
  // A parked block never runs: a play leaves out what is loose beside the root.
  const stepsOf = (ids) =>
    window.pbPlaySel.stepsOf(
      (id) => ws.getBlockById(id),
      ids.filter((id) => {
        const b = ws.getBlockById(id);
        return b && !window.pbBlocks.isLoose(ws, b.getRootBlock());
      }),
      (b) => logView.sentenceOf(b),
    );
  const mainSelection = () => window.pbSelection?.editors?.get('canvas')?.sel?.state?.().ids ?? [];
  const playBar = $('#play-bar');
  const placePlayBar = () => {
    if (!playBar) return;
    const ids = mainSelection();
    const top = ids.map((id) => ws.getBlockById(id)).find(Boolean);
    if (!top || !stepsOf([top.id]).length) {
      playBar.hidden = !state.running;
      return;
    }
    // Beside the block's first line, to its right, so it never covers the step above or below it
    // (Grok r4: placed above the block, it took the click meant for the step before).
    // Always inside the canvas: a block wider than the canvas has it at the canvas's right edge.
    const r = top.getSvgRoot().getBoundingClientRect();
    const box = $('#blockly').getBoundingClientRect();
    const bar = playBar.getBoundingClientRect();
    const left = Math.max(box.left + 6, Math.min(r.right + 6, box.right - bar.width - 18));
    playBar.style.left = `${left}px`;
    playBar.style.top = `${Math.min(Math.max(box.top + 4, r.top), box.bottom - bar.height - 4)}px`;
    playBar.hidden = false;
    // Play selection shows for two or more steps (one block with steps nested in it counts).
    $('#play-sel').hidden = !window.pbPlaySel.buttons(stepsOf(ids)).selection;
  };
  ws.addChangeListener(() => setTimeout(placePlayBar, 0));
  const drawTrail = async () => {
    try {
      const [t] = await call('trail.state', {});
      for (const { b } of logView.stepBlocks())
        b.getSvgRoot()?.classList.remove('pb-trail-0', 'pb-trail-1', 'pb-trail-2');
      (t.trail ?? []).forEach((x, k) => {
        const hit = logView.stepBlocks().find(({ b }) => logView.sentenceOf(b) === x.sentence);
        hit?.b.getSvgRoot()?.classList.add(`pb-trail-${k}`);
      });
    } catch {}
  };
  $('#play-from')?.addEventListener('click', () => {
    const [first] = stepsOf(mainSelection().slice(0, 1));
    if (first) runWith({ from: first }, `from "${first}"`);
  });
  $('#play-sel')?.addEventListener('click', () => {
    const only = stepsOf(mainSelection());
    if (only.length) runWith({ only, from: only[0] }, `${only.length} selected step(s)`);
  });
  $('#play-pause')?.addEventListener('click', () =>
    call('pause.request', { action: 'pause' }).catch(() => {}),
  );
  $('#play-stop')?.addEventListener('click', () => call('pause.request', { action: 'stop' }).catch(() => {}));
  // A playhead set without running (the block's right-click item): the next Play starts there.
  window.pbPlayFrom = (b) => {
    const [first] = stepsOf([b.id]);
    if (first) return runWith({ from: first }, `from "${first}"`);
  };

  $('#run').addEventListener('click', () => runWith({}, ''));
  /**
   * The headless mark in the play bar: on while a run's browser has no window. A run is headed when
   * you chose to show the browser, or when every project it runs is headed in the config.
   */
  async function headlessMark() {
    const [[list], [launch]] = await Promise.all([call('projects.list'), call('launch.show')]);
    const own = launch.own ?? {};
    const picked = own.projects?.length ? own.projects : null;
    const runs = list.projects.length
      ? list.projects.filter((p) => !picked || picked.includes(p.name))
      : [list.defaults ?? {}];
    const hidden = own.headed ? 0 : runs.filter((p) => !p.headed).length;
    const mark = $('#run-headless');
    mark.textContent = hidden && hidden < runs.length ? `headless (${hidden} of ${runs.length})` : 'headless';
    mark.hidden = !hidden || !state.running;
  }
  async function runWith(scope, what) {
    if (state.running) return;
    state.running = true;
    if (playBar) playBar.hidden = false;
    status(`Running ${state.file}${what ? ` (${what})` : ''}…`);
    // While the run goes, the log view follows it: each step lights up as it runs.
    const timer = setInterval(() => {
      logView.live();
      drawTrail();
    }, 1000);
    const pauses = setInterval(watchPause, 500);
    try {
      // Rows to run: only those rows of table-driven tests.
      const rows = $('#run-rows').value.trim();
      const bps = breakList();
      // A project that names PlayBlocks but has not installed it cannot run: say so plainly.
      const [ready] = await call('project.ready');
      if (!ready.ready) throw new Error(`${ready.why}: ${ready.fix}`);
      // Whether this run's browser has a window: your own choice, else the config's projects.
      headlessMark().catch(() => {});
      // Your own choices (the launch block's Workbench layer) are added by the run itself.
      const [r] = await call('test', {
        files: [state.file],
        stream: false,
        workbench: true,
        ...(rows ? { rows } : {}),
        ...(bps.length ? { breakpoints: JSON.stringify(bps) } : {}),
        // The work area holds one test: Run runs that test; the file setup runs the file.
        ...(state.test && state.test !== TV.SETUP
          ? { grep: `(^| )${state.test.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$` }
          : {}),
        ...scope,
      });
      status(`${r.passed} passed, ${r.failed} failed (${r.ms} ms)`);
    } catch (e) {
      status(e.message, true);
    } finally {
      state.running = false;
      $('#run-headless').hidden = true;
      clearInterval(timer);
      clearInterval(pauses);
      window.pbLook.clear(ws, 'live');
      for (const { b } of logView.stepBlocks())
        b.getSvgRoot()?.classList.remove(
          'pb-running',
          'pb-trigger-now',
          'pb-trail-0',
          'pb-trail-1',
          'pb-trail-2',
        );
      $('#pause-bar').hidden = true;
      placePlayBar();
      if (logView.mode !== 'off') await logView.refresh();
    }
  }

  // ---- the value-style dictionary: where a value comes from, whether it can change ----
  let styleFacts;
  async function refreshValueStyles() {
    const known = window.pbPills.known;
    styleFacts ??= Promise.all([
      call('reserved.list').catch(() => []),
      call('keys.list').catch(() => []),
    ]).then(([reserved, keys]) => {
      for (const r of reserved) known.reserved[r.name] = r.kind;
      for (const k of keys) if (k.kind === 'data') known.dataKeys.add(String(k.key).split('.')[0]);
    });
    await styleFacts;
    // Keys this spec saves as constants or secrets.
    known.constants.clear();
    known.secrets.clear();
    const plans = await Promise.all(
      ws
        .getAllBlocks(false)
        .filter((b) => b.type === 'pb_line' && /\bsave\b/.test(b.sentence_()))
        .map((b) =>
          call('parse', { sentence: b.sentence_() }).then(
            ([p]) => p.actions,
            () => [],
          ),
        ),
    );
    for (const acts of plans)
      for (const a of acts)
        if (a.verb === 'save' && a.saveAs) {
          if (a.saveHow?.constant) known.constants.add(a.saveAs);
          if (a.saveHow?.secret) known.secrets.add(a.saveAs);
        }
    for (const b of ws.getAllBlocks(false)) if (b.type === 'pb_pill' && !b.hint_) b.setPill_(b.text_);
    // Browser properties fixed when a browser opens: their names and values on the opening step are
    // drawn fixed, and a step that sets one later is flagged.
    const props = window.pbSchema?.browserProps ?? [];
    const fixedProp = (name) =>
      props.find((p) => p.openOnly && p.names.some((n) => n.toLowerCase() === String(name).toLowerCase()));
    const lines = ws.getAllBlocks(false).filter((b) => b.type === 'pb_line');
    const acts = await Promise.all(
      lines.map((b) =>
        /\bBrowser\b/.test(b.sentence_())
          ? call('parse', { sentence: b.sentence_() }).then(
              ([p]) => p.actions,
              () => [],
            )
          : [],
      ),
    );
    lines.forEach((line, k) => {
      const fixed = new Set();
      let later = '';
      for (const a of acts[k]) {
        if (a.verb === 'open' && a.kind === 'browser') {
          for (const [n, v] of a.props ?? []) if (fixedProp(n)) fixed.add(n).add(v);
        } else if (a.verb === 'browser' && a.browserOp === 'set' && fixedProp(a.prop))
          later = fixedProp(a.prop).name;
      }
      for (const v of line.getDescendants(false).filter((x) => x.type === 'sb_value'))
        v.setFixed_?.(fixed.has(v.text_));
      line.setWarningText(
        later
          ? `"${later}" is fixed when a browser opens: give it on the step that opens the browser (open a new Browser having "${later}" set to …).`
          : null,
      );
    });
    for (const v of ws.getAllBlocks(false)) if (v.type === 'sb_value') v.restyle_?.();
  }
  window.pbRefreshValueStyles = refreshValueStyles;
  window.pbEditReference = editPill;
  // Help ▸ Value styles: the key to what the colours and marks mean, a tab of its own.
  $('#help-styles')?.addEventListener('click', () => $('#styles-dialog').showModal());
  draw(
    html`${Object.entries(window.pbPills.STYLES).map(
      ([id, s]) =>
        html`<li data-style=${id}><span class=${`swatch style-${id}`}>${s.glyph || 'Aa'}</span> <b>${s.label}</b> <span class="muted">${s.help}</span></li>`,
    )}`,
    $('#value-styles-list'),
  );

  // ---- profiles: the config's Playwright projects, and your own preferences ----
  async function openProfiles() {
    let list = { projects: [] };
    let launch = { rows: [], own: {} };
    try {
      [list] = await call('projects.list');
      [launch] = await call('launch.show');
    } catch (e) {
      return status(e.message, true);
    }
    const prefs = { ...launch.own, pace: launch.own.settings?.stepPause };
    const picked = new Set(prefs.projects ?? []);
    const cell = (v) =>
      v === undefined
        ? html`<span class="muted">·</span>`
        : typeof v === 'object'
          ? JSON.stringify(v)
          : String(v);
    draw(
      html`${
        list.projects.length
          ? html`<table class="profiles"><thead><tr><th>Run</th><th>Project</th><th>Browser</th><th>Base URL</th><th>Screen</th><th>Traits</th><th>Workers</th><th>Settings</th></tr></thead><tbody>
          ${list.projects.map(
            (
              p,
            ) => html`<tr><td><input type="checkbox" class="profile-pick" data-name=${p.name} ?checked=${picked.has(p.name)}></td>
              <td><b>${p.name}</b></td><td>${p.browser}</td><td>${cell(p.baseURL)}</td><td>${cell(p.screen)}</td>
              <td>${[p.mobile ? 'mobile' : '', p.touch ? 'touch' : '', p.language ?? '', p.timeZone ?? '', p.headed ? 'headed' : ''].filter(Boolean).join(', ') || html`<span class="muted">·</span>`}</td>
              <td>${cell(p.workers ?? list.workers)}</td><td>${cell(p.settings)}</td></tr>`,
          )}</tbody></table><p class="muted">None ticked: every project runs, as the config says.</p>`
          : html`<p class="muted">The config (${list.config ?? 'none'}) has no projects: one default profile (${list.defaults?.browser ?? 'chromium'}${list.defaults?.baseURL ? `, ${list.defaults.baseURL}` : ''}). Add projects to playwright.config.ts to have several.</p>`
      }
      <fieldset><legend>The launch block: each setting for the next Workbench run, and where it comes from</legend>
        <table class="launch"><tbody>${launch.rows
          .filter((r) => r.from !== 'default')
          .map(
            (
              r,
            ) => html`<tr data-launch=${r.key}><td>${r.key}</td><td><b>${typeof r.value === 'object' ? JSON.stringify(r.value) : String(r.value)}</b></td>
              <td><span class=${`tag from-${r.from}`}>${r.from}</span></td>
              <td class="muted">${r.layers
                .slice(0, -1)
                .map(
                  (l) =>
                    html`<s>${l.layer}: ${typeof l.value === 'object' ? JSON.stringify(l.value) : String(l.value)}</s> `,
                )}</td></tr>`,
          )}</tbody></table>
        ${launch.rows.some((r) => r.from !== 'default') ? '' : html`<p class="muted">Every setting has its default value.</p>`}
      </fieldset>
      <fieldset class="upgrade-check"><legend>After a PlayBlocks upgrade (a tool, never part of a plain run)</legend>
        <button type="button" id="upgrade-check" @click=${runUpgradeCheck} title="What changed in the built-in types and built-in profiles since the last check, the tests that use them rerun, each catalog map rerun (upgrade.check)">Upgrade check</button>
        <label><input type="checkbox" id="upgrade-norun"> List the tests only</label>
        <div id="upgrade-result"></div>
      </fieldset>
      <fieldset><legend>Your own, for Workbench runs (the launch block's last layer; never saved to a file)</legend>
        <label><input type="checkbox" id="pref-headed" ?checked=${!!prefs.headed}> Show the browser (headed)</label>
        <label>Base URL <input id="pref-base" placeholder="the config's" .value=${prefs.baseUrl ?? ''}></label>
        <label>Pace between steps <input id="pref-pace" type="number" min="0" style="width:6rem" .value=${String(prefs.pace ?? 0)}> ms</label>
      </fieldset>`,
      $('#profiles-body'),
    );
    const dlg = $('#profiles-dialog');
    dlg.showModal();
    dlg.onclose = async () => {
      if (dlg.returnValue !== 'ok') return;
      try {
        const pace = Number($('#pref-pace').value) || 0;
        const settings = { ...(launch.own.settings ?? {}) };
        if (pace) settings.stepPause = pace;
        else delete settings.stepPause;
        await call('launch.set', {
          projects: [...document.querySelectorAll('.profile-pick:checked')].map((x) => x.dataset.name),
          headed: $('#pref-headed').checked,
          baseUrl: $('#pref-base').value.trim(),
          settings,
        });
        status('Your choices are in the launch block; Workbench runs use them.');
      } catch (e) {
        status(e.message, true);
      }
    };
  }
  $('#profiles').addEventListener('click', openProfiles);

  // ---- the upgrade check: the same operation as the CLI and MCP tool ----
  async function runUpgradeCheck() {
    const box = $('#upgrade-result');
    draw(html`<p class="muted">Checking…</p>`, box);
    let r;
    try {
      [r] = await call('upgrade.check', { run: !$('#upgrade-norun').checked });
    } catch (e) {
      return draw(html`<p class="error">${e.message}</p>`, box);
    }
    draw(
      html`${r.warnings.map((w) => html`<p class="warn">${w}</p>`)}
        ${
          r.first
            ? ''
            : html`<p>From ${r.from} to ${r.to}: ${r.changes.length} change${r.changes.length === 1 ? '' : 's'}.</p>
        <ul class="upgrade-changes">${r.changes.map(
          (c) =>
            html`<li><b>${c.type || c.builtIn}</b> ${c.change}${c.builtIn ? html` <span class="tag">built-in profile ${c.builtIn}</span>` : ''}${c.notes.length ? html` <span class="muted">${c.notes.join('; ')}</span>` : ''}</li>`,
        )}</ul>
        ${r.tests.length ? html`<p>Tests that use them:</p><ul>${r.tests.map((t) => html`<li>${t.file} <span class="muted">${t.uses.join(', ')}</span></li>`)}</ul>` : ''}
        ${r.maps.map((m) => html`<p>Catalog map of ${m.profile}: ${m.error ?? (m.changes?.length ? m.changes.join('; ') : 'no change')}</p>`)}
        ${r.run ? html`<p>Rerun: ${r.run.passed} passed, ${r.run.failed} failed.</p>` : ''}`
        }
        <p class="muted">${r.baseline ? `Baseline moved to ${r.to} (${r.baseline}).` : 'Baseline kept.'}</p>`,
      box,
    );
  }

  // ---- a profile's effective view: every inheritable entry,
  // inherited ones greyed with their source and shown as their actual blocks (never a pointer, no
  // "do the usual" block); each can be copied, deleted, wrapped in a conditional or re-pointed ----
  const SECTION_TITLES = {
    types: 'Element types',
    verbs: 'Verbs',
    shortcuts: 'Keyboard shortcuts',
    programs: 'Desktop programs',
    icons: 'Icon names',
    services: 'Health checks (services)',
    causes: 'Possible causes',
    secretFields: 'Secret fields',
  };
  /** A definition drawn as nested map blocks: one row per slot, values as pills. */
  const defBlock = (v) =>
    v === null || v === undefined
      ? html`<span class="muted">(not there)</span>`
      : typeof v !== 'object'
        ? html`<span class="pill">${String(v)}</span>`
        : Array.isArray(v)
          ? html`<span class="def-list">${v.map((x) => html`<span class="def-item">${defBlock(x)}</span>`)}</span>`
          : html`<div class="def-map">${Object.entries(v).map(
              ([k, x]) => html`<div class="def-slot"><span class="def-key">${k}</span> ${defBlock(x)}</div>`,
            )}</div>`;
  async function openProfileView(name) {
    let v;
    try {
      [v] = await call('profile.effective', { name });
    } catch (e) {
      return status(e.message, true);
    }
    const act = async (e, action, extra = {}) => {
      try {
        await call('profile.entry', { name, section: e.section, key: e.key, action, ...extra });
        status(`${name}: ${e.section} ${e.key}: ${action}`);
        await openProfileView(name);
      } catch (err) {
        status(err.message, true);
      }
    };
    const keyed = ['types', 'verbs', 'shortcuts', 'programs', 'icons', 'services'];
    // Switching off is one operation for every kind (defs.change): the section's kind in the registry.
    const KIND_OF = {
      types: 'type',
      verbs: 'verb-way',
      shortcuts: 'shortcut',
      programs: 'program',
      icons: 'icon',
      services: 'service',
    };
    const switchOff = async (e) => {
      try {
        await call('defs.change', { at: `project/${name}/${KIND_OF[e.section]}/${e.key}`, action: 'off' });
        status(`${name}: ${e.key} is switched off`);
        await openProfileView(name);
      } catch (err) {
        status(err.message, true);
      }
    };
    const sections = [...new Set(v.entries.map((e) => e.section))];
    draw(
      html`<p class="muted">Layers, lowest first: PlayBlocks, ${v.chain.join(', ')}. Own entries are this profile's; greyed ones are inherited, shown as they will run, locked until copied.</p>
      ${
        v.clashes.length
          ? html`<div class="profile-block clash">${v.clashes.map(
              (c) =>
                html`<div class="clash-line">"${c.type}" is defined by ${c.candidates.map((x) => x.include).join(' and ')}: settle it in the Profiles dialog (a winner) or with profile.settle.</div>`,
            )}</div>`
          : ''
      }
      ${sections.map(
        (
          s,
        ) => html`<details class="profile-section" ?open=${s !== 'types'} data-section=${s}><summary>${SECTION_TITLES[s] ?? s} <span class="muted">${v.entries.filter((e) => e.section === s).length}</span></summary>
          ${v.entries
            .filter((e) => e.section === s)
            .map(
              (
                e,
              ) => html`<div class=${`entry-block${e.own ? ' own' : ' inherited'}${e.entry?.when ? ' conditional' : ''}`} data-key=${e.key}>
                <details><summary><b>${e.key}</b> <span class="tag from-layer" title="where it comes from">${e.own ? 'own' : e.from}</span>
                ${e.entry?.from ? html`<span class="tag">inherits from ${e.entry.from}</span>` : ''}
                ${e.entry?.when ? html`<span class="tag">if ${e.entry.when}</span>` : ''}</summary>
                ${defBlock(e.value)}
                ${
                  e.layers.length > 1
                    ? html`<div class="muted">Also defined by: ${e.layers
                        .slice(1)
                        .map((l) => l.from)
                        .join(', ')}</div>`
                    : ''
                }
                </details>
                ${
                  keyed.includes(e.section)
                    ? html`<span class="entry-actions">
                  ${!e.own ? html`<button type="button" data-act="copy" @click=${() => act(e, 'copy')} title="Make this profile's own copy to edit">Copy</button>` : ''}
                  <button type="button" data-act="off" @click=${() => switchOff(e)} title="Not there at all while this profile is in force (defs.change --action off)">Switch off</button>
                  <button type="button" data-act="conditional" @click=${() => {
                    const when = prompt(
                      'Hold this entry only while this condition is true (a template):',
                      e.entry?.when ?? "{{$INITIATOR.os = 'windows'}}",
                    );
                    if (when) act(e, 'conditional', { when });
                  }} title="Wrap it in a conditional">If…</button>
                  <select data-act="repoint" title="Inherit from another layer" @change=${(ev) => ev.target.value && act(e, 'repoint', { from: ev.target.value })}>
                    <option value="">Inherit from…</option>${['PlayBlocks', ...v.chain.slice(0, -1)].map((l) => html`<option value=${l}>${l}</option>`)}</select>
                  ${e.entry ? html`<button type="button" data-act="reset" @click=${() => act(e, 'reset')} title="Drop this entry">Reset</button>` : ''}
                </span>`
                    : ''
                }
              </div>`,
            )}</details>`,
      )}`,
      $('#profile-view-body'),
    );
    $('#profile-view-title').textContent = `Profile ${v.profile}: effective view`;
    const dlg = $('#profile-view-dialog');
    if (!dlg.open) dlg.showModal();
  }
  window.pbOpenProfileView = openProfileView;

  // ---- the master block: E-shaped, Playwright's config on
  // top (fixed), PlayBlocks' settings in the header, every test and flow inside ----
  /**
   * The master block with the Playwright slot and the settings rows, into a workspace: the same
   * block for the dialog and for the frame above the canvas (W5, Dan 2:16 PM: a real Blockly block
   * that collapses). Edits are written as they are made, through pwconfig.set and settings.set.
   */
  /** What the master block shows, fetched before any block is built (events stay on meanwhile). */
  async function masterData() {
    try {
      const [pw] = await call('pwconfig.show');
      const [st] = await call('settings.show');
      // The root profile's standalone whenever lines (its body), shown as blocks that hold their step.
      const [r] = await call('profile.rows', {});
      return { pw, st: { ...st, rows: r.rows } };
    } catch (e) {
      status(e.message, true);
      return undefined;
    }
  }
  async function fillMaster(ws, showCode, pre) {
    const got = pre ?? (await masterData());
    if (!got) return {};
    const { pw, st } = got;
    const timers = {};
    const later = (k, fn) => {
      clearTimeout(timers[k]);
      timers[k] = setTimeout(() => fn().catch((e) => status(e.message, true)), 500);
    };
    const m = ws.newBlock('pb_master');
    const c = ws.newBlock('pb_pwconfig');
    for (const b of [m, c]) {
      b.initSvg();
      b.render();
    }
    m.getInput('PW').connection.connect(c.previousConnection);
    const showPw = (p) =>
      c.showValues_(
        p.values,
        (path, value) =>
          later(`pw:${path}`, async () => {
            await call('pwconfig.set', { path, value: JSON.stringify(value) });
            status(`playwright.config.ts: ${path} = ${JSON.stringify(value)}`);
          }),
        (v) => showCode(v, p),
      );
    showPw(pw);
    const showSettings = (s) => {
      const input = m.getInput('SETTINGS');
      // The first block holds the rest of the chain: disposing it removes them all.
      input.connection.targetBlock()?.dispose(false);
      if (input.fieldRow.some((f) => f.name === 'NONE')) input.removeField('NONE');
      const settings = { ...(s.project ?? {}) };
      chainInto(input, [
        ...settingBlocks(ws, settings, s, {
          onSet: (k, v) =>
            later(`pb:${k}`, async () => {
              await call('settings.set', { key: k, value: JSON.stringify(v) });
              status(`${s.file}: ${k} = ${JSON.stringify(v)}`);
            }),
        }),
        ...rowBlocks(ws, s.rows ?? []),
      ]);
      if (!Object.keys(settings).length && !s.rows?.length)
        input.appendField('(every setting has its default)', 'NONE');
      m.render();
    };
    showSettings(st);
    /** After a default is copied: the settings and the Playwright slot read again, in place. */
    const refresh = async () => {
      const again = await masterData();
      if (!again) return;
      Blockly.Events.disable();
      try {
        showPw(again.pw);
        showSettings(again.st);
      } finally {
        Blockly.Events.enable();
      }
    };
    return { m, pw, st, refresh };
  }
  window.pbFillMaster = fillMaster;

  /** Link blocks one under the other into a statement input. */
  function chainInto(input, blocks) {
    let prev = null;
    for (const b of blocks) {
      (prev ? prev.nextConnection : input.connection).connect(b.previousConnection);
      prev = b;
    }
  }
  /**
   * A profile's standalone whenever lines as blocks that hold their step: a hook on a moment, or a
   * trigger. They are changed in the profile's file, where they are written.
   */
  function rowBlocks(ws, rows) {
    const moments = ['step starts', 'step ends', 'phrase starts', 'phrase ends'];
    return rows.map((r) => {
      const b = ws.newBlock(moments.includes(r.on) ? 'pb_hook' : 'pb_trigger');
      b.initSvg();
      b.setFieldValue(r.name, 'NAME');
      b.setFieldValue(` · ${r.on}`, 'WHEN');
      const h = ws.newBlock('pb_heldstep');
      h.initSvg();
      h.setFieldValue(r.step, 'SENTENCE');
      b.getInput('DO').connection.connect(h.previousConnection);
      for (const x of [h, b]) {
        x.setEditable(false);
        x.render();
      }
      return b;
    });
  }
  /** What kind of field a setting takes: from the settings panel's rows (a list is a drop-down). */
  const settingKind = (k) => SETTING_ROWS.find((r) => r[0] === k)?.[2];
  /**
   * A profile's settings as blocks: one one-field block per plain setting (nested maps one level
   * down, focus.normal), and hooks and triggers as blocks that hold the step they run.
   */
  function settingBlocks(ws, settings, st, { onSet, locked, copy } = {}) {
    const out = [];
    const make = (type) => {
      const b = ws.newBlock(type);
      b.initSvg();
      return b;
    };
    const held = (b, sentence, onChange) => {
      const h = make('pb_heldstep');
      h.setFieldValue(sentence ?? '', 'SENTENCE');
      if (onChange) h.getField('SENTENCE').setValidator((x) => (onChange(x), x));
      b.getInput('DO').connection.connect(h.previousConnection);
      if (locked) h.setEditable(false);
      h.render();
    };
    for (const [k, v] of Object.entries(settings)) {
      if (k === 'hooks' || k === 'triggers') {
        const items =
          k === 'hooks'
            ? Object.entries(v ?? {}).flatMap(([moment, list]) =>
                Object.entries(list ?? {})
                  .filter(([n]) => n !== 'inherit')
                  .map(([n, it]) => [moment, n, it]),
              )
            : Object.entries(v ?? {}).map(([n, it]) => [null, n, it]);
        for (const [moment, n, it] of items) {
          const b = make(k === 'hooks' ? 'pb_hook' : 'pb_trigger');
          b.setFieldValue(n, 'NAME');
          const when =
            it === 'off' ? 'off here' : moment ? moment : typeof it === 'object' ? `on ${it.on ?? ''}` : '';
          b.setFieldValue(` · ${when}`, 'WHEN');
          if (it && typeof it === 'object') held(b, it.do ? `(built in: ${it.do})` : it.step);
          if (locked) b.setEditable(false);
          b.render();
          out.push(b);
        }
        continue;
      }
      const leaves =
        v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        Object.values(v).every((x) => x === null || typeof x !== 'object')
          ? Object.entries(v).map(([j, x]) => [`${k}.${j}`, x])
          : [[k, v]];
      for (const [key, value] of leaves) {
        const b = make('pb_setting');
        b.setup_(key, value, settingKind(key), st?.help?.[key] ?? st?.help?.[k], locked ? undefined : onSet);
        if (locked) {
          b.setEditable(false);
          b.copy_ = copy;
        }
        b.render();
        out.push(b);
      }
    }
    return out;
  }

  /**
   * PlayBlocks' defaults block above the master: collapsed to one line, view only; copying a value
   * puts it on the root profile (or playwright.config.ts) to change there.
   */
  function defaultsBlock(ws, st, pw, reframe) {
    const d = ws.newBlock('pb_defaults');
    d.initSvg();
    const copyPb = async (key, value) => {
      await call('settings.set', { key, value: JSON.stringify(value) });
      status(`Copied ${key} to ${st.file}: change it on the master block`);
      reframe();
    };
    const copyPw = async (key, value) => {
      await call('pwconfig.set', { path: key, value: JSON.stringify(value) });
      status(`Copied ${key} to playwright.config.ts: change it in the master block's Playwright slot`);
      reframe();
    };
    // Its rows are made when it is first opened: collapsed, it is one line and no blocks.
    d.fill_ = () => {
      if (d.filled_) return;
      d.filled_ = true;
      Blockly.Events.disable();
      try {
        chainInto(d.getInput('PB'), settingBlocks(ws, st.defaults ?? {}, st, { locked: true, copy: copyPb }));
        chainInto(
          d.getInput('PWD'),
          settingBlocks(ws, pw.defaults ?? {}, undefined, { locked: true, copy: copyPw }),
        );
        for (const b of d.getDescendants(false)) b.setMovable(false);
      } finally {
        Blockly.Events.enable();
      }
    };
    d.render();
    d.setSlim_(true);
    return d;
  }

  /**
   * The project overview (Dan, 2026-12-16): the root profile as the master block (PlayBlocks'
   * settings for every test and flow, Playwright's config in its slot), PlayBlocks' defaults above
   * it, and every test file inside it, one line each. A map you open on purpose: an open test shows
   * only itself. The master block's fields write the root profile (profiles/default/profile.ts) and
   * playwright.config.ts as they change; a double-click on a test opens it.
   */
  async function fillOverview(ows) {
    const pre = await masterData();
    if (!pre) return;
    const files = (await call('spec.list')).filter((f) => /\.(spec|test)\.[cm]?[jt]s$/.test(f));
    Blockly.Events.disable();
    let r;
    try {
      ows.clear();
      r = await fillMaster(
        ows,
        (v, p) =>
          status(`${v.path}: ${v.code} (worked out in code: edit it in ${p.file ?? 'playwright.config.ts'})`),
        pre,
      );
      if (!r.m) return;
      const m = r.m;
      m.setMovable(false);
      m.setDeletable(false);
      m.toggleSlim_ = () => m.setSlim_(!m.slim_);
      const set = Object.keys(r.st.project ?? {});
      const profile = r.st.project?.profile;
      m.setFieldValue(
        ` · ${set.length ? `${set.length} set` : 'all defaults'}${profile ? ` · profile ${profile}` : ''}`,
        'SUMMARY',
      );
      m.setSlim_(false);
      // Every test file inside it, one line each (read only here: a double-click opens it).
      const body = m.getInput('BODY').connection;
      let last = null;
      for (const f of files) {
        const b = ows.newBlock('pb_code');
        window.pbBlocks.setData(b, { kind: 'code', text: `// ${f}`, file: f });
        b.setFieldValue(`▷ ${f}`, 'PREVIEW');
        b.setTooltip(`${f}: double-click to open it`);
        b.setEditable(false);
        b.setDeletable(false);
        b.setMovable(false);
        b.initSvg();
        b.render();
        (last ? last.nextConnection : body).connect(b.previousConnection);
        last = b;
      }
      const d = defaultsBlock(ows, r.st, r.pw, () => r.refresh().catch((e) => status(e.message, true)));
      d.moveTo?.(new Blockly.utils.Coordinate(16, 16));
      const below = () => m.moveTo?.(new Blockly.utils.Coordinate(16, 16 + d.getHeightWidth().height + 16));
      d.onSlim_ = below;
      below();
      state.master = r;
    } finally {
      Blockly.Events.enable();
    }
    ows.clearUndo();
    if (!ows.pbOverviewWired) {
      ows.pbOverviewWired = true;
      ows.getParentSvg().addEventListener('dblclick', (e) => {
        const g = e.target.closest?.('g.blocklyDraggable[data-id]');
        const b = g && ows.getBlockById(g.getAttribute('data-id'));
        const f = b && window.pbBlocks.getData(b).file;
        if (f) open(f).catch((err) => status(err.message, true));
      });
    }
  }

  /** View ▸ Project overview: the overview, and Playwright's options unfolded in the root profile. */
  async function openMaster() {
    await window.pbDocs.overview();
    await window.pbProfiles?.show('project');
    await window.pbProfiles?.openKind('playwright', { tab: false });
  }
  /**
   * Playwright's options in their tab: General first (the ones most projects set), then a tab per
   * part of Playwright's own structure. Each row: its plain name, its key small under it, its value
   * as real text (select, copy, edit one character), and where the value comes from. An edit
   * writes it into playwright.config.ts; Reset takes it out again. `at` opens a tab, or one option.
   */
  const PW_TABS = ['General', 'Run', 'Browser and page', 'Recording'];
  const PW_TAG = {
    'your file': 'set here',
    default: 'default',
    'needed to run': 'needed to run',
    "Playwright's default": "Playwright's default",
  };
  let pwTab = 'General';
  async function showMasterPanel(at = {}) {
    const { pw, st } = state.master ?? (await masterData()) ?? {};
    $('#master-panel').hidden = false;
    $('#master-note').textContent = pw?.file
      ? `Playwright's values are constants (read once before any test); a run can set some at its start in the launch block. Settings: ${st?.file}.`
      : 'No playwright.config.ts in this project.';
    if (at.group) pwTab = at.group;
    const write = async (o, raw) => {
      // Clearing the box is a value (empty text), never a reset: Reset is its own button.
      let value;
      if (raw === '') {
        if (!/string/.test(o.type)) {
          status(`${o.label}: type a value; Reset gives the default back`, true);
          return drawAll();
        }
        value = '';
      } else
        try {
          value = JSON.parse(raw);
        } catch {
          value = raw;
        }
      await call('pwconfig.set', { path: o.path, value: JSON.stringify(value) });
      status(`playwright.config.ts: ${o.path} = ${JSON.stringify(value)}`);
      await drawAll();
    };
    const reset = async (paths) => {
      for (const p of paths) await call('pwconfig.reset', { path: p });
      status(
        paths.length === 1
          ? `playwright.config.ts: ${paths[0]} back to its default`
          : `${paths.length} options back to their defaults`,
      );
      await drawAll();
    };
    const row = (o) => {
      const fixed = !!o.code || o.from === 'needed to run';
      const text = o.code
        ? ''
        : o.unset
          ? ''
          : typeof o.value === 'string'
            ? o.value
            : JSON.stringify(o.value);
      return html`<tr class=${`pw-row from-${o.from === 'your file' ? 'own' : 'inherited'}`} data-pw=${o.path}>
        <th><b>${o.label}</b><code class="pw-key">${o.path}</code><div class="setting-help muted">${o.help}</div>${
          o.note ? html`<div class="setting-help">⚠ ${o.note}</div>` : ''
        }</th>
        <td><input type="text" .value=${live(text)} placeholder=${o.unset ? 'not set' : ''} ?readonly=${fixed}
          title=${o.code ? 'worked out in code: edit it in the file' : fixed ? 'PlayBlocks needs this to run' : 'Edit it to set it here'}
          @change=${(e) => write(o, e.target.value.trim()).catch((err) => status(err.message, true))}></td>
        <td class="pw-from"><span class="pw-tag">${PW_TAG[o.from] ?? o.from}</span>${
          o.from === 'your file'
            ? html` <button type="button" class="pin" title="Take it out of playwright.config.ts: the default again" @click=${() => reset([o.path]).catch((e) => status(e.message, true))}>Reset to default</button>`
            : ''
        }</td></tr>`;
    };
    async function drawAll() {
      const [all] = await call('pwconfig.options');
      $('#pw-all-count').textContent = `${all.count}, Playwright ${all.version ?? '?'}`;
      const of = (t) => all.options.filter((o) => (t === 'General' ? o.general : o.group === t));
      const own = of(pwTab).filter((o) => o.from === 'your file');
      draw(
        html`<div class="pw-tabs" role="tablist" aria-label="Playwright's options">${PW_TABS.map(
          (t) =>
            html`<button type="button" role="tab" data-pwtab=${t} aria-selected=${t === pwTab ? 'true' : 'false'} @click=${() => {
              pwTab = t;
              drawAll().catch((e) => status(e.message, true));
            }}>${t} <span class="muted">${of(t).length}</span></button>`,
        )}</div>
        ${
          own.length
            ? html`<p><button type="button" class="pw-reset-tab" @click=${() => reset(own.map((o) => o.path)).catch((e) => status(e.message, true))}>Reset ${pwTab} to default (${own.length} set here)</button></p>`
            : ''
        }
        <table class="settings pw-all"><tbody>${of(pwTab).map(row)}</tbody></table>`,
        $('#pw-all-list'),
      );
      // Only the option picked last is marked.
      for (const x of document.querySelectorAll('#pw-all-list .pw-focus')) x.classList.remove('pw-focus');
      if (at.path) {
        const tr = $(`#pw-all-list [data-pw="${CSS.escape(at.path)}"]`);
        tr?.scrollIntoView({ block: 'center' });
        tr?.classList.add('pw-focus');
        at = {};
      }
    }
    if (pw?.file) await drawAll().catch((e) => status(e.message, true));
  }
  $('#master').addEventListener('click', () => openMaster().catch((e) => status(e.message, true)));
  window.pbOpenMaster = openMaster;
  window.pbOpenProfiles = openProfiles;

  // ---- the map of tests and flows: an indented tree in a tab (Dan, 2026-12-16) ----
  // Each test with the flows it runs under it, and the flows those run under them; flows nothing
  // runs listed at the bottom. What the last run of the open file ran is marked. A click opens it.
  const flowMap = {
    section: null,
    data: undefined,
    ran: new Set(),
    handler: {
      kind: 'flowmap',
      label: 'Tests and flows',
      title: 'Which test runs which flow, and which flow runs which (read only)',
      dirty: () => false,
      show: () => {
        flowMap.section.classList.add('on');
        flowMap.show().catch((e) => status(e.message, true));
      },
      hide: () => flowMap.section.classList.remove('on'),
      async save() {},
      menu: () => [['Copy as Mermaid', () => flowMap.copyMermaid()]],
    },
    async show() {
      const [g] = await call('flows.map');
      this.data = g;
      this.ran = new Set();
      if (state.file) {
        try {
          const [log] = await call('runs.log', { file: state.file });
          for (const t of log.tests) {
            this.ran.add(`test:${state.file}:${t.title}`);
            for (const st of t.steps) this.ran.add(`c:${st.title}`);
          }
        } catch {
          // no runs yet
        }
      }
      const byId = new Map(g.nodes.map((n) => [n.id, n]));
      const out = new Map();
      for (const e of g.edges) {
        if (!out.has(e.from)) out.set(e.from, []);
        out.get(e.from).push(e);
      }
      const called = new Set(g.edges.map((e) => e.to));
      const row = (n, e, depth, seen) => {
        const again = seen.has(n.id);
        const kids = again ? [] : (out.get(n.id) ?? []);
        const nextSeen = new Set(seen).add(n.id);
        return html`<li class=${`fm-${n.kind}${this.ran.has(n.id) ? ' ran' : ''}`}>
          <button type="button" class="link" title=${n.file ?? ''} @click=${() => this.go(n)}>${n.label}</button>
          <span class="muted">${n.kind === 'test' ? 'test' : n.kind === 'target' ? 'picked at run time' : 'flow'}${e?.how?.startsWith('runs (') ? ' · at run time' : ''}${again ? ' · runs itself again (shown above)' : ''}</span>
          ${kids.length ? html`<ul>${kids.map((k) => byId.get(k.to) && row(byId.get(k.to), k, depth + 1, nextSeen))}</ul>` : nothing}
        </li>`;
      };
      const tests = g.nodes.filter((n) => n.kind === 'test');
      const loose = g.nodes.filter((n) => n.kind !== 'test' && !called.has(n.id));
      draw(
        html`<div class="doc-bar" role="toolbar" aria-label="Tests and flows"><strong>Tests and flows</strong>
            <span class="muted">Each test with the flows it runs, and the flows those run. Green: run in the last run of the open file. Click one to open it.</span></div>
          <div class="fm-body">
            <ul class="fm-tree">${tests.map((n) => row(n, null, 0, new Set()))}</ul>
            ${loose.length ? html`<h3>Flows nothing runs</h3><ul class="fm-tree">${loose.map((n) => row(n, null, 0, new Set()))}</ul>` : nothing}
            ${tests.length || loose.length ? nothing : html`<p class="muted">No tests or flows yet.</p>`}
          </div>`,
        this.section,
      );
      document.body.dataset.map = String(g.nodes.length);
    },
    /** A test opens at itself; a flow opens in its file at itself. */
    go(n) {
      if (!n.file) return status(`${n.label} is picked when the test runs`);
      const f = n.file.replaceAll('\\', '/');
      open(f, false, n.kind === 'test' || n.kind === 'flow' ? n.label : undefined).catch(() =>
        open(f).catch((e) => status(e.message, true)),
      );
    },
    async copyMermaid() {
      const [text] = await call('flows.map', { mermaid: true });
      await navigator.clipboard?.writeText(text).catch(() => {});
      status('Copied the map as Mermaid text (it draws itself in GitHub pages and docs)');
    },
    /** View ▸ Map of tests and flows: its tab. */
    async open() {
      if (!this.section) {
        this.section = document.createElement('section');
        this.section.className = 'doc-view';
        this.section.id = 'flow-map-view';
        this.section.setAttribute('aria-label', 'Tests and flows');
        $('main').append(this.section);
      }
      window.pbTabs.openDoc('flowmap', this.handler);
    },
  };
  $('#map').addEventListener('click', () => flowMap.open().catch((e) => status(e.message, true)));
  $('#project').addEventListener('click', () =>
    window.pbOpenProject?.().catch((e) => status(e.message, true)),
  );
  window.pbFlowMap = flowMap;

  // ---- the log view (data-model decision 16): the last run shown on the spec's own blocks ----
  const logView = {
    mode: 'off', // off, template, resolved
    data: undefined,
    /** The run the whole view shows (a launch id), or '' for the latest run of each test. */
    launch: '',
    /** A second run to compare with: what changed is marked. */
    compare: '',
    cmp: undefined,
    /** Replay: show the run up to this moment (ms); undefined shows all of it. */
    upTo: undefined,
    sentenceOf(b) {
      const d = window.pbBlocks.getData(b);
      if (b.type === 'pb_run') return d.sentence ?? b.sentence_();
      if (b.type === 'pb_line') return b.sentence_();
      return b.type === 'pb_step' ? b.getFieldValue('SENTENCE') : d.sentence;
    },
    /** Steps of the spec in order, each with the test it is in. */
    stepBlocks() {
      const out = [];
      const walk = (b, test) => {
        for (let x = b; x; x = x.getNextBlock()) {
          const t = x.type === 'pb_test' ? x.getFieldValue('TITLE') : test;
          if (x.type === 'pb_line' || x.type === 'pb_step' || x.type === 'pb_run')
            out.push({ b: x, test: t });
          for (const inp of x.inputList) {
            const c = inp.connection?.targetBlock();
            if (c && inp.type === Blockly.inputs?.inputTypes?.STATEMENT) walk(c, t);
            else if (c && inp.name === 'BODY') walk(c, t);
          }
        }
      };
      for (const top of ws.getTopBlocks(true)) walk(top, undefined);
      return out;
    },
    async refresh() {
      if (!state.file) return;
      const [d] = await call('runs.log', {
        file: state.file,
        ...(this.launch ? { launch: this.launch } : {}),
      });
      this.data = d;
      this.cmp = this.compare
        ? (await call('runs.log', { file: state.file, launch: this.compare }))[0]
        : undefined;
      this.drawSelectors();
      this.apply();
    },
    drawSelectors() {
      const on = this.mode !== 'off';
      $('#log-run').hidden = !on;
      $('#log-compare').hidden = !on;
      const runs = this.data?.launches ?? [];
      const label = (r) => `${r.startedAt ? new Date(r.startedAt).toLocaleString() : r.launch} · ${r.status}`;
      draw(
        html`<option value="" ?selected=${!this.launch}>latest run of each test</option>${runs.map(
          (r) => html`<option value=${r.launch} ?selected=${this.launch === r.launch}>${label(r)}</option>`,
        )}`,
        $('#log-run'),
      );
      draw(
        html`<option value="" ?selected=${!this.compare}>compare with…</option>${runs.map(
          (r) => html`<option value=${r.launch} ?selected=${this.compare === r.launch}>${label(r)}</option>`,
        )}`,
        $('#log-compare'),
      );
    },
    /** The step record and the values of one block, in a given run's data. */
    stepOf(data, test, sentence, nth) {
      const t = test === undefined ? undefined : data?.tests.find((x) => x.title === test);
      const st = (t?.steps ?? []).filter((x) => x.title === sentence)[nth];
      const inStep = (v) =>
        st && typeof v.at === 'number' && typeof st.start === 'number'
          ? v.at >= st.start && v.at <= st.start + (st.ms ?? 0) + 5
          : String(v.step ?? '').endsWith(sentence);
      let vals = st ? (t?.values ?? []).filter(inStep) : [];
      if (st && !vals.length) vals = (t?.values ?? []).filter((v) => String(v.step ?? '').endsWith(sentence));
      return { t, st, vals };
    },
    apply() {
      const counts = new Map();
      for (const { b, test } of this.stepBlocks()) {
        const sentence = this.sentenceOf(b);
        const key = `${test}|${sentence}`;
        const nth = counts.get(key) ?? 0;
        counts.set(key, nth + 1);
        const { t, st: st0, vals } = this.stepOf(this.data, test, sentence, nth);
        // In a replay, steps after the current moment are not shown yet.
        const st = st0 && this.upTo !== undefined && st0.start > this.upTo ? undefined : st0;
        const off = this.mode === 'off' || !st;
        b.setWarningText?.(off ? null : st.ok ? null : `Failed in this run: ${st.err ?? ''}`);
        b.getSvgRoot()?.classList.toggle('pb-log-ok', !off && st.ok);
        b.getSvgRoot()?.classList.toggle('pb-log-bad', !off && !st.ok);
        const other = this.cmp ? this.stepOf(this.cmp, test, sentence, nth) : undefined;
        b.getSvgRoot()?.classList.toggle('pb-log-changed', !off && !!other?.st && other.st.ok !== st.ok);
        // A trigger that fired during this step last time: greyed and marked, never replayed.
        const fired = off
          ? []
          : (t?.triggers ?? []).filter(
              (x) =>
                String(x.step ?? '')
                  .split(' > ')
                  .at(-1) === sentence,
            );
        b.getSvgRoot()?.classList.toggle('pb-trigger-last', fired.length > 0);
        // The phrases as they ran, with the warnings logged while each ran: painted over the phrases.
        const inStep = (e) =>
          String(e.step ?? '')
            .split(' > ')
            .at(-1) === sentence &&
          (typeof e.at !== 'number' || typeof st?.start !== 'number'
            ? true
            : e.at >= st.start && e.at <= st.start + (st.ms ?? 0) + 5);
        const notes = off ? [] : (t?.notes ?? []).filter(inStep);
        if (b.type === 'pb_line') {
          const phrases = off ? [] : (t?.phrases ?? []).filter(inStep).map((e) => ({ ...e, warn: [] }));
          for (const n of notes) (phrases.find((e) => e.at >= n.at) ?? phrases.at(-1))?.warn.push(n.msg);
          const conditions = off ? [] : (t?.conditions ?? []).filter(inStep);
          window.pbLook.markRun(b, off ? undefined : { ms: st.ms, ok: st.ok, phrases, conditions });
        }
        if (fired.length || notes.length)
          b.setWarningText?.(
            [
              ...(st.ok ? [] : [`Failed in this run: ${st.err ?? ''}`]),
              ...fired.map(
                (x) =>
                  `⚡ "${x.name}" fired here last time${x.stopped ? ' (it stopped the step)' : ''}; not replayed`,
              ),
              ...notes.map((n) => `⚠ ${n.msg}`),
            ].join('\n'),
          );
        // Pills show the value each reference resolved to, in order (nested ones resolve first).
        let k = 0;
        // This block's own pills only (getDescendants would include the steps after it).
        const own = b.inputList
          .map((inp) => inp.connection?.targetBlock())
          .filter((c) => c?.outputConnection)
          .flatMap((c) => c.getDescendants(false))
          .filter((x) => x.type === 'pb_pill' || x.type === 'sb_value');
        for (const pill of own) {
          const refs = (pill.text_.match(/\{\{/g) ?? []).length;
          const at = k + refs - 1;
          const info = refs >= 1 && this.mode === 'resolved' && st ? vals[at] : undefined;
          const before = other?.vals[at];
          pill.trace_ = info
            ? { template: pill.text_, refs: vals.slice(k, k + refs), compare: before }
            : undefined;
          if (info)
            pill.setter_ = (t?.saves ?? []).find(
              (sv) => pill.text_.includes(`{{${sv.key}`) || pill.text_.includes(sv.key),
            );
          pill.showResolved_(info);
          if (info && before && JSON.stringify(before.value) !== JSON.stringify(info.value)) {
            pill.setFieldValue(`≠ ${pill.getFieldValue('LABEL')}`, 'LABEL');
            pill.setTooltip(`${pill.tooltip}\nIn the compared run: ${JSON.stringify(before.value)}`);
          }
          k += refs;
        }
      }
    },
    async toggle() {
      this.mode = this.mode === 'off' ? 'template' : this.mode === 'template' ? 'resolved' : 'off';
      $('#last-run').value = this.mode;
      $('#replay').hidden = this.mode === 'off';
      if (this.mode === 'off') {
        this.upTo = undefined;
        replay.stop();
      }
      if (this.mode !== 'off' && !this.data) await this.refresh();
      else {
        this.drawSelectors();
        this.apply();
      }
    },
    async live() {
      try {
        const [d] = await call('runs.log', { file: state.file, live: true });
        const last = d.live?.filter((e) => e.step).at(-1);
        if (!last) return;
        const name = String(last.step).split(' > ').at(-1);
        const hit = this.stepBlocks().find(({ b }) => this.sentenceOf(b) === name);
        // The running block has a highlighted border that moves along as the run goes.
        for (const { b } of this.stepBlocks()) b.getSvgRoot()?.classList.remove('pb-running');
        window.pbLook.clear(ws, 'live');
        if (hit) {
          hit.b.select();
          hit.b.getSvgRoot()?.classList.add('pb-running');
          // Inside the step: the phrases done so far fill in, a light sweeps over the one being run.
          if (hit.b.type === 'pb_line') {
            const visit = [];
            for (let k = d.live.length - 1; k >= 0; k--) {
              const e = d.live[k];
              if (!e.step) continue;
              if (String(e.step).split(' > ').at(-1) !== name) break;
              visit.unshift(e);
            }
            const phrases = visit.filter((e) => e.type === 'phrase');
            const since = phrases.at(-1)?.at ?? visit[0]?.at;
            window.pbLook.markLive(hit.b, {
              phrases,
              elapsed: typeof since === 'number' ? Math.max(0, Date.now() - since) : 0,
            });
          }
        }
        // Triggers firing in this run show where they fire, this time.
        for (const ev of d.live.filter((e) => e.type === 'trigger')) {
          const at = String(ev.step ?? '')
            .split(' > ')
            .at(-1);
          const tb = this.stepBlocks().find(({ b }) => this.sentenceOf(b) === at);
          tb?.b.getSvgRoot()?.classList.add('pb-trigger-now');
        }
        // The replay bar follows the running step.
        $('#replay').hidden = false;
        $('#replay-label').textContent = `Running: ${name}`;
      } catch {
        // the run may not have written anything yet
      }
    },
    /** Jump to the step that saved a value (the last step in its path that is a block here). */
    jumpTo(stepPath) {
      const parts = String(stepPath).split(' > ');
      for (const name of parts.reverse()) {
        const hit = this.stepBlocks().find(({ b }) => this.sentenceOf(b) === name);
        if (hit) {
          hit.b.select();
          ws.centerOnBlock?.(hit.b.id);
          this.lastJump = name;
          return true;
        }
      }
      return false;
    },
  };
  $('#log-run').addEventListener('change', (e) => {
    logView.launch = e.target.value;
    logView.refresh().catch((err) => status(err.message, true));
  });
  $('#log-compare').addEventListener('change', (e) => {
    logView.compare = e.target.value;
    logView.refresh().catch((err) => status(err.message, true));
  });

  /** Clicking a resolved pill: the template as written, each reference with its value and layer, the names it read, the final value. */
  function openTrace(pill) {
    const tr = pill.trace_;
    if (!tr) return;
    const show = (v) => (v === undefined ? '—' : JSON.stringify(v));
    draw(
      html`<p>Template: <code>${tr.template}</code></p>
        <ol>${tr.refs.map(
          (r) => html`<li><code>{{${r.ref}}}</code>
            = <code>${show(r.value)}</code> (from ${(r.layers || []).join(', ') || 'text'})
            ${(r.inputs ?? []).map(
              (x) => html`<br>read <code>${x.name}</code> = <code>${show(x.value)}</code> (${x.layer})`,
            )}</li>`,
        )}</ol>
        <p>Final value: <code>${show(tr.refs.at(-1)?.value)}</code></p>
        ${tr.compare ? html`<p class="changed">In the compared run: <code>${show(tr.compare.value)}</code></p>` : ''}`,
      $('#trace-body'),
    );
    $('#trace').hidden = false;
  }
  $('#trace-close').onclick = () => {
    $('#trace').hidden = true;
  };
  window.pbOpenTrace = openTrace;

  // ---- the replay bar: play a recorded run, step by step or phrase by phrase ----
  const replay = {
    at: -1,
    timer: undefined,
    /** The moments of the run in order: each step, and each phrase inside it. */
    timeline() {
      const tests = logView.data?.tests ?? [];
      const by = $('#replay-by').value;
      const out = [];
      for (const t of tests) {
        const steps = [...(t.steps ?? [])]
          .filter((x) => typeof x.start === 'number')
          .sort((a, b) => a.start - b.start);
        for (const st of steps) {
          const depth = String(st.path ?? '').split(' > ').length;
          const isPhrase = steps.some((p) => p !== st && String(st.path ?? '').startsWith(`${p.path} > `));
          if (by === 'step' && isPhrase) continue;
          out.push({ test: t, st, depth, isPhrase });
        }
      }
      return out;
    },
    async show(n) {
      const tl = this.timeline();
      if (!tl.length) {
        $('#replay-label').textContent = 'No recorded run for this spec yet';
        return;
      }
      this.at = Math.max(0, Math.min(n, tl.length - 1));
      const cur = tl[this.at];
      logView.upTo = cur.st.start;
      if (logView.mode === 'off') await logView.toggle();
      logView.apply();
      for (const { b } of logView.stepBlocks())
        b.getSvgRoot()?.classList.remove('pb-replay-now', 'pb-running');
      const name = cur.isPhrase ? String(cur.st.path).split(' > ').at(-2) : cur.st.title;
      const hit =
        logView
          .stepBlocks()
          .find(({ b, test }) => test === cur.test.title && logView.sentenceOf(b) === name) ??
        logView.stepBlocks().find(({ b }) => logView.sentenceOf(b) === cur.st.title);
      hit?.b.getSvgRoot()?.classList.add('pb-replay-now', 'pb-running');
      $('#replay-label').textContent =
        `${this.at + 1} / ${tl.length} · ${cur.isPhrase ? 'phrase' : 'step'}: ${cur.st.title}${cur.st.ok ? '' : ' (failed)'}`;
      // That step's screenshot, when the run kept one.
      const shot =
        (cur.test.attachments ?? []).find((a) => a.name.includes(cur.st.title)) ??
        (this.at === tl.length - 1 ? cur.test.attachments?.at(-1) : undefined);
      $('#replay-shot').hidden = !shot;
      if (shot) {
        try {
          const [r] = await call('runs.attachment', {
            launch: cur.test.launch,
            dir: cur.test.dir,
            file: shot.file,
          });
          $('#replay-shot').src = r.url;
        } catch {
          $('#replay-shot').hidden = true;
        }
      }
    },
    play() {
      if (this.timer) return this.stop();
      $('#replay-play').textContent = '⏸';
      if (this.at >= this.timeline().length - 1) this.at = -1;
      this.timer = setInterval(() => {
        if (this.at >= this.timeline().length - 1) return this.stop();
        this.show(this.at + 1);
      }, 900);
    },
    stop() {
      clearInterval(this.timer);
      this.timer = undefined;
      $('#replay-play').textContent = '▶';
    },
  };
  $('#replay-first').onclick = () => replay.show(0);
  $('#replay-back').onclick = () => replay.show(replay.at - 1);
  $('#replay-next').onclick = () => replay.show(replay.at + 1);
  $('#replay-play').onclick = () => replay.play();
  $('#replay-by').onchange = () => replay.show(0);
  window.pbReplay = replay;

  // ---- hints: rules from one registry, shown on the block they
  // concern; each can be dismissed, or turned off by kind; a fix is applied with one click ----
  const hintStore = (() => {
    const read = (k) => {
      try {
        return JSON.parse(localStorage.getItem(k) || '[]');
      } catch {
        return [];
      }
    };
    const write = (k, v) => {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch {}
    };
    return {
      off: new Set(read('pb-hints-off')),
      dismissed: new Set(read('pb-hints-dismissed')),
      save() {
        write('pb-hints-off', [...this.off]);
        write('pb-hints-dismissed', [...this.dismissed]);
      },
    };
  })();
  const hints = {
    timer: 0,
    schedule() {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.refresh().catch(() => {}), 600);
    },
    async refresh() {
      const groups = new Map();
      for (const x of logView.stepBlocks()) {
        const k = x.test ?? '';
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(x.b);
      }
      for (const blocks of groups.values()) {
        const sentences = blocks.map((b) => logView.sentenceOf(b) ?? '');
        const list = await call('hints', { sentences, off: [...hintStore.off] });
        blocks.forEach((b, i) => {
          const mine = (list ?? []).filter(
            (h) => h.step === i && !hintStore.dismissed.has(`${h.id}|${sentences[i]}`),
          );
          b.hints_ = mine;
          b.setWarningText?.(
            mine.length ? mine.map((h) => `Hint: ${h.message}`).join('\n') : null,
            'pb-hint',
          );
          b.getSvgRoot()?.classList.toggle('pb-hinted', mine.length > 0);
          // Steps that can never run are shaded: this step, or the steps nested under it.
          const dead = mine.find((h) => h.shade);
          const under = b.getDescendants(false).slice(1);
          b.getSvgRoot()?.classList.toggle('pb-dead', dead?.shade === 'this');
          for (const d of under)
            d.getSvgRoot()?.classList.toggle('pb-dead', dead?.shade === 'nested' || dead?.shade === 'this');
        });
      }
    },
    apply(b, h) {
      const nb = ws.newBlock('pb_step');
      nb.setFieldValue(h.fix.sentence, 'SENTENCE');
      nb.initSvg();
      nb.render();
      if (h.fix.insert === 'after') {
        const next = b.nextConnection?.targetBlock();
        if (next) b.nextConnection.disconnect();
        b.nextConnection.connect(nb.previousConnection);
        if (next) nb.nextConnection.connect(next.previousConnection);
      } else {
        const prev = b.previousConnection?.targetConnection;
        if (prev) {
          b.previousConnection.disconnect();
          prev.connect(nb.previousConnection);
        } else {
          const xy = b.getRelativeToSurfaceXY();
          nb.moveBy(xy.x, xy.y - 40);
        }
        nb.nextConnection.connect(b.previousConnection);
      }
      status(`Added: ${h.fix.sentence}`);
      this.schedule();
    },
  };
  ws.addChangeListener((e) => {
    if (e.isUiEvent) return;
    hints.schedule();
  });
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_hint_fix',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: (sc) => `Hint: ${sc.block.hints_?.find((h) => h.fix)?.fix.label ?? ''}`,
    preconditionFn: (sc) => (sc.block.hints_?.some((h) => h.fix) ? 'enabled' : 'hidden'),
    callback: (sc) =>
      hints.apply(
        sc.block,
        sc.block.hints_.find((h) => h.fix),
      ),
    weight: 0,
  });
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_hint_dismiss',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Dismiss the hint here',
    preconditionFn: (sc) => (sc.block.hints_?.length ? 'enabled' : 'hidden'),
    callback: (sc) => {
      for (const h of sc.block.hints_) hintStore.dismissed.add(`${h.id}|${logView.sentenceOf(sc.block)}`);
      hintStore.save();
      hints.refresh();
    },
    weight: 0,
  });
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_hint_off',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Turn off hints of this kind',
    preconditionFn: (sc) => (sc.block.hints_?.length ? 'enabled' : 'hidden'),
    callback: (sc) => {
      for (const h of sc.block.hints_) hintStore.off.add(h.id);
      hintStore.save();
      hints.refresh();
    },
    weight: 0,
  });
  window.pbHints = hints;

  // ---- the run block's list: calls, then each app with its flows, flows, tests ----
  window.pbPickRunTarget = async (b) => {
    const [t] = await call('targets', {});
    const groups = [
      ['Calls', (t.calls ?? []).map((x) => ({ ...x, kind: 'call' }))],
      ...(t.apps ?? []).map((a) => [`App ${a.app}`, a.flows.map((x) => ({ ...x, kind: 'flow' }))]),
      ['Flows', (t.flows ?? []).map((x) => ({ ...x, kind: 'flow' }))],
      ['Tests', (t.tests ?? []).map((x) => ({ ...x, kind: 'test' }))],
    ].filter(([, l]) => l.length);
    const dlg = $('#run-target');
    draw(
      html`<form method="dialog"><h3>Run what?</h3>${groups.map(
        ([g, l]) =>
          html`<h4>${g}</h4><ul>${l.map(
            (x) => html`<li><button type="submit" value=${JSON.stringify(x)} title=${x.ref}>${x.name}</button>
            <span class="muted">${x.ref}</span></li>`,
          )}</ul>`,
      )}${groups.length ? '' : html`<p>Nothing to run yet: no calls, app folders, flows or tests.</p>`}
      <p><button type="submit" value="">Cancel</button></p></form>`,
      dlg,
    );
    dlg.returnValue = '';
    dlg.showModal();
    dlg.onclose = () => {
      if (!dlg.returnValue) return;
      const x = JSON.parse(dlg.returnValue);
      b.setFieldValue(x.kind, 'KIND');
      b.updateShape_(x.kind);
      // A flow by its name (found wherever it is); anything else by its path.
      b.setFieldValue(x.kind === 'call' || x.kind === 'flow' ? x.name : x.ref, 'NAME');
    };
  };

  // ---- split view: a second spec or flow beside this one; Save writes both ----
  async function openSplit(file) {
    const [model] = await call('spec.open', { file });
    state.split = { file, trailer: model.trailer };
    // Beside the open spec: to the right of its widest block.
    const right = Math.max(
      0,
      ...ws.getTopBlocks(false).map((t) => t.getRelativeToSurfaceXY().x + t.getHeightWidth().width),
    );
    await window.pbBlocks.load(ws, model, { append: true, file, dx: right + 120 });
    // The second file has a root of its own, holding the whole file.
    const B = window.pbBlocks;
    Blockly.Events.disable();
    try {
      const tops = ws
        .getTopBlocks(true)
        .filter((t) => B.getData(t).file === file && !B.getData(t).parked && t.previousConnection);
      const root = ws.newBlock('pb_file');
      root.initSvg();
      root.render();
      B.setData(root, { file });
      let last = null;
      for (const t of tops) {
        (last ? last.nextConnection : root.getInput('BODY').connection).connect(t.previousConnection);
        last = t;
        while (last.getNextBlock()) last = last.getNextBlock();
      }
      root.moveBy(right + 120, 20);
      B.setRoot(ws, root, `File ${file}`);
      B.placeLoose(ws);
    } finally {
      Blockly.Events.enable();
    }
    status(`Opened ${file} beside ${state.file}; Save writes both`);
  }
  window.pbOpenSplit = openSplit;

  // ---- the run step's panel: the flow's own blocks beside it, read-only ----
  let rws;
  async function openRunPanel(name) {
    const defs = await call('blocks.list').catch(() => []);
    const def = defs.find(
      (d) => (d.kind === 'flow' || d.kind === 'code') && (d.name === name || d.title === name),
    );
    let file = def?.file;
    if (!file) {
      const keys = await call('keys.list').catch(() => []);
      file = keys.find((k) => k.kind === 'flow' && k.key === name)?.file;
    }
    if (!file) {
      status(`Can't find the flow "${name}" in the project`, true);
      return;
    }
    $('#run-panel-title').textContent = `${name} (${file}, read-only)`;
    $('#run-panel').hidden = false;
    if (!rws)
      rws = Blockly.inject('run-panel-ws', {
        theme: window.pbTheme,
        readOnly: true,
        zoom: { startScale: 0.7 },
        move: { scrollbars: true, drag: true },
      });
    try {
      const [model] = await call('spec.open', { file });
      const flows = model.blocks.filter(
        (b) => b.kind === 'flow' && (b.name === def?.name || b.title === name),
      );
      await window.pbBlocks.load(rws, { ...model, blocks: flows.length === 1 ? flows : model.blocks });
      // The root is the flow; without one to name, the whole file is held by its root.
      const tops = rws.getTopBlocks(true).filter((t) => !t.outputConnection);
      if (flows.length === 1 && tops[0]) window.pbBlocks.setRoot(rws, tops[0]);
      else {
        const root = rws.newBlock('pb_file');
        root.initSvg();
        root.render();
        let last = null;
        for (const t of tops) {
          if (!t.previousConnection) continue;
          (last ? last.nextConnection : root.getInput('BODY').connection).connect(t.previousConnection);
          last = t;
          while (last.getNextBlock()) last = last.getNextBlock();
        }
        window.pbBlocks.setRoot(rws, root, `File ${file} (read only)`);
      }
    } catch {
      rws.clear();
    }
    window.pbRunWorkspace = rws;
    $('#run-panel-edit').onclick = () =>
      window.open(
        `${location.pathname}${location.search.replace(/[?&]file=[^&]*/, '')}${location.search ? '&' : '?'}file=${encodeURIComponent(file)}`,
        '_blank',
      );
  }
  $('#run-panel-close').onclick = () => {
    $('#run-panel').hidden = true;
  };
  window.pbOpenRunPanel = openRunPanel;
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_run_panel',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Show what it runs',
    preconditionFn: (s) => {
      const b = s.block;
      if (b?.type === 'pb_call' || (b?.type === 'pb_run' && b.getFieldValue('KIND') === 'flow'))
        return 'enabled';
      return b?.type === 'pb_line' && /^run\b|, then run\b/.test(b.sentence_()) ? 'enabled' : 'hidden';
    },
    callback: async (s) => {
      const b = s.block;
      if (b.type === 'pb_call' || b.type === 'pb_run') return openRunPanel(b.getFieldValue('NAME'));
      const [plan] = await call('parse', { sentence: b.sentence_() });
      const run = plan.actions.find((a) => a.verb === 'run');
      if (run) return openRunPanel(run.value);
    },
    weight: 5,
  });
  // Last run: off, templates, values; the switch sets it directly, one change after another.
  let lastRunQueue = Promise.resolve();
  $('#last-run').addEventListener('change', (e) => {
    const want = e.target.value;
    lastRunQueue = lastRunQueue.then(async () => {
      try {
        for (let i = 0; i < 3 && logView.mode !== want; i++) await logView.toggle();
      } catch (err) {
        status(err.message, true);
      }
    });
  });
  window.pbLogView = logView;

  // ---- template references as pills ----
  function pills(model) {
    // Read from the model's strings, unescaped and de-duplicated (P7: no JSON.stringify).
    const names = new Set(window.pbRefs.referencesOf(model));
    draw(
      names.size
        ? html`${[...names].map((n) => html`<button type="button" class="pill" data-pill=${n}>{{${n}}}</button>`)}`
        : html`<span class="muted">none yet</span>`,
      $('#pills'),
    );
  }
  $('#pills').addEventListener('click', (e) => {
    const p = e.target.closest('[data-pill]');
    if (!p) return;
    const ref = `{{${p.dataset.pill}}}`;
    const sel = Blockly.getSelected?.();
    if (sel && sel.type === 'pb_step')
      sel.setFieldValue(`${sel.getFieldValue('SENTENCE')} ${ref}`, 'SENTENCE');
    else navigator.clipboard?.writeText(ref);
  });

  // ---- Page and Record: one tool, a tab of the main area ----
  async function sessions() {
    const list = await call('session.list');
    draw(
      html`${list.map((s) => html`<li>${s.id} ${s.url || s.kind}${s.current ? ' ●' : ''}</li>`)}`,
      $('#sessions'),
    );
    // With no page open it says so, with Open; then the page, its outline and Record.
    $('#page-tool')?.toggleAttribute('data-empty', !list.length);
    if (list.length && $('#page-tool')?.classList.contains('on') && !$('#outline').textContent)
      $('#snap').click();
    return list;
  }
  const pageTool = {
    kind: 'page',
    label: 'Page and Record',
    title: 'The page: open one, see its outline, record what you do on it into steps',
    dirty: () => false,
    show() {
      $('#page-tool').classList.add('on');
      sessions()
        .then(() => mirror.start())
        .catch(() => {});
    },
    hide() {
      $('#page-tool').classList.remove('on');
      mirror.stop();
    },
    async save() {},
  };
  /**
   * The page in the Workbench: a live picture of the session's page (wb.mirror frame, a few a
   * second while the tab shows), and what the person does on it passed to the page itself: a click,
   * a double-click, the wheel, keys and typing. Pick puts the element under the pointer on Picked on
   * the page. The page's own browser window stays; Show its window brings it to the front.
   */
  const mirror = {
    on: false,
    size: { width: 1, height: 1 },
    async loop() {
      while (this.on) {
        const t = Date.now();
        try {
          if ($('#mirror-on').checked && !$('#page-tool').hasAttribute('data-empty')) {
            const [f] = await call('wb.mirror', { action: 'frame' });
            this.size = { width: f.width, height: f.height };
            $('#mirror-img').src = `data:image/jpeg;base64,${f.data}`;
            $('#mirror').hidden = false;
          } else $('#mirror').hidden = true;
        } catch {
          $('#mirror').hidden = true;
        }
        await new Promise((r) => setTimeout(r, Math.max(120, 300 - (Date.now() - t))));
      }
    },
    start() {
      if (this.on) return;
      this.on = true;
      this.loop();
    },
    stop() {
      this.on = false;
    },
    /** A point on the picture as a point on the page. */
    at(e) {
      const r = $('#mirror-img').getBoundingClientRect();
      return {
        x: Math.round(((e.clientX - r.left) / r.width) * this.size.width),
        y: Math.round(((e.clientY - r.top) / r.height) * this.size.height),
      };
    },
    send(input) {
      return call('wb.mirror', input).catch((err) => status(err.message, true));
    },
  };
  // It takes the keyboard like a page does.
  $('#mirror').tabIndex = 0;
  $('#mirror-img').addEventListener('click', (e) => {
    $('#mirror').focus();
    const p = mirror.at(e);
    if ($('#mirror-pick').getAttribute('aria-pressed') === 'true') {
      $('#mirror-pick').setAttribute('aria-pressed', 'false');
      call('wb.mirror', { action: 'pick', ...p })
        .then(() => drawPalette())
        .then(() => status('Picked: it is on Picked on the page'))
        .catch((err) => status(err.message, true));
      return;
    }
    if (e.detail === 1) mirror.send({ action: 'click', ...p });
  });
  $('#mirror-img').addEventListener('dblclick', (e) => mirror.send({ action: 'dblclick', ...mirror.at(e) }));
  $('#mirror-img').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    mirror.send({ action: 'click', button: 'right', ...mirror.at(e) });
  });
  $('#mirror').addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      mirror
        .send({ action: 'move', ...mirror.at(e) })
        .then(() => mirror.send({ action: 'wheel', dx: Math.round(e.deltaX), dy: Math.round(e.deltaY) }));
    },
    { passive: false },
  );
  // Keys: a printable character is typed; any other key (or one with Ctrl, Alt or Meta) is pressed.
  $('#mirror').addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && e.shiftKey === false && e.target !== $('#mirror')) return;
    e.preventDefault();
    const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.metaKey && 'Meta'].filter(Boolean);
    if (e.key.length === 1 && !mods.length) return mirror.send({ action: 'type', text: e.key });
    if (['Control', 'Alt', 'Meta', 'Shift'].includes(e.key)) return;
    const key = e.key === ' ' ? 'Space' : e.key;
    mirror.send({
      action: 'key',
      key: [...mods, ...(e.shiftKey && key.length > 1 ? ['Shift'] : []), key].join('+'),
    });
  });
  $('#mirror-pick').addEventListener('click', (e) => {
    const b = e.currentTarget;
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
  });
  $('#mirror-front').addEventListener('click', () => mirror.send({ action: 'front' }));
  /** Open Page and Record in its tab. */
  function openPageTool() {
    window.pbTabs.openDoc('page', pageTool);
    return { opened: 'page' };
  }
  $('#start').addEventListener('click', async () => {
    const url = $('#url').value.trim();
    try {
      const list = await call('session.list');
      if (list.length) await call('open', { url });
      else await call('session.start', { url, headed: true });
      await sessions();
    } catch (e) {
      status(e.message, true);
    }
  });
  $('#overlay').addEventListener('click', () =>
    call('overlay.inject', { open: true })
      .then(() => status('Editor injected into the page'))
      .catch((e) => status(e.message, true)),
  );
  $('#snap').addEventListener('click', async () => {
    try {
      const items = await call('snap', { max: 80 });
      $('#outline').textContent = items.slice(1).join('\n');
    } catch (e) {
      status(e.message, true);
    }
  });

  // ---- Lighthouse audits: bundled with the Workbench, never part of a saved test ----
  $('#audit').addEventListener('click', async () => {
    status('Auditing the page with Lighthouse (10 to 30 s)…');
    $('#audit').disabled = true;
    try {
      const [r] = await call('audit');
      const tone = (n) => (n === null ? '' : n >= 90 ? 'good' : n >= 50 ? 'warn' : 'bad');
      draw(
        html`<p class="muted">${r.url} · ${Math.round(r.ms / 1000)} s</p>
          <div class="audit-scores">${Object.entries(r.scores).map(
            ([k, v]) =>
              html`<div class=${`audit-score ${tone(v)}`}><b>${v ?? '–'}</b><span>${k.replace('-', ' ')}</span></div>`,
          )}</div>
          <p>${Object.entries(r.metrics).map(([k, v]) => html`<span class="chip">${k} ${v}</span> `)}</p>
          ${r.fix.length ? html`<h4>Fix first</h4><ul>${r.fix.map((f) => html`<li><span class="muted">${f.category}</span> ${f.title}${f.value ? html` <b>${f.value}</b>` : ''}</li>`)}</ul>` : html`<p>Nothing to fix.</p>`}`,
        $('#audit-body'),
      );
      $('#audit-report').onclick = async () => {
        const [rep] = await call('audit.report', { file: r.report });
        window.open(URL.createObjectURL(new Blob([rep.html], { type: 'text/html' })), '_blank');
      };
      $('#audit-dialog').showModal();
      status('');
    } catch (e) {
      status(e.message, true);
    } finally {
      $('#audit').disabled = false;
    }
  });

  // ---- shared control ----
  $('#take').addEventListener('click', () =>
    call('control.take', { who: 'person' }).catch((e) => status(e.message, true)),
  );
  $('#release').addEventListener('click', () =>
    call('control.release').catch((e) => status(e.message, true)),
  );

  // ---- recording ----
  let recording = false;
  $('#rec').addEventListener('click', async () => {
    try {
      if (recording) {
        const steps = await call('record.stop');
        status(`${steps.length} steps recorded`);
      } else await call('record.start');
    } catch (e) {
      status(e.message, true);
    }
  });
  $('#insert').addEventListener('click', () => {
    const sel = Blockly.getSelected?.();
    let target = sel?.getInput?.('BODY')
      ? sel
      : ws.getTopBlocks(true).find((b) => b.type === 'pb_test') ||
        ws
          .getTopBlocks(true)
          .flatMap((b) => b.getDescendants(true))
          .find((b) => b.type === 'pb_test');
    if (!target) {
      target = ws.newBlock('pb_test');
      target.initSvg();
      target.render();
    }
    let last = target.getInputTargetBlock('BODY');
    let conn = target.getInput('BODY').connection;
    if (last) {
      while (last.getNextBlock()) last = last.getNextBlock();
      conn = last.nextConnection;
    }
    for (const r of state.recorded) {
      const b = ws.newBlock(r.sentence ? 'pb_step' : 'pb_code');
      if (r.sentence) b.setFieldValue(r.sentence, 'SENTENCE');
      else {
        window.pbBlocks.setData(b, { code: r.code });
        b.setFieldValue(window.pbBlocks.firstLine(r.code), 'PREVIEW');
      }
      b.initSvg();
      b.render();
      conn.connect(b.previousConnection);
      conn = b.nextConnection;
    }
    state.recorded = [];
    drawRecorded();
  });

  const drawRecorded = () =>
    draw(html`${state.recorded.map((r) => html`<li>${r.sentence || r.code}</li>`)}`, $('#recorded'));

  // ---- the palette: elements the person picked on the page, for later steps ----
  let palette = [];
  const drawPalette = () =>
    draw(
      palette.length
        ? html`${palette.map(
            (it) =>
              html`<li><button type="button" class="pal" data-pal=${it.id} title=${Object.entries(
                it.attrs || {},
              )
                .map(([k, v]) => `${k}: ${v}`)
                .join(
                  '\n',
                )} @click=${() => usePaletteItem(it)}>${it.phrase || `${it.role} "${it.name}"`}</button></li>`,
          )}`
        : html`<li class="muted">nothing picked yet</li>`,
      $('#palette'),
    );
  /** Put a picked element in place of the selected step's first thing (its query object). */
  async function usePaletteItem(it) {
    const phrase = it.phrase || it.name;
    navigator.clipboard?.writeText(phrase).catch(() => {});
    const b = selectedStep();
    const q = b?.type === 'pb_line' ? b.getDescendants(true).find((d) => d.type === 'sb_query') : null;
    if (!q) {
      status(`Copied: ${phrase}. Select a step with a thing in it to use it there.`);
      return;
    }
    const text = b.sentence_();
    const now = window.pbSentence.queryText(q);
    const i = text.indexOf(now);
    if (i < 0) return;
    if (await window.pbSentence.relayLine(b, text.slice(0, i) + phrase + text.slice(i + now.length)))
      status(`The step now uses ${phrase}`);
  }
  window.pbUsePalette = usePaletteItem;

  // ---- the agent drives this window (wb.* ops, Phase 38): every change is one the person sees ----
  let dashQuery = null;
  const viewNow = () =>
    !$('#code-view').hidden
      ? 'code'
      : logView.mode === 'off'
        ? 'blocks'
        : logView.mode === 'template'
          ? 'log-templates'
          : 'log';
  /** A step's text as a block shows it, to find a block by what it says. */
  const blockText = (b) => {
    if (b.type === 'pb_line' || b.type === 'pb_step' || b.type === 'pb_run')
      return logView.sentenceOf(b) || window.pbBlocks.toModel(b).sentence || '';
    return ['TITLE', 'MESSAGE', 'NAME', 'COND', 'PREVIEW']
      .map((f) => (b.getField(f) ? b.getFieldValue(f) : ''))
      .join(' ');
  };
  // The shared selection (W10; Dan t222u: Ctrl+click toggles, Shift+click a range; the picked blocks
  // of 2026-12-04 are this one selection now). selection.js keeps it apart from Blockly's focus.
  const canvasSel = window.pbSelection.attach(ws, 'canvas');
  /** The style dictionary's block styles a block shows now (agents read the same ids). */
  const stylesOf = (b) => {
    const root = b.getSvgRoot?.();
    const out = [];
    if (root?.classList.contains('pb-full')) out.push('full-mode');
    if (root?.classList.contains('pb-full-source')) out.push('full-mode-source');
    if (root?.classList.contains('pb-switched')) out.push('switches whenever rows');
    const st = canvasSel.state();
    if (st.ids.includes(b.id)) out.push(st.by[b.id] === 'agent' ? 'selected-agent' : 'selected');
    if (st.anchor === b.id) out.push('anchor');
    if (st.highlights.includes(b.id)) out.push('highlighted');
    if (window.pbBlocks.getData(b)?.skip || b.isEnabled?.() === false) out.push('disabled');
    if (window.pbBlocks.isLoose(ws, b.getRootBlock())) out.push('parked');
    return out;
  };
  window.pbStylesOf = stylesOf;
  /** What the canvas's root block says it holds. */
  function rootState() {
    const r = window.pbBlocks.rootOf(ws);
    if (!r) return null;
    if (r.type === 'pb_file') return { kind: 'file setup', file: state.file };
    return { kind: 'test', title: r.getFieldValue('TITLE'), label: viewName() ?? null };
  }
  // A change the person made (selection) is also an event the agent can wait for (events.wait).
  const reportGui = (event) =>
    call('wb.report', {
      ...(event ? { event } : {}),
      state: {
        file: state.file || null,
        view: viewNow(),
        run: logView.launch || null,
        selected: selectedStep() ? blockText(selectedStep()) : null,
        selectedStyles: selectedStep() ? stylesOf(selectedStep()) : [],
        // One shared selection: `picked` keeps its name for existing readers.
        picked: canvasSel
          .state()
          .ids.map((id) => ws.getBlockById(id))
          .filter(Boolean)
          .map((b) => ({ block: blockText(b), styles: stylesOf(b) })),
        selection: window.pbSelection.state(blockText),
        dashboard: dashQuery,
        // The window's own layout: panels, sizes, Explorer mode, theme.
        layout: window.pbShell?.state() ?? null,
        tabs: window.pbTabs?.state() ?? null,
        explorer: window.pbExplorer?.state() ?? null,
        // W12: the agent's marks in this window (a word and a kind each), as guide.list gives them.
        marks: window.pbGuide?.list() ?? [],
        markable: window.pbGuide?.names() ?? [],
        search: window.pbSearch?.state() ?? null,
        definition: window.pbDefEditor?.state() ?? null,
        master: state.master?.m && !state.master.m.isDisposed?.() ? { open: !state.master.m.slim_ } : null,
        // One test per work area: the test the canvas holds, and the file's tests.
        test: state.file ? (viewName() ?? null) : null,
        // The canvas's root block (what the work area holds) and the loose stacks parked beside it.
        root: rootState(),
        parked: window.pbBlocks.looseOf(ws).map((t) => blockText(t) || t.type),
        tests: state.full ? TV.tests(state.full).map((t) => t.label) : [],
        menu: window.pbShell?.openMenuName() ?? null,
        dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.id || 'unnamed'),
        follow: window.pbCues?.follow() ?? false,
      },
    }).catch(() => {});
  window.pbShell?.onChange(() => reportGui());
  window.pbReportGui = reportGui;
  // Blockly's menus (a block's right-click menu, dropdowns) open inside the canvas, under the top
  // bar's stacking: a tall menu placed at the top of the window had its first items ("Show me how")
  // hidden under the top bar (Grok r3, HCR 72). After any menu opens, it is moved below the top
  // bar and, if it is still too tall, it scrolls.
  // The menu lives inside the canvas and is clipped to it (and drawn under the tab strip above
  // it: Grok r4), so it is kept inside the canvas's own box: never above its top, and scrolling
  // when it is taller than the canvas.
  const fitMenus = () => {
    for (const div of document.querySelectorAll('.blocklyWidgetDiv, .blocklyDropDownDiv')) {
      if (getComputedStyle(div).display === 'none') continue;
      const host = (div.closest('.injectionDiv') ?? div.parentElement)?.getBoundingClientRect();
      if (!host) continue;
      const top = Math.max(host.top, $('#topbar')?.getBoundingClientRect().bottom ?? 0) + 2;
      const r = div.getBoundingClientRect();
      if (r.height && r.top < top)
        div.style.top = `${(Number.parseFloat(div.style.top) || 0) + (top - r.top)}px`;
      const menu = div.querySelector('.blocklyMenu, .blocklyContextMenu') ?? div;
      menu.style.maxHeight = `${Math.max(120, host.bottom - Math.max(top, r.top) - 6)}px`;
      menu.style.overflowY = 'auto';
    }
  };
  window.pbFitMenus = fitMenus;
  for (const type of ['contextmenu', 'pointerup', 'keydown'])
    document.addEventListener(
      type,
      () => {
        setTimeout(fitMenus, 0);
        requestAnimationFrame(() => requestAnimationFrame(fitMenus));
      },
      true,
    );
  // Ctrl+Z (Cmd+Z on a Mac) and Ctrl+Shift+Z undo and redo the canvas when focus is on the page
  // but outside any text box and outside Blockly (Blockly handles its own): after the pill
  // magnifier or a panel took focus, the person's undo must still reach the canvas.
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'z') return;
    const t = document.activeElement;
    if (t?.closest?.('input, textarea, select, [contenteditable="true"], .injectionDiv, dialog[open]'))
      return;
    e.preventDefault();
    ws.undo(e.shiftKey);
  });
  // A dialog that opens or closes, however it was opened, is reported at once, so wb.state lists
  // what is open now (Grok r2: the shortcuts dialog opened by script was missing from dialogs).
  new MutationObserver(() => reportGui()).observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['open'],
  });
  ws.addChangeListener((e) => {
    if (e.type === Blockly.Events.SELECTED) reportGui();
  });
  // Full mode shows: every block running in full mode has an
  // outline, whether it sets full mode or inherits it; the block that sets it, a stronger one.
  let masterMode = 'strict';
  call('settings.show')
    .then(([info]) => {
      const row = info.launch?.find((r) => r.key === 'humanMode');
      masterMode = row?.value ?? info.project?.humanMode ?? 'strict';
    })
    .catch(() => {});
  const markFullMode = () => {
    for (const b of ws.getAllBlocks(false)) {
      const root = b.getSvgRoot?.();
      if (!root) continue;
      const own = window.pbBlocks.getData(b)?.settings?.humanMode;
      let mode = own;
      for (let x = b.getSurroundParent(); mode === undefined && x; x = x.getSurroundParent())
        mode = window.pbBlocks.getData(x)?.settings?.humanMode;
      mode ??= masterMode;
      root.classList.toggle('pb-full', mode === 'full');
      root.classList.toggle('pb-full-source', own === 'full');
    }
  };
  window.pbMarkFullMode = markFullMode;
  let fullMarks = 0;
  ws.addChangeListener(() => {
    clearTimeout(fullMarks);
    fullMarks = setTimeout(markFullMode, 120);
  });
  // The whenever badge: a block that switches named whenever rows shows a mark and says which.
  let hookMarks = 0;
  ws.addChangeListener(() => {
    clearTimeout(hookMarks);
    hookMarks = setTimeout(() => {
      for (const b of ws.getAllBlocks(false)) {
        const h = window.pbBlocks.getData(b)?.settings?.whenever;
        const root = b.getSvgRoot?.();
        if (!root) continue;
        root.classList.toggle('pb-switched', !!h);
        if (h) root.setAttribute('data-whenever', Object.keys(h).join(','));
        else root.removeAttribute('data-whenever');
      }
    }, 100);
  });
  async function setView(mode, run) {
    if (mode === 'code') {
      await setSubTab('code');
      return;
    }
    if (!$('#code-view').hidden) await setSubTab(window.pbLook.view);
    const want = mode === 'blocks' ? 'off' : mode === 'log-templates' ? 'template' : 'resolved';
    if (run !== undefined) logView.launch = run;
    for (let i = 0; i < 3 && logView.mode !== want; i++) await logView.toggle();
    if (want !== 'off') await logView.refresh();
  }
  /** A block by its text (exact, then contained) or by number (#3: the third step), in an editor. */
  function findBlock(spec, w = ws) {
    const steps = w.getAllBlocks(true).filter((b) => !b.outputConnection);
    const nth = /^#(\d+)$/.exec(spec.trim());
    const phraseSteps = steps.filter((b) => ['pb_line', 'pb_step', 'pb_run'].includes(b.type));
    const b = nth
      ? (phraseSteps.length ? phraseSteps : steps)[Number(nth[1]) - 1]
      : (steps.find((x) => blockText(x) === spec) ??
        steps.find((x) => blockText(x).toLowerCase().includes(spec.toLowerCase())));
    if (!b) throw new Error(`no block says "${spec}"`);
    return b;
  }
  window.pbFindBlock = findBlock;
  function flash(b) {
    const svg = b.getSvgRoot();
    svg.classList.remove('pb-flash');
    void svg.getBBox();
    svg.classList.add('pb-flash');
  }
  /**
   * wb.select: one block (as before: select, scroll, flash), or the shared selection set, added to,
   * toggled, a range from the anchor, or cleared, in the canvas or the definition editor.
   */
  function selectBlock(e) {
    const ed = window.pbSelection.editors.get(e.editor || 'canvas');
    if (!ed) throw new Error(`no ${e.editor} editor is open`);
    const sel = ed.sel;
    if (e.clear) return sel.clear('agent');
    const specs = e.blocks?.length ? e.blocks : e.block ? [e.block] : [];
    if (!specs.length) return sel.state();
    const bs = specs.map((s) => findBlock(s, ed.ws));
    if (e.range) {
      const from = sel.state().anchor ?? bs[0].id;
      sel.range(from, bs.at(-1).id, 'agent', true);
    } else if (e.toggle) for (const b of bs) sel.toggle(b.id, 'agent');
    else if (e.add)
      sel.add(
        bs.map((b) => b.id),
        'agent',
      );
    else
      sel.set(
        bs.map((b) => b.id),
        'agent',
      );
    const last = bs.at(-1);
    // Blockly's own selection follows the last block too, so what the details panel and wb.state show
    // as the selected step is the one the agent picked (gui38: it stayed null after W10).
    if (ed.ws === ws && !e.clear) Blockly.common?.setSelected?.(last);
    ed.ws.centerOnBlock(last.id);
    for (const b of bs) flash(b);
    return {
      block: blockText(last),
      type: last.type,
      selected: sel.state().ids.map((id) => blockText(ed.ws.getBlockById(id))),
    };
  }
  /** wb.highlight: the agent points at blocks without changing the selection. */
  function highlightBlocks(e) {
    const ed = window.pbSelection.editors.get(e.editor || 'canvas');
    if (!ed) throw new Error(`no ${e.editor} editor is open`);
    if (e.clear) return ed.sel.highlight([]);
    const bs = (e.blocks ?? []).map((s) => findBlock(s, ed.ws));
    ed.sel.highlight(bs.map((b) => b.id));
    if (bs.length) ed.ws.centerOnBlock(bs[0].id);
    return { highlighted: bs.map(blockText) };
  }
  /** wb.open defs:<pointer> opens that definition in Blockly, as a click on its row does: an element
      type (or one of its variants, named after it) in its editor, any other entry as its block. */
  async function openDefinitionByPointer(pointer) {
    const segs = pointer
      .replace(/^defs:/, '')
      .split('/')
      .filter(Boolean);
    // An element type's pointer may go on into its definition (defs:project/type/Picker/variants/0).
    let g = -1;
    for (let k = segs.length - 2; k >= 1; k--)
      if (segs[k] === 'type') {
        g = k;
        break;
      }
    const entry = g >= 0 ? segs.slice(0, g + 2) : segs;
    await window.pbProfiles.reveal(entry);
    const node = window.pbProfiles.current().pick;
    if (!node) return { revealed: pointer };
    if (g < 0) return { opened: await window.pbProfiles.openEntry(node) };
    const at = window.pbProfiles.current().at;
    return {
      opened: await window.pbDefEditor.open(node.name, {
        path: segs.slice(g + 2),
        profile: at.startsWith('project/') ? at.slice(8) : undefined,
        readOnly: !(node.mark === 'own' || node.mark === 'overrides'),
      }),
    };
  }

  function showDashboard(query) {
    dashQuery = query;
    const p = new URLSearchParams({ t: window.PB?.token ?? '', ...query });
    const src = `/dashboard/?${p}`;
    $('#dash-frame').src = src;
    $('#dash-open').onclick = () => window.open(src, '_blank', 'noopener');
    $('#dash-panel').hidden = false;
    return { shown: src.replace(/t=[^&]*&?/, '') };
  }
  $('#dash-close').onclick = () => {
    $('#dash-panel').hidden = true;
    dashQuery = null;
    reportGui();
  };
  async function onGui(e) {
    // A snapshot read (wb.snap) changes nothing and shows nothing: no cue, no status, no report.
    if (e.action === 'snap') {
      try {
        await call('wb.done', { id: e.id, ok: true, result: window.pbSurfaceSnap.snap(e) });
      } catch (err) {
        await call('wb.done', { id: e.id, ok: false, err: err.message }).catch(() => {});
      }
      return;
    }
    try {
      let result = {};
      if (e.action === 'open') {
        // An agent never discards the person's edits: the tab they leave keeps them (W2, 9.3).
        result = String(e.file).startsWith('defs:')
          ? await openDefinitionByPointer(e.file)
          : String(e.file) === state.file && e.test
            ? await switchTest(e.test)
            : await open(e.file, false, e.test);
      } else if (e.action === 'view') {
        if (!state.file && e.mode !== 'blocks') throw new Error('no spec is open: wb.open <file> first');
        await setView(e.mode, e.run);
        result = { view: viewNow() };
      } else if (e.action === 'select') result = selectBlock(e);
      else if (e.action === 'highlight') result = highlightBlocks(e);
      else if (e.action === 'menu') {
        // G1: open a menu and keep it open to show it (until the person clicks elsewhere), or close it.
        result = e.close ? window.pbShell.closeMenu() : window.pbShell.openMenu(e.open);
      } else if (e.action === 'dialog') {
        // G4: close an open dialog by its id (or every one).
        const open = [...document.querySelectorAll('dialog[open]')];
        const hit = e.close === 'all' ? open : open.filter((d) => d.id === e.close);
        if (!hit.length)
          throw new Error(
            `no open dialog ${e.close} (open: ${open.map((d) => d.id || 'unnamed').join(', ') || 'none'})`,
          );
        for (const d of hit) d.close();
        result = { closed: hit.map((d) => d.id || 'unnamed') };
      } else if (e.action === 'blocks') {
        // G6: add a whole block by its kind, after the selected step (as the block menu does).
        window.pbBlockMenu.add(e.add);
        result = { added: e.add };
      } else if (e.action === 'dashboard') {
        if (e.close) $('#dash-close').click();
        else result = showDashboard(e.query || {});
      } else if (e.action === 'query') {
        editQuery(e.q);
        result = { query: e.q };
        setTimeout(() => $('#query-check')?.click(), 300);
      } else if (e.action === 'layout') {
        // wb.layout: read or arrange the window. Reset first, then the patch.
        if (e.reset) window.pbShell.reset();
        // G5: "Follow the agent" (browser storage) is part of the layout an agent reads and sets.
        if (e.follow !== undefined) window.pbCues?.setFollow(!!e.follow);
        result = {
          ...(e.patch ? window.pbShell.set(e.patch) : window.pbShell.state()),
          follow: window.pbCues?.follow() ?? false,
        };
      } else if (e.action === 'command') {
        // wb.command: list the command registry, or run one command.
        result = e.command ? window.pbShell.run(e.command) : { commands: window.pbShell.commands() };
      } else if (e.action === 'explorer') {
        result = await window.pbExplorer.drive(e);
      } else if (e.action === 'search') {
        result = await window.pbSearch.drive(e);
      } else if (e.action === 'tab') {
        result = await window.pbTabs.drive(e);
      } else if (e.action === 'guide') {
        // W12: placements, marks, a question card or pointing in this window (site/wbguide.js).
        result = await window.pbGuide.drive(e);
      } else if (window.pbGuiHandlers?.[e.action]) {
        // Window parts that register their own handler (tutorial.js, scratch.js).
        result = await window.pbGuiHandlers[e.action](e);
      } else throw new Error(`unknown action ${e.action}`);
      window.pbAgentCue?.(e);
      status(
        `Agent: ${e.action}${e.file ? ` ${e.file}` : e.mode ? ` ${e.mode}` : e.block ? ` "${e.block}"` : ''}`,
      );
      await reportGui();
      await call('wb.done', { id: e.id, ok: true, result });
    } catch (err) {
      await call('wb.done', { id: e.id, ok: false, err: err.message }).catch(() => {});
    }
  }
  window.pbReportGui = reportGui;

  /**
   * The lock-out: while the agent drives, the person's clicks and keys in the window are held (the
   * agent's own actions go on), so the two never fight over the canvas; the top bar's Take control
   * and the Chat stay reachable.
   */
  function lockOut(on) {
    let shield = $('#agent-shield');
    if (!on) {
      shield?.remove();
      return;
    }
    if (shield) return;
    shield = document.createElement('div');
    shield.id = 'agent-shield';
    shield.setAttribute('role', 'status');
    shield.innerHTML =
      '<div><b>The agent is driving.</b> Your clicks and keys here wait until you take control. <button type="button">Take control</button></div>';
    shield.querySelector('button').addEventListener('click', () => $('#take').click());
    for (const type of ['pointerdown', 'mousedown', 'click', 'dblclick', 'wheel', 'contextmenu'])
      shield.addEventListener(type, (ev) => {
        if (ev.target.closest('button')) return;
        ev.preventDefault();
        ev.stopPropagation();
      });
    document.body.append(shield);
  }
  // Keys are held too, except in the Chat (the person can still talk to the agent).
  document.addEventListener(
    'keydown',
    (ev) => {
      if (!$('#agent-shield') || ev.target.closest?.('#chat-panel, #chat-text, .chat')) return;
      ev.preventDefault();
      ev.stopPropagation();
    },
    true,
  );
  // ---- chat and live events ----
  const chat = window.pbApi.chat(document);
  events((e) => {
    chat.onEvent(e);
    if (e.type === 'state') {
      $('#control').textContent =
        e.control === 'person' ? 'you drive' : e.control ? `${e.control} drives` : 'nobody drives';
      // The control chip: who drives as plain text, and one toggle beside it: Take control, or
      // Release while you hold it.
      $('#control-chip').dataset.driver = e.control || 'nobody';
      $('#take').hidden = e.control === 'person';
      $('#release').hidden = e.control !== 'person';
      lockOut(e.control === 'agent');
      recording = !!e.recording;
      $('#rec').textContent = recording ? 'Stop recording' : 'Start recording';
      if (e.palette) {
        palette = e.palette;
        drawPalette();
      }
    }
    if (e.type === 'wb' && e.id) onGui(e);
    // W12: a question card in this window goes when its question is answered (here or in Chat).
    if (e.type === 'answered' && e.qid) window.pbGuide?.answered(e.qid);
    if (e.type === 'palette') {
      palette = e.palette || [];
      drawPalette();
    }
    if (e.type === 'recorded') {
      state.recorded.push(e.step);
      drawRecorded();
    }
    if (e.type === 'pointed' && e.ref) status(`Person pointed at ${e.role} "${e.name}" (${e.ref})`);
  });
  chat.renderQuestions();
  // A question never hides with the Chat (W1, HCR 11 to 14): a chip in the top bar while Chat is
  // collapsed, and an unread count on the Chat's rail icon.
  {
    let unread = 0;
    const chatHidden = () => window.pbShell?.state().chat.collapsed;
    const syncChips = () => {
      const waiting = $('#questions').querySelectorAll('.question, [data-question], button').length > 0;
      const n = $('#questions').children.length;
      $('#question-chip').hidden = !(waiting && chatHidden());
      $('#question-chip').textContent = `${n || 1} question${n > 1 ? 's' : ''} waiting`;
      if (!chatHidden()) unread = 0;
      $('#chat-unread').hidden = !unread;
      $('#chat-unread').textContent = String(unread);
    };
    new MutationObserver(syncChips).observe($('#questions'), { childList: true, subtree: true });
    new MutationObserver((list) => {
      if (chatHidden()) unread += list.reduce((n, m) => n + m.addedNodes.length, 0);
      syncChips();
    }).observe($('#chat'), { childList: true });
    window.pbShell?.onChange(syncChips);
  }

  // The element types as a family: the variants dropdown beside a chosen type.
  const loadFamily = () =>
    call('types.family')
      .then((list) => {
        window.pbTypeFamily = Object.fromEntries(list.map((t) => [t.name, t]));
      })
      .catch(() => {});
  /** The grammar as data for the blocks and their menus (read again when what the menus offer changes). */
  const loadSchema = () =>
    call('phrases.schema').then(([sc]) => {
      // One help map for the blocks' info icons: each action's help, from the grammar.
      sc.help = Object.fromEntries((sc.verbs || []).map((v) => [v.verb, v.help || '']));
      window.pbSchema = sc;
      return sc;
    });
  window.pbReloadSchema = loadSchema;
  loadFamily()
    .then(loadSchema)
    .then(() => {
      // A phrase block dragged in starts from a line the grammar reads.
      window.pbSentence
        .starterPieces()
        .then((starters) => {
          window.pbStarters = starters;
        })
        .catch(() => {});
    })
    .catch(() => {})
    .then(listFiles)
    .then(listSuites)
    .then(listCategories)
    .then(drawPalette)
    .then(sessions)
    .then(() => {
      document.body.dataset.ready = '1';
      defaultsChanged().catch(() => {});
      const file = new URLSearchParams(location.search).get('file');
      if (file) return open(file);
    })
    .catch((e) => status(e.message, true));
  /**
   * New is the same everywhere (File ▸ New, the ＋ in the Explorer's header, a folder's right-click
   * New…): its name asked in place at the top of its Explorer tab, then it opens. A test or a flow
   * is a file with one in it; a data file is a YAML file of its own (a container: name it, and the
   * keys go in it); a file or a folder in Files is made empty.
   */
  const NEW = {
    test: { mode: 'tests', title: 'New test', label: 'Name', placeholder: 'checkout with a coupon' },
    flow: { mode: 'flows', title: 'New flow', label: 'Name', placeholder: 'log in' },
    data: { mode: 'data', title: 'New data file', label: 'Name', placeholder: 'carol' },
    file: { mode: 'files', title: 'New file', label: 'Name, with its ending', placeholder: 'notes.md' },
    folder: { mode: 'files', title: 'New folder', label: 'Name', placeholder: 'fixtures' },
  };
  async function makeNew(kind, dir = '') {
    const k = NEW[kind];
    window.pbShell?.setExplorerMode?.(k.mode);
    // Asked above the Explorer's trees, which are drawn again as files come and go.
    const v = await window.pbInline.form(
      $('#explorer-ask'),
      dir ? `${k.title} in ${dir}/` : k.title,
      [{ name: 'name', label: k.label, placeholder: k.placeholder }],
      'Make it',
    );
    const name = v?.name?.trim();
    if (!name) return;
    try {
      if (kind === 'test' || kind === 'flow') {
        const [r] = await call('spec.new', {
          name,
          ...(dir ? { dir } : {}),
          ...(kind === 'flow' ? { flow: true } : {}),
        });
        await listFiles();
        await open(r.file);
        status(
          `Made ${r.file}: drag the step block from the top of Blocks (the profile, on the right) into it.`,
        );
      } else if (kind === 'data') {
        const root = window.pbDocs.dataState().root;
        const rel = `${dir ? `${dir}/` : ''}${name.replace(/\.(ya?ml)$/i, '')}.yaml`;
        await call('project.new', { path: root === '.' ? rel : `${root}/${rel}`, text: '{}\n' });
        await window.pbExplorer.show('data', true);
        await window.pbDocs.branch(`f:${rel}`);
        status(`Made ${rel}: right-click it to add its keys`);
      } else {
        const [r] = await call('project.new', {
          path: `${dir ? `${dir}/` : ''}${name}`,
          ...(kind === 'folder' ? { folder: true } : {}),
        });
        await window.pbExplorer.show('files', true);
        if (kind === 'file') await window.pbDocs.code(r.path);
        status(`Made ${r.path}${kind === 'folder' ? '/' : ''}`);
      }
    } catch (e) {
      status(e.message, true);
    }
  }
  const newTest = () => makeNew('test');
  $('#start-new-test')?.addEventListener('click', newTest);
  $('#explorer-new')?.addEventListener('click', () => {
    const mode = window.pbExplorer?.state?.().mode ?? 'tests';
    makeNew({ tests: 'test', flows: 'flow', data: 'data', files: 'file' }[mode] ?? 'test');
  });
  for (const b of document.querySelectorAll('[data-new]'))
    b.addEventListener('click', () => makeNew(b.dataset.new));
  // A folder's right-click: New… for whatever fits there.
  $('#explorer')?.addEventListener('contextmenu', (e) => {
    const li = e.target.closest?.('[role=treeitem]');
    if (!li) return;
    const mode = window.pbExplorer?.state?.().mode ?? 'tests';
    const items = [];
    if (mode === 'tests' && li.dataset.folder)
      items.push(['New test here…', () => makeNew('test', li.dataset.folder)]);
    if (mode === 'flows' && li.dataset.folder)
      items.push(['New flow here…', () => makeNew('flow', li.dataset.folder)]);
    if (mode === 'data' && li.dataset.dir !== undefined)
      items.push(['New data file here…', () => makeNew('data', li.dataset.dir)]);
    if (mode === 'files' && li.dataset.kind === 'folder') {
      const dir = JSON.parse(li.dataset.path).join('/');
      items.push(
        ['New file here…', () => makeNew('file', dir)],
        ['New folder here…', () => makeNew('folder', dir)],
      );
    }
    if (!items.length) return;
    e.preventDefault();
    window.pbInline.menu(e, items);
  });
  window.pbApp = {
    addToFile,
    makeNew,
    wrapInProfile,
    editInline,
    foldInline,
    openPageTool,
    loadFull,
    viewKey,
    switchTest,
    state,
    status,
    open,
    save,
    currentModel,
    listFiles,
    listSuites,
    listCategories,
    openData,
    fillOverview,
    showMasterPanel,
    editCategory,
    setSubTab,
    pictureShown,
    openSplit,
    addLine,
    addCodeAtTop,
    mainWs: () => ws,
  };
})();
