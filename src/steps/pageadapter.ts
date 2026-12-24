// The surface given by a Playwright page: an element is found in the frame (the page's one capture
// of the moment) by the one engine, as a driver finds (`pagefind.ts`), and held by a locator; its
// real mouse and keyboard give the input (`giveGesture`, the one way a browser takes a gesture),
// through Playwright, whose checks before input run in its own isolated world. What a person sees
// of an element is read from the frame. A test's `pb()` uses it. Where the mouse is on each page is
// kept here, for a mouse path that starts where the last gesture left it.
import type { Locator, Page } from '@playwright/test';
import type { NamedElement } from '../data/index.ts';
import {
  aimed,
  buttonGesture,
  type Gesture,
  type MayWait,
  type MousePath,
  withHands,
} from '../driver/index.ts';
import { goneSaid, readsMember, saidRead, WHY_GONE } from '../lexicon/index.ts';
import {
  dragIt,
  giveGesture,
  goInHistory,
  noPointer,
  orCalledOff,
  turnWheel,
} from '../driver-browser/index.ts';
import { recordEvent } from '../records/index.ts';
import { mayRun, PbError } from '../registry/index.ts';
import { reachOf } from '../settings/index.ts';
import { type LookMode, unreached } from '../snapshot/index.ts';
import { pageFrame } from './capture.ts';
import { isStandIn } from './canvasfind.ts';
import { inReach, switchedOff, usesEnabled } from './finder.ts';
import { type StepAction, type Target, targetLabel } from './grammar.ts';
import { giveText, wentTo } from './given.ts';
import {
  drawnAway,
  drawnOff,
  foundNow,
  givenHeld,
  holdSame,
  isHeld,
  nodeLeft,
  nodeNow,
  pressedAt,
  ready,
  readyBy,
  spotNow,
  wasOff,
} from './pagefind.ts';
import { lookOf, seenOf, shownList, takesTyping } from './seen.ts';
import type { OwnDialog, Seen, Surface } from './surface.ts';
import { workedHere } from './turns.ts';
import { givenInTurn } from './whenfree.ts';
import { openAsks } from '../watch/index.ts';
import { stepInput } from './watching.ts';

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

/** The spot `on` an element of the page, or its centre, scrolled into view; undefined for a stand-in with no box. */
async function centreOf(
  l: Locator,
  timeout?: number,
  on?: { x: number; y: number },
): Promise<{ x: number; y: number } | undefined> {
  try {
    await l.scrollIntoViewIfNeeded({ timeout });
    const b = await l.boundingBox({ timeout });
    return b ? { x: b.x + (on?.x ?? b.width / 2), y: b.y + (on?.y ?? b.height / 2) } : undefined;
  } catch {
    return undefined;
  }
}

/** What the page adapter is given by the runner: its finding in the frame, the context in force, the mode and the time. */
interface PageSide {
  each(a: StepAction, thing: Target, visit: (l: Locator) => Promise<unknown>): Promise<void>;
  /** How many elements a thing names now. */
  count(thing: Target): Promise<number>;
  /** The elements a thing names now, in the mode given (the first is `it` after). */
  now(thing: Target, mode?: LookMode): Promise<Locator[]>;
  /** Why a thing not found may stand somewhere else. */
  elsewhere(thing: Target): Promise<string | undefined>;
  /** What a check found, as `it` and `them` for the phrase after. */
  them(locs: Locator[]): Promise<void>;
  /** How many of those `it` stands for no locator holds, since they were gone when it was to. */
  gone(): Promise<number>;
  /** Of how many that are there one of those could be any, where nothing tells which. */
  mayBe(): Promise<number>;
  /** An element kept with the words that find it again, where the line looks. */
  kept(l: Locator, words: string, type?: string): Promise<NamedElement>;
  /** The first element inside one that a query names. */
  inside(l: Locator, q: string): Promise<Locator | undefined>;
  /** Whether an element is one of these types (the first that it is). */
  isA(l: Locator, types: readonly string[]): Promise<string | undefined>;
  /** The browser's own last dialog. */
  dialog(): OwnDialog | undefined;
  /** Told as an input is given to the page. */
  gives(): void;
  /** The context's element (`in the "Notes" Textbox, …`), if any. */
  root(): Locator | undefined;
  mode: 'human' | 'full';
  timeout?: number;
  /** The phrase looks once: a disabled element is not waited for until it is enabled. */
  once?: boolean;
}

