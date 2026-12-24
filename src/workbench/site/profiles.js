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

  /**
   * The Blocks tab: what lands on the canvas, by what it is in a step. The groups and their blocks
   * are the block catalog's (the program's table of structures): the step block every step starts
   * from at the top, above the groups, then each group the tab unfolds; the blocks a file holds (a
   * test, a group of tests, a flow) are not here, a right-click on the canvas adds them. Each group
   * also holds the words of its kinds, each word under a plain label (never the grammar's internal
   * kind name). Which kinds a group lists is the program's (each kind names its group, More when it
   * names none), so a new kind shows with no change here.
   */
  const catalogNow = () => window.pbBlockCatalog ?? { groups: [], blocks: [] };
  const blocksIn = (id) => catalogNow().blocks.filter((b) => b.group === id && !b.off);
  /**
   * Every kind of definition as the program describes it (the schema's kinds): its name for people,
   * the tab and group it is listed in, what one is made of, and whether one can be added or
   * switched off. Everything this editor knows of a kind is read here.
   */
  const kindsNow = () => window.pbSchema?.kinds ?? [];
  const kindOf = (k) => kindsNow().find((x) => x.id === k);
  /** Each group the tab unfolds, with its blocks and the kinds whose words it lists: each kind names its group. */
  const blockGroups = () =>
    catalogNow()
      .groups.filter((g) => g.where === 'tab')
      .map((g) => ({
        name: g.name,
        blocks: blocksIn(g.id),
        kinds: kindsNow()
          .filter((k) => k.tab !== 'definitions' && k.group === g.name)
          .map((k) => k.id),
      }));

  /**
   * The Definitions tab (what shapes a run but never lands on the canvas, one level by kind): the
   * kinds that name that tab, each with its heading.
   */
  const DEF_GROUPS_ = () =>
    kindsNow()
      .filter((k) => k.tab === 'definitions')
      .map((k) => [k.id, k.label]);
  const KIND_LABEL = new Proxy({}, { get: (_, k) => kindOf(k)?.label });
  const PSEUDO = {
    playwright: {
      name: "Playwright's options",
      detail: "Playwright's config (playwright.config.ts): set at the root profile, for every test.",
    },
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
    tab: 'blocks', // the right panel's tab: blocks or definitions
    find: { blocks: '', definitions: '' }, // each tab's own search
    withExamples: false,
    pick: undefined, // the entry the details tab in the middle shows
    sel: new Set(), // pointers shift-clicked together, for one right-click
    loading: false,
    locale: undefined, // the project profile's locale and its choices (profile.locale)
    open: new Set(), // branches open in the tree
  };
  const host = () => $('#profile-editor');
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
    // A profile inside another (Pega/Claims) is a folder of its top profile's folder.
    if (S.at !== SHIPPED && S.at !== ROOT && !S.names.includes(nameOf(S.at).split('/')[0])) S.at = ROOT;
  }
  /** What is asked of the profile shown, unless another is shown by the time it is answered. */
  async function ofShown(input, keep) {
    const { at } = S;
    const [r] = await call('defs.tree', { at, ...input });
    if (S.at === at) keep(r.nodes);
  }
  const loadGroups = () => ofShown({}, (all) => (S.groups = all.filter((n) => n.kind === 'group')));
  const loadAll = () =>
    ofShown({ inherited: true, all: true }, (all) => (S.all = all.filter((n) => n.kind === 'entry')));
  /** The project profile's locale (none to start: nothing is guessed from the machine). */
  async function loadLocale() {
    if (S.at !== ROOT) return;
    S.locale = (await call('profile.locale', {}))[0];
  }
  /** The locale list at the top of the project profile: how dates, numbers and money are written. */
  function localeBar() {
    if (S.at !== ROOT || !S.locale) return nothing;
    return html`<div class="pf-locale">
      <label title="How the app writes dates, numbers and money (03/04, 1,234, $). None reads only what is clear either way; a step that needs a locale says so.">Locale
        <select data-locale @change=${async (e) => {
          try {
            S.locale = (await call('profile.locale', { locale: e.target.value }))[0];
            status(
              `Locale: ${S.locale.choices.find((c) => c.name === S.locale.locale)?.label ?? S.locale.locale}`,
            );
          } catch (err) {
            status(err.message, true);
          }
          draw();
        }}>${S.locale.choices.map((c) => html`<option value=${c.name} ?selected=${c.name === S.locale.locale}>${c.label}</option>`)}</select>
      </label>
    </div>`;
  }
  /** Show a profile: the breadcrumb, its menu, the search and the tree of everything it has. */
  async function show(at = S.at, kind = S.kind) {
    S.at = at;
    S.kind = kind;
    S.pick = undefined;
    S.pw = undefined;
    S.loading = true;
    draw();
    try {
      await loadProfiles();
      await Promise.all([loadGroups(), loadAll(), loadLocale()]);
    } catch (err) {
      status(err.message, true);
    }
    S.loading = false;
    draw();
    drawInspector();
    if (mapDoc?.section.classList.contains('on')) drawMap();
    return { profile: S.at, kind: S.kind, entries: S.all.length };
  }
  async function refresh() {
    if (!host()) return;
    return show(S.at, S.kind);
  }
  /**
   * The profile shown, after its definitions changed elsewhere. What a person has open stays: the entry in the
   * details, as it is now, and a question, a form or a field in the middle of being answered.
   */
  async function readAgain() {
    if (!host()) return;
    try {
      await loadProfiles();
      await Promise.all([loadGroups(), loadAll(), loadLocale()]);
    } catch (err) {
      status(err.message, true);
    }
    const { pick } = S;
    if (pick?.defKind) S.pick = S.all.find((n) => n.defKind === pick.defKind && n.name === pick.name);
    draw();
    if (!$('#defs-inspector')?.querySelector('.pf-confirm, .pf-copyfrom, input:focus')) drawInspector();
    if (mapDoc?.section.classList.contains('on')) drawMap();
  }
  /** The tab and the group a kind is shown in. */
  function placeOf(k) {
    if (DEF_GROUPS_().some(([dk]) => dk === k) || k === 'playwright') return { tab: 'definitions', group: k };
    const g = blockGroups().find((x) => x.kinds.includes(k));
    return g ? { tab: 'blocks', group: g.name } : null;
  }
  /** Open a kind's branch (and its tab and group). */
  /** Unfold a kind in its tab of the tree; Playwright's options also open their tab unless `tab` is false. */
  async function pickKind(k, { tab = true } = {}) {
    S.kind = k;
    S.pick = undefined;
    const at = placeOf(k);
    if (at) {
      S.tab = at.tab;
      S.open.add(`g:${at.group}`);
      S.open.add(`kind:${k}`);
    }
    draw();
    if (k === 'playwright' && tab) await openPlaywright();
  }

  // ---- the breadcrumb: the path to the profile in force, a chevron after each crumb for its children ----
  function crumbs() {
    const chain = chainOf(S.at);
    const own = listOf(S.at);
    return html`<nav class="pf-crumbs" aria-label="Profiles">
        ${chain.map((p, k) => {
          const kids = childrenOf(p);
          return html`${k ? nothing : nothing}<button
              type="button"
              class=${`pf-crumb${p === S.at ? ' on' : ''}`}
              data-profile=${p}
              aria-current=${p === S.at ? 'true' : 'false'}
              title=${p === SHIPPED ? 'PlayBlocks: built in, read only' : p === ROOT ? 'The project: the root profile' : `profiles/${nameOf(p)}/`}
              @click=${() => show(p)}>${labelOf(p)}</button>${
                kids.length
                  ? html`<button type="button" class="pf-kids" data-of=${p} aria-haspopup="menu" title=${`The profiles inside ${labelOf(p)}`} aria-label=${`Profiles inside ${labelOf(p)}`}
                      @click=${(e) =>
                        window.pbInline.menu(
                          e,
                          kids.map((c) => [labelOf(c), () => show(c)]),
                        )}>›</button>`
                  : k < chain.length - 1
                    ? html`<span class="pf-sep" aria-hidden="true">›</span>`
                    : nothing
              }`;
        })}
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
      p !== SHIPPED && ['Export as a standalone profile…', () => exportProfile(p)],
    ]);
  }
  /** The resolved view of a profile written as a profile of its own, each entry's origin noted. */
  async function exportProfile(p) {
    const v = await window.pbInline.form(
      box(),
      `${labelOf(p)} as a standalone profile: everything in force here that is not PlayBlocks' own, each with where it came from`,
      [{ name: 'to', label: 'New profile', value: `${labelOf(p)} standalone`.replace(/\//g, ' ') }],
      'Export',
    );
    if (!v?.to) return;
    try {
      const [r] = await call('profile.export', { name: nameOf(p), to: v.to.trim() });
      status(`Exported ${r.entries} entries to ${r.profile} (${r.files.join(', ')})`);
      await show(ptrOf(r.profile));
    } catch (err) {
      status(err.message, true);
    }
  }

  // ---- the two tabs: Blocks (what lands on the canvas) and Definitions (what shapes a run) ----
  const shortValue = (v) => {
    const s = typeof v === 'string' ? v : JSON.stringify(v);
    return s === undefined ? 'unset' : s.length > 40 ? `${s.slice(0, 39)}…` : s;
  };
  const colours = new Map();
  const shapes = new Map();
  /** A block type's colour and shape, read once from a block made off screen. */
  function readBlock(type) {
    let c = '';
    let shape = 'stmt';
    try {
      const B = window.Blockly;
      if (!colourOf.ws) colourOf.ws = new B.Workspace();
      const b = colourOf.ws.newBlock(type);
      c = b.getColour();
      // A step joins above and below; a phrase part plugs in from its left.
      if (b.outputConnection) shape = 'part';
      b.dispose(false);
    } catch {}
    colours.set(type, c);
    shapes.set(type, shape);
  }
  function colourOf(type) {
    if (!type) return '';
    if (!colours.has(type)) readBlock(type);
    return colours.get(type);
  }
  /** stmt (joins above and below, a notch on top) or part (plugs in from its left, a tab there). */
  function shapeOf(type) {
    if (!type) return 'stmt';
    if (!shapes.has(type)) readBlock(type);
    return shapes.get(type);
  }
  const blockHasExamples = (b) => !!window.pbGallery?.of(b.type)?.length;
  const q = () => S.find[S.tab].trim().toLowerCase();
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
  /** A heading that unfolds: ▸ folded, ▾ open; a click on it, or its sign, folds and unfolds. */
  /** A heading that unfolds; one with `opens` also opens what it heads in the middle as it unfolds. */
  function branch(id, label, count, body, extra = nothing, items = undefined, opens = undefined) {
    const open = !!q() || S.open.has(id);
    return html`<li role="treeitem" aria-expanded=${open ? 'true' : 'false'} class="pf-branch" data-branch=${id}>
      <button type="button" class="pf-twisty" @click=${() => {
        const unfolding = !S.open.has(id);
        toggle(id);
        if (opens && unfolding) Promise.resolve(opens()).catch((err) => status(err.message, true));
      }}
        @contextmenu=${(e) => {
          if (!items) return;
          e.stopPropagation();
          const list = items();
          if (list.length) menuAt(e, list);
          else e.preventDefault();
        }}><span class="pf-sign" aria-hidden="true">${open ? '▾' : '▸'}</span> ${label}
        <span class="pf-count muted">${count}</span>${extra}</button>
      ${open ? html`<ul role="group">${body()}</ul>` : nothing}</li>`;
  }
  /** A word's forms and where it stands, from the grammar, once per word: shown on hover. */
  const formsSeen = new Map();
  function showForms(n, el) {
    if (kindOf(n.defKind)?.step !== 'word') return;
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
  /** Pick a leaf: a click selects it, a shift-click adds it to (or takes it from) the selection. */
  function pickLeaf(e, n) {
    if (e.shiftKey) {
      if (S.sel.has(n.pointer)) S.sel.delete(n.pointer);
      else S.sel.add(n.pointer);
    } else {
      S.sel = new Set([n.pointer]);
      if (S.tab === 'definitions') openDetails(n);
    }
    S.kind = n.defKind;
    draw();
  }
  // ---- what fits the selected block (principle 24: the grammar's answer for the line it would make) ----
  /** Leaves that cannot attach to the selected block, by `kind:name`, each with the grammar's reason. */
  let refused = new Map();
  let fitsGen = 0;
  /**
   * The words that do not fit the selected block, each the grammar's own answer (`sentence.fits`):
   * with a thing selected, every word that needs a tag its type does not carry (a verb, a state, a
   * place word); with a phrase selected, the element types that do not carry a tag one of its words
   * needs, and an adverb or option the grammar takes nowhere in it. Their leaves grey, with the reason.
   */
  async function fitsSelected(block) {
    const gen = ++fitsGen;
    const next = new Map();
    const Sn = window.pbSentence;
    const entries = S.all ?? [];
    if (block?.type === 'sb_query' && Sn) {
      const thing = Sn.queryText(block);
      // Which words fit a thing comes from its type's tags.
      try {
        const fit = [].concat(await call('sentence.fits', { thing, ...(await under(block)) }))[0] ?? {};
        for (const n of entries) {
          const why = fit.words?.[`${n.defKind}:${n.name}`];
          if (why) next.set(`${n.defKind}:${n.name}`, why);
        }
      } catch {}
    } else if (block && Sn?.isPhrase(block)) {
      // The element types its verb fits come from their tags.
      try {
        const fit =
          [].concat(
            await call('sentence.fits', { phrase: Sn.phraseText(block), ...(await under(block)) }),
          )[0] ?? {};
        for (const n of entries)
          if (n.defKind === 'type' && fit.types?.[String(n.name).toLowerCase()])
            next.set(`type:${n.name}`, fit.types[String(n.name).toLowerCase()]);
      } catch {}
      const offers = await Sn.optionOffers(block);
      const fits = new Set(offers.map((o) => o.word));
      for (const n of entries)
        if (
          ['adverb', 'saveoption', 'runoption', 'trackoption', 'endoption'].includes(n.defKind) &&
          !fits.has(n.name)
        )
          next.set(`${n.defKind}:${n.name}`, 'the grammar takes it nowhere in this phrase');
    }
    if (gen !== fitsGen) return;
    refused = next;
    draw();
  }
  {
    const watch = () => {
      const ws = window.pbWorkspace;
      if (!ws) return setTimeout(watch, 200);
      ws.addChangeListener((e) => {
        if (e.type !== window.Blockly.Events.SELECTED) return;
        fitsSelected(e.newElementId ? ws.getBlockById(e.newElementId) : null).catch(() => {});
      });
    };
    watch();
  }

  /** One entry as its block: its colour, its mark as its outline; variants unfold under it. */
  function leaf(n, kids = []) {
    const why = refused.get(`${n.defKind}:${n.name}`);
    const greyed = (n.runWide && S.at !== ROOT) || !!why;
    const on = S.sel.has(n.pointer);
    // The block its kind's words make in a step: the one drawn in the kind's colour role.
    const block = window.pbRole.blockOf(kindOf(n.defKind)?.colour);
    const c = S.tab === 'blocks' ? colourOf(block) : '';
    // A word is a part of a step: drawn as the part it makes, plugging in from its left.
    const shape = c ? shapeOf(block) : '';
    const vid = `v:${n.pointer}`;
    const openV = !!q() || S.open.has(vid);
    const forms = [
      n.refused ? `Not in force: ${n.refused}` : '',
      n.detail,
      n.example ? `e.g. ${n.example}` : '',
      MARK_TIP[n.mark] ?? '',
      n.from ? `from ${n.from}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    return html`<li role="treeitem" tabindex="-1"
      class=${`pf-entry pf-leaf m-${n.mark}${greyed ? ' greyed' : ''}${on ? ' on' : ''}${c ? ` block ${shape === 'part' ? 'part' : 'stmt'}` : ''}`}
      style=${c ? `--leaf:${c}` : ''}
      aria-selected=${on ? 'true' : 'false'}
      aria-expanded=${kids.length ? (openV ? 'true' : 'false') : nothing}
      data-path=${JSON.stringify(n.pointer.split('/'))}
      data-mark=${n.mark ?? ''}
      draggable=${n.example && n.mark !== 'removed' && S.tab === 'blocks' ? 'true' : 'false'}
      title=${why ? `Not with the selected block: ${why}\n${forms}` : forms}
      @click=${(e) => {
        // A variant sits inside its word's row: what is done to it is not done to the word too.
        e.stopPropagation();
        if (e.target.closest('.pf-edit')) return;
        if (kids.length && !e.shiftKey) toggle(vid);
        pickLeaf(e, n);
      }}
      @dblclick=${(e) => {
        e.stopPropagation();
        openEntry(n);
      }}
      @mouseenter=${(e) => showForms(n, e.currentTarget)}
      @contextmenu=${(e) => {
        e.stopPropagation();
        menu(e, n);
      }}
      @dragstart=${(e) => {
        e.stopPropagation();
        dragStart(e, n);
      }}>
      <span class="pf-row">
        ${kids.length ? html`<span class="pf-sign" aria-hidden="true">${openV ? '▾' : '▸'}</span>` : nothing}
        <span class="pf-dot" aria-hidden="true">${n.mark === 'own' || n.mark === 'overrides' ? '●' : ''}</span>
        <span class="name">${n.name}</span>
        ${n.defKind === 'setting' ? html`<code class="pf-value">${shortValue(n.value)}</code>${sourceTag(n)}` : nothing}
        ${n.defKind === 'tag' ? menusSwitch(n) : nothing}
        ${n.mark === 'overrides' ? html`<span class="mark">overrides</span>` : nothing}
        ${n.refused ? html`<span class="mark">not in force</span>` : nothing}
        ${greyed && !why ? html`<span class="pf-from">root only</span>` : nothing}
        <button type="button" class="pf-edit" title="Open its definition in the middle" aria-label=${`Open ${n.name}`} @click=${() => openEntry(n)}>✎</button>
      </span>
      ${kids.length && openV ? html`<ul role="group">${kids.map((k) => leaf(k))}</ul>` : nothing}
    </li>`;
  }
  /**
   * A word tag's "shown in menus" switch: off, the step menus leave out the words carrying it (a line
   * that writes one still reads). It writes the tag in this profile's grammar.
   */
  function menusSwitch(n) {
    const locked = readOnlyHere();
    return html`<label class="pf-menus" title=${locked ? 'PlayBlocks: built in, read only. Change it in a profile.' : 'Offer the words with this tag in the step menus'}
      @click=${(e) => e.stopPropagation()}><input type="checkbox" .checked=${n.menus !== false} ?disabled=${locked}
      @change=${async (e) => {
        try {
          await call('defs.add', {
            at: S.at,
            kind: 'tag',
            key: n.name,
            value: { menus: e.target.checked },
            keep: true,
          });
          await window.pbReadDefinitions();
        } catch (err) {
          status(err.message, true);
          e.target.checked = !e.target.checked;
        }
      }}> shown in menus</label>`;
  }
  /** A block of the catalog as a leaf: drawn in its colour, dragged or double-clicked into the test. */
  function blockLeaf(b) {
    const c = colourOf(b.type);
    return html`<li role="treeitem" tabindex="-1" class=${`pf-entry pf-leaf block ${shapeOf(b.type)}`} style=${c ? `--leaf:${c}` : ''}
      data-block=${b.type} draggable="true" title=${`${b.help}\nDrag it in, or double-click to add it after the selected step.`}
      @dblclick=${() => window.pbBlockMenu.add(b.type)}
      @contextmenu=${(e) =>
        window.pbInline.menu(e, [
          ['Add to the test', () => window.pbBlockMenu.add(b.type)],
          blockHasExamples(b) && ['Show examples', () => window.pbScratch?.openGallery?.(b.type)],
        ])}
      @dragstart=${(e) => {
        e.dataTransfer.setData(DRAG_BLOCK, b.type);
        e.dataTransfer.effectAllowed = 'copy';
      }}><span class="pf-row"><span class="name">${b.name}</span></span></li>`;
  }
  const rank = { own: 0, overrides: 0, inherited: 1, locked: 2, removed: 3 };
  const byRank = (a, b) => (rank[a.mark] ?? 3) - (rank[b.mark] ?? 3) || a.name.localeCompare(b.name);
  /** A kind's words, each with its variants under it; filtered by the tab's search. */
  function wordsOf(k) {
    const all = kindEntries(k);
    const fits = (n) =>
      hit(`${n.name} ${n.detail ?? ''} ${n.example ?? ''}`) &&
      (S.tab !== 'blocks' || !S.withExamples || !!n.example);
    const parents = all.filter((n) => !n.of || !all.some((p) => p.name === n.of));
    return parents
      .map((n) => ({
        n,
        kids: all
          .filter((v) => v.of === n.name)
          .filter(fits)
          .sort(byRank),
      }))
      .filter((x) => fits(x.n) || x.kids.length)
      .sort((a, b) => byRank(a.n, b.n));
  }
  function kindBranch(k, flat) {
    const words = wordsOf(k);
    const pinned = k === 'type' && S.at === ROOT && !q();
    if (!words.length && !pinned) return nothing;
    const mine = words.filter((x) => x.n.mark === 'own' || x.n.mark === 'overrides').length;
    const canAdd = !readOnlyHere() && !!kindOf(k)?.canAdd;
    const body = () =>
      html`${pinned ? html`<li class="pf-pinned-row">${mainArea()}</li>` : nothing}${words.map((x) => leaf(x.n, x.kids))}${
        canAdd
          ? html`<li class="pf-newrow"><button type="button" class="link" @click=${() => {
              S.kind = k;
              addEntry();
            }}>＋ New</button></li>`
          : nothing
      }`;
    if (flat) return body();
    // In Definitions a kind's heading also opens its collection in the middle, one line per entry.
    const group = S.tab === 'definitions' ? S.groups.find((g) => g.defKind === k) : null;
    return branch(
      `kind:${k}`,
      KIND_LABEL[k] ?? k,
      words.length,
      body,
      mine ? html`<span class="pf-own" title=${`${mine} of its own here`}>●${mine}</span>` : nothing,
      undefined,
      group?.pointer
        ? () =>
            window.pbDefEditor.openCollection(
              { ...group, name: KIND_LABEL[k] ?? k },
              { profile: labelOf(S.at), inherited: true },
            )
        : undefined,
    );
  }
  function blocksTab() {
    const fitsBlock = (b) => hit(`${b.name} ${b.type} ${b.help}`) && (!S.withExamples || blockHasExamples(b));
    const present = new Set(S.groups.map((g) => g.defKind));
    const out = [];
    for (const g of catalogNow().groups.filter((x) => x.where === 'top'))
      for (const b of blocksIn(g.id).filter(fitsBlock)) out.push(blockLeaf(b));
    for (const g of blockGroups()) {
      const blocks = g.blocks.filter(fitsBlock);
      const kinds = g.kinds.filter((k) => present.has(k) && wordsOf(k).length);
      if (!blocks.length && !kinds.length) continue;
      const n = blocks.length + kinds.reduce((a, k) => a + wordsOf(k).length, 0);
      // One kind in a group: its words straight under it; several: one heading each.
      out.push(
        branch(
          `g:${g.name}`,
          g.name,
          n,
          () => html`${blocks.map(blockLeaf)}${kinds.map((k) => kindBranch(k, kinds.length === 1))}`,
        ),
      );
    }
    return html`<ul class="pf-tree" role="tree" aria-label="Blocks">${out}</ul>
      ${out.length ? nothing : html`<p class="muted">Nothing here matches.</p>`}`;
  }
  /** Settings by area, as the settings page groups them. */
  function settingsBranch() {
    const words = wordsOf('setting');
    if (!words.length) return nothing;
    const areaOf = (n) => window.pbSettingAreas?.[n.name] ?? 'Main';
    const areas = [...new Set(words.map((x) => areaOf(x.n)))];
    const inArea = (a) => words.filter((x) => areaOf(x.n) === a).map((x) => x.n);
    return branch(
      'kind:setting',
      'Settings',
      words.length,
      () =>
        areas.map((a) =>
          branch(
            `area:${a}`,
            a,
            inArea(a).length,
            () => words.filter((x) => areaOf(x.n) === a).map((x) => leaf(x.n, x.kids)),
            nothing,
            () => groupResets(inArea(a), a),
          ),
        ),
      nothing,
      () =>
        groupResets(
          words.map((x) => x.n),
          'every setting',
        ),
    );
  }
  /**
   * Playwright's options, each a row with its plain name and its key small under it: General (the
   * ones most projects set) first, then Playwright's own structure. They live in
   * playwright.config.ts, the project's, so they show at the project only. A click opens the
   * option in its tab.
   */
  function playwrightBranch() {
    if (!S.pw) {
      S.pw = [];
      window.pbApi
        .call('pwconfig.options', {})
        .then(([r]) => {
          S.pw = r?.options ?? [];
          S.pwGroups = r?.groups ?? [];
          draw();
        })
        .catch(() => {});
    }
    const all = S.pw.filter((o) => hit(`${o.label} ${o.path} ${o.help} playwright`));
    if (!all.length && !hit("playwright's options config")) return nothing;
    const inGroup = (g) => all.filter((o) => (g === 'General' ? o.general : o.group === g));
    return branch(
      'kind:playwright',
      "Playwright's options",
      S.pw.length || '',
      () =>
        (S.pwGroups ?? [])
          .filter((g) => inGroup(g).length)
          .map((g) =>
            branch(
              `pw:${g}`,
              g,
              inGroup(g).length,
              () => inGroup(g).map((o) => pwLeaf(o, g)),
              nothing,
              undefined,
              () => openPlaywright({ group: g }),
            ),
          ),
      nothing,
      undefined,
      () => openPlaywright({ group: 'General' }),
    );
  }
  function pwLeaf(o, g) {
    const [cls, tag] = [`m-${o.mark ?? 'inherited'}`, o.tag ?? o.from];
    const value = o.code ? '(code)' : o.unset ? '' : String(o.value ?? '');
    return html`<li role="treeitem" class=${`pf-entry pf-pw ${cls}`} data-pw=${o.path} title=${`${o.help}${value ? `\nValue: ${value}` : ''}`}
      @click=${(e) => {
        e.stopPropagation();
        openPlaywright({ group: g, path: o.path });
      }}><span class="pf-row"><span class="name">${o.label}</span><code class="pf-key">${o.path}</code><span class="pf-tag muted">${tag}</span></span></li>`;
  }
  function definitionsTab() {
    const present = new Set(S.groups.map((g) => g.defKind));
    const out = [];
    if (S.at === ROOT) out.push(playwrightBranch());
    for (const [k] of DEF_GROUPS_()) {
      if (!present.has(k)) continue;
      out.push(k === 'setting' ? settingsBranch() : kindBranch(k, false));
    }
    return html`<ul class="pf-tree" role="tree" aria-label="Definitions">${out}</ul>`;
  }
  function tabsBar() {
    const t = (id, label, help) =>
      html`<button type="button" role="tab" data-pftab=${id} aria-selected=${S.tab === id ? 'true' : 'false'} title=${help}
        @click=${() => {
          S.tab = id;
          draw();
        }}>${label}</button>`;
    return html`<div class="pf-tabs" role="tablist" aria-label="The profile">
      ${t('blocks', 'Blocks', 'What you drag onto the canvas')}${t('definitions', 'Definitions', 'What shapes a run but never lands on the canvas: templates, whenever rows, signals, services, settings …')}</div>`;
  }
  function searchBox() {
    const blocks = S.tab === 'blocks';
    return html`<div class="pf-search">
      <input type="search" id="pf-find" placeholder=${blocks ? 'Find a block' : 'Find a definition or setting'} aria-label=${blocks ? 'Find a block' : 'Find a definition'} .value=${S.find[S.tab]}
        @input=${(e) => {
          S.find[S.tab] = e.target.value;
          draw();
        }}>
      ${
        blocks
          ? html`<label title="Only what has examples"><input type="checkbox" .checked=${S.withExamples} @change=${(
              e,
            ) => {
              S.withExamples = e.target.checked;
              draw();
            }}> has examples</label>`
          : nothing
      }</div>`;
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
      html`${crumbs()}${localeBar()}${tabsBar()}${searchBox()}<div class="pf-entries" aria-busy=${S.loading ? 'true' : 'false'}>${
        S.loading && !S.all.length
          ? html`<p class="muted">Reading…</p>`
          : S.tab === 'blocks'
            ? blocksTab()
            : definitionsTab()
      }</div>`,
      h,
    );
  }

  // ---- one definition in a tab of the middle: what it is, where it is set, its forms and actions ----
  const details = () => $('#pf-details');
  const box = () => {
    if (!details()?.classList.contains('on')) openDetails(S.pick);
    return $('#defs-inspector');
  };
  const detailsHandler = {
    kind: 'definition',
    label: 'Profile',
    title: '',
    dirty: () => false,
    show() {
      details().classList.add('on');
      details().dataset.showing = S.pick?.blockInfo ? 'block' : (S.pick?.pseudo ?? 'entry');
      drawInspector();
    },
    hide() {
      details().classList.remove('on');
    },
    async save() {},
    closed() {
      S.pick = undefined;
    },
  };
  /** Open the definitions tab at an entry (or at the profile's own forms when none). */
  function openDetails(n) {
    S.pick = n;
    if (n?.defKind) S.kind = n.defKind;
    detailsHandler.label = n?.name ?? `Profile ${labelOf(S.at)}`;
    detailsHandler.title = n?.pointer
      ? `${n.name} (${MARK[n.mark] ?? ''}${n.from ? `, set in ${n.from}` : ''})`
      : detailsHandler.label;
    window.pbTabs.openDoc('pf-details', detailsHandler);
    detailsHandler.show();
  }
  /** Select an entry: highlighted in the tree, its definition in the middle. */
  function select(n) {
    S.sel = new Set([n.pointer]);
    S.tab = placeOf(n.defKind)?.tab ?? S.tab;
    draw();
    openDetails(n);
  }
  /** Playwright's options (the root profile): their form in the definitions tab. */
  /** Playwright's options in their tab of the middle: on General, or on one option's own tab. */
  async function openPlaywright(at = {}) {
    S.kind = 'playwright';
    openDetails({ pseudo: 'playwright', name: "Playwright's options" });
    await window.pbApp?.showMasterPanel?.(at);
  }
  /** About a block of the canvas (its right-click menu): what it is, each word, its styles. */
  function aboutBlock(block) {
    window.pbBlockInfo?.show(block);
    openDetails({ blockInfo: true, name: `About: ${window.pbBlocks.info(block).name}` });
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
    if (n.example && n.defKind !== 'setting') list.push(['Add to the test', () => useEntry(n)]);
    list.push([n.mark === 'own' || n.mark === 'overrides' ? 'Edit' : 'Open', () => openEntry(n)]);
    if (n.example && n.defKind !== 'setting') list.push(['Show examples', () => showExamples(n)]);
    if (n.from && ptrOfLayer(n.from) !== at) list.push(["Go to where it's set", () => goTo(n)]);
    if (n.file && n.mark !== 'locked' && !/^src\//.test(n.file))
      list.push([`Open ${n.file}`, () => jump(n.file)]);
    if (at === SHIPPED) return [...list, ['Copy to profile…', () => copyTo(n)]];
    // A kind none is added of is part of the program: no copy of one is made either.
    const kind = kindOf(n.defKind);
    if (kind?.canAdd && (n.mark === 'locked' || n.mark === 'inherited'))
      list.push(['Override here', () => copyInto(n, at)]);
    if (kind?.canAdd) list.push(['Copy to profile…', () => copyTo(n)]);
    if (n.mark === 'own' || n.mark === 'overrides') list.push(['Reset here', () => change(n, 'inherit')]);
    if (kind?.canSwitchOff && n.mark !== 'own')
      list.push([
        n.defKind === 'setting' ? "Use PlayBlocks' default here" : 'Switch off here…',
        () => (n.defKind === 'setting' ? change(n, 'off') : switchOff(n)),
      ]);
    return list;
  }
  function drawInspector(extra) {
    const b = $('#defs-inspector');
    if (!b) return;
    // Something to say (a question, a form, a result) opens the details tab to say it in.
    if (!details()?.classList.contains('on')) {
      if (extra === undefined) return;
      openDetails(S.pick);
    }
    const n = S.pick;
    $('#master-panel').hidden = n?.pseudo !== 'playwright';
    $('#block-info').hidden = !n?.blockInfo;
    if (n?.pseudo || n?.blockInfo) {
      render(extra ?? nothing, b);
      return;
    }
    if (!n) {
      render(
        html`<p class="muted">${S.at === SHIPPED ? 'PlayBlocks: what ships, read only. Override an entry in a profile to change it there.' : 'Click an entry: where it is set, and what you can do with it. Right-click for the same; drag it onto the canvas to use it.'}</p>${extra ?? nothing}`,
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
        ${n.defKind === 'setting' ? settingForm(n, greyed) : nothing}
        <div class="defs-actions">${actionsOf(n).map(
          ([label, fn]) => html`<button type="button" @click=${() => run(fn)}>${label}</button>`,
        )}</div>${extra ?? nothing}`,
      b,
    );
  }
  /**
   * Where a value comes from, in words: nothing for its own here (the ● says so), "default" for
   * PlayBlocks' own value however many profiles down, else the profile above that sets it.
   */
  function sourceTag(n) {
    if (n.mark === 'own' || n.mark === 'overrides') return nothing;
    const giver = n.chain?.at(-1);
    return html`<span class="pf-tag muted">${giver ? `from ${labelOf(giver.at)}` : 'default'}</span>`;
  }
  /** The settings blocks a reset to `to` takes the value out of: every one below it, this one included. */
  const below = (n, to) =>
    (n.chain ?? []).filter(
      (c) => (to === SHIPPED ? true : c.at !== to && c.at.startsWith(`${to}/`)) && isAtOrAbove(c.at),
    );
  const isAtOrAbove = (p) => p === S.at || S.at.startsWith(`${p}/`);
  /** Take a setting's value out of each of those blocks, after naming the other profiles it changes. */
  async function resetTo(ns, to) {
    const plan = ns.flatMap((n) => below(n, to).map((c) => ({ n, at: c.at })));
    if (!plan.length) return false;
    const others = [...new Set(plan.map((p) => p.at).filter((p) => p !== S.at))];
    if (others.length) {
      const ok = await window.pbInline.choose(
        box(),
        'Reset',
        `This also takes the value out of ${others.map(labelOf).join(', ')}, which the profiles inside ${others.length === 1 ? 'it' : 'them'} use too.`,
        [
          ['cancel', 'Cancel'],
          ['go', 'Reset'],
        ],
      );
      if (ok !== 'go') return false;
    }
    for (const p of plan)
      await call('defs.change', { at: entryPtr(p.at, 'setting', p.n.name), action: 'inherit' });
    status(
      `${ns.length === 1 ? ns[0].name : `${ns.length} settings`}: ${to === SHIPPED ? "PlayBlocks' default" : `${labelOf(to)}'s value`} again in ${labelOf(S.at)}`,
    );
  }
  /** Right-click on a group of settings: reset them all here, or all the way to PlayBlocks' default. */
  function groupResets(ns, what) {
    if (S.at === SHIPPED) return [];
    const here = ns.filter((n) => n.mark === 'own' || n.mark === 'overrides');
    const set = ns.filter((n) => below(n, SHIPPED).length);
    return [
      here.length && [`Reset ${what} here (${here.length})`, () => resetTo(here, parentOf(S.at) ?? ROOT)],
      set.length && [`Reset ${what} to default (${set.length})`, () => resetTo(set, SHIPPED)],
    ].filter(Boolean);
  }
  function settingForm(n, greyed) {
    if (S.at === SHIPPED) return html`<p>Default: <code>${shortValue(n.value)}</code></p>`;
    if (greyed)
      return html`<p class="muted">Run-wide: it is set on the root profile (Project) only, for the whole run. Value: <code>${shortValue(n.value)}</code></p>`;
    const id = 'pf-setting-value';
    // The value is real text whoever gives it: select it, copy it, change one character; a change
    // makes it this profile's own. An empty box is a value (empty text), never a reset.
    const set = (raw) => {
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
    };
    const text = typeof n.value === 'string' ? n.value : (JSON.stringify(n.value) ?? '');
    const own = n.mark === 'own' || n.mark === 'overrides';
    const above = (n.chain ?? []).filter((c) => c.at !== S.at && isAtOrAbove(c.at));
    return html`<form class="pf-setting" @submit=${(e) => {
      e.preventDefault();
      set(e.target.querySelector(`#${id}`).value);
    }}><label for=${id}>Value</label> <input id=${id} .value=${text} @change=${(e) => set(e.target.value)}> ${sourceTag(n)}
      <div class="pf-resets">
        ${own ? html`<button type="button" title="Take it out of this profile: the value from above again" @click=${() => run(() => change(n, 'inherit'))}>Reset here</button>` : nothing}
        ${above
          .slice(0, -1)
          .reverse()
          .map(
            (c) =>
              html`<button type="button" @click=${() => run(() => resetTo([n], c.at))}>Reset to ${labelOf(c.at)} (${shortValue(c.value)})</button>`,
          )}
        ${below(n, SHIPPED).length ? html`<button type="button" title="Take it out of every profile from here up to the project: PlayBlocks' own value" @click=${() => run(() => resetTo([n], SHIPPED))}>Reset to default</button>` : nothing}
      </div></form>`;
  }
  /** Run an action; a change redraws what it touched. */
  async function run(fn) {
    try {
      const changed = await fn();
      if (changed !== false) await window.pbReadDefinitions();
    } catch (err) {
      status(err.message, true);
    }
  }
  /** One entry in its editor: an element type in the type editor, any other as its definition block. */
  /**
   * One entry's definition in a tab of the middle: an element type in its block editor (its
   * variants nested), any other entry as its definition block; a setting, or one switched off, as
   * its details (its value form; Bring back).
   */
  /** The definition of an entry in the one editor: to edit where it is this profile's own, else to look at. */
  function openEntry(n) {
    // Switched off, or a setting: its details (Bring back; the setting's value form).
    if (n.mark === 'removed' || n.defKind === 'setting') return openDetails(n);
    const here = S.at === SHIPPED ? ROOT : S.at;
    const mine = n.mark === 'own' || n.mark === 'overrides';
    const giver = ptrOfLayer(n.from);
    const opts = {
      profile: here === ROOT ? undefined : nameOf(here),
      readOnly: !mine,
      // One a profile above gives has a look of its own, and says whose it is.
      ...(!mine && S.names.map(ptrOf).concat(ROOT).includes(giver) ? { inherited: labelOf(giver) } : {}),
      ...(mine ? {} : { own: ownOf(n, here, giver) }),
    };
    if (n.defKind === 'valuetype') return window.pbDefEditor.openValueType(n.name, opts);
    if (n.defKind === 'type') return window.pbDefEditor.open(n.name, opts);
    const kind = kindOf(n.defKind);
    return window.pbDefEditor.openEntry({
      ...opts,
      key: n.name,
      kind: n.defKind,
      label: kind?.said ?? n.defKind,
      at: S.at,
      file: !!kind?.file,
      ...(kind?.canAdd ? {} : { own: undefined }),
      about: n.detail,
      example: n.example,
      from: n.from ?? '',
      where: n.file ? `it is in ${n.file}` : `it is ${labelOf(giver)}'s`,
    });
  }
  /**
   * What editing one that is not this profile's own offers: one of PlayBlocks' is copied here; one of a
   * profile above is edited where it is, for every place that uses it, or copied here.
   */
  function ownOf(n, here, giver) {
    const reopen = async (at) => {
      await show(at, n.defKind);
      const now = kindEntries(n.defKind).find((x) => x.name === n.name);
      return now && openEntry(now);
    };
    const copy = async () => {
      await copyInto(n, here);
      return reopen(here);
    };
    if (!S.names.map(ptrOf).concat(ROOT).includes(giver))
      return { label: `Edit: make it ${labelOf(here)}'s own`, go: copy };
    return {
      label: 'Edit…',
      go: async () => {
        const [u] = await call('defs.usage', { at: n.pointer, uses: true });
        const lines = u.uses?.length ?? 0;
        const many = `${lines}${lines >= 200 ? ' or more' : ''} ${lines === 1 ? 'place' : 'places'}`;
        const how = await window.pbInline.choose(
          $('#def-editor'),
          lines ? `Used in ${many}.` : 'No test or flow line uses it.',
          `Edit it in place, in ${labelOf(giver)}, for every place there, or make a copy in ${labelOf(here)}?`,
          [
            ['copy', `Make a copy in ${labelOf(here)}`],
            ['place', `Edit it in ${labelOf(giver)}`],
            ['cancel', 'Cancel'],
          ],
        );
        if (how === 'copy') return copy();
        if (how === 'place') return reopen(giver);
      },
    };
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
    call('defs.change', { at: n.pointer, action }).then(([r]) => {
      const done =
        action === 'off' && S.kind === 'setting'
          ? `${n.name} is PlayBlocks' own value in ${labelOf(S.at)}`
          : action === 'off'
            ? `${n.name} is switched off in ${labelOf(S.at)} and the profiles inside it${kindOf(n.defKind)?.step === 'word' ? ' (with what rests on it)' : ''}`
            : `${n.name}: ${labelOf(S.at)} takes it from above again`;
      // What named it leads nowhere now.
      status([done, ...(r?.leaves ?? [])].join(' · '), !!r?.leaves);
    });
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
    openDetails(n);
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
  /**
   * A new entry of the kind chosen: its form is the kind's own parts (the ones asked first, each
   * with its label and what it is; the rest written together as JSON), and defs.add checks them.
   */
  async function addEntry() {
    const kind = kindOf(S.kind);
    if (!kind?.canAdd) return;
    const parts = kind.parts ?? [];
    // One that is code is written in the editor.
    if (parts.some((p) => p.kind === 'code' && p.required)) return openNew(kind, '', S.at);
    const asked = parts.some((p) => p.first) ? parts.filter((p) => p.first) : parts;
    const rest = parts.filter((p) => !asked.includes(p));
    const { partValue, writtenPart: written } = window.pbBlocks;
    openDetails(undefined);
    detailsHandler.label = `New (${kind.label})`;
    const v = await window.pbInline.form(
      box(),
      `A new entry of ${kind.label} in ${labelOf(S.at)}`,
      [
        { name: 'key', label: kind.keyLabel ?? 'Name' },
        ...asked.map((p) => ({
          name: p.key,
          label: p.label,
          title: p.about,
          placeholder: written(p.example),
          ...(p.kind === 'choice' ? { options: [['', ''], ...p.values.map((x) => [x, x])] } : {}),
          ...(p.kind === 'flag'
            ? {
                options: [
                  ['', ''],
                  ['true', 'yes'],
                  ['false', 'no'],
                ],
              }
            : {}),
        })),
        ...(rest.length
          ? [
              {
                name: OTHER_PARTS,
                label: 'Other parts',
                title: rest.map((p) => `${p.key}: ${p.about}`).join('\n'),
                placeholder: `{ … } of ${rest.map((p) => p.key).join(', ')}`,
              },
            ]
          : []),
      ],
      'Add',
    );
    if (!v?.key) return;
    try {
      const value = v[OTHER_PARTS] ? JSON.parse(v[OTHER_PARTS]) : {};
      for (const p of asked) if (v[p.key] !== '') value[p.key] = partValue(p, v[p.key]);
      await call('defs.add', { at: S.at, kind: kind.id, key: v.key, value });
      status(`Added ${v.key} to ${labelOf(S.at)}`);
      await window.pbReadDefinitions();
      const n = kindEntries().find((x) => x.name === v.key);
      if (n) select(n);
    } catch (err) {
      status(err.message, true);
    }
  }
  /** The form's field for the parts not asked one by one. */
  const OTHER_PARTS = 'otherParts';
  /**
   * "Define … in …": a typed word the grammar does not know becomes a definition of the profile the
   * step is under (or one around it, which reaches further: the choice says so). Its kind (one of
   * the open vocabulary's, each with a line that uses one), what it means and an example are asked
   * in place; it goes through defs.add, with that operation's checks.
   */
  const defineKinds = () =>
    kindsNow()
      .filter((k) => k.layer === 'vocabulary' && k.canAdd)
      .map((k) => [k.id, `${k.said ?? k.id}${k.example ? ` (${k.example})` : ''}`]);
  const placesAt = async (at) => {
    const here = at ? await profileAt(at) : 'default';
    const chain = here === 'default' ? [] : here.split('/').map((_, k, a) => a.slice(0, k + 1).join('/'));
    return [...chain.reverse(), 'default'].map((name, k) => [
      ptrOf(name),
      `${name === 'default' ? 'the project' : `the ${name} profile`}${k ? ' (wider: every test under it)' : ''}`,
    ]);
  };
  /** A new definition of a kind in the editor, in a profile. */
  const openNew = (kind, key, at) =>
    window.pbDefEditor.openNew({
      key,
      kind: kind.id,
      label: kind.said ?? kind.id,
      at,
      profile: at === ROOT ? undefined : nameOf(at),
    });
  /**
   * A custom step typed in a step and in no profile yet: the editor opens on a new one with these words and
   * slots, in the profile the step is under, or in one around it, asked where there is one.
   */
  async function defineStep(words, at) {
    const kind = kindOf('custom step');
    const places = await placesAt(at);
    if (places.length === 1) return openNew(kind, words, places[0][0]);
    openDetails(undefined);
    detailsHandler.label = 'New custom step';
    const v = await window.pbInline.form(
      box(),
      'New custom step',
      [
        { name: 'key', label: kind.keyLabel, value: words },
        { name: 'at', label: 'In', options: places },
      ],
      'Write it',
    );
    return v ? openNew(kind, v.key, v.at) : undefined;
  }
  /** Open the definition of a word or a step as it is in force at a block, to read or to edit. */
  async function openDefinition(kind, key, block) {
    await show(ptrOf(block ? await profileAt(block) : 'default'), kind);
    const n = kindEntries(kind).find((x) => x.name === key);
    return n && openEntry(n);
  }
  async function defineWord(word, at) {
    const places = await placesAt(at);
    const wayPart = kindOf('verb')?.parts.find((p) => p.key === 'way');
    openDetails(undefined);
    detailsHandler.label = `Define ${word}`;
    const v = await window.pbInline.form(
      box(),
      `Define "${word}"`,
      [
        { name: 'kind', label: 'It is', options: defineKinds() },
        { name: 'key', label: 'Written', value: word },
        { name: 'at', label: 'In', options: places },
        { name: 'about', label: 'What it means' },
        { name: 'example', label: 'An example line' },
        // An action of the project's own says what it does.
        {
          name: 'way',
          label: `${wayPart?.label} (an action)`,
          title: wayPart?.about,
          placeholder: wayPart?.example,
        },
      ],
      'Define',
    );
    if (!v?.key) return false;
    try {
      const has = new Set((kindOf(v.kind)?.parts ?? []).map((p) => p.key));
      const value = Object.fromEntries(
        ['about', 'example', 'way'].filter((k) => v[k] && has.has(k)).map((k) => [k, v[k]]),
      );
      await call('defs.add', { at: v.at, kind: v.kind, key: v.key, value });
      status(`Defined ${v.key} in ${labelOf(v.at)}`);
      await window.pbReadDefinitions();
      return true;
    } catch (err) {
      status(err.message, true);
      return false;
    }
  }

  // ---- the right-click menu ----
  let menuEl;
  function closeMenu() {
    menuEl?.remove();
    menuEl = undefined;
  }
  /** Several entries shift-clicked together: one action for them all. */
  function manyActions() {
    const list = S.all.filter((x) => S.sel.has(x.pointer));
    const at = S.at;
    const off = list.filter(
      (x) => kindOf(x.defKind)?.canSwitchOff && x.mark !== 'own' && x.mark !== 'removed',
    );
    const reset = list.filter((x) => x.mark === 'own' || x.mark === 'overrides' || x.mark === 'removed');
    const each = (xs, action, said) => async () => {
      for (const x of xs) await call('defs.change', { at: x.pointer, action });
      S.sel.clear();
      status(`${xs.length} ${said} in ${labelOf(at)}`);
    };
    return [
      off.length && at !== SHIPPED && [`Switch off ${off.length} here`, each(off, 'off', 'switched off')],
      reset.length &&
        at !== SHIPPED && [
          `Reset ${reset.length} here`,
          each(reset, 'inherit', 'reset (taken from above again)'),
        ],
      [
        'Clear the selection',
        () => {
          S.sel.clear();
          draw();
          return false;
        },
      ],
    ].filter(Boolean);
  }
  function menu(e, n) {
    e.preventDefault();
    const many = S.sel.size > 1 && S.sel.has(n.pointer);
    if (!many) {
      S.sel = new Set([n.pointer]);
      S.kind = n.defKind;
      draw();
    }
    const items = many ? manyActions() : actionsOf(n);
    if (!many && !readOnlyHere() && kindOf(S.kind)?.canAdd)
      items.push([`＋ New (${KIND_LABEL[S.kind] ?? S.kind})`, () => addEntry().then(() => false)]);
    menuAt(e, items);
  }
  /** A right-click menu of [label, action] items at the pointer. */
  function menuAt(e, items) {
    e.preventDefault();
    closeMenu();
    menuEl = document.createElement('div');
    menuEl.className = 'dv-menu pf-menu';
    menuEl.setAttribute('role', 'menu');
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
  /**
   * While a leaf is dragged over the canvas, the place it would join lights up: the nearest step's
   * foot or statement slot to the pointer, the one a drop there joins (as place() snaps).
   */
  let lit = null;
  const unlight = () => {
    lit?.unhighlight?.();
    lit = null;
  };
  function slotAt(ws, x, y) {
    const B = window.Blockly;
    const at = B.utils.svgMath.screenToWsCoordinates(ws, new B.utils.Coordinate(x, y));
    let best = null;
    let bestD = 60;
    for (const b of ws.getAllBlocks(false)) {
      if (b.isInFlyout || !b.rendered) continue;
      const conns = [
        b.nextConnection,
        ...b.inputList.filter((i) => i.type === B.inputs.inputTypes.STATEMENT).map((i) => i.connection),
      ];
      for (const c of conns) {
        if (!c) continue;
        const d = Math.hypot(c.x - at.x, c.y - at.y);
        if (d < bestD) {
          best = c;
          bestD = d;
        }
      }
    }
    return best;
  }
  function wireDropOn(target, scratch) {
    if (!target) return;
    target.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes(DRAG) || e.dataTransfer?.types?.includes(DRAG_BLOCK)) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        const ws = scratch ? window.pbScratch?.ws() : window.pbApp?.mainWs?.();
        const c = ws ? slotAt(ws, e.clientX, e.clientY) : null;
        if (c !== lit) {
          unlight();
          if (c) {
            c.highlight?.();
            lit = c;
          }
        }
        target.dataset.slotLit = lit ? '1' : '';
      }
    });
    target.addEventListener('dragleave', (e) => {
      if (!target.contains(e.relatedTarget)) {
        unlight();
        target.dataset.slotLit = '';
      }
    });
    target.addEventListener('drop', async (e) => {
      unlight();
      target.dataset.slotLit = '';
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
      await window.pbReadDefinitions();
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
        {
          name: 'key',
          label: 'Under the name',
          value: `${c.type ?? c.key} ${(cands[1] ?? '').replace('builtin:', '')}`.replace(/\b\w/g, (x) =>
            x.toUpperCase(),
          ),
        },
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
            await window.pbReadDefinitions();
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
    const key = rest.slice(1).join('/');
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
    const b = window.pbBlockCatalog?.blocks.find((x) => x.type === type && !x.off);
    if (!b) return null;
    S.tab = 'blocks';
    const g = blockGroups().find((x) => x.blocks.includes(b));
    if (g) S.open.add(`g:${g.name}`);
    S.find.blocks = '';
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

  // ---- the breadcrumb follows the profile in force where you are: the selected step, else the test ----
  /**
   * By a block's id, the named profile it is read under (`own`) and the one in force right behind it (`behind`), as
   * the program reads the file; undefined where the file names none.
   */
  let places;
  /** The change that answer is of, the last there was, and the asking there is. */
  let answered = -1;
  let changed = 0;
  let asking;
  /** Ask of the blocks as they stand, until nothing changed meanwhile; no file that names no profile is asked about. */
  async function askPlaces() {
    try {
      while (answered !== changed) {
        const of = changed;
        const model = window.pbBlocks.withIds(() => window.pbApp.currentModel());
        const names = JSON.stringify(model).includes('profile');
        // Blocks that make no file yet leave the answer there was.
        [places] = names ? await call('spec.profiles', { model }).catch(() => [places]) : [];
        answered = of;
      }
      return places;
    } finally {
      asking = undefined;
    }
  }
  const placesNow = async () => (answered === changed ? places : (asking ??= askPlaces()));
  /**
   * The profile in force at a block, or, for a line that is to stand behind one (`{ after }`; none: at the end of
   * what is open), in that place.
   */
  async function profileAt(at) {
    const ws = window.pbApp.mainWs();
    const put = !!at && 'after' in at;
    const block = put ? at.after : at;
    let all = await placesNow();
    // One made this moment, whose change nobody has heard of yet.
    if (all && block?.previousConnection && block.workspace === ws && !all[block.id]) {
      changed++;
      all = await placesNow();
    }
    if (!all) return 'default';
    if (put && all[block?.id]) return all[block.id].behind ?? 'default';
    // A part of a step is read with the step.
    for (let b = block ?? window.pbBlocks.rootOf(ws); b; b = b.getSurroundParent())
      if (all[b.id]) return all[b.id].own ?? 'default';
    return 'default';
  }
  /** What an operation that reads a line is told of the profile of the block it stands in, or is to stand after. */
  const under = async (at) => (at ? { profile: await profileAt(at) } : {});
  let followed = '';
  async function follow(block) {
    const ws = window.pbApp?.mainWs?.();
    const at = block ?? window.pbBlocks.rootOf?.(ws);
    if (!at) return;
    const name = await profileAt(at);
    if (name === followed) return;
    followed = name;
    const p = ptrOf(name);
    if (p !== S.at && (p === ROOT || S.names.includes(name))) await show(p);
  }
  const followWs = () => {
    const ws = window.pbWorkspace;
    if (!ws) return setTimeout(followWs, 200);
    ws.addChangeListener((e) => {
      if (!e.isUiEvent) changed++;
      if (e.type !== window.Blockly.Events.SELECTED || !e.newElementId) return;
      const b = ws.getBlockById(e.newElementId);
      // A click on a profile wrapper's head always shows its profile, even when it is in force already.
      if (b?.type === 'pb_using') followed = '';
      follow(b).catch(() => {});
    });
  };
  followWs();
  window.addEventListener('pb-opened', () => {
    changed++;
    followed = '';
    setTimeout(() => follow().catch(() => {}), 0);
  });
  // The header offers a profile for the open test: drawn again when a file opens or closes.
  new MutationObserver(() => draw()).observe(document.body, {
    attributes: true,
    attributeFilter: ['data-opened'],
  });
  window.addEventListener('pb-profile-shown', () => !S.groups.length && show());
  window.pbProfiles = {
    show,
    refresh,
    readAgain,
    reveal,
    revealBlock,
    openDetails,
    aboutBlock,
    openPlaywright,
    profileAt,
    under,
    openKind: pickKind,
    state,
    search,
    select,
    openEntry,
    openMap,
    current,
    dropLine,
    defineWord,
    defineStep,
    openDefinition,
    /** Show a profile by name (after it was made elsewhere, e.g. an export from a block's menu). */
    openProfile: async (name) => {
      await loadProfiles().catch(() => {});
      window.pbShell?.showProfile();
      return show(ptrOf(name));
    },
  };
})();
