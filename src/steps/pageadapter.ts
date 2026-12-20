// The surface given by a Playwright page: its locators find, its real mouse and keyboard give the
// input (`giveGesture`, the one way a browser takes a gesture), and its frame is the page's one
// capture of the moment. A test's `pb()` uses it. Where the mouse is on each page is kept here,
// for a mouse path that starts where the last gesture left it.
import type { Locator, Page } from '@playwright/test';
import type { MousePath } from '../driver/index.ts';
import { giveGesture } from '../driver-browser/index.ts';
import { PbError } from '../registry/index.ts';
import { MARKER_CSS, MARKER_TYPE, Snapshot } from '../snapshot/index.ts';
import { pageCapture } from './capture.ts';
import { getCategory } from '../element-types/index.ts';
import { currentSettings } from '../settings/index.ts';
import { isStandIn } from './closedfind.ts';
import type { StepAction, Target } from './grammar.ts';
import { keep, stateTree } from './predicate.ts';
import { type Look, noWayToTell, type Seen, type Surface } from './surface.ts';

/**
 * Where the mouse is, per page: a point, or the element it last clicked or hovered (its centre is
 * read only when a mouse path needs it, so ordinary steps pay nothing).
 */
const mouseAt = new WeakMap<Page, { x: number; y: number } | Locator>();

async function mousePoint(page: Page): Promise<{ x: number; y: number } | undefined> {
  const m = mouseAt.get(page);
  if (!m || 'x' in m) return m;
  const b = await m.boundingBox({ timeout: 300 }).catch(() => null);
  return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : undefined;
}

/** Whether a path turns a corner: `horizontally` and `vertically` do; any other goes straight. */
function turns(path: MousePath): boolean {
  return path === 'horizontally' || path === 'vertically';
}

/** Move the mouse to a point along a path: one side of the corner first, or straight. */
async function moveAlong(page: Page, to: { x: number; y: number }, path: MousePath): Promise<void> {
  const from = await mousePoint(page);
  if (turns(path) && from) {
    const corner = path === 'horizontally' ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
    await page.mouse.move(corner.x, corner.y, { steps: 5 });
  }
  await page.mouse.move(to.x, to.y, { steps: 5 });
  mouseAt.set(page, to);
}

/** The centre of an element on the page, scrolled into view; undefined for a stand-in with no box. */
async function centreOf(l: Locator, timeout?: number): Promise<{ x: number; y: number } | undefined> {
  try {
    await l.scrollIntoViewIfNeeded({ timeout });
    const b = await l.boundingBox({ timeout });
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : undefined;
  } catch {
    return undefined;
  }
}

/** What the page adapter is given by the runner: its finding, the context in force, the mode and the time. */
interface PageSide {
  each(a: StepAction, thing: Target, visit: (l: Locator) => Promise<unknown>): Promise<void>;
  /** How many elements a thing names now. */
  count(thing: Target): Promise<number>;
  /** The elements a thing names now, in the mode given (the first is `it` after). */
  now(thing: Target, mode?: 'human' | 'full'): Promise<Locator[]>;
  /** A query in words, inside an element. */
  inside(l: Locator, q: string): Locator;
  /** The last page dialog's message. */
  dialog(): string | undefined;
  /** Every element of a type, found as a step finds it. */
  ofType(type: string): Promise<Locator>;
  /** The context's element (`in the "Notes" Textbox, …`), if any. */
  root(): Locator | undefined;
  mode: 'human' | 'full';
  timeout?: number;
}

