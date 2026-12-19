/* The tutorial runner: plays a shipped tutorial (the program serves them, `pbTutorialList`) in the
   Workbench window with no agent driving it. Each step is a card placed beside its target, with the
   target outlined (the in-window highlight and label style; never a modal, Q27), and waits for the
   person: a step with `until` goes on by itself once that is true; Next, Back and Stop are on the
   card. One step at a time, never ahead of the person (Dan, the agent-driven tour). Progress is kept
   in this browser (localStorage), never in the project. An agent can start, move and stop a
   tutorial through tutorial.* ops; it cannot write one. */
(() => {
  const $ = (s) => document.querySelector(s);
  const KEY = 'pb.tutorial.v1';
  const card = document.createElement('aside');
  card.id = 'tutorial-card';
  card.className = 'tutorial-card';
  card.hidden = true;
  card.setAttribute('aria-live', 'polite');
  card.innerHTML = `<div class="muted" id="tutorial-where"></div><h3 id="tutorial-title"></h3><p id="tutorial-text"></p>
    <p id="tutorial-wait" class="muted" hidden>Waiting for you to do this…</p>
    <menu><button type="button" id="tutorial-back">Back</button><button type="button" id="tutorial-next">Next</button><button type="button" id="tutorial-stop">Stop</button></menu>`;
  document.body.append(card);
  let run = null; // { id, step }
  /** The shipped tutorials, as the program serves them. */
  const tutorials = {
    all: () => window.pbTutorialList ?? [],
    get: (id) => (window.pbTutorialList ?? []).find((t) => t.id === id),
  };
  let timer;

  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}');
    } catch {
      return {};
    }
  };
  const write = (v) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(v));
    } catch {}
  };
  const tut = () => (run ? tutorials.get(run.id) : null);

  /** Whether the step's `until` holds now. */
  function done(s) {
    const u = s.until;
    if (!u) return true;
    if (u.selector) return !!$(u.selector);
    const sc = window.pbScratch;
    if (u.scratchBlock)
      return !!sc
        ?.ws()
        ?.getAllBlocks(false)
        .some((b) => b.type === u.scratchBlock);
    if (u.scratchSentence) {
      const re = new RegExp(u.scratchSentence, 'i');
      return !!sc?.sentences().some((x) => re.test(x));
    }
    return true;
  }
  function unmark() {
    for (const el of document.querySelectorAll('.pb-tut-target')) el.classList.remove('pb-tut-target');
    for (const el of document.querySelectorAll('.pb-tut-show')) el.classList.remove('pb-tut-show');
  }
  function draw() {
    clearInterval(timer);
    clearTimeout(timer);
    unmark();
    const t = tut();
    card.classList.remove('listing');
    if (!t) {
      card.hidden = true;
      return;
    }
    const s = t.steps[run.step];
    if (s.scratch) window.pbScratch?.open();
    // Parts the card talks about besides its target are shown while it is up (the tab strip even
    // with no file open: Grok r4).
    for (const sel of s.show ?? []) $(sel)?.classList.add('pb-tut-show');
    const target = s.target ? $(s.target) : null;
    if (target) {
      window.pbShell?.reveal(target);
      target.classList.add('pb-tut-target');
    }
    $('#tutorial-where').textContent = `${t.title} · step ${run.step + 1} of ${t.steps.length}`;
    $('#tutorial-title').textContent = s.title;
    $('#tutorial-text').textContent = s.text;
    $('#tutorial-back').disabled = run.step === 0;
    const last = run.step === t.steps.length - 1;
    $('#tutorial-next').textContent = last ? 'Finish' : 'Next';
    card.hidden = false;
    place(target);
    const ok = () => {
      const d = done(s);
      $('#tutorial-wait').hidden = d;
      $('#tutorial-next').disabled = !d;
      return d;
    };
    // A step that waits for the person goes on by itself once they have done it. If it is already
    // done when it shows (a typed step starts out as a click, so "write a click step" holds at
    // once: Grok r5), it goes on after a moment to read it, never stays waiting for Next.
    if (!ok())
      timer = setInterval(() => {
        if (ok()) {
          clearInterval(timer);
          if (!last) next();
        }
      }, 400);
    else if (s.until && !last) {
      const here = run.step;
      timer = setTimeout(() => {
        if (run.step === here && ok()) next();
      }, 1500);
    }
    write({ ...read(), [t.id]: { step: run.step }, current: { id: run.id, step: run.step } });
    window.pbReportGui?.();
  }
  /** Beside the target, inside the window. */
  function place(target) {
    const r = target?.getBoundingClientRect();
    const w = 320;
    let left = r ? r.right + 12 : window.innerWidth / 2 - w / 2;
    if (left + w > window.innerWidth - 8) left = Math.max(8, (r?.left ?? 0) - w - 12);
    if (left < 8) left = 8;
    const top = Math.min(Math.max(8, r ? r.top : 80), window.innerHeight - 220);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }
  function start(id, from = 0) {
    const t = tutorials.get(id);
    if (!t) throw new Error(`no tutorial "${id}" (tutorial.list lists them)`);
    run = { id, step: Math.max(0, Math.min(from, t.steps.length - 1)) };
    draw();
    return state();
  }
  function next() {
    const t = tut();
    if (!t) throw new Error('no tutorial is running');
    if (!done(t.steps[run.step])) throw new Error('this step waits for the person to do it first');
    if (run.step === t.steps.length - 1) return stop(true);
    run.step++;
    draw();
    return state();
  }
  function back() {
    if (!run) throw new Error('no tutorial is running');
    run.step = Math.max(0, run.step - 1);
    draw();
    return state();
  }
  function stop(finished = false) {
    const t = tut();
    if (t && finished) write({ ...read(), [t.id]: { step: t.steps.length - 1, done: true }, current: null });
    else write({ ...read(), current: null });
    run = null;
    draw();
    window.pbReportGui?.();
    return state();
  }
  /** Every tutorial in the same in-place card, to pick one (no modal, Q27). */
  function list() {
    stop();
    const prog = read();
    $('#tutorial-where').textContent = 'Tutorials';
    $('#tutorial-title').textContent = 'Pick a tutorial';
    const text = $('#tutorial-text');
    text.textContent = '';
    const ul = document.createElement('ul');
    ul.className = 'tutorial-list';
    for (const t of tutorials.all()) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${t.title}${prog[t.id]?.done ? ' ✓' : ''}`;
      b.addEventListener('click', () => start(t.id));
      li.append(b);
      ul.append(li);
    }
    text.append(ul);
    $('#tutorial-wait').hidden = true;
    $('#tutorial-back').disabled = true;
    $('#tutorial-next').disabled = true;
    card.hidden = false;
    card.classList.add('listing');
    place(null);
    return { listed: tutorials.all().length };
  }
  function state() {
    const t = tut();
    if (!t) return { running: null, progress: read() };
    const s = t.steps[run.step];
    return {
      running: t.id,
      title: t.title,
      step: run.step + 1,
      of: t.steps.length,
      stepTitle: s.title,
      waiting: !done(s),
    };
  }
  $('#tutorial-next').addEventListener('click', () => {
    try {
      next();
    } catch (e) {
      window.pbApp?.status(e.message, true);
    }
  });
  $('#tutorial-back').addEventListener('click', () => back());
  $('#help-tutorial')?.addEventListener('click', () => start('workbench'));
  $('#help-tutorials')?.addEventListener('click', () => list());
  $('#tutorial-stop').addEventListener('click', () => (run ? stop() : (card.hidden = true)));
  window.addEventListener('resize', () => run && place($(tut().steps[run.step].target)));

  /**
   * The mini tutorial for a block: its own kind's, else the nearest block around it that has one
   * (a pill or a query part inside a step opens the step's), so every block offers one.
   */
  function tutorialFor(block) {
    for (let b = block; b; b = b.getParent?.()) {
      const id = `block:${b.type}`;
      if (tutorials.get(id)) return id;
    }
    return null;
  }
  /** The one block the person has selected, for the canvas's own menu. */
  const selectedBlock = () => {
    const ed = window.pbSelection?.editors?.get('canvas');
    const ids = ed?.sel?.state?.().ids ?? [];
    return ids.length === 1 ? ed.ws.getBlockById(ids[0]) : null;
  };
  // "Show me how" on any block (Grok r2, HCR 72): its own mini tutorial. Also in the canvas's own
  // menu while one block is selected, so a right-click just beside a block still offers it.
  const CM = window.Blockly?.ContextMenuRegistry;
  const reg = CM?.registry;
  if (reg && !reg.getItem('pb-tutorial'))
    reg.register({
      id: 'pb-tutorial',
      scopeType: CM.ScopeType.BLOCK,
      displayText: 'Show me how',
      preconditionFn: (scope) => (tutorialFor(scope.block ?? scope.focusedNode) ? 'enabled' : 'hidden'),
      callback: (scope) => start(tutorialFor(scope.block ?? scope.focusedNode)),
      weight: -1,
    });
  if (reg && !reg.getItem('pb-tutorial-selected'))
    reg.register({
      id: 'pb-tutorial-selected',
      scopeType: CM.ScopeType.WORKSPACE,
      displayText: () => {
        const b = selectedBlock();
        return `Show me how: ${tutorials.get(tutorialFor(b))?.title.replace(/^How the "|" block works$/g, '') ?? ''}`;
      },
      preconditionFn: () => (tutorialFor(selectedBlock()) ? 'enabled' : 'hidden'),
      callback: () => start(tutorialFor(selectedBlock())),
      weight: -1,
    });

  async function drive(e) {
    if (e.start) return start(e.start, e.step ? e.step - 1 : 0);
    if (e.next) return next();
    if (e.back) return back();
    if (e.stop) return stop();
    return state();
  }
  (window.pbGuiHandlers ??= {}).tutorial = drive;
  // A tutorial the person was in when the page reloaded picks up where it was.
  const was = read().current;
  if (was?.id) setTimeout(() => tutorials.get(was.id) && start(was.id, was.step), 500);
  window.pbTutorial = { start, next, back, stop, state, drive, tutorialFor };
})();
