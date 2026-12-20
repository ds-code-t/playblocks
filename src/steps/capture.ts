// One capture per page per moment.
// Picture queries, the closed-root and canvas stand-ins and {{page: ...}} read the same composite
// snapshot instead of each capturing the page again. A capture is reused while the page's change
// feed says nothing changed (the same address, scroll and window size, and no change counted), and
// for at most a short time, since an animation the compositor draws alone moves nothing the feed
// counts.
import type { Locator, Page } from '@playwright/test';
import type { BrowserDriver, DrawnParts } from '../driver-browser/index.ts';
import {
  type Recipe,
  recipeOf,
  Snapshot,
  type SnapshotFile,
  type SNode,
  THRESHOLDS,
} from '../snapshot/index.ts';
import { currentSettings, reachOf } from '../settings/index.ts';
import { recordEvent } from '../records/index.ts';
import { type FeedStamp, feedOf } from '../watch/index.ts';

/** How long an unchanged capture is reused (ms). */
const CAPTURE_REUSE_MS = 750;

/** The page read in a step: what a frame's drawing needs now, and its snapshot when wanted. */
interface StepRead {
  drawn: DrawnParts;
  sheets: string[];
  /** How long the read took in the step (ms). */
  ms: number;
  /** How many elements it holds. */
  elements: number;
  /** The snapshot, its markup written the first time it is asked for. */
  file(): SnapshotFile;
}

interface Kept {
  key: string;
  at: number;
  read: StepRead;
  driver: BrowserDriver;
}

const kept = new WeakMap<Page, Kept>();
let moment = 0;

/** A new phrase starts: captures from before it are never reused (it may act on the page). */
export function newMoment(): void {
  moment++;
}

/** The page's stamp from its change feed: equal stamps, nothing changed between them. */
export function pageStamp(page: Page): Promise<FeedStamp | undefined> {
  return feedOf(page).stamp();
}

/** The key a capture is kept under: the phrase it was taken in and the page's stamp then. */
async function captureKey(page: Page): Promise<string | undefined> {
  const stamp = await pageStamp(page);
  return stamp && `${moment}|${stamp.any}`;
}

/** Pages whose capture went over the recipe's budget (said once per page; no step-down). */
const overBudget = new WeakSet<Page>();

/** The composite snapshot of the page now, reusing the last one while nothing changed. */
export async function pageCapture(
  page: Page,
): Promise<{ file: SnapshotFile; driver: BrowserDriver; reused: boolean }> {
  const { read, driver, reused } = await pageRead(page);
  return { file: read.file(), driver, reused };
}

/**
 * The page now, read as `pageCapture` reads it, with its snapshot's markup written only when it is
 * wanted: a kept page waits for the attempt's end (`frames.ts`), a step that needs the snapshot
 * writes it at once, and both get the same one.
 */
export async function pageRead(
  page: Page,
): Promise<{ read: StepRead; driver: BrowserDriver; reused: boolean }> {
  const key = await captureKey(page);
  const k = kept.get(page);
  if (k && key && k.key === key && Date.now() - k.at <= CAPTURE_REUSE_MS) {
    return { read: k.read, driver: k.driver, reused: true };
  }
  const { BrowserDriver } = await import('../driver-browser/index.ts');
  const driver = new BrowserDriver(page);
  const { applyOverrides, recipeOf, sourcesFor } = await import('../snapshot/index.ts');
  // The recipe in force. A page over budget is not captured lighter (there is no light
  // version); on a giant page steps find words first on the page.
  const recipe = recipeOf(currentSettings().composite);
  // Steps choose their sources together with the recipe.
  const engine = page.context().browser()?.browserType().name();
  // The capture reads the page within the level in force for steps; nothing that changes it is picked.
  const reach = reachOf('steps');
  const plan = sourcesFor(recipe, { surface: 'browser', engine, level: reach.level });
  const t0 = performance.now();
  const raw = await driver.read(
    { ...recipe, ...plan.parts },
    { reach, canvasText: currentSettings().canvasText },
  );
  const ms = Math.round(performance.now() - t0);
  // The cut-offs in force now, for the snapshot written later (the overrides are the project's own).
  const visibility = currentSettings().visibility;
  let file: SnapshotFile | undefined;
  const write = (): SnapshotFile => {
    const f = withThresholds(applyOverrides(raw.file()), visibility);
    f.sources = [
      ...(f.sources ?? []),
      {
        name: 'recipe',
        ms,
        nodes: 0,
        note: `${recipe.name}: ${plan.use.join(', ')}${plan.missing.length ? `; nobody here tells ${plan.missing.join(', ')}` : ''}`,
      },
    ];
    return f;
  };
  const read: StepRead = {
    drawn: raw.drawn,
    sheets: raw.sheets,
    ms,
    elements: raw.elements,
    file: () => (file ??= write()),
  };
  // Over the recipe's budget: said once per page, and nothing changes.
  if (recipe.budgetMs && ms > recipe.budgetMs && !overBudget.has(page)) {
    overBudget.add(page);
    recordEvent({
      type: 'log',
      level: 'info',
      msg: `the page's capture took ${ms} ms, over the ${recipe.name} budget of ${recipe.budgetMs} ms`,
    });
  }
  // The capture itself may change the page (closed roots are handed over): key it after.
  const after = await captureKey(page);
  if (after) kept.set(page, { key: after, at: Date.now(), read, driver });
  else kept.delete(page);
  return { read, driver, reused: false };
}

