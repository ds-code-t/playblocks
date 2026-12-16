// The Live page: events tests send as they happen, read from the server every two seconds.
// A dashboard served as plain files (GitHub Pages) has no live events; the page says so.
const body = document.querySelector('#live tbody');
const note = document.getElementById('live-note');
let since = 0;
const KEEP = 400;

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function what(e) {
  const ev = e.event || {};
  const text = ev.msg || ev.phrase || ev.sentence || ev.name || ev.ref || '';
  return `${ev.type || ''}${ev.status ? ` ${ev.status}` : ''}${text ? `: ${String(text).slice(0, 160)}` : ''}`;
}

async function poll() {
  try {
    const r = await fetch(`live.json?since=${since}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    const got = await r.json();
    since = got.next;
    for (const e of got.entries) {
      const tr = document.createElement('tr');
      if (e.event && (e.event.level === 'error' || e.event.status === 'failed')) tr.className = 'failed';
      tr.append(
        cell(new Date(e.received).toLocaleTimeString()),
        cell(e.from || ''),
        cell(`${e.test || ''}${e.retry ? ` (retry ${e.retry})` : ''}`),
        cell((e.event && e.event.step) || ''),
        cell(what(e)),
      );
      body.prepend(tr);
    }
    while (body.children.length > KEEP) body.lastElementChild.remove();
  } catch {
    note.textContent =
      'No live events here: this dashboard is not served with live reporting (npx playblocks dashboard.serve --live).';
    return;
  }
  setTimeout(poll, 2000);
}
poll();