/** The page's surface. */
export function pageSurface(page: Page, side: PageSide): Surface<Locator> {
  const { mode, timeout } = side;
  return {
    // Playwright's own checks before input run in the page's world.
    level: 'page',
    tags: ['browser'],
    frame: async () => new Snapshot((await pageCapture(page)).file),
    each: side.each,
    count: (_a, thing) => side.count(thing),
    now: (_a, thing, m) => side.now(thing, m),
    seen: (l) => seenOnPage(l),
    async inside(l, q) {
      const inner = q.startsWith('css=') ? l.first().locator(q.slice(4)) : side.inside(l.first(), q);
      return (await inner.count().catch(() => 0)) ? inner.first() : undefined;
    },
    async own(l, how) {
      await l
        .first()
        .evaluate(
          (d, h) => (h === 'show' ? (d as HTMLDialogElement).show() : (d as HTMLDialogElement).close()),
          how,
        );
    },
    where: async () => ({ url: page.url(), title: await page.title() }),
    async isA(l, types) {
      for (const type of types)
        if (
          (await l
            .first()
            .and(await side.ofType(type))
            .count()
            .catch(() => 0)) > 0
        )
          return type;
      return undefined;
    },
    async input(at, g) {
      // By an offset from where the mouse is.
      if ('pointer' in g && g.pointer === 'move' && g.by) {
        const from = (await mousePoint(page)) ?? { x: 0, y: 0 };
        return moveAlong(page, { x: from.x + g.by.x, y: from.y + g.by.y }, 'straight');
      }
      if (at && 'pointer' in g && g.pointer === 'move' && !g.at && turns(g.path ?? 'straight')) {
        if (await moveTurning(page, at, g.path ?? 'straight', timeout)) return;
      }
      // Full access presses what a person cannot see with an event of its own, never silently a
      // press that lands elsewhere.
      if (
        at &&
        mode === 'full' &&
        'pointer' in g &&
        g.pointer === 'press' &&
        !g.count &&
        !g.button &&
        !g.hold
      )
        if (!(await at.isVisible().catch(() => true))) return at.dispatchEvent('click');
      await giveGesture(page, at, g, timeout);
      // Where the mouse ends up, for a mouse path that starts here.
      if (at && 'pointer' in g) mouseAt.set(page, at);
    },
    async drag(from, to, path) {
      if ('by' in to) {
        // By an offset: press at the centre, move in steps, let go.
        const box = await from.boundingBox({ timeout });
        if (!box) throw new PbError('E_STATE', 'the element has no box to drag');
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + to.by.x, y + to.by.y, { steps: 8 });
        await page.mouse.up();
        mouseAt.set(page, { x: x + to.by.x, y: y + to.by.y });
        return;
      }
      if (turns(path)) {
        // Along the path: press at the centre, move round the corner, let go.
        const a = await centreOf(from, timeout);
        const b = await centreOf(to.first(), timeout);
        if (a && b) {
          await moveAlong(page, a, 'straight');
          await page.mouse.down();
          await moveAlong(page, b, path);
          await page.mouse.up();
          return;
        }
      }
      await from.dragTo(to, { timeout });
    },
    look: (l) => lookAt(l),
    async show(l) {
      if (mode === 'full') return l.scrollIntoViewIfNeeded({ timeout });
      // A person turns the wheel until it is in view.
      for (let k = 0; k < 30; k++) {
        const where = await l.first().evaluate((e) => {
          const r = e.getBoundingClientRect();
          return r.top < 0 ? -1 : r.bottom > innerHeight ? 1 : 0;
        });
        if (!where) return;
        await page.mouse.wheel(0, where * 300);
        await page.waitForTimeout(30);
      }
    },
    async here() {
      const root = side.root();
      if (!root || typeof root.count !== 'function') return undefined;
      const takesText = await root
        .first()
        .evaluate((el) =>
          el.matches('input, textarea, select, [contenteditable=""], [contenteditable=true], [role=textbox]'),
        )
        .catch(() => false);
      return takesText ? root.first() : undefined;
    },
    page: {
      goto: (u) => page.goto(u),
      back: () => page.goBack(),
      forward: () => page.goForward(),
      reload: () => page.reload(),
      dialog: () => side.dialog(),
    },
  };
}

/**
 * How long one read of an element waits for it (ms): a read never waits for an element that went
 * away meanwhile, since the check that asked looks again.
 */
const READ_MS = 1000;

