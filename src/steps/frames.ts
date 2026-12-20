// The page a step acts on, kept as a frame: the canonical tree of the page before each element
// action (the "keep page" whenever row, on by default), with what a drawing of it needs, all read
// from outside the page (src/driver-browser/frame.ts). A frame goes into the run record and only
// there: it is attached to the test (each frame and each asset once per worker), the reporter stores
// it once per launch by its content (frames/<id>.json.gz, assets/<name>), and the run log's `frame`
// entry names it, with the step's sentence and target. Picture mode, the Run view and clips read
// a run's pages from the record; a run writes nothing into the project.
//
// A Frozen Page check (`ensure the "Receipt" Frozen Page likeness is at least 70`) is the one page a
// person saves on purpose in the project: a store of its own under frozen/<name>/, in the same frame
// format, compared with the page now by the one comparison (`howAlike`).
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import { frameDrawing } from '../driver-browser/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { currentSettings } from '../settings/index.ts';
import {
  assetsOf,
  type FrameBase,
  frameOf,
  howAlike,
  likenessChanges,
  likenessLine,
  packFrame,
  recipeOf,
  saveFrame,
  savedFrame,
  type SnapshotFile,
} from '../snapshot/index.ts';
import { maskText } from '../template/index.ts';
import type { FeedStamp } from '../watch/index.ts';
import { pageCapture, pageStamp } from './capture.ts';
import { log, type LogOptions } from './outcome.ts';

/** A frame just taken, with the bytes of the assets its drawing names. */
interface Taken {
  frame: SnapshotFile;
  assets: Map<string, Buffer>;
  /** How long it took (ms). */
  ms: number;
}

/** The frame of the page now: the step's capture (reused while nothing changed) and its drawing. */
export async function takeFrame(page: Page): Promise<Taken> {
  const t0 = performance.now();
  const { file, driver } = await pageCapture(page);
  const { drawing, assets } = await frameDrawing(page, file, driver.lastSheets);
  // Values saved under secret keys (and secret sources) never reach a kept page.
  const frame = frameOf({ ...file, html: maskText(file.html) }, drawing);
  return { frame, assets, ms: Math.round(performance.now() - t0) };
}

// What this worker has attached already: a frame or an asset goes to the reporter once.
/** Each frame sent, with how many changes lie under it as it was sent. */
const sentDepth = new Map<string, number>();
const sentAssets = new Set<string>();

/** What the run log says about a kept frame. */
interface FrameNote {
  /** The phrase it was kept before, or what it is (the failure, a check). */
  name: string;
  sentence?: string;
  target?: string;
  /** A Frozen Page check's name, for a page a failed check saw. */
  check?: string;
}

/** The frame each test kept last: the next one is kept as its changes against it. */
const lastKept = new WeakMap<TestInfo, FrameBase>();

/** Keep a frame in the run record: the one way a page enters it. Gives the frame's id. */
export async function keepFrame(ti: TestInfo, taken: Taken, note: FrameNote): Promise<string> {
  const { id, bytes, depth } = packFrame(taken.frame, lastKept.get(ti));
  // A frame this worker sent already is in the store as it was sent then: the chain under it is that one's.
  const under = sentDepth.get(id) ?? depth;
  lastKept.set(ti, { id, frame: taken.frame, depth: under });
  for (const name of assetsOf(taken.frame)) {
    const b = taken.assets.get(name);
    if (!b || sentAssets.has(name)) continue;
    await ti.attach(`asset: ${name}`, { body: b, contentType: 'application/octet-stream' });
    sentAssets.add(name);
  }
  if (!sentDepth.has(id)) {
    await ti.attach(`frame: ${id}`, { body: bytes, contentType: 'application/gzip' });
    sentDepth.set(id, depth);
  }
  recordEvent({ type: 'frame', frame: id, ...note, url: taken.frame.meta?.url });
  return id;
}

const lastTaken = new WeakMap<Page, { stamp: FeedStamp; taken: Taken }>();
/** Pages whose read took longer than the step's budget: their steps keep pictures and changes only. */
const tooBig = new WeakSet<Page>();

/**
 * Keep the page an element action is about to act on, for picture mode and the Run view. The last
 * frame is kept again while the page's change feed says nothing changed. A page whose read takes
 * longer than the step recipe's budget keeps this frame and, for the rest of the test, its pictures
 * and changes only; the run log says so once.
 */
