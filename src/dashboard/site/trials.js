/* The Trials page (Phase 63): AI agents' field trials of PlayBlocks in this project, oldest first, so
   improvements show over time. Each row links to the trial's own report: dead ends with the exact
   call and reply, every tool's time and size, and what the agent said in its own words. */
window.pbTrials = (() => {
  const { html, render: draw } = window.pbLit;
  const $ = (s) => document.querySelector(s);
  const secs = (ms) => (ms === null || ms === undefined ? '-' : `${(ms / 1000).toFixed(1)} s`);
  let data;

  async function load() {
    try {
      const r = await fetch('trials.json', { cache: 'no-store' });
      data = r.ok ? await r.json() : { trials: [], error: true };
    } catch {
      data = { trials: [], error: true };
    }
  }

  function row(t) {
    return html`<tr data-trial=${t.id}>
      <td>${new Date(t.startedAt).toLocaleString()}</td>
      <td>${t.agent}</td>
      <td>${t.script}</td>
      <td>${t.cold === null ? '-' : t.cold ? 'cold' : html`<b>warm</b>`}</td>
      <td title=${`${t.callsBefore} calls before it`}>${secs(t.msToFirstUseful)}</td>
      <td>${t.calls}${t.personCalls ? html` <span class="muted">(${t.personCalls} as the person)</span>` : ''}</td>
      <td class=${t.errors ? 'bad' : ''}>${t.errors}</td>
      <td class=${t.deadEnds ? 'bad' : ''}>${t.deadEnds}</td>
      <td>${[...t.slow.map((x) => `${x} slow`), ...t.wordy.map((x) => `${x} wordy`)].join(', ')}</td>
      <td>${secs(t.medianRoundTripMs)}</td>
      <td>${t.score ?? '-'}</td>
      <td>${t.page ? html`<a href=${t.page} target="_blank" rel="noopener">report</a>` : ''}</td>
    </tr>`;
  }

  function render() {
    const root = $('#trials-view');
    if (!data) {
      load().then(render);
      return;
    }
    draw(
      html`${
        data.trials.length
          ? html`<table class="trials"><thead><tr><th>started</th><th>agent</th><th>script</th><th>start</th><th>first useful action</th><th>calls</th><th>errors</th><th>dead ends</th><th>flagged tools</th><th>channel round trip</th><th>score</th><th></th></tr></thead>
              <tbody>${data.trials.map(row)}</tbody></table>`
          : html`<p class="muted">No trials yet. <code>playblocks trial init</code> writes the kit into <code>trials/</code>; an agent starts one with <code>playblocks trial start --agent &lt;name&gt;</code>.</p>`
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
