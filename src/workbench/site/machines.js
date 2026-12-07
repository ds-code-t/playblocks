/* The Machines page (Dan, 2026-12-06, design part 7): its own simple page, not Blockly. A list of
   machines with plus and minus; each row shows status, failure stats and settings, with pause,
   resume, bench and put back. Every action is a registry operation over POST /invoke. */
(() => {
  const token = new URLSearchParams(location.search).get('t') || (window.PB || {}).token || '';
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  async function call(op, input = {}) {
    const r = await fetch('/invoke', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-pb-token': token },
      body: JSON.stringify({ op, input, opts: { surface: 'gui' } }),
    });
    const env = await r.json();
    if (!env.ok) throw new Error(env.err.msg);
    return env.items;
  }
  const say = (m) => {
    $('#err').textContent = m || '';
  };
  function stateOf(m) {
    if (m.off) return ['down', 'switched off'];
    if (m.benched) return ['benched', `benched: ${m.benched.reason}`];
    const st = m.status || {};
    if (m.pausedHere || st.paused) {
      const p = st.paused || m.pausedHere;
      return ['paused', `paused ${p.where === 'local' ? 'on the machine' : 'centrally'}: ${p.reason}`];
    }
    if (st.benched) return ['benched', `benched: ${st.benched.reason}`];
    if (m.reachable === false) return ['down', `not reachable: ${m.why || ''}`];
    return ['ok', 'in rotation'];
  }
  function row(m) {
    const [cls, words] = stateOf(m);
    const q = (m.status && m.status.queue) || {};
    const lease = q.lease
      ? `desktop: run ${esc(q.lease.run)} of ${esc(q.lease.user)} from ${esc(q.lease.initiator)}`
      : 'desktop free';
    const s = m.stats || { tests: 0, failed: 0, problems: {} };
    const problems = Object.entries(s.problems || {})
      .map(([k, v]) => `${esc(k)} ${v}`)
      .join(', ');
    const facts = m.facts
      ? `${esc(m.facts.os?.label)} · ${esc(m.facts.ip)} · PlayBlocks ${esc(m.playblocks)}`
      : '';
    const pausedNow = cls === 'paused';
    const benchedNow = cls === 'benched';
    return `<tr data-name="${esc(m.name)}">
      <td><strong>${esc(m.name)}</strong><br><small>${esc(m.address || '')}${m.port ? `:${m.port}` : ''}${m.relay ? ` via ${esc(m.relay)}` : ''}</small><br><small>${facts}</small></td>
      <td class="state ${cls}">${esc(words)}</td>
      <td>${q.slots ? `${q.inUse} of ${q.slots} slots, ${q.waiting} waiting` : ''}<br><small>${m.reachable ? lease : ''}</small></td>
      <td>${s.tests} tests, ${s.failed} failed<br><small>${problems ? `machine problems: ${problems}` : 'no machine problems'}${m.streak ? `; ${m.streak} in a row` : ''}</small></td>
      <td><small>tags: ${esc((m.tags || []).join(', ') || 'none')}; minimum ${esc(m.min ?? 1)}${m.notes ? `; ${esc(m.notes)}` : ''}</small></td>
      <td>
        ${pausedNow ? '<button data-op="resume">Resume</button>' : '<button data-op="pause">Pause</button>'}
        ${benchedNow ? '<button data-op="unbench">Put back</button>' : '<button data-op="bench">Bench</button>'}
        <button data-op="watch" title="View only, when this machine allows it; logged and announced on it; not masked">Watch screen</button>
        <button data-op="remove" title="Remove from the list">−</button>
      </td></tr>`;
  }
  async function load() {
    say('');
    try {
      const list = await call('machines.list');
      $('#rows').innerHTML = list.length
        ? list.map(row).join('')
        : '<tr><td colspan="6">No machines yet: add one below.</td></tr>';
    } catch (e) {
      say(e.message);
    }
  }
  $('#rows').addEventListener('click', async (ev) => {
    const b = ev.target.closest('button[data-op]');
    if (!b) return;
    const name = b.closest('tr').dataset.name;
    const op = b.dataset.op;
    if (op === 'watch') return watch(name);
    b.disabled = true;
    try {
      if (op === 'remove') await call('machines.remove', { name });
      else
        await call(`machines.${op}`, {
          name,
          ...(op === 'pause' || op === 'bench'
            ? { reason: `${op === 'pause' ? 'paused' : 'benched'} on the Machines page` }
            : {}),
        });
      await load();
    } catch (e) {
      say(e.message);
      b.disabled = false;
    }
  });
  $('#add').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const input = {};
    for (const [k, v] of f.entries())
      if (String(v).trim()) input[k] = k === 'port' || k === 'min' ? Number(v) : String(v).trim();
    try {
      await call('machines.add', input);
      ev.target.reset();
      await load();
    } catch (e) {
      say(e.message);
    }
  });
  // Screen sharing for troubleshooting (Dan, 2026-12-06 21:00, batch 4, G102): view only, one
  // frame a second, ended by Stop, by closing, or by the machine's time limit.
  let watching;
  async function watch(name) {
    stopWatch();
    const box = $('#screen');
    box.hidden = false;
    $('#screen-name').textContent = name;
    watching = { name, on: true };
    const me = watching;
    while (me.on) {
      try {
        const [f] = await call('machines.screen', { machine: name });
        if (!me.on) break;
        $('#screen-pic').src = `data:image/png;base64,${f.png}`;
        $('#screen-at').textContent = new Date(f.at).toLocaleTimeString();
      } catch (e) {
        say(e.message);
        break;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  function stopWatch() {
    if (!watching) return;
    watching.on = false;
    call('machines.screen', { machine: watching.name, stop: true }).catch(() => undefined);
    watching = undefined;
    $('#screen').hidden = true;
  }
  $('#screen-stop').addEventListener('click', stopWatch);
  addEventListener('pagehide', stopWatch);
  load();
})();
