/* The Services page (Phase 59): the services the tests depend on (data/services.yaml), the tests
   that use each, when its health check last passed and failed, its history, and servers seen in
   runs but not listed. Rerun checks a service now, where the dashboard is live (served by the
   Workbench or the hub); a dashboard published as static pages shows the same page without it. */
window.pbServices = (() => {
  const { html, render: draw } = window.pbLit;
  const $ = (s) => document.querySelector(s);
  const live = location.pathname.startsWith('/dashboard/');
  const when = (iso) => (iso ? new Date(iso).toLocaleString() : 'never');
  let data;
  const checks = {};

  async function load() {
    try {
      const r = await fetch('services.json', { cache: 'no-store' });
      data = r.ok ? await r.json() : { services: [], unlisted: [], error: true };
    } catch {
      data = { services: [], unlisted: [], error: true };
    }
  }

  async function rerun(name) {
    checks[name] = { running: true };
    render();
    try {
      const r = await fetch('/invoke', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ op: 'services.check', input: { name: [name] } }),
      });
      const env = await r.json();
      checks[name] = env.ok ? env.items[0] : { error: env.err?.msg ?? 'failed' };
    } catch (e) {
      checks[name] = { error: e.message };
    }
    render();
  }

  function service(s) {
    const c = checks[s.name];
    const last = s.history[0];
    return html`<article class="service" data-service=${s.name}>
      <h3><span class=${`dot ${last ? (last.status === 'up' ? 'ok' : 'bad') : ''}`}></span> ${s.name}
        ${live ? html`<button type="button" data-rerun=${s.name} ?disabled=${c?.running} @click=${() => rerun(s.name)}>Rerun</button>` : ''}</h3>
      <p class="muted">${s.address ?? ''}${s.calls?.length ? ` · calls: ${s.calls.join(', ')}` : ''}${s.notes ? ` · ${s.notes}` : ''}</p>
      ${
        c && !c.running
          ? html`<p class=${c.ok ? 'ok' : 'bad'} data-check-result>${c.error ? `Check failed: ${c.error}` : `${c.ok ? 'Up' : 'Down'} now (${c.ms} ms): ${c.checks.map((x) => `${x.what} ${x.ok ? 'ok' : `failed${x.status ? ` (${x.status})` : ''}${x.error ? `: ${x.error}` : ''}`}`).join('; ')}`}</p>`
          : ''
      }
      <p>Last passed: ${when(s.lastPassed)} · last failed: ${when(s.lastFailed)}</p>
      ${s.history.length ? html`<p class="history">${s.history.map((h) => html`<span class=${`dot ${h.status === 'up' ? 'ok' : 'bad'}`} title=${`${when(h.at)}: ${h.status}${h.ms ? `, ${h.ms} ms` : ''} (${h.test})`}></span>`)}</p>` : html`<p class="muted">No health check results yet (run the health test).</p>`}
      ${s.tests.length ? html`<details><summary>${s.tests.length} test${s.tests.length === 1 ? '' : 's'} use it</summary><ul>${s.tests.map((t) => html`<li>${t}</li>`)}</ul></details>` : ''}
    </article>`;
  }

  function render() {
    const root = $('#services-view');
    if (!data) {
      load().then(render);
      return;
    }
    draw(
      html`${
        data.error
          ? html`<p class="bad">The services list could not be read (${data.file ?? 'data/services.yaml'}).</p>`
          : data.services.length
            ? ''
            : html`<p class="muted">No services listed yet. <code>playblocks services harvest --write</code> fills ${data.file ?? 'data/services.yaml'} from the service calls and the servers the tests talked to; <code>playblocks services init</code> also writes the standard health test.</p>`
      }
      ${data.services.map(service)}
      ${
        data.unlisted?.length
          ? html`<section class="unlisted"><h3>Seen, not listed</h3><p class="muted">Servers the tests talked to that ${data.file ?? 'data/services.yaml'} doesn't list.</p><ul>${data.unlisted.map((u) => html`<li data-unlisted=${u.address}>${u.address} <span class="muted">(${u.tests} test${u.tests === 1 ? '' : 's'})</span></li>`)}</ul></section>`
          : ''
      }`,
      root,
    );
  }

  return {
    render: async () => {
      await load();
      render();
    },
  };
})();
