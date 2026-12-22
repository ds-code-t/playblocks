/* The scratch area: a canvas to try blocks and learn them, separate from
   the project's tests and never saved into the project. It is a panel over the canvas with its own
   Blockly workspace and the same block menu, marked "not saved". What is on it is kept in this
   browser (localStorage) across reloads until the person clears it; nothing is ever
   written under the project. "Try on the page" runs its sentence steps on the open session through
   the ordinary `step` op, as the Try box does. The examples gallery opens here too: its examples are
   the grammar's own sentence forms (`gallery.list`, made by the program from the grammar in force),
   loaded into the scratch area and played on the page open in the session with a log that says what
   happened. */
(() => {
  const $ = (s) => document.querySelector(s);
  const KEY = 'pb.scratch.v1';
  const store = {
    get() {
      try {
        return JSON.parse(localStorage.getItem(KEY) || 'null');
      } catch {
        return null;
      }
    },
    set(v) {
      try {
        if (v) localStorage.setItem(KEY, JSON.stringify(v));
        else localStorage.removeItem(KEY);
      } catch {}
    },
  };
  const panel = document.createElement('section');
  panel.id = 'scratch-panel';
  panel.className = 'doc-view';
  panel.setAttribute('aria-label', 'Scratch area (not saved)');
  panel.innerHTML = `<header class="def-head"><strong>Scratch area</strong>
    <span class="muted" title="Nothing here is written into your project. It stays in this browser until you clear it.">not saved · stays in this browser</span>
    <span class="spacer"></span><span id="scratch-note" class="muted" role="status"></span>
    <button type="button" id="scratch-try" title="Run the sentence steps here on the open page">Try on the page</button>
    <button type="button" id="scratch-clear" title="Take everything off the scratch area">Clear</button>
    </header>
    <div id="gallery-bar" hidden><div class="gallery-head"><strong id="gallery-title">Examples</strong>
      <span class="muted">Pick one: it opens here, never in your project. Run plays it on a small page and says what happened.</span>
      <span class="spacer"></span><button type="button" id="gallery-run" title="Play the example on its page, line by line">▶ Run it</button></div>
      <div id="gallery-list" role="list"></div><p id="gallery-about" class="muted"></p><ol id="gallery-log" aria-live="polite"></ol></div>
    <div id="scratch-ws"></div>`;
  $('main')?.append(panel);
  let ws;
  const changes = new Set();

  function keep() {
    if (!ws) return;
    store.set(window.Blockly.serialization.workspaces.save(ws));
  }
  /** The scratch area's root: the steps inside it are the ones tried; it is there even when cleared. */
  function root() {
    const B = window.pbBlocks;
    let r = ws.getTopBlocks(false).find((t) => t.type === 'pb_holder');
    if (!r) {
      r = ws.newBlock('pb_holder');
      r.initSvg();
      r.render();
      r.moveBy(16, 16);
    }
    B.setRoot(ws, r, 'Scratch area · not saved');
    return r;
  }
  function ensure() {
    if (ws) return ws;
    // No toolbox: blocks come from the profile's tree, dropped or added here while this tab shows.
    ws = window.Blockly.inject('scratch-ws', {
      theme: window.pbTheme,
      trashcan: true,
      zoom: { controls: true, wheel: true, startScale: 0.9 },
      move: { scrollbars: true, drag: true, wheel: false },
    });
    window.pbBlocks.enableNesting?.(ws);
    window.pbSentence.watch(ws);
    window.pbLook.watch(ws);
    // Everything on it is kept as it lies (browser storage), loose values too.
    window.pbBlocks.watchRoot(ws, { keepsLoose: true });
    const saved = store.get();
    if (saved)
      try {
        window.Blockly.serialization.workspaces.load(saved, ws);
      } catch {
        store.set(null);
      }
    root();
    ws.addChangeListener((e) => {
      if (e.isUiEvent) return;
      keep();
      for (const f of changes) f();
    });
    return ws;
  }
  /** The sentence steps in the scratch area's root, top to bottom (a typed step's text; a sentence
      step or run block keeps its sentence once it has one). A block left loose beside it is not tried. */
  function sentences() {
    if (!ws) return [];
    const out = [];
    for (const b of root().getDescendants(true)) {
      let s;
      if (b.type === 'pb_step') s = b.getFieldValue('SENTENCE');
      else if (b.type === 'pb_line') s = b.sentence_();
      else if (b.type === 'pb_run') s = window.pbBlocks.getData?.(b)?.sentence ?? b.sentence_?.();
      if (s?.trim()) out.push(s.trim());
    }
    return out;
  }
  function state() {
    return {
      open: isOpen(),
      blocks: ws
        ? ws.getAllBlocks(false).map((b) => b.type)
        : (store.get()?.blocks?.blocks ?? []).map((b) => b.type),
      sentences: sentences(),
      saved: 'never into the project; kept in this browser until cleared',
    };
  }
  // A tab of the main area like any other: closed with its ✕, what is on it kept in this browser.
  const handler = {
    kind: 'scratch',
    label: 'Scratch area',
    title: 'Scratch area: not saved, kept in this browser',
    dirty: () => false,
    show() {
      panel.classList.add('on');
      ensure();
      window.Blockly.svgResize(ws);
    },
    hide() {
      panel.classList.remove('on');
      $('#gallery-bar').hidden = true;
    },
    save: async () => {},
  };
  const isOpen = () => panel.classList.contains('on');
  function open() {
    window.pbTabs.openDoc('scratch', handler);
    window.pbReportGui?.();
    return state();
  }
  async function close() {
    if (window.pbTabs.state().tabs.some((t) => t.file === 'scratch')) await window.pbTabs.close('scratch');
    window.pbReportGui?.();
    return state();
  }
  function clear() {
    ensure().clear();
    root();
    store.set(null);
    $('#scratch-note').textContent = 'Cleared.';
    return state();
  }
  async function tryOnPage() {
    const list = sentences();
    if (!list.length) throw new Error('no sentence step on the scratch area yet');
    for (const sentence of list) {
      await window.pbApi.call('step', { sentence });
      $('#scratch-note').textContent = `Ran: ${sentence}`;
    }
    return { ran: list };
  }
  // ---- the examples gallery: opened on request, played with a narrated log ----
  // Asked of the program when the page loads and each time the gallery opens, so a word or a
  // template the project adds shows.
  let examples = [];
  const loadGallery = () =>
    window.pbApi
      .call('gallery.list')
      .then((r) => {
        examples = r;
      })
      .catch(() => {});
  window.pbGallery = {
    all: () => examples,
    of: (type) => examples.filter((e) => e.blocks.includes(type)),
  };
  void loadGallery();
  let shown = null;
  /** Examples of a block type (or every example); given examples of a definition, those. */
  async function openGallery(type, given) {
    if (!given) await loadGallery();
    const list = given ?? (type ? window.pbGallery.of(type) : window.pbGallery.all());
    open();
    const bar = $('#gallery-bar');
    bar.hidden = false;
    const name = given
      ? type
      : type
        ? (window.pbBlockCatalog?.blocks.find((b) => b.type === type)?.name ?? type)
        : '';
    $('#gallery-title').textContent = name ? `Examples: ${name}` : 'Examples';
    const box = $('#gallery-list');
    box.innerHTML = '';
    for (const ex of list.length ? list : window.pbGallery.all()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'listitem');
      b.textContent = ex.title;
      b.title = ex.about;
      b.addEventListener('click', () => loadExample(ex));
      box.append(b);
    }
    if (list[0]) loadExample(list[0]);
    window.Blockly.svgResize(ws);
    return { examples: list.map((e) => e.id) };
  }
  /** An example's lines as blocks in the scratch area: an indented line goes under the line above it. */
  async function loadExample(ex) {
    shown = ex;
    for (const b of $('#gallery-list').children)
      b.setAttribute('aria-current', String(b.textContent === ex.title));
    $('#gallery-about').textContent = ex.about;
    $('#gallery-log').innerHTML = '';
    const w = ensure();
    w.clear();
    const r = root();
    let lastTop = null;
    let lastNested = null;
    let tail = r.getInput('BODY').connection;
    for (const raw of ex.lines) {
      const nested = /^\s{2}/.test(raw);
      const line = await window.pbSentence.lineFromText(w, raw.trim());
      if (nested && lastTop) {
        const into = lastNested ? lastNested.nextConnection : lastTop.getInput('THEN')?.connection;
        into?.connect(line.previousConnection);
        lastNested = line;
      } else {
        tail.connect(line.previousConnection);
        tail = line.nextConnection;
        lastTop = line;
        lastNested = null;
      }
      line.refresh_?.();
    }
    for (const b of w.getAllBlocks(false)) b.queueRender?.();
    keep();
    return { loaded: ex.id };
  }
  const say = (text, cls = '') => {
    const li = document.createElement('li');
    li.className = cls;
    li.textContent = text;
    $('#gallery-log').append(li);
    return li;
  };
  /** What the runner did, in plain words. */
  function narrate(done) {
    let under = 'if';
    for (const d of done ?? []) {
      if (/^(if|elseif|else):/.test(d)) under = d.split(':')[0] === 'else' ? 'else' : 'if';
      if (d === 'if:held' || d === 'elseif:held') say('  the if held', 'held');
      else if (d === 'if:not held' || d === 'elseif:not held') say('  the if did not hold', 'not-held');
      else if (d === 'else:held') say('  the else ran, because the if did not hold', 'held');
      else if (d === 'else:not held') say('  the else is skipped, because the if held', 'skipped');
      else if (d.startsWith('skipped '))
        say(
          `  skipped "${d.slice(8)}": ${under === 'else' ? 'it stands under the else, which did not run' : 'its if did not hold'}`,
          'skipped',
        );
      else if (d.startsWith('log: ')) say(`  log: ${d.slice(5)}`, 'log');
      else say(`  did: ${d}`);
    }
  }
  const lastHeld = (done) => {
    const c = [...(done ?? [])].reverse().find((d) => /^(if|elseif|else):/.test(d));
    return c ? c.endsWith(':held') : true;
  };
  const mark = (b, cls) => {
    const g = b.getSvgRoot?.();
    g?.classList.remove('sb-ran', 'sb-skipped', 'sb-failed');
    if (cls) g?.classList.add(cls);
  };
  async function runExample() {
    if (!ws) return { ran: [] };
    $('#gallery-log').innerHTML = '';
    window.pbLook.clear(ws);
    const sessions = await window.pbApi.call('session.list').catch(() => []);
    if (!sessions.length) await window.pbApi.call('session.start', { url: 'about:blank' });
    const ran = [];
    // Each line in order; nested lines only when the line above them held; an else line only when
    // the if line before it did not.
    const walk = async (first, enabled) => {
      let prevHeld = null;
      for (let b = first; b; b = b.getNextBlock()) {
        if (b.type !== 'pb_line') continue;
        const text = b.sentence_();
        const isElse = /^else\b/.test(text.trim());
        const run = enabled && !(isElse && prevHeld === true);
        if (!run) {
          say(`${text}  (skipped${isElse && prevHeld ? ': the if above held' : ''})`, 'skipped');
          mark(b, 'sb-skipped');
          await walk(b.getInputTargetBlock('THEN'), false);
          prevHeld = isElse ? null : prevHeld;
          continue;
        }
        say(text.length > 90 ? `${text.slice(0, 87)}…` : text, 'line');
        let held = true;
        // While it runs a light sweeps over it; after, the phrases it ran are marked and the rest faded.
        const t0 = Date.now();
        window.pbLook.markLive(b, { phrases: [], elapsed: 0 });
        const tick = setInterval(
          () => window.pbLook.markLive(b, { phrases: [], elapsed: Date.now() - t0 }),
          500,
        );
        try {
          const [r] = await window.pbApi.call('step', { sentence: text });
          narrate(r.done);
          held = isElse ? true : lastHeld(r.done);
          mark(b, 'sb-ran');
          ran.push(text);
          const phrases = (r.done ?? [])
            .filter((x) => typeof x === 'string' && !/^(log:|skipped |group)/.test(x))
            .map((phrase) => {
              const [, branch, held] = /^(if|else|else if):(held|not held)$/.exec(phrase) ?? [];
              return branch
                ? { phrase, branch: branch === 'if' ? 'if' : 'else', held: held === 'held' }
                : { phrase, status: 'passed' };
            });
          window.pbLook.markRun(b, { ms: Date.now() - t0, phrases });
        } catch (e) {
          say(`  failed: ${e.message}`, 'failed');
          mark(b, 'sb-failed');
          window.pbLook.markRun(b, { ms: Date.now() - t0, phrases: [] });
          return false;
        } finally {
          clearInterval(tick);
          window.pbLook.markLive(b, undefined);
        }
        const nested = b.getInputTargetBlock('THEN');
        if (nested) {
          if (!held) say('  the steps under it are skipped', 'skipped');
          if ((await walk(nested, held)) === false) return false;
        }
        prevHeld = /^if\b/.test(text.trim()) ? held : null;
      }
      return true;
    };
    await walk(root().getInputTargetBlock('BODY'), true);
    say(ran.length ? 'Done.' : 'Nothing ran.', 'done');
    return { ran, example: shown?.id };
  }
  $('#gallery-run').addEventListener('click', () =>
    runExample().catch((e) => {
      say(e.message, 'failed');
      window.pbApp?.status(e.message, true);
    }),
  );
  $('#help-gallery')?.addEventListener('click', () => openGallery());
  // Right-click ▸ Show examples on any block the gallery has examples of.
  const reg = window.Blockly.ContextMenuRegistry.registry;
  if (!reg.getItem('pb_show_examples'))
    reg.register({
      id: 'pb_show_examples',
      scopeType: window.Blockly.ContextMenuRegistry.ScopeType.BLOCK,
      displayText: 'Show examples',
      preconditionFn: (sc) => (sc.block && window.pbGallery.of(sc.block.type).length ? 'enabled' : 'hidden'),
      callback: (sc) => openGallery(sc.block.type),
      weight: 5,
    });
  $('#help-scratch')?.addEventListener('click', () => open());
  $('#scratch-clear').addEventListener('click', clear);
  $('#scratch-try').addEventListener('click', () =>
    tryOnPage().catch((e) => {
      $('#scratch-note').textContent = e.message;
      window.pbApp?.status(e.message, true);
    }),
  );
  async function drive(e) {
    if (e.gallery !== undefined) return openGallery(e.gallery || undefined);
    if (e.example) {
      await loadGallery();
      const ex = window.pbGallery.all().find((x) => x.id === e.example);
      if (!ex) throw new Error(`no example "${e.example}"`);
      await openGallery(ex.blocks[0]);
      await loadExample(ex);
      return e.run ? runExample() : state();
    }
    if (e.clear) clear();
    if (e.close) return close();
    if (e.open) return open();
    return state();
  }
  (window.pbGuiHandlers ??= {}).scratch = drive;
  window.pbScratch = {
    openGallery,
    runExample,
    open,
    close,
    clear,
    state,
    sentences,
    tryOnPage,
    drive,
    onChange: (f) => changes.add(f),
    ws: () => ws,
  };
})();
