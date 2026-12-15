/* In-place choices and small forms (Dan, Q27, held 2026-12-14 and locked 4:44 PM: confirmations are
   not popups; the choice and the warning show inside the definition, the Inspector or the tab). A bar
   is drawn inside the given host, never over the page: nothing else is blocked while it waits, the
   first (safe) button has the focus, Esc cancels, and a second bar in the same host replaces the first
   (the earlier one answers "cancel"). */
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
  /** A small form: fields [{ name, label, value?, placeholder? }]; resolves with the values, or null. */
  function form(host, title, fields, submit = 'OK') {
    return new Promise((resolve) => {
      const el = bar(host, title, '');
      const done = settle(host, el, (v) => resolve(v === 'cancel' ? null : v));
      const f = document.createElement('form');
      for (const x of fields) {
        const l = document.createElement('label');
        l.textContent = `${x.label} `;
        const i = document.createElement('input');
        i.name = x.name;
        i.value = x.value ?? '';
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
      f.querySelector('input')?.focus();
    });
  }
  window.pbInline = { choose, form };
})();