/** What a person sees of an element on the page now; undefined when nothing is there. */
async function seenOnPage(l: Locator): Promise<Seen | undefined> {
  if (isStandIn(l)) return standIn(l);
  if (!(await l.count().catch(() => 0))) return undefined;
  const one = l.first();
  const read = await one
    .evaluate(
      (el) => {
        const tag = el.tagName.toLowerCase();
        const e = el as HTMLInputElement;
        // A field holds what is typed in it, a dropdown the options chosen (their words, not their codes).
        const held =
          el instanceof HTMLSelectElement
            ? [...el.selectedOptions].map((o) => o.text.trim()).join(', ')
            : el instanceof HTMLTextAreaElement ||
                (el instanceof HTMLInputElement &&
                  !['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'file', 'hidden'].includes(
                    e.type,
                  ))
              ? e.value
              : undefined;
        const aria = el.getAttribute('aria-expanded');
        return {
          tag,
          // biome-ignore lint/performance/useDomNodeTextContent: the text a person sees (no hidden text)
          text: ((el as HTMLElement).innerText ?? el.textContent ?? '').toString(),
          held,
          value: 'value' in e && typeof e.value === 'string' ? e.value : undefined,
          expanded:
            tag === 'details'
              ? (el as HTMLDetailsElement).open
              : aria === 'true'
                ? true
                : aria === 'false'
                  ? false
                  : undefined,
        };
      },
      undefined,
      { timeout: READ_MS },
    )
    .catch(() => undefined);
  if (!read) return undefined;
  /** Drawn, and readable by the floors in force (opacity, text size, ink). */
  const shown = async () =>
    (await one.isVisible().catch(() => false)) &&
    (await one.evaluate(readableBy, currentSettings().visibility, { timeout: READ_MS }).catch(() => true));
  return {
    tag: read.tag,
    text: read.text,
    ...(read.held !== undefined ? { held: read.held } : {}),
    ...(read.value !== undefined ? { value: read.value } : {}),
    ...(read.expanded !== undefined ? { expanded: read.expanded } : {}),
    async why() {
      if (!(await one.isVisible().catch(() => false))) return undefined;
      return (await shown()) ? undefined : 'it is drawn, but too faint or too small for a person to read';
    },
    async state(word, type) {
      // A type's own way first: displayed and visible are similar words, each reading its own slot
      // first, then the other's.
      const tree =
        word === 'visible'
          ? (stateTree('visible', type) ?? stateTree('displayed', type))
          : word === 'displayed'
            ? (stateTree('displayed', type) ?? stateTree('visible', type))
            : stateTree(word, type);
      if (tree) return (await keep(one, tree).count()) > 0;
      switch (word) {
        // With auto-scroll off, visible is in the viewport now.
        case 'visible':
          return (await shown()) && (currentSettings().autoScroll !== false || (await inViewport(one)));
        case 'displayed':
          return shown();
        // Present but not shown.
        case 'hidden':
        case 'invisible':
          return !(await shown());
      }
      throw noWayToTell(word);
    },
    attribute: (name) => one.getAttribute(name, { timeout: READ_MS }),
    options: () =>
      one.evaluate(
        (el) => {
          const own =
            el instanceof HTMLSelectElement
              ? Array.from(el.options)
              : Array.from(el.querySelectorAll('[role="option"], option'));
          const ctrl = el.getAttribute('aria-controls') || el.getAttribute('aria-owns');
          const list = !own.length && ctrl ? document.getElementById(ctrl) : null;
          const opts = own.length
            ? own
            : list
              ? Array.from(list.querySelectorAll('[role="option"], option'))
              : [];
          return opts.map((o) => (o as HTMLElement).innerText ?? o.textContent ?? '');
        },
        undefined,
        { timeout: READ_MS },
      ),
    markers: (kind) => markersOf(one, kind),
  };
}

/** An element inside a closed root or drawn on a canvas: what its stand-in can say. */
async function standIn(l: Locator): Promise<Seen | undefined> {
  if (!(await l.count().catch(() => 0))) return undefined;
  const norm = (x: string | null) => (x ?? '').replace(/\s+/g, ' ').trim();
  const none = (what: string) => async (): Promise<never> => {
    throw new PbError('E_UNSUPPORTED', `${what} cannot be read inside a closed root or on a canvas`);
  };
  return {
    tag: '',
    text: norm(
      await Promise.resolve()
        .then(() => l.textContent())
        .catch(() => ''),
    ),
    ...(await (async () => {
      // A stand-in that has no value (text drawn on a canvas) says so by throwing.
      try {
        return { value: await l.inputValue() };
      } catch {
        return {};
      }
    })()),
    why: async () => undefined,
    async state(word) {
      if (word === 'visible' || word === 'displayed') return l.isVisible();
      if (word === 'hidden' || word === 'invisible') return l.isHidden();
      throw new PbError('E_UNSUPPORTED', `"${word}" cannot be checked inside a closed root or on a canvas`);
    },
    attribute: none('an attribute'),
    options: none('the options'),
    markers: none('the markers'),
  };
}

