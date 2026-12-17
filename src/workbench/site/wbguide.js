/* The page's collaboration tools inside the Workbench window (GUI plan W12, 9.5). The same kinds
   and catalogue as on a page (guide.place, guide.clear, guide.list, ask, point), aimed by a `wb:`
   target:
     wb:block:<text or #n>   a block, as wb.select names it      wb:selection  the selected block
     wb:defs:… wb:data:… wb:file:…  an Explorer or Definitions row      wb:control:<command id>
   The Workbench is PlayBlocks' own UI, so a mark styles the real element (Dan, 2026-12-14): a class
   and data-pb-mark / data-pb-word on the block's SVG root, the row or the button, with its word shown
   inside that element. An overlay is used only where it works better: an arrow (it spans two places),
   a spotlight (it dims the rest of the window) and a checklist (it has no element). Every mark carries
   a word as well as a colour, shows in wb.state (marks) and wb.snap (data-pb-mark), never changes the
   test, is never saved, and guide.clear removes it cleanly. A target that is hidden (a collapsed
   panel, a closed tab) is reported as a page placement reports a lost one. */
(() => {
  const SVGNS = 'http://www.w3.org/2000/svg';
  const layer = document.createElement('div');
  layer.id = 'wb-guide';
  layer.setAttribute('aria-live', 'polite');
  document.body.append(layer);
  /** The marks: { id, kind, target?, text?, n?, items?, word, el?, overlay, word$?, tagged? } */
  let placed = [];
  let seq = 0;
  // The kinds drawn as an overlay; every other kind styles its element.
  const OVERLAY = new Set(['arrow', 'spotlight', 'checklist']);
  const WORDS = {
    highlight: 'Look',
    border: 'Here',
    label: 'Note',
    arrow: 'This',
    spotlight: 'Focus',
    magnifier: 'Zoom',
    badge: 'Step',
    comment: 'Note',
    checklist: 'Checklist',
    cursor: 'Click',
  };
  // wb.mark styles: each a class in shell.css and a word, restyled there.
  const STYLES = { highlight: 'Look', point: 'Here', warn: 'Check', done: 'Done' };
  const wordOf = (it) =>
    it.kind === 'badge'
      ? String(it.n ?? 1)
      : it.text && it.kind !== 'comment'
        ? it.text
        : (WORDS[it.kind] ?? it.kind);

  /**
   * The element a name gives: a wb.snap part name `<kind>:<id>` (block:<id>, row:<path>, tab:<file>,
   * view:<id>, emode:<mode>, menu:<name>, menuitem:<command>, button:<command>, message:<id>,
   * panel:<id>, …: the data-pb tags wb.snap lists), or a `wb:` target (below).
   */
  async function elementOf(target, reveal = false) {
    const name = String(target);
    if (!name.startsWith('wb:')) {
      // A row not drawn yet (its parents closed): with reveal, the Explorer opens it first.
      if (reveal && name.startsWith('row:')) {
        try {
          return { el: partNamed(name) };
        } catch {
          await revealRow(name.slice(4));
        }
      }
      return { el: partNamed(name) };
    }
    const t = name.replace(/^wb:/, '');
    const [kind, ...rest] = t.split(':');
    const arg = rest.join(':');
    if (kind === 'block' || kind === 'selection') {
      const ed = window.pbSelection?.editors.get('canvas');
      const b =
        kind === 'selection'
          ? (ed?.ws.getBlockById(ed.sel.state().ids[0] ?? '') ?? window.Blockly?.getSelected?.())
          : window.pbFindBlock(arg);
      if (!b) throw new Error('nothing is selected');
      return { el: b.getSvgRoot() };
    }
    if (kind === 'defs' || kind === 'data' || kind === 'file') {
      // The Explorer shows the row (its mode, its parents open) and focuses it.
      await window.pbExplorer.drive({ reveal: `${kind}:${arg}` });
      const path = JSON.stringify(arg.split('/').filter(Boolean));
      // A data key past its file shows in the data editor; a definition in the profile's tree.
      const rows = [
        ...document.querySelectorAll(
          '#explorer [role=treeitem], #profile-editor [role=option], #data-tree [role=treeitem]',
        ),
      ].filter((r) => r.dataset.path === path);
      const el = rows.find((r) => seen(r).visible) ?? rows[0];
      if (!el) throw new Error(`no ${kind} row ${arg}`);
      return { el };
    }
    if (kind === 'dashboard') {
      // The dashboard and ledger pages (the Dashboard panel's frame): an element by its words, a
      // link, button, heading, cell or row whose text is the target's (else holds it).
      const frame = document.querySelector('#dash-frame');
      const doc = frame?.contentDocument;
      if (!doc || frame.closest('[hidden]'))
        throw new Error('the Dashboard is not open (wb.dashboard opens it)');
      markStyles(doc);
      const norm = (s) =>
        String(s ?? '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
      const want = norm(arg);
      const all = [
        ...doc.querySelectorAll('a, button, h1, h2, h3, h4, th, td, li, [role=row], label, summary'),
      ];
      const el =
        all.find((x) => norm(x.textContent) === want) ?? all.find((x) => norm(x.textContent).includes(want));
      if (!el) throw new Error(`nothing on the dashboard reads "${arg}"`);
      return { el };
    }
    if (kind === 'control') {
      const c = window.pbCommands?.find((x) => x.id === arg);
      const el = c?.click
        ? document.querySelector(c.click)
        : document.querySelector(`[data-command="${arg}"]`);
      if (!el) throw new Error(`no control ${arg}`);
      return { el };
    }
    throw new Error(
      `a Workbench target is wb:block:…, wb:selection, wb:defs:…, wb:data:…, wb:file:…, wb:control:… or wb:dashboard:…, not ${target}`,
    );
  }

  /**
   * Open the Explorer at a row given by its path (row:users/admin, row:data:users/admin, or the
   * JSON path wb.snap names): its mode is shown and its parents opened. A path without a mode is
   * tried in the mode showing, then Data, Files and Definitions; the mode showing comes back when
   * none has it.
   */
  async function revealRow(id) {
    const path = id.startsWith('[') ? JSON.parse(id).join('/') : id;
    const tries = /^(data|files?|defs|definitions):/.test(path)
      ? [path]
      : [path, `data:${path}`, `files:${path}`, `defs:${path}`];
    const was = window.pbExplorer?.state?.().mode;
    for (const t of tries) {
      try {
        await window.pbExplorer.drive({ reveal: t });
        return true;
      } catch {}
    }
    if (was) await window.pbExplorer.drive({ mode: was }).catch(() => {});
    return false;
  }

  const q = (v) => String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  function partNamed(name) {
    const i = name.indexOf(':');
    if (i < 1)
      throw new Error(`a component is named <kind>:<id> (as wb.snap lists them) or wb:…, not "${name}"`);
    const kind = name.slice(0, i);
    const id = name.slice(i + 1);
    const b = blockNamed(kind, id);
    if (b !== undefined) return b;
    window.pbSurfaceSnap?.stamp();
    const ids = [id];
    // A row's id is its path: row:a/b and row:data:a/b also find ["a","b"].
    if (kind === 'row' && !id.startsWith('[')) {
      const bare = id.replace(/^(data|files?|defs|definitions):/, '');
      ids.push(bare, JSON.stringify(bare.split('/').filter(Boolean)));
    }
    const all = ids.flatMap((x) => [
      ...document.querySelectorAll(`[data-pb="${q(kind)}"][data-pb-id="${q(x)}"]`),
    ]);
    // The one showing, else the first (its error then says it is not showing).
    const el = all.find((x) => seen(x).visible) ?? all[0];
    if (!el) throw new Error(`no ${kind} named "${id}" (wb.snap --deep lists every name)`);
    return el;
  }

  /**
   * Every block can be marked: block:<id> (any block, the master block,
   * pills and query parts too; block:#3 or block:<text> as wb.select names one), with @<editor> or
   * defs-block:<id> for the definition editor, pill:<id> and position:<id> as wb.snap names them,
   * and palette:<type>, a built-in block in the toolbox (its category opens). Undefined: not a block.
   */
  function blockNamed(kind, id) {
    if (kind === 'palette') return paletteBlock(id);
    if (!['block', 'pill', 'position', 'defs-block'].includes(kind)) return undefined;
    const eds = window.pbSelection?.editors;
    // `@<editor>` names an editor only when one has that name: a Blockly id may hold an @ itself.
    const at = id.lastIndexOf('@');
    const named = at >= 0 && eds?.has(id.slice(at + 1));
    const bid = named ? id.slice(0, at) : id;
    let editor = named ? id.slice(at + 1) : undefined;
    if (kind === 'defs-block') editor = 'definition';
    const spaces = editor
      ? [eds?.get(editor)?.ws].filter(Boolean)
      : [...(eds?.values() ?? [])].map((e) => e.ws);
    if (!spaces.length) throw new Error(`no ${editor} editor is open (wb.open defs:… opens one)`);
    for (const ws of spaces) {
      const b = ws.getBlockById?.(bid);
      if (b) return b.getSvgRoot();
    }
    // block:#3 or block:<text>, as wb.select names a block.
    if (kind === 'block' || kind === 'defs-block') {
      const b = window.pbFindBlock(bid, spaces[0]);
      return b.getSvgRoot();
    }
    throw new Error(`no ${kind} ${bid}${editor ? ` in the ${editor} editor` : ''}`);
  }
  /** A built-in block in the profile's tree, its branch opened so the person can drag it in. */
  function paletteBlock(type) {
    const known = (window.pbBlockCatalog?.blocks ?? []).map((b) => b.type);
    if (!known.includes(type))
      throw new Error(
        `no built-in block ${type}${known.length ? ` (${known.slice(0, 40).join(', ')})` : ''}`,
      );
    // Its branch opens in the tree; a folded panel stays folded (a mark with --reveal opens it).
    const el = window.pbProfiles?.revealBlock(type);
    if (!el) throw new Error(`the profile's tree did not show ${type}`);
    el.setAttribute('data-pb', 'palette');
    el.setAttribute('data-pb-id', type);
    return el;
  }
  /** The names wb.mark takes for what shows now (wb.state lists them as markable). */
  function names(max = 300) {
    window.pbSurfaceSnap?.stamp();
    const out = [];
    for (const el of document.querySelectorAll('[data-pb][data-pb-id]')) {
      if (out.length >= max) break;
      const k = el.getAttribute('data-pb');
      if (k === 'placement' || k === 'field') continue;
      if (!seen(el).visible) continue;
      // Block ids are unique across editors: block:<id> finds one in any editor.
      out.push(`${k}:${el.getAttribute('data-pb-id')}`);
    }
    return out;
  }

  /** Whether a person can see the element now, and if not why (as the page overlay reports it). */
  function seen(el) {
    if (!el?.isConnected) return { visible: false, why: 'gone' };
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return { visible: false, why: 'hidden (its panel or tab is closed)' };
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth)
      return { visible: false, why: 'out of view' };
    return { visible: true };
  }

  /** The marks' look, copied once into a page inside a frame (the dashboard), where it is drawn. */
  function markStyles(doc) {
    if (doc.getElementById('pb-mark-styles')) return;
    const rules = [];
    for (const sheet of document.styleSheets) {
      let list;
      try {
        list = sheet.cssRules;
      } catch {
        continue;
      }
      for (const r of list) if (/pb-mark|wbg-/.test(r.cssText)) rules.push(r.cssText);
    }
    const st = doc.createElement('style');
    st.id = 'pb-mark-styles';
    st.textContent = rules.join('\n');
    doc.head.append(st);
  }
  // ---- marks on the real element ----
  function markElement(p) {
    const el = p.el;
    el.classList.add('pb-mark', p.cls);
    el.setAttribute('data-pb-mark', p.style ?? p.kind);
    el.setAttribute('data-pb-word', p.word);
    el.setAttribute('data-pb-mark-id', p.id);
    // An element wb.snap does not list yet (a toolbar button) is tagged while it carries the mark.
    if (!el.hasAttribute('data-pb')) {
      el.setAttribute('data-pb', 'mark');
      p.tagged = true;
    }
    // The word (and a comment's text) shows inside the element: SVG text on a block, a span elsewhere.
    const words = (p.kind === 'comment' || p.style) && p.text ? `${p.word}: ${p.text}` : p.word;
    const own = el.ownerDocument;
    const w =
      el instanceof own.defaultView.SVGElement
        ? own.createElementNS(SVGNS, 'text')
        : own.createElement('span');
    w.setAttribute('class', `pb-mark-word ${p.cls}`);
    if (el instanceof own.defaultView.SVGElement) {
      w.setAttribute('x', '4');
      w.setAttribute('y', '-6');
    }
    w.textContent = words;
    el.append(w);
    p.word$ = w;
  }
  function unstyle(p) {
    const el = p.el;
    p.word$?.remove();
    if (!el) return;
    // Another mark still on the element keeps it marked.
    const other = placed.find((q) => q !== p && q.el === el && !q.overlay);
    el.classList.remove(p.cls);
    if (other) {
      el.classList.add(other.cls);
      el.setAttribute('data-pb-mark', other.style ?? other.kind);
      el.setAttribute('data-pb-word', other.word);
      el.setAttribute('data-pb-mark-id', other.id);
      if (p.tagged) other.tagged = true;
      return;
    }
    el.classList.remove('pb-mark');
    for (const a of ['data-pb-mark', 'data-pb-word', 'data-pb-mark-id']) el.removeAttribute(a);
    if (p.tagged) el.removeAttribute('data-pb');
  }

  // ---- the overlay (arrow, spotlight, checklist) ----
  function draw() {
    layer.innerHTML = '';
    for (const p of placed) {
      // A block Blockly re-rendered may drop the word: put it back.
      if (!p.overlay && p.word$ && p.el?.isConnected && !p.word$.isConnected) p.el.append(p.word$);
      if (!p.overlay) continue;
      const box = document.createElement('div');
      box.className = `wbg wbg-${p.kind}`;
      box.dataset.pb = 'placement';
      box.dataset.pbId = p.id;
      box.dataset.pbType = p.kind;
      box.dataset.pbMark = p.kind;
      box.dataset.pbWord = p.word;
      if (p.target) box.dataset.pbValue = p.target;
      if (p.kind === 'checklist') {
        const h = document.createElement('strong');
        h.textContent = p.text ?? p.word;
        box.append(h);
        for (const it of p.items ?? []) {
          const l = document.createElement('label');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          l.append(cb, ` ${it}`);
          box.append(l);
        }
        layer.append(box);
        continue;
      }
      const r = p.el?.isConnected ? p.el.getBoundingClientRect() : null;
      if (!r || (!r.width && !r.height)) {
        // Its target is hidden (a collapsed panel, a closed tab): not drawn; guide.list says why.
        box.hidden = true;
        layer.append(box);
        continue;
      }
      if (p.kind === 'spotlight') {
        Object.assign(box.style, {
          left: `${r.left - 6}px`,
          top: `${r.top - 6}px`,
          width: `${r.width + 12}px`,
          height: `${r.height + 12}px`,
        });
      } else {
        // An arrow from the Chat panel (where the agent speaks) to its target.
        const from = document.getElementById('chat-panel')?.getBoundingClientRect();
        const x0 = from?.width ? from.left : innerWidth - 40;
        const y0 = from?.width ? from.top + 20 : 40;
        const x1 = r.left + r.width / 2;
        const y1 = r.top + r.height / 2;
        Object.assign(box.style, {
          left: `${x0}px`,
          top: `${y0}px`,
          width: `${Math.max(0, Math.hypot(x1 - x0, y1 - y0) - 8)}px`,
          transform: `rotate(${Math.atan2(y1 - y0, x1 - x0)}rad)`,
        });
      }
      const w = document.createElement('span');
      w.className = 'pb-mark-word';
      w.textContent = p.text ? `${p.word}: ${p.text}` : p.word;
      box.append(w);
      layer.append(box);
    }
  }
  let raf = 0;
  const redraw = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
  };
  addEventListener('resize', redraw);
  addEventListener('scroll', redraw, true);
  window.pbWorkspace?.addChangeListener?.(() => {
    if (placed.length) redraw();
  });
  window.pbShell?.onChange?.(redraw);

  function drop(p) {
    placed = placed.filter((q) => q !== p);
    if (!p.overlay) unstyle(p);
  }
  async function place(items, replace) {
    if (replace) clear();
    const out = [];
    const miss = [];
    for (const [i, it] of items.entries()) {
      const p = {
        id: `wp${++seq}`,
        kind: it.kind,
        target: it.target,
        text: it.text,
        n: it.n,
        items: it.items,
        word: wordOf(it),
        cls: `wbg-${it.kind}`,
        overlay: OVERLAY.has(it.kind) || !it.target,
      };
      if (it.target) {
        try {
          p.el = (await elementOf(it.target)).el;
        } catch (err) {
          miss.push({ i, target: it.target, code: 'E_NOT_FOUND', msg: err.message });
          continue;
        }
      }
      placed.push(p);
      if (!p.overlay) markElement(p);
      out.push(p);
    }
    draw();
    return { placed: out.map(view), ...(miss.length ? { miss } : {}) };
  }
  const view = (p) => ({
    id: p.id,
    ...(p.style ? { style: p.style, ...(p.text ? { note: p.text } : {}) } : { kind: p.kind }),
    word: p.word,
    ...(p.target ? { target: p.target } : {}),
    in: 'workbench',
    on: p.overlay ? 'overlay' : 'element',
    ...(p.el && !p.el.isConnected ? { lost: true } : p.el ? seen(p.el) : { visible: true }),
  });
  const list = () => placed.map(view);
  /** guide.clear: every guide placement (wb.mark's marks stay until wb.unmark). */
  function clear() {
    for (const p of placed.filter((x) => !x.style)) drop(p);
    draw();
    return { cleared: true };
  }

  // ---- wb.mark / wb.unmark: a style on a named component, with an optional note in it ----
  let mseq = 0;
  async function mark(e) {
    const style = e.style ?? 'highlight';
    if (!STYLES[style]) throw new Error(`no mark style ${style} (${Object.keys(STYLES).join(', ')})`);
    const { el } = await elementOf(e.target, !!e.reveal);
    let s = seen(el);
    if (!s.visible && e.reveal) {
      revealEl(el);
      s = seen(el);
    }
    if (!s.visible)
      throw new Error(
        `${e.target} is not showing (${s.why}): wb.mark --reveal shows it first, or open it yourself (wb.layout for a collapsed panel, wb.explorer --reveal for a row, wb.select for a block)`,
      );
    const id = e.id || `m${++mseq}`;
    for (const old of placed.filter((x) => x.id === id)) drop(old);
    const p = {
      id,
      style,
      cls: `pb-mark-${style}`,
      kind: 'mark',
      target: e.target,
      text: e.note,
      word: STYLES[style],
      el,
      overlay: false,
    };
    placed.push(p);
    markElement(p);
    return view(p);
  }
  function unmark(e) {
    const hit = e.all ? placed.filter((x) => x.style) : placed.filter((x) => x.style && x.id === e.id);
    if (!e.all && !hit.length)
      throw new Error(
        `no mark ${e.id} (marks: ${
          placed
            .filter((x) => x.style)
            .map((x) => x.id)
            .join(', ') || 'none'
        })`,
      );
    for (const p of hit) drop(p);
    draw();
    return { unmarked: hit.map((p) => p.id) };
  }
  /** Show a component a person cannot see: open its panel, tab or menu, bring it into view. */
  function revealEl(el) {
    window.pbShell?.reveal(el);
    const id = el.getAttribute?.('data-pb') === 'block' ? el.getAttribute('data-pb-id') : null;
    const ws = id && window.pbWorkspace;
    if (ws?.getBlockById(id)) ws.centerOnBlock(id);
    else el.scrollIntoView?.({ block: 'nearest' });
  }

  /** A question card in the element's own place (the question stays in Chat too). */
  async function card(e) {
    const { el } = await elementOf(e.near);
    for (const p of placed.filter((q) => q.id === `card-${e.qid}`)) drop(p);
    const p = {
      id: `card-${e.qid}`,
      kind: 'comment',
      cls: 'wbg-comment',
      target: e.near,
      text: e.text,
      word: 'Question',
      el,
      overlay: false,
    };
    placed.push(p);
    markElement(p);
    p.word$.classList.add('pb-mark-card');
    // On a block the choices are answered in Chat; on a row or a control they are buttons in the card.
    if (!(el instanceof SVGElement))
      for (const c of e.choices ?? []) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = c;
        b.dataset.qid = e.qid;
        b.dataset.answer = c;
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          window.pbApi.call('chat.answer', { qid: e.qid, value: c }).then(() => drop(p));
        });
        p.word$.append(b);
      }
    return { card: e.qid, near: e.near, ...seen(el) };
  }
  /** The card goes when its question is answered, here or in Chat. */
  function answered(qid) {
    const q = placed.find((x) => x.id === `card-${qid}`);
    if (q) drop(q);
  }

  /** The person points at a block, row or control: its Workbench target comes back. */
  function point(prompt) {
    return new Promise((resolve) => {
      document.body.classList.add('wbg-pointing');
      const st = document.getElementById('status');
      if (prompt && st) st.textContent = prompt;
      const pick = (ev) => {
        const out = targetOf(ev.target);
        if (!out) return;
        ev.preventDefault();
        ev.stopPropagation();
        document.removeEventListener('click', pick, true);
        document.body.classList.remove('wbg-pointing');
        resolve(out);
      };
      document.addEventListener('click', pick, true);
    });
  }
  /** The `wb:` target of what was clicked: a block, an Explorer row or a control, else nothing. */
  function targetOf(node) {
    const blockG = node.closest?.('.blocklyDraggable[data-id]');
    const row = node.closest?.('[role=treeitem][data-path]');
    const ctl = node.closest?.('[data-command], button[id]');
    if (blockG) {
      const b = window.pbWorkspace.getBlockById(blockG.getAttribute('data-id'));
      if (!b) return null;
      const steps = window.pbWorkspace.getAllBlocks(true).filter((x) => !x.outputConnection);
      const n = steps.filter((x) => ['pb_line', 'pb_step', 'pb_run'].includes(x.type)).indexOf(b) + 1;
      return {
        target: n ? `wb:block:#${n}` : `wb:block:${b.toString().slice(0, 60)}`,
        kind: 'block',
        type: b.type,
        text: b.toString(),
      };
    }
    if (row) {
      const host = row.closest('#explorer [data-mode]')?.dataset.mode;
      const k = host === 'data' ? 'data' : host === 'files' || host === 'tests' ? 'file' : 'defs';
      return { target: `wb:${k}:${JSON.parse(row.dataset.path).join('/')}`, kind: 'row' };
    }
    if (ctl) {
      const c = window.pbCommands?.find((x) => x.click === `#${ctl.id}`);
      return { target: `wb:control:${c?.id ?? ctl.dataset.command ?? ctl.id}`, kind: 'control' };
    }
    return null;
  }

  /**
   * A walkthrough step in the window: resolved when the person clicks the target themselves (the
   * click goes through; it is theirs).
   */
  async function waitClick(target) {
    const { el } = await elementOf(target, true);
    return new Promise((resolve) =>
      el.addEventListener('click', () => resolve({ clicked: target }), { once: true, capture: true }),
    );
  }
  /** A demonstration step in the window: the target is clicked, as the person would. */
  async function clickTarget(target) {
    const { el } = await elementOf(target, true);
    const r = el.getBoundingClientRect();
    const at = { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true };
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup'])
      el.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, at));
    el.click?.();
    return { clicked: target };
  }
  async function drive(e) {
    if (e.waitClick) return waitClick(e.waitClick);
    if (e.click) return clickTarget(e.click);
    if (e.clear) return clear();
    if (e.list) return list();
    if (e.card) return card(e.card);
    if (e.point !== undefined) return point(e.point);
    if (e.mark) return mark(e.mark);
    if (e.unmark) return unmark(e.unmark);
    return place(e.place ?? [], !!e.replace);
  }
  window.pbGuide = {
    drive,
    place,
    list,
    clear,
    card,
    answered,
    point,
    mark,
    unmark,
    elementOf,
    seen,
    targetOf,
    wordOf,
    OVERLAY,
    STYLES,
    names,
  };
})();
