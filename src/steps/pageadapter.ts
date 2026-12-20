// The surface given by a Playwright page: its locators find, its real mouse and keyboard give the
// input (`giveGesture`, the one way a browser takes a gesture), and its frame is the page's one
// capture of the moment. A test's `pb()` uses it. Where the mouse is on each page is kept here,
// for a mouse path that starts where the last gesture left it.
import type { Locator, Page } from '@playwright/test';
import type { MousePath } from '../driver/index.ts';
import { giveGesture } from '../driver-browser/index.ts';
import { PbError } from '../registry/index.ts';
import { frameNodeOf, pageFrame } from './capture.ts';
import { isStandIn } from './closedfind.ts';
import type { StepAction, Target } from './grammar.ts';
import { lookOf, seenOf } from './seen.ts';
import type { Look, Seen, Surface } from './surface.ts';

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
    frame: async () => (await pageFrame(page)).snap,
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

/** What a person sees of an element on the page now, read from the frame; undefined when it is not there. */
async function seenOnPage(l: Locator): Promise<Seen | undefined> {
  if (isStandIn(l)) return standIn(l);
  const at = await frameNodeOf(l, READ_MS);
  return at && seenOf(at.snap, at.node);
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

/** An element's role, states and value, read from the frame. */
async function lookAt(l: Locator): Promise<Look> {
  const at = await frameNodeOf(l, READ_MS);
  return at ? lookOf(at.node, at.snap.heldValue(at.node)) : { role: '', states: [] };
}
