// A page's finding: in the frame, by the one engine (`finder.ts`), as a driver finds. What is found
// is a node of the frame; Playwright gives the input, on a locator that holds the node's element by
// its identity in the pb= engine's isolated world (`pagequery.ts`): the same element while it is
// there, else the trusted list in its order. Nothing is written into the page. Text drawn on a canvas,
// which only the frame holds, is a stand-in that acts where it is drawn (`canvasfind.ts`).
import type { Frame, Locator, Page } from '@playwright/test';
import {
  backendOf,
  backendOfFound,
  type BrowserDriver,
  CalledOff,
  engineIn,
  inMiddleOf,
} from '../driver-browser/index.ts';
import type { ElementHeld } from '../data/index.ts';
import { withHands } from '../driver/index.ts';
import { own } from '../own/index.ts';
import { PbError } from '../registry/index.ts';
import { currentSettings } from '../settings/index.ts';
import {
  badgeCss,
  type Identity,
  IDENTITY_KEYS,
  ofThisDocument,
  mayBe,
  outOfSight,
  reanchor,
  replay,
  type Snapshot,
  type SNode,
  pressOn,
  type WasTold,
} from '../snapshot/index.ts';
import { feedOf, type HolderName, type WentIn } from '../watch/index.ts';
import { onlyScrolled, pageFrame } from './capture.ts';
import { pinEngine } from './pagequery.ts';
import { standInFor } from './canvasfind.ts';
import { type DriverHost, type Finder, type FinderOptions, finder } from './finder.ts';
import { frameOn, HeldNode, identityIn, trusted } from './held.ts';
import { ledOf, ledTo } from './led.ts';
import { holdFrame } from './heldframe.ts';
import { trustedKeys } from './profiles.ts';
import { elementHeld } from './seen.ts';
import { stepInput } from './watching.ts';

/** A page as the finder's host: its frame is the page's one capture of the moment (`pageFrame`). */
function pageHost(page: Page): DriverHost {
  const h: DriverHost = {
    // Set by the first frame read; every use comes after one.
    driver: undefined as unknown as DriverHost['driver'],
    kind: 'browser',
    cwd: process.cwd(),
    page,
    keepsFrames: true,
    async snap() {
      const f = await pageFrame(page);
      h.driver = f.driver;
      h.last = f.snap;
      return f.snap;
    },
    // The element is the page's own and shows whole, nothing in front of its middle: no second read.
    async scrolledTo(snap, n) {
      const id = /^n\d+$/.test(n.ref) ? backendOf(n.ref) : undefined;
      if (id === undefined || !(await onlyScrolled(page, snap))) return false;
      const hit = await own('find', () => inMiddleOf(page, id)).catch(() => undefined);
      const at = hit === undefined ? undefined : snap.byRef.get(`n${hit}`);
      return !!at && n.el.contains(at.el);
    },
    // What it scrolls or opens to show a thing is the step's input too: a page may load what comes into view.
    input: (fn, button) => withHands(page, (hands) => stepInput(page, () => fn(hands)), button),
  };
  return h;
}

/** A page to hold elements on, with its frame of now. */
export async function hostOf(page: Page): Promise<DriverHost> {
  const h = pageHost(page);
  await h.snap();
  return h;
}

/** The finder on a page, in the place `state` gives (what a context scoped, what `it` is). */
export function pageFinder(page: Page, o: FinderOptions): { find: Finder; host: DriverHost } {
  const host = pageHost(page);
  return { find: finder(host, o), host };
}

/** What a held locator stands for: the node's ref in the frame it was found in, and its identity. */
interface Held {
  page: Page;
  /** The frame the pin is held in. */
  frame: Frame;
  ref: string;
  /** Its keys; those of one held for later are taken once another frame is asked for it. */
  id?: Identity;
  /**
   * A step acted on it, and the pin took its keys again where it was then (`retake`): the pin says
   * which element of the frame it is, when a frame is next asked for it.
   */
  acted?: boolean;
  /** The pin taking its keys again now. */
  taking?: Promise<void>;
  /** Its pin is not set, and nothing asked for the element itself since (`ready`): where it was found. */
  later?: NodeNow;
}

const keysOf = (h: Held): Identity => (h.id ??= identityNow(h.later!));

