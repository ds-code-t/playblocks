/* The single-definition editor (GUI plan W7): an element type opens as one
   Blockly block, its variants nested inside and collapsed to one line each. A variant opens as its
   own editor, its parent named in the header with a link back. A variant may use another
   definition's find rule (a reference, e.g. Dropdown using "dropdown/searchable"); "Open" on that
   variant goes to it. Saving writes through categories.set, which checks every type with its
   references followed (no loop, nothing missing) and takes the change back if the check fails. */
(() => {
  const $ = (s) => document.querySelector(s);
  const call = (op, args) => window.pbApi.call(op, args);
  const status = (m, bad) => window.pbApp?.status(m, bad);
  const panel = document.createElement('section');
  panel.id = 'def-editor';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Definition editor');
  panel.innerHTML = `<header class="def-head"><strong id="def-title"></strong> <span id="def-where" class="muted"></span>
    <button type="button" id="def-parent" hidden></button>
    <span class="spacer"></span><span id="def-note" class="muted" role="status"></span>
    <button type="button" id="def-save">Save</button><button type="button" id="def-close">Close</button></header>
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

  async function open(type, opts = {}) {
    const [d] = await call('categories.show', { name: type });
    at = { type: d.name, path: opts.path ?? [], profile: opts.profile, readOnly: !!opts.readOnly, def: d };
    panel.hidden = false;
    if (!ws)
      ws = window.Blockly.inject('def-ws', {
        theme: window.pbTheme,
        readOnly: false,
        zoom: { controls: true, startScale: 0.9 },
        trashcan: false,
      });
    window.pbSelection?.attach(ws, 'definition');
    ws.clear();
    window.Blockly.svgResize(ws);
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
    window.pbReportGui?.();
    return state();
  }

  /** Any other entry of the registry as its definition block: what it is, its example and its file, read only. */
  function openEntry(e) {
    at = { entry: e, type: null, path: [], readOnly: true };
    panel.hidden = false;
    if (!ws)
      ws = window.Blockly.inject('def-ws', {
        theme: window.pbTheme,
        readOnly: false,
        zoom: { controls: true, startScale: 0.9 },
        trashcan: false,
      });
    window.pbSelection?.attach(ws, 'definition');
    ws.clear();
    window.Blockly.svgResize(ws);
    const b = ws.newBlock('pb_defentry');
    b.setFieldValue(e.kind, 'KIND');
    b.setFieldValue(e.key, 'KEY');
    b.setFieldValue(e.about || '(no explanation)', 'ABOUT');
    b.setFieldValue(e.file ? `${e.file} (${e.from})` : e.from, 'WHERE');
    b.setFieldValue(e.mark, 'MARK');
    b.initSvg();
    b.render();
    b.moveBy(16, 16);
    ws.options.readOnly = true;
    $('#def-title').textContent = `${e.kind} ${e.key}`;
    $('#def-where').textContent = `read only here: change it in ${e.file || e.from}`;
    $('#def-parent').hidden = true;
    $('#def-save').disabled = true;
    $('#def-note').textContent = '';
    window.pbReportGui?.();
    return state();
  }

  async function save() {
    if (!at || at.readOnly) return;
    const d = at.def;
    const top = ws.getTopBlocks(false)[0];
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
        ...(at.profile && at.profile !== 'the project' ? { profile: at.profile } : {}),
      });
      $('#def-note').textContent = 'Saved: every type still resolves.';
      status(`Saved ${d.name}${at.profile ? ` in ${at.profile}` : ''}`);
      await window.pbDefs?.draw();
    } catch (e) {
      // The check refused it: the file is as it was; the blocks keep the edit to fix.
      $('#def-note').textContent = e.message;
      status(e.message, true);
    }
  }
  function close() {
    panel.hidden = true;
    at = null;
    window.pbReportGui?.();
  }
  async function openRef(ref) {
    const [type, ...path] = ref.split('/').map((x) => x.trim());
    return open(type, { path, profile: at?.profile, readOnly: at?.readOnly });
  }
  $('#def-save').addEventListener('click', () => save());
  $('#def-close').addEventListener('click', close);
  $('#def-parent').addEventListener('click', () => {
    if (at) open(at.type, { path: at.path.slice(0, -1), profile: at.profile, readOnly: at.readOnly });
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      save();
    }
  });
  function state() {
    if (at?.entry) return { entry: at.entry.key, kind: at.entry.kind, readOnly: true };
    return at ? { type: at.type, path: at.path, profile: at.profile ?? null, readOnly: at.readOnly } : null;
  }
  window.pbDefEditor = { open, openEntry, openRef, save, close, state };
})();