/** What the line that found an element calls it. */
const called = new WeakMap<Locator, string>();

/** How often one that is switched off is looked at again (ms). */
const GAP = 100;

/** What the page did with an input, as a line of the step's log. */
const logs = (msg: string): void => void recordEvent({ type: 'log', level: 'info', msg });

/** The page's surface. */
export function pageSurface(page: Page, side: PageSide): Surface<Locator> {
  const { mode, timeout } = side;
  const full = mode === 'full';
  // Full mode has one that hid since too.
  const nodeOn = full ? nodeLeft : nodeNow;
  const off = async (l: Locator): Promise<PbError> => {
    const n = (await nodeOn(l))?.node;
    return switchedOff(called.get(l) ?? (n ? `${n.role} "${n.name}"` : 'it'));
  };
  /** Whether one is switched off now: a drop-down as the page draws it, any other as the browser has it too. */
  const isOff = async (l: Locator): Promise<boolean> =>
    !!(await nodeOn(l))?.node.states.includes('disabled') &&
    (drawnOff(l) || !(await l.isEnabled({ timeout })));
  /** One that is switched off is waited for with the hands free: another line may be what switches it on. */
  const enabled = async (l: Locator): Promise<void> => {
    const until = Date.now() + (timeout ?? 5000);
    while (await isOff(l)) {
      if (Date.now() >= until) throw await off(l);
      await page.waitForTimeout(GAP);
    }
  };
  /** Whether one would take an input as it stands now: it is there, in reach and switched on. */
  const takes = async (l: Locator, g: Gesture): Promise<boolean> => {
    if (!isHeld(l)) return true;
    const at = await nodeOn(l);
    return !!at && (full || inReach(at.node, true)) && !(usesEnabled(g) && (await isOff(l)));
  };
  /**
   * Give an input once the page's mouse and keyboard are free. Where another line had them first the page may be
   * another by then, so what the input goes to is asked again, and waited for with the hands free.
   */
  const whenFree = async (
    to: Locator[],
    g: Gesture,
    give: (waits?: MayWait) => Promise<void>,
  ): Promise<void> => {
    const ready = async () => {
      for (const l of to) if (!(await takes(l, g))) return false;
      return true;
    };
    const button = buttonGesture(g) ? g.pointer : undefined;
    const now = (waits?: MayWait) => stepInput(page, () => give(waits));
    const first = await withHands(page, (hands) => givenInTurn(hands, ready, now), button);
    if (first) return;
    const until = Date.now() + (timeout ?? 5000);
    while (Date.now() < until) {
      if (!(await ready())) await page.waitForTimeout(GAP);
      else if (await withHands(page, (hands) => givenInTurn(hands, ready, now))) return;
    }
    // Its time is up: Playwright says what it waited for.
    await withHands(page, () => now());
  };
  /** Its pin is set first: one the page draws away before that is waited for, as its input is after it. */
  const there = async (l: Locator) => {
    if (!(await readyBy(l, Date.now() + (timeout ?? 5000), full)))
      throw new PbError('E_STALE_REF', goneSaid(1, 1), { possibleCause: WHY_GONE });
  };
  /** Why no pointer gets to one that full mode has all the same; undefined of any other. */
  const awayNow = async (l: Locator): Promise<string | undefined> => {
    const n = full ? (await nodeOn(l))?.node : undefined;
    return n && unreached(n);
  };
  const giveInput: Surface<Locator>['input'] = async (to, given) => {
    if (to) await there(to);
    if (to && side.once && usesEnabled(given) && !(await to.first().isEnabled({ timeout })))
      throw new PbError('E_STATE', 'it is disabled now');
    if (to && usesEnabled(given) && (wasOff(to) || (await awayNow(to)) !== undefined)) await enabled(to);
    await whenFree(to ? [to] : [], given, (waits) => giveNow(to, given, waits));
  };
  /** The same with the hands on the page: where it goes is told as the page is now. */
  const giveNow = async (to: Locator | undefined, given: Gesture, waits?: MayWait): Promise<void> => {
    // Keys go one by one: some may be in where the rest find nothing.
    if (!('pointer' in given)) workedHere();
    // What full mode reaches where no pointer does is given its press itself, never silently one that lands
    // on another thing, or on what is drawn for it.
    const away = to && (await awayNow(to));
    const aim = to ? aimed(given, await spotNow(to)) : given;
    const g = away === undefined ? aim : { ...aim, away };
    if (to) wentTo(page, foundNow(to)?.node);
    const at = to && 'pointer' in g && away === undefined ? pressedAt(to) : to;
    if ('pointer' in g && g.pointer === 'move' && g.by) {
      const from = (await mousePoint(page)) ?? { x: 0, y: 0 };
      return moveAlong(page, { x: from.x + g.by.x, y: from.y + g.by.y }, 'straight');
    }
    if (at && 'pointer' in g && g.pointer === 'move' && !g.at && turns(g.path ?? 'straight')) {
      if (await moveTurning(page, at, g.path ?? 'straight', timeout)) return;
    }
    const node = async () => {
      const found = at && (await nodeOn(at));
      return found?.driver.outsideNode(found.node.ref);
    };
    const give = (what: typeof g) => {
      const giving = () => giveGesture(page, at, what, timeout, node, waits);
      return at && at === to ? givenHeld(at, giving) : giving();
    };
    if ('text' in g) {
      await giveText(g.text, { page, to: to && g.text ? (await nodeOn(to))?.node : undefined }, (untold) =>
        give({ ...g, untold, noted: logs }),
      );
    } else await give(g);
    // Where the mouse ends up, for a mouse path that starts here.
    if (at && 'pointer' in g && away === undefined) mouseAt.set(page, at);
  };
  /** Input on an element that Playwright waited for in vain, since it is switched off, says so. */
  const given: Surface<Locator>['input'] = async (to, g) => {
    await giveInput(to, g).catch(async (e: Error) => {
      throw to && e.name === 'TimeoutError' && /is not enabled/.test(e.message) ? await off(to) : e;
    });
    workedHere();
  };
  const giveDrag: NonNullable<Surface<Locator>['drag']> = async (what, to, path) => {
    await there(what);
    if (!('by' in to)) await there(to);
    await whenFree('by' in to ? [what] : [what, to], { pointer: 'move' }, (waits) =>
      dragNow(what, to, path, waits),
    );
  };
  const dragNow = async (
    what: Locator,
    to: Locator | { by: { x: number; y: number } },
    path: MousePath,
    waits?: MayWait,
  ): Promise<void> => {
    // Said before the button goes down: nothing would let it go.
    const away = (await awayNow(what)) ?? ('by' in to ? undefined : await awayNow(to));
    if (away !== undefined) throw noPointer(away);
    const from = pressedAt(what);
    // It is taken hold of, and let go, where a press on each would go.
    const on = await spotNow(what);
    const over = 'by' in to || pressedAt(to) !== to ? undefined : await spotNow(to);
    const drag = (reach: () => Promise<void>, carry: () => Promise<void>) =>
      dragIt(page, from, { reach, carry, on }, timeout);
    if ('by' in to) {
      // By an offset: press, move in steps, let go.
      let end = { x: 0, y: 0 };
      await drag(
        async () => {
          const box = await from.boundingBox({ timeout });
          if (!box) throw new PbError('E_STATE', 'the element has no box to drag');
          const [x, y] = [box.x + (on?.x ?? box.width / 2), box.y + (on?.y ?? box.height / 2)];
          end = { x: x + to.by.x, y: y + to.by.y };
          await page.mouse.move(x, y);
        },
        () => page.mouse.move(end.x, end.y, { steps: 8 }),
      );
      mouseAt.set(page, end);
      return;
    }
    if (turns(path) && (await centreOf(from, timeout)) && (await centreOf(to.first(), timeout)))
      // Along the path: press, move round the corner, let go.
      return drag(
        async () => moveAlong(page, (await centreOf(from, timeout, on))!, 'straight'),
        async () => moveAlong(page, (await centreOf(to.first(), timeout, over))!, path),
      );
    // Told its place, a thing that shows in part is not brought in whole, which would move what stands with it.
    const placeOn = async (l: Locator, spot: typeof on) => {
      const box = await l.boundingBox({ timeout });
      return { box, position: spot ?? (box ? { x: box.width / 2, y: box.height / 2 } : undefined) };
    };
    // What is dragged waits to be ready, as for a press; where it goes was found in sight, and what is in the hand
    // may lie over it. A list that is dragged by hand wants more than one move on the way.
    await drag(
      async () => {
        const { position } = await placeOn(from, on);
        await orCalledOff(waits, (o) => from.hover({ timeout, position, ...o }));
      },
      async () => {
        const { box, position } = await placeOn(to.first(), over);
        if (box) await page.mouse.move(box.x + position!.x, box.y + position!.y, { steps: 8 });
        await to.hover({ timeout, force: true, position });
      },
    );
  };
  const showNow = async (l: Locator): Promise<void> => {
    if (full) {
      const at = await ready(l, full);
      return stepInput(page, () => at.scrollIntoViewIfNeeded({ timeout }));
    }
    // A person turns the wheel over each box that keeps it out of view, from the page inwards, until
    // it shows: the frame says over which (the page, a list, a frame's window) and how far.
    let before: string | undefined;
    for (let k = 0; k < 30; k++) {
      const at = await nodeNow(l);
      const turn = at?.node.reveal?.find((r) => r.action === 'scroll');
      if (!at?.node.box || !turn) return;
      const stands = `${at.node.box.x},${at.node.box.y}`;
      const box = turn.target === 'page' ? undefined : at.snap.byRef.get(turn.target);
      const over = box?.box;
      if (over) {
        // The middle of what shows of the box.
        const [w, h] = [at.snap.viewport.w, at.snap.viewport.h];
        const middle = (from: number, size: number, end: number) =>
          (Math.max(0, from) + Math.min(end, from + size)) / 2;
        const to = { x: middle(over.x, over.w, w), y: middle(over.y, over.h, h) };
        await page.mouse.move(to.x, to.y);
        mouseAt.set(page, to);
      } else if (stands === before) {
        // The mouse is over a box that takes the wheel for itself: at the page's edge, the page has it.
        await page.mouse.move(2, 2);
        mouseAt.set(page, { x: 2, y: 2 });
      }
      before = stands;
      const own =
        turn.own && box
          ? (await holdSame(page, { ...at, node: box }, Date.now() + (timeout ?? 0))).loc
          : undefined;
      // A page may load what comes into view: that is the step's, as what any input brings is.
      await stepInput(page, async () => {
        await turnWheel(page, turn.dx ?? 0, turn.dy ?? 0, own);
        await page.waitForTimeout(30);
      });
    }
  };
  return {
    // Found in the frame, acted on through Playwright, whose checks run in its own isolated world.
    level: 'isolated',
    tags: ['browser'],
    frame: async () => (await pageFrame(page)).snap,
    each: (a, thing, visit) =>
      side.each(a, thing, (l) => {
        if (!('it' in thing)) called.set(l, targetLabel(thing));
        return visit(l);
      }),
    count: (_a, thing) => side.count(thing),
    now: (_a, thing, m) => side.now(thing, m),
    them: (locs) => side.them(locs),
    gone: () => side.gone(),
    mayBe: () => side.mayBe(),
    elsewhere: (thing) => side.elsewhere(thing),
    seen: (l) => seenOnPage(l, nodeOn),
    // One of a set is read where it was found until it is acted on, the page's frame being the same for all.
    told: (l) => seenOnPage(l, nodeOn),
    kept: (l, words, type) => side.kept(l, words, type),
    inside: (l, q) => side.inside(l, q),
    // A dialog's own show() or close() is a script in the page's own world.
    async own(l, how) {
      mayRun(`${how === 'show' ? 'showing' : 'closing'} a dialog its own way`, 'page', reachOf('steps'));
      // The element as a handle (found in Playwright's isolated world), the script in the page's own.
      const el = await (await ready(l, full)).first().elementHandle({ timeout });
      await el.evaluate(
        (d, h) => (h === 'show' ? (d as HTMLDialogElement).show() : (d as HTMLDialogElement).close()),
        how,
      );
      await el.dispose();
    },
    where: async () => ({ url: page.url(), title: await page.title() }),
    isA: (l, types) => side.isA(l, types),
    // The step's input: the rows and requests it causes are the step's on the test's watch.
    input(at, g) {
      side.gives();
      return given(at, g);
    },
    drag(from, to, path) {
      side.gives();
      return giveDrag(from, to, path).then(workedHere);
    },
    async look(l) {
      const at = await nodeOn(l);
      wentTo(page, at?.node);
      return at ? lookOf(at.node, at.snap) : { role: '', states: [] };
    },
    drawnAway,
    async list(l) {
      const at = await nodeOn(l);
      const until = () => Date.now() + (timeout ?? 0);
      return (
        at &&
        shownList(at.snap, at.node, async (node) => (await holdSame(page, { ...at, node }, until())).loc)
      );
    },
    asks: (counts) => openAsks(page, counts),
    show: (l) => withHands(page, () => showNow(l)),
    async here() {
      // The context's element, when it takes text.
      const root = side.root();
      if (!root) return undefined;
      const at = await nodeNow(root);
      return at && takesTyping(at.node) ? root : undefined;
    },
    page: {
      goto: (u) => page.goto(u),
      back: () => goInHistory(page, 'back'),
      forward: () => goInHistory(page, 'forward'),
      reload: () => page.reload(),
      dialog: () => side.dialog(),
    },
  };
}