/** Each page's held nodes, by their pin's id. They go with the page: no list of the process holds one. */
const HELD = new WeakMap<Page, Map<string, Held>>();
/** Those held for later, for as long as something has their locator. */
const LATER = new WeakMap<Locator, Held>();
let pinSeq = 0;

/**
 * The engine body that holds the element it is chained on, under the trusted list in force (the
 * profile's order over `IDENTITY_KEYS`) and the identity setting's limits. `anew`, a number higher than any
 * before, has a pin that is set hold another element.
 */
function pinSetter(id: string, is?: Identity, anew = 0): string {
  const set = currentSettings().identity as Partial<{ rows: number; spots: number }> | undefined;
  const lim = { rows: set?.rows ?? 3000, spots: set?.spots ?? 60 };
  return JSON.stringify({
    pinSet: id,
    cfg: {
      order: trustedKeys(IDENTITY_KEYS),
      groupMax: lim.rows,
      spotMax: lim.spots,
      badge: badgeCss(),
    },
    ...(is ? { led: is.fingerprint.led, was: wasTold(is) } : {}),
    ...(anew ? { anew } : {}),
  });
}

/** What an element said in the frame it was found in: the page may have written another thing into it since. */
const wasTold = ({ fingerprint: { own, told, amid, stands } }: Identity): WasTold => ({
  own,
  ...(told ? { told } : {}),
  ...(amid ? { amid } : {}),
  stands: stands.map(({ kind, up, own, told }) => ({ kind, up, own, ...(told ? { told } : {}) })),
});

/** The pin a locator made here holds its element by, or undefined for any other. */
const pinOf = (l: Locator): string | undefined => /\{"pin":"(p\d+)"\}/.exec(String(l))?.[1];

/** The held node behind a locator made here, or undefined for any other. */
function heldOf(l: Locator): Held | undefined {
  const id = pinOf(l);
  return LATER.get(l) ?? (id === undefined ? undefined : HELD.get(l.page())?.get(id));
}

/** The page a held locator's element is on. */
export const pageOfHeld = (l: Locator): Page | undefined => heldOf(l)?.page;

/** Whether a locator holds a node found in the frame. */
export const isHeld = (l: Locator): boolean => !!heldOf(l);

/** The frame each held element was found in, and its ref there. */
const found = new WeakMap<Locator, { frame: () => Snapshot; ref: string }>();

/** One of several from here on: the frame it was found in is let go, and its pin tells it. */
export const letGo = (l: Locator): void => void found.delete(l);

/** What a held element held when it was found, as the type given: all there is to say of it once it is gone. */
export function whenFound(l: Locator, type?: string): ElementHeld | undefined {
  const at = found.get(l);
  const snap = at?.frame();
  return snap && elementHeld(snap, snap.node(at!.ref), type);
}

/**
 * The element a node of the frame is, as a locator for input: held by a pin (inside a closed shadow
 * root too), or a stand-in for text on a canvas.
 */
export async function hold(page: Page, snap: Snapshot, driver: BrowserDriver, n: SNode): Promise<Locator> {
  const l = await own('hold', () => holdNode(page, snap, driver, n));
  found.set(l, { frame: () => snap, ref: n.ref });
  const { ref, spot } = pressOn(snap, n);
  if (n.press) pressed.set(l, await own('hold', () => holdNode(page, snap, driver, snap.node(ref))));
  if (spot) spots.add(l);
  return l;
}

/**
 * Whether a held drop-down was switched off when it was found, where a press on it goes to what the page
 * draws, which takes one all the same: told by that frame, with no look at the page.
 */
export function drawnOff(l: Locator): boolean {
  const at = found.get(l);
  const n = at?.frame().node(at.ref);
  return !!n && n.role === 'combobox' && !!(n.list || n.press) && n.states.includes('disabled');
}

/** Whether a held element was switched off when it was found: told by that frame, with no look at the page. */
export function wasOff(l: Locator): boolean {
  const at = found.get(l);
  return !!at?.frame().node(at.ref).states.includes('disabled');
}

/** The held drawing of a control the page draws itself, by the control's locator. */
const pressed = new WeakMap<Locator, Locator>();

/** Where the mouse goes for a held element: the element, or what the page draws for it. */
export const pressedAt = (l: Locator): Locator => pressed.get(l) ?? l;

/** The held elements the mouse went to a spot of when they were found, not to their middle. */
const spots = new WeakSet<Locator>();

