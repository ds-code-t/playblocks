// A page's finding: in the frame, by the one engine (`finder.ts`), as a driver finds. What is found
// is a node of the frame; Playwright gives the input, on a locator that holds the node's element by
// its identity in the pb= engine's isolated world (`pagequery.ts`): the same element while it is
// there, else the trusted list in its order. Nothing is written into the page. Text drawn on a canvas,
// which only the frame holds, is a stand-in that acts where it is drawn (`canvasfind.ts`).
import type { Frame, Locator, Page } from '@playwright/test';
import { type BrowserDriver, engineIn } from '../driver-browser/index.ts';
import { PbError } from '../registry/index.ts';
import { currentSettings } from '../settings/index.ts';
import {
  type Identity,
  IDENTITY_KEYS,
  identityOf,
  reanchor,
  replay,
  type Snapshot,
  type SNode,
} from '../snapshot/index.ts';
import { pageFrame } from './capture.ts';
import { pinEngine } from './pagequery.ts';
import { standInFor } from './canvasfind.ts';
import { type DriverHost, type Finder, type FinderOptions, finder, trusted } from './finder.ts';
import { trustedKeys } from './profiles.ts';

/** A page as the finder's host: its frame is the page's one capture of the moment (`pageFrame`). */
function pageHost(page: Page): DriverHost {
  const h: DriverHost = {
    // Set by the first frame read; every use comes after one.
    driver: undefined as unknown as DriverHost['driver'],
    kind: 'browser',
    cwd: process.cwd(),
    page,
    async snap() {
      const f = await pageFrame(page);
      h.driver = f.driver;
      h.last = f.snap;
      return f.snap;
    },
    input: (fn) => fn(),
  };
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
  id: Identity;
}

/** Each pin's node, by the pin's id. */
const HELD = new Map<string, Held>();
let pinSeq = 0;

/**
 * The engine body that holds the element it is chained on, under the trusted list in force (the
 * profile's order over `IDENTITY_KEYS`) and the identity setting's limits.
 */
function pinSetter(id: string): string {
  const set = currentSettings().identity as Partial<{ rows: number; spots: number }> | undefined;
  const lim = { rows: set?.rows ?? 3000, spots: set?.spots ?? 60 };
  return JSON.stringify({
    pinSet: id,
    cfg: { order: trustedKeys(IDENTITY_KEYS), groupMax: lim.rows, spotMax: lim.spots },
  });
}

const PIN_RE = /\{"pin":"(p\d+)"\}/;

/** The held node behind a locator made here, or undefined for any other. */
function heldOf(l: Locator): Held | undefined {
  const m = PIN_RE.exec(String(l));
  return m ? HELD.get(m[1]) : undefined;
}

/** Whether a locator holds a node found in the frame. */
export const isHeld = (l: Locator): boolean => !!heldOf(l);

/**
 * The element a node of the frame is, as a locator for input: held by a pin (inside a closed shadow
 * root too), or a stand-in for text on a canvas.
 */
export async function hold(page: Page, snap: Snapshot, driver: BrowserDriver, n: SNode): Promise<Locator> {
  const standIn = await standInFor(page, driver, n);
  if (standIn) return standIn;
  // The pin is set on the element itself, in its own frame; the identity check gives it back.
  const id = `p${++pinSeq}`;
  const { frame, count } = await driver.ask(n.ref, pinEngine(), pinSetter(id));
  if (!count)
    throw new PbError('E_STALE_REF', `${n.ref} is gone`, {
      possibleCause: 'the page may have changed since it was found (it is found again on the next step)',
    });
  HELD.set(id, {
    page,
    frame,
    ref: n.ref,
    id: identityOf(snap, n.ref, { ...trusted(), live: driver.liveOf?.()?.(n.ref) }),
  });
  // Held pins are kept for a run's worth of steps, not for ever.
  if (HELD.size > 5000) HELD.delete(HELD.keys().next().value!);
  return frame.locator(`${engineIn(pinEngine(), frame)}=${JSON.stringify({ pin: id })}`);
}

/**
 * The node a held locator stands for, in the frame now, by the one identity check; undefined when
 * it is gone or the locator was not made here.
 */
export async function nodeNow(
  l: Locator,
): Promise<{ snap: Snapshot; node: SNode; driver: BrowserDriver } | undefined> {
  const h = heldOf(l);
  if (!h) return undefined;
  const { snap, driver } = await pageFrame(h.page);
  try {
    const live = driver.liveOf?.();
    const { ref } = replay(snap, h.id, { ...trusted(), liveOf: live });
    // Found again: what it is held by follows it.
    h.ref = ref;
    return { snap, node: snap.node(ref), driver };
  } catch {
    return undefined;
  }
}

/**
 * After a step on a held element, its keys are taken again where it is now: found by its identity
 * anywhere, else, after a drag, where it was dropped (a drag to another list, a reorder, an edit).
 * Nothing found, the next step on it fails as removed.
 */
export async function retake(l: Locator, drop?: Locator): Promise<void> {
  const m = PIN_RE.exec(String(l));
  const h = m ? HELD.get(m[1]) : undefined;
  if (!h) return;
  const found = await (drop ?? h.frame)
    .locator(`${engineIn(pinEngine(), h.frame)}=${JSON.stringify({ pinRetake: m![1] })}`)
    .count()
    .catch(() => 0);
  if (!found) return;
  // The frame follows: its keys taken where the identity check finds it now.
  const { snap, driver } = await pageFrame(h.page);
  try {
    h.ref = replay(snap, h.id, { ...trusted(), liveOf: driver.liveOf?.() }).ref;
    h.id = reanchor(snap, h.id, h.ref);
  } catch {
    // Not found by its old keys: the pin in the page still holds it, and the next read says so.
  }
}
