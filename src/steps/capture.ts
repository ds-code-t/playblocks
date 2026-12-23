// One capture per page per moment: the frame.
// A step's finding, its checks, picture queries and {{page: ...}} read the same composite snapshot
// instead of each capturing the page again. A read is kept while the page's change feed says
// nothing changed (the same address, scroll and window size, and no change counted), so a check
// waiting on a still page reads it once. Where the level in force lets the feed's observer run, the
// read keeps it counting, and the stamp is exact: every change a check can depend on moves it
// (`src/steps/capture.e2e.ts` shows each), so the phrases after it take the same read, for at most a
// few seconds, a safety net. From outside alone, and in a closed shadow root, an attribute nothing draws
// moves no counter, so a read is kept for at most a moment there, and never into the next phrase.
import type { Page } from '@playwright/test';
import type { BrowserDriver, DrawnParts, PictureBox, Sought } from '../driver-browser/index.ts';
import { own } from '../own/index.ts';
import { definitionsInForce, later, type Level, type ProfileDefinition } from '../registry/index.ts';
import { overridesInForce, pickSources, Snapshot, type SnapshotFile, THRESHOLDS } from '../snapshot/index.ts';
import { currentSettings, reachOf } from '../settings/index.ts';
import { type FeedStamp, feedOf, type Turns } from '../watch/index.ts';
import { bellListens, bellSaw, phraseBegins } from './bell.ts';
import { sayProfiles } from './packs.ts';

/** How long a read is kept while an exact stamp holds (ms): a safety net, not a timer. */
const CAPTURE_REUSE_MS = 3000;
/** How long a read is kept while a stamp read from outside alone holds (ms). */
const OUTSIDE_REUSE_MS = 750;

/** The page read in a step: what a frame's drawing needs now, and its snapshot when wanted. */
export interface StepRead {
  drawn: DrawnParts;
  sheets: string[];
  /** How long the read took in the step (ms). */
  ms: number;
  /** How many elements it holds. */
  elements: number;
  /** The snapshot, its markup written the first time it is asked for. */
  file(): SnapshotFile;
  /** Where the page showed what is sought, in its window. */
  shows(sought: Sought): PictureBox[];
}

/** A read of a page, and the stamps it stood under: what a picture taken beside it shows is asked of it. */
export interface Look {
  read: StepRead;
  /** When it was read. */
  at: number;
  /** Whether every change of the page was counted then, and so is in its change log: none in a closed shadow root is. */
  exact: boolean;
  /** The page's stamp just before it was read, and just after; none where it changed meanwhile. */
  from?: string;
  to?: string;
  /** What was written and scrolled by then (`FeedStamp.content`), where nothing was as it was read. */
  content?: string;
  /** What a style moved by itself just before it was read, and just after. */
  turns: [Turns, Turns];
}

interface Kept {
  look: Look;
  /** It found a closed shadow root. */
  closed: boolean;
  /** The page's stamp after it was read (`FeedStamp.any`). */
  stamp: string;
  /** The phrase it was read in. */
  moment: number;
  /** What it was read under (`readUnder`). */
  under: ReadUnder;
  /** When a phrase read it to keep the page before it acts (ms): its first look, right after, takes it as it is. */
  handed?: number;
  /** Every change of the documents up to then, wherever the window had scrolled to (`FeedStamp.tree`). */
  tree?: string;
  /** Whether the stamp it is kept under was exact. */
  exact: boolean;
  at: number;
  driver: BrowserDriver;
}

const kept = new WeakMap<Page, Kept>();
let moment = 0;

/**
 * How long a read handed on is taken without asking the page again (ms). Any answer about a page is as
 * old as its way back; on a browser of another machine that is longer than this.
 */
const HANDED_MS = 50;

/**
 * A new phrase starts, on this page if on any: a capture from before it is reused only where the stamp it
 * is kept under is exact, and the page's bell listens while it acts or waits.
 */
export function newMoment(page?: Page): void {
  moment++;
  phraseBegins(page);
}

/** The page's stamp from its change feed: equal stamps, nothing changed between them. */
export function pageStamp(page: Page): Promise<FeedStamp | undefined> {
  return feedOf(page).stamp();
}

/** Who waits for a page to be read again. */
const awaited = new WeakMap<Page, ((look: Look) => void)[]>();

/** The page's last look, and the next one, once there is one. */
export function looksAt(page: Page, next: (look: Look) => void): Look | undefined {
  awaited.set(page, [...(awaited.get(page) ?? []), next]);
  return kept.get(page)?.look;
}

/**
 * What decides how a page is read: the settings in force, and what the profiles there define (its
 * corrections, which fields hold a secret). A read under others is another one.
 */
interface ReadUnder {
  settings: string;
  defined: readonly ProfileDefinition[];
}
function readUnder(): ReadUnder {
  const { composite, visibility, canvasText, level } = currentSettings();
  return {
    settings: JSON.stringify([composite, visibility, canvasText, level.steps]),
    defined: definitionsInForce(),
  };
}
const isUnder = (read: ReadUnder, now: ReadUnder): boolean =>
  read.settings === now.settings && read.defined === now.defined;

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