/** The spot of a held element the mouse goes to now, where that is not its middle. */
export async function spotNow(l: Locator): Promise<SNode['spot']> {
  const at = spots.has(l) ? await nodeNow(l) : undefined;
  return at && pressOn(at.snap, at.node).spot;
}

/**
 * The same for one of many a check only reads: held by its identity in the frame alone, and pinned when
 * a phrase asks for the element itself (`ready`). One in a frame of the page, one the
 * page draws itself and text on a canvas are held at once.
 */
export function holdLater(page: Page, snap: Snapshot, driver: BrowserDriver, n: SNode): Promise<Locator> {
  if (!/^n\d+$/.test(n.ref) || n.press || n.el.hasAttribute('data-pb-canvas'))
    return hold(page, snap, driver, n);
  return Promise.resolve(byItself(page, { snap, driver, node: n }));
}

/** An element held by its identity alone, in the frame it was found in: nothing is set on the page. */
function byItself(page: Page, later: NodeNow): Locator {
  const frame = page.mainFrame();
  const loc = frame.locator(pinSelector(frame, `p${++pinSeq}`));
  const { snap, node } = later;
  LATER.set(loc, { page, frame, ref: node.ref, later });
  found.set(loc, { frame: () => snap, ref: node.ref });
  return loc;
}

/**
 * What a look found, held for the phrase after: where the page drew it anew right then, the same thing as it is
 * now. One that went was there for that look all the same: it is held by its identity alone, and told as gone.
 */
export async function holdSeen(page: Page, found: NodeNow): Promise<Locator> {
  const held = heldAt(found);
  let at: NodeNow | undefined = found;
  const loc = await heldThrough(
    async () => {
      const now = at;
      at = undefined;
      return now ?? sameNow(page, held);
    },
    (x) => hold(page, x.snap, x.driver, x.node),
  );
  return loc ?? ready(byItself(page, found));
}

/** The same thing in the page's frame now; undefined where it is gone. */
async function sameNow(page: Page, held: HeldNode): Promise<NodeNow | undefined> {
  const { snap, driver } = await pageFrame(page);
  const node = held.in(frameOn({ driver, last: snap }, snap))[0];
  return node && { snap, node, driver };
}

/** Where one held for later was found: a check reads each of a set in the frame it found the set in. */
export const foundNow = (l: Locator): NodeNow | undefined => heldOf(l)?.later;

/**
 * A held locator with its pin set, so that Playwright finds its element. One that is not there now has none: it
 * is held by its identity alone, and its pin is set once it is asked for again and is there.
 */
export async function ready(l: Locator, left = false): Promise<Locator> {
  const h = LATER.get(l);
  if (!h) return l;
  const id = pinOf(l)!;
  const set = await heldThrough(
    async () => (await nodeOf(l, h)) ?? (left ? hidNow(h) : undefined),
    (at) => own('hold', () => pin(at.driver, at.node.ref, keysOf(h), id)),
  );
  h.id = keysOf(h);
  h.later = undefined;
  if (!set) return l;
  keep(id, h);
  LATER.delete(l);
  return l;
}

/** The same for one that is given its input: waited for until it is there. False where the time is up. */
export async function readyBy(l: Locator, until: number, left = false): Promise<boolean> {
  for (;;) {
    await ready(l, left);
    if (!LATER.has(l)) return true;
    if (Date.now() >= until) return false;
    await new Promise((r) => setTimeout(r, 40));
  }
}

/**
 * Set a pin on a node's element, in its own frame: the locator on it gives the same element for as long
 * as its page has it, drawn anew too, by the identity check in the page's isolated world.
 */
async function pin(
  driver: BrowserDriver,
  ref: string,
  is: Identity | undefined,
  id = `p${++pinSeq}`,
): Promise<{ id: string; frame: Frame; loc: Locator }> {
  const { frame, count } = await driver.ask(ref, pinEngine(), pinSetter(id, is));
  if (!count)
    throw new PbError('E_STALE_REF', `${ref} is gone`, {
      possibleCause: 'the page may have changed since it was found (it is found again on the next step)',
    });
  return { id, frame, loc: frame.locator(pinSelector(frame, id)) };
}

