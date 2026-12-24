// The surface given by a driver acting by ref, from outside: desktops, remote machines and the
// Workbench's `step`. Input goes to the driver as gestures, in the host's turn (the desktop lock).
import type { Page } from '@playwright/test';
import {
  aimed,
  buttonGesture,
  type Driver,
  type Gesture,
  gestureKind,
  type Hands,
  type MayWait,
} from '../driver/index.ts';
import { type BrowserDriver, goInHistory, noPointer } from '../driver-browser/index.ts';
import type { NamedElement } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { type LookMode, pressOn, type Snapshot, type SNode, unreached } from '../snapshot/index.ts';
import { openAsks } from '../watch/index.ts';
import type { DriverHost } from './finder.ts';
import type { StepAction, Target } from './grammar.ts';
import { giveText, wentTo } from './given.ts';
import { appOf, inputGiven } from './held.ts';
import { focusBack } from './leftoff.ts';
import { drawnAwayRef, followed, givenTo } from './pagefind.ts';
import { lookOf, seenOf, shownList, takesTyping } from './seen.ts';
import type { OwnDialog, PageControls, Surface } from './surface.ts';
import { workedHere } from './turns.ts';
import { givenInTurn, lastTry } from './whenfree.ts';

/** What the adapter needs of the host a sentence runs on. */
interface DriverSide {
  driver: Driver;
  kind: 'browser' | 'desktop';
  page?: Page;
  /** The live session it stands for, whose steps each have a host of their own. */
  session?: object;
  /** The latest snapshot. */
  last?: Snapshot;
  /** The page's own last dialog. */
  lastDialog?: { now?: OwnDialog };
  snap(): Promise<Snapshot>;
  input: DriverHost['input'];
}

/** What the adapter is given by the runner: its finding by the snapshot engine, and the context in force. */
interface Finding {
  each(a: StepAction, thing: Target, visit: (n: SNode) => Promise<unknown>): Promise<void>;
  /** The element as it is when it may take a gesture (a disabled one is waited for until it is enabled). */
  ready(n: SNode, g: Gesture): Promise<SNode>;
  /** The element in a fresh frame, where it would take a gesture as it stands there; undefined where it would not. */
  takes(n: SNode, g: Gesture): Promise<SNode | undefined>;
  /** The same element found anew: the page drew it again since it was found. */
  same(n: SNode): Promise<SNode>;
  /** The same element now, or what the phrase that found it names, where nothing tells which one it is since. */
  named(n: SNode): Promise<{ snap: Snapshot; node: SNode } | undefined>;
  /** How many elements a thing names in a fresh snapshot. */
  count(a: StepAction, thing: Target): Promise<number>;
  /** The context's element (`in the "Notes" Textbox, …`), if any. */
  root(): Promise<SNode | undefined>;
  /** The elements a thing names in a fresh snapshot, in the mode given. */
  now(a: StepAction, thing: Target, mode?: LookMode): Promise<SNode[]>;
  /** Why a thing not found may stand somewhere else. */
  elsewhere(thing: Target): Promise<string | undefined>;
  /** What a check found, as `it` and `them` for the phrase after. */
  them(nodes: SNode[]): void;
  /** How many of those `it` stands for the last look, which gave these, did not give. */
  gone(nodes: SNode[]): number;
  /** Of how many that are there one of those could be any, where nothing tells which. */
  mayBe(nodes: SNode[]): number;
  /** The same element in a fresh snapshot, and that snapshot; undefined when it is gone. */
  again(n: SNode): Promise<{ snap: Snapshot; node: SNode } | undefined>;
  /** The element in the frame it was found in. */
  there(n: SNode): { snap: Snapshot; node: SNode } | undefined;
  /** An element kept as it is now, with the words that find it again, where the line looks. */
  kept(n: SNode, words: string, type?: string): Promise<NamedElement>;
  /** The first element inside one that a query names. */
  inside(n: SNode, q: string): Promise<SNode | undefined>;
  /** Whether an element is one of these types (the first that it is), in a fresh snapshot. */
  isA(n: SNode, types: readonly string[]): Promise<string | undefined>;
}

/** What takes an input, and where on it the mouse goes when that is not its middle. */
type Aim = Pick<SNode, 'ref' | 'spot'>;