export async function keepStepFrame(
  page: Page,
  ti: TestInfo,
  sentence: string,
  phrase: string,
  target: string | undefined,
): Promise<void> {
  if (tooBig.has(page)) return;
  const stamp = await pageStamp(page);
  const last = lastTaken.get(page);
  let taken: Taken;
  if (last && stamp && last.stamp.any === stamp.any) taken = last.taken;
  else {
    try {
      taken = await takeFrame(page);
    } catch {
      return;
    }
    const budget = recipeOf(currentSettings().composite).budgetMs;
    if (budget && taken.ms > budget) {
      tooBig.add(page);
      recordEvent({
        type: 'log',
        level: 'info',
        msg: `reading the page took ${taken.ms} ms, over the step budget of ${budget} ms: from here on its steps keep their pictures and changes, not the page's tree`,
      });
    }
    // The read moves Chrome's counters: the stamp kept is the one after it, and only when the
    // page's content stayed as it was while it was read.
    const after = await pageStamp(page);
    if (stamp && after && stamp.content === after.content) lastTaken.set(page, { stamp: after, taken });
    else lastTaken.delete(page);
  }
  await keepFrame(ti, taken, { name: phrase, sentence, ...(target ? { target } : {}) }).catch(
    () => undefined,
  );
}

// ---------- the Frozen Page check ----------

const slug = (n: string) =>
  n
    .replace(/[^\w.-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

/** Where a Frozen Page check's saved page lives: frozen/<name>/ (PLAYBLOCKS_FROZEN_DIR moves frozen/). */
export function frozenStore(name: string, cwd = process.cwd()): string {
  return join(cwd, process.env.PLAYBLOCKS_FROZEN_DIR ?? 'frozen', slug(name) || 'page');
}

interface CheckPageOptions extends Omit<LogOptions, 'type'> {
  /** How alike the page must be, by meaning (0 to 1; default 0.7). */
  closeness?: number;
}

/**
 * The Frozen Page check: the page now must be at least `closeness` alike by meaning to the page
 * saved under this name. The first run (or PLAYBLOCKS_FROZEN=update) saves it instead. With steps
 * inside, the check wraps them: its "if it fails" decides what happens to them. Never automatic: a
 * check is written where it is wanted.
 */
export async function checkPage(
  name: string,
  optsOrFn?: CheckPageOptions | (() => Promise<unknown>),
  maybeFn?: () => Promise<unknown>,
): Promise<boolean> {
  const opts = typeof optsOrFn === 'function' ? {} : (optsOrFn ?? {});
  const fn = typeof optsOrFn === 'function' ? optsOrFn : maybeFn;
  const { closeness = 0.7, ...logOpts } = opts;
  if (!(closeness >= 0 && closeness <= 1))
    throw new PbError('E_INPUT', `closeness is between 0 and 1, got ${closeness}`, {
      possibleCause: 'closeness may be written in another form (a share between 0 and 1: { closeness: 0.7 })',
    });
  return log(
    `check the frozen page "${name}" (at least ${Math.round(closeness * 100)}% alike)`,
    async () => {
      const { currentTestInfo, pageInFocus } = await import('./run.ts');
      const page = pageInFocus();
      if (!page) throw new PbError('E_STATE', 'checking the frozen page needs a page');
      const store = frozenStore(name);
      const now = await takeFrame(page);
      const saved = process.env.PLAYBLOCKS_FROZEN === 'update' ? undefined : savedFrame(store);
      if (!saved) saveFrame(store, now.frame, (n) => now.assets.get(n));
      else {
        const l = howAlike({ frame: saved }, { frame: now.frame });
        if (l.score < closeness) {
          // The run keeps the page it saw, so the Run view can show it beside the saved one and
          // accept it as the new saved page.
          const ti = currentTestInfo();
          if (ti)
            await keepFrame(ti, now, { name: `the frozen page "${name}"`, check: name }).catch(
              () => undefined,
            );
          throw new PbError(
            'E_ASSERT',
            `${likenessLine(l, `the frozen page "${name}"`)}, needs ${Math.round(closeness * 100)}%${likenessChanges(l)}`,
            {
              possibleCause:
                'this may be because the page changed since the frozen page was saved, intended or not (PLAYBLOCKS_FROZEN=update saves it again)',
            },
          );
        }
      }
      if (fn) await fn();
    },
    { ...logOpts, type: 'container' },
  );
}
