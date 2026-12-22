/* The look of the step blocks. Each channel means one thing:

   - The colour of a block is its role: an action (bright for one that works the page, muted for
     save, wait, log …), a check, an if or else, an "in …", a loop. A thing (the query object) takes
     the colour of what its phrase does with it: blue when it is acted on, orange when it is checked,
     violet in a condition; the parts clipped on it are lighter shades of the same colour. A
     reference is a teal chip. The role colours live in style.css, keyed by the blocks' classes; the
     colours of the regions and of a run's marks are roles of the role sheet (roles.css).
   - The region a phrase sits in (after an if, after an else, inside an "in …", in a loop, inside
     what a colon found) is a faint wash behind that stretch of the line and one band along its
     foot that changes colour where the region does. A colon's region runs down the nested steps
     as a bar beside them; the steps under it carry the same wash.
   - Two views: Blocks (the one a test opens in) shows every division at full strength; Reading
     fades the outlines so a test reads like text, a hovered step lifts, and the step being edited
     (the selected one) shows at full strength.
   - A run paints over the phrases: while it goes, a light sweeps over the phrase being run, the
     ones done fill in, and one that takes long warms to amber and then deep orange (red is kept for
     failures). In the log view a slow phrase stays warm with its time, a phrase run many times
     carries a count, a warning is hatched over its phrase, and a failure is red. */
