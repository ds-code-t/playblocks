/* The single-definition editor: an element type opens as one Blockly block, its variants nested inside
   and collapsed to one line each. A variant opens as its own editor, its parent named in the header
   with a link back. A variant may use another definition's find rule (a reference, e.g. Dropdown using
   "dropdown/searchable"); "Open" on that variant goes to it. Saving writes through categories.set,
   which checks every type with its references followed (no loop, nothing missing) and takes the change
   back if the check fails. Each definition opened is a tab of the main area; its unsaved block edits
   stay with its tab while another one shows. */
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
  const PARTS = () => window.pbBlocks.TYPE_PARTS;
  /** The parts a holder block takes: a value type's, or an element type's (and its variants'). */
  const tableOf = (holder) =>
    holder?.type === 'pb_valuetypedef' ? window.pbBlocks.VALUE_PARTS : window.pbBlocks.TYPE_PARTS;
  const META = () => window.pbBlocks.DEF_META;
  /** Variants as a list, a map's keys becoming their names (a definition may write either). */
  const variantList = (vs) =>
    Array.isArray(vs)
      ? vs
      : vs && typeof vs === 'object'
        ? Object.entries(vs).map(([name, v]) => ({ name, ...v }))
        : [];
  const getPath = (o, key) => key.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  function setPath(o, key, v) {
    const ks = key.split('.');
    let x = o;
    for (const k of ks.slice(0, -1)) x = x[k] ??= {};
    x[ks.at(-1)] = v;
  }
  /** A map part's entry (a state, a word, a verb) under its own key, never split on a dot. */
  function setIn(o, key, k, v) {
    const m = getPath(o, key) ?? {};
    m[k] = v;
    setPath(o, key, m);
  }
  /** The keys in the order the stored definition had them, new ones after. */
  function ordered(out, base) {
    const plain = (x) => x && typeof x === 'object' && !Array.isArray(x);
    const res = {};
    const take = (k) => {
      res[k] = plain(out[k]) && plain(base?.[k]) ? ordered(out[k], base[k]) : out[k];
    };
    for (const k of Object.keys(base ?? {})) if (k in out) take(k);
    for (const k of Object.keys(out)) if (!(k in res)) take(k);
    return res;
  }
  // The query parts: parsed once when drawn (select.parse), each kept as it was written when its
  // blocks are not changed, so an untouched part is saved byte for byte.
  const trees = new Map();
  /** As the runner reads a state's part: a built-in meaning, a query, or else a CSS selector. */
  function treeOf(text, isState) {
    if (window.pbBlocks.operandKind(text)?.kind === 'builtin') return { op: 'operand', src: text };
    if (isState && !window.pbBlocks.looksLikeQuery(text)) return { op: 'operand', src: `css=${text}` };
    return trees.get(text) ?? { op: 'operand', src: text };
  }
  function queriesIn(def, out = new Set()) {
    for (const p of PARTS()) {
      const v = p.kind === 'query' ? getPath(def, p.key) : undefined;
      if (typeof v === 'string' && v.trim()) out.add(v);
      if (p.kind === 'map-query')
        for (const q of Object.values(getPath(def, p.key) ?? {})) if (typeof q === 'string') out.add(q);
      if (p.kind === 'map-member')
        for (const m of Object.values(getPath(def, p.key) ?? {}))
          if (memberOf(p, m).read) out.add(memberOf(p, m).read);
    }
    for (const v of variantList(def.variants)) queriesIn(v, out);
    for (const v of variantList(def.parked)) queriesIn(v, out);
    return out;
  }
  async function prefetch(def) {
    await Promise.all(
      [...queriesIn(def)]
        .filter((t) => !trees.has(t) && !/^builtin:/.test(t))
        .map(async (t) => {
          try {
            const [r] = await call('select.parse', { q: t });
            trees.set(t, r.tree);
          } catch (err) {
            // Not kept: drawn as one test with the text as written, and asked again next time.
            console.warn(`select.parse ${t}: ${err.message}`);
          }
        }),
    );
  }
  function putQuery(part, text, isState) {
    const tree = treeOf(text, isState);
    const q = window.pbBlocks.queryToBlocks(ws, tree);
    part.getInput('Q').connection.connect(q.outputConnection);
    part.data = JSON.stringify({ orig: text, normal: window.pbBlocks.formatQuery(tree) });
  }
  function readQuery(part) {
    const tree = window.pbBlocks.blocksToQuery(part.getInputTargetBlock('Q'));
    if (!tree) return '';
    const text = window.pbBlocks.formatQuery(tree);
    const d = part.data ? JSON.parse(part.data) : {};
    return d.orig !== undefined && d.normal === text ? d.orig : text;
  }
  /** A starter for a new query part: one CSS test to fill in. */
  function starterQuery(part) {
    const q = ws.newBlock('q_op');
    q.setFieldValue('css', 'KIND');
    q.setFieldValue('', 'TEXT');
    q.initSvg();
    q.render();
    part.getInput('Q').connection.connect(q.outputConnection);
  }
  function wayLines(part, text) {
    let prev = null;
    for (const line of String(text ?? '').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const l = ws.newBlock('pb_wayline');
      l.setFieldValue(line.trim(), 'S');
      l.initSvg();
      l.render();
      (prev ? prev.nextConnection : part.getInput('LINES').connection).connect(l.previousConnection);
      prev = l;
    }
  }
  /** The kinds of part that take several entries, each under a key of its own. */
  const KEYED = new Set(['map-query', 'map-choice', 'map-number', 'map-text', 'map-member', 'verb']);
  /** A member as its parts: one written as a text alone says its first (how it is read, or the kind of value it is). */
  const memberOf = (p, m) =>
    typeof m === 'string' ? { [window.pbBlocks.memberPartsOf(p)[0].key]: m } : (m ?? {});
  /** One part block, filled from its stored value (or empty, to fill in, when added). */
  function newPart(p, { value, k, fresh } = {}) {
    const b = ws.newBlock(p.block);
    try {
      if (p.kind === 'text' || p.kind === 'list' || p.kind === 'map-text')
        b.setFieldValue(String(value ?? ''), 'V');
      if (p.kind === 'csv') b.setFieldValue([].concat(value ?? []).join(', '), 'V');
      if (p.kind === 'number' || p.kind === 'map-number')
        b.setFieldValue(Number(value ?? (p.key === 'relations.near' ? 300 : 0)), 'V');
      if ((p.kind === 'choice' || p.kind === 'map-choice') && value !== undefined)
        b.setFieldValue(String(value), 'V');
      if (KEYED.has(p.kind) && k !== undefined) b.setFieldValue(String(k), 'K');
    } catch {}
    b.initSvg();
    b.render();
    if (p.kind === 'query' || p.kind === 'map-query') {
      if (typeof value === 'string' && value.trim()) putQuery(b, value, p.key === 'states');
      else if (fresh) starterQuery(b);
    }
    if (p.kind === 'map-member') {
      const m = memberOf(p, value);
      const drawn = window.pbBlocks.memberPartsOf(p).map((x) => x.key);
      const kept = Object.fromEntries(Object.entries(m).filter(([key]) => !drawn.includes(key)));
      for (const { key } of window.pbBlocks.memberPartsOf(p))
        if (key !== 'read') b.setFieldValue(String(m[key] ?? ''), `M_${key}`);
        else if (m.read) putQuery(b, m.read);
        else if (fresh) starterQuery(b);
      // What a file says of it that has no field stays as it is.
      if (Object.keys(kept).length) b.data = JSON.stringify({ ...JSON.parse(b.data ?? '{}'), kept });
    }
    if (p.kind === 'verb') wayLines(b, fresh ? 'click it' : value);
    return b;
  }
  /** The top keys a holder's parts draw (everything else is kept as it is, shown read only). */
  function drawnKeys(on) {
    const keys = new Set(META());
    for (const p of PARTS()) if (p.on === 'both' || p.on === on) keys.add(p.key.split('.')[0]);
    return keys;
  }
  /** Draw a type's or a variant's parts under it, in the order of the parts list. */
  function drawParts(holder, def, on) {
    const conn = holder.getInput('PARTS').connection;
    let prev = null;
    const put = (b) => {
      (prev ? prev.nextConnection : conn).connect(b.previousConnection);
      prev = b;
    };
    for (const p of PARTS()) {
      if (p.on !== 'both' && p.on !== on) continue;
      const v = getPath(def, p.key);
      if (v === undefined || v === null || v === false || v === '') continue;
      if (p.kind === 'list') for (const x of [].concat(v)) put(newPart(p, { value: x }));
      else if (KEYED.has(p.kind)) for (const [k, x] of Object.entries(v)) put(newPart(p, { k, value: x }));
      else if (p.kind === 'fixed') {
        if (v === p.value) put(newPart(p));
      } else if (p.kind === 'flag') {
        if (v === true) put(newPart(p));
      } else put(newPart(p, { value: v }));
    }
    const drawn = drawnKeys(on);
    for (const [k, v] of Object.entries(def)) {
      if (drawn.has(k)) continue;
      const b = ws.newBlock('pd_kept');
      b.setFieldValue(k, 'K');
      const text = typeof v === 'string' ? v : JSON.stringify(v);
      b.setFieldValue(text.length > 60 ? `${text.slice(0, 57)}…` : text, 'V');
      b.data = JSON.stringify({ key: k, value: v });
      b.initSvg();
      b.render();
      put(b);
    }
  }
  /** Read a type's or a variant's parts back: the stored definition's bookkeeping, then each part. */
  function readParts(holder, base) {
    const table = tableOf(holder);
    const out = {};
    for (const k of META())
      if (!['name', 'variants', 'parked'].includes(k) && base?.[k] !== undefined) out[k] = base[k];
    for (let b = holder.getInputTargetBlock('PARTS'); b; b = b.getNextBlock()) {
      if (b.type === 'pd_kept') {
        const d = JSON.parse(b.data);
        out[d.key] = d.value;
        continue;
      }
      const p = table.find((x) => x.block === b.type);
      if (!p) continue;
      const { key } = p;
      const v = () => String(b.getFieldValue('V') ?? '').trim();
      switch (p.kind) {
        case 'text':
          if (v()) setPath(out, key, v());
          break;
        case 'list':
          if (v()) setPath(out, key, [...(getPath(out, key) ?? []), v()]);
          break;
        case 'csv': {
          const l = v()
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
          if (l.length) setPath(out, key, l);
          break;
        }
        case 'number': {
          const was = getPath(base ?? {}, key);
          const n = Number(b.getFieldValue('V'));
          // A relation's distance is written as text (`near: "300"`), a value type's numbers as numbers.
          setPath(
            out,
            key,
            was !== undefined && Number(was) === n ? was : key.startsWith('relations.') ? String(n) : n,
          );
          break;
        }
        case 'choice':
          setPath(out, key, b.getFieldValue('V'));
          break;
        case 'query': {
          const q = readQuery(b);
          if (q) setPath(out, key, q);
          break;
        }
        case 'map-query': {
          const k = String(b.getFieldValue('K') ?? '').trim();
          const q = readQuery(b);
          if (k && q) setIn(out, key, k, q);
          break;
        }
        case 'map-number': {
          const k = String(b.getFieldValue('K') ?? '').trim();
          if (k) setIn(out, key, k, Number(b.getFieldValue('V')));
          break;
        }
        case 'map-choice':
        case 'map-text': {
          const k = String(b.getFieldValue('K') ?? '').trim();
          if (k) setIn(out, key, k, b.getFieldValue('V'));
          break;
        }
        case 'map-member': {
          const k = String(b.getFieldValue('K') ?? '').trim();
          const m = {};
          for (const part of window.pbBlocks.memberPartsOf(p)) {
            const said =
              part.key === 'read' ? readQuery(b) : String(b.getFieldValue(`M_${part.key}`) ?? '').trim();
            if (said) m[part.key] = said;
          }
          Object.assign(m, b.data ? JSON.parse(b.data).kept : undefined);
          const said = Object.keys(m);
          const first = window.pbBlocks.memberPartsOf(p)[0].key;
          const asMap = typeof (getPath(base ?? {}, key)?.[k] ?? '') === 'object';
          // Its first part alone is written as a text, as a file may say it.
          if (k && said.length) setIn(out, key, k, !asMap && said.join() === first ? m[first] : m);
          break;
        }
        case 'verb': {
          const k = String(b.getFieldValue('K') ?? '').trim();
          const lines = [];
          for (let l = b.getInputTargetBlock('LINES'); l; l = l.getNextBlock())
            if (String(l.getFieldValue('S')).trim()) lines.push(String(l.getFieldValue('S')).trim());
          if (k && lines.length) setIn(out, key, k, lines.join('\n'));
          break;
        }
        case 'fixed':
          setPath(out, key, p.value);
          break;
        case 'flag':
          setPath(out, key, true);
          break;
      }
    }
    return out;
  }
  /** Variants back as the stored definition wrote them: a list, or a map by name. */
  function variantsOut(list, asMap) {
    if (!asMap) return list;
    return Object.fromEntries(
      list.map((v, k) => {
        const { name, ...rest } = v;
        return [name ?? nameOf(v, k), rest];
      }),
    );
  }
  function variantBlock(v, k) {
    const b = ws.newBlock('pb_variant');
    b.setFieldValue(v.name ?? '', 'NAME');
    b.data = JSON.stringify({
      base: v,
      asMap: !!v.variants && !Array.isArray(v.variants),
    });
    b.initSvg();
    b.render();
    drawParts(b, v, 'variant');
    let prev = null;
    for (const [j, sub] of variantList(v.variants).entries()) {
      const c = variantBlock(sub, j);
      (prev ? prev.nextConnection : b.getInput('VARIANTS').connection).connect(c.previousConnection);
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
    const d = b.data ? JSON.parse(b.data) : {};
    const base = d.base ?? {};
    const name = String(b.getFieldValue('NAME') ?? '').trim();
    const subs = chain(b.getInput('VARIANTS'));
    const out = {
      ...(name ? { name } : {}),
      ...readParts(b, base),
      ...(subs.length ? { variants: variantsOut(subs, d.asMap) } : {}),
    };
    return ordered(out, base);
  }
  /** The variant list with the node at path replaced (or read). */
  function nodeAt(variants, path) {
    let vs = variantList(variants);
    let node;
    for (const seg of path) {
      node = vs.find((v, k) => nameOf(v, k).toLowerCase() === seg.toLowerCase());
      if (!node) throw new Error(`no variant ${path.join('/')}`);
      vs = variantList(node.variants);
    }
    return node;
  }
  /** The variant reference a variant block uses (its "uses the find rule of" part), for Open. */
  function refOf(b) {
    for (let p = b.getInputTargetBlock('PARTS'); p; p = p.getNextBlock())
      if (p.type === 'pd_ref') return String(p.getFieldValue('V') ?? '').trim() || null;
    return null;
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
        // The query blocks to drag into a query part (and right-click any of them to wrap it).
        toolbox: window.pbBlocks.QUERY_TOOLBOX,
        trashcan: false,
      });
      window.pbBlocks.watchRoot(ws, { note: (m) => status(m) });
      // A click on an entry of a collection opens it.
      // An edit marks the tab unsaved (its dot).
      ws.addChangeListener((e) => {
        if (e.type === window.Blockly.Events.BLOCK_MOVE) markEmpty();
        // A verb's line is read by the grammar as it is typed (a warning says why not).
        if (
          (e.type === window.Blockly.Events.BLOCK_CHANGE || e.type === window.Blockly.Events.BLOCK_CREATE) &&
          !drawing
        ) {
          const b = ws.getBlockById(e.blockId);
          if (b?.type === 'pb_wayline') checkLine(b);
        }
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
            // The tab says why nothing of it shows, and holds nothing of the one shown before.
            nothing(err.message);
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
  /** A definition that did not open: an empty editor that says why, with nothing to save. */
  function nothing(why) {
    at = null;
    fresh();
    ws.options.readOnly = true;
    ws.getFlyout?.()?.setVisible?.(false);
    for (const id of ['title', 'where']) $(`#def-${id}`).textContent = '';
    $('#def-parent').hidden = true;
    $('#def-save').disabled = true;
    $('#def-note').textContent = why;
    ownButton(null);
    status(why, true);
    window.pbReportGui?.();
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
    const [d] = await call('categories.show', {
      name: type,
      ...(opts.profile ? { profile: opts.profile } : {}),
    });
    const raw = d.definition ?? {};
    // Its name as the person wrote it (the tree and the file), the catalog's key otherwise.
    const shownName = type.toLowerCase() === String(d.name).toLowerCase() ? type : d.name;
    await prefetch(raw);
    fresh();
    at = {
      type: d.name,
      path: opts.path ?? [],
      profile: opts.profile,
      readOnly: !!opts.readOnly,
      def: d,
      raw,
    };
    let root;
    if (!at.path.length) {
      root = ws.newBlock('pb_typedef');
      root.setFieldValue(shownName, 'NAME');
      root.setFieldValue(
        raw.copied ? `  copied from ${raw.copied.from}, PlayBlocks ${raw.copied.version}` : `  ${d.source}`,
        'META',
      );
      root.data = JSON.stringify({ asMap: !!raw.variants && !Array.isArray(raw.variants) });
      root.initSvg();
      root.render();
      drawParts(root, raw, 'type');
      let prev = null;
      for (const [k, v] of variantList(raw.variants).entries()) {
        const b = variantBlock(v, k);
        (prev ? prev.nextConnection : root.getInput('VARIANTS').connection).connect(b.previousConnection);
        prev = b;
      }
    } else {
      root = variantBlock(nodeAt(raw.variants, at.path), 0);
      root.setCollapsed(false);
      root.setDeletable(false);
      root.setMovable(false);
    }
    root.moveBy(16, 16);
    window.pbBlocks.setRoot(ws, root);
    // Variants left loose are kept with the type (parked:), never used; they lie greyed beside it.
    for (const [k, v] of variantList(raw.parked).entries()) variantBlock(v, k);
    window.pbBlocks.placeLoose(ws);
    window.pbBlocks.refreshParked(ws);
    window.pbQueryParts.keepAll(ws);
    ws.options.readOnly = at.readOnly;
    ws.getFlyout?.()?.setVisible?.(true);
    $('#def-title').textContent = at.path.length ? `Variant ${at.path.at(-1)}` : `Element type ${shownName}`;
    $('#def-where').textContent = at.readOnly
      ? `read only (${d.source})`
      : `editing in: ${at.profile ?? 'the project'}`;
    const parent = $('#def-parent');
    parent.hidden = !at.path.length;
    parent.textContent = at.path.length ? `▸ part of ${[d.name, ...at.path.slice(0, -1)].join(' / ')}` : '';
    $('#def-save').disabled = at.readOnly;
    // One that is refused opens as it is written, to be mended here.
    $('#def-note').textContent = d.refused ?? '';
    if (d.refused) status(d.refused, true);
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
    const b = variantBlock({ name: 'new variant' }, 0);
    b.setCollapsed(false);
    const p = PARTS().find((x) => x.id === 'find');
    const f = newPart(p, { fresh: true });
    b.getInput('PARTS').connection.connect(f.previousConnection);
    const slot = parent.getInput('VARIANTS').connection;
    let last = slot.targetBlock();
    while (last?.getNextBlock()) last = last.getNextBlock();
    (last ? last.nextConnection : slot).connect(b.previousConnection);
    markEmpty();
    b.select?.();
  }
  /** The parts a type or a variant may still take: one of each, and as many as wanted of a list or map. */
  function partsFor(holder) {
    const on =
      holder.type === 'pb_typedef' ? 'type' : holder.type === 'pb_valuetypedef' ? 'value' : 'variant';
    const have = new Set();
    for (let b = holder.getInputTargetBlock('PARTS'); b; b = b.getNextBlock()) have.add(b.type);
    return tableOf(holder).filter(
      (p) =>
        (p.on === 'both' || p.on === on) && (p.kind === 'list' || KEYED.has(p.kind) || !have.has(p.block)),
    );
  }
  /** Right-click › Add a part…: the parts it may still take, as a menu where the right-click was. */
  function addPart(holder) {
    const items = partsFor(holder).map((p) => [
      p.menu ?? `${p.label}${p.after && p.kind !== 'map-choice' ? ` … ${p.after}` : ''}`,
      () => {
        const b = newPart(p, { fresh: true });
        const slot = holder.getInput('PARTS').connection;
        let last = slot.targetBlock();
        while (last?.getNextBlock()) last = last.getNextBlock();
        (last ? last.nextConnection : slot).connect(b.previousConnection);
        window.pbQueryParts.keepAll(ws);
        b.select?.();
      },
    ]);
    // After Blockly's own menu has closed (its click would close this one at once).
    const at = lastMenu ?? new MouseEvent('contextmenu', { clientX: 300, clientY: 200 });
    setTimeout(() => window.pbInline.menu(at, items), 0);
  }
  /** A verb part's right-click › Add a line. */
  function addLine(verb) {
    const l = ws.newBlock('pb_wayline');
    l.setFieldValue('click it', 'S');
    l.initSvg();
    l.render();
    const slot = verb.getInput('LINES').connection;
    let last = slot.targetBlock();
    while (last?.getNextBlock()) last = last.getNextBlock();
    (last ? last.nextConnection : slot).connect(l.previousConnection);
    l.select?.();
  }
  // Where the last right-click on the editor was: Add a part… opens its menu there.
  let lastMenu = null;
  panel.addEventListener('contextmenu', (e) => (lastMenu = e), true);
  /** Each line of a verb done the type's way is read by the grammar as it is typed: a warning says why not. */
  const lineChecks = new Map();
  function checkLine(b) {
    clearTimeout(lineChecks.get(b.id));
    lineChecks.set(
      b.id,
      setTimeout(async () => {
        const line = String(b.getFieldValue('S') ?? '').trim();
        if (!line || /^(usual|do the usual|off)$/i.test(line) || /^run\s+\S+$/i.test(line))
          return b.setWarningText?.(null);
        const [r] = await call('sentence.read', { lines: [line] }).catch((err) => [err]);
        b.setWarningText?.(r.ok ? null : `The grammar does not read this line: ${r.message}`);
      }, 300),
    );
  }
  /** The definition the blocks say, as Save writes it (the whole type). */
  function definition() {
    if (!at?.raw) return null;
    const raw = at.raw;
    const top = window.pbBlocks.rootOf(ws);
    let def;
    if (!at.path.length) {
      const rd = top.data ? JSON.parse(top.data) : {};
      const vs = chain(top.getInput('VARIANTS'));
      def = { ...readParts(top, raw), ...(vs.length ? { variants: variantsOut(vs, rd.asMap) } : {}) };
    } else {
      def = structuredClone(raw);
      const parentPath = at.path.slice(0, -1);
      const host = parentPath.length ? nodeAt(def.variants, parentPath) : def;
      const asMap = host.variants && !Array.isArray(host.variants);
      const list = variantList(host.variants);
      const k = list.findIndex((v, j) => nameOf(v, j).toLowerCase() === at.path.at(-1).toLowerCase());
      list[k] = readVariant(top);
      host.variants = variantsOut(list, asMap);
    }
    // Variant blocks left loose stay with the type, never used (parked:).
    const parked = window.pbBlocks.looseOf(ws).flatMap((t) => {
      const out = [];
      for (let b = t; b; b = b.getNextBlock()) if (b.type === 'pb_variant') out.push(readVariant(b));
      return out;
    });
    if (parked.length) def.parked = parked;
    else delete def.parked;
    return ordered(def, raw);
  }

  // ---- a value type in its tab ----
  /** A value type's parts written only in code, by name: listed read only on its block (VALUE_CODE_PARTS). */
  const CODE_PARTS_ = () => window.pbBlocks.VALUE_CODE_PARTS ?? {};
  /** A value type (or a new one, `newOf` its parent) in its tab. */
  function openValueType(name, opts = {}) {
    const key = `def:valuetype:${name ?? `new ${Date.now()}`}${opts.profile ? `@${opts.profile}` : ''}`;
    return inTab(key, name ?? 'New value type', () => drawValueType(name, opts));
  }
  async function drawValueType(name, opts = {}) {
    const list = await call('valuetypes.list', opts.profile ? { profile: opts.profile } : {});
    const found = name ? list.find((x) => x.name === name) : undefined;
    if (name && !found) throw new Error(`no value type "${name}"`);
    const parent = opts.newOf ? list.find((x) => x.name === opts.newOf) : undefined;
    const d = found ?? {
      name: '',
      writings: opts.writings ?? parent?.writings ?? [],
      ...(opts.newOf ? { of: opts.newOf } : {}),
    };
    const builtIn = d.from === 'PlayBlocks';
    fresh();
    at = {
      valueType: d.name || '(new)',
      isNew: !found,
      profile: opts.profile,
      readOnly: builtIn || !!opts.readOnly,
      vt: d,
      raw: d,
      path: [],
    };
    const root = ws.newBlock('pb_valuetypedef');
    root.setFieldValue(d.name, 'NAME');
    root.setFieldValue(found ? `  ${builtIn ? 'built in' : `in ${d.from}`}` : '  new', 'META');
    const code = (d.code ?? []).map((k) => CODE_PARTS_()[k] ?? k);
    root.setFieldValue(code.length ? `in code (${d.from}): ${code.join(', ')}` : '', 'CODE');
    root.initSvg();
    root.render();
    if (found) root.getField('NAME').setEnabled?.(false);
    const conn = root.getInput('PARTS').connection;
    let prev = null;
    const put = (b) => {
      (prev ? prev.nextConnection : conn).connect(b.previousConnection);
      prev = b;
    };
    for (const p of window.pbBlocks.VALUE_PARTS) {
      const v = getPath(d, p.key);
      if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue;
      if (KEYED.has(p.kind)) for (const [k, x] of Object.entries(v)) put(newPart(p, { k, value: x }));
      else for (const x of p.kind === 'list' ? [].concat(v) : [v]) put(newPart(p, { value: x }));
    }
    if (!found && !d.writings.length) {
      const b = newPart(
        window.pbBlocks.VALUE_PARTS.find((p) => p.key === 'writings'),
        { value: '' },
      );
      (prev ? prev.nextConnection : conn).connect(b.previousConnection);
    }
    root.moveBy(16, 16);
    window.pbBlocks.setRoot(ws, root);
    ws.options.readOnly = at.readOnly;
    // A value type has no query parts: the query blocks' flyout is put away.
    ws.getFlyout?.()?.setVisible?.(false);
    $('#def-title').textContent = found ? `Value type ${d.name}` : 'New value type';
    $('#def-where').textContent = at.readOnly
      ? 'read only (built in)'
      : `editing in: ${opts.profile ?? 'the project'}`;
    $('#def-parent').hidden = true;
    $('#def-save').disabled = at.readOnly;
    $('#def-note').textContent = '';
    // A built-in value type is changed by a variant of it, under a name of its own.
    ownButton(
      builtIn
        ? {
            label: 'Make a variant of it',
            go: () => openValueType(null, { newOf: d.name, profile: opts.profile }),
          }
        : null,
    );
    window.pbReportGui?.();
    return state();
  }
  async function saveValueType() {
    const root = window.pbBlocks.rootOf(ws);
    const v = readParts(root, at.vt);
    const name = String(root.getFieldValue('NAME') ?? '').trim();
    try {
      if (!name) throw new Error('A value type needs a name (lowercase, words joined by dashes)');
      // Every part the program's table names, as it stands on the block.
      const parts = Object.fromEntries(
        window.pbBlocks.VALUE_PARTS.map((p) => p.key.split('.')[0]).flatMap((k) => {
          const x = v[k];
          return x === undefined || x === '' || (Array.isArray(x) && !x.length) ? [] : [[k, x]];
        }),
      );
      await call('valuetypes.save', {
        name,
        ...parts,
        ...(at.profile && at.profile !== 'the project' ? { profile: at.profile } : {}),
      });
      $('#def-note').textContent = 'Saved: it does what every example says.';
      status(`Saved the value type ${name}`);
      at.vt = { ...at.vt, ...v, name };
      at.valueType = name;
      root.getField('NAME').setEnabled?.(false);
      if (current) {
        current.changed = false;
        window.pbTabs.docChanged(current.key);
      }
      await window.pbDefs?.draw();
    } catch (e) {
      $('#def-note').textContent = e.message;
      status(e.message, true);
    }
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
    ws.getFlyout?.()?.setVisible?.(false);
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
    ws.getFlyout?.()?.setVisible?.(false);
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
    if (at.valueType) return saveValueType();
    const d = at.def;
    try {
      await call('categories.set', {
        name: d.name,
        definition: definition(),
        ...(at.profile && at.profile !== 'the project' ? { profile: at.profile } : {}),
      });
      $('#def-note').textContent = 'Saved: every type still resolves, every verb line reads.';
      status(`Saved ${d.name}${at.profile ? ` in ${at.profile}` : ''}`);
      if (current) {
        current.changed = false;
        window.pbTabs.docChanged(current.key);
      }
      // What was saved is what is stored now: untouched parts compare against it next time.
      at.raw = definition();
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
    const top = window.pbBlocks.rootOf(ws);
    const parts = [];
    for (let b = top?.getInputTargetBlock('PARTS'); b; b = b.getNextBlock())
      parts.push(b.type.replace(/^p[dv]_/, ''));
    if (at.valueType)
      return { valueType: at.valueType, profile: at.profile ?? null, readOnly: at.readOnly, root, parts };
    return {
      type: at.type,
      path: at.path,
      profile: at.profile ?? null,
      readOnly: at.readOnly,
      root,
      parts,
      parked: window.pbBlocks.looseOf(ws).length,
    };
  }
  window.pbDefEditor = {
    open,
    openValueType,
    openEntry,
    openCollection,
    openRef,
    save,
    close,
    state,
    definition,
    addVariant,
    addPart,
    addLine,
    refOf,
  };
})();