/**
 * The page now, the last read of it while nothing changed. Its snapshot's markup is written only when
 * it is wanted: a kept page waits for the attempt's end (`frames.ts`), a step that needs the snapshot
 * (`pageFrame`) writes it at once, and both get the same one.
 */
export async function pageRead(page: Page): Promise<PageReadNow> {
  // A look at the page: the step waits, and the bell listens.
  bellListens(page);
  const now = await readNow(page);
  bellSaw(page, now.read);
  return now;
}

/**
 * The page as a phrase is about to act on it, `now` being its stamp just asked for: read as `pageRead`
 * reads it, and handed on to the phrase's first look. Gives the stamp after the read too.
 */
export async function readBefore(
  page: Page,
  now: FeedStamp | undefined,
): Promise<{ read: StepRead; after: FeedStamp | undefined }> {
  bellListens(page);
  const { read, after } = await readNow(page, now);
  bellSaw(page, read);
  if (after) handOn(page, after);
  return { read, after };
}

/** The page stands as `now`, its stamp just asked for: the phrase's first look takes the read kept under it as it is. */
export function handOn(page: Page, now: FeedStamp): void {
  const k = kept.get(page);
  if (k?.stamp !== now.any || !k.exact || !now.exact) return;
  k.moment = moment;
  k.handed = Date.now();
}

/** The page as it was read for a step or the bell, and whether that read was there already. */
interface PageReadNow {
  read: StepRead;
  driver: BrowserDriver;
  reused: boolean;
  /** The page's stamp as the read stands. */
  after?: FeedStamp;
}

/** The read of each page under way: whoever asks meanwhile waits for it, and takes it if nothing changed since. */
const reading = new WeakMap<Page, Promise<unknown>>();

async function readNow(page: Page, stamp?: FeedStamp): Promise<PageReadNow> {
  const under = reading.get(page);
  if (under) await under;
  const now = readOnce(page, under ? undefined : stamp);
  const settled = now
    .catch(() => undefined)
    .then(() => {
      if (reading.get(page) === settled) reading.delete(page);
    });
  reading.set(page, settled);
  return now;
}

async function readOnce(page: Page, asked?: FeedStamp): Promise<PageReadNow> {
  // The capture reads the page within the level in force for steps; nothing that changes it is picked.
  const reach = reachOf('steps');
  // A stamp from before the observer counted says less than one after it.
  let before = counting.get(page) === reach.level ? asked : undefined;
  await countChanges(page, reach.level);
  const under = readUnder();
  // Its markup is written when somebody wants it, maybe under another profile: it is corrected as it was read.
  const corrections = overridesInForce();
  const k = kept.get(page);
  // The page is asked only where a read may still stand.
  const age = k ? Date.now() - k.at : 0;
  if (k && isUnder(k.under, under) && age <= CAPTURE_REUSE_MS) {
    const { handed } = k;
    k.handed = undefined;
    if (handed !== undefined && k.moment === moment && Date.now() - handed <= HANDED_MS)
      return { read: k.look.read, driver: k.driver, reused: true };
    before ??= await pageStamp(page);
    const exact = k.exact && before?.exact;
    if (before?.any === k.stamp && (exact || (k.moment === moment && age <= OUTSIDE_REUSE_MS)))
      return { read: k.look.read, driver: k.driver, reused: true, after: before };
  }
  before ??= await pageStamp(page);
  const { BrowserDriver } = await later(() => import('../driver-browser/index.ts'));
  const driver = new BrowserDriver(page);
  const { applyOverrides, recipeOf, sourcesFor } = await later(() => import('../snapshot/index.ts'));
  // The recipe in force. A page over budget is not captured lighter (there is no light
  // version); on a giant page steps find words first on the page.
  const recipe = recipeOf(currentSettings().composite);
  // Steps choose their sources together with the recipe.
  const engine = page.context().browser()?.browserType().name();
  const plan = sourcesFor(recipe, { surface: 'browser', engine, level: reach.level });
  const t0 = performance.now();
  const raw = await own('read', () =>
    driver.read({ ...recipe, ...plan.parts }, { reach, canvasText: currentSettings().canvasText }),
  );
  const ms = Math.round(performance.now() - t0);
  // The cut-offs in force now, for the snapshot written later.
  const visibility = currentSettings().visibility;
  let file: SnapshotFile | undefined;
  const write = (): SnapshotFile => {
    const f = withThresholds(applyOverrides(raw.file(), corrections), visibility);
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
    file: () => (file ??= own('tree', write)),
    shows: raw.shows,
  };
  // The reading lays the page out, which moves Chrome's counters, so it is kept under the stamp after it;
  // where the page's content moved meanwhile, or a shadow root was not counted, under none, so the next look
  // reads again: a page scrolled away and back has the stamp it had before.
  const [after, late] = await Promise.all([
    pageStamp(page),
    raw.shadow?.open ? feedOf(page).newRoots() : false,
  ]);
  const still = !late && before?.content === after?.content;
  const stands = still ? after : before;
  // Nothing counts what changes in a closed shadow root: no stamp is exact there.
  const counted = !!after?.exact && raw.shadow?.closed === false;
  const look: Look = {
    read,
    at: Date.now(),
    exact: counted,
    ...(still && after ? { from: before?.any, to: after.any, content: after.content } : {}),
    turns: [before?.turns, after?.turns],
  };
  for (const next of awaited.get(page)?.splice(0) ?? []) next(look);
  const exact = still && counted;
  if (after && stands)
    kept.set(page, {
      look,
      closed: !!raw.shadow?.closed,
      stamp: still ? stands.any : '',
      exact,
      ...(exact ? { tree: stands.tree } : {}),
      moment,
      under,
      at: Date.now(),
      driver,
    });
  else kept.delete(page);
  return { read, driver, reused: false, after: stands };
}

