// Research prototype (not product code), 2026-12-06 night, open item 14: a "programmatic locator".
// One plain function, run in the page (an isolated world in a real build), that finds what a step
// describes the way Dan described it: the quoted words first, then a short route per element type,
// then human checks (shown, not covered, the modal rule), then one answer or a clear reason.
// No XPath. Tables and fields are found by boxes (rows are horizontal bands, columns vertical ones),
// so <table>, div grids, CSS grids and custom tags (mat-cell) go through the same code.
//
// locate({ type, words, row?, column?, group?, every? }) ->
//   { found: [ids], route: [...], why?: string, ms }
// eslint-disable-next-line no-unused-vars
function locate(q) {
  const t0 = performance.now();
  const norm = (s) =>
    (s ?? '')
      .replace(/[\s ]+/g, ' ')
      .trim()
      .replace(/\s*:$/, '');
  const TYPES = {
    button: 'button,[role=button],input[type=button],input[type=submit],a[href]',
    textbox:
      'input:not([type]),input[type=text],input[type=email],input[type=search],textarea,[role=textbox]',
    checkbox: 'input[type=checkbox],[role=checkbox]',
    radio: 'input[type=radio],[role=radio]',
    dropdown: 'select,[role=combobox],[role=listbox]',
    control:
      'button,input,select,textarea,[role=button],[role=checkbox],[role=radio],[role=textbox],[role=combobox]',
  };
  const CONTROL = TYPES.control;
  const route = [];
  const say = (s) => route.push(s);
  const id = (el) => el?.id || (el ? `${el.tagName.toLowerCase()}:${norm(el.textContent).slice(0, 16)}` : '');

  // ---- the documents a person can reach: the page, open shadow roots, same-origin frames ----
  // Cached between steps until the page changes (a real build keeps this with the change counter).
  const cached = window.__pbRoots;
  const roots = cached && cached.stamp === window.__pbChanges ? cached.roots : [document];
  for (let i = cached && cached.stamp === window.__pbChanges ? roots.length : 0; i < roots.length; i++) {
    const r = roots[i];
    for (const el of r.querySelectorAll('*')) {
      if (el.shadowRoot) roots.push(el.shadowRoot);
      if (el.tagName === 'IFRAME') {
        try {
          if (el.contentDocument) roots.push(el.contentDocument);
        } catch {}
      }
    }
  }
  window.__pbRoots = { roots, stamp: window.__pbChanges };
  say(`roots: ${roots.length}`);

  // ---- 1. the words first: text nodes, then names held in attributes ----
  const hitsFor = (words) => {
    const out = new Set();
    for (const r of roots) {
      const body = r.body ?? r;
      const w = (r.ownerDocument ?? r).createTreeWalker(body, NodeFilter.SHOW_TEXT);
      const first = words.split(' ')[0];
      for (let n = w.nextNode(); n; n = w.nextNode())
        if (n.data.includes(first) && norm(n.data) === words) out.add(n.parentElement);
      for (const el of r.querySelectorAll('[aria-label],[title],[alt],[placeholder]'))
        for (const a of ['aria-label', 'title', 'alt', 'placeholder'])
          if (norm(el.getAttribute(a)) === words) out.add(el);
    }
    return [...out];
  };

  // ---- human checks ----
  const shown = (el) => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const modal = roots
    .flatMap((r) => [...r.querySelectorAll('dialog[open],[aria-modal=true]')])
    .find((m) => shown(m) && (m.matches(':modal') || m.getAttribute('aria-modal') === 'true'));
  const reachable = (el) => !modal || modal.contains(el);
  const box = (el) => el.getBoundingClientRect();
  const cx = (b) => b.left + b.width / 2;
  const cy = (b) => b.top + b.height / 2;
  const coveredBy = (el) => {
    const doc = el.ownerDocument;
    const win = doc.defaultView;
    let b = box(el);
    const off = b.bottom < 0 || b.top > win.innerHeight;
    if (off) el.scrollIntoView({ block: 'center' });
    b = box(el);
    const top = (el.getRootNode().elementFromPoint ? el.getRootNode() : doc).elementFromPoint(cx(b), cy(b));
    const ok = top && (top === el || el.contains(top) || top.contains(el));
    return ok ? undefined : (top?.closest('[id]') ?? top);
  };

  // ---- 2. routes from a hit to an element of the type ----
  const sel = TYPES[q.type];
  const linked = (hit) => {
    const doc = hit.ownerDocument;
    if (hit.tagName === 'LABEL') {
      if (hit.htmlFor) return [doc.getElementById(hit.htmlFor), 'label for'];
      const c = hit.querySelector(CONTROL);
      if (c) return [c, 'wrapping label'];
    }
    if (hit.id) {
      const by = (hit.getRootNode().querySelector ? hit.getRootNode() : doc).querySelector(
        `[aria-labelledby~="${CSS.escape(hit.id)}"]`,
      );
      if (by) return [by, 'aria-labelledby'];
    }
    return [];
  };
  const climb = (hit, s = sel, maxUp = 6, flat = true) => {
    // The nearest box holding exactly one control of the type; in a flat run, pair by order.
    for (let a = hit.parentElement, up = 1; a && up <= maxUp; a = a.parentElement, up++) {
      const inside = [...a.querySelectorAll(s)];
      if (inside.length === 1) return [inside[0], `shared box, ${up} up`];
      if (inside.length > 1) {
        if (!flat) return [];
        const kids = [...a.children];
        const at = kids.findIndex((k) => k.contains(hit));
        const isCtl = (k) => k.matches(sel) || !!k.querySelector(sel);
        const labelFirst = !isCtl(kids.find((k) => isCtl(k) || norm(k.textContent)));
        const pick = labelFirst ? kids.slice(at + 1).find(isCtl) : kids.slice(0, at).reverse().find(isCtl);
        const el = pick && (pick.matches(sel) ? pick : pick.querySelector(sel));
        return el ? [el, `flat run (${labelFirst ? 'label' : 'control'} first), ${up} up`] : [];
      }
    }
    return [];
  };
  const toType = (hit) => {
    const on = hit.closest(sel);
    if (on) return [on, 'on it'];
    const [l, how] = linked(hit);
    if (l?.matches(sel)) return [l, how];
    return climb(hit);
  };

  // ---- tables by boxes: a cell is where a column's band meets a row's band ----
  const leafCells = (scope) =>
    [...scope.querySelectorAll('*')].filter(
      (e) => norm(e.textContent) && ![...e.children].some((c) => norm(c.textContent)) && shown(e),
    );
  const commonBox = (a, b) => {
    for (let x = a.parentElement; x; x = x.parentElement) if (x.contains(b)) return x;
    return document.body;
  };
  const cellAt = (colHit, rowHit) => {
    const scope = commonBox(colHit, rowHit);
    const cb = box(colHit);
    const rb = box(rowHit);
    const hits = leafCells(scope).filter((e) => {
      const b = box(e);
      return cx(b) >= cb.left - 2 && cx(b) <= cb.right + 2 && cy(b) >= rb.top - 2 && cy(b) <= rb.bottom + 2;
    });
    return hits.filter((e) => e !== colHit && e !== rowHit);
  };
  const valueBeside = (label) => {
    // A read-only Field: the nearest text right of the label on its line, else just below it,
    // in the label's own box, with no control in between.
    const lb = box(label);
    // The label's own small box: climb while the box stays small (a few dozen elements at most).
    let scope = label.closest('tr,dl,[role=row]');
    for (let a = label.parentElement, up = 0; !scope && a && up < 3; a = a.parentElement, up++)
      if (a.getElementsByTagName('*').length <= 40 && norm(a.textContent) !== norm(label.textContent))
        scope = a;
    scope ??= label.parentElement;
    const cand = leafCells(scope).filter((e) => e !== label && !e.closest(CONTROL) && !e.contains(label));
    const right = cand
      .filter((e) => Math.abs(cy(box(e)) - cy(lb)) < lb.height / 2 + 2 && box(e).left >= lb.right - 2)
      .sort((a, b) => box(a).left - box(b).left);
    const below = cand
      .filter((e) => box(e).top >= lb.bottom - 2 && box(e).left < lb.right && box(e).right > lb.left)
      .sort((a, b) => box(a).top - box(b).top);
    if (right[0]) return [right[0], 'value to the right'];
    if (below[0]) return [below[0], 'value below'];
    return [];
  };

  // ---- the step's own context: a group or a row ----
  let scope;
  if (q.group) {
    const g = hitsFor(q.group).filter(shown)[0];
    scope = g?.closest('fieldset,[role=group],[role=radiogroup],section,form') ?? g?.parentElement;
    say(`group "${q.group}": ${id(scope)}`);
    if (!scope) return { found: [], route, why: `no "${q.group}" group`, ms: performance.now() - t0 };
  }
  const notDrawn = () => {
    const vg = [...document.querySelectorAll('[aria-rowcount]')].find(
      (g) => Number(g.getAttribute('aria-rowcount')) > g.querySelectorAll('[role=row]').length,
    );
    return vg
      ? `not drawn: the "${id(vg)}" grid has ${vg.getAttribute('aria-rowcount')} rows, ${vg.querySelectorAll('[role=row]').length} drawn`
      : undefined;
  };
  const rowHit = q.row ? hitsFor(q.row).filter(shown)[0] : undefined;
  if (q.row && !rowHit)
    return { found: [], route, why: notDrawn() ?? `no "${q.row}" row`, ms: performance.now() - t0 };
  const depth = (e) => {
    let d = 0;
    for (let x = e; x; x = x.parentElement) d++;
    return d;
  };

  let found = [];
  if (q.type === 'cell') {
    // Of several headers with these words, the one sharing the deepest box with the row, above it.
    const colHit = hitsFor(q.column)
      .filter(shown)
      .filter((h) => !rowHit || box(h).bottom <= box(rowHit).top + 2)
      .sort((a, b) => depth(commonBox(b, rowHit ?? b)) - depth(commonBox(a, rowHit ?? a)))[0];
    if (!colHit) return { found: [], route, why: `no "${q.column}" column`, ms: performance.now() - t0 };
    found = cellAt(colHit, rowHit);
    say(`column band of "${q.column}" meets row band of "${q.row}"`);
  } else if (q.type === 'field') {
    for (const h of hitsFor(q.words).filter(shown)) {
      const [c, how] = toTypeField(h);
      if (c) {
        found.push(c);
        say(how);
      }
    }
  } else {
    let hits = hitsFor(q.words);
    say(`text hits: ${hits.length}`);
    if (!hits.length) {
      // Words split across inline pieces ("Sub" + "scribe"): compare whole names of the type.
      hits = roots
        .flatMap((r) => [...r.querySelectorAll(sel)])
        .filter((e) => norm(e.textContent) === q.words);
      say(`whole-name fallback: ${hits.length}`);
    }
    for (const h of hits) {
      const [c, how] = toType(h);
      if (c && !found.includes(c)) {
        found.push(c);
        say(`${id(c)}: ${how}`);
      }
    }
  }
  function isColumnHeader(h) {
    // A header row: the words share their line only with other plain words (no controls), and
    // two or more values line up under them in the same box. Then it heads a column, not a value.
    const cell = h.closest('th,td,[role=columnheader],[role=cell]') ?? h;
    const rowEl = cell.parentElement;
    if (!rowEl) return false;
    const hb = box(cell);
    const line = [...rowEl.children].filter((k) => Math.abs(cy(box(k)) - cy(hb)) < hb.height / 2 + 2);
    if (line.length < 2 || line.some((k) => k.matches(CONTROL) || k.querySelector(CONTROL))) return false;
    const under = (scope) =>
      leafCells(scope).filter((e) => {
        const b = box(e);
        return !cell.contains(e) && b.top >= hb.bottom - 2 && cx(b) >= hb.left - 2 && cx(b) <= hb.right + 2;
      }).length;
    const up = rowEl.parentElement;
    return under(rowEl) >= 2 || (!!up && up.children.length <= 3 && under(up.parentElement ?? up) >= 2);
  }
  function toTypeField(h) {
    if (isColumnHeader(h)) return [undefined, ''];
    const [c, how] = linked(h);
    if (c) return [c, how];
    const cl = climb(h, CONTROL, 3, false);
    if (cl[0]) return cl;
    return valueBeside(h);
  }

  if (scope) found = found.filter((e) => scope.contains(e));
  if (rowHit && q.type !== 'cell') {
    const rb = box(rowHit);
    found = found.filter((e) => Math.abs(cy(box(e)) - cy(rb)) < rb.height / 2 + 2);
    say(`row band of "${q.row}"`);
  }
  const hidden = found.filter((e) => !shown(e));
  found = found.filter(shown);
  if (hidden.length) say(`not shown: ${hidden.map(id).join(', ')}`);
  const behind = found.filter((e) => !reachable(e));
  found = found.filter(reachable);
  if (behind.length) say(`behind the open dialog: ${behind.map(id).join(', ')}`);

  // Virtual grids: say how many rows exist when the words are not drawn.
  if (!found.length) {
    const why = notDrawn() ?? 'no match';
    return { found: [], route, why, ms: performance.now() - t0 };
  }
  if (found.length > 1 && !q.every)
    return { found: found.map(id), route, why: 'ambiguous', ms: performance.now() - t0 };
  const cover = coveredBy(found[0]);
  if (cover)
    return { found: found.map(id), route, why: `covered by ${id(cover)}`, ms: performance.now() - t0 };
  return { found: found.map(id), route, ms: Math.round((performance.now() - t0) * 10) / 10 };
}
