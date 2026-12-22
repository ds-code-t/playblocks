/* The flip book: a run, moment by moment. One component for every place a run is looked at: the
 * dashboard's page, the Workbench's tab (with Pick on, where an element picked becomes a step) and a
 * failure opened at its moment. It holds the playhead, the picture or the drawn copy of the page, the
 * marks over them, the log around the moment and, when asked, another run beside it, its playhead
 * linked by step. It shows what was in force at the playhead's time, never something later, and says
 * when each thing was taken. Nothing of a run is changed by looking at it.
 *
 * What a pick does is the host's to say: the component gives `fb-pick` with the element and the place
 * the step stands in, and shows the `picked` and `scope` it is handed back. */
import { ENTRY_GROUPS, momentAt, pictureOfStep } from '../records/moments.js';
import './entries.js';
import { detailsOf, elementAt, pageMarks, pictureMarks, stepsOnPage } from './marks.js';

const { LitElement, html, nothing, classMap, styleMap } = window.pbLit;

const NO_HUB =
  'This page is drawn where a hub answers: open the run in the Workbench or in a local dashboard.';
/** Kinds of the log a person asks for: each press and key is on the picture already. */
const QUIET = ['input'];
const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;
const share = (chg) => (!chg ? '0%' : chg < 0.001 ? 'under 0.1%' : `${Math.round(chg * 1000) / 10}%`);
/** A picture and a kept page of one read: what is known of the page's elements holds for the picture. */
const oneMoment = (m) => !!m.picture && !!m.page && m.picture.name === `failed: ${m.page.name}`;

class FlipBook extends LitElement {
  static properties = {
    source: { attribute: false },
    /** The runs it can be seen beside, by what they are: { latest, pass, golden }. */
    others: { attribute: false },
    /** A click picks an element (`fb-pick`), rather than telling what it is. */
    pick: { type: Boolean },
    /** What the host picked, and the place the playhead's step stands in: { box, text }, { box, text }. */
    picked: { attribute: false },
    scope: { attribute: false },
    run: { state: true },
    other: { state: true },
    beside: { state: true },
    t: { state: true },
    view: { state: true },
    raw: { state: true },
    boxes: { state: true },
    changes: { state: true },
    told: { state: true },
    note: { state: true },
    playing: { state: true },
  };