/** The snapshot of each read, built once (building it is most of a read's time on a big page). */
const snapshots = new WeakMap<StepRead, Snapshot>();

/** The frame now as a snapshot: the page read, reused while nothing changed, built once. */
export async function pageFrame(page: Page): Promise<{ snap: Snapshot; driver: BrowserDriver }> {
  const { read, driver } = await pageRead(page);
  let snap = snapshots.get(read);
  if (!snap) snapshots.set(read, (snap = new Snapshot(read.file())));
  return { snap, driver };
}

/**
 * The frame's node for the element a locator holds (its first), in the page read now: its ref
 * found from the live element, never guessed; undefined when it is not there or not in the read.
 */
export async function frameNodeOf(
  l: Locator,
  timeout = 1000,
): Promise<{ snap: Snapshot; node: SNode; driver: BrowserDriver } | undefined> {
  const handle = await l
    .first()
    .elementHandle({ timeout })
    .catch(() => null);
  if (!handle) return undefined;
  try {
    const { snap, driver } = await pageFrame(l.page());
    const ref = await driver.refOf(handle);
    return ref && snap.byRef.has(ref) ? { snap, node: snap.node(ref), driver } : undefined;
  } finally {
    await handle.dispose().catch(() => {});
  }
}

/**
 * A step's own finding counts toward the step budget too: most
 * steps find their element without a capture, so a big page showed no sign of being over budget.
 * The first time finding one element on a page takes longer than the step recipe's budget, the
 * page steps down (as an over-budget capture does) and the run log says so, once per page.
 */
export function noteFindTime(page: Page, ms: number): void {
  const recipe = recipeNow(page);
  if (!recipe.budgetMs || ms <= recipe.budgetMs || foundSlow.has(page)) return;
  foundSlow.add(page);
  recordEvent({
    type: 'log',
    level: 'info',
    msg: `finding the element took ${ms} ms on this page, over the ${recipe.name} budget of ${recipe.budgetMs} ms: each element found is held for the rest of its step`,
  });
}

/** Whether finding elements on this page went over the step budget (steps hold what they find). */
export function isBigPage(page: Page): boolean {
  return foundSlow.has(page);
}

const foundSlow = new WeakSet<Page>();
const heldSaid = new WeakSet<object>();

/**
 * Say once per page that its finds are held (a find under the step budget
 * but over the hold threshold holds its element, and the log has to say so). Separate from the
 * over-budget line, which only says the page went over the budget.
 */
export function noteFindsHeld(page: object, ms: number, log: (msg: string) => void = logInfo): boolean {
  if (heldSaid.has(page)) return false;
  heldSaid.add(page);
  log(`finding an element on this page took ${ms} ms: each element found is held for the rest of its step`);
  return true;
}

function logInfo(msg: string): void {
  recordEvent({ type: 'log', level: 'info', msg });
}
function recipeNow(_page: Page): Recipe {
  return recipeOf(currentSettings().composite);
}

/** The visibility cut-offs in force (setting "visibility"), written into the file when not the defaults. */
export function withThresholds(file: SnapshotFile, v = currentSettings().visibility): SnapshotFile {
  if (Object.entries(v).some(([k, n]) => THRESHOLDS[k as keyof typeof THRESHOLDS] !== n)) file.thresholds = v;
  return file;
}
