/* The single-definition editor (GUI plan W7): an element type opens as one
   Blockly block, its variants nested inside and collapsed to one line each. A variant opens as its
   own editor, its parent named in the header with a link back. A variant may use another
   definition's find rule (a reference, e.g. Dropdown using "dropdown/searchable"); "Open" on that
   variant goes to it. Saving writes through categories.set, which checks every type with its
   references followed (no loop, nothing missing) and takes the change back if the check fails.
   Each definition opened is a tab of the main area (Dan, 2026-12-16); its unsaved block edits stay
   with its tab while another one shows. */
(() => {
  const $ = (s) => document.querySelector(s);
  const call = (op, args) => window.pbApi.call(op, args);
  const status = (m, bad) => window.pbApp?.status(m, bad);
  const panel = document.createElement('section');
  panel.id = 'def-editor';
  panel.className = 'doc-view';
  panel.setAttribute('aria-label', 'Definition editor');
  panel.innerHTML = `<header class="def-head"><strong id="def-title"></strong> <span id="def-where" class="muted"></span>
    <button type="button" id="def-parent" hidden></button>
    <button type="button" id="def-own" hidden></button>
    <span class="spacer"></span><span id="def-note" class="muted" role="status"></span>
    <button type="button" id="def-save">Save</button></header>
    <div id="def-ws"></div>`;
  $('main')?.append(panel);
  let ws;
  /** What is open: the type, the path to a variant (empty: the type), the profile, the raw definition. */
  let at = null;

  const nameOf = (v, k) => v.name ?? v.usual ?? v.ref ?? `variant ${k + 1}`;
  const KINDS = ['ref', 'usual', 'find', 'query'];
  function variantBlock(v, k) {
    const b = ws.newBlock('pb_variant');
    const kind = v.ref ? 'ref' : v.usual ? 'usual' : 'find';
    b.setFieldValue(v.name ?? '', 'NAME');
    b.setFieldValue(kind, 'KIND');
    b.setFieldValue(v.ref ?? v.usual ?? v.find ?? v.query ?? '', 'VALUE');
    b.setFieldValue(v.keep ?? '', 'KEEP');
    // Every other slot a variant has (states, words, verbs, when, unless …) rides along unchanged.
    const rest = Object.fromEntries(
      Object.entries(v).filter(([x]) => !['name', 'keep', 'variants', ...KINDS].includes(x)),
    );
    b.data = JSON.stringify(rest);
    b.initSvg();
    b.render();
    let prev = null;
    for (const [j, sub] of (v.variants ?? []).entries()) {
      const c = variantBlock(sub, j);
      if (prev) prev.nextConnection.connect(c.previousConnection);
      else b.getInput('VARIANTS').connection.connect(c.previousConnection);
      prev = c;
    }
    b.setCollapsed(true);
    void k;
    return b;
  }
  function chain(input) {
    const out = [];
    for (let b = input.connection.targetBlock(); b; b = b.getNextBlock()) out.push(readVariant(b));
    return out;
  }
  function readVariant(b) {
    const rest = b.data ? JSON.parse(b.data) : {};
    const name = b.getFieldValue('NAME').trim();
    const value = b.getFieldValue('VALUE').trim();
    const keep = b.getFieldValue('KEEP').trim();
    const subs = chain(b.getInput('VARIANTS'));
    return {
      ...(name ? { name } : {}),
      ...rest,
      ...(value ? { [b.getFieldValue('KIND')]: value } : {}),
      ...(keep ? { keep } : {}),
      ...(subs.length ? { variants: subs } : {}),
    };
  }
  /** The variant list with the node at path replaced (or read). */
  function nodeAt(variants, path) {
    let vs = variants;
    let node;
    for (const seg of path) {
      node = vs.find((v, k) => nameOf(v, k).toLowerCase() === seg.toLowerCase());
      if (!node) throw new Error(`no variant ${path.join('/')}`);
      vs = node.variants ?? [];
    }
    return node;
  }

  /** The editor's one workspace, made on first use; its root block says what it holds. */
  function fresh() {
    if (!ws) {
      ws = window.Blockly.inject('def-ws', {
        theme: window.pbTheme,
        readOnly: false,
        zoom: { controls: true, startScale: 0.9 },
        // As the canvas: scrollbars, so what it holds starts at the top left and a long list scrolls.
        move: { scrollbars: true, drag: true, wheel: false },
        trashcan: false,
      });
      window.pbBlocks.watchRoot(ws, { note: (m) => status(m) });
      // A click on an entry of a collection opens it.
      // An edit marks the tab unsaved (its dot).
      ws.addChangeListener((e) => {
        if (e.type === window.Blockly.Events.BLOCK_MOVE) markEmpty();
        if (e.isUiEvent || drawing || !current || ws.options.readOnly || current.changed) return;
        current.changed = true;
        window.pbTabs.docChanged(current.key);
      });
      ws.addChangeListener((e) => {
        if (e.type !== window.Blockly.Events.CLICK || !e.blockId) return;
        const b = ws.getBlockById(e.blockId);
        if (b?.type === 'pb_defline' && b.data)
          openNode(JSON.parse(b.data)).catch((err) => status(err.message, true));
      });
    }
    window.pbSelection?.attach(ws, 'definition');
    ws.options.readOnly = false;
    ws.clear();
    window.Blockly.svgResize(ws);
    return ws;
  }

  // ---- each definition opened is a tab ----
  /** The tab showing: its key, how it was opened, the blocks it held while hidden, unsaved edits. */
  let current = null;
  const recs = new Map();
  let drawing = false;
  /** Open (or bring forward) the tab of a definition; `draw` puts its blocks on the workspace. */
  async function inTab(key, label, draw) {
    let rec = recs.get(key);
    if (!rec) {
      rec = { key, label, draw, held: null, at: null, changed: false };
      recs.set(key, rec);
    }
    rec.draw = draw;
    rec.held = null;
    rec.changed = false;
    rec.fresh = true;
    window.pbTabs.openDoc(key, handlerOf(rec));
    await rec.ready;
    return state();
  }
  function handlerOf(rec) {
    return {
      kind: 'definition',
      label: rec.label,
      title: `Definition: ${rec.label}`,
      dirty: () => rec.changed,
      show() {
        current = rec;
        panel.classList.add('on');
        rec.ready = (async () => {
          drawing = true;
          try {
            if (rec.held && !rec.fresh) {
              fresh();
              at = rec.at;
              window.Blockly.serialization.workspaces.load(rec.held, ws);
              window.pbBlocks.refreshParked?.(ws);
            } else await rec.draw();
            rec.fresh = false;
            rec.at = at;
          } catch (err) {
            status(err.message, true);
          } finally {
            // Blockly fires the drawing's own events a moment later: they are not edits.
            setTimeout(() => {
              drawing = false;
            }, 60);
          }
        })();
      },
      hide() {
        if (current === rec && ws) {
          rec.held = window.Blockly.serialization.workspaces.save(ws);
          rec.at = at;
        }
        panel.classList.remove('on');
        if (current === rec) current = null;
      },
      async save() {
        if (current !== rec) {
          // A hidden tab saves through its own blocks: shown first.
          await window.pbTabs.select(rec.key);
          await rec.ready;
        }
        await save();
      },
      discard() {
        recs.delete(rec.key);
      },
    };
  }
  /** An element type (or one of its variants) in its tab. */
  function open(type, opts = {}) {
    const path = opts.path ?? [];
    return inTab(
      `def:type:${type}${path.length ? `/${path.join('/')}` : ''}${opts.profile ? `@${opts.profile}` : ''}`,
      path.length ? `${type} / ${path.join(' / ')}` : type,
      () => drawType(type, opts),
    );
  }
  async function drawType(type, opts = {}) {
    const [d] = await call('categories.show', { name: type });
    at = { type: d.name, path: opts.path ?? [], profile: opts.profile, readOnly: !!opts.readOnly, def: d };
    fresh();
    let root;
    if (!at.path.length) {
      root = ws.newBlock('pb_typedef');
      root.setFieldValue(d.name, 'NAME');
      root.setFieldValue(d.plurals?.[0] ?? '', 'PLURAL');
      root.setFieldValue((d.names ?? []).filter((n) => n !== d.name).join(', '), 'ALIASES');
      root.setFieldValue(d.settings?.where ?? 'here', 'WHERE');
      root.setFieldValue(d.own ?? '', 'QUERY');
      root.initSvg();
      root.render();
      let prev = null;
      for (const [k, v] of (d.variants ?? []).entries()) {
        const b = variantBlock(v, k);
        if (prev) prev.nextConnection.connect(b.previousConnection);
        else root.getInput('VARIANTS').connection.connect(b.previousConnection);
        prev = b;
      }
    } else {
      root = variantBlock(nodeAt(d.variants ?? [], at.path), 0);
      root.setCollapsed(false);
      root.setDeletable(false);
      root.setMovable(false);
    }
    root.moveBy(16, 16);
    window.pbBlocks.setRoot(ws, root);
    // Variants left loose are kept with the type (parked:), never used; they lie greyed beside it.
    for (const [k, v] of (d.parked ?? []).entries()) variantBlock(v, k);
    window.pbBlocks.placeLoose(ws);
    window.pbBlocks.refreshParked(ws);
    ws.options.readOnly = at.readOnly;
    $('#def-title').textContent = at.path.length ? `Variant ${at.path.at(-1)}` : `Element type ${d.name}`;
    $('#def-where').textContent = at.readOnly
      ? `read only (${d.source})`
      : `editing in: ${at.profile ?? 'the project'}`;
    const parent = $('#def-parent');
    parent.hidden = !at.path.length;
    parent.textContent = at.path.length ? `▸ part of ${[d.name, ...at.path.slice(0, -1)].join(' / ')}` : '';
    $('#def-save').disabled = at.readOnly;
    $('#def-note').textContent = '';
    ownButton(at.readOnly ? opts.own : null);
    markEmpty();
    window.pbReportGui?.();
    return state();
  }
  /** Read only and not this profile's own: one button makes it its own and opens it to edit. */
  function ownButton(own) {
    const b = $('#def-own');
    b.hidden = !own;
    b.textContent = own?.label ?? '';
    b.onclick = own ? () => own.go().catch((err) => status(err.message, true)) : null;
  }
  /** A slot of variants with none in it says so, and how to add one. */
  function markEmpty() {
    for (const b of ws.getAllBlocks(false)) {
      const f = b.getField('NOVAR');
      if (!f) continue;
      const none = !b.getInputTargetBlock('VARIANTS');
      f.setValue(none ? (ws.options.readOnly ? 'none' : 'none yet (right-click: Add a variant)') : '');
    }
  }
  /** A new variant at the end of a block's variants, found by a query of its own. */
  function addVariant(parent) {
    const b = variantBlock({ name: 'new variant', find: '' }, 0);
    b.setCollapsed(false);
    const slot = parent.getInput('VARIANTS').connection;
    let last = slot.targetBlock();
    while (last?.getNextBlock()) last = last.getNextBlock();
    (last ? last.nextConnection : slot).connect(b.previousConnection);
    markEmpty();
    b.select?.();
  }

  /** Any other entry of the registry as its definition block: what it is, its example and its file, read only. */
  function openEntry(e) {
    return inTab(`def:entry:${e.kind}/${e.key}@${e.profile ?? e.from ?? ''}`, `${e.kind} ${e.key}`, () =>
      drawEntry(e),
    );
  }
  function drawEntry(e) {
    at = { entry: e, type: null, path: [], readOnly: true };
    fresh();
    const b = ws.newBlock('pb_defentry');
    b.setFieldValue(e.kind, 'KIND');
    b.setFieldValue(e.key, 'KEY');
    b.setFieldValue(e.about || '(no explanation)', 'ABOUT');
    b.setFieldValue(e.file ? `${e.file} (${e.from})` : e.from, 'WHERE');
    b.setFieldValue(e.mark, 'MARK');
    b.initSvg();
    b.render();
    b.moveBy(16, 16);
    window.pbBlocks.setRoot(ws, b);
    ws.options.readOnly = true;
    $('#def-title').textContent = `${e.kind} ${e.key}`;
    $('#def-where').textContent = `read only here: change it in ${e.file || e.from}`;
    ownButton(null);
    $('#def-parent').hidden = true;
    $('#def-save').disabled = true;
    $('#def-note').textContent = '';
    window.pbReportGui?.();
    return state();
  }

  /**
   * A profile's collection, as a reference to a kind opens it: its root says
   * whose collection it is, one line per kind (a profile) or per entry (a kind); read only, a click
   * on a line opens it.
   */
  function openCollection(n, opts = {}) {
    return inTab(`def:collection:${n.pointer}`, opts.profile ? `${opts.profile} · ${n.name}` : n.name, () =>
      drawCollection(n, opts),
    );
  }
  async function drawCollection(n, opts = {}) {
    const [r] = await call('defs.tree', { at: n.pointer, ...(opts.inherited ? { inherited: true } : {}) });
    const lines = r.nodes.filter((x) => x.kind === 'entry' || x.kind === 'group');
    at = { collection: n, type: null, path: [], readOnly: true, count: lines.length };
    fresh();
    const root = ws.newBlock('pb_collection');
    root.initSvg();
    root.render();
    let prev = null;
    for (const x of lines) {
      const b = ws.newBlock('pb_defline');
      b.setFieldValue(x.kind === 'group' ? 'kind' : x.defKind, 'KIND');
      b.setFieldValue(x.name, 'KEY');
      b.setFieldValue(
        x.kind === 'group'
          ? `${x.counts?.own ?? 0} own, ${x.counts?.overriding ?? 0} overriding, ${x.counts?.inherited ?? 0} inherited`
          : (x.mark ?? ''),
        'MARK',
      );
      b.data = JSON.stringify(x);
      b.initSvg();
      b.render();
      (prev ? prev.nextConnection : root.getInput('BODY').connection).connect(b.previousConnection);
      prev = b;
    }
    root.moveBy(16, 16);
    const whose = opts.profile ?? n.name;
    const label =
      n.kind === 'group'
        ? `${whose} · ${n.name}: ${lines.length} ${lines.length === 1 ? 'entry' : 'entries'}`
        : `Profile ${n.name}: ${lines.length} ${lines.length === 1 ? 'kind' : 'kinds'}`;
    window.pbBlocks.setRoot(ws, root, label);
    ws.options.readOnly = true;
    $('#def-title').textContent = label;
    $('#def-where').textContent = 'read only: click a line to open it';
    ownButton(null);
    $('#def-parent').hidden = true;
    $('#def-save').disabled = true;
    $('#def-note').textContent = '';
    window.pbReportGui?.();
    return state();
  }
  /** Open a line of a collection: a kind as its own collection, an entry as its definition. */
  async function openNode(x) {
    if (x.kind === 'group') return openCollection(x, { profile: at?.collection?.name });
    return window.pbDefs?.openEntry(x);
  }

  async function save() {
    if (!at || at.readOnly) return;
    const d = at.def;
    const top = window.pbBlocks.rootOf(ws);
    // Variant blocks left loose stay with the type, never used (parked:).
    const parked = window.pbBlocks.looseOf(ws).flatMap((t) => {
      const out = [];
      for (let b = t; b; b = b.getNextBlock()) if (b.type === 'pb_variant') out.push(readVariant(b));
      return out;
    });
    let variants = structuredClone(d.variants ?? []);
    let plural = d.plurals?.[0];
    let where = d.settings?.where;
    let aliases = (d.names ?? []).filter((n) => n !== d.name);
    let query = d.own;
    if (!at.path.length) {
      plural = top.getFieldValue('PLURAL').trim() || undefined;
      aliases = top
        .getFieldValue('ALIASES')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      where = top.getFieldValue('WHERE');
      query = top.getFieldValue('QUERY').trim() || undefined;
      variants = chain(top.getInput('VARIANTS'));
    } else {
      const parentPath = at.path.slice(0, -1);
      const list = parentPath.length ? (nodeAt(variants, parentPath).variants ??= []) : variants;
      const k = list.findIndex((v, j) => nameOf(v, j).toLowerCase() === at.path.at(-1).toLowerCase());
      list[k] = readVariant(top);
    }
    try {
      await call('categories.set', {
        name: d.name,
        ...(query ? { query } : {}),
        ...(where && where !== 'here' ? { where } : {}),
        ...(aliases.length ? { aliases } : {}),
        ...(plural ? { plural } : {}),
        ...(variants.length ? { variants } : {}),
        ...(parked.length ? { parked } : {}),
        ...(at.profile && at.profile !== 'the project' ? { profile: at.profile } : {}),
      });
      $('#def-note').textContent = 'Saved: every type still resolves.';
      status(`Saved ${d.name}${at.profile ? ` in ${at.profile}` : ''}`);
      if (current) {
        current.changed = false;
        window.pbTabs.docChanged(current.key);
      }
      await window.pbDefs?.draw();
    } catch (e) {
      // The check refused it: the file is as it was; the blocks keep the edit to fix.
      $('#def-note').textContent = e.message;
      status(e.message, true);
    }
  }
  /** Close the definition showing (its tab). */
  async function close() {
    if (current) await window.pbTabs.close(current.key);
    at = null;
    window.pbReportGui?.();
  }
  async function openRef(ref) {
    const [type, ...path] = ref.split('/').map((x) => x.trim());
    return open(type, { path, profile: at?.profile, readOnly: at?.readOnly });
  }
  $('#def-save').addEventListener('click', () => save());
  $('#def-parent').addEventListener('click', () => {
    if (at) open(at.type, { path: at.path.slice(0, -1), profile: at.profile, readOnly: at.readOnly });
  });
  panel.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      save();
    }
  });
  function state() {
    if (!at) return null;
    const root = window.pbBlocks.rootOf(ws)?.toString() ?? null;
    if (at.collection) return { collection: at.collection.pointer, entries: at.count, readOnly: true, root };
    if (at.entry) return { entry: at.entry.key, kind: at.entry.kind, readOnly: true, root };
    return {
      type: at.type,
      path: at.path,
      profile: at.profile ?? null,
      readOnly: at.readOnly,
      root,
      parked: window.pbBlocks.looseOf(ws).length,
    };
  }
  window.pbDefEditor = { open, openEntry, openCollection, openRef, save, close, state, addVariant };
})();