/** A session's element, given its input as a test's is: through a pin that follows it when the page draws it again. */
export async function followed(
  driver: BrowserDriver,
  snap: Snapshot | undefined,
  ref: string,
  timeout: number,
): Promise<Pinned> {
  const node = snap?.byRef.get(ref);
  const is = snap && node && identityNow({ snap, driver, node });
  const at = await pin(driver, ref, is);
  driver.actThrough(ref, at.loc, timeout);
  return { ...at, driver: async () => driver };
}

/** An element of a page, held by a pin. */
interface Pinned {
  id: string;
  loc: Locator;
  /** The driver that read the frame an element was just found in. */
  driver(): Promise<BrowserDriver>;
}

/** The same for an element of a test's page: itself, or what the phrase that found it names. */
export async function givenHeld<T>(l: Locator, give: () => Promise<T>): Promise<T> {
  const id = pinOf(l);
  if (id === undefined) return give();
  const driver = async () => (await pageFrame(l.page())).driver;
  return givenTo({ id, loc: l, driver }, give, async () => (await nodeNow(l)) ?? byWords.get(l)?.());
}

/** How often, in ms, an element that waits for its input is looked for, and how many looks without it say that it is gone. */
const GONE = { every: 100, looks: 2 };

/**
 * Give a pinned element its input. One the page draws away while the input waits for it is what `now` gives: itself
 * in the next page, which its pin does not go into, or, with nothing that tells which one it is, what the phrase's
 * own words name then. Its pin holds that one from there on: nothing was given to the one that is gone.
 */
export async function givenTo<T>(at: Pinned, give: () => Promise<T>, now: Named): Promise<T> {
  let given = false;
  let wake = () => {};
  let gone = 0;
  const watch = async () => {
    for (;;) {
      await new Promise<void>((r) => {
        wake = r;
        setTimeout(r, GONE.every);
      });
      if (given) return;
      gone = (await at.loc.count()) ? 0 : gone + 1;
      if (given || gone < GONE.looks) continue;
      const it = await now();
      if (given || !it) continue;
      const driver = await at.driver();
      const is = identityNow({ ...it, driver });
      await driver.ask(it.node.ref, pinEngine(), pinSetter(at.id, is, ++pinSeq));
      const kept = HELD.get(at.loc.page())?.get(at.id);
      if (kept) keep(at.id, { ...kept, ref: it.node.ref, id: is, acted: false });
      gone = 0;
    }
  };
  // What goes wrong in looking is not the input's: it fails by itself where nothing is found.
  const watching = watch().catch(() => {});
  try {
    return await give();
  } catch (e) {
    if (gone < GONE.looks || e instanceof CalledOff) throw e;
    throw new PbError('E_STALE_REF', 'it was removed while its input waited for it to be ready', {
      possibleCause:
        'this may be because the page removed it, or drew it again with nothing that tells it from others (no id, no row key, no words of its own); a step that names it again finds it fresh',
    });
  } finally {
    given = true;
    wake();
    await watching;
  }
}

async function holdNode(page: Page, snap: Snapshot, driver: BrowserDriver, n: SNode): Promise<Locator> {
  const standIn = await standInFor(page, driver, n);
  if (standIn) return standIn;
  const is = identityNow({ snap, driver, node: n });
  const { id, frame, loc } = await pin(driver, n.ref, is);
  keep(id, { page, frame, ref: n.ref, id: is });
  return loc;
}

const identityNow = ({ snap, driver, node }: NodeNow): Identity =>
  identityIn(snap, node, driver.liveOf?.(), ledOf(node)?.());

/** A page that stays open for long keeps the last pins of its steps, not all of them. */
function keep(id: string, h: Held): void {
  const pins = HELD.get(h.page) ?? new Map<string, Held>();
  HELD.set(h.page, pins.set(id, h));
  if (pins.size > 5000) pins.delete(pins.keys().next().value!);
}

/** The selector that gives a pin's element in its frame. */
const pinSelector = (frame: Frame, id: string): string =>
  `${engineIn(pinEngine(), frame)}=${JSON.stringify({ pin: id })}`;

/**
 * The node a held locator stands for, in the frame now, by the one identity check; undefined when
 * it is gone or the locator was not made here.
 */
export async function nodeNow(l: Locator, look?: PageLook): Promise<NodeNow | undefined> {
  const h = heldOf(l);
  return h && nodeOf(l, h, look);
}

