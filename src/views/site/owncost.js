/* What PlayBlocks' own work cost, drawn: `pb-own-cost` is one run in a line that opens its steps, the
 * costliest first; `pb-own-trend` is the launches over time, one line for each way of keeping (the
 * density) and machine, since both change the numbers, with a mark where PlayBlocks' version changes.
 * The numbers and their words are the program's (`src/own/cost.ts`); the host hands the rows in. */
import { heapText, partsText, runCostText, sizeText, timeText } from '../own/cost.js';

const { LitElement, html, nothing, svg, styleMap } = window.pbLit;

class OwnCost extends LitElement {
  static properties = {
    /** The run's cost: { own, took, calls, kept, heap }. */
    cost: { attribute: false },
    /** Its steps: { st, title, took, ms, parts, calls }. */
    steps: { attribute: false },
    /** Where a step is looked at, by its number, if anywhere. */
    stepUrl: { attribute: false },
  };

  createRenderRoot() {
    return this;
  }

  render() {
    if (!this.cost) return nothing;
    const steps = [...(this.steps ?? [])].sort((a, b) => b.ms - a.ms || a.st - b.st);
    const name = (s) =>
      this.stepUrl ? html`<a href=${this.stepUrl(s.st)}>${s.st}. ${s.title}</a>` : `${s.st}. ${s.title}`;
    return html`<details class="own-cost"><summary>PlayBlocks' own: ${runCostText(this.cost)}</summary>
      ${
        steps.length
          ? html`<table><thead><tr><th>Step</th><th>Took</th><th>Own</th><th>Largest parts, ms</th><th>Calls</th></tr></thead>
              <tbody>${steps.map((s) => html`<tr data-st=${s.st}><td>${name(s)}</td><td>${timeText(s.took)}</td><td>${timeText(s.ms)}</td><td>${partsText(s)}</td><td>${s.calls}</td></tr>`)}</tbody></table>`
          : html`<p class="own-none">No step of this run ran a phrase.</p>`
      }
    </details>`;
  }
}

/** The charts, one for each number: its own scale each, never two on one. */
const CHARTS = [
  {
    key: 'phrase',
    title: "PlayBlocks' own work in a phrase",
    about: 'the middle one of each launch',
    text: timeText,
  },
  {
    key: 'kept',
    title: 'Pages and pictures kept for a test',
    about: 'the middle one of each launch',
    text: sizeText,
  },
  {
    key: 'heap',
    title: 'Memory left after a full collection',
    about: 'the lowest of each launch',
    text: (bytes) => heapText([bytes]),
  },
];
/** Lines with a colour of their own; the ones past them share one, and are told apart by the readout and the table. */
const COLOURED = 3;
/** The newest launches drawn. */
const MOST = 60;
const HEIGHT = 120;
const PAD = { left: 64, right: 16, top: 20, bottom: 6 };

/** The first round number at or above one. */
function roundUp(n) {
  const unit = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 10].map((x) => x * unit).find((x) => x >= n * 0.999);
}

/** Rows as the charts take them: the launches in time, the lines, and where the version changes. */
function trendOf(rows) {
  const launches = [];
  const at = new Map();
  for (const r of [...rows].sort((a, b) => String(a.started_at).localeCompare(String(b.started_at)))) {
    let l = at.get(r.launch);
    if (!l) {
      at.set(
        r.launch,
        (l = { launch: r.launch, started: r.started_at, version: r.version, rows: new Map() }),
      );
      launches.push(l);
    }
    l.rows.set(JSON.stringify([r.timeline, r.machine]), r);
  }
  const shown = launches.slice(-MOST);
  // A line keeps its colour whichever launches are shown: its place is among all there are.
  const keys = [...new Set(launches.flatMap((l) => [...l.rows.keys()]))].sort();
  const said = keys.map((k) => JSON.parse(k));
  const oneMachine = new Set(said.map(([, m]) => m)).size < 2;
  const lines = keys.flatMap((key, i) =>
    shown.some((l) => l.rows.has(key))
      ? [
          {
            key,
            name: [
              said[i][0] ?? 'no density told',
              oneMachine ? '' : `on ${said[i][1] ?? 'an unnamed machine'}`,
            ]
              .filter(Boolean)
              .join(' '),
            n: i < COLOURED ? i + 1 : 0,
          },
        ]
      : [],
  );
  let last;
  const versions = [];
  shown.forEach((l, i) => {
    if (l.version && last && l.version !== last) versions.push({ i, version: l.version });
    last = l.version ?? last;
  });
  return { launches: shown, lines, versions, older: launches.length - shown.length };
}

class OwnTrend extends LitElement {
  static properties = {
    /** One row for each launch, density and machine: { launch, started_at, version, timeline, machine, tests, phrases, phrase, kept, heap }. */
    rows: { attribute: false },
    at: { state: true },
    width: { state: true },
  };