/**
 * The driver's surface; `timeout` is how long an element is waited for to take its input (ms), `noted`
 * hears what a page did with one that nothing there tells afterwards; `full`: a page's element that no
 * pointer gets to is given its press all the same.
 */
export function driverSurface(
  h: DriverSide,
  finding: Finding,
  timeout: number,
  noted?: (said: string) => void,
  full = false,
): Surface<SNode> {
  const page = h.page;
  /** An element as the last frame has it, and where a press on it goes there. */
  const nowOf = (n: SNode): SNode => h.last?.byRef.get(n.ref) ?? n;
  const pressed = (n: SNode): Aim => (h.last ? pressOn(h.last, nowOf(n)) : n);
  const awayNow = (n: SNode): string | undefined => (page && full ? unreached(nowOf(n)) : undefined);
  /**
   * Input to elements found: one that is gone when it is asked for was drawn again since, so it is found
   * anew and given it. Nothing was given to one that is gone. Where others had the mouse and the keyboard first,
   * the elements are looked at again, and one that would not take it now is found anew with the hands free.
   */
  const giving = async (
    g: Gesture,
    at: (SNode | undefined)[],
    /** Where the input goes: the element, or what is drawn for it. */
    where: (n: SNode, i: number) => Aim,
    give: (at: (Aim | undefined)[], waits?: MayWait) => Promise<void>,
  ): Promise<void> => {
    let nodes = at;
    const button = buttonGesture(g) ? g.pointer : undefined;
    /** Whether each would take it as the page or the app is now; they are those of that look from here on. */
    const ready = async (): Promise<boolean> => {
      const still: (SNode | undefined)[] = [];
      for (const n of nodes) {
        const it = n && (await finding.takes(n, g));
        if (n && !it) return false;
        still.push(it);
      }
      nodes = still;
      return true;
    };
    const giveNow = async (hands: Hands, waits?: MayWait, within = timeout): Promise<void> => {
      if (!nodes.some(Boolean) && ('keys' in g || 'text' in g)) await focusBack(hands);
      // A page's elements are followed while their input waits for them to be ready.
      const follows = page && 'actThrough' in h.driver ? (h.driver as BrowserDriver) : undefined;
      const at: { n: SNode; pin: Awaited<ReturnType<typeof followed>> }[] = [];
      for (const [i, n] of nodes.entries())
        if (n && follows) at.push({ n, pin: await followed(follows, h.last, where(n, i).ref, within) });
      inputGiven(h);
      await at.reduce<() => Promise<void>>(
        (inner, { n, pin }) =>
          () =>
            givenTo(pin, inner, async () => {
              const now = await finding.named(n);
              return now && { snap: now.snap, node: now.snap.node(pressOn(now.snap, now.node).ref) };
            }),
        () =>
          give(
            nodes.map((n, i) => n && where(n, i)),
            waits,
          ),
      )();
    };
    const end = Date.now() + timeout;
    for (;;) {
      try {
        const given = await h.input(
          (hands) =>
            Date.now() < end
              ? givenInTurn(hands, ready, (waits) => giveNow(hands, waits))
              : // Its time is up: the page says what it waited for.
                lastTry(timeout, (within) => giveNow(hands, undefined, within)).then(() => true),
          button,
        );
        if (given) return workedHere();
      } catch (e) {
        if ((e as PbError).code !== 'E_STALE_REF' || !nodes.some(Boolean) || Date.now() >= end) throw e;
      }
      const found: (SNode | undefined)[] = [];
      for (const n of nodes) found.push(n && (await finding.ready(await finding.same(n), g)));
      nodes = found;
    }
  };
  const controls: PageControls | undefined = page && {
    goto: (u) => page.goto(u),
    back: () => goInHistory(page, 'back'),
    forward: () => goInHistory(page, 'forward'),
    reload: () => page.reload(),
    dialog: () => h.lastDialog?.now,
  };
  return {
    level: 'outside',
    tags: h.kind === 'desktop' ? ['desktop', systemTag()] : ['browser'],
    frame: () => h.snap(),
    each: finding.each,
    count: finding.count,
    now: finding.now,
    them: async (nodes) => finding.them(nodes),
    gone: async (nodes) => finding.gone(nodes),
    mayBe: async (nodes) => finding.mayBe(nodes),
    elsewhere: finding.elsewhere,
    async seen(n) {
      const got = await finding.again(n);
      return got && seenOf(got.snap, got.node);
    },
    async told(n) {
      const at = finding.there(n);
      return at && seenOf(at.snap, at.node);
    },
    kept: finding.kept,
    inside: finding.inside,
    isA: finding.isA,
    async where() {
      const meta = (await h.snap()).file.meta;
      return { url: String(meta?.url ?? ''), title: String(meta?.title ?? '') };
    },
    async input(at, g) {
      // A disabled element takes no input: it is waited for, as Playwright waits on a page, rather
      // than a press reported that did nothing (the form behind an open message box is disabled).
      const n = at && (await finding.ready(at, g));
      noteInput(h.kind, g, n?.box);
      const away = n && awayNow(n);
      // A press on a control the page draws itself goes to its drawing.
      const to = (x: SNode): Aim => ('pointer' in g && away === undefined ? pressed(x) : nowOf(x));
      const give = (more?: Pick<Extract<Gesture, { text: string }>, 'untold' | 'noted'>) =>
        giving(g, [n], to, ([at], waits) =>
          h.driver.act(
            at?.ref ?? 'page',
            { ...aimed(g, at?.spot), ...(away === undefined ? {} : { away }), ...more },
            waits,
          ),
        );
      const where = page ? { page } : { app: { key: appOf(h), read: () => h.snap() } };
      wentTo(page ?? appOf(h), n);
      // Keys go one by one: some may be in where the rest find nothing.
      if (!('pointer' in g)) workedHere();
      if ('text' in g) await giveText(g.text, { ...where, to: n }, (untold) => give({ untold, noted }));
      else await give();
    },
    async drag(from, to, path) {
      const drag = h.driver.drag?.bind(h.driver);
      if (!drag) throw new PbError('E_UNSUPPORTED', `this ${h.kind} driver cannot drag`);
      const onto = 'by' in to ? undefined : to;
      const away = awayNow(from) ?? (onto && awayNow(onto));
      if (away !== undefined) throw noPointer(away);
      await giving(
        { pointer: 'move' },
        onto ? [from, onto] : [from],
        // It is let go over the thing itself, where a press on it would go.
        (x, i) => (i ? { ref: x.ref, ...(nowOf(x).press ? {} : { spot: pressed(x).spot }) } : pressed(x)),
        ([at, over], waits) => {
          const from = at!.spot;
          return drag(
            at!.ref,
            'by' in to
              ? { dx: to.by.x, dy: to.by.y, path, from }
              : { ref: over!.ref, path, from, on: over!.spot },
            waits,
          );
        },
      );
    },
    // As it is now: an element held says what it was when it was found.
    look: async (n) => {
      const now = await finding.again(n);
      return lookOf(now?.node ?? n, now?.snap);
    },
    ...(page && 'ask' in h.driver
      ? {
          async drawnAway(n: SNode) {
            const from = (ref: string) => drawnAwayRef(h.driver as BrowserDriver, ref);
            const now = (await from(n.ref)) ?? (await from((await finding.again(n))?.node.ref ?? n.ref));
            return now ?? (async () => false);
          },
        }
      : {}),
    async list(n) {
      const at = await finding.again(n);
      return at && shownList(at.snap, at.node, async (o) => o);
    },
    ...(page ? { asks: (counts) => openAsks(page, counts) } : {}),
    // Finding an element revealed it already: scrolled into view, what covered it put away.
    show: async () => {},
    async here() {
      const n = await finding.root();
      return n && takesTyping(n) ? n : undefined;
    },
    ...(controls ? { page: controls } : {}),
  };
}

/** The tag of the system a desktop runs on. */
function systemTag(): string {
  return process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
}

/** Input on a desktop goes into the run's timeline (a page's own feed records a browser's). */
function noteInput(kind: string, g: Gesture, box?: { x: number; y: number; w: number; h: number }): void {
  if (kind !== 'desktop') return;
  recordEvent({
    type: 'input',
    sub: gestureKind(g),
    t: Date.now(),
    ...(box ? { x: Math.round(box.x + box.w / 2), y: Math.round(box.y + box.h / 2) } : {}),
    ...('keys' in g ? { key: g.keys } : {}),
    ...('text' in g ? { chars: g.text.length } : {}),
  });
}
