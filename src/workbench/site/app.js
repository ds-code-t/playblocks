/* PlayBlocks Workbench GUI. Everything here goes through registry operations, so an
   agent can do the same through the CLI or MCP. */
(() => {
  const { call, events } = window.pbApi;
  // Views are Lit templates (window.pbLit, vendored); Lit escapes every value.
  const { html, render: draw, live } = window.pbLit;
  const $ = (s) => document.querySelector(s);
  const status = (t, bad) => {
    $('#status').textContent = t || '';
    $('#status').className = bad ? 'bad' : '';
  };
  const state = { file: '', trailer: '', recorded: [] };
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

  const ws = Blockly.inject('blockly', {
    toolbox: window.pbBlocks.TOOLBOX,
    trashcan: true,
    grid: { spacing: 20, length: 2, colour: '#e6e9ef', snap: true },
    zoom: { controls: true, wheel: true, startScale: 0.9 },
    move: { scrollbars: true, drag: true, wheel: false },
  });
  window.pbWorkspace = ws;

  // ---- editing code and data blocks, and viewing any block's code ----
  function editText(block) {
    const d = window.pbBlocks.getData(block);
    const isCode = block.type === 'pb_code';
    $('#editor-title').textContent = isCode
      ? 'Custom code'
      : `${block.getFieldValue('FORMAT').toUpperCase()} value`;
    setText(
      '#editor-text',
      isCode ? (d.code ?? '') : (d.text ?? ''),
      isCode ? 'code' : block.getFieldValue('FORMAT'),
    );
    $('#editor').returnValue = '';
    $('#editor').showModal();
    $('#editor').onclose = () => {
      if ($('#editor').returnValue !== 'ok') return;
      const v = $('#editor-text').value;
      if (!isCode && block.getFieldValue('FORMAT') === 'json') {
        try {
          JSON.parse(v);
        } catch (e) {
          status(`Not valid JSON: ${e.message}`, true);
          return;
        }
      }
      if (isCode) d.code = v;
      else d.text = v;
      window.pbBlocks.setData(block, d);
      block.setFieldValue(window.pbBlocks.firstLine(v), 'PREVIEW');
    };
  }
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_edit_text',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Edit text…',
    preconditionFn: (s) =>
      s.block && (s.block.type === 'pb_code' || s.block.type === 'pb_data') ? 'enabled' : 'hidden',
    callback: (s) => editText(s.block),
    weight: 0,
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
  };
  const OPTION_HELP = {
    layers:
      'Where a name is looked up, in order. Untick to skip a layer, drag to change the order. A changed order or a pinned layer marks the pill.',
    pick: 'What a saved name gives back: the latest value by default, or its history.',
    def: 'Used when nothing is found or the value is null.',
    ifEmpty: 'Used when the value is empty (blank text or an empty list).',
    required: 'Fail the step when nothing is found.',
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
  function editPill(block) {
    const st = P.parse(block.text_);
    if (st.kind === 'ref' && !st.wraps) st.wraps = [];
    const dlg = $('#pill-dialog');
    const ref = () => st.kind === 'ref';
    let treePath = [];
    let filePath = '';
    let fileHits = [];
    let tree = { parts: [] };
    const layersNow = () => st.layers ?? [...P.LAYERS];
    const wrap0 = () => (st.wraps ??= []).at(-1) ?? null;
    const sync = async (reload) => {
      const text = P.write(st);
      if (reload === 'tree' || reload === true) {
        try {
          [tree] =
            st.kind === 'file' && filePath
              ? await call('data.tree', { file: filePath, path: treePath.join('/') })
              : await call('data.tree', { path: treePath.join('/') });
        } catch (e) {
          tree = { parts: [], error: e.message };
        }
      }
      if (reload === 'files' || (reload === true && st.kind === 'file' && !filePath)) {
        try {
          const [r] = await call('data.files', { query: $('#pill-file-q').value });
          fileHits = r.files;
        } catch {
          fileHits = [];
        }
      }
      let problem = '';
      if (text.includes('{{')) {
        try {
          const [r] = await call('template.check', { text });
          problem = r.problems[0] || '';
        } catch {}
      }
      const changes = P.changes(st);
      draw(
        html`
          <label>Kind <select id="pill-kind" @change=${(e) => {
            const k = e.target.value;
            const v = st.value ?? st.base ?? '';
            for (const x of Object.keys(st)) delete st[x];
            if (k === 'plain' || k === 'live') Object.assign(st, { kind: k, value: v });
            else if (k === 'value') Object.assign(st, { kind: 'value', type: 'text', value: v });
            else if (k === 'file') Object.assign(st, { kind: 'file', path: '', reach: '' });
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
              ['file', 'file'],
              ['key', 'key'],
              ['page', 'the page as data'],
              ['step', 'a step inline'],
              ...(st.kind === 'mixed' || st.kind === 'source' ? [[st.kind, st.kind]] : []),
            ].map(([v, l]) => html`<option value=${v} ?selected=${st.kind === v}>${l}</option>`)}
          </select></label>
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
              ? html`<label>Value <input id="pill-value" spellcheck="false" .value=${live(String(st.value ?? ''))}
                @input=${(e) => {
                  st.value = e.target.value;
                  sync();
                }}></label>`
              : ''
          }
          ${
            ['ref', 'key', 'page', 'step', 'source'].includes(st.kind)
              ? html`<label>${st.kind === 'ref' ? 'Name or query' : st.kind === 'page' ? 'Query' : st.kind === 'step' ? 'Sentence' : 'Key'}
                <input id="pill-value" spellcheck="false" .value=${live(st.base ?? '')} @input=${(e) => {
                  st.base = e.target.value;
                  sync();
                }}></label>`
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
                <ol id="pill-layers" class="layers">${[
                  ...layersNow(),
                  ...P.LAYERS.filter((l) => !layersNow().includes(l)),
                ].map(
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
            !['plain', 'live', 'value', 'mixed'].includes(st.kind)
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
              </fieldset>`
              : ''
          }
          ${changes.length ? html`<p class="changed">• Changed from the standard lookup: ${changes.join('; ')}</p>` : ''}
          ${problem ? html`<p id="pill-problem" class="bad">${problem}</p>` : ''}
          <p><code id="pill-text">${P.write(st)}</code></p>
          ${
            ref() || st.kind === 'key'
              ? html`<button type="button" id="pill-data" @click=${() =>
                  openData((st.base || '').split(/[.[]/)[0], (copy) => {
                    for (const x of Object.keys(st)) delete st[x];
                    Object.assign(st, { kind: 'value', type: 'object', value: JSON.stringify(copy) });
                    sync();
                  })}>Open the data</button>`
              : ''
          }`,
        $('#pill-body'),
      );
    };
    sync(true);
    dlg.returnValue = '';
    dlg.showModal();
    dlg.onclose = () => {
      if (dlg.returnValue === 'ok') block.setPill_(P.write(st));
    };
  }
  /**
   * The data a key points to (decision 51): always opens locked. Unlocking warns that every test
   * using it is affected, then edits the original in place; or make a copy (sandboxed until the
   * step is saved). A copy cannot keep an explicit $key (keys are unique): remove it (the default)
   * or give it a new key, red until unique. "Rename everywhere" lists every place first.
   */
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
        $('#data-save').hidden = false;
        ta.focus();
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
                      if (state.file) await open(state.file);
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
  ws.addChangeListener((e) => {
    if (e.type === Blockly.Events.CLICK && e.blockId) {
      const b = ws.getBlockById(e.blockId);
      if (b?.type === 'pb_pill' && b.resolved_) {
        const set = b.setter_;
        status(
          `${b.text_} = ${JSON.stringify(b.resolved_.value)} (from ${b.resolved_.layers?.join(', ')})${set ? `; set in "${set.step}"` : ''}`,
        );
        if (set) logView.jumpTo(set.step);
      } else if (b?.type === 'pb_pill') editPill(b);
    }
  });
  window.pbEditPill = editPill;
  window.pbOpenData = openData;

  /** The info icons: the help text from the schema, shown in the status line. */
  window.pbShowHelp = (text) => status(text || 'No help for this yet.');

  // ---- the add-step picker (Dan, 2026-12-02): +, / and Enter open one searchable list ----
  // Type a sentence (read live by the grammar), or pick a built-in phrase, a project step, a flow,
  // a service call, data, or a control block. Each entry shows its help. A new phrase goes after
  // the row it was added from; a new step after the selected block.
  async function pickerEntries() {
    const sc = window.pbSchema || {};
    const help = sc.help || {};
    const out = [];
    for (const [label, key] of window.pbBlocks.MENU) {
      const fresh = window.pbBlocks.MENU.find((m) => m[1] === key)[2]();
      out.push({ group: 'Phrase', label, help: help[fresh.verb] || '', action: fresh });
    }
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
      ['pb_if', 'if', 'Run the steps inside only when the condition holds.'],
      ['pb_loop', 'loop', 'Repeat the steps inside.'],
      ['pb_test', 'test', 'A new test.'],
      ['pb_code', 'code', 'Custom code, kept exactly.'],
    ])
      out.push({ group: 'Control', label, help: h, block: type });
    return out;
  }
  let pickerTarget = null;
  // The selected step (Blockly 13 tracks selection through focus).
  const selectedStep = () => {
    const b = Blockly.getSelected?.();
    return b && !b.outputConnection && b.previousConnection !== undefined ? b : null;
  };
  async function openPicker(target) {
    pickerTarget = target || { after: selectedStep() };
    const dlg = $('#picker');
    $('#picker-title').textContent = target?.phrase ? 'Add a phrase' : 'Add a step';
    const entries = await pickerEntries();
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
    q.onkeydown = (e) => {
      const list = shown();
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
    const t = pickerTarget || {};
    let action = e.action;
    if (!action && e.sentence && !e.text) {
      try {
        const [r] = await call('parse', { sentence: e.sentence });
        if (r.actions.length === 1) action = r.actions[0];
      } catch {}
    }
    // A phrase row's +: the new phrase goes after that row.
    if (t.phrase) {
      if (!action) {
        status(`"${e.label}" is not one built-in phrase, so it can't join this sentence`, true);
        return;
      }
      t.phrase.addPhrase_(t.row, action);
      return;
    }
    let b;
    if (e.block) b = ws.newBlock(e.block);
    else if (action) {
      b = ws.newBlock('pb_phrase');
      b.loadExtraState({ actions: [action] });
      window.pbBlocks.setData(b, { sentence: '', phrase: { actions: [], raw: { phrases: [], joins: [] } } });
    } else {
      b = ws.newBlock('pb_step');
      b.setFieldValue(e.sentence, 'SENTENCE');
    }
    for (const d of b.getDescendants(false)) d.initSvg();
    b.render();
    const after = t.after?.previousConnection !== undefined ? t.after : null;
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
    b.select?.();
    status(`Added: ${e.label}`);
  }
  window.pbOpenPicker = openPicker;
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_add_after',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Add a step after…',
    preconditionFn: (s) => (s.block && !s.block.outputConnection ? 'enabled' : 'hidden'),
    callback: (s) => openPicker({ after: s.block }),
    weight: 2,
  });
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
  async function editQuery(initial, onOk) {
    const dlg = $('#query-dialog');
    dlg.returnValue = '';
    dlg.showModal();
    if (!qws)
      qws = Blockly.inject('query-ws', {
        toolbox: window.pbBlocks.QUERY_TOOLBOX,
        trashcan: true,
        zoom: { controls: true, startScale: 0.9 },
      });
    qws.clear();
    Blockly.svgResize(qws);
    if (initial) {
      try {
        const [r] = await call('select.parse', { q: initial });
        const top = window.pbBlocks.queryToBlocks(qws, r.tree);
        top.moveBy(20, 20);
      } catch (e) {
        status(e.message, true);
      }
    }
    const text = () => {
      const tops = qws.getTopBlocks(true);
      const tree = tops.length ? window.pbBlocks.blocksToQuery(tops[0]) : undefined;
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
      if (dlg.returnValue === 'ok') onOk?.(text());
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
  const replaceBlock = (old, fresh) => {
    const prev = old.previousConnection?.targetConnection;
    const next = old.nextConnection?.targetConnection;
    const xy = old.getRelativeToSurfaceXY();
    old.dispose(false);
    fresh.initSvg();
    fresh.render();
    if (prev) prev.connect(fresh.previousConnection);
    else fresh.moveBy(xy.x, xy.y);
    if (next) fresh.nextConnection.connect(next);
  };
  menu('pb_add_phrase', 'Add a phrase', ['pb_phrase'], (b) => b.addPhrase_(), 0);
  menu(
    'pb_show_run',
    'Show what it runs',
    ['pb_phrase'],
    async (b) => {
      const run = b.readActions_().find((a) => a.verb === 'run');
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
  menu('pb_remove_phrase', 'Remove the last phrase', ['pb_phrase'], (b) => b.removePhrase_(), 0);
  menu(
    'pb_where',
    'Narrow the element with a query…',
    ['pb_phrase'],
    (b) => {
      const acts = b.readActions_();
      const i = acts
        .map((a, k) => (a.target && !('it' in a.target) ? k : -1))
        .filter((k) => k >= 0)
        .pop();
      if (i === undefined) return status('No element in this step to narrow', true);
      editQuery(acts[i].target.where || '', (q) => {
        acts[i] = { ...acts[i], target: { ...acts[i].target, ...(q ? { where: q } : {}) } };
        if (!q) delete acts[i].target.where;
        b.actions_ = acts;
        b.updateShape_(i);
      });
    },
    0,
  );
  menu(
    'pb_phrase_text',
    'Edit as text',
    ['pb_phrase'],
    async (b) => {
      try {
        const m = window.pbBlocks.toModel(b);
        const [sentence] = await call('phrases.write', {
          actions: m.phrase.edited,
          raw: m.phrase.raw,
          original: m.phrase.actions,
        });
        const t = ws.newBlock('pb_step');
        t.setFieldValue(sentence, 'SENTENCE');
        t.setFieldValue(m.saveAs || '', 'SAVEAS');
        window.pbBlocks.setData(t, { ...window.pbBlocks.getData(b), phrase: undefined });
        replaceBlock(b, t);
      } catch (e) {
        status(e.message, true);
      }
    },
    1,
  );
  menu(
    'pb_text_phrase',
    'Make a phrase block',
    ['pb_step'],
    async (b) => {
      try {
        const sentence = b.getFieldValue('SENTENCE');
        const [plan] = await call('parse', { sentence }, { verbose: true });
        const t = ws.newBlock('pb_phrase');
        t.loadExtraState({ actions: plan.actions });
        const d = window.pbBlocks.getData(b);
        window.pbBlocks.setData(t, {
          ...d,
          sentence,
          saveAs: b.getFieldValue('SAVEAS') || undefined,
          phrase: { actions: plan.actions, raw: plan.raw },
        });
        replaceBlock(b, t);
      } catch (e) {
        status(`Stays a custom step: ${e.message}`, true);
      }
    },
    1,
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
    displayText: (s) => (s.block?.type === 'pb_phrase' ? 'Show as text' : 'Show as blocks'),
    preconditionFn: (s) =>
      s.block && (s.block.type === 'pb_phrase' || s.block.type === 'pb_step') ? 'enabled' : 'hidden',
    callback: async (s) => toggleText(s.block),
    weight: 4,
  });
  async function toggleText(b) {
    const m = window.pbBlocks.toModel(b);
    let fresh;
    if (b.type === 'pb_phrase') {
      const [{ text }] = await call('spec.emit', {
        model: { blocks: [{ ...m, raw: undefined }], trailer: '' },
      });
      const sentence = /pb\((['"`])([\s\S]*)\1\)/.exec(text)?.[2]?.replace(/\\(.)/g, '$1') ?? m.sentence;
      fresh = ws.newBlock('pb_step');
      fresh.setFieldValue(sentence, 'SENTENCE');
      fresh.setFieldValue(m.saveAs || '', 'SAVEAS');
    } else {
      try {
        const [plan] = await call('parse', { sentence: m.sentence, raw: true });
        fresh = ws.newBlock('pb_phrase');
        fresh.loadExtraState({ actions: plan.actions, joins: plan.raw?.joins ?? [] });
        window.pbBlocks.setData(fresh, {
          sentence: m.sentence,
          saveAs: m.saveAs,
          phrase: { actions: plan.actions, raw: plan.raw },
        });
      } catch (e) {
        status(`Stays text: ${e.message}`, true);
        return;
      }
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
        toolbox: {
          kind: 'flyoutToolbox',
          contents: ['pb_phrase', 'pb_step', 'pb_group', 'pb_if', 'pb_code'].map((type) => ({
            kind: 'block',
            type,
          })),
        },
        trashcan: true,
        zoom: { startScale: 0.75 },
      });
    else bws.clear();
    window.pbBuilderWorkspace = bws;
    $('#builder-save').onclick = async () => {
      let body = st.body;
      if (st.kind === 'step') {
        const tops = bws.getTopBlocks(true).filter((b) => !b.outputConnection);
        const blocks = tops.flatMap((t) => {
          const out = [];
          for (let b = t; b; b = b.getNextBlock()) out.push(window.pbBlocks.toModel(b));
          return out;
        });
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

  // ---- step blocks: phrase rows and plan ----
  Blockly.ContextMenuRegistry.registry.register({
    id: 'pb_phrases',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: 'Phrases…',
    preconditionFn: (s) => (s.block && s.block.type === 'pb_step' ? 'enabled' : 'hidden'),
    callback: async (s) => {
      const block = s.block;
      try {
        const sentence = block.getFieldValue('SENTENCE');
        // A custom (project) step is one row; a built-in sentence splits into its phrases.
        const phrases = await call('parse', { sentence, phrases: true }).catch(() => [
          { kind: 'action', text: sentence },
        ]);
        const box = $('#phrases');
        const rows = phrases.map((p) => ({ kind: p.kind, label: p.kind, text: p.text }));
        const drawRows = () =>
          draw(
            html`${rows.map(
              (r, i) =>
                html`<label class="phrase ${r.kind}"><span>${r.label}</span><input data-i=${i} .value=${r.text} @input=${(
                  e,
                ) => {
                  r.text = e.target.value;
                }}></label>`,
            )}`,
            box,
          );
        drawRows();
        // Every sentence form the grammar reads, from its phrase table.
        const table = await call('phrases');
        draw(
          html`<option value="">choose…</option>${table.map(
            (p) =>
              html`<option value=${p.example}>${p.custom ? `project: ${p.example}` : p.example}</option>`,
          )}`,
          $('#phrase-add'),
        );
        $('#phrase-add').onchange = () => {
          const v = $('#phrase-add').value;
          if (!v) return;
          rows.push(
            { kind: 'joiner', label: 'joiner', text: 'then' },
            { kind: 'action', label: 'phrase', text: v },
          );
          drawRows();
          $('#phrase-add').value = '';
        };
        $('#phrase-dialog').returnValue = '';
        $('#phrase-dialog').showModal();
        $('#phrase-dialog').onclose = () => {
          if ($('#phrase-dialog').returnValue !== 'ok') return;
          // Joiner rows become ", then"; quoted values are never touched.
          let out = '';
          for (const r of rows) {
            const t = r.text.trim();
            if (!t) continue;
            if (r.kind === 'joiner' && t === 'then') out += ', then';
            else if (r.kind === 'joiner' && t === ',') out += ',';
            else out += `${out ? ' ' : ''}${t}`;
          }
          block.setFieldValue(out, 'SENTENCE');
        };
      } catch (e) {
        status(`Cannot split: ${e.message}`, true);
      }
    },
    weight: 2,
  });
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
  async function listFiles() {
    const files = await call('spec.list');
    draw(
      files.length
        ? html`${files.map((f) => html`<li><a href="#" data-file=${f}>${f}</a></li>`)}`
        : html`<li class="muted">no specs</li>`,
      $('#file-list'),
    );
  }
  async function open(file, quiet = false) {
    const [model] = await call('spec.open', { file });
    state.file = file;
    state.trailer = model.trailer;
    await window.pbBlocks.load(ws, model);
    $('#file-name').textContent = file;
    for (const id of ['#save', '#code', '#run', '#log']) $(id).disabled = false;
    logView.data = undefined;
    if (logView.mode !== 'off') logView.refresh().catch(() => {});
    $('#code-view').hidden = true;
    $('#blockly').hidden = false;
    Blockly.svgResize(ws);
    pills(model);
    if (!quiet) status(`Opened ${file}`);
    document.body.dataset.opened = file;
  }
  const currentModel = () => window.pbBlocks.save(ws, state.trailer);
  async function save() {
    const [r] = await call('spec.save', { file: state.file, model: currentModel() });
    await open(state.file, true);
    status(r.changed ? `Saved ${state.file}` : 'No changes');
    return r;
  }
  $('#file-list').addEventListener('click', (e) => {
    const a = e.target.closest('[data-file]');
    if (!a) return;
    e.preventDefault();
    open(a.dataset.file).catch((err) => status(err.message, true));
  });
  $('#save').addEventListener('click', () => save().catch((e) => status(e.message, true)));
  $('#code').addEventListener('click', async () => {
    const showing = !$('#code-view').hidden;
    if (showing) {
      $('#code-view').hidden = true;
      $('#blockly').hidden = false;
      Blockly.svgResize(ws);
      return;
    }
    const [{ text }] = await call('spec.emit', { model: currentModel() });
    setText('#code-text', text);
    $('#code-view').hidden = false;
    $('#blockly').hidden = true;
  });
  $('#code-apply').addEventListener('click', async () => {
    const [model] = await call('spec.parse', { text: $('#code-text').value });
    state.trailer = model.trailer;
    await window.pbBlocks.load(ws, model);
    $('#code-view').hidden = true;
    $('#blockly').hidden = false;
    Blockly.svgResize(ws);
    status('Code applied to blocks (save to write the file)');
  });
  $('#run').addEventListener('click', async () => {
    status(`Running ${state.file}…`);
    // While the run goes, the log view follows it: each step lights up as it runs.
    const timer = setInterval(() => logView.live(), 1500);
    try {
      const [r] = await call('test', { files: [state.file], stream: false });
      status(`${r.passed} passed, ${r.failed} failed (${r.ms} ms)`);
    } catch (e) {
      status(e.message, true);
    } finally {
      clearInterval(timer);
      if (logView.mode !== 'off') await logView.refresh();
    }
  });

  // ---- the flow map (data-model decision 19): tests and flows as a zoomable, draggable graph ----
  const flowMap = {
    on: false,
    cy: undefined,
    data: undefined,
    async show() {
      const [g] = await call('flows.map');
      this.data = g;
      const ran = new Set();
      if (state.file) {
        try {
          const [log] = await call('runs.log', { file: state.file });
          for (const t of log.tests) {
            ran.add(`test:${state.file}:${t.title}`);
            for (const st of t.steps) ran.add(`c:${st.title}`);
          }
        } catch {
          // no runs yet
        }
      }
      const colour = { test: '#0969da', component: '#8250df', target: '#bf8700' };
      const shape = { test: 'round-rectangle', component: 'ellipse', target: 'hexagon' };
      this.cy?.destroy();
      this.cy = window.pbCytoscape({
        container: $('#flow-map-graph'),
        elements: [
          ...g.nodes.map((n) => ({
            data: { id: n.id, label: n.label, kind: n.kind, file: n.file, ran: ran.has(n.id) },
          })),
          ...g.edges.map((e, k) => ({
            data: {
              id: `e${k}`,
              source: e.from,
              target: e.to,
              how: e.how,
              ran: ran.has(e.from) && ran.has(e.to),
            },
          })),
        ],
        style: [
          {
            selector: 'node',
            style: {
              label: 'data(label)',
              'background-color': (n) => colour[n.data('kind')],
              shape: (n) => shape[n.data('kind')],
              color: '#1f2328',
              'font-size': 11,
              'text-valign': 'bottom',
              'text-margin-y': 4,
              width: 26,
              height: 26,
            },
          },
          { selector: 'node[?ran]', style: { 'border-width': 4, 'border-color': '#1a7f37' } },
          {
            selector: 'edge',
            style: {
              width: 2,
              'line-color': '#afb8c1',
              'target-arrow-color': '#afb8c1',
              'target-arrow-shape': 'triangle',
              'curve-style': 'bezier',
            },
          },
          {
            selector: 'edge[?ran]',
            style: { 'line-color': '#1a7f37', 'target-arrow-color': '#1a7f37', width: 3 },
          },
          { selector: 'edge[how *= "run time"]', style: { 'line-style': 'dashed' } },
        ],
        layout: { name: 'breadthfirst', directed: true, spacingFactor: 1.2 },
        wheelSensitivity: 0.3,
      });
      this.cy.on('tap', 'node', (e) => {
        const f = e.target.data('file');
        if (f && /\.(spec|test)\.[cm]?[jt]s$/.test(f)) {
          this.toggle(false);
          open(f.replaceAll('\\', '/'));
        } else if (f) status(`${e.target.data('label')} is defined in ${f}`);
      });
      document.body.dataset.map = String(g.nodes.length);
    },
    async toggle(on = !this.on) {
      this.on = on;
      $('#flow-map').hidden = !on;
      $('#blockly').hidden = on;
      $('#map').textContent = on ? 'Blocks' : 'Map';
      if (on) await this.show();
      else Blockly.svgResize(ws);
    },
  };
  $('#map').addEventListener('click', () => flowMap.toggle().catch((e) => status(e.message, true)));
  $('#map-mermaid').addEventListener('click', async () => {
    const [text] = await call('flows.map', { mermaid: true });
    navigator.clipboard?.writeText(text).catch(() => {});
    $('#editor-title').textContent = 'Flow map as Mermaid (copied)';
    setText('#editor-text', text);
    $('#editor').showModal();
    $('#editor').onclose = null;
  });
  window.pbFlowMap = flowMap;

  // ---- the log view (data-model decision 16): the last run shown on the spec's own blocks ----
  const logView = {
    mode: 'off', // off, template, resolved
    data: undefined,
    sentenceOf(b) {
      const d = window.pbBlocks.getData(b);
      return b.type === 'pb_step' ? b.getFieldValue('SENTENCE') : d.sentence;
    },
    /** Steps of the spec in order, each with the test it is in. */
    stepBlocks() {
      const out = [];
      const walk = (b, test) => {
        for (let x = b; x; x = x.getNextBlock()) {
          const t = x.type === 'pb_test' ? x.getFieldValue('TITLE') : test;
          if (x.type === 'pb_phrase' || x.type === 'pb_step') out.push({ b: x, test: t });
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
      const [d] = await call('runs.log', { file: state.file });
      this.data = d;
      this.apply();
    },
    apply() {
      const counts = new Map();
      for (const { b, test } of this.stepBlocks()) {
        const sentence = this.sentenceOf(b);
        // Only this test's own run: a block outside a test, or a test with no run, shows nothing.
        const t = test === undefined ? undefined : this.data?.tests.find((x) => x.title === test);
        const key = `${test}|${sentence}`;
        const nth = counts.get(key) ?? 0;
        counts.set(key, nth + 1);
        const steps = (t?.steps ?? []).filter((x) => x.title === sentence);
        const st = steps[nth];
        const off = this.mode === 'off' || !st;
        b.setWarningText?.(off ? null : st.ok ? null : `Failed in the last run: ${st.err ?? ''}`);
        b.getSvgRoot()?.classList.toggle('pb-log-ok', !off && st.ok);
        b.getSvgRoot()?.classList.toggle('pb-log-bad', !off && !st.ok);
        // Pills show the value each reference resolved to, in order.
        // The nth block with this sentence takes the values of the nth run of it (by time).
        const inStep = (v) =>
          st && typeof v.at === 'number' && typeof st.start === 'number'
            ? v.at >= st.start && v.at <= st.start + (st.ms ?? 0) + 5
            : String(v.step ?? '').endsWith(sentence);
        let vals = st ? (t?.values ?? []).filter(inStep) : [];
        if (st && !vals.length)
          vals = (t?.values ?? []).filter((v) => String(v.step ?? '').endsWith(sentence));
        let k = 0;
        for (const pill of b.getDescendants(false).filter((x) => x.type === 'pb_pill')) {
          const refs = (pill.text_.match(/\{\{/g) ?? []).length;
          const info = refs === 1 && this.mode === 'resolved' ? vals[k] : undefined;
          if (info)
            pill.setter_ = (t?.saves ?? []).find(
              (sv) => pill.text_.includes(`{{${sv.key}`) || pill.text_.includes(sv.key),
            );
          pill.showResolved_(info);
          k += refs;
        }
      }
    },
    async toggle() {
      this.mode = this.mode === 'off' ? 'template' : this.mode === 'template' ? 'resolved' : 'off';
      $('#log').textContent =
        `Log: ${this.mode === 'off' ? 'off' : this.mode === 'template' ? 'templates' : 'resolved values'}`;
      if (this.mode !== 'off' && !this.data) await this.refresh();
      else this.apply();
    },
    async live() {
      try {
        const [d] = await call('runs.log', { file: state.file, live: true });
        const last = d.live?.filter((e) => e.step).at(-1);
        if (!last) return;
        const name = String(last.step).split(' > ').at(-1);
        const hit = this.stepBlocks().find(({ b }) => this.sentenceOf(b) === name);
        if (hit) hit.b.select();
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
  $('#log').addEventListener('click', () => logView.toggle().catch((e) => status(e.message, true)));
  window.pbLogView = logView;

  // ---- template references as pills ----
  function pills(model) {
    const text = JSON.stringify(model);
    const names = new Set([...text.matchAll(/\{\{\s*([^}|]+?)\s*(?:\|[^}]*)?\}\}/g)].map((m) => m[1]));
    const walk = (bs) => {
      for (const b of bs) {
        if (b.kind === 'data') names.add(b.name);
        if (b.body) walk(b.body);
        if (b.else) walk(b.else);
      }
    };
    walk(model.blocks);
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

  // ---- sessions ----
  async function sessions() {
    const list = await call('session.list');
    draw(
      html`${list.map((s) => html`<li>${s.id} ${s.url || s.kind}${s.current ? ' ●' : ''}</li>`)}`,
      $('#sessions'),
    );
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

  // ---- chat and live events ----
  const chat = window.pbApi.chat(document);
  events((e) => {
    chat.onEvent(e);
    if (e.type === 'state') {
      $('#control').textContent = e.control ? `${e.control} drives` : 'nobody drives';
      recording = !!e.recording;
      $('#rec').textContent = recording ? 'Stop recording' : 'Start recording';
    }
    if (e.type === 'recorded') {
      state.recorded.push(e.step);
      drawRecorded();
    }
    if (e.type === 'pointed' && e.ref) status(`Person pointed at ${e.role} "${e.name}" (${e.ref})`);
  });
  chat.renderQuestions();

  call('phrases.schema')
    .then(([sc]) => {
      // One help map for the blocks' info icons: each action's help, from the grammar.
      sc.help = Object.fromEntries((sc.verbs || []).map((v) => [v.verb, v.help || '']));
      window.pbSchema = sc;
    })
    .catch(() => {})
    .then(listFiles)
    .then(sessions)
    .then(() => {
      document.body.dataset.ready = '1';
      const file = new URLSearchParams(location.search).get('file');
      if (file) return open(file);
    })
    .catch((e) => status(e.message, true));
  window.pbApp = { open, save, currentModel, listFiles };
})();
