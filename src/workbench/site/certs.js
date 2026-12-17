/* The Certificates page (the open gaps, 2026-12-17): check the chain a site serves (net.chain) and
   trust one of its certificates as the person (net.trust, the person's own click, never an agent's).
   The certificates already trusted for the project come from net.certs. */
(() => {
  const token = new URLSearchParams(location.search).get('t') || (window.PB || {}).token || '';
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  async function call(op, input = {}, opts = {}) {
    const r = await fetch('/invoke', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-pb-token': token },
      body: JSON.stringify({ op, input, opts: { surface: 'gui', ...opts } }),
    });
    const env = await r.json();
    if (!env.ok) throw new Error(env.err.msg);
    return env.items;
  }
  const say = (m) => {
    $('#err').textContent = m || '';
  };
  const day = (iso) => String(iso ?? '').slice(0, 10);
  const name = (dn) => /CN=([^,]+)/.exec(dn ?? '')?.[1] ?? dn ?? '';

  async function loadTrusted() {
    const [s] = await call('net.certs');
    const list = s.trusted ?? [];
    $('#trusted').innerHTML = list.length
      ? list
          .map(
            (t) =>
              `<tr><td>${esc(name(t.subject))}</td><td>${esc(t.host ?? '')}</td><td>${esc(day(t.at))} by ${esc(t.by ?? '')}</td><td><code>${esc(t.fingerprint)}</code></td></tr>`,
          )
          .join('')
      : '<tr><td colspan="4">None yet.</td></tr>';
    $('#use').textContent = s.use ? `Node calls of this project use them with ${s.use}.` : '';
    return list;
  }

  async function check(address) {
    say('');
    $('#check-btn').disabled = true;
    try {
      const [c] = await call('net.chain', { address });
      const trusted = new Set((await loadTrusted()).map((t) => String(t.fingerprint).toUpperCase()));
      $('#chain').hidden = false;
      $('#chain-site').textContent = `${c.host}:${c.port}`;
      $('#chain-verdict').innerHTML = c.trusted
        ? '<span class="ok">this machine trusts it</span>'
        : `<span class="bad">not trusted</span> ${esc(c.why ?? '')}`;
      $('#chain-rows').innerHTML = c.chain
        .map((x) => {
          const fp = String(x.fingerprint);
          const mine = trusted.has(fp.toUpperCase());
          const act = mine
            ? '<span class="ok">trusted here</span>'
            : c.trusted
              ? ''
              : `<button type="button" data-trust="${esc(fp)}" title="Trust this certificate for this project">Trust</button>`;
          return `<tr><td>${esc(name(x.subject))}${x.selfSigned ? ' (self-signed)' : ''}</td><td>${esc(name(x.issuer))}</td><td>${esc(day(x.validFrom))} to ${esc(day(x.validTo))}</td><td><code>${esc(fp)}</code></td><td>${act}</td></tr>`;
        })
        .join('');
      $('#chain').dataset.address = address;
    } catch (e) {
      say(e.message);
    } finally {
      $('#check-btn').disabled = false;
    }
  }

  $('#check').addEventListener('submit', (e) => {
    e.preventDefault();
    check(new FormData(e.target).get('address').trim());
  });
  $('#chain-rows').addEventListener('click', async (e) => {
    const fp = e.target.closest('[data-trust]')?.dataset.trust;
    if (!fp) return;
    e.target.disabled = true;
    try {
      // The person's own click: net.trust refuses any other caller.
      await call(
        'net.trust',
        { address: $('#chain').dataset.address, fingerprint: fp },
        {
          surface: 'gui-human',
          actor: 'person',
        },
      );
      await check($('#chain').dataset.address);
    } catch (err) {
      say(err.message);
      e.target.disabled = false;
    }
  });
  loadTrusted().catch((e) => say(e.message));
})();
