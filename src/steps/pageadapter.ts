// The surface given by a Playwright page: its locators find, its real mouse and keyboard give the
// input (`giveGesture`, the one way a browser takes a gesture), and its frame is the page's one
// capture of the moment. A test's `pb()` uses it. Where the mouse is on each page is kept here,
// for a mouse path that starts where the last gesture left it.
import type { Locator, Page } from '@playwright/test';
import type { MousePath } from '../driver/index.ts';
import { giveGesture } from '../driver-browser/index.ts';
import { PbError } from '../registry/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import { pageCapture } from './capture.ts';
import type { StepAction, Target } from './grammar.ts';
import type { Look, Surface } from './surface.ts';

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
    },
  };
}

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
