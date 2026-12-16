/* The profile editor, the right panel's Profile tab. Everything that can be defined lives in a
   profile: PlayBlocks' own (built in, read only), the project's root profile (the master block,
   profiles/default/profile.ts) and each profile folder, nested. On top, the strip: the chain from
   PlayBlocks to the profile shown, then the profiles inside it, then ＋. Under it the profile's
   header: its parents (the folder it sits in, and any profile it includes), its clashes, and Map,
   Copy from… and New profile from this. Then the kinds, grouped, and the entries of the kind chosen:
   the toolbox, as the index of every definition. Own entries are bright with a dot; inherited ones
   faded and tagged with where they come from; ones switched off here folded at the bottom. Drag an
   entry onto the canvas to use it (its example line); right-click it for everything else; ＋ adds a
   new one of the kind. Built-in entries are never edited: they are overridden, a copy made the
   profile's own. Each change goes through the operation that owns the file (defs.add, defs.copy,
   defs.change, settings.set, profile.new, profile.include), so the CLI and the agents do the same. */
(() => {
  const { html, render, nothing } = window.pbLit;
  const $ = (s) => document.querySelector(s);
  const call = (op, args) => window.pbApi.call(op, args);
  const status = (m, bad) => window.pbApp?.status(m, bad);
  const SHIPPED = 'PlayBlocks';
  const ROOT = 'project';

  /** The kinds, grouped. A kind not named here is a grammar kind: new kinds need no new rule. */
  const GROUPS = [
    ['Steps', ['verb', 'verb way', 'state', 'adverb', 'unit', 'claimverb', 'relation']],
    ['Things', ['type', 'valuetype', 'icon']],
    [
      'Run',
      [
        'playwright',
        'setting',
        'signal',
        'trigger',
        'cause',
        'service',
        'secret field',
        'shortcut',
        'program',
      ],
    ],
    ['Grammar', []],
    ['Program', ['operation']],
  ];
  const PSEUDO = {
    playwright: {
      name: 'Playwright',
      detail: "Playwright's config (playwright.config.ts): set at the root profile, for every test.",
    },
  };
  const groupOf = (k) => (GROUPS.find(([, ks]) => ks.includes(k)) ?? ['Grammar'])[0];
  /** Kinds that are the program's, never switched off in a profile. */
  const NEVER_OFF = new Set(['operation']);
  /** Kinds whose new entry is written with what it means and an example line (the grammar's words). */
  const NOT_WORDS = new Set([
    'template',
    'word kind',
    'setting',
    'signal',
    'trigger',
    'service',
    'secret field',
    'operation',
    'verb way',
    'shortcut',
    'program',
    'icon',
    'cause',
  ]);
  /** Kinds that are part of the program, never added from a profile. */
  const NO_NEW = new Set(['operation', 'playwright']);
  const SHAPE = {
    type: '{"query":"css=.thing"} or {"usual":"button"}',
    valuetype: '{"pattern":"T-[0-9]+","examples":["T-12"]}',
    template: '{"pattern":"…","makes":"Step","about":"…","example":"…"}',
    'word kind': '{"layer":"…","about":"…","example":"…"}',
    setting: '{"value":5000}',
    signal: '{"on":{"text":"Out of stock"},"about":"…"}',
    trigger: '{"on":"page load","step":"…"}',
    'secret field': '{"words":["pin"],"about":"…"}',
    service: '{"help":"…","fields":{"url":{"type":"text"}}}',
    'verb way': '{"value":"hover over it, then click it"}',
    shortcut: '{"mac":"Meta+Shift+S","otherwise":"Control+Shift+S"}',
    program: '{"win32":"C:/Apps/claims.exe","darwin":"/Applications/Claims.app"}',
    icon: '{"value":["dismiss x","shut"]}',
    cause: '{"when":"text:Session expired","cause":"The session timed out: sign in again first"}',
  };
  const MARK = {
    locked: 'built in',
    inherited: 'inherited',
    own: 'own',
    overrides: 'overrides',
    removed: 'switched off here',
  };

  const S = {
    at: ROOT, // the profile shown: PlayBlocks, project, project/Pega …
    kind: '', // the kind of the branch last opened or the entry selected (what ＋ New adds)
    names: [], // profile folders: Pega, Pega/Claims …
    list: [], // profile.list: includes and clashes per profile
    groups: [], // the kinds in force at the profile, with counts
    all: [], // every entry of every kind at the profile (inherited too)
    find: '',
    withExamples: false,
    pick: undefined, // the entry selected
    loading: false,
    open: new Set(['Blocks', 'blocks:build']), // branches open in the tree
  };
  const host = () => $('#profile-editor');
  const box = () => $('#defs-inspector');
  /** The entries of the kind last opened (the agent's rows, ＋ New, reveal). */
  const kindEntries = (k = S.kind) => S.all.filter((n) => n.defKind === k);

  // ---- profiles: pointers and names ----
  const nameOf = (p) => (p === ROOT ? 'default' : p.slice(ROOT.length + 1));
  const ptrOf = (name) => (name === 'default' ? ROOT : `${ROOT}/${name}`);
  const labelOf = (p) => (p === SHIPPED ? 'PlayBlocks' : p === ROOT ? 'Project' : p.split('/').at(-1));
  const parentOf = (p) =>
    p === SHIPPED
      ? undefined
      : p === ROOT
        ? SHIPPED
        : p.split('/').length === 2
          ? ROOT
          : p.split('/').slice(0, -1).join('/');
  const chainOf = (p) => {
    const out = [];
    for (let x = p; x; x = parentOf(x)) out.unshift(x);
    return out;
  };
  const childrenOf = (p) =>
    p === SHIPPED ? [ROOT] : S.names.map(ptrOf).filter((x) => x !== ROOT && parentOf(x) === p);
  /** The profile an entry's layer names: PlayBlocks (or a built-in profile), project, profile Pega. */
  const ptrOfLayer = (from) =>
    !from || from === SHIPPED || / \(built in\)$/.test(from)
      ? SHIPPED
      : from === 'project'
        ? ROOT
        : from.startsWith('profile ')
          ? ptrOf(from.slice(8))
          : SHIPPED;
  const slug = (k) => k.replaceAll(' ', '-');
  const entryPtr = (p, kind, key) => `${p}/${slug(kind)}/${key}`;
  const listOf = (p) => S.list.find((x) => x.name === nameOf(p));
  const readOnlyHere = () => S.at === SHIPPED;

  // ---- loading ----
  async function loadProfiles() {
    S.list = (await call('profile.list', {})) ?? [];
    S.names = S.list.map((x) => x.name).filter((n) => n !== 'default');
    if (S.at !== SHIPPED && S.at !== ROOT && !S.names.includes(nameOf(S.at))) S.at = ROOT;
  }
  async function loadGroups() {
    const [r] = await call('defs.tree', { at: S.at });
    S.groups = r.nodes.filter((n) => n.kind === 'group');
  }
  async function loadAll() {
    const [r] = await call('defs.tree', { at: S.at, inherited: true, all: true });
    S.all = r.nodes.filter((n) => n.kind === 'entry');
  }
  /** Show a profile: the breadcrumb, its menu, the search and the tree of everything it has. */
  async function show(at = S.at, kind = S.kind) {
    S.at = at;
    S.kind = kind;
    S.pick = undefined;
    S.loading = true;
    draw();
    try {
      await loadProfiles();
      await Promise.all([loadGroups(), loadAll()]);
    } catch (err) {
      status(err.message, true);
    }
    S.loading = false;
    draw();
    if (S.kind === 'playwright') await window.pbApp?.showMasterPanel?.();
    drawInspector();
    if (mapDoc?.section.classList.contains('on')) drawMap();
    return { profile: S.at, kind: S.kind, entries: S.all.length };
  }
  async function refresh() {
    if (!host()) return;
    return show(S.at, S.kind);
  }
  /** Open a kind's branch (and its group's). */
  async function pickKind(k) {
    S.kind = k;
    S.pick = undefined;
    S.open.add(groupOf(k));
    S.open.add(`kind:${k}`);
    draw();
    if (k === 'playwright') await window.pbApp?.showMasterPanel?.();
    drawInspector();
  }

  // ---- the breadcrumb, the parents and the menu ----
  function crumbs() {
    const chain = chainOf(S.at);
    const kids = childrenOf(S.at);
    const own = listOf(S.at);
    return html`<nav class="pf-crumbs" aria-label="Profiles">
        ${chain.map(
          (p, k) => html`${k ? html`<span class="pf-sep" aria-hidden="true">›</span>` : nothing}<button
              type="button"
              class=${`pf-crumb${p === S.at ? ' on' : ''}`}
              data-profile=${p}
              aria-current=${p === S.at ? 'true' : 'false'}
              title=${p === SHIPPED ? 'PlayBlocks: built in, read only' : p === ROOT ? 'The project: the root profile' : `profiles/${nameOf(p)}/`}
              @click=${() => show(p)}>${labelOf(p)}</button>`,
        )}
        ${
          kids.length
            ? html`<button type="button" class="pf-kids" title="The profiles inside this one" aria-label="Profiles inside this one"
                @click=${(e) =>
                  window.pbInline.menu(
                    e,
                    kids.map((k) => [labelOf(k), () => show(k)]),
                  )}>›▾</button>`
            : nothing
        }
        ${
          S.at !== SHIPPED
            ? html`<button type="button" class="pf-add" title="A new profile inside this one, or another parent" aria-label="Add"
                @click=${(e) =>
                  window.pbInline.menu(e, [
                    ['New profile inside this one', () => newProfile(S.at)],
                    S.at !== ROOT && ['Another parent (inherit from …)', addInclude],
                  ])}>＋</button>`
            : nothing
        }
        <span class="bar-gap"></span>
        <button type="button" class="pf-menu-btn" aria-haspopup="menu" title="What you can do with this profile" @click=${profileMenu}>Profile ▾</button>
      </nav>
      ${
        (own?.includes ?? []).length
          ? html`<div class="pf-fork" aria-label="Other parents"><span class="muted" title="It also inherits from">⑂ also from</span>
            ${own.includes.map(
              (inc) =>
                html`<span class="pf-parent inc">${inc}<button type="button" class="x" aria-label=${`Stop inheriting from ${inc}`} title="Stop inheriting from it" @click=${() => dropInclude(inc)}>×</button></span>`,
            )}</div>`
          : nothing
      }
      ${(own?.clashes ?? []).map(
        (
          c,
        ) => html`<div class="pf-clash" role="alert">"${c.type ?? c.key}" comes from ${(c.candidates ?? []).map((x) => x.include ?? x).join(' and ')}:
          ${(c.candidates ?? []).map(
            (x) =>
              html`<button type="button" @click=${() => settle(c, x.include ?? x)}>Use ${x.include ?? x}'s</button>`,
          )}
          <button type="button" @click=${() => keepBoth(c)}>Keep both…</button></div>`,
      )}`;
  }
  /** The one menu of the profile's named actions. */
  function profileMenu(e) {
    const p = S.at;
    const testFile = window.pbApp?.state?.file;
    const isTest = !!testFile && /\.(spec|test)\.[cm]?[jt]s$/.test(testFile);
    window.pbInline.menu(e, [
      ['Inheritance map', openMap],
      p !== SHIPPED && ['New profile from this one', () => newProfile(p)],
      isTest && ['Profile for this test', profileForTest],
      p !== SHIPPED && ['Copy from another profile…', copyFrom],
      p !== SHIPPED && p !== ROOT && ['Effective view', () => window.pbOpenProfileView?.(nameOf(p))],
    ]);
  }

  // ---- the tree: everything the profile has, by kind; each leaf drawn as its block ----
  const shortValue = (v) => {
    const s = typeof v === 'string' ? v : JSON.stringify(v);
    return s === undefined ? 'unset' : s.length > 40 ? `${s.slice(0, 39)}…` : s;
  };
  /** The block a kind's entries make in a step, for the leaf's colour: none for the run's own kinds. */
  const BLOCK_OF = {
    verb: 'sb_do',
    'verb way': 'sb_do',
    shortcut: 'sb_do',
    program: 'sb_do',
    adverb: 'sb_do',
    type: 'sb_query',
    icon: 'sb_query',
    valuetype: 'sb_value',
    unit: 'sb_value',
    state: 'sb_check',
    claimverb: 'sb_check',
    relation: 'sb_check',
  };
  const colours = new Map();
  /** A block type's colour, read once from a block made off screen. */
  function colourOf(type) {
    if (!type) return '';
    if (!colours.has(type)) {
      let c = '';
      try {
        const B = window.Blockly;
        if (!colourOf.ws) colourOf.ws = new B.Workspace();
        const b = colourOf.ws.newBlock(type);
        c = b.getColour();
        b.dispose(false);
      } catch {}
      colours.set(type, c);
    }
    return colours.get(type);
  }
  const hasExamples = (n) => !!n.example;
  const blockHasExamples = (b) => !!window.pbGallery?.of(b.type)?.length;
  const q = () => S.find.trim().toLowerCase();
  const hit = (text) => !q() || text.toLowerCase().includes(q());
  const MARK_TIP = {
    own: 'its own here',
    overrides: 'overridden here (its own copy)',
    inherited: 'inherited',
    locked: 'built in (inherited from PlayBlocks)',
    removed: 'switched off here',
  };
  function toggle(id) {
    if (S.open.has(id)) S.open.delete(id);
    else S.open.add(id);
    draw();
  }
  function branch(id, label, count, body, extra = nothing) {
    const open = !!q() || S.open.has(id);
    return html`<li role="treeitem" aria-expanded=${open ? 'true' : 'false'} class="pf-branch" data-branch=${id}>
      <button type="button" class="pf-twisty" @click=${() => toggle(id)}><span aria-hidden="true">${open ? '▾' : '▸'}</span> ${label}
        <span class="pf-count muted">${count}</span>${extra}</button>
      ${open ? html`<ul role="group">${body()}</ul>` : nothing}</li>`;
  }
  /** A word's forms and where it stands, from the grammar, once per word: shown on hover. */
  const formsSeen = new Map();
  function showForms(n, el) {
    if (NOT_WORDS.has(n.defKind) || n.defKind === 'type' || n.defKind === 'valuetype') return;
    const key = `${n.defKind}:${n.name}`;
    const put = (line) => {
      if (line && !el.title.includes(line)) el.title = `${el.title}\n${line}`;
    };
    if (formsSeen.has(key)) return put(formsSeen.get(key));
    formsSeen.set(key, '');
    call('grammar.lookup', { word: n.name })
      .then(([r]) => {
        const hit = (r.hits ?? []).find((h) => h.key === n.name && h.kind === n.defKind) ?? r.hits?.[0];
        if (!hit) return;
        const forms = (hit.forms ?? []).map((f) => f.text).join(', ');
        const line = [forms ? `forms: ${forms}` : '', hit.where ? `where: ${hit.where}` : '']
          .filter(Boolean)
          .join(' · ');
        formsSeen.set(key, line);
        put(line);
      })
      .catch(() => {});
  }
  /** One entry as its block: the colour of the block it makes, its mark as the leaf's edge. */
  function leaf(n) {
    const greyed = n.runWide && S.at !== ROOT;
    const on = S.pick?.pointer === n.pointer;
    const c = colourOf(BLOCK_OF[n.defKind]);
    const forms = [
      n.detail,
      n.example ? `e.g. ${n.example}` : '',
      MARK_TIP[n.mark] ?? '',
      n.from ? `from ${n.from}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    return html`<li role="treeitem" tabindex="-1"
      class=${`pf-entry pf-leaf m-${n.mark}${greyed ? ' greyed' : ''}${on ? ' on' : ''}${c ? ' block' : ''}`}
      style=${c ? `--leaf:${c}` : ''}
      aria-selected=${on ? 'true' : 'false'}
      data-path=${JSON.stringify(n.pointer.split('/'))}
      data-mark=${n.mark ?? ''}
      draggable=${n.example && n.mark !== 'removed' && n.defKind !== 'setting' ? 'true' : 'false'}
      title=${forms}
      @click=${() => select(n)}
      @dblclick=${() => openEntry(n)}
      @mouseenter=${(e) => showForms(n, e.currentTarget)}
      @contextmenu=${(e) => menu(e, n)}
      @dragstart=${(e) => dragStart(e, n)}>
      <span class="pf-dot" aria-hidden="true">${n.mark === 'own' || n.mark === 'overrides' ? '●' : ''}</span>
      <span class="name">${n.name}</span>
      ${n.defKind === 'setting' ? html`<code class="pf-value">${shortValue(n.value)}</code>` : nothing}
      ${n.mark === 'overrides' ? html`<span class="mark">overrides</span>` : nothing}
      ${greyed ? html`<span class="pf-from">root only</span>` : nothing}
    </li>`;
  }
  /** A block of the catalog as a leaf: drawn in its colour, dragged or double-clicked into the test. */
  function blockLeaf(b) {
    const c = colourOf(b.type);
    const on = S.pick?.block === b.type;
    return html`<li role="treeitem" tabindex="-1" class=${`pf-entry pf-leaf block${on ? ' on' : ''}`} style=${c ? `--leaf:${c}` : ''}
      data-block=${b.type} draggable="true" title=${`${b.help}\nDrag it in, or double-click to add it after the selected step.`}
      aria-selected=${on ? 'true' : 'false'}
      @click=${() => selectBlock(b)}
      @dblclick=${() => window.pbBlockMenu.add(b.type)}
      @contextmenu=${(e) =>
        window.pbInline.menu(e, [
          ['Add to the test', () => window.pbBlockMenu.add(b.type)],
          blockHasExamples(b) && ['Show examples', () => window.pbScratch?.openGallery?.(b.type)],
        ])}
      @dragstart=${(e) => {
        e.dataTransfer.setData(DRAG_BLOCK, b.type);
        e.dataTransfer.effectAllowed = 'copy';
      }}><span class="name">${b.name}</span></li>`;
  }
  function blocksBranch() {
    const cat = window.pbBlockCatalog ?? { groups: [], blocks: [] };
    const fits = (b) => hit(`${b.name} ${b.type} ${b.help}`) && (!S.withExamples || blockHasExamples(b));
    const groups = cat.groups
      .map((g) => ({ g, blocks: cat.blocks.filter((b) => b.group === g.id && fits(b)) }))
      .filter((x) => x.blocks.length);
    if (!groups.length) return nothing;
    const n = groups.reduce((a, x) => a + x.blocks.length, 0);
    return branch('Blocks', 'Blocks', n, () =>
      groups.map((x) => branch(`blocks:${x.g.id}`, x.g.name, x.blocks.length, () => x.blocks.map(blockLeaf))),
    );
  }
  function kindBranch(g) {
    const k = g.defKind;
    const fits = (n) =>
      hit(`${n.name} ${n.detail ?? ''} ${n.example ?? ''}`) && (!S.withExamples || hasExamples(n));
    const rank = { own: 0, overrides: 0, inherited: 1, locked: 2, removed: 3 };
    const list = kindEntries(k)
      .filter(fits)
      .sort((a, b) => (rank[a.mark] ?? 3) - (rank[b.mark] ?? 3) || a.name.localeCompare(b.name));
    const pinned = k === 'type' && S.at === ROOT && !q();
    if (!list.length && !pinned) return nothing;
    const mine = list.filter((n) => n.mark === 'own' || n.mark === 'overrides').length;
    const canAdd = !readOnlyHere() && !NO_NEW.has(k);
    return branch(
      `kind:${k}`,
      g.name,
      list.length,
      () =>
        html`${pinned ? html`<li class="pf-pinned-row">${mainArea()}</li>` : nothing}${list.map(leaf)}${
          canAdd
            ? html`<li class="pf-newrow"><button type="button" class="link" @click=${() => {
                S.kind = k;
                addEntry();
              }}>＋ New ${g.name}</button></li>`
            : nothing
        }`,
      mine ? html`<span class="pf-own" title=${`${mine} of its own here`}>●${mine}</span>` : nothing,
    );
  }
  function tree() {
    const byGroup = new Map(GROUPS.map(([g]) => [g, []]));
    for (const g of S.groups) byGroup.get(groupOf(g.defKind))?.push(g);
    const out = [blocksBranch()];
    if (S.at === ROOT && hit('playwright config'))
      out.push(
        html`<li role="treeitem" class="pf-entry pf-leaf m-own" title=${PSEUDO.playwright.detail} @click=${() => {
          S.kind = 'playwright';
          S.pick = undefined;
          drawInspector();
          window.pbApp?.showMasterPanel?.();
        }}><span class="name">Playwright config</span></li>`,
      );
    for (const [g, ks] of byGroup) {
      if (!ks.length) continue;
      const kids = ks.map(kindBranch).filter((x) => x !== nothing);
      if (!kids.length) continue;
      out.push(branch(g, g, kids.length, () => kids));
    }
    return html`<ul class="pf-tree" role="tree" aria-label="Everything the profile has">${out}</ul>`;
  }
  function searchBox() {
    return html`<div class="pf-search">
      <input type="search" id="pf-find" placeholder="Find a block, word, type, setting…" aria-label="Find in the profile" .value=${S.find}
        @input=${(e) => {
          S.find = e.target.value;
          draw();
        }}>
      <label title="Only what has examples"><input type="checkbox" .checked=${S.withExamples} @change=${(
        e,
      ) => {
        S.withExamples = e.target.checked;
        draw();
      }}> has examples</label></div>`;
  }
  // The Main Area: a reserved element type PlayBlocks does not define, pinned at the top.
  let mainAreaDef;
  function mainArea() {
    if (mainAreaDef === undefined) {
      mainAreaDef = null;
      call('categories.list', {})
        .then((cats) => {
          mainAreaDef = (cats ?? []).find((c) => c.name.toLowerCase() === 'main area') ?? false;
          draw();
        })
        .catch(() => {});
    }
    const m = mainAreaDef || undefined;
    return html`<div class=${`pf-pinned main-area${m ? ' defined' : ''}`} data-category="main area"><button type="button" class="link"
      title="Main Area: whatever it matches becomes the default context of every step. Undefined: every step looks everywhere."
      @click=${() => window.pbApp.editCategory(m ?? { name: 'Main Area', query: '', where: 'here' })}>Main Area</button>
      <span class="muted">${m ? m.query : 'undefined: steps look everywhere'}</span></div>`;
  }

  function draw() {
    const h = host();
    if (!h) return;
    render(
      html`${crumbs()}${searchBox()}<div class="pf-entries" aria-busy=${S.loading ? 'true' : 'false'}>${S.loading && !S.all.length ? html`<p class="muted">Reading…</p>` : tree()}</div>`,
      h,
    );
    const mp = $('#master-panel');
    if (mp) mp.hidden = S.kind !== 'playwright';
  }

  // ---- the details of one entry, and its actions ----
  function select(n) {
    S.pick = n;
    S.kind = n.defKind;
    $('#side-details')?.setAttribute('data-showing', 'entry');
    draw();
    drawInspector();
  }
  /** A block of the catalog selected in the tree: its help in the details. */
  function selectBlock(b) {
    S.pick = { block: b.type, name: b.name, detail: b.help };
    $('#side-details')?.setAttribute('data-showing', 'entry');
    draw();
    drawInspector();
  }
  /** An entry's example line in the scratch area, never in the project. */
  function showExamples(n) {
    window.pbScratch.openGallery(n.name, [
      { id: n.pointer, title: n.name, about: n.detail ?? '', lines: [n.example] },
    ]);
    return false;
  }
  function actionsOf(n) {
    const at = S.at;
    const list = [];
    if (n.mark === 'removed') {
      list.push(['Bring back (inherit)', () => change(n, 'inherit')]);
      list.push(['Copy to this profile', () => copyInto(n, at)]);
      return list;
    }
    if (n.example && S.kind !== 'setting') list.push(['Add to the test', () => useEntry(n)]);
    list.push([n.mark === 'own' || n.mark === 'overrides' ? 'Edit' : 'Open', () => openEntry(n)]);
    if (n.example && S.kind !== 'setting') list.push(['Show examples', () => showExamples(n)]);
    if (n.from && ptrOfLayer(n.from) !== at) list.push(["Go to where it's set", () => goTo(n)]);
    if (n.file && n.mark !== 'locked' && !/^src\//.test(n.file))
      list.push([`Open ${n.file}`, () => jump(n.file)]);
    if (at === SHIPPED) return [...list, ['Copy to profile…', () => copyTo(n)]];
    if (n.mark === 'locked' || n.mark === 'inherited') {
      if (S.kind !== 'operation') list.push(['Override here', () => copyInto(n, at)]);
    }
    if (S.kind !== 'operation') list.push(['Copy to profile…', () => copyTo(n)]);
    if (n.mark === 'own' || n.mark === 'overrides') list.push(['Reset here', () => change(n, 'inherit')]);
    if (!NEVER_OFF.has(S.kind) && n.mark !== 'own')
      list.push([
        S.kind === 'setting' ? "Use PlayBlocks' default here" : 'Switch off here…',
        () => (S.kind === 'setting' ? change(n, 'off') : switchOff(n)),
      ]);
    return list;
  }
  function drawInspector(extra) {
    const b = box();
    if (!b) return;
    if (extra) requestAnimationFrame(() => b.scrollIntoView({ block: 'nearest' }));
    const n = S.pick;
    if (!n) {
      render(
        html`<p class="muted">${S.at === SHIPPED ? 'PlayBlocks: what ships, read only. Override an entry in a profile to change it there.' : 'Click an entry: where it is set, and what you can do with it. Right-click for the same; drag it onto the canvas to use it.'}</p>${extra ?? nothing}`,
        b,
      );
      return;
    }
    if (n.block) {
      const blk = window.pbBlockCatalog?.blocks.find((x) => x.type === n.block);
      render(
        html`<h3>${n.name}</h3><p>${n.detail}</p><p class="muted">A block: drag it into the test, or add it after the selected step.</p>
          <div class="defs-actions"><button type="button" @click=${() => window.pbBlockMenu.add(n.block)}>Add to the test</button>
          ${blk && blockHasExamples(blk) ? html`<button type="button" @click=${() => window.pbScratch.openGallery(n.block)}>Show examples</button>` : nothing}</div>`,
        b,
      );
      return;
    }
    const greyed = n.runWide && S.at !== ROOT;
    render(
      html`<h3>${n.name}</h3>
        <p class="muted">${MARK[n.mark] ?? ''}${n.from ? ` · set in ${n.from}` : ''}${n.file ? ` · ${n.file}` : ''}</p>
        ${n.detail ? html`<p>${n.detail}</p>` : nothing}
        ${n.example ? html`<p class="pf-example"><span class="muted">Example</span> <code>${n.example}</code></p>` : nothing}
        ${S.kind === 'setting' ? settingForm(n, greyed) : nothing}
        <div class="defs-actions">${actionsOf(n).map(
          ([label, fn]) => html`<button type="button" @click=${() => run(fn)}>${label}</button>`,
        )}</div>${extra ?? nothing}`,
      b,
    );
  }
  function settingForm(n, greyed) {
    if (S.at === SHIPPED) return html`<p>Default: <code>${shortValue(n.value)}</code></p>`;
    if (greyed)
      return html`<p class="muted">Run-wide: it is set on the root profile (Project) only, for the whole run. Value: <code>${shortValue(n.value)}</code></p>`;
    const id = 'pf-setting-value';
    return html`<form class="pf-setting" @submit=${(e) => {
      e.preventDefault();
      const raw = e.target.querySelector(`#${id}`).value;
      let value;
      try {
        value = JSON.parse(raw);
      } catch {
        value = raw;
      }
      run(() =>
        call('settings.set', {
          key: n.name,
          value,
          ...(S.at === ROOT ? {} : { profile: nameOf(S.at) }),
        }).then(() => status(`${n.name} is ${shortValue(value)} in ${labelOf(S.at)}`)),
      );
    }}><label for=${id}>Value here</label> <input id=${id} .value=${JSON.stringify(n.value) ?? ''}> <button type="submit">Set here</button></form>`;
  }
  /** Run an action; a change redraws what it touched. */
  async function run(fn) {
    try {
      const changed = await fn();
      if (changed !== false) await refresh();
    } catch (err) {
      status(err.message, true);
    }
  }
  /** One entry in its editor: an element type in the type editor, any other as its definition block. */
  function openEntry(n) {
    if (n.mark === 'removed') return;
    const p = ptrOfLayer(n.from);
    if (n.defKind === 'type')
      return window.pbDefEditor.open(n.name, {
        profile: S.at === ROOT || S.at === SHIPPED ? undefined : nameOf(S.at),
        readOnly: !(n.mark === 'own' || n.mark === 'overrides'),
      });
    return window.pbDefEditor.openEntry({
      key: n.name,
      kind: n.defKind,
      about: n.detail ?? '',
      from: n.from ?? '',
      file: n.file ?? '',
      mark: MARK[n.mark] ?? '',
      profile: labelOf(p),
    });
  }
  async function jump(file) {
    await window.pbExplorer.drive({ reveal: `file:${file}` });
    await window.pbExplorer.openFile(file.split('/'));
    return false;
  }
  async function goTo(n) {
    await show(ptrOfLayer(n.from), S.kind);
    const there = kindEntries(n.defKind).find((x) => x.name === n.name);
    if (there) select(there);
    return false;
  }
  async function useEntry(n) {
    await window.pbApp.addLine(n.example);
    status(`Added: ${n.example}`);
    return false;
  }
  const change = (n, action) =>
    call('defs.change', { at: n.pointer, action }).then(() =>
      status(
        action === 'off' && S.kind === 'setting'
          ? `${n.name} is PlayBlocks' own value in ${labelOf(S.at)}`
          : action === 'off'
            ? `${n.name} is switched off in ${labelOf(S.at)} and the profiles inside it${n.defKind === 'verb' || n.defKind === 'word kind' ? ' (with what rests on it: its variants, its words)' : ''}`
            : `${n.name}: ${labelOf(S.at)} takes it from above again`,
      ),
    );
  /** The pointer of an entry where it is set (a removed one: in the profile above). */
  const sourcePtr = (n) =>
    n.mark === 'removed' ? entryPtr(parentOf(S.at) ?? SHIPPED, n.defKind, n.name) : n.pointer;
  async function copyInto(n, to, key) {
    await call('defs.copy', { from: sourcePtr(n), to, ...(key ? { key } : {}) });
    status(`${key ?? n.name} is now ${labelOf(to)}'s own (a copy: no link back)`);
  }
  function profileChoices(except) {
    return [ROOT, ...S.names.map(ptrOf)].filter((p) => p !== except);
  }
  async function copyTo(n) {
    const v = await window.pbInline.form(
      box(),
      `Copy ${n.name} to a profile`,
      [
        {
          name: 'to',
          label: 'Profile',
          value: labelOf(S.at === SHIPPED ? ROOT : S.at),
          placeholder: profileChoices().map(labelOf).join(', '),
        },
        { name: 'key', label: 'Under the name', value: n.name },
      ],
      'Copy',
    );
    if (!v?.to) return false;
    const to = profileChoices().find(
      (p) => labelOf(p).toLowerCase() === v.to.trim().toLowerCase() || nameOf(p) === v.to.trim(),
    );
    if (!to) throw new Error(`No profile ${v.to}`);
    await copyInto(n, to, v.key && v.key !== n.name ? v.key : undefined);
    return show(to, S.kind).then(() => false);
  }
  async function switchOff(n) {
    drawInspector(html`<p class="muted">Looking for where it is used…</p>`);
    const [u] = await call('defs.usage', { at: n.pointer, uses: true });
    const lines = u.uses ?? [];
    const go = await new Promise((resolve) => {
      drawInspector(html`<div class="pf-confirm" role="alertdialog" aria-label="Switch off">
        <p><strong>Switch off "${n.name}" in ${labelOf(S.at)}?</strong> It will not be there in ${labelOf(S.at)} and the profiles inside it; lines that use it stop reading there.</p>
        ${
          lines.length
            ? html`<p>Used in ${lines.length}${lines.length >= 200 ? '+' : ''} line${lines.length === 1 ? '' : 's'}:</p><ul class="pf-uses">${lines
                .slice(0, 30)
                .map((l) => html`<li><code>${l.file}:${l.line}</code> ${l.text}</li>`)}</ul>`
            : html`<p class="muted">No test or flow line uses it.</p>`
        }
        <div class="defs-actions"><button type="button" @click=${() => resolve(false)}>Cancel</button><button type="button" class="danger" @click=${() => resolve(true)}>Switch it off</button></div></div>`);
    });
    if (!go) {
      drawInspector();
      return false;
    }
    await change(n, 'off');
  }
  async function addEntry() {
    const g = S.groups.find((x) => x.defKind === S.kind);
    const word = !NOT_WORDS.has(S.kind) && S.kind !== 'type' && S.kind !== 'valuetype';
    S.pick = undefined;
    const v = await window.pbInline.form(
      box(),
      `A new ${g?.name ?? S.kind} in ${labelOf(S.at)}`,
      [
        { name: 'key', label: S.kind === 'setting' ? 'Setting' : 'Name' },
        ...(word
          ? [
              { name: 'about', label: 'What it means' },
              { name: 'example', label: 'An example line' },
            ]
          : []),
        {
          name: 'value',
          label: 'Definition',
          value: '{}',
          placeholder: SHAPE[S.kind] ?? '{"about":"…","example":"…"}',
        },
      ],
      'Add',
    );
    if (!v?.key) return;
    try {
      const value = JSON.parse(v.value || '{}');
      if (v.about) value.about = v.about;
      if (v.example) value.example = v.example;
      await call('defs.add', { at: S.at, kind: S.kind, key: v.key, value });
      status(`Added ${v.key} to ${labelOf(S.at)}`);
      await refresh();
      const n = kindEntries().find((x) => x.name === v.key);
      if (n) select(n);
    } catch (err) {
      status(err.message, true);
    }
  }

  // ---- the right-click menu ----
  let menuEl;
  function closeMenu() {
    menuEl?.remove();
    menuEl = undefined;
  }
  function menu(e, n) {
    e.preventDefault();
    select(n);
    closeMenu();
    menuEl = document.createElement('div');
    menuEl.className = 'dv-menu pf-menu';
    menuEl.setAttribute('role', 'menu');
    const items = actionsOf(n);
    if (!readOnlyHere() && !NO_NEW.has(S.kind))
      items.push([
        `＋ New ${S.groups.find((x) => x.defKind === S.kind)?.name ?? S.kind}`,
        () => addEntry().then(() => false),
      ]);
    for (const [label, fn] of items) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.textContent = label;
      b.addEventListener('click', () => {
        closeMenu();
        run(fn);
      });
      menuEl.append(b);
    }
    document.body.append(menuEl);
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = `${Math.max(4, Math.min(e.clientX, innerWidth - r.width - 4))}px`;
    menuEl.style.top = `${Math.max(4, Math.min(e.clientY, innerHeight - r.height - 4))}px`;
    menuEl.querySelector('button')?.focus();
  }
  document.addEventListener('mousedown', (e) => menuEl && !menuEl.contains(e.target) && closeMenu());
  document.addEventListener('keydown', (e) => e.key === 'Escape' && closeMenu());

  // ---- drag onto the canvas ----
  const DRAG = 'application/x-playblocks-line';
  const DRAG_BLOCK = 'application/x-playblocks-block';
  function dragStart(e, n) {
    if (!n.example) return e.preventDefault();
    e.dataTransfer.setData(DRAG, n.example);
    e.dataTransfer.setData('text/plain', n.example);
    e.dataTransfer.effectAllowed = 'copy';
  }
  /** Drops land on the canvas, or on the scratch area while its tab shows. */
  function wireDrop() {
    for (const id of ['#blockly', '#scratch-ws']) wireDropOn($(id), id === '#scratch-ws');
  }
  function wireDropOn(target, scratch) {
    if (!target) return;
    target.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes(DRAG) || e.dataTransfer?.types?.includes(DRAG_BLOCK)) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    target.addEventListener('drop', async (e) => {
      const text = e.dataTransfer?.getData(DRAG);
      const type = e.dataTransfer?.getData(DRAG_BLOCK);
      if (!text && !type) return;
      e.preventDefault();
      try {
        const ws = scratch ? window.pbScratch.ws() : undefined;
        if (type) await dropBlock(type, e.clientX, e.clientY, ws);
        else await dropLine(text, e.clientX, e.clientY, ws);
      } catch (err) {
        status(err.message, true);
      }
    });
  }
  /** A line from an example, put where it was dropped and joined to the nearest step there. */
  async function dropLine(text, x, y, ws = window.pbApp.mainWs()) {
    if (ws === window.pbApp.mainWs() && !window.pbApp.state.file)
      throw new Error('Open a test or a flow first');
    const b = await window.pbSentence.lineFromText(ws, text);
    place(ws, b, x, y);
    status(`Added: ${text}`);
    return b;
  }
  /** A block of the catalog, put where it was dropped and joined to the nearest step there. */
  async function dropBlock(type, x, y, ws = window.pbApp.mainWs()) {
    if (ws === window.pbApp.mainWs() && !window.pbApp.state.file)
      throw new Error('Open a test or a flow first');
    const b = window.pbBlockMenu.make(ws, type);
    place(ws, b, x, y);
    status(`Added a ${window.pbBlockCatalog?.blocks.find((c) => c.type === type)?.name ?? type} block`);
    return b;
  }
  function place(ws, b, x, y) {
    const B = window.Blockly;
    for (const d of b.getDescendants(false)) d.initSvg();
    b.render();
    const at = B.utils.svgMath.screenToWsCoordinates(ws, new B.utils.Coordinate(x, y));
    b.moveTo(at);
    // The nearest place a statement can join (a step's next or a statement input), as Blockly snaps.
    const prev = b.previousConnection;
    const best = prev?.closest(60, new B.utils.Coordinate(0, 0))?.connection;
    if (best && prev) {
      const after = best.targetBlock();
      if (after) after.previousConnection.disconnect();
      best.connect(prev);
      if (after && b.nextConnection) b.nextConnection.connect(after.previousConnection);
    }
    // A phrase left loose is a step of its own, as when it is dragged from anywhere else.
    if (window.pbSentence?.isPhrase(b) && !b.getParent()) window.pbSentence.dropLoose(b);
    b.select?.();
  }

  // ---- profiles: new, include, settle, copy from ----
  async function newProfile(parent) {
    const inside = parent === ROOT || parent === SHIPPED ? '' : `${nameOf(parent)}/`;
    S.pick = undefined;
    const v = await window.pbInline.form(
      box(),
      inside ? `A new profile inside ${labelOf(parent)}` : 'A new profile in the project',
      [{ name: 'name', label: 'Name', placeholder: 'Pega' }],
      'Make it',
    );
    if (!v?.name) return;
    const name = `${inside}${v.name.trim().replace(/^\/+|\/+$/g, '')}`;
    try {
      await call('profile.new', { name });
      status(`Made the profile ${name}`);
      await show(ptrOf(name));
    } catch (err) {
      status(err.message, true);
    }
  }
  async function profileForTest() {
    const file = window.pbApp.state.file;
    const stem = file
      .split('/')
      .at(-1)
      .replace(/\.(spec|test)\.[cm]?[jt]s$/, '')
      .replace(/[^\w-]+/g, '-');
    const v = await window.pbInline.form(
      box(),
      `A profile of its own for ${file}`,
      [{ name: 'name', label: 'Name', value: stem }],
      'Make it',
    );
    if (!v?.name) return;
    try {
      await call('profile.new', { name: v.name });
      window.pbApp.addCodeAtTop(`profile('${v.name.replace(/'/g, "\\'")}');`);
      status(`Made the profile ${v.name}; the test switches it on at its top (save the test to keep that)`);
      await show(ptrOf(v.name));
    } catch (err) {
      status(err.message, true);
    }
  }
  async function addInclude() {
    const choices = profileChoices(S.at).filter((p) => p !== ROOT && !chainOf(S.at).includes(p));
    const v = await window.pbInline.form(
      box(),
      `${labelOf(S.at)} also inherits from…`,
      [{ name: 'from', label: 'Profile', placeholder: [...choices.map(nameOf), 'builtin:pega'].join(', ') }],
      'Add',
    );
    if (!v?.from) return;
    try {
      await call('profile.include', { name: nameOf(S.at), from: v.from.trim() });
      status(`${labelOf(S.at)} inherits from ${v.from} too`);
      await refresh();
    } catch (err) {
      status(err.message, true);
    }
  }
  async function dropInclude(inc) {
    const rest = (listOf(S.at)?.includes ?? []).filter((x) => x !== inc);
    await run(() =>
      call('settings.set', { key: 'includes', value: rest, profile: nameOf(S.at) }).then(() =>
        status(`${labelOf(S.at)} no longer inherits from ${inc}`),
      ),
    );
  }
  const settle = (c, winner) =>
    run(() =>
      call('profile.settle', { name: nameOf(S.at), type: c.type ?? c.key, winner }).then(() =>
        status(`${c.type ?? c.key}: ${winner}'s is the one in ${labelOf(S.at)}`),
      ),
    );
  async function keepBoth(c) {
    const cands = (c.candidates ?? []).map((x) => x.include ?? x);
    const v = await window.pbInline.form(
      box(),
      `Keep both versions of ${c.type ?? c.key}`,
      [
        { name: 'copy', label: 'Copy the one from', value: cands[1] ?? '' },
        { name: 'key', label: 'Under the name', value: `${c.type ?? c.key} (${cands[1] ?? ''})` },
      ],
      'Copy it',
    );
    if (!v?.copy || !v.key) return;
    const from = v.copy.startsWith('builtin:') ? SHIPPED : ptrOf(v.copy);
    const other = cands.find((x) => x !== v.copy);
    await run(async () => {
      await call('defs.copy', { from: entryPtr(from, 'type', c.type ?? c.key), to: S.at, key: v.key });
      if (other) await call('profile.settle', { name: nameOf(S.at), type: c.type ?? c.key, winner: other });
      status(`${v.key} is ${labelOf(S.at)}'s own copy; ${c.type ?? c.key} is ${other}'s`);
    });
  }
  /** Copy from another profile: tick its entries of the kind shown, each copied in as this one's own. */
  async function copyFrom() {
    if (!S.kind || PSEUDO[S.kind])
      return status(
        'Open a kind in the tree first (verbs, element types, settings …): its entries are copied',
        true,
      );
    const sources = [SHIPPED, ...profileChoices(S.at)].filter((p) => p !== S.at);
    let src = sources.find((p) => p !== SHIPPED) ?? SHIPPED;
    let found = [];
    const ticked = new Set();
    let q = '';
    const load = async () => {
      const [r] = await call('defs.tree', { at: `${src}/${slug(S.kind)}`, inherited: src === SHIPPED });
      found = r.nodes.filter((n) => n.kind === 'entry' && n.mark !== 'removed');
      ticked.clear();
    };
    const paint = () =>
      drawInspector(html`<section class="pf-copyfrom" aria-label="Copy from another profile">
        <h3>Copy into ${labelOf(S.at)}</h3>
        <label>From <select @change=${async (e) => {
          src = e.target.value;
          await load();
          paint();
        }}>${sources.map((p) => html`<option value=${p} ?selected=${p === src}>${labelOf(p)}</option>`)}</select></label>
        <input type="search" placeholder="Find" .value=${q} @input=${(e) => {
          q = e.target.value.toLowerCase();
          paint();
        }}>
        <ul class="pf-ticks">${found
          .filter((n) => !q || n.name.toLowerCase().includes(q))
          .slice(0, 300)
          .map(
            (n) =>
              html`<li><label><input type="checkbox" .checked=${ticked.has(n.pointer)} @change=${(e) => {
                if (e.target.checked) ticked.add(n.pointer);
                else ticked.delete(n.pointer);
                paint();
              }}> ${n.name}</label></li>`,
          )}${found.length ? nothing : html`<li class="muted">${labelOf(src)} has none of its own here</li>`}</ul>
        <div class="defs-actions"><button type="button" @click=${() => drawInspector()}>Cancel</button>
          <button type="button" ?disabled=${!ticked.size} @click=${async () => {
            const bad = [];
            for (const p of ticked)
              try {
                await call('defs.copy', { from: p, to: S.at });
              } catch (err) {
                bad.push(`${p.split('/').at(-1)}: ${err.message}`);
              }
            status(
              bad.length
                ? `Copied ${ticked.size - bad.length}; not copied: ${bad.join('; ')}`
                : `Copied ${ticked.size} into ${labelOf(S.at)}`,
              !!bad.length,
            );
            await refresh();
          }}>Copy ${ticked.size || ''}</button></div>
      </section>`);
    S.pick = undefined;
    try {
      await load();
    } catch (err) {
      return status(err.message, true);
    }
    paint();
  }

  // ---- the profile map: a read-only picture of every profile and what it inherits from ----
  let mapDoc;
  async function openMap() {
    await loadProfiles();
    if (!mapDoc) {
      const s = document.createElement('section');
      s.className = 'doc-view';
      s.id = 'profile-map';
      s.setAttribute('aria-label', 'Profile map');
      $('main').append(s);
      mapDoc = {
        section: s,
        handler: {
          kind: 'profilemap',
          label: 'Profile map',
          title: 'Every profile and what it inherits from (read only)',
          dirty: () => false,
          show: () => {
            s.classList.add('on');
            drawMap();
          },
          hide: () => s.classList.remove('on'),
          save: async () => {},
        },
      };
    }
    window.pbTabs.openDoc('profilemap', mapDoc.handler);
    return false;
  }
  function drawMap() {
    const all = [SHIPPED, ROOT, ...S.names.map(ptrOf)];
    const depth = (p) => chainOf(p).length - 1;
    const rows = new Map();
    for (const p of all) {
      const d = depth(p);
      if (!rows.has(d)) rows.set(d, []);
      rows.get(d).push(p);
    }
    const W = 150;
    const H = 34;
    const GX = 30;
    const GY = 60;
    const pos = new Map();
    const width = Math.max(...[...rows.values()].map((r) => r.length)) * (W + GX) + GX;
    for (const [d, ps] of rows) {
      const span = ps.length * (W + GX) - GX;
      ps.forEach((p, k) => {
        pos.set(p, { x: (width - span) / 2 + k * (W + GX), y: 20 + d * (H + GY) });
      });
    }
    const height = 40 + rows.size * (H + GY);
    const edges = [];
    for (const p of all) {
      const par = parentOf(p);
      if (par) edges.push({ from: par, to: p, inc: false });
      for (const inc of listOf(p)?.includes ?? [])
        if (!inc.startsWith('builtin:') && pos.has(ptrOf(inc)))
          edges.push({ from: ptrOf(inc), to: p, inc: true });
    }
    const line = (e) => {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      const x1 = a.x + W / 2;
      const y1 = a.y + H;
      const x2 = b.x + W / 2;
      const y2 = b.y;
      return `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`;
    };
    const B = window.pbLit.svg;
    render(
      html`<div class="doc-bar" role="toolbar" aria-label="Profile map"><strong>Profile map</strong>
          <span class="muted">Each profile under the one it sits in (solid) and any it includes (dashed). Read only: click a profile to open it in the profile editor.</span></div>
        <div class="pf-map-wrap"><svg class="pf-map" width=${width} height=${height} viewBox=${`0 0 ${width} ${height}`} role="img" aria-label="Profiles">
          ${edges.map((e) => B`<path class=${e.inc ? 'inc' : ''} d=${line(e)}></path>`)}
          ${all.map((p) => {
            const { x, y } = pos.get(p);
            const clash = (listOf(p)?.clashes ?? []).length;
            return B`<g class=${`node${p === S.at ? ' on' : ''}${clash ? ' clash' : ''}`} data-profile=${p} transform=${`translate(${x},${y})`} tabindex="0" role="button" aria-label=${labelOf(p)}
              @click=${() => show(p)} @keydown=${(e) => e.key === 'Enter' && show(p)}>
              <rect width=${W} height=${H} rx="6"></rect><text x=${W / 2} y=${H / 2 + 4} text-anchor="middle">${labelOf(p)}${clash ? ' ⚠' : ''}</text></g>`;
          })}
        </svg></div>`,
      mapDoc.section,
    );
  }

  // ---- pointers (defs:project/Pega/verb/click): the agent's way in ----
  /** Show what a pointer names: a profile, a kind in it, or an entry (selected). The row, if any. */
  async function reveal(path) {
    const segs = Array.isArray(path)
      ? path
      : String(path)
          .replace(/^defs:/, '')
          .split('/')
          .filter(Boolean);
    window.pbShell?.showProfile();
    if (!S.names.length) await loadProfiles().catch(() => {});
    let p = segs[0] === SHIPPED ? SHIPPED : ROOT;
    let rest = segs.slice(1);
    if (p === ROOT) {
      let k = rest.length;
      while (k > 0 && !S.names.includes(rest.slice(0, k).join('/'))) k--;
      if (k) p = ptrOf(rest.slice(0, k).join('/'));
      rest = rest.slice(k);
    }
    const kindSlug = rest[0];
    await show(p, S.kind);
    if (!kindSlug) return host()?.querySelector('.pf-crumb.on');
    const g = S.groups.find((x) => slug(x.defKind) === kindSlug || x.defKind === kindSlug);
    if (!g) throw new Error(`no ${kindSlug} in ${labelOf(p)}`);
    await pickKind(g.defKind);
    if (rest.length < 2) return host()?.querySelector(`[data-branch="${CSS.escape(`kind:${g.defKind}`)}"]`);
    const key = rest[1];
    const n =
      kindEntries().find((x) => x.name === key) ??
      kindEntries().find((x) => x.name.toLowerCase() === key.toLowerCase());
    if (!n) throw new Error(`no ${g.name} ${key} in ${labelOf(p)}`);
    select(n);
    const li = host()?.querySelector(
      `.pf-entry[data-path="${CSS.escape(JSON.stringify(n.pointer.split('/')))}"]`,
    );
    li?.scrollIntoView({ block: 'nearest' });
    return li;
  }
  /** A block of the catalog in the tree: its branches opened, the leaf returned. */
  function revealBlock(type) {
    const b = window.pbBlockCatalog?.blocks.find((x) => x.type === type);
    if (!b) return null;
    S.open.add('Blocks');
    S.open.add(`blocks:${b.group}`);
    if (S.find) S.find = '';
    draw();
    const li = host()?.querySelector(`[data-block="${CSS.escape(type)}"]`);
    li?.scrollIntoView({ block: 'nearest' });
    return li;
  }
  /** What the agent sees (wb.state's definitions). */
  function state() {
    return {
      profile: S.at,
      kind: S.kind,
      rows: kindEntries()
        .slice(0, 200)
        .map((n) => ({
          text: n.name,
          path: n.pointer.split('/'),
          mark: n.mark,
          ...(n.from ? { from: n.from } : {}),
          ...(n.value !== undefined ? { value: n.value } : {}),
        })),
    };
  }
  /** Search across every profile's entries (the Find box). */
  async function search(text) {
    const [r] = await call('defs.tree', { find: text });
    return r.nodes.map((n) => ({
      kind: 'definition',
      file: n.pointer,
      label: n.name,
      path: n.pointer.split('/'),
      preview: n.file ?? n.detail,
    }));
  }
  const current = () => ({ ...S });

  wireDrop();
  // The header offers a profile for the open test: drawn again when a file opens or closes.
  new MutationObserver(() => draw()).observe(document.body, {
    attributes: true,
    attributeFilter: ['data-opened'],
  });
  window.addEventListener('pb-profile-shown', () => !S.groups.length && show());
  window.pbProfiles = {
    show,
    refresh,
    reveal,
    revealBlock,
    openKind: pickKind,
    state,
    search,
    select,
    openEntry,
    openMap,
    current,
    dropLine,
  };
})();