/** An element in the page's frame now, with the driver that read it. */
export type NodeNow = { snap: Snapshot; node: SNode; driver: BrowserDriver };

/** The page as one look has it: several asked of the same look are told as they stood together. */
export type PageLook = Awaited<ReturnType<typeof pageFrame>>;

/** Whether a held element that is not there now is on the page still, out of sight. */
export async function hides(l: Locator, look?: PageLook): Promise<boolean> {
  const h = heldOf(l);
  return !!h && !!(await hidNow(h, look));
}
async function hidNow(h: Held, look?: PageLook): Promise<NodeNow | undefined> {
  const { snap, driver } = look ?? (await pageFrame(h.page));
  const node = outOfSight(snap, keysOf(h), { ...trusted(), liveOf: driver.liveOf?.() });
  return node && { snap, node, driver };
}

/** The node a held locator stands for, one that hid since too: what full mode has, and a check of the past looks back from. */
export async function nodeLeft(l: Locator, look?: PageLook): Promise<NodeNow | undefined> {
  const h = heldOf(l);
  return h && ((await nodeOf(l, h, look)) ?? hidNow(h, look));
}

/** Of how many on the page now a held element could be any, where nothing tells which; 0 where it is told, or gone. */
export async function mayBeNow(l: Locator): Promise<number> {
  const h = heldOf(l);
  return h ? couldBeAny(h) : 0;
}
async function couldBeAny(h: Held): Promise<number> {
  const { snap, driver } = await pageFrame(h.page);
  return mayBe(snap, keysOf(h), { ...trusted(), liveOf: driver.liveOf?.() }).length;
}

/** An element of the page's frame, held by its identity. */
export const heldAt = ({ snap, node, driver }: NodeNow): HeldNode =>
  new HeldNode({ driver, last: snap }, snap, node);

/** An element as it is now, or, where nothing tells it any more, what the words of the phrase that found it name. */
export type Named = () => Promise<Pick<NodeNow, 'snap' | 'node'> | undefined>;

/** The elements a phrase named that its words may name again, while nothing was done to them. */
const byWords = new WeakMap<Locator, Named>();

/**
 * An element found, held for input: where the page drew it again since its frame was read, the same
 * element is found anew and held, or else what the phrase's words name now, until the time is up.
 */
export async function holdSame(
  page: Page,
  found: NodeNow,
  until: number,
  named?: Named,
): Promise<NodeNow & { loc: Locator }> {
  const held = heldAt(found);
  let at = found;
  for (let tries = 1; ; tries++) {
    try {
      const loc = await hold(page, at.snap, at.driver, at.node);
      if (named) byWords.set(loc, named);
      return { ...at, loc };
    } catch (e) {
      if ((e as PbError).code !== 'E_STALE_REF' || (tries > 3 && Date.now() >= until)) throw e;
    }
    await new Promise((r) => setTimeout(r, 40));
    const same = await sameNow(page, held);
    if (same) at = same;
    else if (tries > 1) {
      const now = await named?.();
      if (now) at = { ...now, driver: (await pageFrame(page)).driver };
    }
  }
}

/** How often an element the page draws again while it is taken hold of is looked for, 40 ms apart. */
const LOOKS = 50;

/**
 * Take hold of an element where it is now: one the page drew again between its frame and the hold is looked
 * for in the next frame. Undefined when a frame has it no more.
 */
async function heldThrough<T>(
  now: () => Promise<NodeNow | undefined>,
  take: (at: NodeNow) => Promise<T>,
): Promise<T | undefined> {
  for (let looks = 1; ; looks++) {
    const at = await now();
    if (!at) return undefined;
    try {
      return await take(at);
    } catch (e) {
      if ((e as PbError).code !== 'E_STALE_REF' || looks >= LOOKS) throw e;
    }
    await new Promise((r) => setTimeout(r, 40));
  }
}

/** An element inside a held one, as `pick` finds it in the frame, held for input; undefined when it is not there. */
export const holdInside = (
  l: Locator,
  pick: (at: NodeNow) => SNode | undefined,
): Promise<Locator | undefined> =>
  heldThrough(
    async () => {
      const at = await nodeNow(l);
      const node = at && pick(at);
      return node && { ...at, node };
    },
    (at) => hold(l.page(), at.snap, at.driver, at.node),
  );

