/* The look of the step blocks (Dan, 2026-12-15). Each channel means one thing:

   - The colour of a block is its role: an action (bright for one that works the page, muted for
     save, wait, log …), a check, an if or else, an "in …", a loop. A thing (the query object) takes
     the colour of what its phrase does with it: blue when it is acted on, orange when it is checked,
     violet in a condition; the parts clipped on it are lighter shades of the same colour. A
     reference is a teal chip. The role colours live in style.css, keyed by the blocks' classes.
   - The region a phrase sits in (after an if, after an else, inside an "in …", in a loop, inside
     what a colon found) is a faint wash behind that stretch of the line and one band along its
     foot that changes colour where the region does. A colon's region runs down the nested steps
     as a bar beside them; the steps under it carry the same wash.
   - Two views: Blocks shows every division at full strength; Text fades the outlines so a test
     reads like text, a hovered step lifts, and the step being edited (the selected one) shows at
     full strength.
   - A run paints over the phrases: while it goes, a light sweeps over the phrase being run, the
     ones done fill in, and one that takes long warms to amber and then deep orange (red is kept for
     failures). In the log view a slow phrase stays warm with its time, a phrase run many times
     carries a count, a warning is hatched over its phrase, and a failure is red. */
window.pbLook = (() => {
  const B = Blockly;
  const SVG = 'http://www.w3.org/2000/svg';
  const sentence = () => window.pbSentence;
  const REGION = {
    if: '#8b5cf6',
    else: '#94a3b8',
    within: '#06b6d4',
    loop: '#ec4899',
    ctx: '#3b82f6',
  };
  const REGION_NAME = {
    if: 'only when the if holds',
    else: 'only when the if did not hold',
    within: 'inside the thing "in …" names',
    loop: 'once each time round the loop',
    ctx: 'inside what the step found',
  };

  // ---- the view: Blocks or Text; the Workbench preference says which a test opens in ----
  let view = window.pbPrefs?.get('firstView') === 'blocks' ? 'blocks' : 'text';
  const watched = new Set();
  function setView(v) {
    view = v === 'blocks' ? 'blocks' : 'text';
    for (const ws of watched) applyView(ws);
    for (const fn of listeners) fn(view);
  }
  const listeners = new Set();
  function applyView(ws) {
    const div = ws.getInjectionDiv?.();
    if (!div) return;
    div.classList.toggle('pb-view-text', view === 'text');
    div.classList.toggle('pb-view-blocks', view === 'blocks');
  }

  // ---- which blocks a step owns (its phrases and what is in them, never the steps nested under it) ----
  const isLine = (b) => b?.type === 'pb_line';
  function phrasesOf(line) {
    const out = [];
    for (let k = 0; line.getInput(`P${k}`); k++) {
      const p = line.getInputTargetBlock(`P${k}`);
      if (p) out.push(p);
    }
    return out;
  }
  const ownBlocks = (line) => [line, ...phrasesOf(line).flatMap((p) => p.getDescendants(false))];
  function lineOf(b) {
    for (let p = b; p; p = p.getParent()) if (isLine(p)) return p;
    return null;
  }

  // ---- lighting in the Text view: a hovered step lifts, the selected step shows in full ----
  function mark(line, cls, on) {
    if (!line || line.isDeadOrDying?.()) return;
    for (const b of ownBlocks(line)) b.getSvgRoot?.()?.classList.toggle(cls, on);
  }
  function lighting(ws) {
    let lit = null;
    let full = null;
    const svg = ws.getParentSvg();
    svg.addEventListener('pointermove', (e) => {
      const g = e.target.closest?.('g.blocklyDraggable[data-id]');
      const b = g && ws.getBlockById(g.getAttribute('data-id'));
      const line = b ? lineOf(b) : null;
      if (line === lit) return;
      mark(lit, 'sb-lit', false);
      lit = line;
      mark(lit, 'sb-lit', true);
    });
    svg.addEventListener('pointerleave', () => {
      mark(lit, 'sb-lit', false);
      lit = null;
    });
    ws.addChangeListener((e) => {
      if (e.type !== B.Events.SELECTED) return;
      const b = e.newElementId && ws.getBlockById(e.newElementId);
      const line = b ? lineOf(b) : null;
      if (line === full) return;
      mark(full, 'sb-full', false);
      full = line;
      mark(full, 'sb-full', true);
    });
    // A step laid out again (a part clipped on) keeps its light.
    ws.pbRelight = () => {
      if (full && !full.isDeadOrDying?.()) mark(full, 'sb-full', true);
      if (lit && !lit.isDeadOrDying?.()) mark(lit, 'sb-lit', true);
    };
  }

  // ---- regions ----
  /** The region a step stands in, from what holds it: the colon of the step above, a loop, a code if. */
  function inherited(line, memo) {
    if (memo.has(line)) return memo.get(line);
    let out = null;
    const holder = line.getSurroundParent?.();
    if (holder) {
      if (isLine(holder)) out = regionsOf(holder, memo).colon;
      else if (['pb_repeat', 'pb_loop', 'pb_whenever'].includes(holder.type)) out = 'loop';
      else if (holder.type === 'pb_if') {
        const inElse = (() => {
          for (let x = holder.getInputTargetBlock('ELSE'); x; x = x.getNextBlock())
            if (x === line) return true;
          return false;
        })();
        out = inElse ? 'else' : 'if';
      } else out = inheritedThrough(holder, memo);
    }
    memo.set(line, out);
    return out;
  }
  /** A step inside a container (a group, a log block) stands in the region the container stands in. */
  function inheritedThrough(b, memo) {
    for (let p = b; p; p = p.getSurroundParent?.()) {
      if (isLine(p)) return regionsOf(p, memo).colon;
      if (['pb_repeat', 'pb_loop', 'pb_whenever'].includes(p.type)) return 'loop';
      if (['pb_test', 'pb_describe', 'pb_flow'].includes(p.type)) return null;
    }
    return null;
  }
  /**
   * Each phrase's region (the one in force where it stands), and the region of the line's colon.
   * The innermost region wins: an "in …" after an if is the "in …" region.
   */
  function regionsOf(line, memo) {
    const key = `r:${line.id}`;
    if (memo.has(key)) return memo.get(key);
    const base = inherited(line, memo);
    let now = base;
    let changed = false;
    const each = phrasesOf(line).map((p) => {
      const here = now;
      if (p.type === 'sb_if') now = 'if';
      else if (p.type === 'sb_else') now = 'else';
      else if (p.type === 'sb_within') now = 'within';
      if (now !== here) changed = true;
      return here;
    });
    // The steps under a colon stand in the region the line ends in; under a colon after an action,
    // inside what it found (ctx); steps nested without a colon stand where the line stands.
    const colon = changed ? now : line.colon_ ? 'ctx' : base;
    const out = { base, each, colon };
    memo.set(key, out);
    return out;
  }

  // ---- painting ----
  const el = (name, attrs = {}) => {
    const n = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  };
  let gradients = 0;
  function layerOf(line) {
    const root = line.getSvgRoot?.();
    if (!root) return null;
    let g = root.querySelector(':scope > g.sb-paint');
    if (!g) {
      g = el('g', { class: 'sb-paint' });
      const first = [...root.children].find((c) => c.tagName === 'g');
      root.insertBefore(g, first ?? null);
    }
    return g;
  }
  const xy = (b, line) => {
    const a = b.getRelativeToSurfaceXY();
    const o = line.getRelativeToSurfaceXY();
    return { x: a.x - o.x, y: a.y - o.y };
  };
  /** A small rounded label; x is its right edge, or its left edge when `left`. Gives back its width. */
  function badge(parent, x, y, text, cls, left = false) {
    const w = Math.max(18, text.length * 6.6 + 10);
    const g = el('g', { class: `sb-badge ${cls}`, transform: `translate(${left ? x : x - w},${y})` });
    g.append(el('rect', { width: w, height: 15, rx: 7.5 }));
    const t = el('text', { x: w / 2, y: 11, 'text-anchor': 'middle' });
    t.textContent = text;
    g.append(t);
    parent.append(g);
    return w;
  }
  const seconds = (ms) => (ms >= 10_000 ? `${Math.round(ms / 1000)} s` : `${(ms / 1000).toFixed(1)} s`);

  function paintLine(line, memo) {
    const g = layerOf(line);
    if (!g) return;
    g.replaceChildren();
    const root = line.getSvgRoot();
    const ps = phrasesOf(line);
    const { each, colon, base } = regionsOf(line, memo);
    // The colon at the end of the line takes its region's colour; the steps under it its bar.
    root.dataset.region = colon ?? '';
    root.classList.toggle('sb-colon', !!(line.colon_ || line.getInputTargetBlock('THEN')));
    if (ps.length) {
      const boxes = ps.map((p) => ({ p, ...xy(p, line), ...p.getHeightWidth() }));
      const top = Math.min(...boxes.map((b) => b.y)) - 3;
      const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 3;
      const segs = boxes.map((b, i) => ({
        x0: i ? b.x - 4 : b.x - 6,
        x1: i < boxes.length - 1 ? boxes[i + 1].x - 4 : b.x + b.width + 4,
        region: each[i],
      }));
      for (const s of segs) {
        if (!s.region) continue;
        const wash = el('rect', {
          class: `sb-wash sb-wash-${s.region}`,
          x: s.x0,
          y: top,
          width: Math.max(0, s.x1 - s.x0),
          height: bottom - top,
          rx: 5,
          fill: REGION[s.region],
        });
        const title = el('title');
        title.textContent = `Runs ${REGION_NAME[s.region]}`;
        wash.append(title);
        g.append(wash);
      }
      // One band along the foot of the line: its colour changes where the region does.
      if (segs.some((s) => s.region)) {
        const id = `sb-band-${++gradients}`;
        const grad = el('linearGradient', {
          id,
          gradientUnits: 'userSpaceOnUse',
          x1: segs[0].x0,
          x2: segs.at(-1).x1,
          y1: 0,
          y2: 0,
        });
        const span = Math.max(1, segs.at(-1).x1 - segs[0].x0);
        const at = (x) => Math.min(1, Math.max(0, (x - segs[0].x0) / span));
        for (const s of segs) {
          const c = s.region ? REGION[s.region] : '#000';
          const o = s.region ? 1 : 0;
          grad.append(el('stop', { offset: at(s.x0 + 6), 'stop-color': c, 'stop-opacity': o }));
          grad.append(el('stop', { offset: at(s.x1 - 6), 'stop-color': c, 'stop-opacity': o }));
        }
        const defs = el('defs');
        defs.append(grad);
        g.append(defs);
        g.append(
          el('rect', {
            class: 'sb-band',
            x: segs[0].x0,
            y: bottom - 1,
            width: span,
            height: 3,
            rx: 1.5,
            fill: `url(#${id})`,
          }),
        );
      }
      // A step that took long in the run the log view shows: its time after the end of its line.
      if (line.runMs_ >= 1000) {
        const right = Math.max(...boxes.map((b) => b.x + b.width));
        const mid = (top + bottom) / 2 - 7.5;
        badge(g, right + 40, mid, seconds(line.runMs_), `sb-badge-heat-${heat(line.runMs_, 2)}`, true);
      }
    }
    // The steps under a colon: a bar beside them in the colon's region colour.
    const nested = line.getInputTargetBlock('THEN');
    if (nested) {
      const at = xy(nested, line);
      const h = nested.getHeightWidth().height;
      const region = colon;
      if (region)
        g.append(
          el('rect', {
            class: 'sb-bracket',
            x: at.x - 8,
            y: at.y + 1,
            width: 4,
            height: Math.max(0, h - 2),
            rx: 2,
            fill: REGION[region],
          }),
        );
    }
    for (const [i, p] of ps.entries()) paintMarks(p, each[i]);
  }
  /** Warmth of a time: 0 none, 1 noticeable, 2 slow, 3 very slow. Steps are given twice the room of phrases. */
  function heat(ms, scale = 1) {
    if (ms >= 8000 * scale) return 3;
    if (ms >= 3000 * scale) return 2;
    if (ms >= 1000 * scale) return 1;
    return 0;
  }

  // ---- what a run says about each phrase ----
  /** Draw a phrase's run marks over it (the overlay never takes a click). */
  function paintMarks(p) {
    const root = p.getSvgRoot?.();
    if (!root) return;
    root.querySelector(':scope > g.sb-mark')?.remove();
    const m = p.runMark_;
    const live = p.liveMark_;
    root.classList.toggle('sb-ph-skipped', m?.status === 'skipped');
    if (!m && !live) return;
    const { width, height } = p.getHeightWidth();
    const g = el('g', { class: 'sb-mark' });
    const box = (cls, extra = {}) =>
      g.append(el('rect', { class: cls, x: 0, y: 0, width, height, rx: 5, ...extra }));
    // Badges sit on the phrase's lower edge, right-aligned, so they never cover the step above.
    const y = height - 8;
    if (live) {
      if (live.state === 'done') box('sb-done');
      if (live.state === 'now') {
        const warm = heat(live.elapsed);
        if (warm >= 1) box(`sb-warm sb-warm-${Math.min(warm, 3)}`);
        box('sb-sweep', { fill: 'url(#sb-sweep)' });
        if (warm >= 1) badge(g, width - 4, y, seconds(live.elapsed), `sb-badge-heat-${warm}`);
      }
    }
    if (m) {
      const warm = heat(m.ms ?? 0);
      if (m.status === 'failed') box('sb-fail');
      else if (m.status === 'soft') box('sb-soft');
      else if (warm) box(`sb-warm sb-warm-${warm}`);
      if (m.warn?.length) box('sb-warn', { fill: 'url(#sb-hatch)' });
      let right = width - 4;
      if (m.held !== undefined)
        right -=
          badge(g, right, y, m.held ? 'held' : 'not held', m.held ? 'sb-badge-held' : 'sb-badge-not') + 3;
      if (m.count > 1) right -= badge(g, right, y, `×${m.count}`, 'sb-badge-count') + 3;
      if (warm && m.status !== 'skipped') badge(g, right, y, seconds(m.ms), `sb-badge-heat-${warm}`);
    }
    root.append(g);
  }

  /** The patterns the marks use, once per page. */
  function installDefs() {
    if (document.getElementById('sb-look-defs')) return;
    const svg = el('svg', { id: 'sb-look-defs', width: 0, height: 0, 'aria-hidden': 'true' });
    svg.style.position = 'absolute';
    svg.innerHTML = `<defs>
      <linearGradient id="sb-sweep" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#fde68a" stop-opacity="0"/>
        <stop offset="0.5" stop-color="#fde68a" stop-opacity="0.8"/>
        <stop offset="1" stop-color="#fde68a" stop-opacity="0"/>
        <animateTransform attributeName="gradientTransform" type="translate" from="-1 0" to="1 0" dur="1.3s" repeatCount="indefinite"/>
      </linearGradient>
      <pattern id="sb-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="3" height="7" fill="#f59e0b" fill-opacity="0.45"/>
      </pattern>
    </defs>`;
    document.body.append(svg);
  }

  // ---- painting when anything changes ----
  const pending = new WeakMap();
  function paintSoon(ws) {
    if (pending.get(ws)) return;
    pending.set(ws, true);
    setTimeout(async () => {
      try {
        await B.renderManagement?.finishQueuedRenders?.();
      } catch {}
      pending.set(ws, false);
      paintAll(ws);
    }, 30);
  }
  // ---- an action's colour shaded by the type it acts on ----
  // One rule for every type: the type's name picks one of five shades of the action's colour, so the
  // same type always gives the same shade and a new type needs nothing. An action on no thing keeps
  // its colour as it is.
  const SHADES = [
    [0, '#000'],
    [18, '#000'],
    [34, '#000'],
    [18, '#fff'],
    [34, '#fff'],
  ];
  let singularOf = null;
  let singularFrom = null;
  /** The type a query names, singular and in lower case ('' for none): "the "Save" Buttons" → button. */
  function typeOfQuery(q) {
    const sc = window.pbSchema;
    if (sc?.plurals && singularFrom !== sc.plurals) {
      singularFrom = sc.plurals;
      singularOf = new Map(Object.entries(sc.plurals).map(([one, many]) => [many, one]));
    }
    const typed = q.getField?.('TYPE') ? q.getFieldValue('TYPE') : '';
    const text = typed || (q.getField?.('HEAD') ? q.getFieldValue('HEAD') : '');
    const tail = String(text ?? '')
      .replace(/^[\s\S]*["'/]/, ' ')
      .match(/([A-Z][\w-]*(?:\s+[A-Z][\w-]*)*)\s*$/);
    const name = (tail?.[1] ?? '').toLowerCase();
    return singularOf?.get(name) ?? name;
  }
  /** The type an action acts on: its first thing. */
  function typeActedOn(b) {
    for (const inp of b.inputList) {
      const c = inp.connection?.targetBlock?.();
      if (c?.type === 'sb_query') return typeOfQuery(c);
    }
    return '';
  }
  function shadeOf(type) {
    if (!type) return SHADES[0];
    let h = 2166136261;
    for (const ch of type) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return SHADES[h % SHADES.length];
  }
  function shadeAction(b) {
    const root = b.getSvgRoot?.();
    if (!root) return;
    const type = typeActedOn(b);
    const [amt, tone] = shadeOf(type);
    root.style.setProperty('--shade', `${amt}%`);
    root.style.setProperty('--tone', tone);
    if (type) root.dataset.actsOn = type;
    else delete root.dataset.actsOn;
  }
  window.pbShade = { typeOf: typeActedOn, shadeOf };
  function paintAll(ws) {
    if (!ws.rendered) return;
    const memo = new Map();
    for (const b of ws.getAllBlocks(false)) if (b.type === 'sb_do' && !b.isDeadOrDying?.()) shadeAction(b);
    for (const b of ws.getAllBlocks(false)) if (isLine(b) && !b.isDeadOrDying?.()) paintLine(b, memo);
    ws.pbRelight?.();
  }
  function watch(ws) {
    if (!ws || watched.has(ws)) return;
    watched.add(ws);
    installDefs();
    applyView(ws);
    lighting(ws);
    ws.addChangeListener((e) => {
      if (e.type === B.Events.VIEWPORT_CHANGE) return;
      paintSoon(ws);
    });
    paintSoon(ws);
  }

  // ---- run marks: set by the log view and the live run, drawn by paint ----
  // The run writes each phrase in its own words ("wait 1 second" for "wait for 1 second", "log … as
  // warn" for "warn …"), so a phrase event is matched to a phrase by the words they share, in order.
  const SMALL = new Set(['the', 'a', 'an', 'then', 'for', 'as', 'is', 'to', 'into', 'of', 'in', 'and', 'on']);
  const words = (s) =>
    new Set(
      String(s ?? '')
        .toLowerCase()
        .replace(/[\u201c\u201d"'{}]/g, ' ')
        .split(/[^\p{L}\p{N}$._-]+/u)
        .filter((w) => w && !SMALL.has(w)),
    );
  const likeness = (a, b) => {
    let n = 0;
    for (const w of a) if (b.has(w)) n++;
    return n / Math.max(1, Math.min(a.size, b.size));
  };
  /**
   * Which phrase of a line each phrase event belongs to: the phrase from the last one matched on
   * (a phrase run again, in a loop) to the end that shares the most words with it. A phrase run more
   * than once collects a count.
   */
  function assign(line, events) {
    const ps = phrasesOf(line);
    const keys = ps.map((p) => words(sentence().phraseText(p)));
    const out = ps.map(() => undefined);
    let last = 0;
    for (const ev of events) {
      const w = words(ev.phrase);
      let best = -1;
      let score = 0;
      for (let i = last; i < ps.length; i++) {
        const sc = likeness(w, keys[i]);
        if (sc > score) {
          score = sc;
          best = i;
        }
      }
      if (best < 0) continue;
      last = best;
      const m = (out[best] ??= { count: 0, ms: 0, status: 'ok', warn: [] });
      m.count++;
      m.ms += ev.ms ?? 0;
      if (ev.status === 'failed') m.status = 'failed';
      else if (ev.status === 'soft-failed' && m.status !== 'failed') m.status = 'soft';
      if (ev.warn) m.warn.push(...ev.warn);
    }
    return out;
  }
  /**
   * The log view's marks for one step: its phrase events (with the warnings logged while each ran),
   * whether each inline if held, and its time. A phrase the run passed over (guarded by an if that
   * did not hold, or the else of one that did) is faded.
   */
  function markRun(line, run) {
    const ps = phrasesOf(line);
    if (!run) {
      line.runMs_ = undefined;
      for (const p of ps) p.runMark_ = undefined;
      paintSoon(line.workspace);
      return;
    }
    line.runMs_ = run.ms;
    const marks = assign(line, run.phrases ?? []);
    const { each } = regionsOf(line, new Map());
    const conds = [...(run.conditions ?? [])];
    const ran = marks.some(Boolean);
    let held;
    ps.forEach((p, i) => {
      if (p.type === 'sb_if' && conds.length) {
        held = !!conds.shift().holds;
        marks[i] = { ...(marks[i] ?? { status: 'ok' }), held };
      }
      if (marks[i]) return;
      const passed =
        (each[i] === 'if' && held === false) ||
        (each[i] === 'else' && held === true) ||
        (ran && run.ok !== false);
      if (passed) marks[i] = { status: 'skipped' };
    });
    ps.forEach((p, i) => {
      p.runMark_ = marks[i];
    });
    paintSoon(line.workspace);
  }
  /** While a run goes: the phrases of the running step done so far, the one being run, how long it has taken. */
  function markLive(line, live) {
    const ps = phrasesOf(line);
    const marks = live ? assign(line, live.phrases ?? []) : [];
    const last = marks.reduce((at, m, i) => (m ? i : at), -1);
    ps.forEach((p, i) => {
      p.liveMark_ = !live
        ? undefined
        : i <= last
          ? { state: 'done' }
          : i === last + 1
            ? { state: 'now', elapsed: live.elapsed ?? 0 }
            : undefined;
    });
    paintSoon(line.workspace);
  }
  /** Clear every run mark (a run ended, or the log view was turned off). */
  function clear(ws, which = 'all') {
    for (const b of ws.getAllBlocks(false)) {
      if (which !== 'live') {
        b.runMark_ = undefined;
        b.runMs_ = undefined;
      }
      if (which !== 'log') b.liveMark_ = undefined;
    }
    paintSoon(ws);
  }

  return {
    watch,
    setView,
    get view() {
      return view;
    },
    onView: (fn) => listeners.add(fn),
    paintSoon,
    markRun,
    markLive,
    clear,
    assign,
    REGION,
  };
})();