/** The snapshot of each read, built once (building it is most of a read's time on a big page). */
const snapshots = new WeakMap<StepRead, Snapshot>();

/** A read's snapshot, built the first time it is asked for. */
export function snapshotOf(read: StepRead): Snapshot {
  let snap = snapshots.get(read);
  if (!snap) snapshots.set(read, (snap = own('tree', () => new Snapshot(read.file()))));
  return snap;
}

/** The frame now as a snapshot: the page read, reused while nothing changed, built once. */
export async function pageFrame(page: Page): Promise<{ snap: Snapshot; driver: BrowserDriver }> {
  const { read, driver } = await pageRead(page);
  const snap = snapshotOf(read);
  sayProfiles(page, snap);
  return { snap, driver };
}

/** The same for the bell, which listens already: the steps' read while nothing changed since, else one they reuse. */
export async function frameForBell(page: Page): Promise<{ snap: Snapshot; read: StepRead }> {
  const { read } = await readNow(page);
  return { snap: snapshotOf(read), read };
}

/** Whether the page's documents are as the snapshot of its last read holds them, wherever the window has scrolled since. */
export async function onlyScrolled(page: Page, snap: Snapshot): Promise<boolean> {
  const k = kept.get(page);
  if (k?.tree === undefined || snapshots.get(k.look.read) !== snap) return false;
  return (await pageStamp(page))?.tree === k.tree;
}

/** How many times a line on a live session reads its page before it asks whether the page changed at all. */
const PLAIN_LOOKS = 4;

/** What the looks of a line on a live session are made of. */
interface SessionLooks {
  page: Page;
  /** The session's own way to read its page, and what that read found of shadow roots. */
  read(): Promise<Snapshot>;
  shadow(): BrowserDriver['lastShadow'];
  /** The session's last read, whoever asked for it. */
  latest(): Snapshot | undefined;
  /** Runs what puts the feed's observer on the page, which is PlayBlocks' own doing and not the line's. */
  aside?<T>(fn: () => Promise<T>): Promise<T>;
}

/**
 * How a line on a live session looks at its page: once it has read it a few times, a look stands until the
 * page changes, as a test's does, so a line that goes through a hundred rows of a still page does not read
 * it for each. A line that looks a few times puts nothing on the page.
 */
export function stillLooks({ page, read, shadow, latest, aside = (fn) => fn() }: SessionLooks) {
  let last: { snap: Snapshot; stamp: string; under: ReadUnder; at: number } | undefined;
  let looks = 0;
  return async (): Promise<Snapshot> => {
    if (++looks <= PLAIN_LOOKS) return read();
    const { level } = reachOf('steps');
    if (counting.get(page) !== level) await aside(() => countChanges(page, level));
    const under = readUnder();
    const before = await pageStamp(page);
    if (
      last &&
      last.snap === latest() &&
      isUnder(last.under, under) &&
      last.stamp === before?.any &&
      Date.now() - last.at <= CAPTURE_REUSE_MS
    )
      return last.snap;
    const snap = await read();
    // As in `readOnce`: it stands under the stamp after it, where nothing but the reading moved one.
    const { open, closed } = shadow() ?? { closed: true };
    const after = await pageStamp(page);
    const still = before?.content === after?.content && !(open && (await feedOf(page).newRoots()));
    last = after?.exact && still && !closed ? { snap, stamp: after.any, under, at: Date.now() } : undefined;
    return snap;
  };
}

/** The page as the last step's read saw it, where its snapshot was built: what was there before. */
export function lastFrame(page: Page): Snapshot | undefined {
  const k = kept.get(page);
  return k && snapshots.get(k.look.read);
}

/** Whether the page's last read found a closed shadow root, whose insides no observer sees. */
export const closedInside = (page: Page): boolean => !!kept.get(page)?.closed;

/** The visibility cut-offs in force (setting "visibility"), written into the file when not the defaults. */
export function withThresholds(file: SnapshotFile, v = currentSettings().visibility): SnapshotFile {
  if (Object.entries(v).some(([k, n]) => THRESHOLDS[k as keyof typeof THRESHOLDS] !== n)) file.thresholds = v;
  return file;
}