async function nodeOf(l: Locator, h: Held, look?: PageLook): Promise<NodeNow | undefined> {
  await h.taking;
  if (h.acted) return follow(l, h, look);
  return replayed(h, look);
}

/** The node by the identity check over the frame now, or the one of a look given. */
async function replayed(h: Held, look?: PageLook): Promise<NodeNow | undefined> {
  const { snap, driver } = look ?? (await pageFrame(h.page));
  // The very frame it was found in.
  if (h.later?.snap === snap) return h.later;
  try {
    const live = driver.liveOf?.();
    const is = keysOf(h);
    const { ref } = own('find', () => replay(snap, is, { ...trusted(), liveOf: live }));
    // Found again: what it is held by follows it, and what led to it.
    h.ref = ref;
    const node = snap.node(ref);
    ledTo(node, () => is);
    return { snap, node, driver };
  } catch {
    return undefined;
  }
}

/**
 * The node of an element a step acted on, in the frame now: the one its pin holds, which took its keys
 * again right after the step. The frame's own keys of it are taken here, once. A pin ends with its
 * document: in the next one the identity check looks for it.
 */
async function follow(l: Locator, h: Held, look?: PageLook): Promise<NodeNow | undefined> {
  const pin = pinSelector(h.frame, pinOf(l)!);
  const backend = await own('hold', () => backendOfFound(h.frame, pin)).catch(() => undefined);
  const { snap, driver } = look ?? (await pageFrame(h.page));
  if (!ofThisDocument(snap, keysOf(h))) {
    h.acted = false;
    return replayed(h, look);
  }
  const ref = backend === undefined ? undefined : h.ref.replace(/n\d+$/, `n${backend}`);
  const node = ref === undefined ? undefined : snap.byRef.get(ref);
  // One that hid since is there no more, as in an app, until it shows again.
  if (!node || (node.level === 'hidden' && keysOf(h).fingerprint.visible)) return undefined;
  h.ref = node.ref;
  const is = own('find', () => reanchor(snap, keysOf(h), node.ref, driver.liveOf?.()));
  h.id = is;
  ledTo(node, () => is);
  h.acted = false;
  return { snap, node, driver };
}

/** Whether the page draws an element away, from here on, before a text is in it: `Surface.drawnAway`. */
type DrawnAway = (it: WentIn) => Promise<boolean>;
async function drawnAwayFrom(frame: Frame, id: string): Promise<DrawnAway> {
  const asked = (body: object) =>
    own('hold', () => frame.locator(`${engineIn(pinEngine(), frame)}=${JSON.stringify(body)}`).count());
  await asked({ pinNote: id }).catch(() => 0);
  const wentIn = await feedOf(frame.page()).goesIn();
  return async (it) => {
    // The parts of a date that a page draws itself are typed one by one, and whoever types them says what was lost.
    const input = 'value' in it;
    if (!(await asked({ pinGone: id, input }).catch(() => 0))) return false;
    const went = await wentIn(it);
    return !went || (!went.whole && (went.gone || input));
  };
}

/** The same of a held locator's element. */
export async function drawnAway(l: Locator): Promise<DrawnAway> {
  const [id, h] = [pinOf(l), heldOf(await ready(l))];
  return id === undefined || !h ? async () => false : drawnAwayFrom(h.frame, id);
}

/** The same of a session's element; undefined where the page has it no more. */
export async function drawnAwayRef(driver: BrowserDriver, ref: string): Promise<DrawnAway | undefined> {
  const at = await pin(driver, ref, undefined).catch(() => undefined);
  return at && drawnAwayFrom(at.frame, at.id);
}

/**
 * After a step on a held element, its keys are taken again where it is now: found by its identity
 * anywhere, else, after a drag, where it was dropped (a drag to another list, a reorder, an edit).
 * Nothing found, the next step on it fails as removed. Only the page is asked: the frame is read when
 * a phrase after it needs the element there.
 */
export function retake(l: Locator, drop?: Locator): Promise<void> {
  const id = pinOf(l);
  const h = id === undefined ? undefined : HELD.get(l.page())?.get(id);
  if (!h) return Promise.resolve();
  h.taking = own('hold', () =>
    (drop ?? h.frame)
      .locator(`${engineIn(pinEngine(), h.frame)}=${JSON.stringify({ pinRetake: id })}`)
      .count(),
  )
    .catch(() => 0)
    .then((found) => {
      if (found) h.acted = true;
    });
  return h.taking;
}

