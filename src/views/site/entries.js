/* Entries: things that happened, as a list. One component for every place that lists them: a run's log
 * around the moment (the flip book), the entities a run worked with (the dashboard's run page), and the
 * entities of every run with each use of one (its Entities page). The host gives the rows in the order
 * they stand in; the list narrows them by kind, by words and, where the playhead is in a step, to that
 * step. A click on a row is the host's: the event `pb-entry` holds the row, or the row is a link.
 *
 * A row is { t, kind, text } with, when there is one: `where` it happened (the step; told where the list
 * is not of one step), `st` (its step), `ok: false`, `ptr` (its pointer) and `href`. */
const { LitElement, html, nothing, classMap, repeat } = window.pbLit;

/** How many rows are drawn; the rest is said, and narrowing shows it. */
const MOST = 400;
/** A list this short is read at once: nothing narrows it. */
const SHORT = 8;

const inStep = (r, step) => (r.t >= step.t && r.t <= step.t + step.ms) || r.st === step.st;

class Entries extends LitElement {
  static properties = {
    rows: { attribute: false },
    /** How a row's time is written. */
    time: { attribute: false },
    /** The order the kinds stand in; the one they are first met in unless given. */
    kinds: { attribute: false },
    /** The kinds left out until one asks for them: a list that has some can always be narrowed. */
    quiet: { attribute: false },
    /** The step the playhead is in, and its time: a row after it is still to come. */
    step: { attribute: false },
    now: { type: Number },
    /** What stands beside a row, when anything does. */
    beside: { attribute: false },
    /** The rows' text says their kind already. */
    plain: { type: Boolean },
    /** What is said where there is nothing to list. */
    none: { type: String },
    show: { state: true },
    whole: { state: true },
    find: { state: true },
  };

  constructor() {
    super();
    this.rows = [];
    this.time = (t) => `${t}`;
    this.quiet = [];
    this.none = 'Nothing.';
    this.find = '';
  }

  createRenderRoot() {
    return this;
  }

  /** List these kinds alone, of the whole run. */
  only(kinds) {
    this.show = kinds;
    this.whole = true;
  }

  #shown(kind) {
    return this.show ? this.show.includes(kind) : !this.quiet.includes(kind);
  }

  /** A kind's button: that kind alone, and all of them again; with Ctrl, Shift or Command, in or out. */
  #pick(kind, there, add) {
    const on = there.filter((k) => this.#shown(k));
    const next = !add ? [kind] : on.includes(kind) ? on.filter((k) => k !== kind) : [...on, kind];
    this.show = next.length && !(on.length === 1 && on[0] === kind) ? next : undefined;
  }

  #row(r, told) {
    const inside = html`<i>${this.time(r.t)}</i> ${this.plain ? nothing : html`<em>${r.kind}</em> `}${r.text}${told && r.where ? html` <span class="en-where">${r.where}</span>` : nothing}`;
    const past = this.now === undefined || r.t <= this.now;
    return html`<li class=${classMap({ bad: r.ok === false, past })} data-kind=${r.kind}>
      ${
        r.href
          ? html`<a href=${r.href} title=${r.ptr ?? nothing}>${inside}</a>`
          : html`<button type="button" title=${r.ptr ?? nothing}
              @click=${() => this.dispatchEvent(new CustomEvent('pb-entry', { detail: r, bubbles: true }))}>${inside}</button>`
      }${this.beside?.(r) ?? nothing}</li>`;
  }

  render() {
    const met = new Set(this.rows.map((r) => r.kind));
    const there = (this.kinds ?? [...met]).filter((k) => met.has(k));
    const words = this.find.trim().toLowerCase();
    const fit = this.rows.filter(
      (r) =>
        this.#shown(r.kind) &&
        (!words || `${r.kind} ${r.text} ${r.where ?? ''}`.toLowerCase().includes(words)),
    );
    const whole = this.whole || !this.step;
    const list = whole ? fit : fit.filter((r) => inStep(r, this.step));
    const said = list.length
      ? list.length > MOST && `${list.length - MOST} more: narrow them above.`
      : !this.rows.length
        ? this.none
        : fit.length
          ? `None in this step, ${fit.length} in the whole run.`
          : 'None fits.';
    const tools = this.rows.length > SHORT || this.quiet.length > 0;
    return html`${
      tools && there.length > 1
        ? html`<div class="en-filters">${there.map(
            (k) =>
              html`<button type="button" data-kind=${k} aria-pressed=${String(this.#shown(k))}
                title="Only these; again for all. With Ctrl or Shift: these too, or not"
                @click=${(e) => this.#pick(k, there, e.ctrlKey || e.shiftKey || e.metaKey)}>${k}</button>`,
          )}</div>`
        : nothing
    }${
      tools
        ? html`<div class="en-filters"><input type="search" placeholder="Find" aria-label="Find in the list" .value=${this.find} @input=${(e) => (this.find = e.target.value)}>${
            this.step
              ? html`<label><input type="checkbox" class="en-whole" .checked=${!!this.whole} @change=${(e) => (this.whole = e.target.checked)}> whole run</label>`
              : nothing
          }</div>`
        : nothing
    }<ol class="en-rows">${repeat(
      list.slice(0, MOST),
      (r) => r,
      (r) => this.#row(r, whole),
    )}</ol>
    ${said ? html`<p class="en-none">${said}</p>` : nothing}`;
  }
}

customElements.define('pb-entries', Entries);
