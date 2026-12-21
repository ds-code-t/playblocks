// One capture per page per moment: the frame.
// A step's finding, its checks, picture queries and {{page: ...}} read the same composite snapshot
// instead of each capturing the page again. A read is kept while the page's change feed says
// nothing changed (the same address, scroll and window size, and no change counted), so a check
// waiting on a still page reads it once. Where the level in force lets the feed's observer run, the
// read keeps it counting, and the stamp is exact: every change a check can depend on moves it
// (`src/steps/capture.e2e.ts` shows each), and a read is kept for at most a few seconds, a safety
// net. From outside alone an attribute nothing draws moves no counter, so a read is kept for at most
// a moment there.
import type { Page } from '@playwright/test';
import type { BrowserDriver, DrawnParts } from '../driver-browser/index.ts';
import type { Level } from '../registry/index.ts';
import { pickSources, Snapshot, type SnapshotFile, THRESHOLDS } from '../snapshot/index.ts';
import { currentSettings, reachOf } from '../settings/index.ts';
import { recordEvent } from '../records/index.ts';
import { type FeedStamp, feedOf } from '../watch/index.ts';
import { bellListens } from './bell.ts';

/** How long a read is kept while an exact stamp holds (ms): a safety net, not a timer. */
const CAPTURE_REUSE_MS = 3000;
/** How long a read is kept while a stamp read from outside alone holds (ms). */
const OUTSIDE_REUSE_MS = 750;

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
  /** Whether the stamp it is kept under was exact. */
  exact: boolean;
  at: number;
  read: StepRead;
  driver: BrowserDriver;
}

const kept = new WeakMap<Page, Kept>();
let moment = 0;

/**
 * A new phrase starts: captures from before it are never reused (it may act on the page), and the
 * bell listens while it acts or waits.
 */
export function newMoment(): void {
  moment++;
  bellListens(undefined, true);
}

/** The page's stamp from its change feed: equal stamps, nothing changed between them. */
export function pageStamp(page: Page): Promise<FeedStamp | undefined> {
  return feedOf(page).stamp();
}

/** The key a capture is kept under: the phrase it was taken in and the page's stamp then. */
async function captureKey(page: Page): Promise<{ key: string; exact: boolean } | undefined> {
  const stamp = await pageStamp(page);
  return stamp && { key: `${moment}|${stamp.any}`, exact: stamp.exact };
}

/** Pages whose feed already counts for their reads, or cannot at the level in force. */
const counting = new WeakMap<Page, Level>();

/**
 * Keep the feed's observer counting on the page, where the level in force lets it run, so the
 * stamp a read is kept under is exact.
 */
async function countChanges(page: Page, level: Level): Promise<void> {
  if (counting.get(page) === level) return;
  counting.set(page, level);
  const engine = page.context().browser()?.browserType().name();
  if (pickSources(['counted'], { surface: 'browser', engine, level }).use.length)
    await feedOf(page).keep('count');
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
  // A look at the page: the step waits, and the bell listens.
  bellListens(page);
  // The capture reads the page within the level in force for steps; nothing that changes it is picked.
  const reach = reachOf('steps');
  await countChanges(page, reach.level);
  const now = await captureKey(page);
  const k = kept.get(page);
  if (
    k &&
    now &&
    k.key === now.key &&
    Date.now() - k.at <= (k.exact && now.exact ? CAPTURE_REUSE_MS : OUTSIDE_REUSE_MS)
  ) {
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
  if (after) kept.set(page, { ...after, at: Date.now(), read, driver });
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

/** The page as the last step's read saw it, where its snapshot was built: what was there before. */
export function lastFrame(page: Page): Snapshot | undefined {
  const k = kept.get(page);
  return k && snapshots.get(k.read);
}

/** The visibility cut-offs in force (setting "visibility"), written into the file when not the defaults. */
export function withThresholds(file: SnapshotFile, v = currentSettings().visibility): SnapshotFile {
  if (Object.entries(v).some(([k, n]) => THRESHOLDS[k as keyof typeof THRESHOLDS] !== n)) file.thresholds = v;
  return file;
}