/** Is any part of the element inside the viewport now? */
export async function inViewport(l: Locator): Promise<boolean> {
  return l
    .evaluate(
      (el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
      },
      undefined,
      { timeout: READ_MS },
    )
    .catch(() => false);
}

/**
 * Whether a person could read an element: not too faint (opacity), its text not under the "too
 * small to read" floor and standing out enough from its background (the setting visibility).
 */
const readableBy = (el: Element, t: { opacity: number; text: number; ink: number }): boolean => {
  let o = 1;
  for (let x: Element | null = el; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
  if (o < t.opacity) return false;
  const holders = new Set<Element>();
  const w = el.ownerDocument.createTreeWalker(el, 4);
  for (let n = w.nextNode(); n; n = w.nextNode())
    if ((n as Text).data.trim() && (n as Text).parentElement) holders.add((n as Text).parentElement!);
  if (!holders.size) return true;
  const rgb = (c: string) => {
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c);
    return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : undefined;
  };
  const lum = (c: { r: number; g: number; b: number }) => {
    const f = (v: number) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  for (const h of holders) {
    const cs = getComputedStyle(h);
    const he = h as HTMLElement;
    const r = h.getBoundingClientRect();
    const scale = he.offsetHeight > 0 && r.height > 0 ? r.height / he.offsetHeight : 1;
    if (parseFloat(cs.fontSize) * scale < t.text) continue;
    const fg = rgb(cs.color);
    if (!fg || fg.a === 0) continue;
    let bg: { r: number; g: number; b: number; a: number } | undefined;
    let picture = false;
    for (let x: Element | null = h; x; x = x.parentElement) {
      const xs = getComputedStyle(x);
      if (xs.backgroundImage && xs.backgroundImage !== 'none') {
        picture = true;
        break;
      }
      const c = rgb(xs.backgroundColor);
      if (c && c.a > 0) {
        bg = c;
        break;
      }
    }
    if (picture) return true;
    const b = bg ?? { r: 255, g: 255, b: 255, a: 1 };
    const [hi, lo] = [lum(fg), lum(b)].sort((p, q) => q - p);
    if ((hi + 0.05) / (lo + 0.05) >= t.ink) return true;
  }
  return false;
};

/**
 * The mouse along a path that turns a corner, from where it is: false when the mouse's place is
 * not known (it goes straight). The way there may have closed it (a submenu left on the way): say
 * so, as a person would see.
 */
async function moveTurning(page: Page, l: Locator, path: MousePath, timeout?: number): Promise<boolean> {
  const at = mouseAt.has(page) ? await centreOf(l, timeout) : undefined;
  if (!at || !(await mousePoint(page))) return false;
  await moveAlong(page, at, path);
  const under = await l
    .evaluate(
      (el, p) => {
        const e = document.elementFromPoint(p.x, p.y);
        return !!e && (e === el || el.contains(e));
      },
      at,
      { timeout: 500 },
    )
    // Not found any more (it closed on the way) counts as gone.
    .catch(() => false);
  if (!under)
    throw new PbError('E_STATE', `the mouse went ${path} and the element was gone when it arrived`, {
      possibleCause: `this may be because the path went over something that closed what was open (${path === 'horizontally' ? 'vertically' : 'horizontally'} or straight goes another way)`,
    });
  mouseAt.set(page, l);
  return true;
}

/** An element's role, states and value, as the page has them. */
async function lookAt(l: Locator): Promise<Look> {
  return l
    .first()
    .evaluate((el) => {
      const e = el as HTMLInputElement;
      const tag = e.tagName;
      const role =
        e.getAttribute('role') ??
        (tag === 'SELECT'
          ? e.multiple
            ? 'listbox'
            : 'combobox'
          : tag === 'INPUT' && (e.type === 'checkbox' || e.type === 'radio')
            ? e.type
            : tag === 'INPUT' || tag === 'TEXTAREA' || e.isContentEditable
              ? 'textbox'
              : tag.toLowerCase());
      const checked =
        e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.getAttribute('aria-checked') === 'true';
      // A box that takes typing (a combo box that is a text box is typed in, not chosen from).
      const typed =
        (tag === 'INPUT' && !/^(checkbox|radio)$/.test(e.type)) || tag === 'TEXTAREA' || e.isContentEditable;
      const states = [
        ...(checked ? ['checked'] : []),
        ...(e.disabled ? ['disabled'] : []),
        ...(typed ? ['editable'] : []),
      ];
      const value = 'value' in e && typeof e.value === 'string' ? e.value : undefined;
      // What a person reads: a field's value, else the rendered text (no hidden text, CSS case applied).
      const field = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      // biome-ignore lint/performance/useDomNodeTextContent: the rendered text a person sees
      const text = field ? (value ?? '') : (e as HTMLElement).innerText.trim();
      return { role, states, value, text };
    })
    .catch(() => ({ role: '', states: [] }));
}

/** The words of the visible markers attached to an element: linked by aria-errormessage or
 * aria-describedby, or placed next to it (siblings and the field's container, up to two levels). */
async function markersOf(
  loc: Locator,
  kind: 'error' | 'warning' | 'info',
): Promise<{ words: string[]; invalid: boolean }> {
  const css = getCategory(MARKER_TYPE[kind])?.css ?? MARKER_CSS[kind];
  return loc.first().evaluate(
    (el, { css, kind }) => {
      const CONTROLS =
        'input:not([type=hidden]), select, textarea, [role="textbox"], [role="combobox"], [role="checkbox"], [role="radio"], [contenteditable="true"]';
      const shown = (n: Element) => {
        const h = n as HTMLElement;
        const r = h.getBoundingClientRect();
        const st = getComputedStyle(h);
        return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
      };
      const words = (n: Element) => ((n as HTMLElement).innerText ?? n.textContent ?? '').trim();
      const found = new Set<Element>();
      const root = el.getRootNode() as Document | ShadowRoot;
      const ids = [
        ...(kind === 'error' ? (el.getAttribute('aria-errormessage') ?? '').split(/\s+/) : []),
        ...(el.getAttribute('aria-describedby') ?? '').split(/\s+/),
      ].filter(Boolean);
      for (const id of ids) {
        const m = root.getElementById?.(id) ?? document.getElementById(id);
        if (!m || !shown(m) || !words(m)) continue;
        // A linked error message counts as an error; a description counts only when it looks the part.
        const viaError = kind === 'error' && el.getAttribute('aria-errormessage')?.split(/\s+/).includes(id);
        if (viaError || m.matches(css) || m.querySelector(css)) found.add(m);
      }
      let box: Element | null = el.parentElement;
      for (let k = 0; box && k < 2; k++, box = box.parentElement) {
        for (const m of Array.from(box.querySelectorAll(css))) {
          if (m === el || m.contains(el) || el.contains(m)) continue;
          // Not another field's marker: the control nearest before it (or, failing that, after it) is this one.
          const ctrls = Array.from(box.querySelectorAll(CONTROLS));
          const before = ctrls.filter((c) => c.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING);
          const near = before.length
            ? before[before.length - 1]
            : ctrls.find((c) => m.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING);
          if (near && near !== el && !el.contains(near) && !near.contains(el)) continue;
          if (shown(m) && words(m)) found.add(m);
        }
        if (found.size) break;
      }
      const out = [...found].filter((m) => ![...found].some((o) => o !== m && o.contains(m)));
      return {
        words: out.map(words),
        invalid: kind === 'error' && el.getAttribute('aria-invalid') === 'true',
      };
    },
    { css, kind },
    { timeout: READ_MS },
  );
}
