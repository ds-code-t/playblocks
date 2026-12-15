/* Stable data attributes on the dashboard and the ledger (GUI plan 8.9; Dan, 2026-12-14): the same
   tags as the Workbench window (data-pb, data-pb-id, data-pb-label, data-pb-value), so an agent that
   snapshots one of these pages (session start <url>, then snap) reads it by its parts. Stamped on load
   and when the page changes, at most once per animation frame; nothing the person sees changes. */
(() => {
  const clip = (s, n = 60) => {
    const t = String(s ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    return t.length > n ? `${t.slice(0, n - 1)}…` : t;
  };
  const tag = (el, kind, a = {}) => {
    el.setAttribute('data-pb', kind);
    for (const [k, v] of Object.entries(a))
      if (v !== undefined && v !== '') el.setAttribute(`data-pb-${k}`, String(v));
  };
  function stamp() {
    for (const el of document.querySelectorAll('header, main, nav, section[id], dialog[open]'))
      tag(el, el.tagName.toLowerCase(), { id: el.id || undefined });
    for (const t of document.querySelectorAll('table')) {
      tag(t, 'table', { id: t.id || undefined });
      for (const [k, tr] of [...t.querySelectorAll('tbody tr')].entries())
        tag(tr, 'row', {
          id: tr.dataset.id ?? tr.dataset.name ?? `${t.id || 'table'}/${k}`,
          label: clip(tr.cells?.[1]?.textContent ?? tr.textContent),
          selected: tr.querySelector('input[type=checkbox]:checked') ? 'true' : undefined,
        });
    }
    for (const b of document.querySelectorAll('button, a[href]'))
      tag(b, 'control', { id: b.id || undefined, label: clip(b.textContent || b.title) });
    for (const i of document.querySelectorAll('input, select, textarea'))
      tag(i, 'input', {
        id: i.id || i.name || undefined,
        value: clip(i.type === 'checkbox' ? String(i.checked) : i.value),
      });
  }
  let pending = false;
  const later = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      stamp();
    });
  };
  new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('input', later, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', stamp);
  else stamp();
})();
