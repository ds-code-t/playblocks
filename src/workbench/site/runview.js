/* The flip book's tab: a run of the open spec, moment by moment (the component both sites share,
   src/views), with Pick on. One tab for every way in: Picture shows the pages the steps of the latest
   run met, Runs opens the run the log view shows at its failure with the latest one beside it, and a
   test's right-click opens its last run. An element clicked on a page becomes a step after the step
   at the playhead; right-click offers the check that it is there, the options a list must have, and
   the check of the page itself. How an element is named, and every line written, is the program's
   (`frames.pick`). A step added is an ordinary step: the spec keeps nothing of the run. */
(() => {
  const { call } = window.pbApi;
  const { html, render: draw } = window.pbLit;
  const $ = (s) => document.querySelector(s);
  const app = () => window.pbApp;
  const status = (t, bad) => app()?.status(t, bad);
  const ws = () => window.pbWorkspace;
  const log = () => window.pbLogView;
  const book = $('#flip-book');
  const TAB = 'flip';
  /** The runs of the spec that is open: one for each test, and the one shown. */
  const state = { tests: [], test: null, adding: false };

  // ---------- the blocks a run's steps came from ----------

  const isStep = (b) =>
    log()
      .stepBlocks()
      .some((x) => x.b === b);
  const testOf = (b) => {
    for (let x = b; x; x = x.getSurroundParent?.() || x.getParent?.()) if (x.type === 'pb_test') return x;
    return null;
  };
  const testBlock = (title) =>
    ws()
      .getAllBlocks(false)
      .find((b) => b.type === 'pb_test' && b.getFieldValue('TITLE') === title);
  const blocksSaying = (sentence) =>
    log()
      .stepBlocks()
      .filter(({ b, test }) => test === state.test.title && log().sentenceOf(b) === sentence)
      .map(({ b }) => b);
  const stepsSaying = (title) => book.run.moments.steps.filter((s) => s.title === title);
  /** The block a step of the run was: the k-th that says it, the last when a loop ran it again. */
  function blockOfStep(step) {
    const blocks = blocksSaying(step.title);
    const k = stepsSaying(step.title).findIndex((s) => s.st === step.st);
    return blocks[Math.min(k, blocks.length - 1)] ?? null;
  }
  /** The step of the run a block was. */
  function stepOfBlock(b) {
    const said = log().sentenceOf(b);
    return stepsSaying(said)[Math.max(0, blocksSaying(said).indexOf(b))];
  }

  /** Add a step after the one at the playhead, or at the end of the test. */
  function addStep(sentence, step = book.moment?.step) {
    const anchor = step && blockOfStep(step);
    const b = ws().newBlock('pb_step');
    b.setFieldValue(sentence, 'SENTENCE');
    for (const d of b.getDescendants(false)) d.initSvg();
    b.render();
    let to = anchor?.nextConnection;
    if (!to) {
      const t = testBlock(state.test.title);
      let last = t?.getInputTargetBlock('BODY');
      while (last?.getNextBlock()) last = last.getNextBlock();
      to = last ? last.nextConnection : t?.getInput('BODY')?.connection;
    }
    to?.connect(b.previousConnection);
    state.adding = true;
    b.select();
    state.adding = false;
    status(`Added: ${sentence}${anchor ? ` (after step ${step.st})` : ''}. Save to keep it.`);
  }

  // ---------- opening a run ----------

  const tab = {
    kind: 'flip',
    label: 'Flip book',
    title: 'A run, moment by moment: its pictures, the pages its steps met and its log',
    dirty: () => false,
    show() {
      $('#flipbook').classList.add('on');
    },
    hide() {
      $('#flipbook').classList.remove('on');
      book.stop();
      $('#flip-menu').hidden = true;
    },
    async save() {},
  };

  /** Show a test's run, at a moment. */
  async function show(test, { at, view, beside } = {}) {
    await window.pbViews.ready;
    state.test = test;
    const id = `${test.launch}/${test.dir}`;
    book.source ??= window.pbViews.recordSource({ base: '/dashboard/', token: window.PB.token });
    const [others] = await call('runs.beside', { run: id });
    book.others = others;
    tab.label = `Flip book: ${test.title}`;
    window.pbTabs.openDoc(TAB, tab);
    draw(
      html`${state.tests.map((x) => html`<option value=${x.id} ?selected=${x === test}>${x.title}</option>`)}`,
      $('#flip-test'),
    );
    const when = test.startedAt
      ? new Date(test.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
    $('#flip-title').textContent = `Run of ${when} · ${test.title} · ${test.status}`;
    $('#flip-diagnosis').hidden = test.status === 'passed';
    await book.open(id, { at, view, beside: beside && (others[beside] ? beside : 'pass') });
  }

  /**
   * Open the flip book at the selected step or test: its latest run, or the launch given. Says so
   * when the spec has not been run.
   */
  async function open({ title, view, launch, beside, at } = {}) {
    const file = app()?.state.file;
    if (!file) return status('Open a spec first.', true);
    try {
      const [d] = await call('runs.log', { file, ...(launch ? { launch } : {}) });
      state.tests = d.tests;
      const sel = window.Blockly.getSelected?.();
      const want = title ?? (sel && testOf(sel)?.getFieldValue('TITLE'));
      const test =
        d.tests.find((t) => t.title === want) ?? d.tests.find((t) => t.status !== 'passed') ?? d.tests[0];
      if (!test || (want && test.title !== want))
        return status(
          `No run ${want ? `of "${want}"` : 'of this spec'} yet: run the test once, and each step keeps its picture and the page it met.`,
          true,
        );
      await show(test, { view, beside, at: test.status === 'passed' ? undefined : at });
      const step = !at && sel && isStep(sel) && stepOfBlock(sel);
      if (step) book.goStep(step.st);
      status('');
    } catch (e) {
      status(e.message, true);
    }
  }

  // ---------- a pick ----------

  const ask = (d, more = {}) =>
    call('frames.pick', {
      launch: d.run.launch,
      frame: d.page.frame,
      contexts: d.place,
      ...(d.ref ? { ref: d.ref } : d.x === undefined ? {} : { x: d.x, y: d.y }),
      ...more,
    }).then(([r]) => r);

  async function picked(d) {
    let r;
    try {
      r = await ask(d);
    } catch (e) {
      return status(e.message, true);
    }
    book.picked = { box: r.box, text: [r.line, r.thing ? `→ ${r.thing}` : r.problem].filter(Boolean) };
    if (!d.right) {
      if (r.thing) return addStep(r.step, d.step);
      status(r.problem, true);
      if (!r.find) return;
    }
    const menu = $('#flip-menu');
    menu.style.left = `${d.client.x}px`;
    menu.style.top = `${d.client.y}px`;
    menu.hidden = false;
    $('#flip-required').hidden = !r.thing;
    $('#flip-define').hidden = !r.find;
    const choose = (id, fn) => {
      $(id).onclick = () => {
        menu.hidden = true;
        fn();
      };
    };
    choose('#flip-required', () => (r.options ? requireOptions(d, r) : addStep(r.require, d.step)));
    choose('#flip-checkpage', () => addStep(r.page, d.step));
    choose('#flip-define', () => define(r));
  }

  /** The options a list must have: tick them, then add the check. */
  function requireOptions(d, r) {
    const dlg = $('#flip-options-dialog');
    $('#flip-options-title').textContent = `Required options of ${r.thing}`;
    draw(
      html`${r.options.map(
        (o, k) =>
          html`<li><label><input type="checkbox" class="flip-opt" data-k=${String(k)} .checked=${true}> <span class="opt-pill">${o}</span></label></li>`,
      )}`,
      $('#flip-options-list'),
    );
    $('#flip-options-exact').checked = false;
    $('#flip-options-case').checked = false;
    let check = '';
    const preview = async () => {
      const options = [...dlg.querySelectorAll('.flip-opt:checked')].map(
        (x) => r.options[Number(x.dataset.k)],
      );
      const said = options.length
        ? await ask(d, {
            options,
            exactly: $('#flip-options-exact').checked,
            'any-case': $('#flip-options-case').checked,
          })
        : undefined;
      check = said?.require ?? '';
      $('#flip-options-preview').textContent = check || 'Tick at least one option.';
    };
    dlg.oninput = preview;
    preview();
    dlg.showModal();
    dlg.onclose = () => {
      if (dlg.returnValue === 'ok' && check) addStep(check, d.step);
    };
  }

  /** What nothing names alone gets a type of the project's own, found by what the page says of it. */
  async function define(r) {
    const name = window.prompt(`A type for ${r.line}, found by ${r.find}: its name`, '');
    if (!name?.trim()) return;
    try {
      await call('defs.add', {
        at: 'project',
        kind: 'element type',
        key: name.trim(),
        value: { query: r.find },
      });
      await window.pbOpenType(name.trim());
    } catch (e) {
      status(e.message, true);
    }
  }

  // ---------- the diagnosis of a failed run ----------

  async function diagnosis() {
    const t = state.test;
    const id = `${t.launch}/${t.dir}`;
    let d;
    try {
      const [r] = await call('records.open', { id });
      d = r.diagnosis ?? { text: '', files: [] };
    } catch (e) {
      return status(e.message, true);
    }
    const base = `/dashboard/records/${t.launch}/${t.dir}/`;
    $('#diag-title').textContent = `Diagnosis · ${t.title}`;
    const shown = d.files.filter((f) => !/\/\d+\.jpg$/.test(f) && f !== 'diagnosis/screen');
    draw(
      html`${
        shown.length
          ? html`<p>${shown.map((f) => html`<a href=${`${base}${f}?t=${window.PB.token}`} target="_blank" rel="noopener">${f.slice(10)}</a> `)}</p>`
          : html`<p class="muted">No failure recording for this run (setting <code>diagnosis</code>: light or full).</p>`
      }`,
      $('#diag-files'),
    );
    $('#diag-text').textContent = d.text || 'No diagnosis.md for this run.';
    $('#diag-perf').hidden = !d.files.includes('diagnosis/perf-trace.json.gz');
    $('#diag-perf').onclick = async () => {
      $('#diag-perf').disabled = true;
      try {
        const [p] = await call('records.open', { id, perf: true });
        $('#diag-text').textContent = `${d.text}\n\n## Performance findings\n\n${p.diagnosis.perf}`;
      } catch (e) {
        status(e.message, true);
      } finally {
        $('#diag-perf').disabled = false;
      }
    };
    $('#diag-dialog').showModal();
  }

  // ---------- wiring ----------

  book.addEventListener('fb-pick', (e) => picked(e.detail));
  // The place a step stands in is found on the page, and the rest of it dimmed.
  book.addEventListener('fb-moment', async ({ detail: d }) => {
    $('#flip-accept').hidden = !d.page?.check;
    if (!d.page || !d.place.length) return;
    const r = await ask(d).catch((x) => ({ problem: x.message }));
    if (book.moment?.page?.e === d.page.e)
      book.scope = r.scope ?? (r.problem ? { problem: r.problem } : undefined);
  });
  $('#flip-accept').addEventListener('click', async () => {
    const { page } = book.moment;
    try {
      const [r] = await call('frozen.accept', {
        check: page.check,
        launch: book.run.launch,
        frame: page.frame,
      });
      book.savedAgain(page.check);
      status(`Saved as the new page for "${page.check}": ${r.saved}`);
    } catch (e) {
      status(e.message, true);
    }
  });
  $('#flip-diagnosis').addEventListener('click', diagnosis);
  $('#flip-test').addEventListener('change', (e) => {
    const t = state.tests.find((x) => x.id === e.target.value);
    if (t) show(t, { view: book.view }).catch((x) => status(x.message, true));
  });
  $('#flip-insert').addEventListener('click', () => {
    const sentence = $('#flip-sentence').value.trim();
    if (!sentence) return status('Type the step to add first', true);
    addStep(sentence);
    $('#flip-sentence').value = '';
  });
  $('#mode-picture').addEventListener('click', () => open({ view: 'page' }));
  $('#runs').addEventListener('click', () =>
    open({ launch: $('#log-run')?.value || undefined, view: 'page', beside: 'latest', at: 'failure' }),
  );
  const hideMenu = (e) => {
    if (e.type === 'keydown' ? e.key === 'Escape' : !e.target.closest?.('#flip-menu'))
      $('#flip-menu').hidden = true;
  };
  document.addEventListener('keydown', hideMenu);
  document.addEventListener('pointerdown', hideMenu);
  // A step block selected while the book is open moves the playhead to its step.
  const watch = () => {
    if (!ws()) return setTimeout(watch, 200);
    ws().addChangeListener((e) => {
      if (state.adding || e.type !== window.Blockly.Events.SELECTED || !e.newElementId) return;
      if (!state.test || !$('#flipbook').classList.contains('on')) return;
      const b = ws().getBlockById(e.newElementId);
      if (!b || !isStep(b) || testOf(b)?.getFieldValue('TITLE') !== state.test.title) return;
      const step = stepOfBlock(b);
      if (step) book.goStep(step.st);
    });
    window.Blockly.ContextMenuRegistry.registry.register({
      id: 'pb_flipbook',
      scopeType: window.Blockly.ContextMenuRegistry.ScopeType.BLOCK,
      displayText: 'Flip book of the last run',
      preconditionFn: (sc) => (sc.block?.type === 'pb_test' ? 'enabled' : 'hidden'),
      callback: (sc) => open({ title: sc.block.getFieldValue('TITLE'), view: 'picture' }),
      weight: 210,
    });
  };
  watch();

  window.pbFlipBook = { open, book };
})();
