/* The Definitions mode (GUI plan W6, 4.4, 5): the tree from defs.tree, with provenance marks that
   carry a text label and a shape (never colour alone), a "Show inherited" toggle, and the
   Inspector's Definitions tab for the selected entry: where it is defined, its value, and the
   actions that change it (each the op that owns it: profile.entry). The first edit of something
   that is not the profile's own stops and offers a copy into the profile being edited; editing the
   original opens the defining node after a firm warning that names what it reaches (defs.usage). */
(() => {
  const $ = (s) => document.querySelector(s);
  const call = (op, args) => window.pbApi.call(op, args);
  const status = (m, bad) => window.pbApp?.status(m, bad);
  const MARK = {
    locked: ['🔒', 'built in'],
    inherited: ['↑', 'inherited'],
    own: ['✎', 'own'],
    overrides: ['⇄', 'overrides'],
    conditional: ['⏸', 'conditional'],
    removed: ['✕', 'removed here'],
    repointed: ['⤴', 're-pointed'],
    clash: ['⚠', 'clash'],
  };
  const tree = () => $('#explorer-defs');
  let showInherited = false;
  const nodes = new Map();

  function rowOf(n, level) {
    nodes.set(n.pointer, n);
    const li = window.pbExplorer.row({
      label: n.name,
      level,
      expandable: n.expandable,
      path: n.pointer.split('/'),
      kind: n.kind,
      title: `defs:${n.pointer}${n.from ? ` (from ${n.from})` : ''}${n.readOnly ? ` · ${n.readOnly}` : ''}`,
      detail: n.counts
        ? `${n.counts.own} own · ${n.counts.overriding} overriding · +${n.counts.inherited} inherited`
        : (n.detail ?? ''),
    });
    if (n.mark) {
      const [shape, text] = MARK[n.mark];
      const m = document.createElement('span');
      m.className = `mark mark-${n.mark}`;
      m.textContent = `${shape} ${text}`;
      li.querySelector('.name').after(m);
      li.dataset.mark = n.mark;
    }
    if (n.readOnly) li.classList.add('read-only');
    return li;
  }
  async function level(at) {
    const [r] = await call('defs.tree', { at, inherited: showInherited, counts: true });
    return r.nodes;
  }
  async function draw() {
    const t = tree();
    t.innerHTML = '';
    const bar = document.createElement('label');
    bar.className = 'defs-toggle';
    bar.innerHTML = '<input type="checkbox" id="defs-inherited"> Show inherited entries';
    bar.querySelector('input').checked = showInherited;
    bar.querySelector('input').addEventListener('change', (e) => {
      showInherited = e.target.checked;
      draw();
    });
    const ul = document.createElement('ul');
    ul.className = 'tree';
    ul.setAttribute('role', 'group');
    t.append(bar, ul);
    for (const n of await level('')) ul.append(rowOf(n, 1));
    const first = ul.querySelector('[role=treeitem]');
    if (first) first.tabIndex = 0;
  }
  async function expand(li) {
    if (li.getAttribute('aria-expanded') !== 'false') return;
    const at = JSON.parse(li.dataset.path).join('/');
    const lv = Number(li.getAttribute('aria-level')) + 1;
    let after = li;
    const kids = await level(at);
    for (const n of kids) {
      const r = rowOf(n, lv);
      after.after(r);
      after = r;
    }
    if (!kids.length) {
      const r = window.pbExplorer.row({
        label: showInherited ? 'Nothing here' : 'Nothing of its own here (Show inherited lists the rest)',
        level: lv,
        path: [...at.split('/'), '…'],
        kind: 'empty',
      });
      r.classList.add('muted');
      after.after(r);
    }
    li.setAttribute('aria-expanded', 'true');
  }
  /** The profile a pointer is inside, and the entry's group and key. */
  const GROUPS = [
    'types',
    'valuetypes',
    'verbs',
    'words',
    'shortcuts',
    'programs',
    'icons',
    'services',
    'causes',
    'secretFields',
  ];
  function partsOf(pointer) {
    const s = pointer.split('/');
    // The project's own (root files): project/types/Picker/searchable.
    if (s[0] === 'project' && s.length >= 3)
      return { profile: null, section: s[1], key: s[2], path: s.slice(3) };
    if (s[0] !== 'profiles' || s.length < 4) return null;
    // The group is the last group name before the entry: a variant (types/Dropdown/searchable) keeps its type as key.
    let g = -1;
    for (let k = s.length - 2; k >= 2; k--)
      if (GROUPS.includes(s[k])) {
        g = k;
        break;
      }
    if (g < 0) return null;
    return { profile: s.slice(1, g).join('/'), section: s[g], key: s[g + 1], path: s.slice(g + 2) };
  }
  /** A choice in place, in the Inspector's Definitions tab (Q27: never a modal). */
  function ask(title, text, buttons) {
    window.pbShell?.setInspectorTab('defs');
    return window.pbInline.choose($('#defs-inspector'), title, text, buttons);
  }
  /** A small form in place, in the same tab; null when cancelled. */
  function askFor(title, fields, submit) {
    window.pbShell?.setInspectorTab('defs');
    return window.pbInline.form($('#defs-inspector'), title, fields, submit);
  }
  /** The first-edit dialog (section 5): copy into the profile being edited is the default. */
  async function firstEdit(n) {
    const p = partsOf(n.pointer);
    if (n.mark === 'locked') {
      const c = await ask(
        'Built-in definition',
        `${p.key} comes from ${n.from}. Editing it here makes your own copy in ${p.profile}; ${n.from} and everything else stay as they are. The original ships with PlayBlocks and is not edited here.`,
        [
          ['copy', `Copy to ${p.profile} and edit`],
          ['cancel', 'Cancel'],
        ],
      );
      return c === 'copy' ? copy(p) : false;
    }
    const c = await ask(
      'Inherited definition',
      `${p.key} comes from ${n.from}. Editing it here makes your own copy in ${p.profile}; ${n.from} and everything else stay as they are.`,
      [
        ['copy', `Copy to ${p.profile} and edit`],
        ['original', 'Edit the original…'],
        ['cancel', 'Cancel'],
      ],
    );
    if (c === 'copy') return copy(p);
    if (c !== 'original') return false;
    const [u] = await call('defs.usage', { at: `profiles/${n.from}/${p.section}/${p.key}` });
    const sure = await ask(
      'Edit the original',
      `This changes ${p.key} for ${u.profiles.length} profile${u.profiles.length === 1 ? '' : 's'} (${u.profiles.join(', ') || 'none'}) and may change at least ${u.atLeast.tests} test file${u.atLeast.tests === 1 ? '' : 's'} that run under them.`,
      [
        ['cancel', 'Cancel'],
        ['go', 'Edit the original anyway', 'danger'],
      ],
    );
    if (sure === 'go')
      await window.pbExplorer.drive({ reveal: `defs:profiles/${n.from}/${p.section}/${p.key}` });
    return false;
  }
  async function copy(p) {
    await call('profile.entry', { name: p.profile, section: p.section, key: p.key, action: 'copy' });
    status(`Copied ${p.key} into ${p.profile}: it is now its own there`);
    await draw();
    await window.pbExplorer.drive({ reveal: `defs:profiles/${p.profile}/${p.section}/${p.key}` });
    return true;
  }
  /** The Inspector's Definitions tab for one node. */
  async function inspect(n) {
    const box = $('#defs-inspector');
    if (!box) return;
    window.pbShell?.setInspectorTab('defs');
    box.innerHTML = '';
    const h = document.createElement('h3');
    h.textContent = n.name;
    const where = document.createElement('p');
    where.className = 'muted';
    where.textContent = `defs:${n.pointer}${n.mark ? ` · ${MARK[n.mark][1]}` : ''}${n.from ? ` · from ${n.from}` : ''}`;
    box.append(h, where);
    if (n.readOnly) {
      const ro = document.createElement('p');
      ro.textContent = `Read only: ${n.readOnly}.`;
      box.append(ro);
    }
    if (n.kind === 'master') {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Open the master block';
      b.addEventListener('click', () => $('#master')?.click());
      box.append(b);
      return;
    }
    const p = partsOf(n.pointer);
    if (p && p.profile === null) {
      // The project's own type: edited in place as blocks, saved to the project's root file.
      if (p.section === 'types') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Open as blocks';
        btn.addEventListener('click', () =>
          window.pbDefEditor
            .open(p.key, { path: p.path, readOnly: false })
            .catch((err) => status(err.message, true)),
        );
        box.append(btn);
      }
      return;
    }
    if (p?.section === 'words') return inspectWord(n, p, box);
    if (p?.section === 'valuetypes') return inspectValueType(n, p, box);
    if (n.kind === 'group' && n.pointer.endsWith('/words')) return inspectWords(n, box);
    if (!p || n.kind !== 'entry' || p.section === 'valuetypes') return;
    const [eff] = await call('profile.effective', { name: p.profile, section: p.section });
    const e = eff.entries.find((x) => x.key === p.key);
    if (!e) return;
    const chain = document.createElement('p');
    chain.textContent = `Chain: ${eff.chain.join(' › ')}`;
    const layers = document.createElement('ol');
    layers.setAttribute('aria-label', 'Defined in, most specific first');
    for (const l of e.layers) {
      const li = document.createElement('li');
      li.textContent = `${l.from}: ${JSON.stringify(l.value)}`;
      layers.append(li);
    }
    const pre = document.createElement('pre');
    pre.textContent = JSON.stringify(e.value, null, 2);
    const acts = document.createElement('div');
    acts.className = 'defs-actions';
    const btn = (label, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () =>
        fn().then(
          () => draw(),
          (err) => status(err.message, true),
        ),
      );
      acts.append(b);
    };
    const entry = (action, extra = {}) =>
      call('profile.entry', { name: p.profile, section: p.section, key: p.key, action, ...extra }).then(() =>
        status(`${p.key}: ${action} in ${p.profile}`),
      );
    // An element type or one of its variants opens as blocks (W7); a variant has its own editor.
    if (p.section === 'types') {
      const tail = n.pointer.split('/');
      const i = tail.indexOf('types');
      const [type, ...vpath] = tail.slice(i + 1);
      const editable = e.own;
      btn(editable ? 'Open as blocks' : 'View as blocks', () =>
        window.pbDefEditor.open(type, { path: vpath, profile: p.profile, readOnly: !editable }),
      );
    }
    if (!e.own) btn(`Edit (copy to ${p.profile})…`, () => firstEdit(n));
    if (n.mark === 'overrides' || e.entry) btn('Reset to inherited', () => entry('reset'));
    btn('Remove here', () => entry('delete'));
    btn('Only when…', async () => {
      const v = await askFor(`Keep ${p.key} only while this template is true`, [
        { name: 'when', label: 'When', value: e.entry?.when ?? '' },
      ]);
      if (v?.when) await entry('conditional', { when: v.when });
    });
    if (e.layers.length > 1)
      btn('Inherit from…', async () => {
        const v = await askFor(`Inherit ${p.key} from which layer?`, [
          { name: 'from', label: 'Layer', placeholder: e.layers.map((l) => l.from).join(', ') },
        ]);
        if (v?.from) await entry('repoint', { from: v.from });
      });
    box.append(chain, layers, pre, acts);
  }
  // ---- Words and meanings (profile.grammar): every change is proved with the chain first ----
  const grammar = (profile, action, extra = {}) =>
    call('profile.grammar', { name: profile, action, ...extra }).then(() => {
      status(
        `${profile}: ${action}${extra.key ? ` ${extra.key}` : ''} (the grammar still reads every line one way)`,
      );
      return draw();
    });
  function actions(box, list) {
    const acts = document.createElement('div');
    acts.className = 'defs-actions';
    for (const [label, fn] of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () => fn().catch((err) => status(err.message, true)));
      acts.append(b);
    }
    box.append(acts);
  }
  function inspectWord(n, p, box) {
    const meaning = p.key.includes(':');
    const list = [];
    if (n.mark === 'own' || n.mark === 'removed' || (n.mark === 'overrides' && !meaning))
      list.push(['Put back as inherited', () => grammar(p.profile, 'restore', { key: p.key })]);
    if (meaning && n.mark === 'overrides')
      list.push(['Drop this meaning', () => grammar(p.profile, 'drop', { key: p.key })]);
    if (!meaning && (n.mark === 'locked' || n.mark === 'inherited'))
      list.push([
        `Take out in ${p.profile}…`,
        async () => {
          const go = await ask(
            'Take a word out',
            `"${p.key}" will not be a word in ${p.profile} and the profiles inside it. Lines that use it there stop reading. The grammar is checked first.`,
            [
              ['cancel', 'Cancel'],
              ['go', 'Take it out'],
            ],
          );
          if (go === 'go') await grammar(p.profile, 'remove', { key: p.key });
        },
      ]);
    if (meaning || n.mark === 'locked' || n.mark === 'inherited')
      list.push(['Set its meaning here…', () => setMeaning(p.profile, meaning ? p.key : '')]);
    actions(box, list);
  }
  async function setMeaning(profile, key) {
    const v = await askFor(`A meaning in ${profile}`, [
      {
        name: 'key',
        label: 'Word',
        value: key,
        placeholder: 'acting:verify, quantifier:any, coupling:containing',
      },
      { name: 'value', label: 'Means', placeholder: '{"like":"<word>"}, {"soft":true} or {"atLeast":1}' },
    ]);
    if (!v?.key || !v.value) return;
    await grammar(profile, 'meaning', { key: v.key, value: JSON.parse(v.value) });
  }
  function inspectWords(n, box) {
    const profile = n.pointer.split('/').slice(1, -1).join('/');
    const p = document.createElement('p');
    p.textContent = `Words ${profile} adds or takes out, and what words mean there. Each change is proved with the whole chain before it is saved (profiles/${profile}/grammar.json).`;
    box.append(p);
    actions(box, [
      [
        'Add a word…',
        async () => {
          const v = await askFor(`A new word in ${profile}`, [
            { name: 'key', label: 'Word' },
            { name: 'kind', label: 'Kind', placeholder: 'relation, state, adverb, quantifier …' },
            { name: 'value', label: 'Definition', value: '{}', placeholder: 'forms, uses … as JSON' },
          ]);
          if (!v?.key || !v.kind) return;
          await grammar(profile, 'word', { key: v.key, kind: v.kind, value: JSON.parse(v.value || '{}') });
        },
      ],
      ['Set a meaning…', () => setMeaning(profile, '')],
    ]);
  }

  async function inspectValueType(n, p, box) {
    const all = await call('valuetypes.list', { profile: p.profile });
    const v = all.find((x) => x.name === p.key);
    if (!v) return;
    const pre = document.createElement('pre');
    pre.textContent = JSON.stringify(v, null, 2);
    box.append(pre);
    const save = (extra) =>
      call('valuetypes.save', {
        name: v.name,
        pattern: v.pattern,
        ...(v.flags ? { flags: v.flags } : {}),
        ...(v.mustMatch ? { mustMatch: v.mustMatch } : {}),
        ...(v.of ? { of: v.of } : {}),
        ...(v.description ? { description: v.description } : {}),
        ...(v.examples?.length ? { examples: v.examples } : {}),
        profile: p.profile,
        ...extra,
      }).then(() => draw());
    const list = [];
    if (n.mark === 'own' || n.mark === 'overrides') {
      list.push([
        'Change its pattern…',
        async () => {
          const f = await askFor(`The pattern of ${v.name}`, [
            { name: 'pattern', label: 'Regex', value: v.pattern },
          ]);
          if (f?.pattern) await save({ pattern: f.pattern });
        },
      ]);
      list.push([
        n.mark === 'overrides' ? 'Reset to inherited' : 'Remove here',
        () => call('valuetypes.remove', { name: v.name, profile: p.profile }).then(() => draw()),
      ]);
    } else
      list.push([
        `Copy to ${p.profile} and edit`,
        async () => {
          const go = await ask(
            'Value type',
            `${v.name} comes from ${n.from}. Editing it here makes your own copy in ${p.profile}; ${n.from} and everything else stay as they are.`,
            [
              ['copy', `Copy to ${p.profile} and edit`],
              ['cancel', 'Cancel'],
            ],
          );
          if (go === 'copy') await save({});
        },
      ]);
    actions(box, list);
  }

  async function open(li) {
    const n = nodes.get(JSON.parse(li.dataset.path).join('/'));
    if (!n) return;
    if (n.kind === 'new') {
      const v = await askFor(
        'A new profile',
        [{ name: 'name', label: 'Name', placeholder: 'Pega, or nested: Pega/Claims' }],
        'Make it',
      );
      const name = v?.name;
      if (!name) return;
      await call('profile.new', { name });
      status(`Made the profile ${name}`);
      return draw();
    }
    if (n.expandable) {
      if (li.getAttribute('aria-expanded') === 'true') window.pbExplorer.collapse(li);
      else await expand(li);
    }
    await inspect(n);
  }
  function wire() {
    const t = tree();
    if (!t) return;
    window.pbExplorer.treeKeys(t, (li) => open(li).catch((err) => status(err.message, true)));
    t.addEventListener('click', (e) => {
      const li = e.target.closest('[role=treeitem]');
      if (!li) return;
      for (const r of t.querySelectorAll('[role=treeitem]')) r.tabIndex = -1;
      li.tabIndex = 0;
      open(li).catch((err) => status(err.message, true));
    });
  }
  async function search(text) {
    const [r] = await call('defs.tree', { find: text });
    return r.nodes.map((n) => ({
      kind: 'definition',
      file: n.pointer,
      label: n.name,
      path: n.pointer.split('/'),
      preview: n.detail,
    }));
  }
  wire();
  window.pbDefs = { draw, expand, search, inspect, nodes };
})();
