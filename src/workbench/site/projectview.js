/* The Project view, an editor for everything: one zoomable map of the whole project. Three lanes: the
   profiles and what each puts in force, the project's folders and files as one nested tree, and the
   value types with the ways they are written, what they read and refuse, their generators and members. A side panel shows and edits what is
   picked. Zoom with the buttons, Ctrl and the wheel, or + and -; drag the background to move about.
   Zoomed out, the cards keep their titles only. Every change goes through the registry's operations, so
   the CLI and the agents can do the same. */
(() => {
  const { html, render: draw, nothing } = window.pbLit;
  const call = (op, input) => window.pbApi.call(op, input);
  const $ = (s) => document.querySelector(s);
  const KIND_LABEL = {
    folder: 'folder',
    test: 'test',
    flow: 'flow',
    call: 'call',
    data: 'data',
    profile: 'profile',
    code: 'code',
    other: 'file',
  };

  const view = {
    zoom: 1,
    x: 24,
    y: 24,
    filter: '',
    open: new Set(['tests', 'flows', 'data']),
    pick: undefined,
    files: [],
    profiles: [],
    tree: undefined,
    types: [],
    elements: [],
    shown: {},
    note: '',
  };

  async function load() {
    const [files, profiles, tree, types, elements] = await Promise.allSettled([
      call('project.files', {}),
      call('profile.list', {}),
      call('profile.tree', {}),
      call('valuetypes.list', {}),
      call('categories.list', {}),
    ]);
    view.elements = elements.status === 'fulfilled' ? elements.value : [];
    view.files = files.status === 'fulfilled' ? files.value[0].tree : [];
    view.profiles = profiles.status === 'fulfilled' ? profiles.value : [];
    view.tree = tree.status === 'fulfilled' ? tree.value[0] : undefined;
    view.types = types.status === 'fulfilled' ? types.value : [];
    const failed = [files, profiles, tree, types, elements].filter((r) => r.status === 'rejected');
    view.note = failed.length
      ? `Some parts did not load: ${failed.map((r) => r.reason.message).join('; ')}`
      : '';
  }

  const hit = (...words) => {
    const f = view.filter.trim().toLowerCase();
    return (
      !f ||
      words.some((w) =>
        String(w ?? '')
          .toLowerCase()
          .includes(f),
      )
    );
  };

  // ---------- the lanes ----------

  function fileNodes(nodes, depth = 0) {
    return nodes.map((n) => {
      if (n.kind === 'folder') {
        const inside = fileNodes(n.children ?? [], depth + 1).filter((x) => x !== nothing);
        if (view.filter && !inside.length && !hit(n.name)) return nothing;
        const isOpen = view.filter ? true : view.open.has(n.path);
        return html`<li class="pv-folder">
          <button type="button" class="pv-row" aria-expanded=${isOpen ? 'true' : 'false'} @click=${() => {
            if (view.open.has(n.path)) view.open.delete(n.path);
            else view.open.add(n.path);
            paint();
          }}><span class="pv-caret">${isOpen ? '▾' : '▸'}</span><span class="pv-name">${n.name}</span>
            <span class="pv-count">${(n.children ?? []).length}</span></button>
          ${isOpen ? html`<ul>${inside}</ul>` : nothing}
        </li>`;
      }
      if (!hit(n.name, n.path, n.kind)) return nothing;
      const on = view.pick?.what === 'file' && view.pick.path === n.path;
      return html`<li><button type="button" class="pv-row pv-file ${on ? 'on' : ''}" data-path=${n.path}
        @click=${() => pickFile(n)}><span class=${`pv-kind k-${n.kind}`}>${KIND_LABEL[n.kind]}</span>
        <span class="pv-name">${n.name}</span></button></li>`;
    });
  }

  function profileLane() {
    const nodes = view.tree?.nodes ?? {};
    const branch = new Set(view.tree?.branch ?? []);
    // The built-in tree: each node under its parent, in order.
    const order = [];
    const walk = (parent, depth) => {
      for (const [name, n] of Object.entries(nodes))
        if ((n.parent ?? null) === parent) {
          order.push({ name, n, depth });
          walk(name, depth + 1);
        }
    };
    walk(null, 0);
    return html`
      <p class="pv-hint">Built in: the profile tree; the branch in force is marked.</p>
      <ul class="pv-tree">
        ${order
          .filter(({ name, n }) => hit(name, n.label))
          .map(
            ({
              name,
              n,
              depth,
            }) => html`<li style=${`margin-left:${depth * 14}px`}><span class="pv-row pv-static ${branch.has(name) ? 'in-force' : ''}" title=${n.label ?? ''}>
              <span class="pv-kind k-profile">${branch.has(name) ? 'in force' : 'profile'}</span><span class="pv-name">${name}</span></span>
              <div class="pv-sub pv-detail">${n.label ?? ''}</div></li>`,
          )}
      </ul>
      <p class="pv-hint">The project's own (profiles/):</p>
      ${
        view.profiles.length
          ? html`<ul class="pv-tree">${view.profiles
              .filter((p) => hit(p.name, ...(p.includes ?? [])))
              .map((p) => {
                const on = view.pick?.what === 'profile' && view.pick.name === p.name;
                return html`<li><button type="button" class="pv-row ${on ? 'on' : ''}" @click=${() => pickProfile(p)}>
                <span class="pv-kind k-profile">profile</span><span class="pv-name">${p.name}</span>
                <span class="pv-count">${p.own} own${p.clashes?.length ? html` · <b class="bad">${p.clashes.length} clash</b>` : nothing}</span>
              </button>${p.includes?.length ? html`<div class="pv-sub">includes ${p.includes.join(', ')}</div>` : nothing}</li>`;
              })}</ul>`
          : html`<p class="muted">No profile folders yet.</p>`
      }`;
  }

  /** A type's name as it is written in steps: each word starting with a capital. */
  const typeName = (n) => n.replace(/(^|\s)([a-z])/g, (_m, sp, c) => sp + c.toUpperCase());

  function elementLane() {
    const own = view.elements.filter((e) => e.source === 'project');
    const shipped = view.elements.filter((e) => e.source !== 'project');
    const row = (e) =>
      hit(e.name, e.query, ...(e.aliases ?? []))
        ? html`<li><button type="button" class="pv-row" data-element=${typeName(e.name)} @click=${() => window.pbOpenType?.(e.name)}>
            <span class=${`pv-kind ${e.source === 'project' ? 'k-types' : 'k-code'}`}>${e.source === 'project' ? 'project' : 'built in'}</span>
            <span class="pv-name">${typeName(e.name)}</span><span class="pv-count pv-detail">${e.where === 'anywhere' ? 'anywhere' : ''}</span></button></li>`
        : nothing;
    return html`<p class="pv-hint">Element types: the project's own first. Pick one to open its definition (its query, variants, states, verbs).</p>
      <ul class="pv-tree">${own.map(row)}</ul>
      <details class="pv-group" ?open=${!!view.filter}><summary>Built in (${shipped.length})</summary><ul class="pv-tree">${shipped.map(row)}</ul></details>`;
  }

  function typeLane() {
    const roots = view.types.filter((t) => !t.of || !view.types.some((u) => u.name === t.of));
    const kids = (name) => view.types.filter((t) => t.of === name);
    const card = (t, depth) => {
      const sub = kids(t.name).map((k) => card(k, depth + 1));
      const shownKids = sub.filter((x) => x !== nothing);
      if (!hit(t.name, t.about, ...t.writings, t.from) && !shownKids.length) return nothing;
      const on = view.pick?.what === 'type' && view.pick.name === t.name;
      return html`<li><button type="button" class="pv-card ${on ? 'on' : ''}" data-type=${t.name} @click=${() => pickType(t)}>
          <span class="pv-title"><b>${t.name}</b>${t.from !== 'PlayBlocks' ? html`<span class="pv-badge own">project</span>` : nothing}
            ${t.generates ? html`<span class="pv-badge">makes up</span>` : nothing}</span>
          ${t.writings.map((w) => html`<code class="pv-detail">${w.length > 70 ? `${w.slice(0, 70)}…` : w}</code>`)}
          ${t.about ? html`<span class="pv-detail muted">${t.about}</span>` : nothing}
          ${Object.keys(t.reads).length ? html`<span class="pv-detail">${Object.keys(t.reads).map((e) => html`<span class="pv-ex">${e}</span>`)}</span>` : nothing}
        </button>${shownKids.length ? html`<ul class="pv-variants">${shownKids}</ul>` : nothing}</li>`;
    };
    return html`<ul class="pv-tree">${roots.map((t) => card(t, 0))}</ul>`;
  }

  // ---------- the side panel ----------

  async function pickFile(n) {
    view.pick = { what: 'file', path: n.path, kind: n.kind, loading: true };
    paint();
    try {
      const [f] = await call('project.file', { path: n.path });
      if (view.pick?.path === n.path) view.pick = { ...view.pick, ...f, loading: false };
    } catch (e) {
      view.pick = { ...view.pick, error: e.message, loading: false };
    }
    paint();
  }

  async function saveFile(p) {
    if (p.draft === undefined) return;
    try {
      await call('project.save', { path: p.path, text: p.draft });
      const [f] = await call('project.file', { path: p.path });
      Object.assign(p, f, { draft: undefined, error: undefined });
      view.note = `Saved ${p.path}`;
    } catch (e) {
      p.error = e.message;
    }
    paint();
  }

  async function pickProfile(p) {
    view.pick = { what: 'profile', name: p.name, p, loading: true };
    paint();
    try {
      const [v] = await call('profile.show', { name: p.name });
      if (view.pick?.name === p.name) view.pick = { ...view.pick, show: v, loading: false };
    } catch (e) {
      view.pick = { ...view.pick, error: e.message, loading: false };
    }
    paint();
  }

  function pickType(t) {
    view.pick = t
      ? {
          what: 'type',
          name: t.name,
          t,
          sample: Object.keys(t.reads)[0] ?? '',
          tried: undefined,
          made: undefined,
        }
      : {
          what: 'type',
          name: '',
          t: { name: '', writings: [], from: 'new', reads: {}, refuses: {} },
          sample: '',
          editing: true,
        };
    paint();
    if (t) tryType();
  }

  async function tryType() {
    const p = view.pick;
    if (p?.what !== 'type' || !p.t.name || p.editing) return;
    try {
      const [r] = await call('valuetypes.try', { name: p.t.name, text: p.sample ?? '' });
      if (view.pick === p) p.tried = r;
    } catch (e) {
      p.tried = { error: e.message };
    }
    paint();
  }

  async function makeUp() {
    const p = view.pick;
    try {
      p.made = await call('valuetypes.generate', { name: p.t.name, count: 3 });
    } catch (e) {
      p.made = [{ error: e.message }];
    }
    paint();
  }

  const linesOf = (text) =>
    String(text ?? '')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  /** Examples, one per line: what is written, an arrow, and what it becomes or the type that refuses it. */
  const ARROW = ' → ';
  const pairsOf = (text) =>
    Object.fromEntries(
      linesOf(text).map((l) => {
        const at = l.lastIndexOf(ARROW.trim());
        return at < 0 ? [l, l] : [l.slice(0, at).trim(), l.slice(at + 1).trim()];
      }),
    );
  const pairsText = (map) =>
    Object.entries(map)
      .map(([k, v]) => `${k}${ARROW}${v}`)
      .join('\n');

  async function saveType(form) {
    const fd = new FormData(form);
    const name = String(fd.get('name') ?? '').trim();
    const shown = {
      writings: linesOf(fd.get('writings')),
      of: String(fd.get('of') ?? ''),
      about: String(fd.get('about') ?? ''),
      reads: pairsOf(fd.get('reads')),
      refuses: pairsOf(fd.get('refuses')),
    };
    const at = `project/value-type/${name}`;
    try {
      // What the form does not show of one the project has (its members, its code) stays as its file says it.
      const had = view.types.some((x) => x.name === name && x.from !== 'PlayBlocks');
      const [own] = had ? await call('defs.show', { at }) : [];
      const value = Object.fromEntries(
        Object.entries({ ...own?.parts, ...shown }).filter(([, v]) =>
          typeof v !== 'object' ? v !== '' : Object.keys(v).length,
        ),
      );
      const code = Object.keys(own?.code ?? {}).length ? { code: own.code } : {};
      const [r] = await call('defs.add', { at: 'project', kind: 'value type', key: name, value, ...code });
      await load();
      const t = view.types.find((x) => x.name === name);
      view.note = `Saved ${name} to ${r.file}`;
      pickType(t);
    } catch (e) {
      view.pick.error = e.message;
      paint();
    }
  }

  async function removeType(name) {
    if (!window.confirm(`Remove the value type ${name} from the project?`)) return;
    try {
      await call('defs.change', { at: `project/value-type/${name}`, action: 'inherit' });
      await load();
      view.pick = undefined;
      view.note = `Removed ${name}`;
    } catch (e) {
      view.pick.error = e.message;
    }
    paint();
  }

  const partsTable = (parts) =>
    parts && Object.keys(parts).length
      ? html`<table class="pv-parts">${Object.entries(parts).map(([k, v]) => html`<tr><th>${k}</th><td>${v}</td></tr>`)}</table>`
      : nothing;

  function dataView(v, depth = 0) {
    if (v === null || typeof v !== 'object') return html`<span class="pv-val">${JSON.stringify(v)}</span>`;
    const entries = Array.isArray(v) ? v.map((x, i) => [`#${i + 1}`, x]) : Object.entries(v);
    if (depth > 4) return html`<span class="muted">…</span>`;
    return html`<ul class="pv-data">${entries
      .slice(0, 200)
      .map(([k, x]) => html`<li><span class="pv-key">${k}</span> ${dataView(x, depth + 1)}</li>`)}</ul>`;
  }

  function panel() {
    const p = view.pick;
    if (!p)
      return html`<div class="pv-empty"><h3>Pick something</h3><p class="muted">A file, a profile or a value type: it opens here.
        Zoom with the buttons, Ctrl and the wheel, or + and -; drag the background to move about.</p></div>`;
    const err = p.error ? html`<p class="bad pv-err">${p.error}</p>` : nothing;
    if (p.what === 'file')
      return html`<h3>${p.path}</h3><p class="muted">${KIND_LABEL[p.kind]}</p>${err}
        <p class="pv-actions">
          ${
            p.kind === 'test' || p.kind === 'flow'
              ? html`<button type="button" @click=${() => {
                  $('#project-view').close();
                  window.pbOpenSpec?.(p.path);
                }}>Open in the blocks</button>`
              : nothing
          }
        </p>
        ${p.loading ? html`<p class="muted">Reading…</p>` : p.data !== undefined ? html`<h4>What it holds</h4>${dataView(p.data)}` : nothing}
        ${
          p.text === undefined
            ? nothing
            : /\.(ya?ml|json|csv|txt|xml|md)$/i.test(p.path)
              ? html`<h4>Text</h4><textarea class="pv-edit mono" spellcheck="false" .value=${p.draft ?? p.text} @input=${(
                  e,
                ) => {
                  p.draft = e.target.value;
                }}></textarea>
                <p class="pv-actions"><button type="button" @click=${() => saveFile(p)}>Save</button>
                  <button type="button" @click=${() => {
                    p.draft = undefined;
                    paint();
                  }}>Undo changes</button></p>`
              : html`<h4>Text</h4><pre class="pv-text">${p.text.length > 20000 ? `${p.text.slice(0, 20000)}\n…` : p.text}</pre>`
        }`;
    if (p.what === 'profile')
      return html`<h3>${p.name}</h3><p class="muted">A profile folder (profiles/${p.name}/)</p>${err}
        <p class="pv-actions"><button type="button" @click=${() => window.pbProfiles?.show(`project/${p.name}`)}>Open the profile</button></p>
        ${
          p.loading
            ? html`<p class="muted">Reading…</p>`
            : p.show
              ? html`<h4>Element types in force (${p.show.types.length})</h4><ul class="pv-list">${p.show.types.map(
                  (
                    t,
                  ) => html`<li><button type="button" class="link" @click=${() => window.pbOpenType?.(t.type)}>${t.type}</button>
                  <span class="muted">from ${t.from}</span></li>`,
                )}</ul>
              ${p.show.clashes?.length ? html`<h4>Clashes</h4><ul class="pv-list">${p.show.clashes.map((c) => html`<li class="bad">${JSON.stringify(c)}</li>`)}</ul>` : nothing}`
              : nothing
        }`;
    // A value type: what it is, try it, make some up, edit a project's own.
    const t = p.t;
    const own = t.from !== 'PlayBlocks';
    const parents = view.types.map((x) => x.name).filter((n) => n !== t.name);
    const editor = html`<form class="pv-form" @submit=${(e) => {
      e.preventDefault();
      saveType(e.target);
    }}>
      <label>Name <input name="name" .value=${t.name} ?readonly=${!!t.name && !p.editing} required pattern="[a-z][a-z0-9]*(-[a-z0-9]+)*" placeholder="order-id"></label>
      <label>Written as (one regex per line, of the whole value; a named group is a member) <textarea name="writings" rows="2" .value=${t.writings.join('\n')} class="mono" placeholder="ORD-\\d{4}"></textarea></label>
      <label>A variant of <select name="of"><option value="">(none)</option>${parents.map((n) => html`<option ?selected=${t.of === n}>${n}</option>`)}</select></label>
      <label>About <input name="about" .value=${t.about ?? ''}></label>
      <label>Reads (one per line: what is written → what it becomes) <textarea name="reads" rows="3" .value=${pairsText(t.reads)} placeholder="ORD-1234 → ORD-1234"></textarea></label>
      <label>Refuses (one per line: what is written → the type that says no) <textarea name="refuses" rows="2" .value=${pairsText(t.refuses)}></textarea></label>
      <p class="pv-actions"><button type="submit">Save</button>${t.name && own && !p.editing ? html`<button type="button" class="danger" @click=${() => removeType(t.name)}>Remove</button>` : nothing}
        ${p.editing && t.name ? html`<button type="button" @click=${() => pickType(view.types.find((x) => x.name === t.name))}>Cancel</button>` : nothing}</p>
    </form>`;
    if (p.editing) return html`<h3>${t.name ? `Edit ${t.name}` : 'A new value type'}</h3>${err}${editor}`;
    const r = p.tried;
    return html`<h3>${t.name}${t.of ? html` <span class="muted">a variant of ${t.of}</span>` : nothing}</h3>
      <p class="muted">${t.about ?? ''} Defined in ${t.from}.</p>${err}
      <h4>Written as</h4>${
        t.writings.length
          ? t.writings.map((w) =>
              w.length > 160
                ? html`<details class="pv-long"><summary><code>${w.slice(0, 120)}…</code> show it all</summary><code class="pv-pattern">${w}</code></details>`
                : html`<code class="pv-pattern">${w}</code>`,
            )
          : html`<p class="muted">As ${t.of} is.</p>`
      }
      <h4>Try it</h4>
      <textarea class="pv-sample" rows="3" .value=${p.sample ?? ''} @input=${(e) => {
        p.sample = e.target.value;
        clearTimeout(p.timer);
        p.timer = setTimeout(tryType, 250);
      }} placeholder="Paste text to look in"></textarea>
      ${
        r?.error
          ? html`<p class="bad">${r.error}</p>`
          : r
            ? html`<p class=${r.whole ? 'good' : 'muted'}>${r.whole ? 'The whole text is one.' : `The whole text is not one${r.why ? ` (${r.why})` : ''}.`}</p>
            ${r.found.length ? html`<ul class="pv-found">${r.found.map((f) => html`<li><b>${f.value}</b>${partsTable(f.members)}</li>`)}</ul>` : html`<p class="muted">Nothing found.</p>`}
            ${r.dropped.length ? html`<p class="muted">Written like one, and none: ${r.dropped.join(' · ')}</p>` : nothing}`
            : nothing
      }
      ${
        t.generates
          ? html`<h4>Made up</h4><p class="pv-actions"><button type="button" @click=${makeUp}>Make some up</button></p>
          ${p.made ? html`<ul class="pv-found">${p.made.map((m) => (m.error ? html`<li class="bad">${m.error}</li>` : html`<li><b>${m.value}</b>${partsTable(m.members)}</li>`))}</ul>` : nothing}`
          : nothing
      }
      <p class="pv-actions">${
        own
          ? html`<button type="button" @click=${() => {
              p.editing = true;
              paint();
            }}>Edit</button>`
          : html`<button type="button" @click=${() => {
              view.pick = {
                what: 'type',
                name: '',
                t: {
                  name: `my-${t.name}`,
                  writings: t.writings,
                  of: t.name,
                  from: 'new',
                  reads: {},
                  refuses: {},
                },
                editing: true,
              };
              paint();
            }}>Make a variant…</button>`
      }</p>`;
  }

  // ---------- the map ----------

  function paint() {
    const host = $('#project-view');
    if (!host?.open) return;
    const far = view.zoom < 0.7;
    draw(
      html`<div class="pv-top">
          <h2>Project</h2>
          <input type="search" placeholder="Find a file, a profile, a value type…" .value=${view.filter} @input=${(
            e,
          ) => {
            view.filter = e.target.value;
            paint();
          }}>
          <span class="pv-zoom">
            <button type="button" title="Zoom out" aria-label="Zoom out" @click=${() => zoomBy(1 / 1.25)}>−</button>
            <button type="button" title="Fit" @click=${fit}>${Math.round(view.zoom * 100)}%</button>
            <button type="button" title="Zoom in" aria-label="Zoom in" @click=${() => zoomBy(1.25)}>+</button>
          </span>
          <button type="button" class="pv-new-top" @click=${() => pickType(undefined)}>New value type…</button>
          <button type="button" title="Read the project again" @click=${async () => {
            await load();
            paint();
          }}>Refresh</button>
          <button type="button" @click=${() => host.close()}>Close</button>
        </div>
        ${view.note ? html`<p class="pv-note">${view.note}</p>` : nothing}
        <div class="pv-body">
          <div class="pv-stage" id="pv-stage">
            <div class=${`pv-canvas ${far ? 'far' : ''}`} style=${`transform:translate(${view.x}px,${view.y}px) scale(${view.zoom})`}>
              <section class="pv-lane"><h3>Profiles</h3>${profileLane()}</section>
              <section class="pv-lane"><h3>Element types</h3>${elementLane()}</section>
              <section class="pv-lane"><h3>Files and folders</h3><ul class="pv-tree">${fileNodes(view.files)}</ul></section>
              <section class="pv-lane wide"><h3>Value types</h3>${typeLane()}</section>
            </div>
          </div>
          <aside class="pv-panel">${panel()}</aside>
        </div>`,
      host,
    );
  }

  /** The whole width of the map in sight (never larger than life). */
  function fit() {
    const stage = $('#pv-stage');
    const canvas = stage?.querySelector('.pv-canvas');
    view.x = 24;
    view.y = 24;
    if (stage && canvas)
      view.zoom = Math.max(0.3, Math.min(1, (stage.clientWidth - 48) / canvas.offsetWidth));
    else view.zoom = 1;
    paint();
  }

  function zoomBy(f, cx, cy) {
    const z = Math.min(2.5, Math.max(0.3, view.zoom * f));
    // The buttons and keys zoom about the middle of what is in sight.
    if (cx === undefined) {
      const r = $('#pv-stage')?.getBoundingClientRect();
      if (r) {
        cx = r.width / 2;
        cy = r.height / 3;
      }
    }
    if (cx !== undefined) {
      view.x = cx - ((cx - view.x) * z) / view.zoom;
      view.y = cy - ((cy - view.y) * z) / view.zoom;
    }
    view.zoom = z;
    paint();
  }

  function wire(host) {
    // When the browser scrolls the stage to bring a card into sight (a focused card, a find), the
    // scroll becomes a pan, so the lanes stay where the map puts them.
    host.addEventListener(
      'scroll',
      (e) => {
        const st = e.target;
        if (st.id !== 'pv-stage' || (!st.scrollLeft && !st.scrollTop)) return;
        view.x -= st.scrollLeft;
        view.y -= st.scrollTop;
        st.scrollTo(0, 0);
        paint();
      },
      true,
    );
    host.addEventListener(
      'wheel',
      (e) => {
        const stage = e.target.closest?.('#pv-stage');
        if (!stage) return;
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          const r = stage.getBoundingClientRect();
          zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top);
        } else {
          e.preventDefault();
          view.x -= e.deltaX;
          view.y -= e.deltaY;
          paint();
        }
      },
      { passive: false },
    );
    let drag;
    host.addEventListener('pointerdown', (e) => {
      if (!e.target.matches?.('#pv-stage, .pv-canvas, .pv-lane, .pv-lane > h3')) return;
      drag = { x: e.clientX - view.x, y: e.clientY - view.y };
      e.target.setPointerCapture?.(e.pointerId);
    });
    host.addEventListener('pointermove', (e) => {
      if (!drag) return;
      view.x = e.clientX - drag.x;
      view.y = e.clientY - drag.y;
      paint();
    });
    host.addEventListener('pointerup', () => {
      drag = undefined;
    });
    host.addEventListener('keydown', (e) => {
      if (e.target.matches?.('input, textarea, select')) return;
      if (e.key === '+' || e.key === '=') zoomBy(1.25);
      else if (e.key === '-') zoomBy(1 / 1.25);
    });
  }

  async function openProject() {
    let host = $('#project-view');
    if (!host) {
      // A tab of the main area (View ▸ Project map), never a pop-up.
      host = document.createElement('dialog');
      host.id = 'project-view';
      host.dataset.tabLabel = 'Project map';
      document.body.append(host);
      window.pbTabs.dialogTab(host);
      wire(host);
    }
    host.showModal();
    draw(html`<p class="muted" style="padding:2rem">Reading the project…</p>`, host);
    await load();
    paint();
    fit();
  }

  window.pbOpenProject = openProject;
  window.pbProjectView = view;
})();