/** A kept element that is gone: as it was last found, what the page's log knows it by, and when it was there. */
export interface GoneNow {
  held: HeldNode;
  name: HolderName;
  /** ms */
  at: number;
}

/**
 * An element kept under a name: the one a held locator stands for, for as long as the name is, however
 * many pins the run has made since. Found, it is held anew, so what a step does to it is followed. It
 * shows nothing of itself to what walks a saved value (the log, the masks): a locator is no value.
 */
export class KeptOnPage {
  #loc: Locator;
  #held: Held | undefined;
  /** Where it was as it was found, and what the page's log knows it by: once it is gone, nobody can ask. */
  #logged:
    | { ref: string; frame: () => Snapshot; at: number; name: Promise<HolderName | undefined> }
    | undefined;

  /** `now`: where it is as it is kept; none where the step that found it took it away. */
  constructor(loc: Locator, now?: NodeNow) {
    this.#loc = loc;
    this.#held = heldOf(loc);
    this.#settle();
    if (now) this.#stood(now);
  }

  #stood({ snap, node: { ref }, driver }: NodeNow): void {
    if (!this.#held || this.#logged?.ref === ref) return;
    const number = driver.numberOnPage(ref);
    if (number === undefined) {
      this.#logged = undefined;
      return;
    }
    const name = feedOf(this.page)
      .nameOf(number)
      .catch(() => undefined);
    this.#logged = { ref, frame: holdFrame(snap), at: Date.now(), name };
  }

  /** The page it is on. */
  get page(): Page {
    return this.#held?.page ?? this.#loc.page();
  }

  /** The frame it was found in is held as a kept one is, so that a name kept for long keeps no page open. */
  #settle(): void {
    const at = found.get(this.#loc);
    if (at) found.set(this.#loc, { ...at, frame: holdFrame(at.frame()) });
  }

  /**
   * The same element in the page's frame now, to be read or looked in: its keys follow it, and nothing is asked
   * of the page itself. Undefined where `now` has to say which it is.
   */
  async seen(page: Page): Promise<NodeNow | undefined> {
    const held = this.#held;
    const at = held?.page === page ? await nodeOf(this.#loc, held) : undefined;
    if (at) {
      held!.id = identityNow(at);
      this.#stood(at);
    }
    return at;
  }
  /** The same where it hid since: only the past is asked of it then. */
  async left(page: Page): Promise<NodeNow | undefined> {
    const held = this.#held;
    return (await this.seen(page)) ?? (held?.page === page ? hidNow(held) : undefined);
  }

  /**
   * One that is not there now, for a check of the past: as it was last found, with what the page's log knows it by.
   * Undefined where nobody asked the log then.
   */
  async gone(): Promise<GoneNow | undefined> {
    const [is, logged] = [this.#held, this.#logged];
    const name = await logged?.name;
    if (!is || !logged || !name) return undefined;
    const { snap: last, driver } = await pageFrame(this.page);
    const snap = logged.frame();
    const held = HeldNode.gone({ driver, last }, { snap, node: snap.node(logged.ref) }, keysOf(is));
    return { held, name, at: logged.at };
  }

  /** Of how many on the page now it could be any, where nothing tells which; 0 where it is told, or gone. */
  async mayBe(): Promise<number> {
    return this.#held ? couldBeAny(this.#held) : 0;
  }

  /** The element as a phrase holds it, where it is now; one that is gone is held as gone. */
  async held(): Promise<Locator> {
    const { page } = this;
    return (page.isClosed() ? undefined : await this.now(page)) ?? this.#loc;
  }

  /** The same element on this page now; undefined when it is gone, or was named on another page. */
  async now(page: Page): Promise<Locator | undefined> {
    // Text on a canvas is its own stand-in: it acts where it was drawn.
    if (!this.#held) return this.#loc.page() === page ? this.#loc : undefined;
    const [was, held] = [this.#loc, this.#held];
    if (held.page !== page) return undefined;
    const it = await heldThrough(
      () => nodeOf(was, held),
      async (at) => ({ at, loc: await hold(page, at.snap, at.driver, at.node) }),
    );
    if (!it) return undefined;
    this.#loc = it.loc;
    this.#held = heldOf(it.loc);
    this.#stood(it.at);
    this.#settle();
    return this.#loc;
  }
}