  #seen = new Map();
  #timer;
  #sizes = new ResizeObserver((all) => {
    for (const { target } of all) this.#fit(target);
  });

  constructor() {
    super();
    this.view = 'picture';
    this.beside = '';
    this.others = {};
    this.t = 0;
    this.changes = true;
  }

  createRenderRoot() {
    return this;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stop();
    this.#sizes.disconnect();
  }

  // ---------- what it shows ----------

  /**
   * Open a run by its id, at a moment: `failure`, a step (`{ st }`), an entry (`{ e }`) or a time.
   * `show` lists these kinds of its log alone. Gives false when there is nothing to show of it.
   */
  async open(id, { at, view, beside = '', show } = {}) {
    this.stop();
    this.#seen.clear();
    this.told = this.picked = this.scope = undefined;
    const run = await this.source.open(id);
    this.run = run;
    this.other = undefined;
    this.beside = '';
    this.note = run ? '' : 'Nothing was kept of this run.';
    if (!run) return false;
    const m = run.moments;
    this.view = view ?? (m.pictures.length || !m.pages.length ? 'picture' : 'page');
    const failed = m.pages.findLast((p) => p.name.endsWith('at the failure'));
    const entry = at?.e && [...m.steps, ...m.pictures, ...m.pages, ...m.marks].find((x) => x.e === at.e);
    if (at === 'failure' && failed) {
      // Its own page and picture, whatever was kept after them while the test ended.
      this.t = (m.pictures.find((p) => p.name === `failed: ${failed.name}`) ?? failed).t;
      this.boxes = true;
    } else if (at === 'failure') this.goStep(m.failed ?? m.steps[0]?.st);
    else if (at?.st !== undefined) this.goStep(at.st);
    else this.t = typeof at === 'number' ? at : (entry?.t ?? this.stops[0] ?? 0);
    if (beside) await this.setBeside(beside);
    this.#told();
    if (show) {
      await this.updateComplete;
      this.querySelector('pb-entries').only(show);
    }
    return true;
  }

  /** The other run beside it: `latest`, `pass`, `golden`, or nothing. */
  async setBeside(which) {
    this.beside = this.others[which] ? which : '';
    this.other = this.beside ? await this.source.open(this.others[which]) : undefined;
  }

  get moment() {
    return this.run && momentAt(this.run.moments, this.t);
  }

  /** The times the playhead steps through: each picture's, or each kept page's while pages are shown. */
  get stops() {
    const m = this.run?.moments;
    const of = m && (this.view === 'page' ? m.pages : m.pictures);
    return of ? [...new Set(of.map((x) => x.t))] : [];
  }

  /** The titles of the steps a step stands in, outermost first: its contexts are among them. */
  placeOf(step) {
    const steps = this.run?.moments.steps ?? [];
    const out = [];
    for (let s = step; s?.in !== undefined; ) {
      s = steps.find((x) => x.st === s.in);
      if (s) out.unshift(s.title);
    }
    return out;
  }

  // ---------- the playhead ----------

  go(t) {
    this.t = Math.max(0, Math.min(this.run?.moments.ms ?? 0, t));
    this.told = this.picked = undefined;
    this.#told();
  }

  goStep(st) {
    this.go(this.#timeOf(this.run.moments, st) ?? 0);
  }

  /** The time a step is looked at: the first page it met (or a step in it did), or the picture it left. */
  #timeOf(m, st) {
    const step = m.steps.find((s) => s.st === st);
    if (!step) return undefined;
    if (this.view === 'page') {
      const during = m.pages.filter((p) => p.t >= step.t && p.t <= step.t + step.ms);
      return (m.pages.find((p) => p.st === st) ?? during[0] ?? step).t;
    }
    return Math.max(step.t, pictureOfStep(m, st)?.t ?? 0);
  }

  #jump(by) {
    this.stop();
    const next = by > 0 ? this.stops.find((t) => t > this.t) : this.stops.findLast((t) => t < this.t);
    if (next !== undefined) this.go(next);
  }

  play() {
    if (this.playing) return this.stop();
    if (this.stops.length < 2) return;
    this.playing = true;
    const turn = () => {
      const next = this.stops.find((t) => t > this.t) ?? this.stops[0];
      const wait = Math.min(3000, Math.max(300, next - this.t));
      this.#timer = setTimeout(() => {
        this.go(next);
        turn();
      }, wait);
    };
    if (this.t >= this.stops.at(-1)) this.go(this.stops[0]);
    turn();
  }

  stop() {
    clearTimeout(this.#timer);
    this.playing = false;
  }

  /** Tell the host where the playhead is: the step, and the page a pick would be made on. */
  #told() {
    const m = this.moment;
    const page = this.#pageShown(m);
    const key = `${this.run?.id} ${m?.step?.st} ${page?.e}`;
    if (key === this.#last) return;
    this.#last = key;
    this.scope = undefined;
    const detail = { run: this.run, step: m?.step, page, place: this.placeOf(m?.step) };
    this.dispatchEvent(new CustomEvent('fb-moment', { detail, bubbles: true }));
  }
  #last;

  /** The kept page an element can be picked on now: the copy shown, or the picture of the same read. */
  #pageShown(m) {
    return m && (this.view === 'page' || oneMoment(m)) ? m.page : undefined;
  }

  // ---------- pages ----------

  /** A kept page as the hub gives it, asked for once: undefined while it comes, a text when there is none. */
  #page(run, page, before) {
    const against = before && before.url === page.url ? before : undefined;
    const key = `${run.launch} ${page.frame} ${against?.frame ?? ''}`;
    if (!this.#seen.has(key)) {
      this.#seen.set(key, undefined);
      run.page(page, against).then(
        (seen) => this.#came(key, seen ?? NO_HUB),
        (e) => this.#came(key, e.message),
      );
    }
    return this.#seen.get(key);
  }

  #saved(check) {
    const key = `check ${check}`;
    if (!this.#seen.has(key)) {
      this.#seen.set(key, undefined);
      this.source.saved(check).then(
        (seen) => this.#came(key, seen ?? NO_HUB),
        (e) => this.#came(key, e.message),
      );
    }
    return this.#seen.get(key);
  }

  #came(key, seen) {
    this.#seen.set(key, seen);
    this.requestUpdate();
  }

  /** Ask for the page saved under a check's name again (it was accepted anew). */
  savedAgain(check) {
    this.#seen.delete(`check ${check}`);
    this.requestUpdate();
  }

  // ---------- a click ----------

  #clicked(e, page, seen, at, ref) {
    const right = e.type === 'contextmenu';
    e.preventDefault();
    e.stopPropagation();
    const hit = (ref && seen.elements.find((x) => x.ref === ref)) || elementAt(seen, at.x, at.y);
    if (!this.pick) {
      this.told = hit;
      return;
    }
    const inside = e.view !== window && e.view?.frameElement?.getBoundingClientRect();
    const k = inside ? inside.width / seen.w : 1;
    const detail = {
      run: this.run,
      page,
      ...at,
      ...(ref ? { ref } : {}),
      right,
      step: this.moment.step,
      place: this.placeOf(this.moment.step),
      client: { x: (inside ? inside.x : 0) + e.clientX * k, y: (inside ? inside.y : 0) + e.clientY * k },
    };
    this.dispatchEvent(new CustomEvent('fb-pick', { detail, bubbles: true }));
  }

  /** For each copy drawn, what puts its marks where their elements stand now. */
  #places = new WeakMap();

  /**
   * The copy is loaded: it and the boxes in it stand where they were scrolled to, its marks go with
   * what a person scrolls, and its clicks are the view's.
   */
  #loaded(e, page, seen) {
    const doc = e.target.contentDocument;
    const win = e.target.contentWindow;
    if (!doc?.body) return;
    win.scrollTo(seen.scroll.x, seen.scroll.y);
    const at = (ref) => doc.querySelector(`[data-pb-id="${ref}"]`);
    const kept = new Map(
      seen.boxes.flatMap((b) => (at(b.ref) ? [[at(b.ref), scrolledTo(at(b.ref), b)]] : [])),
    );
    /** How far what stands in the boxes round an element has moved since the page was kept. */
    const moved = (el) => {
      const by = { x: 0, y: 0 };
      for (let p = el?.parentElement; p && p !== doc.body; p = p.parentElement) {
        by.x += p.scrollLeft - (kept.get(p)?.x ?? 0);
        by.y += p.scrollTop - (kept.get(p)?.y ?? 0);
      }
      return by;
    };
    const layer = e.target.parentElement.querySelector('.fb-layer');
    const place = () => {
      const [x, y] = [win.scrollX - seen.scroll.x, win.scrollY - seen.scroll.y];
      layer.style.translate = `${-x}px ${-y}px`;
      for (const mark of layer.children) {
        const by = kept.size && mark.dataset.ref ? moved(at(mark.dataset.ref)) : { x: 0, y: 0 };
        mark.style.translate = by.x || by.y ? `${-by.x}px ${-by.y}px` : '';
      }
      return { x, y };
    };
    place();
    this.#places.set(e.target, place);
    // A box in it tells its scrolls on the way down alone.
    doc.addEventListener('scroll', place, true);
    const onClick = (ev) => {
      const by = place();
      const within = moved(ev.target);
      const el = ev.target.closest?.('[data-pb-id]');
      // A frame, a canvas or a video stands there as its picture: what is under the point is asked instead.
      const ref = el?.hasAttribute('data-pb-was') ? undefined : el?.getAttribute('data-pb-id');
      this.#clicked(
        ev,
        page,
        seen,
        { x: ev.clientX + by.x + within.x, y: ev.clientY + by.y + within.y },
        ref,
      );
    };
    doc.addEventListener('click', onClick, true);
    doc.addEventListener('contextmenu', onClick, true);
    doc.addEventListener('submit', (ev) => ev.preventDefault(), true);
    e.target.dataset.shown = page?.e ?? '';
  }

  /** A copy keeps the window's own size and is scaled into its place. */
  #fit(box) {
    const w = Number(box.dataset.w);
    if (w) box.style.setProperty('--fb-scale', String(box.clientWidth / w));
  }

  updated() {
    for (const box of this.querySelectorAll('.fb-copy')) {
      this.#sizes.observe(box);
      this.#fit(box);
      // Its marks may be others than they were.
      this.#places.get(box.querySelector('iframe'))?.();
    }
    this.querySelector('.fb-steps .on')?.scrollIntoView({ block: 'nearest' });
  }

  // ---------- drawing ----------

  /** The marks over a picture or a copy: boxes and points on a scale of their own. */
  #layer(marks, w, h, own) {
    const pc = (v, of) => `${(v / of) * 100}%`;
    const around = (b) => ({
      left: pc(b[0], w),
      top: pc(b[1], h),
      width: pc(b[2], w),
      height: pc(b[3], h),
    });
    return html`<div class="fb-layer" ?hidden=${this.raw}>
      ${own && this.scope?.box ? html`<div class="fb-scope" title=${this.scope.text} style=${styleMap(around(this.scope.box))}></div>` : nothing}
      ${marks.map((m) =>
        m.box
          ? html`<div class=${classMap({ 'fb-mark': true, [`fb-${m.kind}`]: true, 'fb-off': !!m.off, 'fb-reach': !!m.reach })}
              data-ref=${m.ref ?? nothing} title=${m.label} style=${styleMap(around(m.box))}>${m.n === undefined ? nothing : html`<b>${m.n}</b>`}</div>`
          : html`<div class=${`fb-point fb-${m.kind}`} title=${m.label} style=${styleMap({ left: pc(m.at[0], w), top: pc(m.at[1], h) })}></div>`,
      )}
      ${own && this.told ? html`<div class="fb-mark fb-picked" data-ref=${this.told.ref} style=${styleMap(around(this.told.box))}></div>` : nothing}
      ${own && this.picked?.box ? html`<div class="fb-mark fb-picked" style=${styleMap(around(this.picked.box))}></div>` : nothing}
    </div>`;
  }

  #picture(run, m, own) {
    const p = m.picture;
    if (!p) return html`<p class="fb-none">No picture was taken by then.</p>`;
    const seen = oneMoment(m) ? this.#page(run, m.page, m.before) : undefined;
    const known = seen && typeof seen === 'object' ? seen : undefined;
    const w = p.w ?? 1;
    const h = p.h ?? 1;
    const at = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      return {
        x: ((e.clientX - r.x) / r.width) * known.w,
        y: ((e.clientY - r.y) / r.height) * known.h,
      };
    };
    const click = (e) => own && known && this.#clicked(e, m.page, known, at(e));
    return html`<div class="fb-picture" @click=${click} @contextmenu=${click}>
      <img src=${run.picture(p)} alt="the screen at this moment" draggable="false">
      ${this.#layer(pictureMarks(m), w, h, own && !known)}
      ${known ? this.#layer(pageMarks(run.moments, m.page, known, this), known.w, known.h, own) : nothing}
    </div>`;
  }

  #copy(run, m, page, seen, own) {
    if (seen === undefined) return html`<p class="fb-none">…</p>`;
    if (typeof seen === 'string') return html`<p class="fb-none">${seen}</p>`;
    if (!seen.html)
      return m && oneMoment(m)
        ? this.#picture(run, m, own)
        : html`<p class="fb-none">An app's window has no copy to draw: its picture shows it.</p>`;
    const marks = page ? pageMarks(run.moments, page, seen, own ? this : {}) : [];
    return html`<div class="fb-copy" data-w=${seen.w} style=${styleMap({ aspectRatio: `${seen.w} / ${seen.h}` })}>
      <div style=${styleMap({ width: `${seen.w}px`, height: `${seen.h}px` })}>
        <iframe title="The page as it was kept" sandbox="allow-same-origin" .srcdoc=${seen.html}
          @load=${(e) => this.#loaded(e, page, seen)}></iframe>
        ${this.#layer(marks, seen.w, seen.h, own)}
      </div></div>`;
  }

  /** What a side shows, and when it was taken. */
  #saidOf(m) {
    if (this.view === 'page' && m.page) {
      const { st, sentence, name } = m.page;
      const first = stepsOnPage(this.run.moments, m.page)[0]?.st;
      const before = first === st - 1 ? `step ${first}` : `steps ${first} to ${st - 1}`;
      const done = first !== undefined && first < st ? ` · ${before} already done here` : '';
      const of = st === undefined ? '' : `, step ${st}`;
      const what = sentence ? `The page before step ${st}` : `${name[0].toUpperCase()}${name.slice(1)}${of}`;
      return `${what}, kept at ${secs(m.page.t)}${done}`;
    }
    if (this.view === 'page') return 'No page was kept by then.';
    return m.picture
      ? `Taken at ${secs(m.picture.t)} · changed ${share(m.picture.chg)}${m.picture.masked ? ' · masked' : ''}`
      : '';
  }

  #side(run, m) {
    return html`<figure class="fb-side" data-side="this">
      <figcaption><span class="fb-caption">${this.#saidOf(m)}</span>
        <span class="fb-address">${this.view === 'page' ? (m.page?.url ?? '') : ''}</span></figcaption>
      ${this.view === 'picture' ? this.#picture(run, m, true) : m.page ? this.#copy(run, m, m.page, this.#page(run, m.page, m.before), true) : nothing}
    </figure>`;
  }

  /** The other run at the same step: the same title, counted the same way. */
  #matching(m) {
    const title = m.step?.title;
    const mine = this.run.moments.steps.filter((s) => s.title === title && s.st <= m.step.st).length;
    const same = this.other.moments.steps.filter((s) => s.title === title);
    const st = same[mine - 1]?.st;
    const t = st === undefined ? undefined : this.#timeOf(this.other.moments, st);
    return t === undefined ? undefined : momentAt(this.other.moments, t);
  }

  #otherSide(m) {
    const check = m.page?.check;
    if (check && this.view === 'page') {
      const seen = this.#saved(check);
      return html`<figure class="fb-side" data-side="saved">
        <figcaption><span class="fb-caption">The page saved as "${check}"</span></figcaption>
        ${this.#copy(this.run, undefined, undefined, seen, false)}</figure>`;
    }
    if (!this.other) return nothing;
    const o = this.#matching(m);
    const shown = o && (this.view === 'page' ? o.page : o.picture);
    const mine = this.view === 'page' ? m.page : m.picture;
    const same =
      shown && mine && (this.view === 'page' ? shown.frame === mine.frame : shown.img === mine.img);
    const said = !o
      ? 'This step is not in that run.'
      : !shown
        ? 'Nothing was kept there by then.'
        : same
          ? 'The same as in this run.'
          : 'Not the same as in this run.';
    return html`<figure class="fb-side" data-side="other">
      <figcaption><span class="fb-caption">${OTHERS[this.beside]}</span> <span class="fb-verdict">${said}</span></figcaption>
      ${!shown ? nothing : this.view === 'picture' ? this.#picture(this.other, o, false) : this.#copy(this.other, o, o.page, this.#page(this.other, o.page), false)}
    </figure>`;
  }

  #steps(m) {
    const depth = new Map();
    return html`<ol class="fb-steps">${this.run.moments.steps.map((s) => {
      depth.set(s.st, s.in === undefined ? 0 : (depth.get(s.in) ?? 0) + 1);
      return html`<li class=${classMap({ on: s === m.step, ok: s.ok, bad: !s.ok })} style=${`--fb-depth:${depth.get(s.st)}`}>
        <button type="button" data-st=${s.st} title=${s.title} @click=${() => {
          this.stop();
          this.goStep(s.st);
        }}><b>${s.st}</b> <span>${s.ok ? '' : '✗ '}${s.title}</span></button></li>`;
    })}</ol>`;
  }

  /** The log around the moment. */
  #entries(m) {
    return html`<pb-entries class="fb-entries" role="region" aria-label="The log around the moment"
      .rows=${this.run.rows} .kinds=${ENTRY_GROUPS} .quiet=${QUIET} .time=${secs} .step=${m.step} .now=${this.t}
      none="Nothing was logged." @pb-entry=${(e) => this.go(e.detail.t)}></pb-entries>`;
  }

  #head(m) {
    const { moments } = this.run;
    const pc = (t) => `${(t / Math.max(1, moments.ms)) * 100}%`;
    const steps = moments.steps.length;
    return html`<div class="fb-head">
      <button type="button" class="fb-play" @click=${() => this.play()}>${this.playing ? '■ Stop' : '▶ Play'}</button>
      <button type="button" class="fb-prev" title="The moment before" aria-label="The moment before" @click=${() => this.#jump(-1)}>◀</button>
      <button type="button" class="fb-next" title="The next moment" aria-label="The next moment" @click=${() => this.#jump(1)}>▶|</button>
      <div class="fb-track">
        <div class="fb-bars">${moments.pictures.map(
          (p) =>
            html`<i style=${styleMap({ left: pc(p.t), height: `${Math.max(4, Math.round(p.chg * 100))}%` })} title=${`${secs(p.t)}: changed ${share(p.chg)}`}></i>`,
        )}</div>
        <div class="fb-ticks">${moments.steps.map(
          (s) =>
            html`<i class=${s.ok ? '' : 'bad'} style=${styleMap({ left: pc(s.t) })} title=${`step ${s.st}: ${s.title}`}></i>`,
        )}</div>
        <input type="range" class="fb-slider" aria-label="The playhead" min="0" max=${moments.ms} .value=${String(this.t)}
          @input=${(e) => {
            this.stop();
            this.go(Number(e.target.value));
          }}>
      </div>
      <span class="fb-where">${secs(this.t)}${m.step ? ` · step ${m.step.st} of ${steps}: ${m.step.title}` : ''}</span>
    </div>`;
  }

  #bar(m) {
    const views = [
      ['picture', 'Picture', 'The screen as a picture was taken of it'],
      ['page', 'Page', 'The page as it was kept, drawn without its scripts'],
    ];
    const has = Object.keys(OTHERS).filter((k) => this.others[k]);
    const box = (name, text, title) =>
      html`<label title=${title}><input type="checkbox" class=${`fb-${name}`} .checked=${!!this[name]} @change=${(e) => (this[name] = e.target.checked)}> ${text}</label>`;
    return html`<div class="fb-bar">
      <span class="fb-views">${views.map(
        ([v, text, title]) =>
          html`<button type="button" data-view=${v} title=${title} aria-pressed=${String(this.view === v)} @click=${() => this.show(v)}>${text}</button>`,
      )}</span>
      ${box('raw', 'Raw', 'Exactly as it was taken, with nothing drawn over it')}
      ${this.#pageShown(m) ? box('changes', 'Changes', 'What changed since the page kept before') : nothing}
      ${this.#pageShown(m) ? box('boxes', 'Boxes', 'Every element: solid where a person can act, dashed where it must be brought into view first') : nothing}
      ${
        has.length
          ? html`<label>Beside <select class="fb-beside" .value=${this.beside} @change=${(e) => this.setBeside(e.target.value)}>
          <option value="">nothing</option>${has.map((k) => html`<option value=${k} ?selected=${k === this.beside}>${OTHERS[k].toLowerCase()}</option>`)}</select></label>`
          : nothing
      }
    </div>`;
  }

  /** Show the pictures or the pages, at the same step. */
  show(view) {
    const st = this.moment?.step?.st;
    this.view = view;
    if (st !== undefined) this.goStep(st);
    this.#told();
  }

  render() {
    if (!this.run) return html`<p class="fb-none">${this.note ?? ''}</p>`;
    const m = this.moment;
    const about = this.told ? detailsOf(this.told) : (this.picked?.text ?? this.scope?.problem);
    return html`${this.#bar(m)}
      <div class="fb-body">${this.#steps(m)}
        <div class="fb-sides">${this.#side(this.run, m)}${this.#otherSide(m)}</div>
        ${this.#entries(m)}</div>
      ${about ? html`<pre class="fb-about">${[about].flat().join('\n')}</pre>` : nothing}
      ${this.#head(m)}`;
  }
}

/** Scroll a box as it was in the page, and say what its own scroll was then: one that begins at its other end counts down from 0. */
function scrolledTo(el, { x, y, across, down }) {
  const to = (side, v, more, goes) => {
    if (!goes) return v;
    el[side] = 1;
    const own = el[side] > 0 ? v : v - more;
    el[side] = own;
    return own;
  };
  return {
    x: to('scrollLeft', x, across, el.scrollWidth > el.clientWidth),
    y: to('scrollTop', y, down, el.scrollHeight > el.clientHeight),
  };
}

/** What each other run is, as the views call it. */
const OTHERS = { latest: 'The latest run', pass: 'The last pass', golden: 'The golden run' };

customElements.define('pb-flip-book', FlipBook);
