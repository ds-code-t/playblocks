/* Picture mode and the Run view (mockups approved the same day).

   Picture mode shows a test as the pages its steps acted on in its latest run: each page step's
   frame from the run records, drawn as a page without scripts, with numbered markers on what each step touches. Clicking an element on the page adds
   a step for it (a click for buttons and links, an entry for fields), right after the step shown;
   right-click "Mark as required" adds an ensure step. The flip-book plays the steps as a quick
   animation.

   The Run view shows one run, view only: each step passed or failed, and for a page step the page
   that run saw beside the latest run's. A failed Frozen Page check shows the page it saw beside the
   check's saved page, and can be accepted as the new saved page from there. */
(() => {
  const { call } = window.pbApi;
  const { html, render: draw } = window.pbLit;
  // The page frames are made when first used, not with the page: an empty
  // sandboxed frame at load logged "Blocked script execution in 'about:blank'" once per frame.
  const FRAMES = new Set(['#pic-frame', '#run-saved', '#run-live']);
  const makeFrame = (s) => {
    const slot = document.querySelector(`[data-frame-slot="${s.slice(1)}"]`);
    if (!slot) return null;
    const f = document.createElement('iframe');
    f.id = s.slice(1);
    f.title = slot.dataset.title;
    f.setAttribute('sandbox', 'allow-same-origin');
    slot.replaceWith(f);
    return f;
  };
  const $ = (s) => document.querySelector(s) ?? (FRAMES.has(s) ? makeFrame(s) : null);
  const app = () => window.pbApp;
  const status = (t, bad) => app()?.status(t, bad);
  const ws = () => window.pbWorkspace;

  const STEP_TYPES = new Set(['pb_line', 'pb_step', 'pb_run']);
  /** A step block's sentence (phrase blocks keep it in their data). */
  const sentenceOf = (b) => (b && STEP_TYPES.has(b.type) ? window.pbLogView.sentenceOf(b) : undefined);

  const pic = { tests: [], test: null, n: 0, pages: new Map(), flip: 0 };

  // ---------- finding what a step names, on a kept page ----------

  const clean = (s) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  /** What a person would call an element: its label, its text, its placeholder. */
  function nameOf(el) {
    const doc = el.ownerDocument;
    const aria = el.getAttribute('aria-label');
    if (aria) return clean(aria);
    const by = el.getAttribute('aria-labelledby');
    if (by) {
      const t = by
        .split(/\s+/)
        .map((id) => doc.getElementById(id)?.textContent)
        .filter(Boolean)
        .join(' ');
      if (clean(t)) return clean(t);
    }
    if (el.id) {
      const l = doc.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l && clean(l.textContent)) return clean(l.textContent);
    }
    const wrap = el.closest('label');
    if (wrap && wrap !== el) {
      const copy = wrap.cloneNode(true);
      for (const c of copy.querySelectorAll('input, select, textarea')) c.remove();
      if (clean(copy.textContent)) return clean(copy.textContent);
    }
    if (el.matches('input[type=submit], input[type=button], input[type=reset]')) return clean(el.value);
    if (el.getAttribute('placeholder')) return clean(el.getAttribute('placeholder'));
    if (el.matches('img')) return clean(el.getAttribute('alt'));
    const text = clean(el.textContent);
    if (text) return text.length > 60 ? `${text.slice(0, 57)}…` : text;
    return clean(el.getAttribute('title'));
  }

  const CONTROLS =
    'button, a[href], input, select, textarea, [role=button], [role=link], [role=checkbox], [role=radio], [role=switch], [role=combobox], [role=textbox], [role=tab], [role=menuitem], [role=option]';

  /** The kind a step would name an element by. */
  function categoryOf(el) {
    const role = el.getAttribute('role');
    if (el.matches('a[href]') || role === 'link') return 'Link';
    if (el.matches('select') || role === 'combobox') return 'Dropdown';
    if (el.matches('input[type=checkbox]') || role === 'checkbox') return 'Checkbox';
    if (el.matches('input[type=radio]') || role === 'radio') return 'Radio';
    if (role === 'switch') return 'Switch';
    if (
      el.matches(
        'textarea, input:not([type]), input[type=text], input[type=email], input[type=password], input[type=search], input[type=tel], input[type=url], input[type=number], input[type=date]',
      ) ||
      role === 'textbox'
    )
      return 'Textbox';
    if (el.matches('button, input[type=submit], input[type=button], input[type=reset]') || role === 'button')
      return 'Button';
    if (el.matches('h1, h2, h3, h4, h5, h6') || role === 'heading') return 'Heading';
    return 'Text';
  }

  /** The element a target like `the "Card number" Textbox` names, on the kept page. */
  function findTarget(doc, target) {
    if (!target || !doc?.body) return null;
    const q = /"([^"]*)"/.exec(target)?.[1];
    if (q === undefined) return null;
    const want = q.toLowerCase();
    const controls = Array.from(doc.querySelectorAll(`${CONTROLS}, h1, h2, h3, h4, h5, h6, label`));
    const named = (pred) => controls.find((el) => pred(nameOf(el).toLowerCase()));
    let el = named((n) => n === want) || named((n) => n.includes(want));
    if (el?.matches('label')) el = el.control || el;
    if (el) return el;
    // Text: the smallest element whose text holds it.
    let best = null;
    for (const e of doc.body.querySelectorAll('*')) {
      if (!clean(e.textContent).toLowerCase().includes(want)) continue;
      if (!best || best.contains(e)) best = e;
    }
    return best;
  }

  // ---------- the sentence for an element clicked on the page ----------

  const quote = (s) => `"${String(s).replace(/"/g, "'")}"`;
  function sentenceFor(el, required) {
    const control = el.closest(CONTROLS) || el;
    const cat = categoryOf(control);
    const name = nameOf(control);
    if (!name) return null;
    const what = `the ${quote(name)} ${cat}`;
    if (required) return `ensure ${what} is visible`;
    switch (cat) {
      case 'Button':
      case 'Link':
        return `click ${what}`;
      case 'Checkbox':
      case 'Radio':
      case 'Switch':
        return `click ${what}`;
      case 'Dropdown': {
        const opt = control.matches('select') ? control.options[control.selectedIndex]?.text : '';
        return `select ${quote(clean(opt))} from ${what}`;
      }
      case 'Textbox':
        return `enter ${quote(control.value || control.getAttribute('value') || '')} into ${what}`;
      default:
        return `ensure ${what} is visible`;
    }
  }

  // ---------- the blocks of a test ----------

  function testBlock(title) {
    return ws()
      .getAllBlocks(false)
      .find((b) => b.type === 'pb_test' && b.getFieldValue('TITLE') === title);
  }
  const testOf = (b) => {
    for (let x = b; x; x = x.getSurroundParent?.() || x.getParent?.()) if (x.type === 'pb_test') return x;
    return null;
  };
  /** The step block of step n of the shown test: the k-th block with that sentence. */
  function blockOfStep(t, step) {
    const tb = testBlock(t.title);
    if (!tb) return null;
    const same = t.steps.filter((s) => s.n <= step.n && s.sentence === step.sentence).length;
    const blocks = tb.getDescendants(true).filter((b) => sentenceOf(b) === step.sentence);
    return blocks[Math.min(same, blocks.length) - 1] || null;
  }

  function addStep(sentence) {
    const t = pic.test;
    const step = t?.steps.find((s) => s.n === pic.n);
    const anchor = (step && blockOfStep(t, step)) || window.Blockly.getSelected?.();
    const b = ws().newBlock('pb_step');
    b.setFieldValue(sentence, 'SENTENCE');
    b.initSvg();
    b.render();
    if (anchor?.nextConnection) anchor.nextConnection.connect(b.previousConnection);
    else {
      const tb = t && testBlock(t.title);
      const body = tb?.getInput('BODY')?.connection;
      if (body) {
        let last = tb.getInputTargetBlock('BODY');
        if (!last) body.connect(b.previousConnection);
        else {
          while (last.getNextBlock()) last = last.getNextBlock();
          last.nextConnection.connect(b.previousConnection);
        }
      }
    }
    pic.adding = true;
    b.select();
    pic.adding = false;
    status(`Added: ${sentence}${step ? ` (after step ${step.n})` : ''}. Save to keep it.`);
  }

  // ---------- required dropdowns: their options ----------

  /** A small editor of the dropdown's options: tick the required ones, then add the check. */
  function requireOptions(select) {
    const name = nameOf(select);
    const opts = Array.from(select.options)
      .map((o) => clean(o.text))
      .filter(Boolean);
    const dlg = $('#pic-options-dialog');
    $('#pic-options-title').textContent = `Required options of the "${name}" Dropdown`;
    draw(
      html`${opts.map(
        (o, k) =>
          html`<li><label><input type="checkbox" class="pic-opt" data-k=${String(k)} checked> <span class="opt-pill">${o}</span></label></li>`,
      )}`,
      $('#pic-options-list'),
    );
    $('#pic-options-exact').checked = false;
    $('#pic-options-case').checked = false;
    const sentence = () => {
      const picked = Array.from(dlg.querySelectorAll('.pic-opt:checked')).map(
        (x) => opts[Number(x.dataset.k)],
      );
      const q = $('#pic-options-case').checked ? (v) => `'${v.replace(/'/g, '')}'` : quote;
      const items = picked.map(q);
      // The grammar's wording: `options equal` (all of them) or `contain`.
      return items.length
        ? `ensure the ${quote(name)} Dropdown options ${$('#pic-options-exact').checked ? 'equal' : 'contain'} ${items.join(' and ')}`
        : '';
    };
    const preview = () => ($('#pic-options-preview').textContent = sentence() || 'Tick at least one option.');
    dlg.oninput = preview;
    preview();
    dlg.showModal();
    dlg.onclose = () => {
      if (dlg.returnValue === 'ok' && sentence()) addStep(sentence());
    };
  }

  // ---------- picture mode ----------

  function setMode(mode) {
    const picture = mode === 'picture';
    $('#picture').hidden = !picture;
    document.body.classList.toggle('picture-mode', picture);
    if (!picture) stopFlip();
    window.pbApp?.pictureShown?.(picture);
    window.dispatchEvent(new Event('resize'));
  }

  async function openPicture() {
    const file = app()?.state.file;
    if (!file) return status('Open a spec first.', true);
    if (!$('#runview').hidden) closeRun();
    setMode('picture');
    let r;
    try {
      [r] = await call('frames.steps', { file });
    } catch (e) {
      return status(e.message, true);
    }
    pic.tests = r.tests;
    pic.pages.clear();
    if (!pic.tests.length) {
      $('#pic-caption').textContent =
        'Run this test once to get pictures: each page step saves the page it acts on.';
      pic.test = null;
      drawPicture();
      $('#pic-frame').srcdoc = '';
      return status('No pictures yet: run the test once, and each page step saves the page it acts on.');
    }
    // The test (and step) of the selected block, if any.
    const sel = window.Blockly.getSelected?.();
    const tb = sel && testOf(sel);
    pic.test = pic.tests.find((t) => tb && t.title === tb.getFieldValue('TITLE')) || pic.tests[0];
    const s = sentenceOf(sel) && pic.test.steps.find((x) => x.sentence === sentenceOf(sel));
    await show((s || pic.test.steps[0]).n);
    status('');
  }

  async function pageOf(n) {
    const key = `${pic.test.test}#${n}`;
    if (!pic.pages.has(key)) {
      const step = pic.test.steps.find((x) => x.n === n);
      const [p] = await call('frames.page', { launch: pic.test.launch, frame: step?.frame });
      pic.pages.set(key, p);
    }
    return pic.pages.get(key);
  }

  /** The steps on the same page as step n: the run of steps around it with the same address. */
  function onThisPage(n) {
    const steps = pic.test.steps;
    const i = steps.findIndex((s) => s.n === n);
    const url = steps[i]?.url;
    if (url === undefined) return steps;
    let a = i;
    let b = i;
    while (a > 0 && steps[a - 1].url === url) a--;
    while (b < steps.length - 1 && steps[b + 1].url === url) b++;
    return steps.slice(a, b + 1);
  }

  async function show(n) {
    pic.n = n;
    drawPicture();
    let p;
    try {
      p = await pageOf(n);
    } catch (e) {
      return status(e.message, true);
    }
    if (pic.n !== n) return;
    const frame = $('#pic-frame');
    frame.removeAttribute('data-shown');
    frame.onload = () => {
      mark(frame.contentDocument);
      frame.dataset.shown = String(n);
    };
    pic.url = p.url;
    frame.srcdoc = p.html;
    $('#pic-where').textContent = `${p.title ? `${p.title} · ` : ''}${p.url}`;
  }

  /** Numbered markers on what each step on this page touches; the shown step outlined. */
  function mark(doc) {
    if (!doc?.body) return;
    const style = doc.createElement('style');
    style.textContent = `
      [data-pb-marks]{position:absolute;inset:0 auto auto 0;pointer-events:none;z-index:2147483647}
      [data-pb-mark]{position:absolute;font:700 11px/18px system-ui,sans-serif;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#f5a524;color:#1b1303;text-align:center;box-shadow:0 1px 4px rgb(0 0 0/.35)}
      [data-pb-mark].other{background:#2a3140;color:#f5c66b}
      [data-pb-outline]{position:absolute;border:3px solid #f5a524;border-radius:6px;box-shadow:0 0 0 4px rgb(245 165 36/.25)}
      html{cursor:crosshair}`;
    doc.head?.append(style);
    const layer = doc.createElement('div');
    layer.setAttribute('data-pb-marks', '');
    doc.body.append(layer);
    const win = doc.defaultView;
    const at = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + win.scrollX, y: r.top + win.scrollY, w: r.width, h: r.height };
    };
    let current = null;
    for (const s of onThisPage(pic.n)) {
      const el = findTarget(doc, s.target);
      if (!el) continue;
      const r = at(el);
      const m = doc.createElement('div');
      m.setAttribute('data-pb-mark', '');
      if (s.n !== pic.n) m.className = 'other';
      m.textContent = String(s.n);
      // Just outside the element's top-left corner, so it covers neither the label nor the value.
      m.style.left = `${Math.max(0, r.x - 24)}px`;
      m.style.top = `${Math.max(0, r.y + r.h / 2 - 9)}px`;
      layer.append(m);
      if (s.n === pic.n) {
        current = el;
        const box = doc.createElement('div');
        box.setAttribute('data-pb-outline', '');
        Object.assign(box.style, {
          left: `${r.x - 4}px`,
          top: `${r.y - 4}px`,
          width: `${r.w + 8}px`,
          height: `${r.h + 8}px`,
        });
        layer.prepend(box);
      }
    }
    current?.scrollIntoView?.({ block: 'center' });
    // Clicking adds a step; right-click offers "Mark as required". Nothing on the page itself runs.
    doc.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        const s = sentenceFor(e.target, false);
        if (s) addStep(s);
        else status('Nothing there a step can name; try the label or the control itself.', true);
      },
      true,
    );
    doc.addEventListener('submit', (e) => e.preventDefault(), true);
    doc.addEventListener(
      'contextmenu',
      (e) => {
        e.preventDefault();
        const s = sentenceFor(e.target, true);
        if (!s) return;
        const f = $('#pic-frame').getBoundingClientRect();
        const menu = $('#pic-menu');
        menu.style.left = `${f.left + e.clientX}px`;
        menu.style.top = `${f.top + e.clientY}px`;
        menu.hidden = false;
        $('#pic-required').onclick = () => {
          menu.hidden = true;
          const control = e.target.closest(CONTROLS) || e.target;
          if (control.matches('select')) return requireOptions(control);
          addStep(s);
        };
        // The Frozen Page check (explicit, never automatic): this page by meaning, 70% alike by default.
        $('#pic-checkpage').onclick = () => {
          menu.hidden = true;
          const title =
            clean(doc.title) ||
            (() => {
              try {
                return new URL(pic.url || '').pathname;
              } catch {
                return 'page';
              }
            })();
          // The grammar's wording: a Frozen Page and its likeness.
          addStep(`ensure the ${quote(title)} Frozen Page likeness is at least 70`);
        };
      },
      true,
    );
    doc.addEventListener('mousedown', () => ($('#pic-menu').hidden = true));
  }

  function drawPicture() {
    const t = pic.test;
    const here = t ? onThisPage(pic.n) : [];
    const step = t?.steps.find((s) => s.n === pic.n);
    draw(
      html`<option value="">${t ? '' : 'no pictures yet'}</option>${pic.tests.map(
        (x) => html`<option value=${x.test} ?selected=${x === t}>${x.path.join(' › ')}</option>`,
      )}`,
      $('#pic-test'),
    );
    $('#pic-caption').textContent = step
      ? `Latest run · before step ${step.n}${here[0] && here[0].n < step.n ? ` · steps ${here[0].n}–${step.n - 1} already done here` : ''}`
      : '';
    draw(
      html`${here.map(
        (s) => html`<li class=${s.n === pic.n ? 'on' : ''}><button type="button" @click=${() => show(s.n)}>
          <b class="num">${s.n}</b> <span>${s.sentence}</span></button></li>`,
      )}`,
      $('#pic-steps'),
    );
    draw(
      html`${(t?.steps || []).map(
        (s) =>
          html`<li class=${s.n === pic.n ? 'on' : ''}><button type="button" title=${s.sentence} @click=${() => {
            stopFlip();
            show(s.n);
          }}><b>${s.n}</b> ${short(s.phrase)}</button></li>`,
      )}`,
      $('#pic-all'),
    );
    $('#pic-flip').textContent = pic.flip ? '■ Stop' : '▶ Flip-book';
  }
  const short = (p) => {
    const q = /"([^"]*)"/.exec(p || '')?.[1];
    const verb = String(p || '').split(' ')[0];
    const s = q ? `${verb} ${q}` : String(p || '');
    return s.length > 28 ? `${s.slice(0, 26)}…` : s;
  };

  function stopFlip() {
    clearInterval(pic.flip);
    pic.flip = 0;
    if (!$('#picture').hidden) drawPicture();
  }
  function flip() {
    if (pic.flip) return stopFlip();
    const steps = pic.test?.steps || [];
    if (steps.length < 2) return;
    let i = Math.max(
      0,
      steps.findIndex((s) => s.n === pic.n),
    );
    pic.flip = setInterval(() => {
      i = (i + 1) % steps.length;
      show(steps[i].n);
    }, 900);
    drawPicture();
  }

  // ---------- the Run view: one run, view only ----------

  const run = { test: null };

  // One run is a tab of the main area (View ▸ Runs); Back to the steps closes it.
  const runTab = {
    kind: 'run',
    label: 'Run',
    title: "One run, view only: each step passed or failed, and the page it saw beside the latest run's",
    dirty: () => false,
    show() {
      $('#runview').classList.add('doc-view', 'on');
      $('#runview').hidden = false;
      document.body.classList.add('run-mode');
      window.dispatchEvent(new Event('resize'));
    },
    hide() {
      $('#runview').classList.remove('on');
      $('#runview').hidden = true;
      document.body.classList.remove('run-mode');
      window.dispatchEvent(new Event('resize'));
    },
    async save() {},
  };
  function closeRun() {
    if (window.pbTabs.state().tabs.some((t) => t.file === 'runs')) window.pbTabs.close('runs', true);
    else runTab.hide();
  }

  async function openRun() {
    const file = app()?.state.file;
    if (!file) return status('Open a spec first.', true);
    const launch = $('#log-run')?.value || undefined;
    let d;
    try {
      [d] = await call('runs.log', { file, ...(launch ? { launch } : {}) });
    } catch (e) {
      return status(e.message, true);
    }
    if (!d.tests.length) return status('No runs of this spec yet.', true);
    const sel = window.Blockly.getSelected?.();
    const tb = sel && testOf(sel);
    run.tests = d.tests;
    run.test =
      d.tests.find((t) => tb && t.title === tb.getFieldValue('TITLE')) ||
      d.tests.find((t) => t.status !== 'passed') ||
      d.tests[0];
    let saved = { tests: [] };
    try {
      [saved] = await call('frames.steps', { file });
    } catch {}
    run.saved = saved.tests.find((t) => t.title === run.test.title);
    setMode('steps');
    runTab.label = `Run: ${run.test.title}`;
    window.pbTabs.openDoc('runs', runTab);
    run.step = run.test.steps.findIndex((s) => !s.ok);
    if (run.step < 0) run.step = 0;
    drawRun();
    await showRunStep(run.step);
  }

  /** The page a record step kept: the k-th page kept by a phrase in its sentence, or a failed check's. */
  function keptOf(i) {
    const t = run.test;
    const s = t.steps[i];
    const list = t.frames || [];
    const check = /the "([^"]+)" Frozen Page|check the frozen page "([^"]+)"/.exec(s.title || '');
    if (check) check[1] = check[1] ?? check[2];
    if (check) {
      const a = list.find((x) => x.check === check[1]);
      return a ? { live: a, check: check[1] } : { check: check[1] };
    }
    // Page steps in order: each record step that kept a page takes the next one.
    const pages = list.filter((x) => !x.check);
    let k = 0;
    for (let j = 0; j <= i; j++) {
      const a = pages[k];
      if (!a) return {};
      if ((t.steps[j].title || '').includes(a.name)) {
        if (j === i) return { live: a, n: k + 1 };
        k++;
      }
    }
    return {};
  }

  async function showRunStep(i) {
    run.step = i;
    drawRun();
    const t = run.test;
    const f = keptOf(i);
    const live = $('#run-live');
    const saved = $('#run-saved');
    $('#run-verdict').textContent = t.steps[i]?.err ? String(t.steps[i].err).split('\n')[0] : '';
    $('#run-accept').hidden = !(f.check && f.live);
    $('#run-accept').onclick = async () => {
      try {
        const [r] = await call('frozen.accept', { check: f.check, launch: t.launch, frame: f.live.frame });
        status(`Saved as the new page for "${f.check}": ${r.saved}`);
      } catch (e) {
        status(e.message, true);
      }
    };
    const load = async (frame, label, input) => {
      if (!input) {
        frame.srcdoc = `<p style="font:14px system-ui;color:#929bad;padding:2rem">${label}</p>`;
        return null;
      }
      try {
        const [p] = await call('frames.page', input);
        frame.srcdoc = p.html;
        return p;
      } catch (e) {
        frame.srcdoc = `<p style="font:14px system-ui;color:#929bad;padding:2rem">${e.message}</p>`;
        return null;
      }
    };
    const [a, b] = await Promise.all([
      load(live, 'This step kept no page.', f.live && { launch: t.launch, frame: f.live.frame }),
      load(
        saved,
        'No page for this step in the latest run.',
        f.check !== undefined
          ? { check: f.check }
          : f.n && run.saved?.steps[f.n - 1]
            ? { launch: run.saved.launch, frame: run.saved.steps[f.n - 1].frame }
            : null,
      ),
    ]);
    if (a && b && !t.steps[i]?.err)
      $('#run-verdict').textContent =
        a.frame === b.frame
          ? "Same as the latest run's page."
          : "Changed since this run: the latest run's page differs.";
  }

  function drawRun() {
    const t = run.test;
    const at = t.startedAt
      ? new Date(t.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
    const failed = t.steps.findIndex((s) => !s.ok);
    $('#run-diagnosis').hidden = t.status === 'passed';
    $('#run-banner-text').textContent = `Run of ${at} · ${t.title} · ${
      t.status === 'passed' ? 'passed' : failed >= 0 ? `failed at step ${failed + 1}` : t.status
    } · view only`;
    draw(
      html`${run.tests.map((x) => html`<option value=${x.title} ?selected=${x === t}>${x.title}</option>`)}`,
      $('#run-test'),
    );
    draw(
      html`${t.steps.map(
        (
          s,
          i,
        ) => html`<li class=${`${s.ok ? 'ok' : 'bad'}${i === run.step ? ' on' : ''}`}><button type="button" @click=${() => showRunStep(i)}>
          <b>${s.ok ? '✓' : '✗'}</b> ${i + 1} ${s.title}</button></li>`,
      )}`,
      $('#run-steps'),
    );
  }

  // ---------- wiring ----------

  $('#pic-flip').addEventListener('click', flip);
  $('#pic-test').addEventListener('change', async (e) => {
    stopFlip();
    pic.test = pic.tests.find((t) => t.test === e.target.value) || pic.test;
    if (pic.test) await show(pic.test.steps[0].n);
  });
  $('#runs').addEventListener('click', openRun);
  $('#run-back').addEventListener('click', closeRun);
  // The Diagnosis tab: the failure's diagnosis, its recording's files, and the trace's findings.
  $('#run-diagnosis').addEventListener('click', async () => {
    const t = run.test;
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
          ? html`<p>${shown.map((f) => html`<a href=${base + f} target="_blank" rel="noopener">${f.slice(10)}</a> `)}</p>`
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
  });
  $('#run-test').addEventListener('change', async (e) => {
    run.test = run.tests.find((t) => t.title === e.target.value) || run.test;
    try {
      const [saved] = await call('frames.steps', { file: app().state.file });
      run.saved = saved.tests.find((t) => t.title === run.test.title);
    } catch {}
    await showRunStep(0);
  });
  for (const b of document.querySelectorAll('#run-layout button[data-layout]'))
    b.addEventListener('click', () => {
      $('#runview').dataset.layout = b.dataset.layout;
      for (const x of document.querySelectorAll('#run-layout button'))
        x.setAttribute('aria-pressed', String(x === b));
    });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $('#pic-menu').hidden = true;
  });
  // Selecting a step block while in picture mode shows its page.
  const watch = () => {
    if (!ws()) return setTimeout(watch, 200);
    ws().addChangeListener((e) => {
      if ($('#picture').hidden || pic.adding || e.type !== window.Blockly.Events.SELECTED || !e.newElementId)
        return;
      const b = ws().getBlockById(e.newElementId);
      if (!sentenceOf(b) || !pic.test) return;
      const tb = testOf(b);
      const t = (tb && pic.tests.find((x) => x.title === tb.getFieldValue('TITLE'))) || pic.test;
      const s = t.steps.find((x) => x.sentence === sentenceOf(b));
      if (!s) return;
      pic.test = t;
      stopFlip();
      show(s.n);
    });
  };
  watch();

  window.pbPicture = {
    open: openPicture,
    show,
    flip,
    stopFlip,
    openRun,
    closeRun,
    setMode,
    state: pic,
    run,
    findTarget,
    sentenceFor,
  };
})();