  #sizes = new ResizeObserver(([e]) => {
    this.width = Math.round(e.contentRect.width);
  });

  constructor() {
    super();
    this.width = 0;
  }

  createRenderRoot() {
    return this;
  }

  connectedCallback() {
    super.connectedCallback();
    this.#sizes.observe(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#sizes.disconnect();
  }

  #x(i, n) {
    const w = Math.max(80, this.width - PAD.left - PAD.right);
    return PAD.left + (n < 2 ? w / 2 : (i * w) / (n - 1));
  }

  /** The launch nearest to the pointer; the arrow keys go from one to the next. */
  #near(e, n) {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(this.#x(i, n) - x) < Math.abs(this.#x(best, n) - x)) best = i;
    this.at = best;
  }

  #key(e, n) {
    const to = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!to) return;
    e.preventDefault();
    this.at = Math.min(n - 1, Math.max(0, (this.at ?? n) + to));
  }

  #chart(c, { launches, lines, versions }, first) {
    const n = launches.length;
    const value = (l, key) => l.rows.get(key)?.[c.key] ?? undefined;
    const all = launches.flatMap((l) => lines.map((s) => value(l, s.key))).filter((v) => v !== undefined);
    if (!all.length) return nothing;
    const top = roundUp(Math.max(1, ...all));
    const y = (v) => PAD.top + (HEIGHT - PAD.top - PAD.bottom) * (1 - v / top);
    const right = this.width - PAD.right;
    return html`<figure class="own-chart" data-chart=${c.key}>
      <figcaption><b>${c.title}</b> <span>${c.about}</span></figcaption>
      <svg width=${this.width} height=${HEIGHT} tabindex="0" role="img"
        aria-label=${`${c.title}, ${c.about}, over ${n} launches. The table below has every number.`}
        @pointermove=${(e) => this.#near(e, n)} @pointerleave=${() => (this.at = undefined)}
        @focus=${() => (this.at ??= n - 1)} @blur=${() => (this.at = undefined)} @keydown=${(e) => this.#key(e, n)}>
        ${[0, top / 2, top].map(
          (v) => svg`<line class="own-grid" x1=${PAD.left} x2=${right} y1=${y(v)} y2=${y(v)}></line>
            <text class="own-tick" x=${PAD.left - 8} y=${y(v) + 4} text-anchor="end">${v ? c.text(v) : '0'}</text>`,
        )}
        ${versions.map(({ i, version }) => {
          const x = this.#x(i, n);
          return svg`<line class="own-version" x1=${x} x2=${x} y1=${PAD.top} y2=${HEIGHT - PAD.bottom}></line>
            ${first ? svg`<text class="own-tick" x=${x} y="12" text-anchor=${x > right - 60 ? 'end' : 'middle'}>${version}</text>` : nothing}`;
        })}
        ${this.at === undefined ? nothing : svg`<line class="own-at" x1=${this.#x(this.at, n)} x2=${this.#x(this.at, n)} y1=${PAD.top} y2=${HEIGHT - PAD.bottom}></line>`}
        ${lines.map((s) => {
          const points = launches.flatMap((l, i) => {
            const v = value(l, s.key);
            return v === undefined ? [] : [[this.#x(i, n), y(v), i]];
          });
          return svg`<g class=${`own-line own-s${s.n}`} data-line=${s.name}>
            <polyline points=${points.map(([x, v]) => `${x},${v}`).join(' ')}></polyline>
            ${points.map(([x, v, i]) => (points.length < 25 || i === this.at || i === points.at(-1)[2] ? svg`<circle cx=${x} cy=${v} r=${i === this.at ? 5 : 4}></circle>` : nothing))}
          </g>`;
        })}
      </svg></figure>`;
  }

  /** What a launch's numbers are, for every line that has one there. */
  #readout({ launches, lines }) {
    const l = launches[this.at];
    if (!l) return nothing;
    const x = this.#x(this.at, launches.length);
    return html`<div class="own-readout" role="status" style=${styleMap(x > this.width / 2 ? { right: `${this.width - x + 12}px` } : { left: `${x + 12}px` })}>
      <div class="own-when">${new Date(l.started).toLocaleString()}${l.version ? ` · PlayBlocks ${l.version}` : ''}</div>
      ${lines.map((s) => {
        const r = l.rows.get(s.key);
        return r
          ? html`<div class="own-said"><i class=${`own-key own-s${s.n}`}></i>
              ${CHARTS.map((c) => (r[c.key] == null ? nothing : html`<b>${c.text(r[c.key])}</b>`))}
              <span>${s.name}, ${r.tests} test${r.tests === 1 ? '' : 's'}</span></div>`
          : nothing;
      })}</div>`;
  }

  render() {
    if (!this.rows?.length)
      return html`<p class="own-none">No run here says what PlayBlocks' own work cost it yet.</p>`;
    const t = trendOf(this.rows);
    return html`${
      t.lines.length > 1
        ? html`<ul class="own-legend">${t.lines.map((s) => html`<li><i class=${`own-key own-s${s.n}`}></i>${s.name}</li>`)}</ul>`
        : html`<p class="own-legend">${t.lines[0].name}</p>`
    }
    <div class="own-charts">${this.width ? CHARTS.map((c, i) => this.#chart(c, t, i === 0)) : nothing}${this.#readout(t)}</div>
    ${t.older ? html`<p class="own-none">The newest ${MOST} launches; ${t.older} older ones are not drawn.</p>` : nothing}
    <details class="own-table"><summary>Every number</summary>
      <table><thead><tr><th>Launch</th><th>PlayBlocks</th><th>Kept as, where</th><th>Tests</th><th>Phrases</th>${CHARTS.map((c) => html`<th>${c.title}</th>`)}</tr></thead>
      <tbody>${t.launches
        .flatMap((l) => [...l.rows].map(([key, r]) => ({ l, r, s: t.lines.find((x) => x.key === key) })))
        .reverse()
        .map(
          ({ l, r, s }) =>
            html`<tr><td title=${l.launch}>${new Date(l.started).toLocaleString()}</td><td>${l.version ?? ''}</td><td>${s.name}</td><td>${r.tests}</td><td>${r.phrases}</td>${CHARTS.map((c) => html`<td>${r[c.key] == null ? '' : c.text(r[c.key])}</td>`)}</tr>`,
        )}</tbody></table></details>`;
  }
}

customElements.define('pb-own-cost', OwnCost);
customElements.define('pb-own-trend', OwnTrend);
