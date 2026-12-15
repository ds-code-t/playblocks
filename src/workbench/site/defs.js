/* The Definitions explorer: the registry of definitions as a tree from defs.tree. The profile
   hierarchy (PlayBlocks, the project, each profile folder nested), then the kinds in force there,
   then each entry, whatever file it lives in. Marks carry a text label and a shape (never colour
   alone); "Show inherited entries" lists what the profile takes from above. The click rule is the
   Explorer's everywhere: a click on a profile or a kind opens or closes it, a click on an entry opens
   it in Blockly (an element type in its own editor, any other entry as its definition block) and
   fills the Inspector's Definitions tab: where it is defined, a jump to that file, and the actions
   that change it, each the operation that owns its file. Adding goes through defs.add, which writes
   to the right file for the kind. */
(() => {
  const $ = (s) => document.querySelector(s);
  const call = (op, args) => window.pbApi.call(op, args);
  const status = (m, bad) => window.pbApp?.status(m, bad);
  const MARK = {
    locked: ['🔒', 'built in'],
    inherited: ['↑', 'inherited'],
    own: ['✎', 'own'],
    overrides: ['⇄', 'overrides'],
    removed: ['✕', 'removed here'],
  };
  const tree = () => $('#explorer-defs');
  let showInherited = false;
  const nodes = new Map();
  const SHIPPED = 'PlayBlocks';

  /** The profile a pointer is in: PlayBlocks, default (the project), or a folder name; and the rest. */
  function profileOf(n) {
    const s = n.pointer.split('/');
    if (s[0] === SHIPPED) return { profile: SHIPPED, rest: s.slice(1) };
    if (n.kind === 'profile') return { profile: s.length > 1 ? s.slice(1).join('/') : 'default', rest: [] };
    const tail = n.kind === 'entry' ? 2 : 1;
    const p = s.slice(1, s.length - tail);
    return { profile: p.length ? p.join('/') : 'default', rest: s.slice(s.length - tail) };
  }
  const profileName = (p) => (p === 'default' ? 'the project' : p);

  function rowOf(n, level) {
    nodes.set(n.pointer, n);
    const li = window.pbExplorer.row({
      label: n.name,
      level,
      expandable: n.expandable,
      path: n.pointer.split('/'),
      kind: n.kind,
      title: `defs:${n.pointer}${n.file ? ` · ${n.file}` : ''}${n.from ? ` (from ${n.from})` : ''}`,
      detail: n.counts
        ? `${n.counts.own} own · ${n.counts.overriding} overriding · +${n.counts.inherited} inherited`
        : n.kind === 'entry' && n.file
          ? n.file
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
    const [r] = await call('defs.tree', { at, inherited: showInherited });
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
  /** A choice in place, in the Inspector's Definitions tab (never a modal). */
  function ask(title, text, buttons) {
    window.pbShell?.setInspectorTab('defs');
    return window.pbInline.choose($('#defs-inspector'), title, text, buttons);
  }
  /** A small form in place, in the same tab; null when cancelled. */
  function askFor(title, fields, submit) {
    window.pbShell?.setInspectorTab('defs');
    return window.pbInline.form($('#defs-inspector'), title, fields, submit);
  }
  function actions(box, list) {
    const acts = document.createElement('div');
    acts.className = 'defs-actions';
    for (const [label, fn] of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () =>
        fn().then(
          (changed) => changed !== false && draw(),
          (err) => status(err.message, true),
        ),
      );
      acts.append(b);
    }
    box.append(acts);
  }
  /** Kinds that are not words: their own files, never taken out of the grammar. */
  const NOT_WORDS = [
    'type',
    'valuetype',
    'template',
    'word kind',
    'setting',
    'signal',
    'trigger',
    'service',
    'secret field',
    'operation',
  ];
  const shippedFrom = (from) => from === SHIPPED || / \(built in\)$/.test(from ?? '');
  /** Jump to the file that defines an entry: the Files view beside it, the file open. */
  async function jump(file) {
    await window.pbExplorer.drive({ reveal: `file:${file}` });
    await window.pbExplorer.openFile(file.split('/'));
    return false;
  }
  /** What a kind's definition holds, for the Add form. */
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
  };
  async function add(n) {
    const { profile } = profileOf(n);
    const v = await askFor(`A new ${n.name} in ${profileName(profile)}`, [
      { name: 'key', label: n.defKind === 'setting' ? 'Setting' : 'Key' },
      {
        name: 'value',
        label: 'Definition',
        value: '{}',
        placeholder: SHAPE[n.defKind] ?? '{"about":"…","example":"…"}',
      },
    ]);
    if (!v?.key) return false;
    const [r] = await call('defs.add', {
      at: profile === 'default' ? 'project' : `project/${profile}`,
      kind: n.defKind,
      key: v.key,
      value: JSON.parse(v.value || '{}'),
    });
    status(`Added ${v.key} to ${profileName(profile)}${r.file ? ` (${r.file})` : ''}`);
    return true;
  }
  const grammar = (profile, action, key) =>
    call('profile.grammar', { name: profile, action, key }).then(() =>
      status(`${profileName(profile)}: ${action} ${key} (the grammar still reads every line one way)`),
    );
  /** The actions on one entry, each through the operation that owns its file. */
  function entryActions(n, profile) {
    const list = [];
    if (profile === SHIPPED) return list;
    const word = /grammar\.json$/.test(n.file ?? '') || n.mark === 'removed';
    if (n.mark === 'removed') list.push(['Put it back', () => grammar(profile, 'restore', n.name)]);
    else if ((n.mark === 'own' || n.mark === 'overrides') && word)
      list.push(['Take back what is given here', () => grammar(profile, 'restore', n.name)]);
    else if (n.mark === 'locked' || n.mark === 'inherited') {
      if (!NOT_WORDS.includes(n.defKind) && profile !== 'default')
        list.push([
          `Take out in ${profileName(profile)}…`,
          async () => {
            const go = await ask(
              'Take a word out',
              `"${n.name}" will not be a word in ${profileName(profile)} and the profiles inside it. Lines that use it there stop reading. The grammar is checked first.`,
              [
                ['cancel', 'Cancel'],
                ['go', 'Take it out'],
              ],
            );
            if (go !== 'go') return false;
            await grammar(profile, 'remove', n.name);
          },
        ]);
    }
    if (n.defKind === 'valuetype' && (n.mark === 'own' || n.mark === 'overrides'))
      list.push([
        n.mark === 'overrides' ? 'Reset to inherited' : 'Remove here',
        () => call('valuetypes.remove', { name: n.name, ...(profile === 'default' ? {} : { profile }) }),
      ]);
    if (n.defKind === 'type' && profile !== 'default' && (n.mark === 'locked' || n.mark === 'inherited'))
      list.push([
        `Copy to ${profile} and edit`,
        async () => {
          await call('profile.entry', { name: profile, section: 'types', key: n.name, action: 'copy' });
          status(`Copied ${n.name} into ${profile}: it is now its own there`);
        },
      ]);
    if (n.defKind === 'type' && profile !== 'default' && n.mark === 'overrides')
      list.push([
        'Reset to inherited',
        () => call('profile.entry', { name: profile, section: 'types', key: n.name, action: 'reset' }),
      ]);
    if (n.defKind === 'type' && profile !== 'default' && (n.mark === 'own' || n.mark === 'overrides')) {
      const entry = (action, extra) =>
        call('profile.entry', { name: profile, section: 'types', key: n.name, action, ...extra });
      list.push([
        'Only when…',
        async () => {
          const v = await askFor(`Keep ${n.name} only while this template is true`, [
            { name: 'when', label: 'When', placeholder: '{{$INITIATOR.os = "windows"}}' },
          ]);
          if (!v?.when) return false;
          await entry('conditional', { when: v.when });
        },
      ]);
      list.push([
        'Inherit from…',
        async () => {
          const v = await askFor(`Inherit ${n.name} from which layer?`, [
            { name: 'from', label: 'Layer', placeholder: 'PlayBlocks, default or a profile above' },
          ]);
          if (!v?.from) return false;
          await entry('repoint', { from: v.from });
        },
      ]);
    }
    return list;
  }
  /** A profile's meanings: what its words mean there (profile.grammar), each proved with the chain. */
  async function inspectProfile(profile, box) {
    const [g] = await call('profile.grammar', { name: profile });
    const p = document.createElement('p');
    p.textContent = `Its grammar file: ${g.file}. What words mean here:`;
    const ul = document.createElement('ul');
    ul.setAttribute('aria-label', 'Meanings');
    for (const [k, v] of Object.entries(g.meanings)) {
      const li = document.createElement('li');
      li.textContent = `${k}: ${JSON.stringify(v)} `;
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.textContent = 'Drop';
      drop.addEventListener('click', () =>
        call('profile.grammar', { name: profile, action: 'drop', key: k })
          .then(() => inspectProfile(profile, ((box.innerHTML = ''), box)))
          .catch((err) => status(err.message, true)),
      );
      li.append(drop);
      ul.append(li);
    }
    if (!ul.children.length) ul.innerHTML = '<li class="muted">None of its own</li>';
    box.append(p, ul);
    actions(box, [
      [
        'Set a meaning…',
        async () => {
          const v = await askFor(`A meaning in ${profileName(profile)}`, [
            { name: 'key', label: 'Word', placeholder: 'acting:verify, quantifier:any, coupling:containing' },
            {
              name: 'value',
              label: 'Means',
              placeholder: '{"like":"<word>"}, {"soft":true} or {"atLeast":1}',
            },
          ]);
          if (!v?.key || !v.value) return false;
          await call('profile.grammar', {
            name: profile,
            action: 'meaning',
            key: v.key,
            value: JSON.parse(v.value),
          });
          status(
            `${profileName(profile)}: ${v.key} means ${v.value} (the grammar still reads every line one way)`,
          );
        },
      ],
    ]);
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
    if (n.detail && n.kind !== 'profile') {
      const about = document.createElement('p');
      about.textContent = n.detail;
      box.append(about);
    }
    const { profile } = profileOf(n);
    if (n.kind === 'profile' && profile !== SHIPPED) return inspectProfile(profile, box);
    if (n.kind === 'group') {
      if (profile !== SHIPPED) actions(box, [[`Add a ${n.name}…`, () => add(n)]]);
      return;
    }
    if (n.kind !== 'entry') return;
    if (n.file) {
      const f = document.createElement('p');
      f.className = 'def-file';
      f.textContent = `Defined in ${n.file}${shippedFrom(n.from) ? ' (ships with PlayBlocks, read only)' : ''}`;
      box.append(f);
    }
    const list = [];
    if (n.file && !shippedFrom(n.from)) list.push([`Open ${n.file}`, () => jump(n.file)]);
    list.push(...entryActions(n, profile));
    actions(box, list);
  }
  /** One entry in Blockly: an element type in its editor, any other entry as its definition block. */
  function openOne(n) {
    const { profile } = profileOf(n);
    if (n.kind !== 'entry' || n.mark === 'removed') return;
    if (n.defKind === 'type')
      return window.pbDefEditor.open(n.name, {
        profile: profile === 'default' || profile === SHIPPED ? undefined : profile,
        readOnly: !(n.mark === 'own' || n.mark === 'overrides'),
      });
    return window.pbDefEditor.openEntry({
      key: n.name,
      kind: n.defKind,
      about: n.detail ?? '',
      from: n.from ?? '',
      file: n.file ?? '',
      mark: n.mark ? MARK[n.mark][1] : '',
    });
  }

  async function open(li) {
    const n = nodes.get(JSON.parse(li.dataset.path).join('/'));
    if (!n) return;
    if (n.kind === 'new') {
      const { profile } = profileOf({ ...n, kind: 'group' });
      const v = await askFor(
        'A new profile',
        [
          {
            name: 'name',
            label: 'Name',
            placeholder: profile === 'default' ? 'Pega' : `${profile}/Claims`,
            value: profile === 'default' ? '' : `${profile}/`,
          },
        ],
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
    await openEntry(n);
  }
  /**
   * Open an entry in Blockly: an element type in its editor, any other entry as its definition
   * block; a profile or a kind as that profile's collection.
   */
  function openEntry(n) {
    if (n.kind === 'profile' || n.kind === 'group')
      return window.pbDefEditor.openCollection(n, {
        inherited: showInherited,
        profile: profileName(profileOf(n).profile === SHIPPED ? SHIPPED : profileOf(n).profile),
      });
    return openOne(n);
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
      preview: n.file ?? n.detail,
    }));
  }
  wire();
  window.pbDefs = { draw, expand, search, inspect, openEntry, nodes };
})();
