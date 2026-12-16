/* The one search box in the top bar (GUI plan W3, 4.2): tests, flows, data keys and values, and
   file names, from project.search; ">" first lists commands instead (shell.js). Arrow keys move in
   the results, Enter opens one, Esc closes them. */
(() => {
  const $ = (s) => document.querySelector(s);
  const box = $('#search');
  const out = $('#search-results');
  let hits = [];
  let timer;
  const KIND = { test: 'Test', flow: 'Flow', data: 'Data', file: 'File', definition: 'Definition' };
  async function find(query) {
    const kind = scopes
      ?.map((s) => KINDS[s])
      .filter(Boolean)
      .join(',');
    hits = query.trim()
      ? await window.pbApi.call('project.search', { query, limit: 40, ...(kind ? { kind } : {}) })
      : [];
    // Definitions (words, element types, value types, settings …) come from the profile editor.
    if (query.trim() && (!scopes || scopes.includes('definitions')) && window.pbProfiles)
      hits = [...hits, ...(await window.pbProfiles.search(query))];
    draw();
    return hits;
  }
  function draw() {
    out.innerHTML = '';
    hits.forEach((h, k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.id = `search-hit-${k}`;
      b.dataset.hit = String(k);
      const kind = document.createElement('span');
      kind.className = 'kind';
      kind.textContent = KIND[h.kind];
      const label = document.createElement('span');
      label.textContent = h.label;
      const where = document.createElement('small');
      where.textContent = `${h.file}${h.line ? `:${h.line}` : ''}${h.preview ? ` = ${h.preview}` : ''}`;
      b.append(kind, ' ', label, ' ', where);
      out.append(b);
    });
    if (!hits.length && box.value.trim() && !box.value.startsWith('>')) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'Nothing in the project matches.';
      out.append(p);
    }
    out.hidden = !box.value.trim() || box.value.startsWith('>');
    box.setAttribute('aria-expanded', String(!out.hidden));
  }
  async function pick(k) {
    const h = hits[k];
    if (!h) throw new Error(`no search hit ${k}`);
    out.hidden = true;
    box.setAttribute('aria-expanded', 'false');
    if (h.kind === 'test' || h.kind === 'flow') {
      await window.pbApp.open(h.file);
      window.pbApp.status(`${KIND[h.kind]} "${h.label}" is in ${h.file}, line ${h.line}`);
    } else if (h.kind === 'data') {
      const [t] = await window.pbApi.call('data.tree', {});
      const root = t.root === '.' ? '' : `${t.root}/`;
      const inFile = h.file.startsWith(root)
        ? h.file
            .slice(root.length)
            .replace(/\.(ya?ml|json)$/i, '')
            .split('/')
        : [];
      await window.pbExplorer.revealData([...inFile, ...h.label.split('.')]);
    } else if (h.kind === 'definition') {
      await window.pbExplorer.drive({ reveal: `defs:${h.path.join('/')}` });
    } else await window.pbExplorer.drive({ reveal: `file:${h.file}` });
    return h;
  }
  if (box && out) {
    box.addEventListener('input', () => {
      if (box.value.startsWith('>')) return;
      clearTimeout(timer);
      timer = setTimeout(() => find(box.value).catch((e) => window.pbApp?.status(e.message, true)), 150);
    });
    box.addEventListener('keydown', (e) => {
      const opts = [...out.querySelectorAll('[role=option]')];
      if (!opts.length || out.hidden) return;
      const at = opts.findIndex((o) => o.getAttribute('aria-selected') === 'true');
      const go = (k) => {
        for (const o of opts) o.setAttribute('aria-selected', 'false');
        const o = opts[(k + opts.length) % opts.length];
        o.setAttribute('aria-selected', 'true');
        box.setAttribute('aria-activedescendant', o.id);
        o.scrollIntoView({ block: 'nearest' });
        e.preventDefault();
      };
      if (e.key === 'ArrowDown') go(at + 1);
      else if (e.key === 'ArrowUp') go(at - 1);
      else if (e.key === 'Enter') {
        e.preventDefault();
        (opts[Math.max(at, 0)] ?? opts[0]).click();
      } else if (e.key === 'Escape') {
        out.hidden = true;
        box.setAttribute('aria-expanded', 'false');
      }
    });
    out.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hit]');
      if (b) pick(Number(b.dataset.hit)).catch((err) => window.pbApp.status(err.message, true));
    });
  }
  // Scopes the box covers; the agent may narrow them (wb.search --scopes).
  let scopes = null;
  const KINDS = { tests: 'test', flows: 'flow', data: 'data', files: 'file' };
  async function drive(e) {
    if (e.scopes) scopes = e.scopes;
    if (e.clear) e.q = '';
    if (e.q !== undefined) {
      box.value = e.q;
      // G2: as typing does: ">" lists commands (the palette listens to input), "" clears the box.
      if (e.q.startsWith('>')) {
        box.dispatchEvent(new Event('input', { bubbles: true }));
        return {
          query: box.value,
          commands: [...out.querySelectorAll('[role=option]')].map((o) => o.textContent.trim()),
        };
      }
      await find(e.q);
    }
    if (e.open) return { opened: await pick(e.open - 1) };
    return { query: box.value, hits: hits.map((h, k) => ({ n: k + 1, ...h })) };
  }
  window.pbSearch = { find, pick, drive, state: () => ({ query: box?.value ?? '', hits: hits.length }) };
})();
