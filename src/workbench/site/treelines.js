/* Tree lines (Dan, 2026-12-16): every tree in the Workbench (Tests, Flows, Data, Files,
   Definitions, the data editor) is drawn as a classic file tree. Each level is indented, a dotted
   line runs down the side of the items under a branch, a short line joins each item to it, a box
   with + or − sits on each branch, and an icon says what the item is. Expanding a branch only shows
   what is under it: you never leave the tree.

   The trees are flat WAI-ARIA lists (each row a treeitem with aria-level); the lines are worked out
   from the rows in order: an item is the last of its branch when no item of its level comes before
   the next item of a higher level. watch(container) keeps them drawn as rows come and go. */
window.pbTreeLines = (() => {
  const ICON = {
    folder: '📁',
    'folder-open': '📂',
    test: '🧪',
    flow: '⇢',
    call: '☎',
    data: '🗂',
    types: '🏷',
    profile: '⚙',
    code: '📜',
    other: '📄',
    'test-case': '▷',
    describe: '▤',
    'flow-def': '↻',
    object: '{}',
    list: '[]',
    value: '•',
    entry: '•',
  };
  /** The icon of a row: by its data-kind (a folder shows open when it is). */
  function iconOf(li) {
    const k = li.dataset.icon || li.dataset.kind || 'other';
    if (k === 'folder' && li.getAttribute('aria-expanded') === 'true') return ICON['folder-open'];
    return ICON[k] ?? ICON.other;
  }
  const levelOf = (li) => Number(li.getAttribute('aria-level') || 1);

  /** Draw the lines of every visible row in a container. */
  function draw(container) {
    const rows = [...container.querySelectorAll('[role=treeitem]')].filter((r) => !r.hidden);
    // Backwards: an item is last when no later item of its level comes before a higher one.
    const last = new Array(rows.length);
    const seen = [];
    for (let i = rows.length - 1; i >= 0; i--) {
      const lv = levelOf(rows[i]);
      last[i] = !seen[lv];
      seen[lv] = true;
      seen.length = lv + 1;
    }
    // Forwards: whether each ancestor level still has items to come (its line goes on).
    const open = [];
    rows.forEach((li, i) => {
      const lv = levelOf(li);
      open.length = lv;
      const cells = [];
      for (let k = 1; k < lv; k++) cells.push(open[k] ? 'pipe' : 'blank');
      cells.push(last[i] ? 'end' : 'tee');
      open[lv] = !last[i];
      paint(li, cells);
    });
  }
  function paint(li, cells) {
    let g = li.querySelector(':scope > .tl');
    if (!g) {
      g = document.createElement('span');
      g.className = 'tl';
      g.setAttribute('aria-hidden', 'true');
      li.prepend(g);
    }
    const expandable = li.hasAttribute('aria-expanded');
    const isOpen = li.getAttribute('aria-expanded') === 'true';
    const want = `${cells.join(',')}|${expandable ? (isOpen ? 'o' : 'c') : '-'}|${iconOf(li)}`;
    if (g.dataset.k === want) return;
    g.dataset.k = want;
    g.replaceChildren(
      ...cells.map((c, n) => {
        const i = document.createElement('i');
        i.className = `tl-c tl-${c}`;
        if (n === cells.length - 1 && expandable) {
          const box = document.createElement('b');
          box.className = 'tl-box';
          box.textContent = isOpen ? '−' : '+';
          i.append(box);
        }
        return i;
      }),
    );
    const ico = document.createElement('i');
    ico.className = `tl-ico${isOpen ? ' tl-down' : ''}`;
    ico.dataset.kind = li.dataset.icon || li.dataset.kind || 'other';
    ico.textContent = iconOf(li);
    g.append(ico);
  }

  /** Keep a container's lines drawn while its rows change (added, removed, opened, filtered). */
  function watch(container) {
    if (!container || container.pbLines) return;
    let queued = false;
    const obs = new MutationObserver((list) => {
      // Our own drawing inside a row's lines is not a change of the tree.
      if (list.every((m) => m.target.closest?.('.tl'))) return;
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        obs.disconnect();
        draw(container);
        obs.observe(container, OPTS);
      });
    });
    const OPTS = {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-expanded', 'hidden'],
    };
    obs.observe(container, OPTS);
    container.pbLines = obs;
    container.classList.add('tl-tree');
    draw(container);
  }
  return { watch, draw, ICON };
})();
