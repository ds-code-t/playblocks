/* The values a paused test holds, as one tree: a branch for each place that holds some (what stands around the
   step that waits, the test, the run), a branch for each key of a run with how it went, and for each value
   its box, when and from where it was saved, and its earlier saves folded behind it. A masked value and one
   that is only read there are never edited. An edit goes back with the place it stands in. */
window.pbValueTree = (() => {
  const { html, render } = window.pbLit;
  /** What is typed in a box: a value as JSON writes it, else the text it is. */
  const typed = (t) => {
    try {
      return JSON.parse(t);
    } catch {
      return t;
    }
  };
  /** A value as its box shows it: a text as it is, but in quotes where it would be read as something else (`"90210"`). */
  const text = (v) => (typeof v === 'string' && typed(v) === v ? v : JSON.stringify(v));
  const clock = (at) => {
    const d = new Date(at);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour12: false });
  };
  /** When and from where a value was saved. */
  const whence = (s) =>
    [clock(s.at), s.from && `from ${s.from}`, s.writer && `by ${s.writer}`].filter(Boolean).join(' ');
  /** How the run of a key went: what is told of it. */
  const went = ({ $status, $runs, $took } = {}) =>
    [$status, $runs > 1 ? `${$runs} runs` : '', typeof $took === 'number' ? `${$took} ms` : '']
      .filter(Boolean)
      .join(' · ');

  /** What a step reads by a name, where that is not what stands here. */
  const readsAnother = (n, covered) => `{{${n.key}}} reads another there: that of ${covered}`;

  /** One value, or a key with what it holds; `covered`: the nearer place that has the name it is read by. */
  const node = (n, place, covered = n.covered) => {
    const said = n.covered ? html` <span class="muted">(not the one the step reads)</span>` : '';
    if (n.values)
      return html`<details class="vt-key" open data-key=${n.key}><summary title=${covered ? readsAnother(n, covered) : ''}>${n.name}
        <span class="muted">${went(n.told)}</span>${said}</summary>${n.values.map((x) => node(x, place, covered))}</details>`;
    const last = n.saves.at(-1) ?? {};
    const before = n.saves.slice(0, -1).reverse();
    return html`<div class="vt-value" data-key=${n.key}><label><span class="vt-name" title=${covered ? readsAnother(n, covered) : `{{${n.key}}}`}>${n.name}</span>
        <input .value=${text(n.value)} ?disabled=${!!n.masked || !!place.locked || place.in === 'run'}
          data-key=${n.key} data-in=${place.in} @input=${(e) => e.target.classList.add('pb-edited')}></label>
      <span class="muted">${whence(last)}</span>${said}
      ${
        before.length
          ? html`<details class="vt-saves"><summary>${before.length + (n.earlier ?? 0)} before</summary><ol>${before.map(
              (s) => html`<li><code>${text(s.value)}</code> <span class="muted">${whence(s)}</span></li>`,
            )}</ol></details>`
          : ''
      }</div>`;
  };

  /** Draw the places a paused test holds values in. */
  const show = (host, places) =>
    render(
      html`${places.map(
        (p) =>
          html`<details class="vt-place" open data-in=${p.in}><summary>${p.title}${
            p.unread
              ? html` <span class="muted">(the step does not read it: its flow runs in isolation)</span>`
              : ''
          }</summary>${p.values.map((n) => node(n, p))}</details>`,
      )}`,
      host,
    );
  /** The values changed in it, each in its place, as `pause.resume` takes them. */
  const edits = (host) =>
    [...host.querySelectorAll('input.pb-edited')].map((i) => ({
      key: i.dataset.key,
      value: typed(i.value),
      in: i.dataset.in,
    }));
  return { show, edits };
})();