window.pbLook = (() => {
  const B = Blockly;
  const SVG = 'http://www.w3.org/2000/svg';
  const sentence = () => window.pbSentence;
  /** The colour of a region: a role of the role sheet (roles.css). */
  const regionColour = (r) => window.pbRole(`region-${r}`);
  const REGION_NAME = {
    if: 'only when the if holds',
    else: 'only when the if did not hold',
    within: 'inside the thing "in …" names',
    loop: 'once each time round the loop',
    ctx: 'inside what the step found',
  };

  // ---- the view: Blocks or Reading; the Workbench preference says which a test opens in ----
  let view = window.pbPrefs?.get('firstView') === 'reading' ? 'reading' : 'blocks';
  const watched = new Set();
  function setView(v) {
    view = v === 'reading' ? 'reading' : 'blocks';
    for (const ws of watched) applyView(ws);
    for (const fn of listeners) fn(view);
  }
  const listeners = new Set();
  function applyView(ws) {
    const div = ws.getInjectionDiv?.();
    if (!div) return;
    div.classList.toggle('pb-view-reading', view === 'reading');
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

  // ---- lighting in the Reading view: a hovered step lifts, the selected step shows in full ----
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
  /** A block's row of the table of structures (src/workbench/structures.ts, served as pbStructures). */
  const structureOf = (b) => (window.pbStructures ?? []).find((s) => s.block === b.type);
  /** The steps inside it run again each pass: a loop's region. */
  const runsAgain = (b) => !!structureOf(b)?.runsAgain;
  /** A block a file holds (a test, a group of tests, a flow): no region reaches past it. */
  const heldByFile = (b) => structureOf(b)?.group === 'file';
  /** The region a step stands in, from what holds it: the colon of the step above, a loop, a code if. */
  function inherited(line, memo) {
    if (memo.has(line)) return memo.get(line);
    let out = null;
    const holder = line.getSurroundParent?.();
    if (holder) {
      if (isLine(holder)) out = regionsOf(holder, memo).colon;
      else if (runsAgain(holder)) out = 'loop';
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
      if (runsAgain(p)) return 'loop';
      if (heldByFile(p)) return null;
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
    const { each, colon } = regionsOf(line, memo);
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
          fill: regionColour(s.region),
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
          const c = regionColour(s.region || 'none');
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
            fill: regionColour(region),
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
      let some = false;
      if (m.held !== undefined) {
        some = m.held && m.held < m.count;
        const said = some ? `held ${m.held} of ${m.count}` : m.held ? 'held' : 'not held';
        right -= badge(g, right, y, said, m.held ? 'sb-badge-held' : 'sb-badge-not') + 3;
      }
      if (m.count > 1 && !some) right -= badge(g, right, y, `×${m.count}`, 'sb-badge-count') + 3;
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
        <stop offset="0" style="stop-color: var(--role-run-sweep)" stop-opacity="0"/>
        <stop offset="0.5" style="stop-color: var(--role-run-sweep)" stop-opacity="0.8"/>
        <stop offset="1" style="stop-color: var(--role-run-sweep)" stop-opacity="0"/>
        <animateTransform attributeName="gradientTransform" type="translate" from="-1 0" to="1 0" dur="1.3s" repeatCount="indefinite"/>
      </linearGradient>
      <pattern id="sb-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="3" height="7" style="fill: var(--role-warning-hatch)" fill-opacity="0.45"/>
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
  function paintAll(ws) {
    if (!ws.rendered) return;
    const memo = new Map();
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
  // The small words skipped: the grammar's own (its articles, joiners, context words and the fixed
  // words of its templates: the schema's smallWords), so the match follows the grammar in force.
  const SMALL = { has: (w) => (window.pbSchema?.smallWords ?? []).includes(w) };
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
   * How the phrases of a line stand to its conditions: `in`, the branches a phrase is in (a choice, and
   * which of its branches), and `opens`, the branch an if or an else opens. An else answers the last if
   * still open, whatever stands between them, as the grammar reads it; an if right after an else goes on
   * with the same choice. One that answers no if of the line answers that of a line before.
   */
  function branchesOf(line, ps) {
    let open = [];
    let choices = 0;
    return ps.map((p, i) => {
      // A period ends a sentence, and its conditions with it.
      if (i && /^\s*\./.test(line.getField(`J${i}`)?.getValue() ?? '')) open = [];
      const goesOn = p.type === 'sb_if' && ps[i - 1]?.type === 'sb_else';
      if (p.type === 'sb_else') {
        while (open.at(-1)?.over) open.pop();
        if (!open.length) open.push({ choice: 'before', branch: 0 });
        const top = open.at(-1);
        top.branch++;
        top.over = ps[i + 1]?.type !== 'sb_if';
      } else if (p.type === 'sb_if' && !goesOn) open.push({ choice: choices++, branch: 0 });
      const all = open.map(({ choice, branch }) => ({ choice, branch }));
      const opens = p.type === 'sb_if' || p.type === 'sb_else' ? all.pop() : undefined;
      return { in: all, opens, goesOn };
    });
  }
  /**
   * A line's run followed through its phrases, from what was logged of it in turn: each phrase as it ran and
   * each branch as it was decided (`branch`, `held`). Gives the marks (how often a phrase ran, how long
   * and how it ended; how often an if was asked, and held), the last phrase met, and whether a phrase can
   * be reached from there. A phrase logged again, before the last one met, begins a loop's next pass,
   * which decides its conditions anew.
   */
  function follow(line, events) {
    const ps = phrasesOf(line);
    const keys = ps.map((p) => words(sentence().phraseText(p)));
    const at = branchesOf(line, ps);
    const marks = ps.map(() => undefined);
    /** The branch taken of each choice asked in this pass; none yet where no branch held. */
    const taken = new Map([['before', 0]]);
    let last = -1;
    const reached = (i) =>
      at[i].in.every((x) => taken.get(x.choice) === x.branch) &&
      (!at[i].opens?.branch || taken.has(at[i].opens.choice));
    const like = (ev, i) => {
      if (!reached(i)) return 0;
      if (!ev.branch) return at[i].opens?.branch ? 0 : likeness(words(ev.phrase), keys[i]);
      const type = ev.branch === 'if' ? 'sb_if' : 'sb_else';
      if (ps[i].type !== type || at[i].goesOn) return 0;
      return ev.branch === 'if' ? Math.max(likeness(words(ev.phrase), keys[i]), 0.01) : 1;
    };
    /** The likest from here on, the next one of several; else the likest before, first the last one met. */
    const find = (ev) => {
      const best = (from, to) => {
        let hit = { i: -1, how: 0 };
        for (let i = from; i < to; i++) {
          const how = like(ev, i);
          if (how > hit.how) hit = { i, how };
        }
        return hit;
      };
      const on = best(last + 1, ps.length);
      const again = best(0, last + 1);
      if (again.how <= on.how) return on.i;
      return last >= 0 && like(ev, last) === again.how ? last : again.i;
    };
    const mark = (i) => (marks[i] ??= { count: 0, ms: 0, status: 'ok', warn: [] });
    for (const ev of events) {
      const i = find(ev);
      // What an `if` tries is logged before the if is decided: the if says how it went.
      if (i < 0 || (!ev.branch && ps[i].type === 'sb_if')) continue;
      if (i <= last)
        for (const [k, x] of at.entries())
          if (k >= i && x.opens && !x.opens.branch) taken.delete(x.opens.choice);
      last = i;
      if (ev.branch) {
        const { choice, branch } = at[i].opens;
        const was = taken.get(choice);
        // Once a branch is taken, those after it are passed over, unasked.
        if (branch && was !== undefined && !(choice === 'before' && was === 0)) continue;
        taken.set(choice, ev.held ? branch : undefined);
        const asked = at[i + 1]?.goesOn ? i + 1 : i;
        if (asked !== i) last = asked;
        if (ps[asked].type === 'sb_if') {
          const m = mark(asked);
          m.held = (m.held ?? 0) + (ev.held ? 1 : 0);
          m.count++;
          m.ms += ev.ms ?? 0;
          if (asked !== i) mark(i).count++;
        } else if (ev.held) mark(i).count++;
        if (ev.warn?.length) mark(asked).warn.push(...ev.warn);
        continue;
      }
      const m = mark(i);
      m.count++;
      m.ms += ev.ms ?? 0;
      if (ev.status === 'failed') m.status = 'failed';
      else if (ev.status === 'soft-failed' && m.status !== 'failed') m.status = 'soft';
      if (ev.warn) m.warn.push(...ev.warn);
    }
    return { marks, last, reached, at };
  }
  /**
   * The log view's marks for one step: its phrase events (with the warnings logged while each ran),
   * whether each inline if held, and its time. A phrase that no pass came to, in a branch the run did not
   * take, is faded.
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
    const { marks, at } = follow(line, run.phrases ?? []);
    const decided = new Set(at.flatMap((x, i) => (marks[i] && x.opens ? [x.opens.choice] : [])));
    ps.forEach((p, i) => {
      const { in: inside, opens } = at[i];
      const passedOver =
        inside.some((x) => decided.has(x.choice)) || (opens?.branch && decided.has(opens.choice));
      p.runMark_ = marks[i] ?? (passedOver && !ranIn(i) ? { status: 'skipped' } : undefined);
    });
    /** Whether anything of the same branch ran: a phrase that logs nothing (a loop, an answer to a Dialog) ran with it. */
    function ranIn(i) {
      const key = JSON.stringify(at[i].in);
      return !at[i].opens && marks.some((m, k) => m && JSON.stringify(at[k].in) === key);
    }
    paintSoon(line.workspace);
  }
  /** While a run goes: the phrases of the running step done so far, the one being run, how long it has taken. */
  function markLive(line, live) {
    const ps = phrasesOf(line);
    const { marks, last, reached } = live ? follow(line, live.phrases ?? []) : { marks: [], last: -1 };
    const now = live ? ps.findIndex((_, i) => i > last && reached(i)) : -1;
    ps.forEach((p, i) => {
      p.liveMark_ =
        live && i <= last && (marks[i] || reached(i))
          ? { state: 'done' }
          : i === now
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
  };
})();
