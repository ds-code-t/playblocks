/* In-place choices and small forms: confirmations are not popups; the choice and the warning show
   inside the definition, the profile panel or the tab. A bar is drawn inside the given host, never over
   the page: nothing else is blocked while it waits, the first (safe) button has the focus, Esc cancels,
   and a second bar in the same host replaces the first (the earlier one answers "cancel"). */
(() => {
  const open = new WeakMap();
  function bar(host, title, text) {
    open.get(host)?.('cancel');
    const el = document.createElement('div');
    el.className = 'inline-bar';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', title);
    const h = document.createElement('strong');
    h.textContent = title;
    el.append(h);
    if (text) {
      const p = document.createElement('p');
      p.textContent = text;
      el.append(p);
    }
    host.prepend(el);
    return el;
  }
  function settle(host, el, resolve) {
    const done = (v) => {
      if (open.get(host) === done) open.delete(host);
      el.remove();
      resolve(v);
    };
    open.set(host, done);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done('cancel');
      }
    });
    return done;
  }
  /** A choice: buttons [value, label, className?]; resolves with the value, or 'cancel'. */
  function choose(host, title, text, buttons) {
    return new Promise((resolve) => {
      const el = bar(host, title, text);
      const done = settle(host, el, resolve);
      const menu = document.createElement('div');
      menu.className = 'inline-actions';
      for (const [value, label, cls] of buttons) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.dataset.choice = value;
        if (cls) b.className = cls;
        b.addEventListener('click', () => done(value));
        menu.append(b);
      }
      el.append(menu);
      menu.querySelector('button')?.focus();
    });
  }
  /** A small form: fields [{ name, label, value?, placeholder?, title?, options? }]; resolves with the values, or null. */
  function form(host, title, fields, submit = 'OK') {
    return new Promise((resolve) => {
      const el = bar(host, title, '');
      const done = settle(host, el, (v) => resolve(v === 'cancel' ? null : v));
      const f = document.createElement('form');
      for (const x of fields) {
        const l = document.createElement('label');
        l.textContent = `${x.label} `;
        // What the field is, on hover.
        if (x.title) l.title = x.title;
        // A field with options is a choice: [value, label] pairs.
        const i = document.createElement(x.options ? 'select' : 'input');
        i.name = x.name;
        for (const [v, t] of x.options ?? []) i.append(new Option(t, v));
        i.value = x.value ?? (x.options ? x.options[0]?.[0] : '') ?? '';
        if (x.placeholder) i.placeholder = x.placeholder;
        l.append(i);
        f.append(l);
      }
      const ok = document.createElement('button');
      ok.type = 'submit';
      ok.textContent = submit;
      const no = document.createElement('button');
      no.type = 'button';
      no.textContent = 'Cancel';
      no.addEventListener('click', () => done('cancel'));
      f.append(ok, no);
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        done(Object.fromEntries(fields.map((x) => [x.name, f.elements[x.name].value])));
      });
      el.append(f);
      f.querySelector('input, select')?.focus();
    });
  }
  /**
   * A small right-click menu at the pointer: items are [label, action] (a falsy item is skipped).
   * It closes on a pick, a click outside it or Escape.
   */
  let shown = null;
  const shut = () => {
    shown?.remove();
    shown = null;
  };
  let wired = false;
  function menu(e, items) {
    e.preventDefault();
    shut();
    if (!wired) {
      wired = true;
      document.addEventListener('pointerdown', (ev) => shown && !shown.contains(ev.target) && shut());
      document.addEventListener('keydown', (ev) => ev.key === 'Escape' && shut());
    }
    shown = document.createElement('div');
    shown.className = 'dv-menu';
    shown.setAttribute('role', 'menu');
    for (const it of items.filter(Boolean)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.textContent = it[0];
      b.addEventListener('click', () => {
        shut();
        Promise.resolve()
          .then(it[1])
          .catch((err) => window.pbApp?.status(err.message, true));
      });
      shown.append(b);
    }
    document.body.append(shown);
    const r = shown.getBoundingClientRect();
    shown.style.left = `${Math.max(4, Math.min(e.clientX, innerWidth - r.width - 4))}px`;
    shown.style.top = `${Math.max(4, Math.min(e.clientY, innerHeight - r.height - 4))}px`;
    shown.querySelector('button')?.focus();
    return shown;
  }
  window.pbInline = { choose, form, menu };
})();