/** What a person sees of an element on the page now, read from the frame; undefined when it is not there. */
async function seenOnPage(l: Locator, nodeOn: typeof nodeNow): Promise<Seen | undefined> {
  if (isStandIn(l)) return standIn(l);
  const at = foundNow(l) ?? (await nodeOn(l));
  return at && seenOf(at.snap, at.node);
}

/** Text drawn on a canvas: what its stand-in can say. */
async function standIn(l: Locator): Promise<Seen | undefined> {
  if (!(await l.count().catch(() => 0))) return undefined;
  const norm = (x: string | null) => (x ?? '').replace(/\s+/g, ' ').trim();
  const text = norm(
    await Promise.resolve()
      .then(() => l.textContent())
      .catch(() => ''),
  );
  return {
    tag: '',
    text,
    holds: () => text,
    says: () => [text],
    why: async () => undefined,
    // It is a Text, by the words drawn there.
    isA: (types) => types.find((type) => /^text$/i.test(type)),
    async state(word) {
      if (word === 'visible' || word === 'displayed') return l.isVisible();
      if (word === 'hidden' || word === 'invisible') return l.isHidden();
      throw new PbError('E_UNSUPPORTED', `"${word}" cannot be checked of text on a canvas`);
    },
    read(as) {
      if (!readsMember(as)) return { value: text };
      throw new PbError('E_UNSUPPORTED', `the ${saidRead(as as string)} cannot be read of text on a canvas`);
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
  // Still there and shown when the mouse arrives, as the frame has it now.
  const now = await nodeNow(l);
  if (!now || now.node.level !== 'visible')
    throw new PbError('E_STATE', `the mouse went ${path} and the element was gone when it arrived`, {
      possibleCause: `this may be because the path went over something that closed what was open (${path === 'horizontally' ? 'vertically' : 'horizontally'} or straight goes another way)`,
    });
  mouseAt.set(page, l);
  return true;
}
