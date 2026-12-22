/* The Entities page: the business entities the tests worked with (account=ACC-1, order=77), the most
   often failing first; and one entity with every use of it (each opens that run's flip book there), the
   tests and runs that used it, the entities that appeared with it, the service calls around it and the
   errors of its runs. Its lists are the Entries view, and what it asks of the index is asked in one
   file, the operation `entities`' own (src/dashboard/entities.ts). */
import { entityLinks, entityList, entityUses } from './lib/dashboard/entities.js';
import { entityText } from './lib/records/moments.js';
import './lib/views/entries.js';

const { html, nothing, render: draw } = window.pbLit;

const when = (ms) => (ms ? new Date(ms).toLocaleString() : '');
const many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

/**
 * The page, in its place on the dashboard. `ask` is one question of the index; `flipBook` gives the
 * address of a run's flip book at a use, `showRun` and `showTest` open the list there.
 */
export function entitiesPage({ root, ask, flipBook, showRun, showTest }) {
  let of; // the entity shown: { kind, id }
  let all; // every entity, asked once for each index

  const open = (entity) => (e) => {
    e?.preventDefault();
    of = entity;
    render();
  };

  /** Every entity: a row for each, last seen and how its runs ended. */
  const everyEntity = () =>
    entityList(ask, { max: Number.POSITIVE_INFINITY }).map((r) => ({
      t: Date.parse(r.lastSeen),
      kind: r.kind,
      text: entityText(r),
      where: `${many(r.runs, 'run')}, ${r.failed} failed, ${many(r.tests, 'test')}`,
      ...(r.failed ? { ok: false } : {}),
      entity: { kind: r.kind, id: r.id },
    }));

  /** Every use of one entity, the latest first: in which test and step, and what for. */
  const usesOf = (entity) =>
    entityUses(ask, entity)
      .reverse()
      .map((u) => ({
        t: u.at,
        kind: u.use,
        text: u.title,
        where: u.step,
        ...(u.ok ? {} : { ok: false }),
        href: flipBook(u),
      }));

  function card(l) {
    return html`<article class="entity" data-entity-card=${l.entity}>
      <p><a href="#" @click=${open(undefined)}>← all entities</a></p>
      <h2>${l.entity}</h2>
      <p>${l.summary}.</p>
      <p class="history">${l.runs.map(
        (r) =>
          html`<a href="#" class=${`dot ${r.status === 'passed' ? 'ok' : r.status === 'skipped' ? '' : 'bad'}`} title=${`${r.at}: ${r.title} ${r.status}`} @click=${(
            e,
          ) => {
            e.preventDefault();
            showRun(r.id);
          }}></a>`,
      )}</p>
      <h3>Where it was used</h3>
      <pb-entries .rows=${usesOf(of)} .time=${when}></pb-entries>
      <h3>Tests</h3>
      <ul>${l.tests.map(
        (t) =>
          html`<li><a href="#" data-test=${t.title} @click=${(e) => {
            e.preventDefault();
            showTest(t.title);
          }}>${t.title}</a> <span class=${t.failed ? 'bad' : 'muted'}>${t.failed} of ${t.runs} failed</span></li>`,
      )}</ul>
      <h3>Linked entities</h3>
      ${
        l.linked.length
          ? html`<p class="linked">${l.linked.map((x) => html`<a href="#" class="chip" data-open-entity=${entityText(x)} @click=${open(x)}>${entityText(x)} <span class="muted">${x.together}×</span></a> `)}</p>`
          : html`<p class="muted">No other entity appeared in the same runs.</p>`
      }
      ${l.calls.length ? html`<h3>Service calls in those runs</h3><ul>${l.calls.map((c) => html`<li>${c.name} <span class=${c.failed ? 'bad' : 'muted'}>${many(c.calls, 'call')}${c.failed ? `, ${c.failed} failed` : ''}</span></li>`)}</ul>` : nothing}
      ${l.errors.length ? html`<h3>Errors</h3><ul>${l.errors.map((x) => html`<li><span class="muted">${x.scope}</span> ${x.msg} <span class="muted">(${x.times}×)</span></li>`)}</ul>` : nothing}
    </article>`;
  }

  function render() {
    const links = of && entityLinks(ask, of);
    if (!links) of = undefined;
    all ??= everyEntity();
    // The list stays as it was narrowed while one of its entities is open.
    draw(
      html`<div class="entities" ?hidden=${!!links}>${
        all.length
          ? html`<pb-entries plain .rows=${all} .time=${when} @pb-entry=${(e) => open(e.detail.entity)()}></pb-entries>`
          : html`<p class="muted">No entities yet. A test names what it works with: <code>entity('account', 'ACC-1')</code>, or a step that tracks one.</p>`
      }</div>${links ? card(links) : nothing}`,
      root,
    );
  }

  return {
    render,
    /** The index was loaded again: what was asked of it is asked anew. */
    renew() {
      all = undefined;
    },
  };
}
